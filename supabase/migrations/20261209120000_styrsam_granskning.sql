-- Styrsam: rättelser efter helhetsgranskningen 9 december 2026.
-- 1. Bara vi lägger upp föreningar. 2. Abonnemangets läge syns bara för den som hör till föreningen.
-- 3. En inbjudan gäller en e-postadress från början. 4. En ledamot kan beställa med stöd av ett styrelsebeslut.
-- 5. Föreningen väljer om suppleanter attesterar. 6. Attest och svar till medlemmar fungerar 30 dagar in i läsläget.
-- 7. Styrelsen kan byta formulärets nyckel. 8. Gallringen körs varje natt. 9. Nya priser.

-- ---------------------------------------------------------------- 1. Bara vi lägger upp föreningar
-- Välkomstguiden i appen finns inte längre. Nya föreningar läggs upp med admin_ny_forening efter kontroll mot Bolagsverket.
revoke execute on function public.skapa_forening(text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. Läget bara för den egna föreningen
-- Den som är inloggad och saknar roll i föreningen får inget svar. Servern, nattjobben och formuläret påverkas inte.
create or replace function public.abonnemang_lage(f uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is not null and not exists (
      select 1 from public.roller r join public.personer p on p.id = r.person_id
      where p.auth_user_id = auth.uid() and r.forening_id = f) then null
    else coalesce((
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
  end
$$;

create or replace function public.far_skriva(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.abonnemang_lage(f) not in ('slut', 'last'), false)
$$;

-- ---------------------------------------------------------------- 6. Respit i läsläget
-- När provperioden tagit slut eller fakturan är obetald i mer än 60 dagar blir föreningen läsläge.
-- Fakturor som väntar på attest och frågor från medlemmar ska inte fastna, så attest och svar fungerar 30 dagar till.
create or replace function public.respit_till(f uuid) returns date
language sql stable security definer set search_path = '' as $$
  select case public.abonnemang_lage(f)
    when 'slut' then (select a.prov_till + 30 from public.abonnemang a where a.forening_id = f)
    when 'last' then (select a.faktura_forfaller + 90 from public.abonnemang a where a.forening_id = f)
  end
$$;

create or replace function public.far_avsluta(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.far_skriva(f) or coalesce(public.respit_till(f) >= current_date, false)
$$;

-- Som mina_styrelser, men med respiten. Används bara för attest och svar till medlemmar.
create or replace function public.mina_styrelser_med_respit() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.forening_id from public.roller r join public.personer p on p.id = r.person_id
  where p.auth_user_id = auth.uid() and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
    and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
    and public.far_avsluta(r.forening_id)
$$;
revoke execute on function public.respit_till(uuid), public.far_avsluta(uuid), public.mina_styrelser_med_respit() from public, anon;
grant execute on function public.respit_till(uuid), public.far_avsluta(uuid), public.mina_styrelser_med_respit() to authenticated, service_role;

drop policy "attestera själv" on public.attester;
create policy "attestera själv" on public.attester for insert to authenticated
  with check (forening_id in (select public.mina_styrelser_med_respit()) and person_id = public.min_person_id());

create or replace function public.svara_arende(p_arende uuid, p_svar text, p_via text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.arenden;
begin
  select * into a from public.arenden where id = p_arende for update;
  if not found or a.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Ärendet finns inte' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_svar, ''))) < 2 or length(p_svar) > 4000 then
    raise exception 'Skriv svaret till medlemmen' using errcode = '22023';
  end if;
  if p_via is null or p_via not in ('epost', 'brev', 'telefon') then
    raise exception 'Välj hur svaret når medlemmen' using errcode = '22023';
  end if;
  if a.svar is not null then
    raise exception 'Ärendet är redan besvarat. Svaret som gick ut står kvar vid ärendet.' using errcode = '23505';
  end if;
  update public.arenden
     set svar = trim(p_svar), svar_via = p_via, besvarad = now(), besvarad_av = public.min_person_id(),
         status = case when status = 'nytt' then 'pagar' else status end
   where id = p_arende;
end $$;

-- ---------------------------------------------------------------- 3. Inbjudan till en bestämd e-postadress
-- Adressen bestäms när inbjudan skapas. Länken fungerar bara för den som loggar in med just den adressen.
drop function public.bjud_in(uuid, text, date);
create function public.bjud_in(p_forening uuid, p_roll text, p_epost text, p_mandat_till date default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  e text := lower(trim(coalesce(p_epost, '')));
begin
  if not public.far_hantera_roller(p_forening) then
    raise exception 'Bara ordföranden eller en firmatecknare kan bjuda in' using errcode = '42501';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 254 then
    raise exception 'Skriv e-postadressen till den du bjuder in' using errcode = '22023';
  end if;
  insert into public.inbjudningar (forening_id, nyckel_hash, roll, mandat_till, inbjuden_av, epost)
    values (p_forening, sha256(convert_to(nyckel, 'UTF8')), p_roll, p_mandat_till, public.min_person_id(), e);
  return nyckel;
end $$;
revoke execute on function public.bjud_in(uuid, text, text, date) from public, anon;
grant execute on function public.bjud_in(uuid, text, text, date) to authenticated;

-- Den inbjudna ser vem som bjöd in, så att inbjudan går att känna igen.
drop function public.inbjudan_info(text);
create function public.inbjudan_info(p_nyckel text)
returns table (forening text, roll text, giltig_till timestamptz, inbjuden_av text)
language sql stable security definer set search_path = '' as $$
  select f.namn, i.roll, i.giltig_till, p.namn
  from public.inbjudningar i
  join public.foreningar f on f.id = i.forening_id
  left join public.personer p on p.id = i.inbjuden_av
  where p_nyckel is not null and length(p_nyckel) = 64
    and i.nyckel_hash = sha256(convert_to(p_nyckel, 'UTF8')) and i.anvand is null and i.giltig_till > now()
$$;
revoke execute on function public.inbjudan_info(text) from public;
grant execute on function public.inbjudan_info(text) to anon, authenticated;

-- Ordförandens inbjudan när vi lägger upp en förening gäller en adress och sju dagar.
drop function public.admin_ny_forening(text, text, text, int);
create function public.admin_ny_forening(p_namn text, p_orgnr text, p_typ text, p_prov_dagar int, p_epost text)
returns table (forening_id uuid, inbjudan text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  ny uuid;
  nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  e text := lower(trim(coalesce(p_epost, '')));
begin
  if p_prov_dagar < 1 or p_prov_dagar > 90 then raise exception 'En provperiod kan vara 1 till 90 dagar' using errcode = '22023'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 254 then
    raise exception 'Skriv ordförandens e-postadress' using errcode = '22023';
  end if;
  insert into public.foreningar (namn, orgnr, typ, verifierad) values (trim(p_namn), p_orgnr, p_typ, now()) returning id into ny;
  update public.abonnemang set prov_till = current_date + p_prov_dagar where abonnemang.forening_id = ny;
  insert into public.inbjudningar (forening_id, nyckel_hash, roll, giltig_till, epost)
    values (ny, sha256(convert_to(nyckel, 'UTF8')), 'ordforande', now() + interval '7 days', e);
  return query select ny, nyckel;
end $$;
revoke execute on function public.admin_ny_forening(text, text, text, int, text) from public, anon, authenticated;
grant execute on function public.admin_ny_forening(text, text, text, int, text) to service_role;

-- ---------------------------------------------------------------- 4. Beställning med stöd av ett styrelsebeslut
-- Ordföranden eller en firmatecknare beställer som förut. En annan ordinarie ledamot kan beställa
-- om den skriver vilket styrelsebeslut beställningen bygger på. Beslutet sparas med beställningen.
alter table public.abonnemang add column bestallt_enligt text check (bestallt_enligt is null or length(bestallt_enligt) <= 200);
comment on column public.abonnemang.bestallt_enligt is 'Styrelsebeslutet som beställningen bygger på, till exempel protokoll och paragraf.';

drop function public.bestall(uuid, int, text, text, text, text, text);
create function public.bestall(p_forening uuid, p_hushall int, p_fakturaadress text, p_leverans text,
  p_mottagare text, p_referens text, p_villkor_version text, p_beslut text default null) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id();
  typ text := (select f.typ from public.foreningar f where f.id = p_forening);
  pris numeric;
  m text := lower(trim(coalesce(p_mottagare, '')));
  beslut text := nullif(trim(coalesce(p_beslut, '')), '');
  ordinarie boolean := exists (
    select 1 from public.roller r
    where r.forening_id = p_forening and r.person_id = jag
      and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
      and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date));
begin
  if not public.far_hantera_roller(p_forening) then
    if not ordinarie then
      raise exception 'Bara ordinarie ledamöter i styrelsen kan beställa' using errcode = '42501';
    end if;
    if beslut is null or length(beslut) < 3 then
      raise exception 'Skriv vilket styrelsebeslut beställningen bygger på, till exempel protokoll och paragraf' using errcode = '22023';
    end if;
  end if;
  if length(beslut) > 200 then
    raise exception 'Skriv styrelsebeslutet kortare' using errcode = '22023';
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
    raise exception 'Föreningen har redan beställt Styrsam' using errcode = '22023';
  end if;
  pris := public.pris_per_ar(typ, p_hushall);
  insert into public.abonnemang (forening_id) values (p_forening) on conflict (forening_id) do nothing;
  update public.abonnemang set
    hushall = p_hushall, fakturaadress = trim(p_fakturaadress), leverans = p_leverans, mottagare = m,
    referens = nullif(trim(coalesce(p_referens, '')), ''), pris_per_ar = pris, villkor_version = trim(p_villkor_version),
    bestalld = now(), bestalld_av = jag, bestalld_av_namn = (select namn from public.personer where id = jag),
    bestallt_enligt = beslut
  where forening_id = p_forening;
  return pris;
end $$;
revoke execute on function public.bestall(uuid, int, text, text, text, text, text, text) from public, anon;
grant execute on function public.bestall(uuid, int, text, text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------- 5. Föreningen väljer om suppleanter attesterar
-- Sätts av oss enligt styrelsens beslut, liksom beloppsgränsen. Utan beslut attesterar bara ordinarie ledamöter.
alter table public.attestordning add column suppleanter_attesterar boolean not null default false;
comment on column public.attestordning.suppleanter_attesterar is 'Om styrelsen beslutat att suppleanter får attestera.';

create or replace function public.prova_attest() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; behorig boolean; suppleanter boolean;
begin
  select * into f from public.fakturor where id = new.faktura_id and forening_id = new.forening_id for update;
  if not found or f.status <> 'att_attestera' then
    raise exception 'Fakturan kan inte attesteras nu' using errcode = '42501';
  end if;
  suppleanter := coalesce((select a.suppleanter_attesterar from public.attestordning a where a.forening_id = f.forening_id), false);
  select exists (select 1 from public.roller r
                 where r.forening_id = f.forening_id and r.person_id = new.person_id
                   and (r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot') or (suppleanter and r.roll = 'suppleant'))
                   and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date))
    into behorig;
  if new.person_id is null or not behorig then
    raise exception 'Bara ledamöter som styrelsen gett rätt att attestera kan attestera' using errcode = '42501';
  end if;
  if f.inlagd_av is not null and f.inlagd_av = new.person_id then
    raise exception 'Du lade in fakturan själv. En annan ledamot attesterar den.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.prova_attest() from public, anon, authenticated;

-- ---------------------------------------------------------------- 7. Ny nyckel till formuläret
-- Om länken eller QR-koden sprids där den inte ska kan styrelsen byta den. Den gamla slutar fungera direkt.
create or replace function public.ny_formularnyckel(p_forening uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ny text := replace(gen_random_uuid()::text, '-', '');
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen kan byta formulärets länk' using errcode = '42501';
  end if;
  update public.foreningar set formular_nyckel = ny where id = p_forening;
  return ny;
end $$;
revoke execute on function public.ny_formularnyckel(uuid) from public, anon;
grant execute on function public.ny_formularnyckel(uuid) to authenticated;

-- ---------------------------------------------------------------- 8. Gallringen körs varje natt
-- Gamla ärenden, besöksdagar och föreningar som aldrig kontrollerades tas bort av databasen själv.
-- Om pg_cron inte finns, till exempel i en lokal testdatabas, hoppar vi över schemat.
do $outer$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('styrsam-rensa-arenden', '17 2 * * *', 'select public.rensa_gamla_arenden()');
      perform cron.schedule('styrsam-rensa-besok', '23 2 * * *', 'select public.rensa_besok()');
      perform cron.schedule('styrsam-rensa-overifierade', '29 2 * * *', 'select public.rensa_overifierade()');
    exception when others then
      raise notice 'Gallringen schemalades inte: %', sqlerrm;
    end;
  end if;
end $outer$;

-- ---------------------------------------------------------------- 9. Nya priser
-- Exklusive moms. Mjukare steg för bostadsrättsföreningar, och samfälligheter efter antal fastigheter.
-- Samma tabell finns i src/pris.ts, och testet i rls_test.sql jämför dem.
create or replace function public.pris_per_ar(p_typ text, p_hushall int) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when p_typ = 'samfallighet' then
      case when p_hushall <= 30 then 1200 when p_hushall <= 100 then 2400 else 3600 end
    when p_hushall <= 15 then 1600
    when p_hushall <= 30 then 2800
    when p_hushall <= 50 then 4000
    when p_hushall <= 80 then 5600
    when p_hushall <= 120 then 7200
    else 9600
  end::numeric
$$;

-- ---------------------------------------------------------------- 10. Jour och förvaltare
-- Står i medlemmarnas formulär och på anslaget, så att den som har en vattenläcka ringer rätt nummer direkt.
alter table public.foreningar
  add column jour_telefon text check (jour_telefon is null or jour_telefon ~ '^[0-9 +()-]{6,20}$'),
  add column forvaltare text check (forvaltare is null or length(forvaltare) <= 200);
grant update (jour_telefon, forvaltare) on public.foreningar to authenticated;

-- Formuläret får föreningens namn, om det är en samfällighet och jourens nummer. Inget annat.
create or replace function public.formular_info(p_nyckel text)
returns table (namn text, typ text, jour_telefon text)
language sql stable security definer set search_path = '' as $$
  select f.namn, f.typ, f.jour_telefon from public.foreningar f
  where p_nyckel is not null and length(p_nyckel) = 32 and f.formular_nyckel = p_nyckel and f.verifierad is not null
$$;
revoke execute on function public.formular_info(text) from public;
grant execute on function public.formular_info(text) to anon, authenticated;
