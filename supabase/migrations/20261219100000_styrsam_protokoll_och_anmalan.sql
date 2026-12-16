-- Styrsam: protokollet skrivs i appen, och föreningar anmäler sig från hemsidan.
--
-- 1. Protokoll. Sekreteraren skriver protokollet i Styrsam: datum, plats, vilka som var där, vem som var
--    ordförande, sekreterare och justerare, och punkterna med beslut. När protokollet är klart blir besluten
--    uppföljningar under Beslut, och protokollet skrivs ut för att skrivas under. Det underskrivna protokollet
--    läggs in under Dokument och kopplas hit. Att justera med BankID kommer senare (registrera_justering).
-- 2. Anmälan från hemsidan. En styrelse som vill prova lämnar föreningens namn och hur vi når dem.
--    Ingen i appen kan läsa anmälningarna, bara Styrsam i Supabase. De raderas efter tolv månader.

-- ---------------------------------------------------------------- 1. Protokoll
alter table public.protokoll
  add column innehall jsonb not null default '{}'::jsonb,
  add column skapad timestamptz not null default now(),
  add column andrad timestamptz not null default now(),
  add column skapad_av uuid references public.personer (id) on delete set null,
  add column underskrivet uuid,
  add constraint protokoll_underskrivet foreign key (forening_id, underskrivet)
    references public.dokument (forening_id, id) on delete set null (underskrivet);

-- Bara funktionerna nedan ändrar protokollen. Läsa får alla i föreningen som förut.
revoke insert, update, delete on public.protokoll from authenticated;

-- Den som nämns i protokollet ska ha eller ha haft en roll i föreningen.
create function public.ar_i_foreningen(f uuid, p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.roller r where r.forening_id = f and r.person_id = p)
$$;
revoke execute on function public.ar_i_foreningen(uuid, uuid) from public, anon, authenticated;

-- Kontrollerar protokollets innehåll och lämnar tillbaka det rensat. Okända fält tas bort.
create function public.rensa_protokoll(f uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  punkter jsonb := '[]'; punkt jsonb; beslutet jsonb; besluten jsonb; ansvarig uuid; folj date;
  narvarande jsonb := '[]'; x jsonb; roll text; roller jsonb := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'Protokollet kunde inte läsas' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p -> 'narvarande', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'narvarande', '[]')) > 30 then
    raise exception 'Närvarolistan kunde inte läsas' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p -> 'narvarande', '[]')) loop
    if not public.ar_i_foreningen(f, (x #>> '{}')::uuid) then
      raise exception 'Den som var med på mötet måste finnas i föreningen' using errcode = '22023';
    end if;
    if not narvarande @> jsonb_build_array(x) then narvarande := narvarande || jsonb_build_array(x); end if;
  end loop;
  foreach roll in array array['ordforande', 'sekreterare', 'justerare'] loop
    if nullif(p ->> roll, '') is not null then
      if not public.ar_i_foreningen(f, (p ->> roll)::uuid) then
        raise exception 'Mötets ordförande, sekreterare och justerare måste finnas i föreningen' using errcode = '22023';
      end if;
      roller := roller || jsonb_build_object(roll, p ->> roll);
    end if;
  end loop;
  if jsonb_typeof(coalesce(p -> 'punkter', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'punkter', '[]')) > 40 then
    raise exception 'Protokollet får ha högst 40 punkter' using errcode = '22023';
  end if;
  for punkt in select * from jsonb_array_elements(coalesce(p -> 'punkter', '[]')) loop
    if length(btrim(coalesce(punkt ->> 'rubrik', ''))) not between 1 and 200 then
      raise exception 'Varje punkt behöver en rubrik' using errcode = '22023';
    end if;
    if length(coalesce(punkt ->> 'text', '')) > 6000 then
      raise exception 'En punkt är för lång. Dela upp den i flera.' using errcode = '22023';
    end if;
    besluten := '[]';
    if jsonb_typeof(coalesce(punkt -> 'beslut', '[]')) <> 'array' or jsonb_array_length(coalesce(punkt -> 'beslut', '[]')) > 10 then
      raise exception 'En punkt får ha högst tio beslut' using errcode = '22023';
    end if;
    for beslutet in select * from jsonb_array_elements(coalesce(punkt -> 'beslut', '[]')) loop
      if length(btrim(coalesce(beslutet ->> 'text', ''))) not between 3 and 500 then
        raise exception 'Skriv vad styrelsen beslutade, med minst tre tecken' using errcode = '22023';
      end if;
      ansvarig := nullif(beslutet ->> 'ansvarig', '')::uuid;
      folj := nullif(beslutet ->> 'uppfoljning', '')::date;
      if ansvarig is not null and not public.ar_i_foreningen(f, ansvarig) then
        raise exception 'Den som är ansvarig för ett beslut måste sitta i styrelsen' using errcode = '22023';
      end if;
      besluten := besluten || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'text', btrim(beslutet ->> 'text'), 'ansvarig', ansvarig, 'uppfoljning', folj)));
    end loop;
    punkter := punkter || jsonb_build_array(jsonb_build_object(
      'rubrik', btrim(punkt ->> 'rubrik'), 'text', coalesce(punkt ->> 'text', ''), 'beslut', besluten));
  end loop;
  return roller || jsonb_build_object('narvarande', narvarande, 'punkter', punkter);
