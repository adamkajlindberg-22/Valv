-- Styrsam: fler skydd för föreningens pengar och för styrelsen.
--
-- 1. Leverantörens telefonnummer från avtalet sparas, så att den som ringer om ett nytt bankgiro inte behöver
--    leta, och aldrig ringer numret på fakturan.
-- 2. Behörigheter utanför Styrsam: bank, kort, firmateckning, nycklar och förvaltarens portal. När någon lämnar
--    styrelsen visar appen vad som ska tas bort. En annan i styrelsen bekräftar att det är gjort.
-- 3. Jäv: varje ledamot lämnar en jävsdeklaration om året. Den som har anmält jäv mot en leverantör kan inte
--    attestera leverantörens fakturor.
-- 4. Föreningens rutin mot bedrägerier: appen skriver rutinen utifrån attestreglerna, och databasen sparar vem som
--    har läst vilken version.

-- ---------------------------------------------------------------- 1. Telefonnummer från avtalet
alter table public.leverantorer
  add column telefon text check (telefon is null or telefon ~ '^[0-9+][0-9 ()-]{5,19}$'),
  add column telefon_av uuid references public.personer (id) on delete set null,
  add column telefon_nar timestamptz;
create index leverantorer_telefon_av on public.leverantorer (telefon_av);

create function public.satt_leverantor_telefon(p_leverantor uuid, p_telefon text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer; t text := nullif(btrim(coalesce(p_telefon, '')), ''); jag uuid := public.min_person_id();
begin
  select * into l from public.leverantorer where id = p_leverantor for update;
  if not found or jag is null or l.forening_id not in (select public.mina_styrelser()) or not public.far_skriva(l.forening_id) then
    raise exception 'Leverantören finns inte' using errcode = '42501';
  end if;
  if t is not null and t !~ '^[0-9+][0-9 ()-]{5,19}$' then
    raise exception 'Skriv telefonnumret med siffror, till exempel 08-123 45 67' using errcode = '22023';
  end if;
  update public.leverantorer set telefon = t, telefon_av = case when t is null then null else jag end,
         telefon_nar = case when t is null then null else now() end
   where id = l.id;
end $$;
revoke execute on function public.satt_leverantor_telefon(uuid, text) from public, anon;
grant execute on function public.satt_leverantor_telefon(uuid, text) to authenticated;

-- ---------------------------------------------------------------- 2. Behörigheter utanför Styrsam
create table public.behorigheter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  typ text not null check (typ in ('bank_betala', 'bank_se', 'kort', 'firmatecknare', 'nycklar', 'forvaltare', 'annat')),
  beskrivning text check (beskrivning is null or length(beskrivning) <= 200),
  tillagd timestamptz not null default now(),
  tillagd_av uuid references public.personer (id) on delete set null,
  borttagen timestamptz,
  borttagen_av uuid references public.personer (id) on delete set null
);
create index behorigheter_forening on public.behorigheter (forening_id);
create index behorigheter_person on public.behorigheter (person_id);
create index behorigheter_tillagd_av on public.behorigheter (tillagd_av);
create index behorigheter_borttagen_av on public.behorigheter (borttagen_av);
alter table public.behorigheter enable row level security;
create policy behorigheter_las on public.behorigheter for select to authenticated
  using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.behorigheter from anon, authenticated;
create trigger behorigheter_logg after insert or update or delete on public.behorigheter
  for each row execute function public.logga();

-- Behörigheten gäller någon som har eller har haft ett uppdrag i föreningen.
create function public.lagg_till_behorighet(p_forening uuid, p_person uuid, p_typ text, p_beskrivning text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); b text := nullif(btrim(coalesce(p_beskrivning, '')), ''); ny uuid;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) or not public.far_skriva(p_forening) then
    raise exception 'Bara styrelsen lägger in behörigheter' using errcode = '42501';
  end if;
  if not exists (select 1 from public.roller r where r.forening_id = p_forening and r.person_id = p_person) then
    raise exception 'Personen har inget uppdrag i föreningen' using errcode = '22023';
  end if;
  if p_typ is null or p_typ not in ('bank_betala', 'bank_se', 'kort', 'firmatecknare', 'nycklar', 'forvaltare', 'annat') then
    raise exception 'Välj vilken sorts behörighet det är' using errcode = '22023';
  end if;
  if p_typ = 'annat' and b is null then
    raise exception 'Skriv vad behörigheten gäller' using errcode = '22023';
  end if;
  if b is not null and length(b) > 200 then
    raise exception 'Beskrivningen får vara högst 200 tecken' using errcode = '22023';
  end if;
  insert into public.behorigheter (forening_id, person_id, typ, beskrivning, tillagd_av)
  values (p_forening, p_person, p_typ, b, jag) returning id into ny;
  return ny;
end $$;
revoke execute on function public.lagg_till_behorighet(uuid, uuid, text, text) from public, anon;
grant execute on function public.lagg_till_behorighet(uuid, uuid, text, text) to authenticated;

