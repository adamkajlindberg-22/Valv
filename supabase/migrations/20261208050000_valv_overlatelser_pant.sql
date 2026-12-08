-- Valv: köp och försäljning av bostadsrätter, pantsättningar och bevakning av avgifter.
-- Medlemsprövningen avgörs av styrelsen. Beslutet registreras bara av servern, efter BankID från
-- två ledamöter, och kan sedan inte ändras. Föreningen ska säga till banken i tid när en pantsatt
-- lägenhet har obetalda avgifter (bostadsrättslagen 7 kap. 31 §), annars kan förmånsrätten gå förlorad.

-- ---------------------------------------------------------------- köp och försäljning

create table public.overlatelser (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  lagenhet text not null check (length(lagenhet) between 1 and 20),
  saljare_medlem_id uuid,
  kopare jsonb not null default '[]' check (jsonb_typeof(kopare) = 'array'), -- [{namn, andel}], aldrig personnummer
  pris numeric(14, 0) check (pris >= 0),
  kontrakt_datum date,
  tilltrade date,
  ansokan_inkom date not null default current_date,
  status text not null default 'inkommen' check (status in ('inkommen', 'beviljad', 'nekad', 'aterkallad')),
  beslut_datum date,
  beslut_signerare uuid[] not null default '{}',
  nekad_skal text check (length(nekad_skal) <= 4000),
  unique (forening_id, id),
  foreign key (forening_id, saljare_medlem_id) references public.medlemmar (forening_id, id) on delete set null (saljare_medlem_id),
  check (tilltrade is null or kontrakt_datum is null or tilltrade >= kontrakt_datum),
  -- Ett beslut har alltid datum och två underskrifter, och ett nej har alltid ett skäl.
  check (status not in ('beviljad', 'nekad') or (beslut_datum is not null and cardinality(beslut_signerare) >= 2)),
  check (status <> 'nekad' or coalesce(length(trim(nekad_skal)), 0) > 0)
);
create index overlatelser_forening on public.overlatelser (forening_id, status);

-- Anropas bara av servern, när BankID visat att signerarna är de personer som anges.
-- Signerarna ska vara två olika ordinarie ledamöter med pågående mandat i föreningen.
create or replace function public.registrera_medlemsbeslut(
  p_overlatelse uuid, p_beslut text, p_signerare uuid[], p_skal text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.overlatelser;
  giltiga integer;
begin
  if p_beslut not in ('beviljad', 'nekad') then
    raise exception 'Beslutet ska vara beviljad eller nekad' using errcode = '22023';
  end if;
  select * into o from public.overlatelser where id = p_overlatelse for update;
  if not found or o.status <> 'inkommen' then
    raise exception 'Ansökan väntar inte på beslut' using errcode = '22023';
  end if;
  select count(distinct r.person_id) into giltiga
  from public.roller r
  where r.forening_id = o.forening_id
    and r.person_id = any (p_signerare)
    and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
    and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date);
  if giltiga < 2 then
    raise exception 'Beslutet kräver underskrift av två ledamöter i styrelsen' using errcode = '42501';
  end if;
  update public.overlatelser
     set status = p_beslut, beslut_datum = current_date, beslut_signerare = p_signerare,
         nekad_skal = case when p_beslut = 'nekad' then p_skal end
   where id = p_overlatelse;
end $$;

-- Ett fattat beslut är låst. Undantag: hela föreningen tas bort, eller säljaren raderas som person (GDPR),
-- vilket bara tömmer kopplingen till säljaren.
create or replace function public.las_medlemsbeslut() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('beviljad', 'nekad') then
    if tg_op = 'DELETE' and not exists (select 1 from public.foreningar where id = old.forening_id) then
      return old;
    end if;
    if tg_op = 'UPDATE' and new.saljare_medlem_id is null
       and (new.forening_id, new.lagenhet, new.kopare, new.pris, new.kontrakt_datum, new.tilltrade, new.ansokan_inkom,
            new.status, new.beslut_datum, new.beslut_signerare, new.nekad_skal)
           is not distinct from
           (old.forening_id, old.lagenhet, old.kopare, old.pris, old.kontrakt_datum, old.tilltrade, old.ansokan_inkom,
            old.status, old.beslut_datum, old.beslut_signerare, old.nekad_skal) then
      return new;
    end if;
    raise exception 'Beslutet om medlemskap är fattat och kan inte ändras' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger overlatelser_las before update or delete on public.overlatelser
  for each row execute function public.las_medlemsbeslut();