end $$;
revoke execute on function public.rensa_protokoll(uuid, jsonb) from public, anon, authenticated;

-- Sparar ett nytt protokoll eller ett utkast. Mötet skapas med protokollet.
create function public.spara_protokoll(p_forening uuid, p_protokoll uuid, p_datum date, p_plats text, p_innehall jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); mote uuid; ny uuid; ren jsonb;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) or not public.far_skriva(p_forening) then
    raise exception 'Bara styrelsen skriver protokoll' using errcode = '42501';
  end if;
  if p_datum is null or p_datum < date '2000-01-01' or p_datum > current_date + 366 then
    raise exception 'Skriv mötets datum' using errcode = '22023';
  end if;
  if length(coalesce(p_plats, '')) > 200 then
    raise exception 'Platsen får vara högst 200 tecken' using errcode = '22023';
  end if;
  ren := public.rensa_protokoll(p_forening, p_innehall);
  if p_protokoll is null then
    insert into public.moten (forening_id, typ, datum, plats)
    values (p_forening, 'styrelsemote', (p_datum + time '18:00') at time zone 'Europe/Stockholm', nullif(btrim(p_plats), ''))
    returning moten.id into mote;
    insert into public.protokoll (forening_id, mote_id, innehall, skapad_av)
    values (p_forening, mote, ren, jag) returning protokoll.id into ny;
    return ny;
  end if;
  update public.protokoll set innehall = ren, andrad = now()
   where protokoll.id = p_protokoll and forening_id = p_forening and status = 'utkast'
  returning mote_id into mote;
  if not found then
    raise exception 'Protokollet är redan klart och går inte att ändra' using errcode = '42501';
  end if;
  update public.moten set datum = (p_datum + time '18:00') at time zone 'Europe/Stockholm', plats = nullif(btrim(p_plats), '')
   where moten.id = mote and forening_id = p_forening;
  return p_protokoll;
end $$;
revoke execute on function public.spara_protokoll(uuid, uuid, date, text, jsonb) from public, anon;
grant execute on function public.spara_protokoll(uuid, uuid, date, text, jsonb) to authenticated;

-- Protokollet är klart: besluten blir uppföljningar, texten sparas för sökning och export,
-- och protokollet kan inte längre ändras. Lämnar tillbaka hur många beslut som lades in.
create function public.protokoll_klart(p_protokoll uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare pr public.protokoll; m public.moten; punkt jsonb; beslutet jsonb; i int := 0; antal int := 0; text_ text := '';
begin
  select * into pr from public.protokoll where id = p_protokoll for update;
  if not found or pr.forening_id not in (select public.mina_styrelser()) or not public.far_skriva(pr.forening_id) then
    raise exception 'Bara styrelsen gör protokollet klart' using errcode = '42501';
  end if;
  if pr.status <> 'utkast' then
    raise exception 'Protokollet är redan klart' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(pr.innehall -> 'punkter', '[]')) = 0 then
    raise exception 'Protokollet har inga punkter' using errcode = '22023';
  end if;
  if nullif(pr.innehall ->> 'justerare', '') is null then
    raise exception 'Välj vem som justerar protokollet' using errcode = '22023';
  end if;
  select * into m from public.moten where id = pr.mote_id;
  for punkt in select * from jsonb_array_elements(pr.innehall -> 'punkter') loop
    i := i + 1;
    text_ := text_ || '§ ' || i || ' ' || (punkt ->> 'rubrik') || E'\n' || coalesce(punkt ->> 'text', '') || E'\n';
    for beslutet in select * from jsonb_array_elements(coalesce(punkt -> 'beslut', '[]')) loop
      insert into public.beslut (forening_id, mote_id, paragraf, beslutstext, ansvarig_person_id, uppfoljning)
      values (pr.forening_id, pr.mote_id, '§ ' || i, beslutet ->> 'text',
              nullif(beslutet ->> 'ansvarig', '')::uuid, nullif(beslutet ->> 'uppfoljning', '')::date);
      text_ := text_ || 'Beslut: ' || (beslutet ->> 'text') || E'\n';
      antal := antal + 1;
    end loop;
    text_ := text_ || E'\n';
  end loop;
  update public.protokoll set status = 'for_justering', text = btrim(text_), andrad = now() where id = pr.id;
  return antal;
end $$;
revoke execute on function public.protokoll_klart(uuid) from public, anon;
grant execute on function public.protokoll_klart(uuid) to authenticated;

