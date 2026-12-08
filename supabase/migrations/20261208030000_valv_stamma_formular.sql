-- Valv: stämman, komponenter för K3 och medlemmarnas formulär.
-- Samma regler som tidigare: radnivåskydd på allt, bara styrelsen skriver, allt loggas.

-- ---------------------------------------------------------------- stämman

-- En stämma per rad. Digital stämma kräver stöd i stadgarna. Hybrid och fysisk gör det inte.
create table public.stammor (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  mote_id uuid,
  form text not null default 'fysisk' check (form in ('fysisk', 'hybrid', 'digital')),
  stadgarna_tillater_digital boolean not null default false,
  motion_sista_dag date,
  kallelse_skickad timestamptz,
  unique (forening_id, id),
  foreign key (forening_id, mote_id) references public.moten (forening_id, id) on delete set null (mote_id),
  check (form <> 'digital' or stadgarna_tillater_digital)
);
create index stammor_forening on public.stammor (forening_id);

create table public.motioner (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  stamma_id uuid not null,
  medlem_id uuid,
  rubrik text not null check (length(rubrik) <= 200),
  text text not null check (length(text) <= 10000),
  inkom date not null default current_date,
  ai_forslag text,                                 -- förslag till yttrande, alltid märkt som AI i gränssnittet
  styrelsens_yttrande text,
  beslut text check (beslut in ('bifall', 'avslag', 'besvarad')),
  foreign key (forening_id, stamma_id) references public.stammor (forening_id, id) on delete cascade,
  foreign key (forening_id, medlem_id) references public.medlemmar (forening_id, id) on delete set null (medlem_id)
);
create index motioner_stamma on public.motioner (stamma_id);

-- En fullmakt gäller högst ett år från den dag den skrevs.
create table public.fullmakter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  stamma_id uuid not null,
  medlem_id uuid not null,
  ombud_namn text not null check (length(ombud_namn) <= 200),
  utfardad date not null default current_date,
  giltig_till date not null,
  bankid_signerad timestamptz,                     -- sätts bara av servern efter BankID
  unique (stamma_id, medlem_id),
  foreign key (forening_id, stamma_id) references public.stammor (forening_id, id) on delete cascade,
  foreign key (forening_id, medlem_id) references public.medlemmar (forening_id, id) on delete cascade,
  check (giltig_till >= utfardad and giltig_till <= utfardad + interval '1 year')
);

create table public.omrostningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  stamma_id uuid not null,
  fraga text not null check (length(fraga) <= 500),
  oppen boolean not null default false,
  unique (forening_id, id),
  foreign key (forening_id, stamma_id) references public.stammor (forening_id, id) on delete cascade
);

-- Rösterna läses aldrig rad för rad av någon inloggad, bara som resultat. En röst per medlem och fråga.
create table public.roster (
  id bigint generated always as identity primary key,
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  omrostning_id uuid not null,
  medlem_id uuid not null,
  val text not null check (val in ('ja', 'nej', 'avstar')),
  tid timestamptz not null default now(),
  unique (omrostning_id, medlem_id),
  foreign key (forening_id, omrostning_id) references public.omrostningar (forening_id, id) on delete cascade,
  foreign key (forening_id, medlem_id) references public.medlemmar (forening_id, id) on delete cascade
);

-- Anropas bara av servern, efter att BankID visat att personen är medlemmen eller har en giltig fullmakt.
create or replace function public.registrera_rost(p_omrostning uuid, p_medlem uuid, p_val text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.omrostningar;
begin
  select * into o from public.omrostningar where id = p_omrostning;
  if not found or not o.oppen then
    raise exception 'Omröstningen är inte öppen' using errcode = '22023';
  end if;
  insert into public.roster (forening_id, omrostning_id, medlem_id, val) values (o.forening_id, o.id, p_medlem, p_val);
exception when unique_violation then
  raise exception 'Medlemmen har redan röstat i den här frågan' using errcode = '23505';
end $$;

-- Resultatet, utan vem som röstat hur.
create or replace function public.rostresultat(p_omrostning uuid) returns table (val text, antal bigint)
language sql stable security definer set search_path = '' as $$
  select r.val, count(*) from public.roster r
  join public.omrostningar o on o.id = r.omrostning_id
  where r.omrostning_id = p_omrostning and o.forening_id in (select public.mina_foreningar())
  group by r.val order by r.val
$$;

-- ---------------------------------------------------------------- komponenter för K3

-- K3 kräver att byggnaden skrivs av i delar. Underlaget kommer ur underhållsplanen.
create table public.komponenter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  namn text not null,
  anskaffat_ar integer not null check (anskaffat_ar between 1800 and 2200),
  anskaffningsvarde numeric(14, 0) not null check (anskaffningsvarde >= 0),
  nyttjandeperiod_ar integer not null check (nyttjandeperiod_ar between 1 and 150)
);
create index komponenter_forening on public.komponenter (forening_id);

