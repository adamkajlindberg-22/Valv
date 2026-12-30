-- Mötena: en pågående inspelning går inte att avsluta från en annan enhet, protokollet behåller mötets klockslag och
-- anmälan av beslut mellan möten, det som är klart går inte att skriva om, styrelsen läser sina utkast och utskrifter
-- också i läsläget, och stämman går att ändra, ställa in och kalla till som extra stämma.

-- ---------------------------------------------------------------- 1. styrelsen läser också i läsläget
-- mina_styrelser() är de föreningar man får skriva i. När abonnemanget är slut ska styrelsen fortfarande kunna läsa och
-- ta ut allt sitt, också utkast och utskrifter som bara styrelsen ser. Funktionen används bara i regler för att läsa.
create function public.mina_styrelser_lasa() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.forening_id from public.roller r join public.personer p on p.id = r.person_id
  where p.auth_user_id = auth.uid() and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
    and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
$$;
revoke execute on function public.mina_styrelser_lasa() from public, anon;
grant execute on function public.mina_styrelser_lasa() to authenticated, service_role;

drop policy "läsa" on public.dokument;
create policy "läsa" on public.dokument for select to authenticated
  using (forening_id in (select public.mina_foreningar())
         and (not public.bara_styrelsen(typ) or forening_id in (select public.mina_styrelser_lasa())));
drop policy "läsa" on public.protokoll;
create policy "läsa" on public.protokoll for select to authenticated
  using (forening_id in (select public.mina_styrelser_lasa())
         or (status <> 'utkast' and forening_id in (select public.mina_foreningar())));
drop policy "styrelsen läser inspelningar" on public.motesinspelningar;
create policy "styrelsen läser inspelningar" on public.motesinspelningar for select to authenticated
  using (forening_id in (select public.mina_styrelser_lasa()));
drop policy "styrelsen läser utskrifter" on public.inspelningsdelar;
create policy "styrelsen läser utskrifter" on public.inspelningsdelar for select to authenticated
  using (forening_id in (select public.mina_styrelser_lasa()));

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "valv läsa" on storage.objects';
    execute $p$create policy "valv läsa" on storage.objects for select to authenticated
      using (bucket_id = 'dokument' and (storage.foldername(name))[1]::uuid in (select public.mina_foreningar())
             and ((storage.foldername(name))[1]::uuid in (select public.mina_styrelser_lasa()) or not public.styrelsens_fil(name)))$p$;
    execute 'drop policy if exists "styrsam ljud läsa" on storage.objects';
    execute $p$create policy "styrsam ljud läsa" on storage.objects for select to authenticated
      using (bucket_id = 'inspelningar' and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser_lasa()))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- 2. inspelningen som pågår
-- Enheten som spelar in säger till med några minuters mellanrum, också när inspelningen är pausad. Så länge den har hörts
-- av de senaste tio minuterna pågår inspelningen, och då kan ingen annan avsluta den eller ta bort den.
alter table public.motesinspelningar add column senast_liv timestamptz not null default now();

create function public.inspelning_pagar(p_inspelning uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select i.avslutad is null and greatest(i.senast_liv,
      (select max(d.skapad) from public.inspelningsdelar d where d.inspelning_id = i.id)) > now() - interval '10 minutes'
    from public.motesinspelningar i where i.id = p_inspelning), false)
$$;
revoke execute on function public.inspelning_pagar(uuid) from public, anon, authenticated;

