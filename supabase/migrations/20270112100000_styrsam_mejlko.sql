-- En kö för alla mejl från Styrsam. Förut lämnades varje mejl till Brevo en enda gång. Sa Brevo nej, eller var dygnets
-- mejl slut, försvann det utan att någon fick veta det. En nyhet till en stor förening kunde också ta alla mejl för
-- dagen, och då kom inga inloggningskoder fram.
--
-- Nu ligger ett mejl kvar tills Brevo har svarat att det är mottaget. Går det inte försöker kön igen, glesare och glesare.
-- Kön lämnar plats för inloggningskoderna, och ett mejl till en enskild person går före en nyhet till alla.

-- ---------------------------------------------------------------- 1. Gränserna
alter table public.brev_installningar drop constraint brev_installningar_nyckel_check;
alter table public.brev_installningar add constraint brev_installningar_nyckel_check
  check (nyckel in ('app_adress', 'avsandare_epost', 'avsandare_namn', 'mejl_per_dygn', 'mejl_till_koder'));
insert into public.brev_installningar (nyckel, varde) values ('mejl_per_dygn', '300'), ('mejl_till_koder', '60');

-- ---------------------------------------------------------------- 2. Kön
-- En nyhet sparar bara vem den ska till och vilken nyhet det är. Tas nyheten bort, eller slutar någon att följa
-- styrelsen, går mejlet aldrig iväg. Adressen och texten i andra mejl töms så fort mejlet är framme.
create table public.mejlko (
  id uuid primary key default gen_random_uuid(),
  slag text not null check (slag in ('person', 'vecka', 'nyhet')),
  status text not null default 'vantar' check (status in ('vantar', 'lamnat', 'framme', 'fel', 'struket')),
  epost text,
  namn text,
  amne text,
  html text,
  nyhet_id uuid references public.nyheter (id) on delete set null,
  prenumerant_id uuid references public.nyhetsmejl (id) on delete set null,
  skapad timestamptz not null default clock_timestamp(),
  nasta timestamptz not null default now(),
  giltig_till timestamptz not null,
  forsok int not null default 0,
  lamnat timestamptz,
  svar_id bigint,
  stopp timestamptz,
  klar timestamptz,
  fel text
);
create index mejlko_pa_vag on public.mejlko (status, nasta) where status in ('vantar', 'lamnat');
create index mejlko_lamnat on public.mejlko (lamnat);
create index mejlko_nyhet on public.mejlko (nyhet_id);
create index mejlko_prenumerant on public.mejlko (prenumerant_id);
alter table public.mejlko enable row level security;
revoke all on public.mejlko from public, anon, authenticated;
comment on table public.mejlko is 'Mejl på väg till Brevo. Bara servern läser. Adress och text töms när mejlet är framme, och raden tas bort efter 30 dagar.';

-- Nyckeln till Brevo, eller null när något av det som behövs för att skicka saknas.
create function public.mejlko_nyckel() returns text
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  if not exists (select 1 from public.brev_installningar where nyckel = 'avsandare_epost') then return null; end if;
  if not exists (select 1 from pg_catalog.pg_proc pr join pg_catalog.pg_namespace ns on ns.oid = pr.pronamespace
                 where ns.nspname = 'net' and pr.proname = 'http_post') then return null; end if;
  if pg_catalog.to_regclass('vault.decrypted_secrets') is null then return null; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using 'brevo_api_key';
  return nullif(btrim(coalesce(v, '')), '');
end $$;

-- Hur många mejl kön får lämna på ett dygn. Nyheter får fyra femtedelar, så att ett svar på ett ärende alltid får plats.
create function public.mejlko_tak(p_slag text) returns int
language sql stable security definer set search_path = '' as $$
  with t as (
    select greatest(0, coalesce((select nullif(regexp_replace(varde, '[^0-9]', '', 'g'), '')::int from public.brev_installningar where nyckel = 'mejl_per_dygn'), 300)
         - coalesce((select nullif(regexp_replace(varde, '[^0-9]', '', 'g'), '')::int from public.brev_installningar where nyckel = 'mejl_till_koder'), 60)) as n)
  select case when p_slag = 'nyhet' then n * 4 / 5 else n end from t
