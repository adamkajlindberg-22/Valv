-- Valv: grundschema (steg 3 i huvuddokumentet)
-- Alla tabeller utom personer har forening_id.
-- Radnivåskydd på alla tabeller: en användare läser bara i föreningar där den har en aktiv roll.
-- Bara styrelsens roller får skriva. Revisor, förvaltare och valberedning läser.
-- Personnummer lagras aldrig i klartext och kan inte läsas av inloggade användare.
-- Allt som ändras loggas i logg, utan att värdena sparas.

-- Inga tillägg behövs: gen_random_uuid() och sha256() finns i Postgres själv.

-- ---------------------------------------------------------------- tabeller

create table public.foreningar (
  id uuid primary key default gen_random_uuid(),
  namn text not null,
  orgnr text not null unique check (orgnr ~ '^\d{6}-\d{4}$'),
  typ text not null check (typ in ('brf', 'samfallighet')),
  adress text,
  byggar int check (byggar between 1600 and 2100),
  antal_lagenheter int check (antal_lagenheter >= 0),
  rakenskapsar_startmanad int not null default 1 check (rakenskapsar_startmanad between 1 and 12),
  skapad timestamptz not null default now()
);

create table public.personer (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,               -- auth.users.id
  namn text not null,
  epost text,
  telefon text,
  inloggningssatt text not null default 'bankid' check (inloggningssatt in ('bankid', 'epostkod')),
  -- HMAC av personnumret från BankID, sätts bara av servern. Används för att känna igen samma person.
  personnummer_hash text unique,
  skapad timestamptz not null default now()
);

create table public.roller (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  roll text not null check (roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant',
                                     'revisor', 'forvaltare', 'valberedning', 'boende')),
  mandat_fran date not null default current_date,
  mandat_till date,                        -- null = tills vidare; passerat datum = ingen behörighet
  firmatecknare boolean not null default false,
  unique (forening_id, person_id, roll)
);

create table public.medlemmar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  lagenhet text not null,                  -- lägenhetsnummer eller fastighetsbeteckning
  andel numeric(8, 5),                     -- andelstal
  namn text not null,
  kontaktvag text not null default 'epost' check (kontaktvag in ('epost', 'sms', 'brev')),
  epost text,
  telefon text,
  postadress text
);

create table public.moten (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  typ text not null check (typ in ('styrelsemote', 'konstituerande', 'stamma', 'extrastamma')),
  datum timestamptz not null,
  plats text,
  kallelse text,
  dagordning jsonb not null default '[]',
  narvaro jsonb not null default '[]'      -- [{person_id, narvarande, jav: [punkt]}]
);

create table public.protokoll (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  mote_id uuid not null references public.moten (id),
  text text not null default '',
  status text not null default 'utkast' check (status in ('utkast', 'for_justering', 'justerat')),
  ai_utkast boolean not null default false, -- märks "Utkast från Valv" tills en människa godkänt
  signaturer jsonb not null default '[]',
  justerat_tid timestamptz
);

create table public.beslut (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  mote_id uuid references public.moten (id),
  paragraf text,
  beslutstext text not null,
  ansvarig_person_id uuid references public.personer (id),
  uppfoljning date,
  status text not null default 'beslutat' check (status in ('beslutat', 'pagar', 'genomfort', 'avbrutet')),
  reservationer jsonb not null default '[]'
);

create table public.arenden (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  rubrik text not null,
  beskrivning text,
  ansvarig_person_id uuid references public.personer (id),
  status text not null default 'nytt' check (status in ('nytt', 'pagar', 'klart')),
  kalla text,                              -- mejl, felanmälan, möte ...
  skapad timestamptz not null default now()
);

create table public.dokument (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  filvag text not null,                    -- sökväg i Supabase Storage, under foreningens mapp
  typ text not null,
  titel text not null,
  datum date,
  utdrag text,
  sok tsvector generated always as (to_tsvector('swedish', coalesce(titel, '') || ' ' || coalesce(utdrag, ''))) stored
);
create index dokument_sok on public.dokument using gin (sok);

create table public.avtal (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  motpart text not null,
  dokument_id uuid references public.dokument (id),
  start date,
  slut date,
  uppsagningstid_manader int check (uppsagningstid_manader >= 0),
  forlangs_automatiskt boolean not null default true
);

