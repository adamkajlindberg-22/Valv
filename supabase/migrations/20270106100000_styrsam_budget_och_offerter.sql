-- Styrsam: Budget och årsavgift, och Jämför offerter.
-- 1. Budgeten är ett dokument per år: rader med belopp, höjningen av avgiften och utfallet hittills. När styrelsen har
--    antagit budgeten går den inte att ändra förrän en ordinarie ledamot öppnar den igen.
-- 2. Leverantören får ett kostnadsslag, så att fakturorna kan läggas ihop på rätt rad i budgeten.
-- 3. Offerterna läggs in av styrelsen när de kommer med mejl eller post. Tabellerna fanns sedan tidigare men användes inte:
--    där gick offerterna att läsa först efter sista svarsdagen, och ingen i styrelsen kunde lägga in dem.
--    Valet skrivs med vem som valde och varför. Den som har anmält jäv mot firman kan inte välja den.

-- ---------------------------------------------------------------- 1. Budgeten
create table public.budgetar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  -- Året räkenskapsåret börjar. 2027 är 2027, eller 2027/2028 när året börjar i en annan månad än januari.
  ar int not null check (ar between 2000 and 2100),
  rader jsonb not null default '[]',               -- [{id, slag, namn, belopp, anteckning}]
  hojning numeric(5, 2) not null default 0 check (hojning between -50 and 100),
  fran_manad int not null default 1 check (fran_manad between 1 and 12),
  utfall jsonb not null default '{}',              -- {radens id: belopp}
  utfall_till date,
  antagen date,
  antagen_av uuid references public.personer (id) on delete set null,
  skapad timestamptz not null default now(),
  andrad timestamptz not null default now(),
  andrad_av uuid references public.personer (id) on delete set null,
  unique (forening_id, ar)
);
comment on column public.budgetar.hojning is 'Ändring av årsavgiften i procent. Beloppet på raden arsavgifter är utan ändringen.';
comment on column public.budgetar.fran_manad is 'Vilken månad i räkenskapsåret den nya avgiften gäller från. 1 är årets första månad.';
create index budgetar_antagen_av on public.budgetar (antagen_av);
create index budgetar_andrad_av on public.budgetar (andrad_av);
alter table public.budgetar enable row level security;
create policy "läsa" on public.budgetar for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "styrelsen skapar" on public.budgetar for insert to authenticated with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen ändrar" on public.budgetar for update to authenticated
  using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen tar bort ett utkast" on public.budgetar for delete to authenticated
  using (antagen is null and forening_id in (select public.mina_styrelser()));
revoke all on public.budgetar from public, anon, authenticated;
grant select, delete on public.budgetar to authenticated;
grant insert (forening_id, ar, rader, hojning, fran_manad) on public.budgetar to authenticated;
grant update (rader, hojning, fran_manad, utfall, utfall_till, antagen) on public.budgetar to authenticated;
create trigger budgetar_logg after insert or update or delete on public.budgetar
  for each row execute function public.logga();

create function public.budget_regler() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb; ids text[] := '{}'; v record;
  slagen constant text[] := array['arsavgifter', 'hyror', 'parkering', 'ovrigt_in',
    'el', 'varme', 'vatten', 'sopor', 'skotsel', 'tradgard', 'hiss', 'reparationer', 'forsakring', 'bredband', 'forvaltning',
    'revision', 'arvoden', 'fastighetsavgift', 'rantor', 'amortering', 'underhall', 'ovrigt'];