$$;

-- Lämnar det som står på tur till Brevo. Med ett id bara det mejlet. Varje mejl har en egen engångsnyckel, så att
-- ett nytt försök inte blir ett andra mejl om det första ändå kom fram.
create function public.mejlko_kor(p_id uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_nyckel text := public.mejlko_nyckel();
  v_fran text := (select varde from public.brev_installningar where nyckel = 'avsandare_epost');
  v_fran_namn text := (select varde from public.brev_installningar where nyckel = 'avsandare_namn');
  v_adress text := (select varde from public.brev_installningar where nyckel = 'app_adress');
  v_lamnade int; v_svar bigint; n int := 0;
  r public.mejlko; ny public.nyheter; pr public.nyhetsmejl; v_forening text; v_sida text; v_sluta text;
  v_epost text; v_amne text; v_html text; v_huvud jsonb;
begin
  if v_nyckel is null then return 0; end if;
  if exists (select 1 from public.mejlko where stopp > now()) then return 0; end if;
  select count(*) into v_lamnade from public.mejlko where lamnat > now() - interval '24 hours';
  for r in select * from public.mejlko q
           where q.status = 'vantar' and q.nasta <= now() and q.giltig_till > now() and (p_id is null or q.id = p_id)
           order by case q.slag when 'person' then 1 when 'vecka' then 2 else 3 end, q.skapad
           limit 100 for update skip locked
  loop
    -- Det som inte får plats i dag ligger kvar till i morgon.
    exit when v_lamnade >= public.mejlko_tak(r.slag);
    v_huvud := jsonb_build_object('idempotencyKey', r.id);
    if r.slag = 'nyhet' then
      select * into ny from public.nyheter where id = r.nyhet_id;
      select * into pr from public.nyhetsmejl where id = r.prenumerant_id and bekraftad is not null;
      if ny.id is null or pr.id is null or v_adress is null
         or ny.visas_till < (now() at time zone 'Europe/Stockholm')::date then
        update public.mejlko set status = 'struket', klar = now() where id = r.id;
        continue;
      end if;
      select namn, formular_nyckel into v_forening, v_sida from public.foreningar where id = ny.forening_id;
      v_sluta := v_adress || '?nyheter=' || public.nyhetsnyckel(pr.id);
      v_epost := pr.epost;
      v_amne := v_forening || ': ' || regexp_replace(btrim(ny.rubrik), '\s+', ' ', 'g');
      v_html := public.nyhetsmejl_html(
        '<h1 style="font-size:24px;line-height:1.3;margin:0 0 16px">' || public.brev_ren(btrim(ny.rubrik)) || '</h1>'
        || '<p>' || replace(public.brev_ren(btrim(ny.text)), chr(10), '<br>') || '</p>'
        || '<p style="margin:28px 0"><a href="' || public.brev_ren(v_adress || '?boende=' || v_sida)
        || '" style="background:#1F2A2E;color:#ffffff;padding:14px 22px;border-radius:8px;text-decoration:none;font-size:18px">Läs mer från styrelsen</a></p>',
        'Du får mejlet för att du har bett om nyheter från styrelsen i ' || public.brev_ren(v_forening) || '. '
        || '<a href="' || public.brev_ren(v_sluta) || '" style="color:#525A66">Sluta få mejl</a>.');
      v_huvud := v_huvud || jsonb_build_object('List-Unsubscribe', '<' || v_sluta || '>');
    else
      v_epost := r.epost; v_amne := r.amne; v_html := r.html;
    end if;
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)' into v_svar
      using 'https://api.brevo.com/v3/smtp/email',
        jsonb_build_object(
          'sender', jsonb_build_object('name', coalesce(v_fran_namn, 'Styrsam'), 'email', v_fran),
          'to', jsonb_build_array(jsonb_build_object('email', v_epost, 'name', coalesce(nullif(btrim(r.namn), ''), v_epost))),
          'subject', v_amne, 'htmlContent', public.brev_ram(v_amne, v_html), 'headers', v_huvud),
        jsonb_build_object('api-key', v_nyckel, 'content-type', 'application/json', 'accept', 'application/json');
    update public.mejlko set status = 'lamnat', lamnat = now(), svar_id = v_svar, forsok = forsok + 1 where id = r.id;
    v_lamnade := v_lamnade + 1; n := n + 1;
  end loop;
  return n;
