-- Styrsam: styrelsemötet före mötet, och underhållsplanen.
--
-- 1. Styrelsemöten. Styrelsen bestämmer dag, tid och plats för nästa möte och skriver dagordningen. Kallelsen
--    skickas från ledamotens egen e-post, och Styrsam sparar bara att den är skickad. Efter mötet blir
--    dagordningen punkterna i protokollet.
-- 2. Underhållsplanen. Större åtgärder i huset, år för år, med ungefärlig kostnad.

-- ---------------------------------------------------------------- 1. Styrelsemöten
alter table public.moten
  add column kallelse_skickad timestamptz,
  add column andrad timestamptz not null default now(),
  add column planerat_av uuid references public.personer (id) on delete set null;

-- Dagordningen är en lista med rubriker. Tomma rader tas bort.
create function public.rensa_dagordning(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare ut jsonb := '[]'; x jsonb; t text;
begin
  if p is null or jsonb_typeof(p) <> 'array' then
    raise exception 'Dagordningen kunde inte läsas' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(x) <> 'string' then
      raise exception 'Dagordningen kunde inte läsas' using errcode = '22023';
    end if;
    t := btrim(x #>> '{}');
    if t = '' then continue; end if;
    if length(t) > 200 then
      raise exception 'En punkt på dagordningen får vara högst 200 tecken' using errcode = '22023';
    end if;
    ut := ut || to_jsonb(t);
  end loop;
  if jsonb_array_length(ut) not between 1 and 40 then
    raise exception 'Dagordningen behöver mellan en och 40 punkter' using errcode = '22023';
  end if;
  return ut;
end $$;
revoke execute on function public.rensa_dagordning(jsonb) from public, anon, authenticated;

-- Bestämmer ett nytt styrelsemöte eller ändrar ett som inte har något protokoll än.
create function public.planera_mote(p_forening uuid, p_mote uuid, p_datum date, p_tid time, p_plats text, p_dagordning jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); idag date := (now() at time zone 'Europe/Stockholm')::date; ny uuid; ren jsonb;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen bestämmer möten' using errcode = '42501';
  end if;
  if p_datum is null or p_tid is null or p_datum < idag or p_datum > idag + 366 then
    raise exception 'Välj en dag från i dag och högst ett år framåt' using errcode = '22023';
  end if;
  if length(coalesce(p_plats, '')) > 200 then
    raise exception 'Platsen får vara högst 200 tecken' using errcode = '22023';
  end if;
  ren := public.rensa_dagordning(p_dagordning);
  if p_mote is null then
    if (select count(*) from public.moten m where m.forening_id = p_forening and m.typ = 'styrelsemote' and m.datum >= now() - interval '1 day') >= 12 then
      raise exception 'Det finns redan tolv kommande möten. Ta bort ett först.' using errcode = '54000';
    end if;
    insert into public.moten (forening_id, typ, datum, plats, dagordning, planerat_av)
    values (p_forening, 'styrelsemote', (p_datum + p_tid) at time zone 'Europe/Stockholm', nullif(btrim(p_plats), ''), ren, jag)
    returning moten.id into ny;
    return ny;
  end if;
  update public.moten m
     set datum = (p_datum + p_tid) at time zone 'Europe/Stockholm', plats = nullif(btrim(p_plats), ''), dagordning = ren, andrad = clock_timestamp()
   where m.id = p_mote and m.forening_id = p_forening and m.typ = 'styrelsemote'
     and not exists (select 1 from public.protokoll x where x.mote_id = m.id);
  if not found then
    raise exception 'Mötet finns inte, eller har redan ett protokoll' using errcode = '42501';
  end if;
  return p_mote;
end $$;
revoke execute on function public.planera_mote(uuid, uuid, date, time, text, jsonb) from public, anon;
grant execute on function public.planera_mote(uuid, uuid, date, time, text, jsonb) to authenticated;

-- Ledamoten skickar kallelsen med sin egen e-post och säger sedan till här.
create function public.markera_kallelse(p_mote uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.moten m set kallelse_skickad = clock_timestamp()
   where m.id = p_mote and m.typ = 'styrelsemote' and m.forening_id in (select public.mina_styrelser());
  if not found then
    raise exception 'Bara styrelsen skickar kallelsen' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.markera_kallelse(uuid) from public, anon;
grant execute on function public.markera_kallelse(uuid) to authenticated;

-- Ett möte som inte blev av tas bort, så länge det inte har något protokoll eller beslut.
create function public.ta_bort_mote(p_mote uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.moten m
   where m.id = p_mote and m.typ = 'styrelsemote' and m.forening_id in (select public.mina_styrelser())
     and not exists (select 1 from public.protokoll x where x.mote_id = m.id)
     and not exists (select 1 from public.beslut b where b.mote_id = m.id);
  if not found then
    raise exception 'Mötet finns inte, eller har redan ett protokoll' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.ta_bort_mote(uuid) from public, anon;
grant execute on function public.ta_bort_mote(uuid) to authenticated;

-- Protokollet för ett bestämt möte börjar med dagordningens punkter. Finns det redan ett protokoll lämnas det tillbaka.
create function public.protokoll_for_mote(p_mote uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); m public.moten; pr uuid; punkter jsonb; narvarande jsonb; ordf uuid;
begin
  select * into m from public.moten where id = p_mote for update;
  if not found or m.typ <> 'styrelsemote' or jag is null or m.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen skriver protokoll' using errcode = '42501';
  end if;
  select x.id into pr from public.protokoll x where x.mote_id = m.id order by x.skapad limit 1;
  if pr is not null then return pr; end if;
  if m.datum > now() + interval '1 day' then
    raise exception 'Protokollet skrivs tidigast dagen för mötet' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('rubrik', r.rubrik, 'beslut', '[]'::jsonb, 'text', case
           when r.rubrik ilike 'mötets öppnande%' then 'Ordföranden öppnade mötet.'
           when r.rubrik ilike 'godkännande av dagordningen%' then 'Dagordningen godkändes.'
           when r.rubrik ilike 'föregående protokoll%' then 'Föregående protokoll lades till handlingarna.'
           when r.rubrik ilike 'mötets avslutande%' then 'Ordföranden avslutade mötet.'
           else '' end) order by r.n), '[]')
    into punkter
    from jsonb_array_elements_text(m.dagordning) with ordinality as r (rubrik, n);
  select coalesce(jsonb_agg(distinct r.person_id), '[]') into narvarande
    from public.roller r
   where r.forening_id = m.forening_id and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date);
  select r.person_id into ordf from public.roller r
   where r.forening_id = m.forening_id and r.roll = 'ordforande'
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date) limit 1;
  insert into public.protokoll (forening_id, mote_id, innehall, skapad_av)
  values (m.forening_id, m.id, public.rensa_protokoll(m.forening_id, jsonb_strip_nulls(jsonb_build_object(
            'narvarande', narvarande, 'ordforande', ordf, 'sekreterare', jag, 'punkter', punkter))), jag)
  returning protokoll.id into pr;
  return pr;
