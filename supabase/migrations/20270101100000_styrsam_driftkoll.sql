-- Styrsam: driftkoll för den som driver Styrsam.
--
-- 1. Styrsams administratörer. Läggs in för hand i SQL-editorn, aldrig från appen.
-- 2. Felrapporter från appen, utan personuppgifter. Vem som helst kan lämna en, bara administratören läser.
-- 3. Kvitto från den nattliga säkerhetskopian, så att driftkollen vet när den senast lyckades.
-- 4. Driftläget: vad som är på plats och vad som saknas.
-- 5. Registreringar från hemsidan: läsa, godkänna och avslå i appen i stället för i SQL-editorn.
-- 6. Synpunkter från Tyck till.
--
-- Inget här ger administratören rätt att läsa föreningarnas fakturor, dokument, ärenden eller protokoll.

-- ---------------------------------------------------------------- 1. Administratörer
create table public.styrsam_admin (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tillagd timestamptz not null default now()
);
alter table public.styrsam_admin enable row level security;
revoke all on public.styrsam_admin from public, anon, authenticated;
comment on table public.styrsam_admin is 'De som driver Styrsam. Läggs in i SQL-editorn: insert into public.styrsam_admin (user_id) values (''…'').';

create function public.ar_styrsam_admin() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return auth.uid() is not null and exists (select 1 from public.styrsam_admin a where a.user_id = auth.uid());
end $$;
revoke execute on function public.ar_styrsam_admin() from public, anon;
grant execute on function public.ar_styrsam_admin() to authenticated;

create function public.krav_styrsam_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.ar_styrsam_admin() then
    raise exception 'Bara den som driver Styrsam kan se det här' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.krav_styrsam_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. Felrapporter
create table public.felrapporter (
  id bigint generated always as identity primary key,
  tid timestamptz not null default now(),
  slag text not null check (slag in ('fel', 'lofte', 'sida')),
  text text not null check (length(text) between 1 and 300),
  plats text check (length(plats) <= 300),
  sida text check (length(sida) <= 40),
  version text check (length(version) <= 40),
  webblasare text check (length(webblasare) <= 40),
  inloggad boolean not null default false
);
create index felrapporter_tid on public.felrapporter (tid);
alter table public.felrapporter enable row level security;
revoke all on public.felrapporter from public, anon, authenticated;
comment on table public.felrapporter is 'Fel som uppstått i appen. Utan namn, e-post, siffror och länknycklar. Gallras efter 90 dagar.';

-- Tar bort det som kan peka ut en person eller öppna en länk: e-post, id, nycklar i adresser och långa siffror.
create function public.fel_tvatta(p text, p_max int, p_siffror boolean default true) returns text
language plpgsql immutable set search_path = '' as $$
declare t text := coalesce(p, '');
begin
  t := regexp_replace(t, '[^[:space:]@<>"'']+@[^[:space:]@<>"'']+', '[e-post]', 'g');
  t := regexp_replace(t, '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', '[id]', 'g');
  t := regexp_replace(t, '(https?://[^[:space:]?#]*)[?#][^[:space:]]*', '\1', 'g');
  t := regexp_replace(t, '(formular|inbjudan|arende|boende|nyheter|nyckel|token|code|access_token|refresh_token)=[^[:space:]&]+', '\1=…', 'gi');
  t := regexp_replace(t, '[0-9a-zA-Z_-]{32,}', '…', 'g');
  if p_siffror then t := regexp_replace(t, '[0-9][0-9 .-]{2,}[0-9]', '#', 'g'); end if;
  t := btrim(regexp_replace(t, '[[:cntrl:]]+', ' ', 'g'));
  return left(t, p_max);
end $$;
revoke execute on function public.fel_tvatta(text, int, boolean) from public, anon, authenticated;

create function public.rapportera_fel(p_slag text, p_text text, p_plats text, p_sida text, p_version text, p_webblasare text)
returns void language plpgsql security definer set search_path = '' as $$
declare t text := public.fel_tvatta(p_text, 300);
begin
  if p_slag not in ('fel', 'lofte', 'sida') or t = '' then return; end if;
  delete from public.felrapporter where tid < now() - interval '90 days';
  -- Högst 300 rapporter i timmen från alla tillsammans. Resten släpps tyst, så att ett fel i en slinga inte fyller tabellen.
  if (select count(*) from public.felrapporter where tid > now() - interval '1 hour') >= 300 then return; end if;
  insert into public.felrapporter (slag, text, plats, sida, version, webblasare, inloggad)
  values (p_slag, t, nullif(public.fel_tvatta(p_plats, 300, false), ''), nullif(left(regexp_replace(coalesce(p_sida, ''), '[^a-z0-9_-]', '', 'g'), 40), ''),
          nullif(left(regexp_replace(coalesce(p_version, ''), '[^a-zA-Z0-9._-]', '', 'g'), 40), ''),
          nullif(left(regexp_replace(coalesce(p_webblasare, ''), '[^a-zA-Z0-9 ._-]', '', 'g'), 40), ''),
          auth.uid() is not null);