end $$;

-- Läser Brevos svar. Mottaget: klart. Fel adress: klart, men inte framme. Slut på mejl eller fel på nyckeln: hela kön
-- väntar en halvtimme. Allt annat: ett nytt försök, glesare och glesare.
create function public.mejlko_svar() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; v_fel text;
begin
  if pg_catalog.to_regclass('net._http_response') is not null then
    for r in execute $q$
      select m.id, m.forsok, s.status_code as kod, coalesce(s.content, '') as text, s.error_msg as natfel
      from public.mejlko m left join net._http_response s on s.id = m.svar_id and s.created >= m.lamnat - interval '1 minute'
      where m.status = 'lamnat' and (s.id is not null or m.lamnat < now() - interval '10 minutes')
      for update of m skip locked
    $q$ loop
      n := n + 1;
      -- Svaret kan innehålla adressen. Den sparas inte.
      v_fel := left(regexp_replace(btrim(coalesce(r.kod::text, '') || ' ' || coalesce(nullif(r.text, ''), r.natfel, 'Inget svar från Brevo')),
                                   '[^[:space:]"<>]+@[^[:space:]"<>]+', '(adressen)', 'g'), 300);
      if r.kod between 200 and 299 or r.text like '%duplicate_parameter%' then
        update public.mejlko set status = 'framme', klar = now(), epost = null, namn = null, amne = null, html = null, fel = null, stopp = null where id = r.id;
      elsif r.kod in (401, 402, 403, 429) or r.text ~ '(not_enough_credits|account_under_validation|unauthorized|permission_denied)' then
        update public.mejlko set status = 'vantar', nasta = now() + interval '30 minutes', stopp = now() + interval '30 minutes', fel = v_fel where id = r.id;
      elsif r.kod between 400 and 499 or r.forsok >= 8 then
        update public.mejlko set status = 'fel', klar = now(), epost = null, namn = null, amne = null, html = null, fel = v_fel where id = r.id;
      else
        update public.mejlko set status = 'vantar', nasta = now() + least(interval '5 minutes' * (3 ^ greatest(r.forsok - 1, 0)), interval '6 hours'), fel = v_fel where id = r.id;
      end if;
    end loop;
  end if;
  update public.mejlko set status = 'fel', klar = now(), epost = null, namn = null, amne = null, html = null,
    fel = coalesce(fel, 'Hann inte skickas innan det blev för gammalt')
    where status = 'vantar' and giltig_till <= now();
  return n;
end $$;

-- Körs var femte minut.
create function public.skicka_mejlko() returns int
language plpgsql security definer set search_path = '' as $$
begin
  perform public.mejlko_svar();
  return public.mejlko_kor();
end $$;

