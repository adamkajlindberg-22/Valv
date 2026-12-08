-- Valv: det som behövs för att kunna ta betalt och följa piloterna, med minimalt arbete för alla.
-- Provperiod, beställning i appen, faktura i förskott, läsläge vid obetalt, besöksdagar för piloten,
-- upplägg av en ny förening åt den, och att avsluta en avgående ledamots uppdrag.
-- Inget raderas av något här. Föreningen kan alltid läsa och ta ut allt den har.

-- ---------------------------------------------------------------- 1. Priset
-- Pris per år inklusive moms, efter föreningens storlek. Samma tabell finns i src/pris.ts.
-- Ändras priset ändras båda, och testet i rls_test.sql jämför dem.
create or replace function public.pris_per_ar(p_typ text, p_hushall int) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when p_typ = 'samfallighet' or p_hushall <= 15 then 1900
    when p_hushall <= 40 then 4400
    when p_hushall <= 120 then 8800
    else 15000
  end::numeric
$$;

-- ---------------------------------------------------------------- 2. Abonnemanget
-- En rad per förening. Styrelsen läser den. Bara servern och beställningen skriver i den.
create table public.abonnemang (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null unique references public.foreningar (id) on delete cascade,
  prov_till date not null default current_date + 60,
  -- Beställningen, så som ordföranden fyllde i den
  hushall int check (hushall between 1 and 10000),
  fakturaadress text check (length(fakturaadress) <= 500),
  leverans text check (leverans in ('peppol', 'pdf')),
  mottagare text check (length(mottagare) <= 254),
  referens text check (length(referens) <= 100),
  pris_per_ar numeric(10, 2),
  villkor_version text check (length(villkor_version) <= 40),
  bestalld timestamptz,
  bestalld_av uuid references public.personer (id) on delete set null,
  bestalld_av_namn text,
  -- Den senaste fakturan. Själva fakturan skickas från ett vanligt fakturaprogram.
  faktura_nummer text check (length(faktura_nummer) <= 40),
  faktura_belopp numeric(10, 2),
  faktura_skickad date,
  faktura_forfaller date,
  faktura_betald date,
  betald_till date,
  check (faktura_forfaller is null or faktura_skickad is null or faktura_forfaller >= faktura_skickad)
);
alter table public.abonnemang enable row level security;
create policy "läsa" on public.abonnemang for select to authenticated using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.abonnemang from authenticated;
revoke all on public.abonnemang from anon;
create trigger abonnemang_logg after insert or update or delete on public.abonnemang for each row execute function public.logga();

-- Varje förening får en provperiod på 60 dagar från den dag den läggs upp.
create or replace function public.ny_forening_far_prov() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.abonnemang (forening_id) values (new.id) on conflict (forening_id) do nothing;
  return null;
end $$;
create trigger foreningar_prov after insert on public.foreningar for each row execute function public.ny_forening_far_prov();
revoke execute on function public.ny_forening_far_prov() from public, anon, authenticated;

-- Föreningar som redan finns börjar sin provperiod i dag.
insert into public.abonnemang (forening_id) select id from public.foreningar on conflict (forening_id) do nothing;

-- Läget räknas fram ur datumen, så att påminnelser och läsläge aldrig kräver att någon minns något.
-- prov:       provperioden pågår
-- slut:       provperioden är slut utan beställning (läsläge)
-- bestalld:   beställd, fakturan är inte skickad än, eller året är betalt och förnyelsen inte fakturerad
-- aktiv:      betald till ett datum
-- fakturerad: fakturan är skickad och har inte förfallit
-- obetald:    fakturan har förfallit, upp till 60 dagar
-- last:       fakturan är obetald mer än 60 dagar efter förfallodagen (läsläge)
create or replace function public.abonnemang_lage(f uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when a.faktura_forfaller is not null and a.faktura_betald is null then
        case when current_date <= a.faktura_forfaller then 'fakturerad'
             when current_date <= a.faktura_forfaller + 60 then 'obetald'
             else 'last' end
      when a.betald_till >= current_date then 'aktiv'
      when a.bestalld is not null then 'bestalld'
      when a.prov_till >= current_date then 'prov'
      else 'slut'
    end
    from public.abonnemang a where a.forening_id = f
  ), 'prov')