create function public.inspelning_lever(p_inspelning uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.motesinspelningar i set senast_liv = now()
   where i.id = p_inspelning and i.avslutad is null and i.startad_av = public.min_person_id() and public.far_spela_in(i.forening_id);
end $$;
revoke execute on function public.inspelning_lever(uuid) from public, anon;
grant execute on function public.inspelning_lever(uuid) to authenticated;

create or replace function public.avsluta_inspelning(p_inspelning uuid, p_delar int) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; finns int;
begin
  select * into i from public.motesinspelningar where id = p_inspelning for update;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen spelar in sina möten' using errcode = '42501';
  end if;
  if i.avslutad is not null then return; end if;
  if i.startad_av is distinct from public.min_person_id() and public.inspelning_pagar(i.id) then
    raise exception 'Mötet spelas in just nu på en annan enhet. Den som spelar in avslutar inspelningen.' using errcode = '22023';
  end if;
  select count(*) into finns from public.inspelningsdelar d where d.inspelning_id = i.id;
  if p_delar is null or p_delar <> finns then
    raise exception 'Alla delar har inte kommit fram än. Vänta en stund och försök igen.' using errcode = '22023';
  end if;
  if finns = 0 then
    raise exception 'Inget ljud kom med. Ta bort inspelningen och börja om.' using errcode = '22023';
  end if;
  update public.motesinspelningar set avslutad = now(), antal_delar = finns where id = i.id;
end $$;

-- Med p_dokument läggs också utskriften och förslaget under Dokument i papperskorgen.
drop function public.ta_bort_inspelning(uuid);
create function public.ta_bort_inspelning(p_inspelning uuid, p_dokument boolean default false) returns text[]
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; filer text[];
begin
  select * into i from public.motesinspelningar where id = p_inspelning for update;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen tar bort inspelningar' using errcode = '42501';
  end if;
  if i.startad_av is distinct from public.min_person_id() and public.inspelning_pagar(i.id) then
    raise exception 'Mötet spelas in just nu på en annan enhet. Den som spelar in avslutar inspelningen.' using errcode = '22023';
  end if;
  select coalesce(array_agg(d.filvag) filter (where d.filvag is not null), '{}') into filer
    from public.inspelningsdelar d where d.inspelning_id = i.id;
  if p_dokument then
    update public.dokument d
       set borttagen = now(), borttagen_av = public.min_person_id(), radering_begard = null, radering_begard_av = null
     where d.forening_id = i.forening_id and d.id in (i.utskrift_dokument, i.forslag_dokument) and d.borttagen is null;
  end if;
  delete from public.motesinspelningar where id = i.id;
  return filer;
end $$;
revoke execute on function public.ta_bort_inspelning(uuid, boolean) from public, anon;
grant execute on function public.ta_bort_inspelning(uuid, boolean) to authenticated;

-- När utskriften raderas för gott försvinner också texten som den gjordes av. Annars låg allt som sades kvar i databasen.
create function public.rensa_utskriftens_text() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.motesinspelningar i where i.forening_id = old.forening_id and i.utskrift_dokument = old.id;
  return old;
end $$;
revoke execute on function public.rensa_utskriftens_text() from public, anon, authenticated;
create trigger dokument_utskriftens_text before delete on public.dokument
  for each row when (old.typ = 'motesutskrift') execute function public.rensa_utskriftens_text();

-- ---------------------------------------------------------------- 3. protokollet
-- Mötets klockslag står kvar när protokollet sparas. Förut blev det alltid klockan 18.
create or replace function public.spara_protokoll(p_forening uuid, p_protokoll uuid, p_datum date, p_plats text, p_innehall jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); mote uuid; ny uuid; ren jsonb;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) or not public.far_skriva(p_forening) then
    raise exception 'Bara styrelsen skriver protokoll' using errcode = '42501';
  end if;
  if p_datum is null or p_datum < date '2000-01-01' or p_datum > current_date + 366 then
    raise exception 'Skriv mötets datum' using errcode = '22023';
  end if;
  if length(coalesce(p_plats, '')) > 200 then
    raise exception 'Platsen får vara högst 200 tecken' using errcode = '22023';
  end if;
  ren := public.rensa_protokoll(p_forening, p_innehall);
  if p_protokoll is null then
    insert into public.moten (forening_id, typ, datum, plats)
    values (p_forening, 'styrelsemote', (p_datum + time '18:00') at time zone 'Europe/Stockholm', nullif(btrim(p_plats), ''))
    returning moten.id into mote;
    insert into public.protokoll (forening_id, mote_id, innehall, skapad_av)
    values (p_forening, mote, ren, jag) returning protokoll.id into ny;
    return ny;
  end if;
  update public.protokoll set innehall = ren, andrad = now()
   where protokoll.id = p_protokoll and forening_id = p_forening and status = 'utkast'
  returning mote_id into mote;
  if not found then
    raise exception 'Protokollet är redan klart och går inte att ändra' using errcode = '42501';
  end if;
  update public.moten m
     set datum = case when (m.datum at time zone 'Europe/Stockholm')::date = p_datum then m.datum
                      else (p_datum + (m.datum at time zone 'Europe/Stockholm')::time) at time zone 'Europe/Stockholm' end,
         plats = nullif(btrim(p_plats), '')
   where m.id = mote and m.forening_id = p_forening
     and ((m.datum at time zone 'Europe/Stockholm')::date <> p_datum or m.plats is distinct from nullif(btrim(p_plats), ''));
  return p_protokoll;