-- Lägger ett mejl i kön och försöker direkt. Svaret är falskt när Styrsam inte kan skicka mejl alls.
create function public.brev_koa(p_slag text, p_giltig interval, p_epost text, p_namn text, p_amne text, p_html text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_epost is null or public.mejlko_nyckel() is null then return false; end if;
  insert into public.mejlko (slag, giltig_till, epost, namn, amne, html)
    values (p_slag, now() + p_giltig, p_epost, p_namn, p_amne, p_html) returning id into v_id;
  perform public.mejlko_kor(v_id);
  return true;
end $$;

create or replace function public.brev_skicka(p_epost text, p_namn text, p_amne text, p_html text) returns boolean
language sql security definer set search_path = '' as $$
  select public.brev_koa('person', '3 days', p_epost, p_namn, p_amne, p_html)
$$;

-- ---------------------------------------------------------------- 3. Veckobrevet och nyheterna går genom kön
create or replace function public.skicka_veckobrev(p_torrt boolean default false) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; v_antal int; v_html text;
begin
  for r in
    select v.* from public.veckobrev_rader() v
    where not exists (select 1 from public.brev_logg u
                      where u.person_id = v.person_id and u.forening_id = v.forening_id
                        and u.typ = 'vecka' and u.skickad > now() - interval '6 days')
  loop
    if p_torrt then n := n + 1; continue; end if;
    v_antal := r.attestera + r.sparrade + r.betala + r.arenden + r.leverantorer + r.beslut + r.aret;
    v_html := '<div style="font-family:Avenir Next,Segoe UI,Helvetica Neue,Arial,sans-serif;font-size:18px;line-height:1.5;color:#161B24;max-width:560px">'
      || '<p>Hej ' || public.brev_ren(split_part(trim(r.namn), ' ', 1)) || ',</p>'
      || '<p>Det här väntar på dig i ' || public.brev_ren(r.forening) || ':</p><ul>'
      || public.brev_rad(r.attestera, 'En faktura att attestera', 'fakturor att attestera')
      || public.brev_rad(r.sparrade, 'En spärrad faktura att gå igenom', 'spärrade fakturor att gå igenom')
      || public.brev_rad(r.betala, 'En attesterad faktura att betala', 'attesterade fakturor att betala')
      || public.brev_rad(r.arenden, 'Ett ärende väntar på svar', 'ärenden väntar på svar')
      || public.brev_rad(r.leverantorer, 'Ett bankgiro för en leverantör att godkänna', 'bankgiron för leverantörer att godkänna')
      || public.brev_rad(r.beslut, 'Ett beslut att följa upp', 'beslut att följa upp')
      || public.brev_rad(r.aret, 'En uppgift från årets lista ska göras snart', 'uppgifter från årets lista ska göras snart')
      || '</ul>' || public.brev_lank()
      || '<p style="font-size:16px;color:#525A66">Mejlet kommer på måndagar, och bara när något väntar på dig.</p>'
      || public.brev_fot() || '</div>';
    begin
      if public.brev_koa('vecka', '2 days', r.epost, r.namn,
           case when v_antal = 1 then 'En sak väntar på dig i ' else v_antal || ' saker väntar på dig i ' end || r.forening,
           v_html) then
        insert into public.brev_logg (person_id, forening_id, typ) values (r.person_id, r.forening_id, 'vecka');
        n := n + 1;
      else
        return n;  -- ingen nyckel eller ingen pg_net: då är det ingen idé att fortsätta
      end if;
    exception when others then
      raise warning 'Veckobrevet till en ledamot gick inte att lämna: %', sqlerrm;
    end;
  end loop;
  delete from public.brev_logg where skickad < now() - interval '90 days';
  return n;
end $$;

create or replace function public.publicera_nyhet(p_forening uuid, p_rubrik text, p_text text, p_visas_till date default null, p_mejla boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_adress text;
  v_skickade int := 0;
  v_mottagare int := 0;
  v_dagar int := 1;
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen kan skriva till de boende' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_rubrik, ''))) not between 2 and 120 then
    raise exception 'Skriv en rubrik, högst 120 tecken' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_text, ''))) not between 1 and 4000 then
    raise exception 'Skriv texten, högst 4 000 tecken' using errcode = '22023';
  end if;
  if p_visas_till is not null and p_visas_till < (now() at time zone 'Europe/Stockholm')::date then
    raise exception 'Dagen då nyheten slutar visas har redan varit' using errcode = '22023';
  end if;
  if coalesce(p_mejla, false)
     and (select count(*) from public.nyheter x where x.forening_id = p_forening and x.mejlad > now() - interval '1 day') >= 3 then
    raise exception 'Ni har redan mejlat tre nyheter i dag. Lägg ut nyheten utan mejl, eller mejla den i morgon' using errcode = '54000';
  end if;

  insert into public.nyheter (forening_id, rubrik, text, visas_till) values (p_forening, p_rubrik, p_text, p_visas_till)
    returning id into v_id;

  if coalesce(p_mejla, false) then
    select varde into v_adress from public.brev_installningar where nyckel = 'app_adress';
    select count(*) into v_mottagare from public.nyhetsmejl x where x.forening_id = p_forening and x.bekraftad is not null;
    if v_adress is not null and v_mottagare > 0 and public.mejlko_nyckel() is not null then
      insert into public.mejlko (slag, nyhet_id, prenumerant_id, giltig_till)
        select 'nyhet', v_id, x.id, now() + interval '10 days'
        from public.nyhetsmejl x where x.forening_id = p_forening and x.bekraftad is not null;
      get diagnostics v_skickade = row_count;
      select ceil(count(*) / greatest(public.mejlko_tak('nyhet'), 1)::numeric) into v_dagar
        from public.mejlko q where q.slag = 'nyhet' and q.status = 'vantar';
    end if;
    -- mejlade är hur många som ska få nyheten. Hur många som har fått den räknar nyhetsmejl_lage.
    update public.nyheter set mejlad = now(), mejlade = v_skickade where id = v_id;
    if v_skickade > 0 then perform public.mejlko_kor(); end if;
  end if;
  return jsonb_build_object('id', v_id, 'mejlade', v_skickade, 'mottagare', v_mottagare, 'dagar', v_dagar);
