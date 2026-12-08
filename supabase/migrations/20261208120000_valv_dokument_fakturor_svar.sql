-- Valv: dokumentarkivet, fakturor som styrelsen lägger in själv, svar till medlemmarna och beslut att följa upp.
-- Allt skrivs bara av styrelsen med pågående mandat, och inte i läsläge (mina_styrelser).

-- ---------------------------------------------------------------- 1. Filerna
-- En privat lagringsplats. Filerna nås bara med en tillfällig länk som Valv skapar för den som har en roll.
-- Policyerna för storage.objects finns sedan migreringen om säkerhet: läsa för alla med roll, ladda upp och
-- ta bort för styrelsen. Sökvägen börjar alltid med föreningens id.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('dokument', 'dokument', false, 20971520,
            array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
                                   allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- ---------------------------------------------------------------- 2. Dokumentarkivet
-- En rad kan bara peka på en fil i den egna föreningens mapp.
alter table public.dokument
  add column uppladdad timestamptz not null default now(),
  add column uppladdad_av uuid default public.min_person_id() references public.personer (id) on delete set null,
  add constraint dokument_egen_mapp check (filvag like forening_id::text || '/%'),
  add constraint dokument_titel_langd check (length(titel) between 1 and 200),
  add constraint dokument_typ_langd check (length(typ) between 1 and 40),
  add constraint dokument_utdrag_langd check (utdrag is null or length(utdrag) <= 20000);
create index dokument_uppladdad on public.dokument (forening_id, uppladdad desc);
create index dokument_uppladdad_av on public.dokument (uppladdad_av);

alter table public.avtal
  add constraint avtal_motpart_langd check (length(motpart) between 1 and 200);
alter table public.beslut
  add constraint beslut_text_langd check (length(beslutstext) between 1 and 2000);

-- ---------------------------------------------------------------- 3. Fakturor som styrelsen lägger in
-- Föreningar utan förvaltare som skickar fakturorna till Valv lägger in dem själva, med en bild eller pdf.
-- Granskningen av bankgirot är densamma som för förvaltarens fakturor: ett nytt bankgiro spärras.
-- Den som lade in en faktura kan inte attestera den. Någon annan i styrelsen måste titta på den.
alter table public.fakturor
  add column underlag text,
  add column inlagd_av uuid references public.personer (id) on delete set null,
  add constraint fakturor_underlag_egen_mapp check (underlag is null or (length(underlag) <= 300 and underlag like forening_id::text || '/%'));
create index fakturor_inlagd_av on public.fakturor (inlagd_av);

create or replace function public.lagg_in_faktura(p_forening uuid, p_leverantor text, p_orgnr text, p_fakturanummer text,
  p_belopp numeric, p_bankgiro text, p_forfaller date, p_underlag text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_namn text := trim(coalesce(p_leverantor, ''));
  v_org text := nullif(trim(coalesce(p_orgnr, '')), '');
  v_nummer text := trim(coalesce(p_fakturanummer, ''));
  v_bg text := trim(coalesce(p_bankgiro, ''));
  lev uuid;
  ny uuid;
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen kan lägga in fakturor' using errcode = '42501';
  end if;
  if length(v_namn) < 2 or length(v_namn) > 200 then
    raise exception 'Skriv leverantörens namn' using errcode = '22023';
  end if;
  if v_org is not null and v_org !~ '^[0-9]{6}-[0-9]{4}$' then
    raise exception 'Skriv organisationsnumret med tio siffror, till exempel 556600-0001' using errcode = '22023';
  end if;
  if length(v_nummer) < 1 or length(v_nummer) > 60 then
    raise exception 'Skriv fakturanumret' using errcode = '22023';
  end if;
  if p_belopp is null or p_belopp <= 0 or p_belopp >= 100000000 then
    raise exception 'Skriv beloppet att betala' using errcode = '22023';
  end if;
  if v_bg !~ '^[0-9]{3,4}-[0-9]{4}$' then
    raise exception 'Skriv bankgirot med bindestreck, till exempel 5512-0937' using errcode = '22023';
  end if;
  if p_forfaller is null or p_forfaller < current_date - 365 or p_forfaller > current_date + 365 then
    raise exception 'Skriv dagen fakturan förfaller' using errcode = '22023';
  end if;
  if p_underlag is not null and (length(p_underlag) > 300 or p_underlag not like p_forening::text || '/%') then
    raise exception 'Bilden på fakturan hittades inte' using errcode = '22023';
  end if;

  -- Samma leverantör känns igen på organisationsnumret, annars på namnet.
  select l.id into lev from public.leverantorer l
   where l.forening_id = p_forening and v_org is not null and l.orgnr = v_org limit 1;
  if lev is null then
    select l.id into lev from public.leverantorer l
     where l.forening_id = p_forening and lower(l.namn) = lower(v_namn) and (v_org is null or l.orgnr is null)
     order by l.orgnr nulls last limit 1;
  end if;
  if lev is null then
    insert into public.leverantorer (forening_id, namn, orgnr) values (p_forening, v_namn, v_org) returning id into lev;
  end if;

  begin
    insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, underlag, inlagd_av)
    values (p_forening, lev, v_nummer, round(p_belopp, 2), v_bg, p_forfaller, p_underlag, public.min_person_id())
    returning id into ny;
  exception when unique_violation then
    raise exception 'Fakturan % från % finns redan i Valv', v_nummer, v_namn using errcode = '23505';
  end;
  return ny;
end $$;
revoke execute on function public.lagg_in_faktura(uuid, text, text, text, numeric, text, date, text) from public, anon;
grant execute on function public.lagg_in_faktura(uuid, text, text, text, numeric, text, date, text) to authenticated;

-- Samma kontroll som förut, och dessutom: den som lade in fakturan attesterar den inte.
create or replace function public.prova_attest() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; behorig boolean;
begin
  select * into f from public.fakturor where id = new.faktura_id and forening_id = new.forening_id for update;
  if not found or f.status <> 'att_attestera' then
    raise exception 'Fakturan kan inte attesteras nu' using errcode = '42501';
  end if;
  select exists (select 1 from public.roller r
                 where r.forening_id = f.forening_id and r.person_id = new.person_id
                   and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
                   and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date))
    into behorig;
  if new.person_id is null or not behorig then
    raise exception 'Bara ordinarie ledamöter i styrelsen attesterar' using errcode = '42501';
  end if;
  if f.inlagd_av is not null and f.inlagd_av = new.person_id then
    raise exception 'Du lade in fakturan själv. En annan ledamot attesterar den.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.prova_attest() from public, anon, authenticated;

