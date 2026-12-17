-- Styrsam: synpunkter till oss som bygger Styrsam, och revisorns frågor till styrelsen.

-- ---------------------------------------------------------------- 1. Synpunkter
-- Det någon i en förening skriver till oss om Styrsam: vad som är krångligt, saknas eller inte fungerar.
-- Ingen i föreningen läser raderna i appen. Bara vi läser dem, i databasen. De tas bort efter 24 månader.
create table public.synpunkter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid references public.personer (id) on delete set null,
  roll text check (roll is null or length(roll) <= 20),
  sida text check (sida is null or length(sida) <= 40),
  text text not null check (length(btrim(text)) between 3 and 2000),
  vill_ha_svar boolean not null default false,
  skapad timestamptz not null default now()
);
create index synpunkter_forening on public.synpunkter (forening_id, skapad);
create index synpunkter_person on public.synpunkter (person_id, skapad);
comment on table public.synpunkter is 'Synpunkter om Styrsam från användare. Läses bara av oss. Gallras efter 24 månader.';

create function public.lamna_synpunkt(p_forening uuid, p_sida text, p_text text, p_vill_ha_svar boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); r text;
begin
  if jag is null or p_forening is null or p_forening not in (select public.mina_foreningar()) then
    raise exception 'Bara den som har ett uppdrag i föreningen kan skriva' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_text, ''))) not between 3 and 2000 then
    raise exception 'Skriv mellan tre och 2 000 tecken' using errcode = '22023';
  end if;
  if length(coalesce(p_sida, '')) > 40 then
    raise exception 'Sidans namn är för långt' using errcode = '22023';
  end if;
  delete from public.synpunkter where skapad < now() - interval '24 months';
  if (select count(*) from public.synpunkter s where s.person_id = jag and s.skapad > now() - interval '1 day') >= 10 then
    raise exception 'Du har skrivit tio gånger det senaste dygnet' using errcode = '54000';
  end if;
  select x.roll into r from public.roller x
   where x.forening_id = p_forening and x.person_id = jag and x.roll <> 'boende'
     and x.mandat_fran <= current_date and (x.mandat_till is null or x.mandat_till >= current_date)
   order by array_position(array['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant', 'revisor', 'forvaltare', 'valberedning'], x.roll)
   limit 1;
  insert into public.synpunkter (forening_id, person_id, roll, sida, text, vill_ha_svar)
  values (p_forening, jag, r, nullif(btrim(coalesce(p_sida, '')), ''), btrim(p_text), coalesce(p_vill_ha_svar, false));
end $$;

-- ---------------------------------------------------------------- 2. Revisorns frågor
-- Revisorn frågar styrelsen om en faktura, ett beslut eller något allmänt. En ordinarie ledamot svarar.
-- Ett svar går inte att ändra. Vill revisorn veta mer ställer hon eller han en ny fråga.
-- galler är en kort beskrivning av fakturan eller beslutet, så att frågan går att läsa också när det har gallrats.
create table public.revisorsfragor (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  faktura_id uuid,
  beslut_id uuid,
  galler text check (galler is null or length(galler) <= 300),
  text text not null check (length(btrim(text)) between 3 and 1000),
  stalld timestamptz not null default now(),
  stalld_av uuid references public.personer (id) on delete set null,
  svar text check (svar is null or length(btrim(svar)) between 1 and 2000),
  svarad timestamptz,
  svarad_av uuid references public.personer (id) on delete set null,
  check ((svar is null) = (svarad is null)),
  check (faktura_id is null or beslut_id is null),
  foreign key (forening_id, faktura_id) references public.fakturor (forening_id, id) on delete set null (faktura_id),
  foreign key (forening_id, beslut_id) references public.beslut (forening_id, id) on delete set null (beslut_id)
);
create index revisorsfragor_forening on public.revisorsfragor (forening_id, stalld);
create index revisorsfragor_faktura on public.revisorsfragor (forening_id, faktura_id);
create index revisorsfragor_beslut on public.revisorsfragor (forening_id, beslut_id);
create index revisorsfragor_stalld_av on public.revisorsfragor (stalld_av);
create index revisorsfragor_svarad_av on public.revisorsfragor (svarad_av);

-- Den som är revisor i föreningen i dag.
create function public.ar_revisor(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roller r join public.personer p on p.id = r.person_id
    where p.auth_user_id = auth.uid() and r.forening_id = f and r.roll = 'revisor'
      and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date))
$$;