end $$;

-- Hur långt mejlen med en nyhet har kommit. Bara antal, aldrig vem.
create function public.nyhetsmejl_lage(p_forening uuid) returns table (nyhet_id uuid, framme int, vantar int, fel int)
language sql stable security definer set search_path = '' as $$
  select q.nyhet_id, count(*) filter (where q.status = 'framme')::int, count(*) filter (where q.status in ('vantar', 'lamnat'))::int,
         count(*) filter (where q.status = 'fel')::int
  from public.mejlko q join public.nyheter n on n.id = q.nyhet_id
  where n.forening_id = p_forening and p_forening in (select public.mina_foreningar())
  group by q.nyhet_id
$$;

-- ---------------------------------------------------------------- 4. Driftläget visar kön
create or replace function public.admin_driftlage() returns jsonb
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

  -- Mejlen: hur många som väntar, hur många som inte gick att skicka, och varför kön står still om den gör det.
  ut := ut || jsonb_build_object(
    'mejl_fel', (select count(*) from public.mejlko q where q.status = 'fel' and q.klar > now() - interval '7 days'),
    'mejl_vantar', (select count(*) from public.mejlko q where q.status in ('vantar', 'lamnat')),
    'mejl_dygn', (select count(*) from public.mejlko q where q.lamnat > now() - interval '24 hours'),
    'mejl_tak', public.mejlko_tak('person'),
    'mejl_stopp', (select q.fel from public.mejlko q where q.stopp > now() order by q.stopp desc limit 1),
    'mejl_senaste_fel', (select q.fel from public.mejlko q where q.status = 'fel' and q.klar > now() - interval '7 days' order by q.klar desc limit 1));

  ut := ut || jsonb_build_object(
    'fel_7d', (select count(*) from public.felrapporter where tid > now() - interval '7 days'),
    'registreringar', (select count(*) from public.intresseanmalningar where hanterad is null),
    'registrering_aldst', (select min(skapad) from public.intresseanmalningar where hanterad is null),
    'synpunkter_30d', (select count(*) from public.synpunkter where skapad > now() - interval '30 days'));
  return ut;
end $$;

-- ---------------------------------------------------------------- 5. Städning och rättigheter
-- Mejl äldre än 30 dagar tas bort. Loggen över nattens jobb töms också efter 30 dagar, annars växer den för alltid.
create function public.rensa_mejlko() returns integer
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.mejlko where klar < now() - interval '30 days';
  get diagnostics n = row_count;
  if pg_catalog.to_regclass('cron.job_run_details') is not null then
    execute 'delete from cron.job_run_details where end_time < now() - interval ''30 days''';
  end if;
  return n;
end $$;

revoke execute on function public.mejlko_nyckel(), public.mejlko_tak(text), public.mejlko_kor(uuid), public.mejlko_svar(), public.skicka_mejlko(),
  public.brev_koa(text, interval, text, text, text, text), public.rensa_mejlko(), public.nyhetsmejl_lage(uuid) from public, anon, authenticated;
grant execute on function public.nyhetsmejl_lage(uuid) to authenticated;
grant execute on function public.skicka_mejlko(), public.rensa_mejlko() to service_role;

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule('styrsam-mejlko', '*/5 * * * *', 'select public.skicka_mejlko()');
    perform cron.schedule('styrsam-rensa-mejlko', '37 2 * * *', 'select public.rensa_mejlko()');
  end if;
end $$;