end $$;
revoke execute on function public.protokoll_for_mote(uuid) from public, anon;
grant execute on function public.protokoll_for_mote(uuid) to authenticated;

-- Ett utkast till protokoll som tas bort tar inte med sig ett möte som styrelsen har bestämt med dagordning.
create or replace function public.ta_bort_protokollutkast(p_protokoll uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pr public.protokoll;
begin
  select * into pr from public.protokoll where id = p_protokoll for update;
  if not found or pr.forening_id not in (select public.mina_styrelser()) or not public.far_skriva(pr.forening_id) then
    raise exception 'Bara styrelsen tar bort utkast' using errcode = '42501';
  end if;
  if pr.status <> 'utkast' then
    raise exception 'Bara utkast kan tas bort. Ett klart protokoll sparas för gott.' using errcode = '42501';
  end if;
  delete from public.protokoll where id = pr.id;
  delete from public.moten m where m.id = pr.mote_id and m.planerat_av is null
     and not exists (select 1 from public.protokoll x where x.mote_id = m.id)
     and not exists (select 1 from public.beslut b where b.mote_id = m.id);
end $$;

-- Kallelsen går till styrelsens e-postadresser. Bara den som själv sitter i styrelsen får dem, och bara för sin förening.
create function public.styrelsens_epost(p_forening uuid) returns table (namn text, epost text)
language sql stable security definer set search_path = '' as $$
  select distinct p.namn, p.epost
    from public.roller r join public.personer p on p.id = r.person_id
   where r.forening_id = p_forening and p_forening in (select public.mina_styrelser())
     and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
     and p.epost is not null and p.epost <> ''
$$;
revoke execute on function public.styrelsens_epost(uuid) from public, anon;
grant execute on function public.styrelsens_epost(uuid) to authenticated;

-- ---------------------------------------------------------------- 2. Underhållsplanen
-- Styrelsen skriver och ändrar raderna direkt. Radnivåskyddet från grunden gäller: läsa får alla i föreningen,
-- skriva får styrelsen så länge föreningen inte är i läsläge.
alter table public.underhall
  add column andrad timestamptz not null default now(),
  add column genomfort_ar int,
  add constraint underhall_text check (length(btrim(komponent)) between 1 and 120 and length(btrim(atgard)) between 1 and 300),
  add constraint underhall_ar check (planerat_ar is null or planerat_ar between 1990 and 2100),
  add constraint underhall_genomfort_ar check (genomfort_ar is null or genomfort_ar between 1990 and 2100),
  add constraint underhall_kostnad check (kostnad is null or kostnad between 0 and 1000000000);

-- Högst 400 rader per förening, så att planen går att läsa och skriva ut.
create function public.underhall_tak() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.underhall u where u.forening_id = new.forening_id) >= 400 then
    raise exception 'Underhållsplanen har redan 400 rader. Ta bort gamla rader först.' using errcode = '54000';
  end if;
  return new;
end $$;
revoke execute on function public.underhall_tak() from public, anon, authenticated;
create trigger underhall_tak before insert on public.underhall for each row execute function public.underhall_tak();