begin
  if tg_op = 'UPDATE' and old.antagen is not null and new.antagen is not null
     and (new.rader, new.hojning, new.fran_manad) is distinct from (old.rader, old.hojning, old.fran_manad) then
    raise exception 'Budgeten är antagen. Öppna den igen om den ska ändras' using errcode = '42501';
  end if;
  if jsonb_typeof(new.rader) <> 'array' or jsonb_array_length(new.rader) > 60 then
    raise exception 'Budgeten får ha högst 60 rader' using errcode = '22023';
  end if;
  for r in select * from jsonb_array_elements(new.rader) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'id', '') !~ '^[a-z0-9_-]{1,40}$' or (r ->> 'id') = any (ids)
       or not coalesce(r ->> 'slag', '') = any (slagen)
       or coalesce(jsonb_typeof(r -> 'belopp'), '') <> 'number' or (r ->> 'belopp')::numeric not between 0 and 1e10
       or length(coalesce(r ->> 'namn', '')) > 80 or length(coalesce(r ->> 'anteckning', '')) > 300 then
      raise exception 'En rad i budgeten är inte rätt ifylld' using errcode = '22023';
    end if;
    ids := ids || (r ->> 'id');
  end loop;
  if jsonb_typeof(new.utfall) <> 'object' then raise exception 'Utfallet är inte rätt ifyllt' using errcode = '22023'; end if;
  for v in select * from jsonb_each(new.utfall) loop
    if not v.key = any (ids) or jsonb_typeof(v.value) <> 'number' or (v.value #>> '{}')::numeric not between 0 and 1e10 then
      raise exception 'Utfallet är inte rätt ifyllt' using errcode = '22023';
    end if;
  end loop;
  if new.utfall <> '{}'::jsonb and new.utfall_till is null then
    raise exception 'Välj till och med vilken dag utfallet gäller' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and new.antagen is distinct from old.antagen then
    if not public.ar_ordinarie(new.forening_id) then
      raise exception 'Bara en ordinarie ledamot antar en budget eller öppnar den igen' using errcode = '42501';
    end if;
    if new.antagen > (now() at time zone 'Europe/Stockholm')::date then
      raise exception 'Dagen då budgeten antogs kan inte ligga framåt i tiden' using errcode = '22023';
    end if;
    if new.antagen is not null and jsonb_array_length(new.rader) = 0 then
      raise exception 'Budgeten är tom' using errcode = '22023';
    end if;
    new.antagen_av := case when new.antagen is null then null else public.min_person_id() end;
  end if;
  new.andrad := clock_timestamp();
  new.andrad_av := public.min_person_id();
  return new;
end $$;
revoke execute on function public.budget_regler() from public, anon, authenticated;
create trigger budgetar_regler before insert or update on public.budgetar for each row execute function public.budget_regler();

-- ---------------------------------------------------------------- 2. Leverantörens kostnadsslag
alter table public.leverantorer add column kostnadsslag text check (kostnadsslag is null or kostnadsslag in (
  'el', 'varme', 'vatten', 'sopor', 'skotsel', 'tradgard', 'hiss', 'reparationer', 'forsakring', 'bredband', 'forvaltning',
  'revision', 'arvoden', 'fastighetsavgift', 'underhall', 'ovrigt'));
comment on column public.leverantorer.kostnadsslag is 'Vilken rad i budgeten leverantörens fakturor hör till. Null betyder att styrelsen inte har valt.';
grant update (kostnadsslag) on public.leverantorer to authenticated;

-- ---------------------------------------------------------------- 3. Offerterna
drop trigger offerter_ta_emot on public.offerter;
drop function public.ta_emot_offert();
drop policy "läsa efter sista svarsdagen" on public.offerter;

alter table public.underhall add constraint underhall_forening_id_id unique (forening_id, id);
alter table public.offertforfragningar drop constraint offertforfragningar_check;
alter table public.offertforfragningar alter column sista_svarsdag drop not null;
alter table public.offertforfragningar
  -- totalt: priset för hela arbetet. ar: ett avtal som löper, med priset per år.
  add column pris_per text not null default 'totalt' check (pris_per in ('totalt', 'ar')),
  add column underhall_id uuid,
  add column vald_offert uuid,
  add column vald_nar timestamptz,
  add column vald_av uuid references public.personer (id) on delete set null,
  add column motivering text check (motivering is null or length(motivering) <= 1000),
  add column skapad timestamptz not null default now(),
  add column skapad_av uuid default public.min_person_id() references public.personer (id) on delete set null,
  add constraint offertforfragningar_underhall foreign key (forening_id, underhall_id)
    references public.underhall (forening_id, id) on delete set null (underhall_id);
create index offertforfragningar_underhall on public.offertforfragningar (forening_id, underhall_id);
create index offertforfragningar_vald_av on public.offertforfragningar (vald_av);
create index offertforfragningar_skapad_av on public.offertforfragningar (skapad_av);

alter table public.offerter
  add column moms text not null default 'inkl' check (moms in ('inkl', 'exkl')),
  add column prisform text not null default 'fast' check (prisform in ('fast', 'tak', 'lopande')),
  add column ingar_inte text check (ingar_inte is null or length(ingar_inte) <= 2000),
  add column giltig_till date,
  add column kan_borja text check (kan_borja is null or length(kan_borja) <= 120),
  add column garanti text check (garanti is null or length(garanti) <= 120),
  add column fskatt boolean not null default false,
  add column forsakring boolean not null default false,
  add column referenser boolean not null default false,
  add column dokument_id uuid,
  add column inlagd_av uuid default public.min_person_id() references public.personer (id) on delete set null,
  add constraint offerter_forening_id_id unique (forening_id, id),
  add constraint offerter_en_plats unique (forfragan_id, id),
  add constraint offerter_dokument foreign key (forening_id, dokument_id)
    references public.dokument (forening_id, id) on delete set null (dokument_id);
comment on column public.offerter.villkor is 'Vad som ingår i priset.';
create index offerter_dokument on public.offerter (forening_id, dokument_id);
create index offerter_inlagd_av on public.offerter (inlagd_av);
-- Offerten som väljs hör alltid till samma arbete.
alter table public.offertforfragningar add constraint offertforfragningar_vald foreign key (id, vald_offert)
  references public.offerter (forfragan_id, id);
create index offertforfragningar_vald on public.offertforfragningar (id, vald_offert);

create policy "läsa" on public.offerter for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "styrelsen lägger in" on public.offerter for insert to authenticated with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen ändrar" on public.offerter for update to authenticated
  using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen tar bort" on public.offerter for delete to authenticated using (forening_id in (select public.mina_styrelser()));
create policy "styrelsen tar bort innan valet" on public.offertforfragningar for delete to authenticated
  using (vald_offert is null and forening_id in (select public.mina_styrelser()));

grant delete on public.offerter, public.offertforfragningar to authenticated;
grant insert (forening_id, rubrik, underlag, sista_svarsdag, pris_per, underhall_id) on public.offertforfragningar to authenticated;
grant update (rubrik, underlag, sista_svarsdag, pris_per, underhall_id, vald_offert, motivering) on public.offertforfragningar to authenticated;
grant insert (forening_id, forfragan_id, anbudsgivare, orgnr, pris, moms, prisform, villkor, ingar_inte, giltig_till, kan_borja, garanti,
              fskatt, forsakring, referenser, dokument_id) on public.offerter to authenticated;
grant update (anbudsgivare, orgnr, pris, moms, prisform, villkor, ingar_inte, giltig_till, kan_borja, garanti,
              fskatt, forsakring, referenser, dokument_id) on public.offerter to authenticated;

-- Har styrelsen valt ligger offerterna fast, så att jämförelsen går att visa för revisorn som den såg ut.
create function public.offert_regler() returns trigger
language plpgsql security definer set search_path = '' as $$
declare fid uuid := case when tg_op = 'DELETE' then old.forfragan_id else new.forfragan_id end;
begin
  if exists (select 1 from public.offertforfragningar o where o.id = fid and o.vald_offert is not null) then
    -- Kopplingen till ett dokument som raderas släpps även efter valet.
    if tg_op = 'UPDATE' and new.dokument_id is null and to_jsonb(new) - 'dokument_id' = to_jsonb(old) - 'dokument_id' then return new; end if;
    raise exception 'Offerten är vald. Ångra valet först om något ska ändras' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.offerter o where o.forfragan_id = fid) >= 20 then
    raise exception 'Det finns redan 20 offerter på arbetet' using errcode = '54000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke execute on function public.offert_regler() from public, anon, authenticated;