create table public.leverantorer (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  namn text not null,
  orgnr text,
  bankgiro text,
  bankgiro_historik jsonb not null default '[]'  -- [{bankgiro, fran, till, kontrollerad_av}]
);

create table public.arshjul (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  handelse text not null,
  datum date not null,
  upprepning text not null default 'arligen' check (upprepning in ('ingen', 'arligen', 'vart_tredje_ar', 'vart_sjatte_ar', 'vart_tionde_ar')),
  typ text not null default 'lag' check (typ in ('lag', 'mote', 'avtal', 'hus')),
  ansvarig_person_id uuid references public.personer (id)
);

create table public.underhall (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  komponent text not null,
  atgard text not null,
  planerat_ar int,
  kostnad numeric(14, 0),
  genomfort boolean not null default false,
  kalla text
);

create table public.utskick (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  rubrik text not null,
  innehall text not null,
  mottagare jsonb not null default '"alla"',
  status text not null default 'utkast' check (status in ('utkast', 'skickat', 'angrat')),
  skickat_av uuid references public.personer (id),
  skickat_tid timestamptz
);

-- Loggen: vem gjorde vad och när. Sparar aldrig värden, bara vilka fält som ändrades.
create table public.logg (
  id bigint generated always as identity primary key,
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid references public.personer (id),
  tabell text not null,
  rad_id uuid,
  handling text not null check (handling in ('insert', 'update', 'delete')),
  andrade_falt text[],
  tid timestamptz not null default now()
);
create index logg_forening_tid on public.logg (forening_id, tid desc);

-- Index för radnivåskyddet
create index roller_person on public.roller (person_id, forening_id);
do $$
declare t text;
begin
  foreach t in array array['medlemmar','moten','protokoll','beslut','arenden','dokument','avtal','leverantorer','arshjul','underhall','utskick'] loop
    execute format('create index %I on public.%I (forening_id)', t || '_forening', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- hjälpfunktioner

-- Personen som hör till den inloggade användaren.
create or replace function public.min_person_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.personer where auth_user_id = auth.uid()
$$;

-- Har den inloggade en aktiv roll i föreningen? (valfri roll, även revisor och förvaltare)
create or replace function public.har_roll(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roller r
    join public.personer p on p.id = r.person_id
    where p.auth_user_id = auth.uid()
      and r.forening_id = f
      and r.roll <> 'boende'
      and r.mandat_fran <= current_date
      and (r.mandat_till is null or r.mandat_till >= current_date)
  )
$$;

-- Sitter den inloggade i styrelsen (ledamot eller suppleant)? Bara de får skriva.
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
  )
$$;

-- Ordförande eller firmatecknare: får ändra roller och bjuda in.
create or replace function public.far_hantera_roller(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roller r
    join public.personer p on p.id = r.person_id
    where p.auth_user_id = auth.uid()
      and r.forening_id = f
      and (r.roll = 'ordforande' or r.firmatecknare)
      and r.mandat_fran <= current_date
      and (r.mandat_till is null or r.mandat_till >= current_date)
  )
$$;

-- Välkomstguiden: skapar föreningen och gör den som skapar den till ordförande.
create or replace function public.skapa_forening(p_namn text, p_orgnr text, p_typ text default 'brf') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  ny uuid;
  jag uuid := public.min_person_id();
begin
  if jag is null then
    raise exception 'Logga in och skapa din profil först' using errcode = '42501';
  end if;
  insert into public.foreningar (namn, orgnr, typ) values (p_namn, p_orgnr, p_typ) returning id into ny;
  insert into public.roller (forening_id, person_id, roll, firmatecknare) values (ny, jag, 'ordforande', true);
  return ny;
end $$;

-- ---------------------------------------------------------------- loggning