create function public.stall_revisorsfraga(p_forening uuid, p_faktura uuid, p_beslut uuid, p_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); g text; ny uuid;
begin
  if jag is null or p_forening is null or not public.ar_revisor(p_forening) then
    raise exception 'Bara föreningens revisor ställer frågor här' using errcode = '42501';
  end if;
  if not public.far_skriva(p_forening) then
    raise exception 'Föreningen är i läsläge' using errcode = '42501';
  end if;
  if p_faktura is not null and p_beslut is not null then
    raise exception 'En fråga gäller en faktura eller ett beslut, inte båda' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_text, ''))) not between 3 and 1000 then
    raise exception 'Skriv frågan, med mellan tre och 1 000 tecken' using errcode = '22023';
  end if;
  if p_faktura is not null then
    select 'Fakturan från ' || l.namn || ', nummer ' || f.fakturanummer || ', '
           || replace(replace(to_char(f.belopp, 'FM999G999G999G990D00'), ',', ' '), '.', ',') || ' kr' into g
      from public.fakturor f join public.leverantorer l on l.id = f.leverantor_id
     where f.id = p_faktura and f.forening_id = p_forening;
    if g is null then raise exception 'Fakturan finns inte i föreningen' using errcode = '22023'; end if;
  end if;
  if p_beslut is not null then
    select 'Beslutet: ' || left(b.beslutstext, 240) into g from public.beslut b where b.id = p_beslut and b.forening_id = p_forening;
    if g is null then raise exception 'Beslutet finns inte i föreningen' using errcode = '22023'; end if;
  end if;
  if (select count(*) from public.revisorsfragor q where q.forening_id = p_forening and q.svar is null) >= 50 then
    raise exception 'Femtio frågor väntar redan på svar' using errcode = '54000';
  end if;
  insert into public.revisorsfragor (forening_id, faktura_id, beslut_id, galler, text, stalld_av)
  values (p_forening, p_faktura, p_beslut, left(g, 300), btrim(p_text), jag) returning revisorsfragor.id into ny;
  return ny;
end $$;

-- Styrelsen svarar genom en ordinarie ledamot. Svaret står kvar som det skrevs.
create function public.svara_revisorsfraga(p_fraga uuid, p_svar text) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); q public.revisorsfragor;
begin
  select * into q from public.revisorsfragor where id = p_fraga for update;
  if not found or jag is null or q.forening_id not in (select public.mina_styrelser()) or not public.ar_ordinarie(q.forening_id) then
    raise exception 'Bara en ordinarie ledamot svarar revisorn' using errcode = '42501';
  end if;
  if q.svar is not null then
    raise exception 'Frågan är redan besvarad' using errcode = '23505';
  end if;
  if length(btrim(coalesce(p_svar, ''))) not between 1 and 2000 then
    raise exception 'Skriv svaret, med högst 2 000 tecken' using errcode = '22023';
  end if;
  update public.revisorsfragor set svar = btrim(p_svar), svarad = clock_timestamp(), svarad_av = jag where id = q.id;
end $$;

-- Revisorn kan ta tillbaka sin egen fråga så länge ingen har svarat.
create function public.ta_tillbaka_revisorsfraga(p_fraga uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); q public.revisorsfragor;
begin
  select * into q from public.revisorsfragor where id = p_fraga for update;
  if not found or jag is null or q.stalld_av is distinct from jag or not public.ar_revisor(q.forening_id) then
    raise exception 'Bara den som ställde frågan tar tillbaka den' using errcode = '42501';
  end if;
  if q.svar is not null then
    raise exception 'Frågan är redan besvarad' using errcode = '23505';
  end if;
  delete from public.revisorsfragor where id = q.id;
end $$;

-- ---------------------------------------------------------------- 3. Skydd, logg och rättigheter
alter table public.synpunkter enable row level security;
alter table public.revisorsfragor enable row level security;
-- Synpunkterna har ingen regel: ingen läser dem genom appen.
revoke all on public.synpunkter from anon, authenticated;
create policy revisorsfragor_las on public.revisorsfragor for select to authenticated using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.revisorsfragor from anon, authenticated;
revoke select on public.revisorsfragor from anon;

create trigger revisorsfragor_logg after insert or update or delete on public.revisorsfragor
  for each row execute function public.logga();

revoke execute on function public.lamna_synpunkt(uuid, text, text, boolean), public.ar_revisor(uuid),
  public.stall_revisorsfraga(uuid, uuid, uuid, text), public.svara_revisorsfraga(uuid, text),
  public.ta_tillbaka_revisorsfraga(uuid) from public, anon;
grant execute on function public.lamna_synpunkt(uuid, text, text, boolean), public.ar_revisor(uuid),
  public.stall_revisorsfraga(uuid, uuid, uuid, text), public.svara_revisorsfraga(uuid, text),
  public.ta_tillbaka_revisorsfraga(uuid) to authenticated;
