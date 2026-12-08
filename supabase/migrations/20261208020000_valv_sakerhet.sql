-- Valv: säkerhetsgenomgång december 2026.
-- Täpper till det en oberoende granskning hittade. Varje del har ett test i supabase/tests/rls_test.sql.

-- ---------------------------------------------------------------- 0. Hjälpfunktioner för radnivåskyddet
-- Föreningarna räknas fram en gång per fråga i stället för en gång per rad.
create or replace function public.mina_foreningar() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.forening_id from public.roller r join public.personer p on p.id = r.person_id
  where p.auth_user_id = auth.uid() and r.roll <> 'boende'
    and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
$$;
create or replace function public.mina_styrelser() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.forening_id from public.roller r join public.personer p on p.id = r.person_id
  where p.auth_user_id = auth.uid() and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
    and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
$$;


-- ---------------------------------------------------------------- 1. Ingen kan kapa en förenings organisationsnummer
-- En ny förening är overifierad tills servern har kontrollerat hos Bolagsverket att den som skapade den
-- sitter i styrelsen. Bara verifierade föreningar låser sitt organisationsnummer, så den som hittar på
-- ett nummer kan aldrig stänga ute den riktiga föreningen. Overifierade föreningar tas bort efter sju dagar.
alter table public.foreningar
  add column verifierad timestamptz,
  add column skapad_av uuid references public.personer (id) on delete set null;
alter table public.foreningar drop constraint foreningar_orgnr_key;
create unique index foreningar_orgnr_verifierad on public.foreningar (orgnr) where verifierad is not null;
create unique index foreningar_en_overifierad_per_orgnr_och_person on public.foreningar (orgnr, skapad_av) where verifierad is null;

create or replace function public.skapa_forening(p_namn text, p_orgnr text, p_typ text default 'brf') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  ny uuid;
  jag uuid := public.min_person_id();
begin
  if jag is null then
    raise exception 'Logga in och skapa din profil först' using errcode = '42501';
  end if;
  if (select count(*) from public.foreningar where skapad_av = jag and verifierad is null) >= 3 then
    raise exception 'Du har redan föreningar som väntar på kontroll' using errcode = '42501';
  end if;
  begin
    insert into public.foreningar (namn, orgnr, typ, skapad_av) values (p_namn, p_orgnr, p_typ, jag) returning id into ny;
  exception when unique_violation or check_violation then
    -- Samma svar oavsett orsak, så att ingen kan pröva sig fram till vilka föreningar som använder Valv.
    raise exception 'Föreningen kunde inte skapas. Ring oss så hjälper vi dig.' using errcode = '22023';
  end;
  insert into public.roller (forening_id, person_id, roll, firmatecknare) values (ny, jag, 'ordforande', false);
  return ny;
end $$;