end $$;

-- Svaren på kallelsen gäller den dag och tid mötet var bestämt till. Har mötet ett protokoll har det varit, och svaren sparas.
create or replace function public.nollstall_motessvar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.protokoll p where p.mote_id = new.id) then
    delete from public.motessvar s where s.mote_id = new.id;
  end if;
  return null;
end $$;

-- De som satt i styrelsen på mötesdagen står som närvarande, också om styrelsen har bytts sedan dess.
create or replace function public.protokoll_for_mote(p_mote uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id(); m public.moten; pr uuid; punkter jsonb; narvarande jsonb; ordf uuid; dagen date;
  anm jsonb := '[]'; anmtext text;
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
  dagen := (m.datum at time zone 'Europe/Stockholm')::date;
  if exists (select 1 from jsonb_array_elements_text(m.dagordning) r (rubrik) where r.rubrik ilike 'anmälan av beslut mellan möten%') then
    select coalesce(jsonb_agg(fo.id order by fo.avgjort), '[]'),
           string_agg('– ' || fo.text || ' (' || to_char(fo.avgjort at time zone 'Europe/Stockholm', 'YYYY-MM-DD') || ')'
             || coalesce((select '. Deltog inte på grund av jäv: ' || string_agg(pe.namn, ', ' order by pe.namn)
                            from public.forslag_svar sv join public.personer pe on pe.id = sv.person_id
                           where sv.forslag_id = fo.id and sv.svar = 'jav'), ''), E'\n' order by fo.avgjort)
      into anm, anmtext
      from public.forslag fo where fo.forening_id = m.forening_id and fo.status = 'beslutat' and fo.anmalt_i is null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('rubrik', r.rubrik, 'beslut', '[]'::jsonb, 'text', case
           when r.rubrik ilike 'mötets öppnande%' then 'Ordföranden öppnade mötet.'
           when r.rubrik ilike 'godkännande av dagordningen%' then 'Dagordningen godkändes.'
           when r.rubrik ilike 'föregående protokoll%' then 'Föregående protokoll lades till handlingarna.'
           when r.rubrik ilike 'anmälan av beslut mellan möten%' and anmtext is not null then
             'Följande beslut har fattats mellan mötena. Alla ordinarie ledamöter har svarat, och ingen har sagt nej. Besluten anmäls här.' || E'\n' || anmtext
           when r.rubrik ilike 'mötets avslutande%' then 'Ordföranden avslutade mötet.'
           else '' end) order by r.n), '[]')
    into punkter
    from jsonb_array_elements_text(m.dagordning) with ordinality as r (rubrik, n);
  select coalesce(jsonb_agg(distinct r.person_id), '[]') into narvarande
    from public.roller r
    left join public.motessvar s on s.mote_id = m.id and s.person_id = r.person_id
   where r.forening_id = m.forening_id
     and r.mandat_fran <= dagen and (r.mandat_till is null or r.mandat_till >= dagen)
     and ((r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot') and coalesce(s.svar, 'kommer') = 'kommer')
          or (r.roll = 'suppleant' and s.svar = 'kommer'));
  select r.person_id into ordf from public.roller r
   where r.forening_id = m.forening_id and r.roll = 'ordforande'
     and r.mandat_fran <= dagen and (r.mandat_till is null or r.mandat_till >= dagen) order by r.mandat_fran desc limit 1;
  insert into public.protokoll (forening_id, mote_id, innehall, skapad_av)
  values (m.forening_id, m.id, public.rensa_protokoll(m.forening_id, jsonb_strip_nulls(jsonb_build_object(
            'narvarande', narvarande, 'ordforande', ordf, 'sekreterare', jag, 'punkter', punkter, 'anmalda', anm))), jag)
  returning protokoll.id into pr;
  return pr;
end $$;

-- Punkten med beslut som fattades mellan mötena skrivs av Styrsam och hör till protokollet. Den står kvar när AI-förslaget
-- läggs in, på sin plats eller i stället för förslagets punkt med samma rubrik.
create or replace function public.anvand_protokollforslag(p_inspelning uuid, p_ersatt boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.motesinspelningar; pr public.protokoll; pid uuid; punkter jsonb := '[]'; punkt jsonb; besluten jsonb; b jsonb;
  har_text boolean; orord boolean; anm jsonb; anmnr int; anm_med boolean := false;
begin
  select * into i from public.motesinspelningar where id = p_inspelning;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen skriver protokoll' using errcode = '42501';
  end if;
  if i.forslag is null then
    raise exception 'Det finns inget förslag än' using errcode = '22023';
  end if;
  pid := public.protokoll_for_mote(i.mote_id);
  select * into pr from public.protokoll where id = pid for update;
  if pr.status <> 'utkast' then
    raise exception 'Protokollet är redan klart och går inte att ändra' using errcode = '42501';
  end if;
  select x.p, x.n into anm, anmnr
    from jsonb_array_elements(coalesce(pr.innehall -> 'punkter', '[]')) with ordinality as x (p, n)
   where x.p ->> 'rubrik' ilike 'anmälan av beslut mellan möten%' and btrim(coalesce(x.p ->> 'text', '')) <> '' order by x.n limit 1;
  -- Egen text är allt utom de meningar Styrsam själv fyller i när protokollet börjar.
  select exists (
    select 1 from jsonb_array_elements(coalesce(pr.innehall -> 'punkter', '[]')) x
     where jsonb_array_length(coalesce(x -> 'beslut', '[]')) > 0
        or (btrim(coalesce(x ->> 'text', '')) <> '' and x ->> 'rubrik' not ilike 'anmälan av beslut mellan möten%' and x ->> 'text' not in (
             'Ordföranden öppnade mötet.', 'Dagordningen godkändes.', 'Föregående protokoll lades till handlingarna.', 'Ordföranden avslutade mötet.'))
  ) into har_text;
  -- Ett förslag som ingen har rört sedan det lades in får bytas utan fråga. Har någon sparat efter det är texten styrelsens.
  select pr.ai_utkast and pr.andrad <= max(x.anvant) into orord from public.motesinspelningar x where x.mote_id = i.mote_id;
  if har_text and p_ersatt is distinct from true and orord is distinct from true then
    raise exception 'Protokollet har redan egen text. Bekräfta att punkterna ska bytas mot förslaget.' using errcode = '22023';
  end if;
  for punkt in select * from jsonb_array_elements(i.forslag -> 'punkter') loop
    if anm is not null and not anm_med and punkt ->> 'rubrik' ilike 'anmälan av beslut mellan möten%' then
      punkter := punkter || jsonb_build_array(anm); anm_med := true;
      continue;
    end if;
    besluten := '[]';
    for b in select * from jsonb_array_elements(coalesce(punkt -> 'beslut', '[]')) loop
      besluten := besluten || jsonb_build_array(jsonb_build_object('text', b ->> 'text'));
    end loop;
    punkter := punkter || jsonb_build_array(jsonb_build_object('rubrik', punkt ->> 'rubrik', 'text', coalesce(punkt ->> 'text', ''), 'beslut', besluten));
  end loop;
  if anm is not null and not anm_med then
    -- Sist står mötets avslutande, så punkten hamnar aldrig efter den.
    select jsonb_agg(y.p order by y.o) into punkter from (
      select x.p, x.n * 2 as o from jsonb_array_elements(punkter) with ordinality as x (p, n)
      union all
      select anm, greatest(least(anmnr, jsonb_array_length(punkter)), 1) * 2 - 1) y;
  end if;
  update public.protokoll
     set innehall = public.rensa_protokoll(i.forening_id, jsonb_set(coalesce(pr.innehall, '{}'::jsonb), '{punkter}', punkter)),
         ai_utkast = true, andrad = now()
   where id = pr.id;
  update public.motesinspelningar set anvant = now() where id = i.id;
  return pr.id;
end $$;

-- Tas utkastet bort försvinner ett möte som bara fanns för protokollets skull, med sina inspelningar. Svaret är ljudfilerna
-- som appen ska ta bort ur lagringen. Ett möte som var bestämt i förväg och inspelningen av det står kvar.
drop function public.ta_bort_protokollutkast(uuid);
create function public.ta_bort_protokollutkast(p_protokoll uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare pr public.protokoll; filer text[] := '{}'; bort boolean;
begin
  select * into pr from public.protokoll where id = p_protokoll for update;
  if not found or pr.forening_id not in (select public.mina_styrelser()) or not public.far_skriva(pr.forening_id) then
    raise exception 'Bara styrelsen tar bort utkast' using errcode = '42501';
  end if;
  if pr.status <> 'utkast' then
    raise exception 'Bara utkast kan tas bort. Ett klart protokoll sparas för gott.' using errcode = '42501';
  end if;
  select exists (select 1 from public.moten m where m.id = pr.mote_id and m.planerat_av is null and m.typ = 'styrelsemote'
     and not exists (select 1 from public.protokoll x where x.mote_id = m.id and x.id <> pr.id)
     and not exists (select 1 from public.beslut b where b.mote_id = m.id)) into bort;
  if bort then
    if exists (select 1 from public.motesinspelningar i where i.mote_id = pr.mote_id and public.inspelning_pagar(i.id)) then
      raise exception 'Mötet spelas in just nu. Avsluta inspelningen först.' using errcode = '22023';
    end if;
    select coalesce(array_agg(d.filvag) filter (where d.filvag is not null), '{}') into filer
      from public.inspelningsdelar d join public.motesinspelningar i on i.id = d.inspelning_id where i.mote_id = pr.mote_id;
  end if;
  delete from public.protokoll where id = pr.id;
  if bort then
    delete from public.moten m where m.id = pr.mote_id;
  else
    -- Förslaget från inspelningen är inte längre använt i något protokoll.
    update public.motesinspelningar set anvant = null where mote_id = pr.mote_id;
  end if;
  return filer;
end $$;
revoke execute on function public.ta_bort_protokollutkast(uuid) from public, anon;
grant execute on function public.ta_bort_protokollutkast(uuid) to authenticated;

drop function public.ta_bort_mote(uuid);
create function public.ta_bort_mote(p_mote uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare filer text[];
begin
  if not exists (select 1 from public.moten m
     where m.id = p_mote and m.typ = 'styrelsemote' and m.forening_id in (select public.mina_styrelser())
       and not exists (select 1 from public.protokoll x where x.mote_id = m.id)
       and not exists (select 1 from public.beslut b where b.mote_id = m.id)) then
    raise exception 'Mötet finns inte, eller har redan ett protokoll' using errcode = '42501';
  end if;
  if exists (select 1 from public.motesinspelningar i where i.mote_id = p_mote and public.inspelning_pagar(i.id)) then
    raise exception 'Mötet spelas in just nu. Avsluta inspelningen först.' using errcode = '22023';
  end if;
  select coalesce(array_agg(d.filvag) filter (where d.filvag is not null), '{}') into filer
    from public.inspelningsdelar d join public.motesinspelningar i on i.id = d.inspelning_id where i.mote_id = p_mote;
  delete from public.moten m where m.id = p_mote;
  return filer;
end $$;
revoke execute on function public.ta_bort_mote(uuid) from public, anon;
grant execute on function public.ta_bort_mote(uuid) to authenticated;

-- ---------------------------------------------------------------- 4. det som är klart står kvar som det skrevs
-- Ett beslut ur ett klart protokoll, eller ett som alla har svarat på mellan mötena, går inte att skriva om eller ta bort.
-- Vem som ansvarar, när det följs upp och om det är genomfört ändras som förut.
create function public.skydda_protokollbeslut() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (exists (select 1 from public.protokoll p where p.mote_id = old.mote_id and p.status <> 'utkast')
          or exists (select 1 from public.forslag f where f.beslut_id = old.id)) then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.foreningar where id = old.forening_id) then return old; end if;
    raise exception 'Beslutet är fattat och står i protokollet. Det går inte att ta bort.' using errcode = '42501';
  end if;
  if (new.beslutstext, new.paragraf, new.mote_id, new.reservationer, new.forening_id)
     is distinct from (old.beslutstext, old.paragraf, old.mote_id, old.reservationer, old.forening_id) then
    raise exception 'Beslutet är fattat och står i protokollet. Texten går inte att ändra.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.skydda_protokollbeslut() from public, anon, authenticated;
create trigger beslut_star_kvar before update or delete on public.beslut
  for each row execute function public.skydda_protokollbeslut();

create function public.skydda_protokollmote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.protokoll p where p.mote_id = old.id and p.status <> 'utkast')
     and (new.datum, new.plats, new.typ, new.forening_id) is distinct from (old.datum, old.plats, old.typ, old.forening_id) then
    raise exception 'Protokollet från mötet är klart. Dagen och platsen går inte att ändra.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.skydda_protokollmote() from public, anon, authenticated;
create trigger moten_star_kvar before update of datum, plats, typ, forening_id on public.moten
  for each row execute function public.skydda_protokollmote();

-- Protokollet blir klart genom protokoll_klart, som också lägger in besluten. Den äldre vägen förbi den stängs.
revoke execute on function public.skicka_for_justering(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 5. stämman
-- Fristerna i Årets uppgifter hör till sin stämma. Flyttas stämman flyttas de med, och ställs den in tas de bort.
alter table public.arshjul add column stamma_id uuid;
alter table public.arshjul add constraint arshjul_stamma
  foreign key (forening_id, stamma_id) references public.stammor (forening_id, id) on delete set null (stamma_id);
create index arshjul_stamma on public.arshjul (forening_id, stamma_id) where stamma_id is not null;

create function public.planera_stamma(p_forening uuid, p_stamma uuid, p_slag text, p_datum date, p_tid time, p_plats text, p_dagordning jsonb,
  p_kallelse_veckor int, p_motion_sista_dag date, p_frister jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  idag date := (now() at time zone 'Europe/Stockholm')::date; ren jsonb; s public.stammor; mote uuid; ny uuid; x jsonb;
  nar timestamptz; samf boolean;
begin
  if p_forening is null or public.min_person_id() is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen planerar stämman' using errcode = '42501';
  end if;
  if p_slag is null or p_slag not in ('stamma', 'extrastamma') then
    raise exception 'Välj ordinarie eller extra stämma' using errcode = '22023';
  end if;
  if p_datum is null or p_tid is null or p_datum < idag or p_datum > idag + 730 then
    raise exception 'Välj en dag från i dag och högst två år framåt' using errcode = '22023';
  end if;
  if length(coalesce(p_plats, '')) > 200 then
    raise exception 'Platsen får vara högst 200 tecken' using errcode = '22023';
  end if;
  select f.typ = 'samfallighet' into samf from public.foreningar f where f.id = p_forening;
  if p_kallelse_veckor is null or p_kallelse_veckor not between (case when samf then 1 else 2 end) and 6 then
    raise exception 'Kallelsen ska ut minst två och högst sex veckor före stämman' using errcode = '22023';
  end if;
  if p_motion_sista_dag is not null and p_motion_sista_dag >= p_datum then
    raise exception 'Sista dag för motioner måste vara före stämman' using errcode = '22023';
  end if;
  if p_frister is null or jsonb_typeof(p_frister) <> 'array' or jsonb_array_length(p_frister) > 20 then
    raise exception 'Fristerna kunde inte läsas' using errcode = '22023';
  end if;
  ren := public.rensa_dagordning(p_dagordning);
  nar := (p_datum + p_tid) at time zone 'Europe/Stockholm';

  if p_stamma is null then
    if (select count(*) from public.stammor st join public.moten m on m.id = st.mote_id where st.forening_id = p_forening and m.datum >= now()) >= 5 then
      raise exception 'Det finns redan fem kommande stämmor. Ta bort en först.' using errcode = '54000';
    end if;
    insert into public.moten (forening_id, typ, datum, plats, dagordning)
    values (p_forening, p_slag, nar, nullif(btrim(p_plats), ''), ren) returning moten.id into mote;
    insert into public.stammor (forening_id, mote_id, motion_sista_dag, kallelse_veckor)
    values (p_forening, mote, p_motion_sista_dag, p_kallelse_veckor) returning stammor.id into ny;
  else
    select * into s from public.stammor where id = p_stamma and forening_id = p_forening for update;
    if not found or s.mote_id is null or not exists (select 1 from public.moten m where m.id = s.mote_id and (m.datum at time zone 'Europe/Stockholm')::date >= idag) then
      raise exception 'Stämman finns inte, eller har redan varit' using errcode = '42501';
    end if;
    update public.moten m
       set typ = p_slag, datum = nar, plats = nullif(btrim(p_plats), ''), dagordning = ren, andrad = clock_timestamp()
     where m.id = s.mote_id and (m.typ, m.datum, m.plats, m.dagordning) is distinct from (p_slag, nar, nullif(btrim(p_plats), ''), ren);
    update public.stammor set motion_sista_dag = p_motion_sista_dag, kallelse_veckor = p_kallelse_veckor where id = s.id;
    ny := s.id;
    delete from public.arshjul a where a.stamma_id = s.id and not a.avslutad;
  end if;

  for x in select * from jsonb_array_elements(p_frister) loop
    if length(btrim(coalesce(x ->> 'text', ''))) not between 1 and 200 or coalesce(x ->> 'datum', '') !~ '^\d{4}-\d{2}-\d{2}$'
       or coalesce(x ->> 'typ', '') not in ('lag', 'mote', 'ekonomi') then
      raise exception 'Fristerna kunde inte läsas' using errcode = '22023';
    end if;
    -- En frist som redan har varit läggs inte in, och inte heller en som redan är avbockad för stämman.
    if (x ->> 'datum')::date >= idag
       and not exists (select 1 from public.arshjul a where a.stamma_id = ny and a.avslutad and a.handelse = btrim(x ->> 'text')) then
      insert into public.arshjul (forening_id, handelse, datum, upprepning, typ, stamma_id)
      values (p_forening, btrim(x ->> 'text'), (x ->> 'datum')::date, 'ingen', x ->> 'typ', ny);
    end if;
  end loop;
  return ny;
end $$;
revoke execute on function public.planera_stamma(uuid, uuid, text, date, time, text, jsonb, int, date, jsonb) from public, anon;
grant execute on function public.planera_stamma(uuid, uuid, text, date, time, text, jsonb, int, date, jsonb) to authenticated;

-- Styrelsen säger till när kallelsen är skickad, och kan ångra det. Tiden sätts här, så att en senare ändring av stämman märks.
create function public.stammans_kallelse(p_stamma uuid, p_skickad boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.stammor s set kallelse_skickad = case when p_skickad then clock_timestamp() end
   where s.id = p_stamma and s.forening_id in (select public.mina_styrelser());
  if not found then
    raise exception 'Bara styrelsen skickar kallelsen' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.stammans_kallelse(uuid, boolean) from public, anon;
grant execute on function public.stammans_kallelse(uuid, boolean) to authenticated;

-- En stämma som ställs in tas bort med sina motioner och frister. Har den varit sparas den.
create function public.ta_bort_stamma(p_stamma uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.stammor;
begin
  select * into s from public.stammor where id = p_stamma for update;
  if not found or s.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen tar bort stämman' using errcode = '42501';
  end if;
  if exists (select 1 from public.moten m where m.id = s.mote_id and (m.datum at time zone 'Europe/Stockholm')::date < (now() at time zone 'Europe/Stockholm')::date) then
    raise exception 'Stämman har varit och sparas' using errcode = '22023';
  end if;
  if exists (select 1 from public.protokoll p where p.mote_id = s.mote_id) or exists (select 1 from public.beslut b where b.mote_id = s.mote_id) then
    raise exception 'Stämman har redan ett protokoll och sparas' using errcode = '42501';
  end if;
  delete from public.arshjul a where a.stamma_id = s.id and not a.avslutad;
  delete from public.stammor where id = s.id;
  delete from public.moten where id = s.mote_id;
end $$;
revoke execute on function public.ta_bort_stamma(uuid) from public, anon;
grant execute on function public.ta_bort_stamma(uuid) to authenticated;
