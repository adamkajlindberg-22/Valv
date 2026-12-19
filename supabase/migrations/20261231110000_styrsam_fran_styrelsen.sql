-- Styrsam: Från styrelsen. En sida för de boende med nyheter, föreningens dokument och vägen in till styrelsen.
--
-- Sidan nås med samma nyckel som formuläret, så att föreningen har en enda QR-kod i trapphuset. Den går bara åt
-- ett håll: styrelsen skriver, de boende läser. Inga konton, inga kommentarer och inga grannar som syns för varandra.
--
-- Den som vill får ett mejl när styrelsen skriver något nytt. Adressen bekräftas först med en länk i ett mejl,
-- så att ingen kan anmäla någon annans adress, och varje mejl har en länk för att sluta få dem.

-- ---------------------------------------------------------------- 0. Meddelanden i ärenden står i den ordning de skrevs
-- Två meddelanden i samma transaktion fick samma tid och kunde visas i fel ordning. Klockans tid skiljer dem åt.
alter table public.arende_meddelanden alter column skapad set default clock_timestamp();

-- ---------------------------------------------------------------- 1. Nyheter från styrelsen
create table public.nyheter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  rubrik text not null check (length(btrim(rubrik)) between 2 and 120),
  text text not null check (length(btrim(text)) between 1 and 4000),
  visas_till date,
  publicerad timestamptz not null default clock_timestamp(),
  av uuid default public.min_person_id() references public.personer (id) on delete set null,
  andrad timestamptz,
  mejlad timestamptz,
  mejlade int,
  unique (forening_id, id)
);
create index nyheter_forening on public.nyheter (forening_id, publicerad desc);
create index nyheter_av on public.nyheter (av);
comment on table public.nyheter is 'Det styrelsen skriver till de boende. Syns på föreningens sida för boende tills styrelsen tar bort det eller dagen i visas_till har gått.';

-- Vem som skrev och när sätts av databasen. Styrelsen kan sedan bara ändra rubrik, text och hur länge nyheten visas,
-- se rättigheterna nedan, och då står det att den är ändrad.
create function public.nyhet_fast() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.publicerad := clock_timestamp();
    new.av := public.min_person_id();
    new.andrad := null; new.mejlad := null; new.mejlade := null;
    new.rubrik := btrim(new.rubrik); new.text := btrim(new.text);
  else
    new.rubrik := btrim(new.rubrik); new.text := btrim(new.text);
    if new.rubrik is distinct from old.rubrik or new.text is distinct from old.text then
      new.andrad := now();
    else
      new.andrad := old.andrad;
    end if;
  end if;
  return new;
end $$;
create trigger nyheter_fast before insert or update on public.nyheter for each row execute function public.nyhet_fast();
create trigger nyheter_logg after insert or update or delete on public.nyheter for each row execute function public.logga();

alter table public.nyheter enable row level security;
create policy "läsa" on public.nyheter for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "styrelsen skapar" on public.nyheter for insert to authenticated with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen ändrar" on public.nyheter for update to authenticated
  using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen tar bort" on public.nyheter for delete to authenticated using (forening_id in (select public.mina_styrelser()));
revoke all on public.nyheter from public, anon, authenticated;
grant select, delete on public.nyheter to authenticated;
grant insert (forening_id, rubrik, text, visas_till) on public.nyheter to authenticated;
grant update (rubrik, text, visas_till) on public.nyheter to authenticated;

-- ---------------------------------------------------------------- 2. Dokument som syns för de boende
-- Styrelsen väljer själv. Ansökningar innehåller personuppgifter och det AI skrev från ett möte är bara för
-- styrelsen, så de kan aldrig visas.
alter table public.dokument
  add column for_boende boolean not null default false,
  add constraint dokument_for_boende_typ check (not for_boende or lower(typ) not in ('ansokan', 'motesutskrift', 'protokollforslag'));
create index dokument_for_boende on public.dokument (forening_id) where for_boende and borttagen is null;
-- Styrelsen ändrar valet direkt, med samma radnivåskydd som för titel och datum.
grant update (for_boende) on public.dokument to authenticated;
comment on column public.dokument.for_boende is 'Sant när styrelsen vill att dokumentet syns på sidan för boende. Alla med länken kan då läsa det.';

-- En fil som syns för de boende kan hämtas utan inloggning, men bara med en tillfällig länk.
create function public.boendefil(p_namn text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.dokument d join public.foreningar f on f.id = d.forening_id
                 where d.filvag = p_namn and d.for_boende and d.borttagen is null and f.verifierad is not null)
