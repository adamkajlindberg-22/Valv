-- Valv: ärenden från medlemmarna, lån och nyckeltal, föreningsprofilen och kontroller av leverantörer.
-- Samma regler som i grundschemat: radnivåskydd på allt, bara styrelsen skriver, allt loggas.
-- Föreningsprofilen är det enda som kan läsas utan inloggning, och bara via en tidsbegränsad länk.

-- ---------------------------------------------------------------- ärenden

alter table public.arenden
  add column kategori text not null default 'ovrigt'
    check (kategori in ('andrahand', 'felanmalan', 'renovering', 'fraga', 'storning', 'overlatelse', 'ovrigt')),
  add column kanal text check (kanal in ('epost', 'sms', 'brev', 'formular', 'telefon')),
  add column medlem_id uuid references public.medlemmar (id) on delete set null,
  add column meddelande text,
  add column ai_forslag text,                       -- alltid märkt som förslag i gränssnittet
  add column ai_kallor jsonb not null default '[]', -- [{namn, utdrag, dokument_id}]
  add column ai_skott boolean not null default false, -- Valv har skött ärendet själv enligt avtal
  add column avslutad timestamptz;
create index arenden_oppna on public.arenden (forening_id, status) where status <> 'klart';
create index arenden_avslutade on public.arenden (avslutad) where avslutad is not null;

-- Personuppgifter i ärenden sparas inte längre än behövs: två år efter avslut.
-- Körs varje natt av ett schemalagt jobb (pg_cron i Supabase).
create or replace function public.rensa_gamla_arenden() returns integer
language sql security definer set search_path = '' as $$
  with bort as (
    delete from public.arenden where avslutad < now() - interval '2 years' returning 1
  )
  select count(*)::integer from bort
$$;

-- ---------------------------------------------------------------- lån och nyckeltal

create table public.lan (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  namn text not null,
  kreditgivare text,
  belopp numeric(14, 0) not null check (belopp >= 0),
  ranta numeric(5, 3) not null check (ranta >= 0 and ranta < 30),
  bunden_till date,                                -- null betyder rörlig ränta
  skapad timestamptz not null default now()
);
create index lan_forening on public.lan (forening_id);

-- Underlaget för årsredovisningens nyckeltal, ett räkenskapsår per rad.
create table public.arsbokslut (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  ar integer not null check (ar between 1900 and 2200),
  boarea_bostadsratt numeric(10, 1) not null check (boarea_bostadsratt > 0),
  arsavgifter numeric(14, 0) not null,
  totala_intakter numeric(14, 0) not null,
  skuld numeric(14, 0) not null,
  sparande numeric(14, 0) not null,
  energikostnad numeric(14, 0) not null,
  unique (forening_id, ar)
);

create view public.nyckeltal with (security_invoker = true) as
  select forening_id, ar,
    round(arsavgifter / boarea_bostadsratt) as arsavgift_per_kvm,
    round(skuld / boarea_bostadsratt) as skuld_per_kvm,
    round(sparande / boarea_bostadsratt) as sparande_per_kvm,
    round(skuld * 0.01 / nullif(arsavgifter, 0) * 100, 1) as rantekanslighet_procent,
    round(energikostnad / boarea_bostadsratt) as energikostnad_per_kvm,
    round(arsavgifter / nullif(totala_intakter, 0) * 100, 1) as arsavgifternas_andel_procent
  from public.arsbokslut;

-- ---------------------------------------------------------------- föreningsprofilen

create table public.foreningsprofil (
  forening_id uuid primary key references public.foreningar (id) on delete cascade,
  fakta jsonb not null default '[]',               -- [{fraga, svar}]
  godkand_datum date,
  godkand_av uuid[] not null default '{}'          -- personer
);

-- En länk till en mäklare eller bank. Bara ett hashvärde av länkens nyckel sparas.
create table public.profil_delningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  nyckel_hash bytea not null unique,
  mottagare text,
  giltig_till timestamptz not null default now() + interval '30 days',
  skapad_av uuid references public.personer (id) default public.min_person_id(),
  skapad timestamptz not null default now(),
  check (giltig_till <= skapad + interval '90 days')
);
create index profil_delningar_forening on public.profil_delningar (forening_id);

create table public.profil_visningar (
  id bigint generated always as identity primary key,
  delning_id uuid not null references public.profil_delningar (id) on delete cascade,
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  tid timestamptz not null default now()
);
create index profil_visningar_forening on public.profil_visningar (forening_id, tid desc);

-- Styrelsen skapar en länk. Nyckeln visas en gång och sparas bara som hash.
create or replace function public.skapa_profillank(p_forening uuid, p_mottagare text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); -- 64 tecken, 244 slumpbitar
begin
  if not public.ar_styrelse(p_forening) then
    raise exception 'Bara styrelsen kan dela föreningsprofilen' using errcode = '42501';
  end if;
  insert into public.profil_delningar (forening_id, nyckel_hash, mottagare)
    values (p_forening, sha256(convert_to(nyckel, 'UTF8')), left(p_mottagare, 200));
  return nyckel;