-- Att en behörighet är borttagen bekräftas av någon annan än den som hade den.
create function public.ta_bort_behorighet(p_behorighet uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.behorigheter; jag uuid := public.min_person_id();
begin
  select * into b from public.behorigheter where id = p_behorighet for update;
  if not found or jag is null or b.forening_id not in (select public.mina_styrelser()) or not public.far_skriva(b.forening_id) then
    raise exception 'Behörigheten finns inte' using errcode = '42501';
  end if;
  if b.borttagen is not null then
    raise exception 'Behörigheten är redan borttagen' using errcode = '22023';
  end if;
  if b.person_id = jag then
    raise exception 'Det är din egen behörighet. En annan i styrelsen bekräftar att den är borttagen.' using errcode = '42501';
  end if;
  update public.behorigheter set borttagen = now(), borttagen_av = jag where id = b.id;
end $$;
revoke execute on function public.ta_bort_behorighet(uuid) from public, anon;
grant execute on function public.ta_bort_behorighet(uuid) to authenticated;

-- ---------------------------------------------------------------- 3. Jäv
create table public.javsdeklarationer (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  ar int not null check (ar between 2020 and 2100),
  lamnad timestamptz not null default now(),
  unique (forening_id, person_id, ar)
);
create index javsdeklarationer_person on public.javsdeklarationer (person_id);
alter table public.javsdeklarationer enable row level security;
create policy javsdeklarationer_las on public.javsdeklarationer for select to authenticated
  using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.javsdeklarationer from anon, authenticated;
create trigger javsdeklarationer_logg after insert or update or delete on public.javsdeklarationer
  for each row execute function public.logga();

create table public.jav (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  leverantor_id uuid not null,
  beskrivning text not null check (length(beskrivning) between 3 and 300),
  anmald timestamptz not null default now(),
  upphort timestamptz,
  foreign key (forening_id, leverantor_id) references public.leverantorer (forening_id, id) on delete cascade
);
create index jav_forening_leverantor on public.jav (forening_id, leverantor_id);
create index jav_person on public.jav (person_id);
alter table public.jav enable row level security;
create policy jav_las on public.jav for select to authenticated using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.jav from anon, authenticated;
create trigger jav_logg after insert or update or delete on public.jav
  for each row execute function public.logga();

-- Ledamoten lämnar årets deklaration: en lista med leverantörer och vad kopplingen är, eller en tom lista.
-- Kopplingar som inte längre finns med upphör. En koppling som finns kvar behåller sitt datum.
create function public.lamna_javsdeklaration(p_forening uuid, p_kopplingar jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); k jsonb; lev uuid; besk text; behall uuid[] := '{}';
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) or not public.far_skriva(p_forening) then
    raise exception 'Bara styrelsen lämnar jävsdeklarationer' using errcode = '42501';
  end if;
  if p_kopplingar is null or jsonb_typeof(p_kopplingar) <> 'array' or jsonb_array_length(p_kopplingar) > 50 then
    raise exception 'Deklarationen kunde inte läsas' using errcode = '22023';
  end if;
  for k in select * from jsonb_array_elements(p_kopplingar) loop
    lev := nullif(k ->> 'leverantor', '')::uuid;
    besk := btrim(coalesce(k ->> 'beskrivning', ''));
    if not exists (select 1 from public.leverantorer l where l.id = lev and l.forening_id = p_forening) then
      raise exception 'Leverantören finns inte i föreningen' using errcode = '22023';
    end if;
    if length(besk) < 3 or length(besk) > 300 then
      raise exception 'Skriv kort vad kopplingen är, till exempel att din bror äger firman' using errcode = '22023';
    end if;
    if exists (select 1 from public.jav j where j.forening_id = p_forening and j.person_id = jag and j.leverantor_id = lev and j.upphort is null) then
      update public.jav set beskrivning = besk
       where forening_id = p_forening and person_id = jag and leverantor_id = lev and upphort is null;
    else
      insert into public.jav (forening_id, person_id, leverantor_id, beskrivning) values (p_forening, jag, lev, besk);
    end if;
    behall := behall || lev;
  end loop;
  update public.jav set upphort = now()
   where forening_id = p_forening and person_id = jag and upphort is null and not (leverantor_id = any (behall));
  insert into public.javsdeklarationer (forening_id, person_id, ar)
  values (p_forening, jag, extract(year from (now() at time zone 'Europe/Stockholm'))::int)
  on conflict (forening_id, person_id, ar) do update set lamnad = now();
end $$;
revoke execute on function public.lamna_javsdeklaration(uuid, jsonb) from public, anon;
grant execute on function public.lamna_javsdeklaration(uuid, jsonb) to authenticated;

-- Attesten stoppas för den som har anmält jäv mot leverantören.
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
  if exists (select 1 from public.jav j where j.forening_id = f.forening_id and j.person_id = new.person_id
               and j.leverantor_id = f.leverantor_id and j.upphort is null) then
    raise exception 'Du har anmält jäv mot leverantören. En annan ledamot attesterar fakturan.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.prova_attest() from public, anon, authenticated;

-- ---------------------------------------------------------------- 4. Rutinen mot bedrägerier
-- Versionen är en kort kod för attestreglerna när rutinen lästes. Ändras reglerna blir det en ny version.
create table public.rutin_lasningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  version text not null check (version ~ '^[a-z0-9-]{1,64}$'),
  last timestamptz not null default now(),
  unique (forening_id, person_id, version)
);
create index rutin_lasningar_person on public.rutin_lasningar (person_id);
alter table public.rutin_lasningar enable row level security;
create policy rutin_lasningar_las on public.rutin_lasningar for select to authenticated
  using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.rutin_lasningar from anon, authenticated;

create function public.las_rutin(p_forening uuid, p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id();
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen bekräftar rutinen' using errcode = '42501';
  end if;
  if p_version is null or p_version !~ '^[a-z0-9-]{1,64}$' then
    raise exception 'Rutinen kunde inte läsas' using errcode = '22023';
  end if;
  insert into public.rutin_lasningar (forening_id, person_id, version) values (p_forening, jag, p_version)
  on conflict (forening_id, person_id, version) do nothing;
end $$;
revoke execute on function public.las_rutin(uuid, text) from public, anon;
grant execute on function public.las_rutin(uuid, text) to authenticated;