-- ---------------------------------------------------------------- 4. Svar till medlemmen
-- Valv skickar inte svaret. Ledamoten skickar det med sin egen e-post, ringer eller lägger ett brev i brevlådan.
-- Här sparas vad som svarades, hur, när och av vem, så att resten av styrelsen ser det.
alter table public.arenden
  add column svar text check (svar is null or length(svar) <= 4000),
  add column svar_via text check (svar_via in ('epost', 'brev', 'telefon')),
  add column besvarad timestamptz,
  add column besvarad_av uuid references public.personer (id) on delete set null;
create index arenden_besvarad_av on public.arenden (besvarad_av);

create or replace function public.svara_arende(p_arende uuid, p_svar text, p_via text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.arenden;
begin
  select * into a from public.arenden where id = p_arende for update;
  if not found or a.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Ärendet finns inte' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_svar, ''))) < 2 or length(p_svar) > 4000 then
    raise exception 'Skriv svaret till medlemmen' using errcode = '22023';
  end if;
  if p_via is null or p_via not in ('epost', 'brev', 'telefon') then
    raise exception 'Välj hur svaret når medlemmen' using errcode = '22023';
  end if;
  update public.arenden
     set svar = trim(p_svar), svar_via = p_via, besvarad = now(), besvarad_av = public.min_person_id(),
         status = case when status = 'nytt' then 'pagar' else status end
   where id = p_arende;
end $$;
revoke execute on function public.svara_arende(uuid, text, text) from public, anon;
grant execute on function public.svara_arende(uuid, text, text) to authenticated;
