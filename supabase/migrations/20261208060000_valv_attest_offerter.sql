-- Valv: fakturaattest med fyra ögon, spärr när bankgirot ändras och offerter som öppnas samtidigt.
-- Fakturorna kommer från förvaltarens system via servern. Styrelsen attesterar, Valv flyttar aldrig pengar.
-- Det vanligaste bedrägeriet mot föreningar är ett bytt bankgiro på en riktig leverantörs faktura.
-- Därför spärras en faktura till ett okänt bankgiro, och första betalningen dit kräver alltid två attester.

-- ---------------------------------------------------------------- attestordning

-- Beslutas av styrelsen och läggs in av servern från det justerade protokollet. Ingen ensam ledamot kan höja gränsen.
create table public.attestordning (
  forening_id uuid primary key references public.foreningar (id) on delete cascade,
  grans numeric(14, 0) not null default 25000 check (grans >= 0),
  beslutad date
);

-- Leverantörens bankgiro ändras bara genom bekrafta_bankgiro, efter ett samtal på avtalets telefonnummer.
revoke insert, update on public.leverantorer from authenticated;
grant insert (forening_id, namn, orgnr) on public.leverantorer to authenticated;
grant update (namn, orgnr) on public.leverantorer to authenticated;

-- ---------------------------------------------------------------- fakturor

create table public.fakturor (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  leverantor_id uuid not null,
  fakturanummer text not null check (length(fakturanummer) between 1 and 60),
  belopp numeric(14, 2) not null check (belopp > 0),
  bankgiro text not null check (bankgiro ~ '^[0-9]{3,4}-[0-9]{4}$'),
  forfaller date not null,
  inkom timestamptz not null default now(),
  status text not null default 'att_attestera' check (status in ('att_attestera', 'sparrad', 'attesterad', 'avvisad')),
  sparr_skal text check (length(sparr_skal) <= 400),
  bankgiro_bekraftat_av uuid references public.personer (id) on delete set null,
  unique (forening_id, id),
  unique (forening_id, leverantor_id, fakturanummer),   -- samma faktura betalas aldrig två gånger
  foreign key (forening_id, leverantor_id) references public.leverantorer (forening_id, id)
);
create index fakturor_forening on public.fakturor (forening_id, status);

-- Varje ny faktura jämförs med leverantörens kända bankgiro. Status sätts alltid här, aldrig av den som lägger in.
create or replace function public.granska_ny_faktura() returns trigger
language plpgsql security definer set search_path = '' as $$
declare kant text;
begin
  select l.bankgiro into kant from public.leverantorer l where l.forening_id = new.forening_id and l.id = new.leverantor_id;
  new.bankgiro_bekraftat_av := null;
  if kant is null then
    new.status := 'sparrad';
    new.sparr_skal := 'Första fakturan från leverantören. Ring numret i avtalet och kontrollera bankgirot.';
  elsif kant <> new.bankgiro then
    new.status := 'sparrad';
    new.sparr_skal := format('Bankgirot %s skiljer sig från det kända %s. Ring numret i avtalet, inte numret på fakturan.', new.bankgiro, kant);
  else
    new.status := 'att_attestera';
    new.sparr_skal := null;
  end if;
  return new;
end $$;
create trigger fakturor_granska before insert on public.fakturor
  for each row execute function public.granska_ny_faktura();

-- När någon har attesterat går belopp, bankgiro och leverantör inte att ändra, inte ens för servern.
create or replace function public.las_attesterad_faktura() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.attester a where a.faktura_id = old.id)
     and (new.forening_id, new.leverantor_id, new.fakturanummer, new.belopp, new.bankgiro)
         is distinct from (old.forening_id, old.leverantor_id, old.fakturanummer, old.belopp, old.bankgiro) then
    raise exception 'Fakturan är attesterad och kan inte ändras' using errcode = '42501';
  end if;
  return new;
end $$;