-- Anropas av servern (service role) när Bolagsverket bekräftat styrelse och firmatecknare.
create or replace function public.verifiera_forening(p_forening uuid, p_firmatecknare uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.foreningar set verifierad = now() where id = p_forening and verifierad is null;
  update public.roller set firmatecknare = true where forening_id = p_forening and person_id = any (p_firmatecknare);
  delete from public.foreningar f where f.orgnr = (select orgnr from public.foreningar where id = p_forening) and f.verifierad is null;
end $$;

create or replace function public.rensa_overifierade() returns integer
language sql security definer set search_path = '' as $$
  with bort as (delete from public.foreningar where verifierad is null and skapad < now() - interval '7 days' returning 1)
  select count(*)::integer from bort
$$;

-- Namn och organisationsnummer kommer från Bolagsverket. Styrelsen ändrar bara det som är föreningens eget.
revoke update on public.foreningar from authenticated;
grant update (adress, byggar, antal_lagenheter, rakenskapsar_startmanad) on public.foreningar to authenticated;

-- Inloggningssättet sätts av servern efter BankID, aldrig av användaren.
revoke insert on public.personer from authenticated;
grant insert (auth_user_id, namn, epost, telefon) on public.personer to authenticated;
alter table public.personer alter column inloggningssatt set default 'epostkod';

-- ---------------------------------------------------------------- 2. Bara BankID kan justera ett protokoll
-- Status, signaturer och tidpunkt sätts bara av servern när BankID-signaturerna är kontrollerade.
revoke insert, update on public.protokoll from authenticated;
grant insert (forening_id, mote_id, text, ai_utkast) on public.protokoll to authenticated;
grant update (text, ai_utkast) on public.protokoll to authenticated;

create or replace function public.skicka_for_justering(p_protokoll uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.protokoll set status = 'for_justering'
  where id = p_protokoll and status = 'utkast' and public.ar_styrelse(forening_id);
  if not found then raise exception 'Protokollet kan inte skickas för justering' using errcode = '42501'; end if;
end $$;

-- Anropas av servern (service role) efter kontrollerade BankID-signaturer från alla justerare.
create or replace function public.registrera_justering(p_protokoll uuid, p_signaturer jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_signaturer) <> 'array' or jsonb_array_length(p_signaturer) < 2 then
    raise exception 'Minst två signaturer krävs';
  end if;
  update public.protokoll set status = 'justerat', signaturer = p_signaturer, justerat_tid = now()
  where id = p_protokoll and status = 'for_justering';
  if not found then raise exception 'Protokollet väntar inte på justering'; end if;
end $$;

-- Ett justerat protokoll är låst, utom när hela föreningen tas bort.
create or replace function public.las_justerat() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'justerat' then
    if tg_op = 'DELETE' and not exists (select 1 from public.foreningar where id = old.forening_id) then
      return old;
    end if;
    raise exception 'Protokollet är justerat och kan inte ändras' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------- 3. Personer syns bara för den egna styrelsen
drop policy "läsa sig själv och sin styrelse" on public.personer;
create policy "läsa sig själv och sin styrelse" on public.personer for select to authenticated
  using (auth_user_id = (select auth.uid()) or exists (
    select 1 from public.roller r
    where r.person_id = personer.id
      and r.roll <> 'boende'
      and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
      and r.forening_id in (select public.mina_foreningar())));

-- ---------------------------------------------------------------- 4. Roller: inbjudan i stället för att lägga till vem som helst
-- Den som bjuds in måste själv logga in och tacka ja. Ingen kan ge sig själv en roll eller lägga in en främling.
create table public.inbjudningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  nyckel_hash bytea not null unique,
  roll text not null check (roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant', 'revisor', 'forvaltare', 'valberedning')),
  mandat_fran date not null default current_date,
  mandat_till date,
  inbjuden_av uuid references public.personer (id) on delete set null,
  giltig_till timestamptz not null default now() + interval '14 days',
  anvand timestamptz,
  check (mandat_till is null or mandat_till >= mandat_fran)
);
alter table public.inbjudningar enable row level security;
create policy "läsa" on public.inbjudningar for select to authenticated using (public.far_hantera_roller(forening_id));
create policy "ta bort" on public.inbjudningar for delete to authenticated using (public.far_hantera_roller(forening_id));
revoke insert, update on public.inbjudningar from authenticated;
revoke all on public.inbjudningar from anon;

create or replace function public.bjud_in(p_forening uuid, p_roll text, p_mandat_till date default null) returns text
language plpgsql security definer set search_path = '' as $$
declare nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.far_hantera_roller(p_forening) then
    raise exception 'Bara ordföranden eller en firmatecknare kan bjuda in' using errcode = '42501';
  end if;
  insert into public.inbjudningar (forening_id, nyckel_hash, roll, mandat_till, inbjuden_av)
    values (p_forening, sha256(convert_to(nyckel, 'UTF8')), p_roll, p_mandat_till, public.min_person_id());
  return nyckel;
end $$;

create or replace function public.tacka_ja(p_nyckel text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.inbjudningar;
  jag uuid := public.min_person_id();
begin
  if jag is null then raise exception 'Logga in först' using errcode = '42501'; end if;
  update public.inbjudningar set anvand = now()
    where nyckel_hash = sha256(convert_to(coalesce(p_nyckel, ''), 'UTF8')) and anvand is null and giltig_till > now()
    returning * into i;
  if not found then raise exception 'Inbjudan gäller inte längre' using errcode = '22023'; end if;
  insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till)
    values (i.forening_id, jag, i.roll, i.mandat_fran, i.mandat_till)
    on conflict (forening_id, person_id, roll) do update set mandat_fran = excluded.mandat_fran, mandat_till = excluded.mandat_till;
  return i.forening_id;
end $$;

-- Roller läggs bara till via inbjudan. Firmateckning sätts bara av servern från Bolagsverket.
drop policy "ordförande och firmatecknare lägger till" on public.roller;
revoke insert, update on public.roller from authenticated;
grant update (roll, mandat_fran, mandat_till) on public.roller to authenticated;
drop policy "ordförande och firmatecknare ändrar" on public.roller;
create policy "ordförande och firmatecknare ändrar andras roller" on public.roller for update to authenticated
  using (public.far_hantera_roller(forening_id) and person_id <> public.min_person_id())
  with check (public.far_hantera_roller(forening_id) and person_id <> public.min_person_id() and roll <> 'boende');
alter table public.roller add constraint roller_mandat_ordning check (mandat_till is null or mandat_till >= mandat_fran);

-- Bara styrelsens ordförande och firmatecknare hanterar roller. En revisor kan aldrig göra det.
create or replace function public.far_hantera_roller(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roller r
    join public.personer p on p.id = r.person_id
    where p.auth_user_id = auth.uid()
      and r.forening_id = f
      and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
      and (r.roll = 'ordforande' or r.firmatecknare)
      and r.mandat_fran <= current_date
      and (r.mandat_till is null or r.mandat_till >= current_date)
  )
$$;

-- Föreningen får aldrig stå utan någon som kan hantera roller.
create or replace function public.skydda_sista_ordforande() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.foreningar where id = old.forening_id) then return null; end if;
  if not exists (
    select 1 from public.roller r where r.forening_id = old.forening_id
      and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
      and (r.roll = 'ordforande' or r.firmatecknare)
      and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
  ) then
    raise exception 'Föreningen måste ha minst en ordförande eller firmatecknare kvar' using errcode = '42501';
  end if;
  return null;
end $$;
create constraint trigger roller_sista_ordforande after update or delete on public.roller
  deferrable initially deferred for each row execute function public.skydda_sista_ordforande();

-- ---------------------------------------------------------------- 5. Föreningar och personer går att radera (GDPR)
create or replace function public.logga() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rad jsonb := to_jsonb(coalesce(new, old));
  f uuid := case when tg_table_name = 'foreningar' then (rad ->> 'id')::uuid else (rad ->> 'forening_id')::uuid end;
  falt text[];
begin
  -- När hela föreningen tas bort försvinner också dess logg. Inget att logga då.
  if tg_op = 'DELETE' and (tg_table_name = 'foreningar' or not exists (select 1 from public.foreningar where id = f)) then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into falt
    from jsonb_each(to_jsonb(new)) n
    where n.value is distinct from (to_jsonb(old) -> n.key);
  end if;
  insert into public.logg (forening_id, person_id, tabell, rad_id, handling, andrade_falt)
  values (f, public.min_person_id(), tg_table_name, (rad ->> 'id')::uuid, lower(tg_op), falt);
  return null;
end $$;

alter table public.logg drop constraint logg_person_id_fkey,
  add constraint logg_person_id_fkey foreign key (person_id) references public.personer (id) on delete set null;
alter table public.beslut drop constraint beslut_ansvarig_person_id_fkey,
  add constraint beslut_ansvarig_person_id_fkey foreign key (ansvarig_person_id) references public.personer (id) on delete set null;
alter table public.arenden drop constraint arenden_ansvarig_person_id_fkey,
  add constraint arenden_ansvarig_person_id_fkey foreign key (ansvarig_person_id) references public.personer (id) on delete set null;
alter table public.profil_delningar drop constraint profil_delningar_skapad_av_fkey,
  add constraint profil_delningar_skapad_av_fkey foreign key (skapad_av) references public.personer (id) on delete set null;
create index logg_person on public.logg (person_id);

-- ---------------------------------------------------------------- 6. Rader kan inte peka in i en annan förening
alter table public.moten add constraint moten_forening_id_id unique (forening_id, id);
alter table public.dokument add constraint dokument_forening_id_id unique (forening_id, id);
alter table public.medlemmar add constraint medlemmar_forening_id_id unique (forening_id, id);
alter table public.leverantorer add constraint leverantorer_forening_id_id unique (forening_id, id);
alter table public.protokoll drop constraint protokoll_mote_id_fkey,
  add constraint protokoll_mote foreign key (forening_id, mote_id) references public.moten (forening_id, id);
alter table public.beslut drop constraint beslut_mote_id_fkey,
  add constraint beslut_mote foreign key (forening_id, mote_id) references public.moten (forening_id, id) on delete set null (mote_id);
alter table public.avtal drop constraint avtal_dokument_id_fkey,
  add constraint avtal_dokument foreign key (forening_id, dokument_id) references public.dokument (forening_id, id) on delete set null (dokument_id);
alter table public.arenden drop constraint arenden_medlem_id_fkey,
  add constraint arenden_medlem foreign key (forening_id, medlem_id) references public.medlemmar (forening_id, id) on delete set null (medlem_id);
alter table public.leverantorskontroller drop constraint leverantorskontroller_leverantor_id_fkey,
  add constraint leverantorskontroller_leverantor foreign key (forening_id, leverantor_id) references public.leverantorer (forening_id, id) on delete cascade;
create index protokoll_mote on public.protokoll (forening_id, mote_id);
create index beslut_mote on public.beslut (forening_id, mote_id);

-- ---------------------------------------------------------------- 7. Snabbt radnivåskydd även med stora tabeller
do $$
declare t text;
begin
  foreach t in array array['medlemmar','moten','protokoll','beslut','arenden','dokument','avtal','leverantorer','arshjul','underhall','utskick',
                           'lan','arsbokslut','foreningsprofil','profil_delningar','leverantorskontroller','kopplingar'] loop
    execute format('drop policy "läsa" on public.%I', t);
    execute format('create policy "läsa" on public.%I for select to authenticated using (forening_id in (select public.mina_foreningar()))', t);
    execute format('drop policy if exists "styrelsen skapar" on public.%I', t);
    execute format('drop policy if exists "styrelsen ändrar" on public.%I', t);
    execute format('drop policy "styrelsen tar bort" on public.%I', t);
    execute format('create policy "styrelsen tar bort" on public.%I for delete to authenticated using (forening_id in (select public.mina_styrelser()))', t);
    if t <> 'profil_delningar' then
      execute format('create policy "styrelsen skapar" on public.%I for insert to authenticated with check (forening_id in (select public.mina_styrelser()))', t);
      execute format('create policy "styrelsen ändrar" on public.%I for update to authenticated using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()))', t);
    end if;
  end loop;
end $$;
drop policy "läsa logg" on public.logg;
create policy "läsa logg" on public.logg for select to authenticated using (forening_id in (select public.mina_foreningar()));

-- ---------------------------------------------------------------- 8. Filer i Supabase Storage följer samma regler
-- Varje fil ligger under föreningens id: <forening_id>/<filnamn>.
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute $p$create policy "valv läsa" on storage.objects for select to authenticated
      using (bucket_id = 'dokument' and (storage.foldername(name))[1]::uuid in (select public.mina_foreningar()))$p$;
    execute $p$create policy "valv ladda upp" on storage.objects for insert to authenticated
      with check (bucket_id = 'dokument' and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser()))$p$;
    execute $p$create policy "valv ta bort" on storage.objects for delete to authenticated
      using (bucket_id = 'dokument' and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser()))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- 9. Rättigheter, också för det som skapas senare
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon, public;
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.hamta_profil(text) to anon;
grant execute on function public.skapa_forening(text, text, text), public.skicka_for_justering(uuid), public.bjud_in(uuid, text, date),
  public.tacka_ja(text), public.skapa_profillank(uuid, text), public.mina_foreningar(), public.mina_styrelser(),
  public.har_roll(uuid), public.ar_styrelse(uuid), public.far_hantera_roller(uuid), public.min_person_id() to authenticated;
revoke execute on function public.verifiera_forening(uuid, uuid[]), public.registrera_justering(uuid, jsonb),
  public.rensa_overifierade(), public.rensa_gamla_arenden() from authenticated;