-- ---------------------------------------------------------------- medlemmarnas formulär

-- Varje förening har en nyckel för sitt formulär. Den sitter i en QR-kod på anslagstavlan.
alter table public.foreningar add column formular_nyckel text unique default replace(gen_random_uuid()::text, '-', '');
alter table public.arenden
  add column avsandare_namn text check (length(avsandare_namn) <= 100),
  add column avsandare_kontakt text check (length(avsandare_kontakt) <= 200);
create index arenden_formular on public.arenden (forening_id, skapad) where kanal = 'formular';

-- Det enda medlemmarna kan göra utan att logga in. Ger ett referensnummer och inget annat tillbaka.
create or replace function public.lamna_arende(
  p_nyckel text, p_lagenhet text, p_namn text, p_kategori text, p_meddelande text, p_kontakt text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  f uuid;
  m uuid;
  nytt uuid;
  namn_kat text;
begin
  if p_nyckel is null or length(p_nyckel) <> 32 then
    raise exception 'Formuläret hittades inte' using errcode = '22023';
  end if;
  select id into f from public.foreningar where formular_nyckel = p_nyckel and verifierad is not null;
  if not found then
    raise exception 'Formuläret hittades inte' using errcode = '22023';
  end if;
  if coalesce(length(trim(p_meddelande)), 0) = 0 or length(p_meddelande) > 4000
     or coalesce(length(trim(p_lagenhet)), 0) = 0 or length(p_lagenhet) > 20
     or coalesce(length(trim(p_namn)), 0) = 0 or length(p_namn) > 100
     or length(p_kontakt) > 200 then
    raise exception 'Fyll i lägenhet, namn och meddelande' using errcode = '22023';
  end if;
  namn_kat := case p_kategori when 'felanmalan' then 'Felanmälan' when 'fraga' then 'Fråga' when 'ovrigt' then 'Meddelande' end;
  if namn_kat is null then
    raise exception 'Okänd kategori' using errcode = '22023';
  end if;
  -- Skydd mot att någon fyller formuläret automatiskt.
  if (select count(*) from public.arenden where forening_id = f and kanal = 'formular' and skapad > now() - interval '1 hour') >= 30 then
    raise exception 'Formuläret tar emot många meddelanden just nu. Försök igen om en stund' using errcode = '54000';
  end if;

  select id into m from public.medlemmar where forening_id = f and lagenhet = trim(p_lagenhet) limit 1;
  insert into public.arenden (forening_id, rubrik, kategori, kanal, medlem_id, meddelande, avsandare_namn, avsandare_kontakt, kalla)
    values (f, namn_kat || ' från lägenhet ' || trim(p_lagenhet), p_kategori, 'formular', m, p_meddelande, trim(p_namn), p_kontakt, 'formulär')
    returning id into nytt;
  return upper(left(replace(nytt::text, '-', ''), 6));
end $$;

-- ---------------------------------------------------------------- skydd, loggning och rättigheter

do $$
declare t text;
begin
  foreach t in array array['stammor', 'motioner', 'fullmakter', 'omrostningar', 'komponenter'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "läsa" on public.%I for select to authenticated using (forening_id in (select public.mina_foreningar()))', t);
    execute format('create policy "styrelsen skapar" on public.%I for insert to authenticated with check (forening_id in (select public.mina_styrelser()))', t);
    execute format('create policy "styrelsen ändrar" on public.%I for update to authenticated using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()))', t);
    execute format('create policy "styrelsen tar bort" on public.%I for delete to authenticated using (forening_id in (select public.mina_styrelser()))', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.logga()', t || '_logg', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- BankID-signaturen på en fullmakt sätts bara av servern.
revoke insert, update on public.fullmakter from authenticated;
grant insert (forening_id, stamma_id, medlem_id, ombud_namn, utfardad, giltig_till) on public.fullmakter to authenticated;
grant update (ombud_namn, giltig_till) on public.fullmakter to authenticated;

-- Rösterna: ingen inloggad läser eller skriver dem direkt. Loggen tar inte med dem, så att valet förblir hemligt.
alter table public.roster enable row level security;
revoke all on public.roster from anon, authenticated;

revoke execute on function public.registrera_rost(uuid, uuid, text), public.rostresultat(uuid),
  public.lamna_arende(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.rostresultat(uuid) to authenticated;
grant execute on function public.lamna_arende(text, text, text, text, text, text) to anon, authenticated;