-- ---------------------------------------------------------------- pantsättningar

-- Föreningen antecknar pantsättningar tills Lantmäteriets bostadsrättsregister tar över (6 a kap. 2 §).
create table public.pantsattningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  lagenhet text not null check (length(lagenhet) between 1 and 20),
  medlem_id uuid,
  panthavare text not null check (length(panthavare) between 1 and 200),
  underrattad date not null,                       -- dagen föreningen fick bankens underrättelse
  antecknad date not null default current_date,
  avregistrerad date,
  senast_varnad date,                               -- senaste gången panthavaren fick veta om obetalda avgifter
  foreign key (forening_id, medlem_id) references public.medlemmar (forening_id, id) on delete set null (medlem_id),
  check (antecknad >= underrattad),
  check (avregistrerad is null or avregistrerad >= antecknad)
);
create index pantsattningar_lagenhet on public.pantsattningar (forening_id, lagenhet) where avregistrerad is null;

-- ---------------------------------------------------------------- avgifter

create table public.avgifter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  lagenhet text not null check (length(lagenhet) between 1 and 20),
  typ text not null check (typ in ('arsavgift', 'overlatelseavgift', 'pantsattningsavgift', 'andrahandsavgift')),
  belopp numeric(12, 0) not null check (belopp >= 0),
  forfaller date not null,
  betald date
);
create index avgifter_obetalda on public.avgifter (forening_id, lagenhet) where betald is null;

-- Pantsatta lägenheter där banken ska underrättas: obetalt mer än en månads årsavgift,
-- och äldsta obetalda avgiften förföll för mer än två veckor sedan. Tas bort ur listan när banken fått veta.
create or replace function public.pant_att_varna(p_forening uuid)
returns table (pant_id uuid, lagenhet text, panthavare text, obetalt numeric, aldsta_forfallodag date)
language sql stable security definer set search_path = '' as $$
  with skuld as (
    select a.lagenhet, sum(a.belopp) as obetalt, min(a.forfaller) as aldsta
    from public.avgifter a
    where a.forening_id = p_forening and a.betald is null and a.forfaller < current_date
    group by a.lagenhet
  ),
  manad as (
    select distinct on (a.lagenhet) a.lagenhet, a.belopp
    from public.avgifter a
    where a.forening_id = p_forening and a.typ = 'arsavgift'
    order by a.lagenhet, a.forfaller desc
  )
  select p.id, p.lagenhet, p.panthavare, s.obetalt, s.aldsta
  from public.pantsattningar p
  join skuld s on s.lagenhet = p.lagenhet
  join manad m on m.lagenhet = p.lagenhet
  where p.forening_id = p_forening
    and p.forening_id in (select public.mina_foreningar())
    and p.avregistrerad is null
    and s.obetalt > m.belopp
    and s.aldsta < current_date - 14
    and (p.senast_varnad is null or p.senast_varnad < s.aldsta)
  order by s.aldsta
$$;

-- ---------------------------------------------------------------- skydd, loggning och rättigheter

do $$
declare t text;
begin
  foreach t in array array['overlatelser', 'pantsattningar', 'avgifter'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "läsa" on public.%I for select to authenticated using (forening_id in (select public.mina_foreningar()))', t);
    execute format('create policy "styrelsen skapar" on public.%I for insert to authenticated with check (forening_id in (select public.mina_styrelser()))', t);
    execute format('create policy "styrelsen ändrar" on public.%I for update to authenticated using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()))', t);
    execute format('create policy "styrelsen tar bort" on public.%I for delete to authenticated using (forening_id in (select public.mina_styrelser()))', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.logga()', t || '_logg', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Status, beslut och underskrifter sätts bara av servern.
revoke insert, update on public.overlatelser from authenticated;
grant insert (forening_id, lagenhet, saljare_medlem_id, kopare, pris, kontrakt_datum, tilltrade, ansokan_inkom)
  on public.overlatelser to authenticated;
grant update (lagenhet, saljare_medlem_id, kopare, pris, kontrakt_datum, tilltrade) on public.overlatelser to authenticated;

revoke execute on function public.registrera_medlemsbeslut(uuid, text, uuid[], text), public.pant_att_varna(uuid)
  from public, anon, authenticated;
grant execute on function public.pant_att_varna(uuid) to authenticated;