end $$;
revoke execute on function public.rapportera_fel(text, text, text, text, text, text) from public;
grant execute on function public.rapportera_fel(text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------- 3. Säkerhetskopians kvitto
create table public.drift_handelser (
  id bigint generated always as identity primary key,
  tid timestamptz not null default now(),
  vad text not null check (vad in ('sakerhetskopia')),
  lyckades boolean not null,
  text text check (length(text) <= 500)
);
create index drift_handelser_vad on public.drift_handelser (vad, tid desc);
alter table public.drift_handelser enable row level security;
revoke all on public.drift_handelser from public, anon, authenticated;
comment on table public.drift_handelser is 'Kvitton från driften, till exempel den nattliga säkerhetskopian. Gallras efter ett år.';

-- Anropas av den nattliga kopian på GitHub, med databasens egen inloggning. Ingen användare kan anropa den.
create function public.notera_sakerhetskopia(p_lyckades boolean, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.drift_handelser where tid < now() - interval '1 year';
  insert into public.drift_handelser (vad, lyckades, text) values ('sakerhetskopia', coalesce(p_lyckades, false), left(p_text, 500));
end $$;
revoke execute on function public.notera_sakerhetskopia(boolean, text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- 4. Driftläget
-- Allt som går att se från databasen. Kontaktuppgifterna, nya konton och nyckeln till Berget AI läser appen själv.
create function public.admin_driftlage() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ut jsonb := '{}'::jsonb;
  n int; b boolean; t timestamptz; s text; j jsonb;
begin
  perform public.krav_styrsam_admin();

  -- Brevo: nyckeln i Vault och avsändaren.
  if pg_catalog.to_regclass('vault.secrets') is not null then
    execute 'select exists (select 1 from vault.secrets where name = $1)' into b using 'brevo_api_key';
    ut := ut || jsonb_build_object('brevo_nyckel', b);
  else
    ut := ut || jsonb_build_object('brevo_nyckel', false);
  end if;
  ut := ut || jsonb_build_object(
    'avsandare', (select varde from public.brev_installningar where nyckel = 'avsandare_epost'),
    'app_adress', (select varde from public.brev_installningar where nyckel = 'app_adress'));

  -- Om andra än administratörerna har kunnat logga in. Det kräver att e-posten når fram till dem.
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'last_sign_in_at') then
    execute 'select count(*) from auth.users u where u.last_sign_in_at is not null
               and not exists (select 1 from public.styrsam_admin a where a.user_id = u.id)' into n;
    ut := ut || jsonb_build_object('andra_inloggade', n);
  end if;
  ut := ut || jsonb_build_object(
    'konton', (select count(*) from auth.users),
    'foreningar', (select count(*) from public.foreningar));

  -- Säkerhetskopian.
  select max(tid) into t from public.drift_handelser where vad = 'sakerhetskopia' and lyckades;
  ut := ut || jsonb_build_object('kopia_lyckad', t);
  select d.tid, d.text into t, s from public.drift_handelser d where d.vad = 'sakerhetskopia' and not d.lyckades order by d.tid desc limit 1;
  ut := ut || jsonb_build_object('kopia_misslyckad', t, 'kopia_fel', s);

  -- Schemalagda jobb: påminnelser och gallring.
  if pg_catalog.to_regclass('cron.job') is not null and pg_catalog.to_regclass('cron.job_run_details') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('namn', j.jobname, 'schema', j.schedule, 'senast', r.start_time,
                                                   'lyckades', r.status = 'succeeded', 'fel_7d', coalesce(f.n, 0)) order by j.jobname), '[]'::jsonb)
      from cron.job j
      left join lateral (select d.start_time, d.status from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) r on true
      left join lateral (select count(*) as n from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed'
                           and d.start_time > now() - interval '7 days') f on true
      where j.jobname like 'styrsam-%'
    $q$ into j;
    ut := ut || jsonb_build_object('jobb', j);
  end if;

  -- Mejl som Brevo inte tog emot. pg_net sparar svaren några timmar.
  if pg_catalog.to_regclass('net._http_response') is not null then
    execute 'select count(*) from net._http_response where status_code >= 400 or error_msg is not null' into n;
    ut := ut || jsonb_build_object('mejl_fel', n);
  end if;

  ut := ut || jsonb_build_object(
    'fel_7d', (select count(*) from public.felrapporter where tid > now() - interval '7 days'),
    'registreringar', (select count(*) from public.intresseanmalningar where hanterad is null),
    'registrering_aldst', (select min(skapad) from public.intresseanmalningar where hanterad is null),
    'synpunkter_30d', (select count(*) from public.synpunkter where skapad > now() - interval '30 days'));
  return ut;