$$;
revoke execute on function public.boendefil(text) from public;
grant execute on function public.boendefil(text) to anon, authenticated, service_role;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "styrsam boende läsa" on storage.objects';
    execute $p$create policy "styrsam boende läsa" on storage.objects for select to anon
      using (bucket_id = 'dokument' and public.boendefil(name))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- 3. Länkar i mejlen
-- Länken för att bekräfta eller sluta få mejl räknas fram ur en hemlighet som bara databasen känner till,
-- så att samma länk fungerar i alla mejl utan att någon nyckel sparas.
create table public.lank_hemlighet (
  id int primary key default 1 check (id = 1),
  varde text not null check (length(varde) >= 64)
);
alter table public.lank_hemlighet enable row level security;
revoke all on public.lank_hemlighet from public, anon, authenticated;
insert into public.lank_hemlighet (id, varde)
  values (1, replace(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

create function public.nyhetsnyckel(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to((select h.varde from public.lank_hemlighet h where h.id = 1) || ':nyhetsmejl:' || p_id::text, 'UTF8')), 'hex')
$$;

-- ---------------------------------------------------------------- 4. De som vill ha mejl
create table public.nyhetsmejl (
  id uuid primary key,
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  epost text not null check (length(epost) <= 200 and epost ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  lank_hash bytea not null unique,
  skapad timestamptz not null default now(),
  bekraftelse_skickad timestamptz,
  bekraftad timestamptz,
  unique (forening_id, epost)
);
create index nyhetsmejl_bekraftade on public.nyhetsmejl (forening_id) where bekraftad is not null;
create index nyhetsmejl_epost on public.nyhetsmejl (epost, bekraftelse_skickad);
alter table public.nyhetsmejl enable row level security;
revoke all on public.nyhetsmejl from public, anon, authenticated;
comment on table public.nyhetsmejl is 'Boende som vill ha mejl när styrelsen skriver något nytt. Bara servern läser. En adress som inte bekräftas inom en vecka tas bort.';

-- Föreningen bakom sidans nyckel.
create function public.boendeforening(p_nyckel text) returns public.foreningar
language plpgsql stable security definer set search_path = '' as $$
declare fo public.foreningar;
begin
  if p_nyckel is null or length(p_nyckel) <> 32 then
    raise exception 'Sidan hittades inte. Länken kan vara felskriven eller gammal.' using errcode = '22023';
  end if;
  select * into fo from public.foreningar where formular_nyckel = p_nyckel and verifierad is not null;
  if not found then
    raise exception 'Sidan hittades inte. Länken kan vara felskriven eller gammal.' using errcode = '22023';
  end if;
  return fo;
end $$;

-- Raden bakom en länk i ett mejl.
create function public.nyhetsmejl_for_lank(p_nyckel text) returns public.nyhetsmejl
language plpgsql stable security definer set search_path = '' as $$
declare n public.nyhetsmejl;
begin
  if p_nyckel is not null and p_nyckel ~ '^[0-9a-f]{64}$' then
    select * into n from public.nyhetsmejl where lank_hash = sha256(convert_to(p_nyckel, 'UTF8'));
  end if;
  if n.id is null then
    raise exception 'Länken fungerar inte. Du kanske redan har slutat få mejl, eller så bekräftades adressen aldrig.' using errcode = '22023';
  end if;
  return n;
end $$;

-- Mejlens gemensamma ram. Texten är redan rensad när den kommer hit.
create function public.nyhetsmejl_html(p_innehall text, p_fot text) returns text
language sql immutable set search_path = '' as $$
  select '<div style="font-family:Avenir Next,Segoe UI,Helvetica Neue,Arial,sans-serif;font-size:18px;line-height:1.5;color:#161B24;max-width:560px">'
    || p_innehall
    || '<p style="font-size:16px;color:#525A66;border-top:1px solid #D8D4CA;padding-top:16px;margin-top:32px">' || p_fot || '</p></div>'
$$;

-- ---------------------------------------------------------------- 5. Sidan för de boende
create function public.boendesidan(p_nyckel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare fo public.foreningar;
begin
  fo := public.boendeforening(p_nyckel);
  return jsonb_build_object(
    'forening', fo.namn,
    'samfallighet', fo.typ = 'samfallighet',
    'jour', fo.jour_telefon,
    'nyheter', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'rubrik', x.rubrik, 'text', x.text, 'publicerad', x.publicerad, 'andrad', x.andrad)
                                          order by x.publicerad desc)
                         from (select * from public.nyheter n
                               where n.forening_id = fo.id and (n.visas_till is null or n.visas_till >= (now() at time zone 'Europe/Stockholm')::date)
                               order by n.publicerad desc limit 30) x), '[]'::jsonb),
    'dokument', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'titel', x.titel, 'typ', x.typ, 'datum', x.datum, 'filvag', x.filvag)
                                           order by x.typ, coalesce(x.datum, x.uppladdad::date) desc)
                          from (select * from public.dokument d
                                where d.forening_id = fo.id and d.for_boende and d.borttagen is null
                                order by coalesce(d.datum, d.uppladdad::date) desc limit 60) x), '[]'::jsonb)
  );