-- Ett utkast som inte blev något tas bort, med sitt möte.
create function public.ta_bort_protokollutkast(p_protokoll uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pr public.protokoll;
begin
  select * into pr from public.protokoll where id = p_protokoll for update;
  if not found or pr.forening_id not in (select public.mina_styrelser()) or not public.far_skriva(pr.forening_id) then
    raise exception 'Bara styrelsen tar bort utkast' using errcode = '42501';
  end if;
  if pr.status <> 'utkast' then
    raise exception 'Bara utkast kan tas bort. Ett klart protokoll sparas för gott.' using errcode = '42501';
  end if;
  delete from public.protokoll where id = pr.id;
  delete from public.moten m where m.id = pr.mote_id
     and not exists (select 1 from public.protokoll x where x.mote_id = m.id)
     and not exists (select 1 from public.beslut b where b.mote_id = m.id);
end $$;
revoke execute on function public.ta_bort_protokollutkast(uuid) from public, anon;
grant execute on function public.ta_bort_protokollutkast(uuid) to authenticated;

-- Det underskrivna protokollet ligger under Dokument och kopplas till protokollet det hör till.
create function public.koppla_underskrivet(p_protokoll uuid, p_dokument uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pr public.protokoll;
begin
  select * into pr from public.protokoll where id = p_protokoll for update;
  if not found or pr.forening_id not in (select public.mina_styrelser()) or not public.far_skriva(pr.forening_id) then
    raise exception 'Bara styrelsen kopplar det underskrivna protokollet' using errcode = '42501';
  end if;
  if pr.status <> 'for_justering' then
    raise exception 'Gör protokollet klart först' using errcode = '42501';
  end if;
  if not exists (select 1 from public.dokument d where d.id = p_dokument and d.forening_id = pr.forening_id and d.typ = 'protokoll') then
    raise exception 'Välj ett protokoll under Dokument' using errcode = '22023';
  end if;
  update public.protokoll set underskrivet = p_dokument, andrad = now() where id = pr.id;
end $$;
revoke execute on function public.koppla_underskrivet(uuid, uuid) from public, anon;
grant execute on function public.koppla_underskrivet(uuid, uuid) to authenticated;

-- Det justerade protokollet är låst. Utkast och protokoll som väntar på underskrift ändras bara genom funktionerna ovan.

-- ---------------------------------------------------------------- 2. Anmälan från hemsidan
create table public.intresseanmalningar (
  id uuid primary key default gen_random_uuid(),
  skapad timestamptz not null default now(),
  forening text not null check (length(forening) between 2 and 200),
  hushall int check (hushall between 1 and 10000),
  namn text not null check (length(namn) between 2 and 120),
  roll text not null check (roll in ('ordforande', 'kassor', 'sekreterare', 'ledamot', 'forvaltare', 'annan')),
  epost text not null check (length(epost) <= 200 and epost ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  telefon text check (length(telefon) <= 40),
  meddelande text check (length(meddelande) <= 2000),
  hanterad timestamptz
);
create index intresseanmalningar_skapad on public.intresseanmalningar (skapad);
alter table public.intresseanmalningar enable row level security;
-- Inga regler för läsning: bara Styrsam i Supabase ser anmälningarna.
revoke all on public.intresseanmalningar from anon, authenticated;

create function public.anmal_intresse(p_forening text, p_hushall int, p_namn text, p_roll text, p_epost text,
                                      p_telefon text, p_meddelande text) returns void
language plpgsql security definer set search_path = '' as $$
declare ep text := lower(btrim(coalesce(p_epost, '')));
begin
  -- Gallring: en anmälan sparas i tolv månader.
  delete from public.intresseanmalningar where skapad < now() - interval '12 months';
  if (select count(*) from public.intresseanmalningar where skapad > now() - interval '1 hour') >= 30 then
    raise exception 'Många anmälningar just nu. Försök igen om en stund.' using errcode = '54000';
  end if;
  if length(btrim(coalesce(p_forening, ''))) < 2 then
    raise exception 'Skriv föreningens namn' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_namn, ''))) < 2 then
    raise exception 'Skriv ditt namn' using errcode = '22023';
  end if;
  if ep !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(ep) > 200 then
    raise exception 'Skriv en e-postadress vi kan svara till' using errcode = '22023';
  end if;
  if p_roll is null or p_roll not in ('ordforande', 'kassor', 'sekreterare', 'ledamot', 'forvaltare', 'annan') then
    raise exception 'Välj vad du gör i föreningen' using errcode = '22023';
  end if;
  -- Samma adress två gånger samma dag sparas en gång.
  if exists (select 1 from public.intresseanmalningar where epost = ep and skapad > now() - interval '1 day') then
    return;
  end if;
  insert into public.intresseanmalningar (forening, hushall, namn, roll, epost, telefon, meddelande)
  values (left(btrim(p_forening), 200), p_hushall, left(btrim(p_namn), 120), p_roll, ep,
          nullif(left(btrim(coalesce(p_telefon, '')), 40), ''), nullif(left(btrim(coalesce(p_meddelande, '')), 2000), ''));
end $$;
revoke execute on function public.anmal_intresse(text, int, text, text, text, text, text) from public;
grant execute on function public.anmal_intresse(text, int, text, text, text, text, text) to anon, authenticated;