$$;

create or replace function public.far_skriva(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.abonnemang_lage(f) not in ('slut', 'last')
$$;

-- ---------------------------------------------------------------- 3. Läsläge
-- I läsläge kan styrelsen läsa och ta ut allt, men inte lägga till eller ändra något.
-- Det som inte stängs: beställningen, att byta styrelse (bjuda in och avsluta uppdrag),
-- och medlemmarnas formulär. Det är så föreningen tar sig ur läsläget.
create or replace function public.ar_styrelse(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roller r
    join public.personer p on p.id = r.person_id
    where p.auth_user_id = auth.uid()
      and r.forening_id = f
      and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
      and r.mandat_fran <= current_date
      and (r.mandat_till is null or r.mandat_till >= current_date)
  ) and public.far_skriva(f)
$$;

create or replace function public.mina_styrelser() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.forening_id from public.roller r join public.personer p on p.id = r.person_id
  where p.auth_user_id = auth.uid() and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
    and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
    and public.far_skriva(r.forening_id)
$$;

-- ---------------------------------------------------------------- 4. Beställningen
-- Ordföranden eller en firmatecknare beställer för styrelsens räkning. Priset räknas här, inte i appen.
-- Valv sparar vem som godkände villkoren, när, och vilken version.
create or replace function public.bestall(p_forening uuid, p_hushall int, p_fakturaadress text, p_leverans text,
  p_mottagare text, p_referens text, p_villkor_version text) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id();
  typ text := (select f.typ from public.foreningar f where f.id = p_forening);
  pris numeric;
  m text := lower(trim(coalesce(p_mottagare, '')));
begin
  if not public.far_hantera_roller(p_forening) then
    raise exception 'Bara ordföranden eller en firmatecknare kan beställa' using errcode = '42501';
  end if;
  if p_hushall is null or p_hushall < 1 or p_hushall > 10000 then
    raise exception 'Skriv hur många hushåll föreningen har' using errcode = '22023';
  end if;
  if coalesce(length(trim(p_fakturaadress)), 0) < 5 or length(p_fakturaadress) > 500 then
    raise exception 'Skriv föreningens fakturaadress' using errcode = '22023';
  end if;
  if p_leverans not in ('peppol', 'pdf') then
    raise exception 'Välj hur fakturan ska komma' using errcode = '22023';
  end if;
  if p_leverans = 'pdf' and (m !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(m) > 254) then
    raise exception 'Skriv e-postadressen som fakturan ska skickas till' using errcode = '22023';
  end if;
  if p_leverans = 'peppol' and (length(m) < 4 or length(m) > 254) then
    raise exception 'Skriv föreningens adress för e-faktura, som ni fått av banken eller förvaltaren' using errcode = '22023';
  end if;
  if coalesce(length(trim(p_villkor_version)), 0) = 0 then
    raise exception 'Villkoren måste godkännas' using errcode = '22023';
  end if;
  if exists (select 1 from public.abonnemang a where a.forening_id = p_forening and a.bestalld is not null) then
    raise exception 'Föreningen har redan beställt Valv' using errcode = '22023';
  end if;
  pris := public.pris_per_ar(typ, p_hushall);
  insert into public.abonnemang (forening_id) values (p_forening) on conflict (forening_id) do nothing;
  update public.abonnemang set
    hushall = p_hushall, fakturaadress = trim(p_fakturaadress), leverans = p_leverans, mottagare = m,
    referens = nullif(trim(coalesce(p_referens, '')), ''), pris_per_ar = pris, villkor_version = trim(p_villkor_version),
    bestalld = now(), bestalld_av = jag, bestalld_av_namn = (select namn from public.personer where id = jag)
  where forening_id = p_forening;
  return pris;
end $$;
revoke execute on function public.bestall(uuid, int, text, text, text, text, text) from public, anon;
grant execute on function public.bestall(uuid, int, text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------- 5. Bara för oss: fakturor och provperioder
-- Anropas med servernyckeln, aldrig från appen.
create or replace function public.markera_fakturerad(p_forening uuid, p_nummer text, p_belopp numeric, p_skickad date, p_forfaller date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.abonnemang set faktura_nummer = p_nummer, faktura_belopp = p_belopp,
    faktura_skickad = p_skickad, faktura_forfaller = p_forfaller, faktura_betald = null
  where forening_id = p_forening;
  if not found then raise exception 'Föreningen har inget abonnemang' using errcode = '22023'; end if;
end $$;

-- Ett år i taget. Förnyelsen faktureras före betald_till med samma förfallodag.
create or replace function public.markera_betald(p_forening uuid, p_betald date default current_date) returns date
language plpgsql security definer set search_path = '' as $$
declare till date;
begin
  update public.abonnemang
    set faktura_betald = p_betald,
        betald_till = (greatest(coalesce(betald_till, current_date), coalesce(faktura_forfaller, current_date), current_date) + interval '1 year')::date
  where forening_id = p_forening and faktura_forfaller is not null and faktura_betald is null
  returning betald_till into till;
  if till is null then raise exception 'Det finns ingen obetald faktura' using errcode = '22023'; end if;
  return till;
end $$;

-- En pilot kan få längre prov, till dagen efter nästa styrelsemöte. Högst 90 dagar från i dag.
create or replace function public.forlang_prov(p_forening uuid, p_till date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_till > current_date + 90 then raise exception 'En provperiod kan vara högst 90 dagar' using errcode = '22023'; end if;
  update public.abonnemang set prov_till = p_till where forening_id = p_forening;
  if not found then raise exception 'Föreningen har inget abonnemang' using errcode = '22023'; end if;
end $$;

-- Vi lägger upp föreningen åt den, efter att ha kontrollerat styrelsen hos Bolagsverket.
-- Tillbaka kommer en inbjudan till ordföranden, som gäller i 30 dagar.
create or replace function public.admin_ny_forening(p_namn text, p_orgnr text, p_typ text default 'brf', p_prov_dagar int default 60)
returns table (forening_id uuid, inbjudan text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  ny uuid;
  nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if p_prov_dagar < 1 or p_prov_dagar > 90 then raise exception 'En provperiod kan vara 1 till 90 dagar' using errcode = '22023'; end if;
  insert into public.foreningar (namn, orgnr, typ, verifierad) values (trim(p_namn), p_orgnr, p_typ, now()) returning id into ny;
  update public.abonnemang set prov_till = current_date + p_prov_dagar where abonnemang.forening_id = ny;
  insert into public.inbjudningar (forening_id, nyckel_hash, roll, giltig_till)
    values (ny, sha256(convert_to(nyckel, 'UTF8')), 'ordforande', now() + interval '30 days');
  return query select ny, nyckel;
end $$;

revoke execute on function public.markera_fakturerad(uuid, text, numeric, date, date), public.markera_betald(uuid, date),
  public.forlang_prov(uuid, date), public.admin_ny_forening(text, text, text, int) from public, anon, authenticated;
grant execute on function public.markera_fakturerad(uuid, text, numeric, date, date), public.markera_betald(uuid, date),
  public.forlang_prov(uuid, date), public.admin_ny_forening(text, text, text, int) to service_role;

-- ---------------------------------------------------------------- 6. Besöksdagar för piloten
-- Bara vilken dag någon i styrelsen använde Valv. Inte vad de läste, inte hur länge.
-- Ingen i appen kan läsa tabellen. Raderna tas bort efter 13 månader.
create table public.besok (
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  dag date not null default current_date,
  primary key (forening_id, person_id, dag)
);
create index besok_person on public.besok (person_id);
alter table public.besok enable row level security;
revoke all on public.besok from anon, authenticated;

create or replace function public.registrera_besok(p_forening uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.besok (forening_id, person_id)
  select p_forening, public.min_person_id() where public.har_roll(p_forening)
  on conflict do nothing
$$;
revoke execute on function public.registrera_besok(uuid) from public, anon;
grant execute on function public.registrera_besok(uuid) to authenticated;

create or replace function public.rensa_besok() returns integer
language sql security definer set search_path = '' as $$
  with bort as (delete from public.besok where dag < current_date - interval '13 months' returning 1)
  select count(*)::integer from bort
$$;

-- Varje måndag under piloten: vilka som inte har använt Valv på 14 dagar och vilkas prov snart slutar.
-- Veckor räknas måndag till söndag. Tillagt = det styrelsen själv har lagt till (attester, ärenden, inbjudningar och annat).
create or replace function public.pilot_lage()
returns table (forening_id uuid, namn text, lage text, prov_till date, senaste_besok date, aktiva_veckor_av_4 int,
               personer_senaste_4_veckor int, tillagt_senaste_4_veckor int, bestalld timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, f.namn, public.abonnemang_lage(f.id), a.prov_till,
    (select max(b.dag) from public.besok b where b.forening_id = f.id),
    (select count(distinct date_trunc('week', b.dag))::int from public.besok b
      where b.forening_id = f.id and b.dag >= date_trunc('week', current_date) - interval '3 weeks'),
    (select count(distinct b.person_id)::int from public.besok b
      where b.forening_id = f.id and b.dag >= date_trunc('week', current_date) - interval '3 weeks'),
    (select count(*)::int from public.logg l
      where l.forening_id = f.id and l.handling = 'insert' and l.person_id is not null
        and l.tid >= date_trunc('week', current_date) - interval '3 weeks'),
    a.bestalld
  from public.foreningar f left join public.abonnemang a on a.forening_id = f.id
  order by f.namn
$$;
revoke execute on function public.rensa_besok(), public.pilot_lage() from public, anon, authenticated;
grant execute on function public.rensa_besok(), public.pilot_lage() to service_role;

-- ---------------------------------------------------------------- 7. Att avsluta en avgående ledamots uppdrag
-- Ordföranden eller en firmatecknare avslutar någon annans uppdrag vid styrelsebytet.
-- Uppdraget slutar i går, så att behörigheten upphör direkt. Historiken finns kvar i loggen.
-- Ett uppdrag som började i dag tas bort helt, eftersom det inte kan sluta före det började.
create or replace function public.avsluta_uppdrag(p_roll uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.roller;
begin
  select * into r from public.roller where id = p_roll;
  if not found or not public.far_hantera_roller(r.forening_id) then
    raise exception 'Bara ordföranden eller en firmatecknare kan avsluta ett uppdrag' using errcode = '42501';
  end if;
  if r.person_id = public.min_person_id() then
    raise exception 'Ditt eget uppdrag avslutas av den som tar över efter dig' using errcode = '42501';
  end if;
  if r.mandat_fran >= current_date then
    delete from public.roller where id = p_roll;
  else
    update public.roller set mandat_till = current_date - 1 where id = p_roll;
  end if;
end $$;
revoke execute on function public.avsluta_uppdrag(uuid) from public, anon;
grant execute on function public.avsluta_uppdrag(uuid) to authenticated;

revoke execute on function public.pris_per_ar(text, int), public.abonnemang_lage(uuid), public.far_skriva(uuid) from public, anon;
grant execute on function public.pris_per_ar(text, int), public.abonnemang_lage(uuid), public.far_skriva(uuid) to authenticated, service_role;