end $$;
revoke execute on function public.admin_driftlage() from public, anon;
grant execute on function public.admin_driftlage() to authenticated;

-- Felen samlade per sort, de senaste dagarna.
create function public.admin_felrapporter(p_dagar int default 7)
returns table (text text, plats text, sida text, version text, slag text, antal bigint, inloggade bigint, forst timestamptz, senast timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  return query
    select f.text, f.plats, max(f.sida), max(f.version), max(f.slag), count(*), count(*) filter (where f.inloggad), min(f.tid), max(f.tid)
    from public.felrapporter f
    where f.tid > now() - make_interval(days => least(greatest(coalesce(p_dagar, 7), 1), 90))
    group by f.text, f.plats
    order by max(f.tid) desc
    limit 100;
end $$;
revoke execute on function public.admin_felrapporter(int) from public, anon;
grant execute on function public.admin_felrapporter(int) to authenticated;

-- ---------------------------------------------------------------- 5. Registreringar
alter table public.intresseanmalningar
  add column hanterad_av uuid references auth.users (id) on delete set null,
  add column avslagen boolean not null default false;
comment on column public.intresseanmalningar.hanterad_av is 'Den administratör som godkände eller avslog registreringen i appen.';

create function public.admin_registreringar()
returns table (id uuid, skapad timestamptz, forening text, orgnr text, hushall int, namn text, roll text, epost text,
               telefon text, meddelande text, hanterad timestamptz, avslagen boolean, forening_id uuid)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  return query
    select a.id, a.skapad, a.forening, a.orgnr, a.hushall, a.namn, a.roll, a.epost, a.telefon, a.meddelande, a.hanterad, a.avslagen, a.forening_id
    from public.intresseanmalningar a
    where a.hanterad is null or a.hanterad > now() - interval '30 days'
    order by (a.hanterad is null) desc, coalesce(a.hanterad, a.skapad) desc
    limit 200;
end $$;
revoke execute on function public.admin_registreringar() from public, anon;
grant execute on function public.admin_registreringar() to authenticated;

create function public.admin_godkann_anmalan(p_anmalan uuid, p_roll text default null, p_firmatecknare boolean default false,
                                             p_typ text default 'brf', p_prov_dagar int default 90)
returns table (forening_id uuid, inbjudan text, epost text, mejl text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.krav_styrsam_admin();
  return query select * from public.godkann_anmalan(p_anmalan, p_roll, coalesce(p_firmatecknare, false), coalesce(p_typ, 'brf'), coalesce(p_prov_dagar, 90));
  update public.intresseanmalningar set hanterad_av = auth.uid() where id = p_anmalan;
end $$;
revoke execute on function public.admin_godkann_anmalan(uuid, text, boolean, text, int) from public, anon;
grant execute on function public.admin_godkann_anmalan(uuid, text, boolean, text, int) to authenticated;

create function public.admin_avsla_anmalan(p_anmalan uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  update public.intresseanmalningar set hanterad = now(), hanterad_av = auth.uid(), avslagen = true
   where id = p_anmalan and hanterad is null;
  if not found then raise exception 'Registreringen finns inte eller är redan hanterad' using errcode = '22023'; end if;
end $$;
revoke execute on function public.admin_avsla_anmalan(uuid) from public, anon;
grant execute on function public.admin_avsla_anmalan(uuid) to authenticated;

-- ---------------------------------------------------------------- 6. Synpunkter
-- E-postadressen visas bara när personen bett om svar.
create function public.admin_synpunkter(p_dagar int default 60)
returns table (id uuid, skapad timestamptz, forening text, roll text, sida text, text text, vill_ha_svar boolean, epost text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  return query
    select s.id, s.skapad, f.namn, s.roll, s.sida, s.text, s.vill_ha_svar, case when s.vill_ha_svar then p.epost end
    from public.synpunkter s
    join public.foreningar f on f.id = s.forening_id
    left join public.personer p on p.id = s.person_id
    where s.skapad > now() - make_interval(days => least(greatest(coalesce(p_dagar, 60), 1), 730))
    order by s.skapad desc
    limit 200;
end $$;
revoke execute on function public.admin_synpunkter(int) from public, anon;
grant execute on function public.admin_synpunkter(int) to authenticated;