create or replace function public.logga() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rad jsonb := to_jsonb(coalesce(new, old));
  f uuid := case when tg_table_name = 'foreningar' then (rad ->> 'id')::uuid else (rad ->> 'forening_id')::uuid end;
  falt text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into falt
    from jsonb_each(to_jsonb(new)) n
    where n.value is distinct from (to_jsonb(old) -> n.key);
  end if;
  insert into public.logg (forening_id, person_id, tabell, rad_id, handling, andrade_falt)
  values (f, public.min_person_id(), tg_table_name, (rad ->> 'id')::uuid, lower(tg_op), falt);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['foreningar','roller','medlemmar','moten','protokoll','beslut','arenden','dokument','avtal','leverantorer','arshjul','underhall','utskick'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.logga()', t || '_logg', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- radnivåskydd

alter table public.foreningar enable row level security;
alter table public.personer enable row level security;
alter table public.roller enable row level security;
alter table public.logg enable row level security;

create policy "läsa egen förening" on public.foreningar for select to authenticated using (public.har_roll(id));
create policy "styrelsen ändrar föreningen" on public.foreningar for update to authenticated using (public.ar_styrelse(id)) with check (public.ar_styrelse(id));
-- Nya föreningar skapas bara via skapa_forening().

create policy "läsa sig själv och sin styrelse" on public.personer for select to authenticated
  using (auth_user_id = auth.uid() or exists (
    select 1 from public.roller r where r.person_id = personer.id and public.har_roll(r.forening_id)));
create policy "skapa egen profil" on public.personer for insert to authenticated with check (auth_user_id = auth.uid());
create policy "ändra egen profil" on public.personer for update to authenticated using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());

create policy "läsa roller" on public.roller for select to authenticated using (public.har_roll(forening_id));
create policy "ordförande och firmatecknare lägger till" on public.roller for insert to authenticated with check (public.far_hantera_roller(forening_id));
create policy "ordförande och firmatecknare ändrar" on public.roller for update to authenticated using (public.far_hantera_roller(forening_id)) with check (public.far_hantera_roller(forening_id));
create policy "ordförande och firmatecknare tar bort" on public.roller for delete to authenticated using (public.far_hantera_roller(forening_id));

create policy "läsa logg" on public.logg for select to authenticated using (public.har_roll(forening_id));
-- Ingen får skriva, ändra eller radera i loggen direkt. Bara triggern skriver.

do $$
declare t text;
begin
  foreach t in array array['medlemmar','moten','protokoll','beslut','arenden','dokument','avtal','leverantorer','arshjul','underhall','utskick'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "läsa" on public.%I for select to authenticated using (public.har_roll(forening_id))', t);
    execute format('create policy "styrelsen skapar" on public.%I for insert to authenticated with check (public.ar_styrelse(forening_id))', t);
    execute format('create policy "styrelsen ändrar" on public.%I for update to authenticated using (public.ar_styrelse(forening_id)) with check (public.ar_styrelse(forening_id))', t);
    execute format('create policy "styrelsen tar bort" on public.%I for delete to authenticated using (public.ar_styrelse(forening_id))', t);
  end loop;
end $$;

-- Ett justerat protokoll går inte att ändra eller radera.
create or replace function public.las_justerat() returns trigger
language plpgsql as $$
begin
  if old.status = 'justerat' then
    raise exception 'Protokollet är justerat och kan inte ändras' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger protokoll_las before update or delete on public.protokoll for each row execute function public.las_justerat();

-- ---------------------------------------------------------------- rättigheter

-- Den som inte är inloggad når ingenting.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.skapa_forening(text, text, text) to authenticated;
grant execute on function public.har_roll(uuid), public.ar_styrelse(uuid), public.far_hantera_roller(uuid), public.min_person_id() to authenticated;

-- Loggen kan bara läsas.
revoke insert, update, delete, truncate on public.logg from authenticated;

-- Personnummer: inloggade användare kan aldrig läsa eller skriva kolumnen.
revoke all on public.personer from authenticated;
grant select (id, auth_user_id, namn, epost, telefon, inloggningssatt, skapad) on public.personer to authenticated;
grant insert (auth_user_id, namn, epost, telefon, inloggningssatt) on public.personer to authenticated;
grant update (namn, epost, telefon) on public.personer to authenticated;

-- Avtal: räkna fram sista dag för uppsägning till Avtalskollen.
create view public.avtal_uppsagning with (security_invoker = true) as
  select a.*, (a.slut - make_interval(months => coalesce(a.uppsagningstid_manader, 0)))::date as sag_upp_senast
  from public.avtal a;
grant select on public.avtal_uppsagning to authenticated;