-- Styrelsen bekräftar ett nytt bankgiro efter att ha ringt leverantören. Kräver att samtalet är sparat
-- som kontroll efter att fakturan kom. Bankgirot sparas med historik, och fakturan kräver sedan två attester.
create or replace function public.bekrafta_bankgiro(p_faktura uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; jag uuid := public.min_person_id();
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or f.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status <> 'sparrad' then
    raise exception 'Fakturan är inte spärrad' using errcode = '22023';
  end if;
  if not exists (select 1 from public.leverantorskontroller k
                 where k.forening_id = f.forening_id and k.leverantor_id = f.leverantor_id
                   and k.typ = 'ringd_pa_avtalets_nummer' and k.resultat = 'stammer' and k.kontrollerad >= f.inkom and k.kontrollerad <= now()) then
    raise exception 'Ring leverantören på avtalets nummer och spara samtalet innan bankgirot bekräftas' using errcode = '42501';
  end if;
  update public.leverantorer l
     set bankgiro = f.bankgiro,
         bankgiro_historik = l.bankgiro_historik || jsonb_build_array(jsonb_build_object(
           'bankgiro', f.bankgiro, 'fran', current_date, 'tidigare', l.bankgiro, 'kontrollerad_av', jag))
   where l.forening_id = f.forening_id and l.id = f.leverantor_id;
  update public.fakturor set status = 'att_attestera', sparr_skal = null, bankgiro_bekraftat_av = jag where id = p_faktura;
end $$;

-- ---------------------------------------------------------------- attester

create table public.attester (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  faktura_id uuid not null,
  person_id uuid default public.min_person_id() references public.personer (id) on delete set null,
  attesterad timestamptz not null default now(),
  unique (faktura_id, person_id),
  foreign key (forening_id, faktura_id) references public.fakturor (forening_id, id) on delete cascade
);
create trigger fakturor_las before update on public.fakturor
  for each row execute function public.las_attesterad_faktura();

-- Bara ordinarie ledamöter med pågående mandat attesterar. Förvaltaren, revisorn och suppleanter gör det inte.
-- Över gränsen, eller till ett nyss bekräftat bankgiro, krävs två olika personer.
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
  return new;
end $$;
create trigger attester_prova before insert on public.attester
  for each row execute function public.prova_attest();

create or replace function public.rakna_attester() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; kravs int; antal int;
begin
  select * into f from public.fakturor where id = new.faktura_id;
  kravs := case when f.belopp > coalesce((select a.grans from public.attestordning a where a.forening_id = f.forening_id), 25000)
                  or f.bankgiro_bekraftat_av is not null then 2 else 1 end;
  select count(*) into antal from public.attester where faktura_id = f.id;
  if antal >= kravs then
    update public.fakturor set status = 'attesterad' where id = f.id;
  end if;
  return null;
end $$;
create trigger attester_rakna after insert on public.attester
  for each row execute function public.rakna_attester();

-- ---------------------------------------------------------------- offerter

-- Förfrågan skickas till flera leverantörer. Offerterna går att läsa först efter sista svarsdagen,
-- samtidigt för alla i styrelsen, så att ingen kan tipsa en leverantör om de andras priser.
create table public.offertforfragningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  rubrik text not null check (length(rubrik) between 1 and 200),
  underlag text check (length(underlag) <= 20000),
  skickad date not null default current_date,
  sista_svarsdag date not null,
  unique (forening_id, id),
  check (sista_svarsdag > skickad)
);

create table public.offerter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  forfragan_id uuid not null,
  anbudsgivare text not null check (length(anbudsgivare) between 1 and 200),
  orgnr text,
  pris numeric(14, 0) check (pris >= 0),
  villkor text check (length(villkor) <= 20000),
  inkom timestamptz not null default now(),
  foreign key (forening_id, forfragan_id) references public.offertforfragningar (forening_id, id) on delete cascade
);
create index offerter_forfragan on public.offerter (forfragan_id);

-- En offert som kommer efter sista svarsdagen tas inte emot.
create or replace function public.ta_emot_offert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select sista_svarsdag from public.offertforfragningar where id = new.forfragan_id) < current_date then
    raise exception 'Sista svarsdagen har passerat' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger offerter_ta_emot before insert on public.offerter
  for each row execute function public.ta_emot_offert();

-- ---------------------------------------------------------------- skydd, loggning och rättigheter

do $$
declare t text;
begin
  foreach t in array array['attestordning', 'fakturor', 'attester', 'offertforfragningar', 'offerter'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.logga()', t || '_logg', t);
  end loop;
end $$;

create policy "läsa" on public.attestordning for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "läsa" on public.fakturor for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "läsa" on public.attester for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "attestera själv" on public.attester for insert to authenticated
  with check (forening_id in (select public.mina_styrelser()) and person_id = public.min_person_id());

create policy "läsa" on public.offertforfragningar for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "styrelsen skickar" on public.offertforfragningar for insert to authenticated with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen ändrar" on public.offertforfragningar for update to authenticated
  using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()));
-- Offerterna syns först dagen efter sista svarsdagen.
create policy "läsa efter sista svarsdagen" on public.offerter for select to authenticated
  using (forening_id in (select public.mina_foreningar())
         and exists (select 1 from public.offertforfragningar o where o.id = forfragan_id and o.sista_svarsdag < current_date));

revoke all on public.attestordning, public.fakturor, public.attester, public.offertforfragningar, public.offerter from anon, authenticated;
grant select on public.attestordning, public.fakturor, public.attester, public.offertforfragningar, public.offerter to authenticated;
grant insert (forening_id, faktura_id) on public.attester to authenticated;
-- Sista svarsdagen sätts när förfrågan skickas och kan inte flyttas, så ingen kan öppna offerterna i förtid.
grant insert (forening_id, rubrik, underlag, sista_svarsdag) on public.offertforfragningar to authenticated;
grant update (rubrik, underlag) on public.offertforfragningar to authenticated;

revoke execute on function public.bekrafta_bankgiro(uuid) from public, anon;
grant execute on function public.bekrafta_bankgiro(uuid) to authenticated;
revoke execute on function public.granska_ny_faktura(), public.prova_attest(), public.rakna_attester() from public, anon, authenticated;