end $$;

-- Det enda som kan anropas utan inloggning. Ger profilen och inget annat, och loggar visningen.
create or replace function public.hamta_profil(p_nyckel text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.profil_delningar;
  svar jsonb;
begin
  if p_nyckel is null or length(p_nyckel) <> 64 then return null; end if;
  select * into d from public.profil_delningar
    where nyckel_hash = sha256(convert_to(p_nyckel, 'UTF8')) and giltig_till > now();
  if not found then return null; end if;

  select jsonb_build_object(
    'forening', jsonb_build_object('namn', f.namn, 'orgnr', f.orgnr, 'typ', f.typ),
    'fakta', coalesce(p.fakta, '[]'::jsonb),
    'godkand_datum', p.godkand_datum,
    'nyckeltal', (select to_jsonb(n) - 'forening_id' from public.nyckeltal n where n.forening_id = f.id order by n.ar desc limit 1),
    'underhall', coalesce((select jsonb_agg(jsonb_build_object('ar', u.planerat_ar, 'komponent', u.komponent, 'atgard', u.atgard) order by u.planerat_ar)
                           from public.underhall u
                           where u.forening_id = f.id and not u.genomfort and u.planerat_ar >= extract(year from now())), '[]'::jsonb)
  ) into svar
  from public.foreningar f left join public.foreningsprofil p on p.forening_id = f.id
  where f.id = d.forening_id;

  insert into public.profil_visningar (delning_id, forening_id) values (d.id, d.forening_id);
  return svar;
end $$;

-- ---------------------------------------------------------------- kontroller av leverantörer

-- Bedrägerivakten sparar varje kontroll: vem äger bankgirot, F-skatt, bolagets status.
create table public.leverantorskontroller (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  leverantor_id uuid not null references public.leverantorer (id) on delete cascade,
  typ text not null check (typ in ('bankgiro_agare', 'f_skatt', 'bolagsstatus', 'ringd_pa_avtalets_nummer')),
  resultat text not null check (resultat in ('stammer', 'avviker', 'okant')),
  detalj text,
  kalla text not null,                              -- t.ex. Bankgirot, Skatteverket, Bolagsverket, ledamot
  kontrollerad timestamptz not null default now()
);
create index leverantorskontroller_lev on public.leverantorskontroller (leverantor_id, kontrollerad desc);
create index leverantorskontroller_forening on public.leverantorskontroller (forening_id);

-- ---------------------------------------------------------------- kopplingar till andra system

-- Vilka kopplingar föreningen har slagit på. Nycklar och lösenord ligger aldrig här, utan i Supabase Vault.
create table public.kopplingar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  typ text not null check (typ in ('bolagsverket', 'bankgirot', 'skatteverket', 'lantmateriet', 'forvaltare_sie', 'bank_las', 'e_faktura', 'digital_brevlada', 'energidata', 'bankid')),
  status text not null default 'av' check (status in ('av', 'pa', 'fel')),
  senast_hamtat timestamptz,
  meddelande text,
  unique (forening_id, typ)
);

-- ---------------------------------------------------------------- skydd, loggning och rättigheter

do $$
declare t text;
begin
  foreach t in array array['lan', 'arsbokslut', 'foreningsprofil', 'profil_delningar', 'leverantorskontroller', 'kopplingar'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "läsa" on public.%I for select to authenticated using (public.har_roll(forening_id))', t);
    execute format('create policy "styrelsen skapar" on public.%I for insert to authenticated with check (public.ar_styrelse(forening_id))', t);
    execute format('create policy "styrelsen ändrar" on public.%I for update to authenticated using (public.ar_styrelse(forening_id)) with check (public.ar_styrelse(forening_id))', t);
    execute format('create policy "styrelsen tar bort" on public.%I for delete to authenticated using (public.ar_styrelse(forening_id))', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.logga()', t || '_logg', t);
  end loop;
end $$;

-- Länkarna skapas bara via skapa_profillank, så att nyckeln aldrig sparas i klartext.
drop policy "styrelsen skapar" on public.profil_delningar;
drop policy "styrelsen ändrar" on public.profil_delningar;
revoke insert, update on public.profil_delningar from authenticated;

-- Visningarna skrivs bara av hamta_profil och kan läsas av styrelsen.
alter table public.profil_visningar enable row level security;
create policy "läsa" on public.profil_visningar for select to authenticated using (public.har_roll(forening_id));
revoke insert, update, delete, truncate on public.profil_visningar from authenticated;

revoke all on public.lan, public.arsbokslut, public.foreningsprofil, public.profil_delningar,
  public.profil_visningar, public.leverantorskontroller, public.kopplingar, public.nyckeltal from anon;
grant select on public.nyckeltal to authenticated;

revoke execute on function public.rensa_gamla_arenden(), public.skapa_profillank(uuid, text), public.hamta_profil(text) from public, anon, authenticated;
grant execute on function public.skapa_profillank(uuid, text) to authenticated;
grant execute on function public.hamta_profil(text) to anon, authenticated;