end $$;

-- Den boende vill ha mejl. Svaret är detsamma oavsett om adressen redan finns, så att ingen kan ta reda på vem som får mejl.
create function public.prenumerera_nyheter(p_nyckel text, p_epost text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  fo public.foreningar;
  e text := lower(btrim(coalesce(p_epost, '')));
  n public.nyhetsmejl;
  v_id uuid;
  v_adress text;
  v_lank text;
begin
  fo := public.boendeforening(p_nyckel);
  if length(e) > 200 or e !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then
    raise exception 'Skriv hela e-postadressen, till exempel namn@exempel.se' using errcode = '22023';
  end if;
  -- Skydd mot att någon anmäler många adresser. Taket följer föreningens storlek.
  if (select count(*) from public.nyhetsmejl x where x.forening_id = fo.id and x.bekraftelse_skickad > now() - interval '1 hour')
     >= public.formular_tak(fo.id) then
    raise exception 'Sidan tar emot många anmälningar just nu. Försök igen om en stund' using errcode = '54000';
  end if;
  select * into n from public.nyhetsmejl where forening_id = fo.id and epost = e;
  if n.id is not null and (n.bekraftad is not null or n.bekraftelse_skickad > now() - interval '1 day') then
    return;
  end if;
  -- Högst tre mejl om dagen till samma adress, från alla föreningar tillsammans.
  if (select count(*) from public.nyhetsmejl x where x.epost = e and x.bekraftelse_skickad > now() - interval '1 day') >= 3 then
    return;
  end if;
  if n.id is null then
    v_id := gen_random_uuid();
    insert into public.nyhetsmejl (id, forening_id, epost, lank_hash, bekraftelse_skickad)
      values (v_id, fo.id, e, sha256(convert_to(public.nyhetsnyckel(v_id), 'UTF8')), now());
  else
    v_id := n.id;
    update public.nyhetsmejl set bekraftelse_skickad = now() where id = v_id;
  end if;
  select varde into v_adress from public.brev_installningar where nyckel = 'app_adress';
  if v_adress is null then return; end if;
  v_lank := v_adress || '?nyheter=' || public.nyhetsnyckel(v_id);
  perform public.brev_skicka(e, null, 'Bekräfta mejl från styrelsen i ' || fo.namn,
    public.nyhetsmejl_html(
      '<p>Hej,</p><p>Någon, förhoppningsvis du, vill få ett mejl när styrelsen i ' || public.brev_ren(fo.namn)
      || ' skriver något nytt. Bekräfta med knappen nedan.</p>'
      || '<p style="margin:28px 0"><a href="' || public.brev_ren(v_lank)
      || '" style="background:#1F2A2E;color:#ffffff;padding:14px 22px;border-radius:8px;text-decoration:none;font-size:18px">Bekräfta adressen</a></p>'
      || '<p>Bad du inte om det kan du strunta i mejlet. Utan bekräftelse får du inga fler mejl, och adressen tas bort efter en vecka.</p>',
      'Styrelsen och Styrsam ber aldrig om koder, lösenord eller betalningar i ett mejl.'));
end $$;

-- Den boende öppnar länken i mejlet.
create function public.nyhetsmejl_status(p_nyckel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare n public.nyhetsmejl; fo public.foreningar;
begin
  n := public.nyhetsmejl_for_lank(p_nyckel);
  select * into fo from public.foreningar where id = n.forening_id;
  return jsonb_build_object('forening', fo.namn, 'epost', n.epost, 'bekraftad', n.bekraftad is not null, 'sida', fo.formular_nyckel);
end $$;

create function public.bekrafta_nyhetsmejl(p_nyckel text) returns void
language plpgsql security definer set search_path = '' as $$
declare n public.nyhetsmejl;
begin
  n := public.nyhetsmejl_for_lank(p_nyckel);
  update public.nyhetsmejl set bekraftad = coalesce(bekraftad, now()) where id = n.id;
end $$;

create function public.sluta_nyhetsmejl(p_nyckel text) returns void
language plpgsql security definer set search_path = '' as $$
declare n public.nyhetsmejl;
begin
  n := public.nyhetsmejl_for_lank(p_nyckel);
  delete from public.nyhetsmejl where id = n.id;
end $$;

-- ---------------------------------------------------------------- 6. Styrelsen skriver
-- En nyhet läggs ut, och om styrelsen vill går ett mejl till alla som bekräftat sin adress.
-- Högst tre mejlade nyheter om dagen, så att ingen fyller de boendes inkorgar av misstag.
create function public.publicera_nyhet(p_forening uuid, p_rubrik text, p_text text, p_visas_till date default null, p_mejla boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  fo public.foreningar;
  v_adress text;
  v_html text;
  v_skickade int := 0;
  v_mottagare int := 0;
  m record;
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
    select * into fo from public.foreningar where id = p_forening;
    select varde into v_adress from public.brev_installningar where nyckel = 'app_adress';
    select count(*) into v_mottagare from public.nyhetsmejl x where x.forening_id = p_forening and x.bekraftad is not null;
    if v_adress is not null and v_mottagare > 0 then
      v_html := '<h1 style="font-size:24px;line-height:1.3;margin:0 0 16px">' || public.brev_ren(btrim(p_rubrik)) || '</h1>'
        || '<p>' || replace(public.brev_ren(btrim(p_text)), chr(10), '<br>') || '</p>'
        || '<p style="margin:28px 0"><a href="' || public.brev_ren(v_adress || '?boende=' || fo.formular_nyckel)
        || '" style="background:#1F2A2E;color:#ffffff;padding:14px 22px;border-radius:8px;text-decoration:none;font-size:18px">Läs mer från styrelsen</a></p>';
      for m in select x.id, x.epost from public.nyhetsmejl x where x.forening_id = p_forening and x.bekraftad is not null loop
        if public.brev_skicka(m.epost, null, fo.namn || ': ' || regexp_replace(btrim(p_rubrik), '\s+', ' ', 'g'),
             public.nyhetsmejl_html(v_html,
               'Du får mejlet för att du har bett om nyheter från styrelsen i ' || public.brev_ren(fo.namn) || '. '
               || '<a href="' || public.brev_ren(v_adress || '?nyheter=' || public.nyhetsnyckel(m.id)) || '" style="color:#525A66">Sluta få mejl</a>.')) then
          v_skickade := v_skickade + 1;
        end if;
      end loop;
    end if;
    -- mejlade säger hur många mejl som lämnades till e-posttjänsten, inte hur många som kom fram.
    update public.nyheter set mejlad = now(), mejlade = v_skickade where id = v_id;
  end if;
  return jsonb_build_object('id', v_id, 'mejlade', v_skickade, 'mottagare', v_mottagare);
end $$;

-- Hur många som har bekräftat att de vill ha mejl. Styrelsen ser antalet, aldrig adresserna.
create function public.nyhetsmejl_antal(p_forening uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case when p_forening in (select public.mina_foreningar())
              then (select count(*)::int from public.nyhetsmejl x where x.forening_id = p_forening and x.bekraftad is not null) end
$$;

-- ---------------------------------------------------------------- 7. Gallring
-- En adress som aldrig bekräftades tas bort efter en vecka.
create function public.rensa_nyhetsmejl() returns integer
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.nyhetsmejl where bekraftad is null and coalesce(bekraftelse_skickad, skapad) < now() - interval '7 days';
  get diagnostics n = row_count;
  return n;
end $$;

do $outer$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('styrsam-rensa-nyhetsmejl', '41 2 * * *', 'select public.rensa_nyhetsmejl()');
    exception when others then
      raise notice 'Gallringen av nyhetsmejl schemalades inte: %', sqlerrm;
    end;
  end if;
end $outer$;

-- ---------------------------------------------------------------- 8. Rättigheter
revoke execute on function public.nyhetsnyckel(uuid), public.boendeforening(text), public.nyhetsmejl_for_lank(text),
  public.nyhetsmejl_html(text, text), public.rensa_nyhetsmejl(), public.nyhet_fast() from public, anon, authenticated;
grant execute on function public.rensa_nyhetsmejl() to service_role;
revoke execute on function public.boendesidan(text), public.prenumerera_nyheter(text, text), public.nyhetsmejl_status(text),
  public.bekrafta_nyhetsmejl(text), public.sluta_nyhetsmejl(text) from public;
grant execute on function public.boendesidan(text), public.prenumerera_nyheter(text, text), public.nyhetsmejl_status(text),
  public.bekrafta_nyhetsmejl(text), public.sluta_nyhetsmejl(text) to anon, authenticated;
revoke execute on function public.publicera_nyhet(uuid, text, text, date, boolean), public.nyhetsmejl_antal(uuid) from public, anon;
grant execute on function public.publicera_nyhet(uuid, text, text, date, boolean), public.nyhetsmejl_antal(uuid) to authenticated;