create trigger offerter_regler before insert or update or delete on public.offerter for each row execute function public.offert_regler();

create function public.forfragan_regler() returns trigger
language plpgsql security definer set search_path = '' as $$
declare firma public.offerter; jag uuid := public.min_person_id();
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.offertforfragningar o where o.forening_id = new.forening_id) >= 300 then
      raise exception 'Det finns redan 300 arbeten. Ta bort något gammalt först' using errcode = '54000';
    end if;
    return new;
  end if;
  if new.vald_offert is distinct from old.vald_offert then
    if jag is not null and not public.ar_ordinarie(new.forening_id) then
      raise exception 'Bara en ordinarie ledamot väljer offert' using errcode = '42501';
    end if;
    if new.vald_offert is null then
      new.vald_nar := null; new.vald_av := null; new.motivering := null;
    else
      select * into firma from public.offerter o where o.id = new.vald_offert and o.forfragan_id = new.id;
      if not found then raise exception 'Offerten hör inte till det här arbetet' using errcode = '22023'; end if;
      if exists (select 1 from public.jav j join public.leverantorer l on l.id = j.leverantor_id
                 where j.forening_id = new.forening_id and j.person_id = jag and j.upphort is null
                   and (lower(btrim(l.namn)) = lower(btrim(firma.anbudsgivare)) or (l.orgnr is not null and l.orgnr = firma.orgnr))) then
        raise exception 'Du har uppgett en koppling till firman. En annan i styrelsen behöver välja' using errcode = '42501';
      end if;
      new.vald_nar := now(); new.vald_av := jag;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.forfragan_regler() from public, anon, authenticated;
create trigger offertforfragningar_regler before insert or update on public.offertforfragningar
  for each row execute function public.forfragan_regler();
