-- Inspelade möten, det runt omkring:
--   1. Utskriften och förslaget till protokoll läses bara av styrelsen, både raden och filen.
--   2. Mötet kan märkas som inspelat när det bestäms, så att kallelsen säger det.
--   3. Styrsam vet när förslaget har använts, så att påminnelsen på Idag försvinner.
--   4. Styrsam föreslår att utskriften och förslaget tas bort när protokollet är justerat. Styrelsen väljer själv.

-- ---------------------------------------------------------------- 1. Bara styrelsen läser
-- Utskriften återger ordagrant det som sades. Revisorn, förvaltaren och valberedningen läser det justerade protokollet.
create function public.bara_styrelsen(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(t in ('motesutskrift', 'protokollforslag'), false)
$$;
grant execute on function public.bara_styrelsen(text) to authenticated, service_role;

drop policy "läsa" on public.dokument;
create policy "läsa" on public.dokument for select to authenticated
  using (forening_id in (select public.mina_foreningar())
         and (not public.bara_styrelsen(typ) or forening_id in (select public.mina_styrelser())));

-- Filen följer raden. En fil i mötesmappen som ännu inte har någon rad räknas också som styrelsens.
create function public.styrelsens_fil(p_namn text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.dokument d where d.filvag = p_namn and public.bara_styrelsen(d.typ))
      or (p_namn ~ '^[^/]+/moten/' and not exists (select 1 from public.dokument d where d.filvag = p_namn))
$$;
revoke execute on function public.styrelsens_fil(text) from public, anon;
grant execute on function public.styrelsens_fil(text) to authenticated, service_role;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "valv läsa" on storage.objects';
    execute $p$create policy "valv läsa" on storage.objects for select to authenticated
      using (bucket_id = 'dokument' and (storage.foldername(name))[1]::uuid in (select public.mina_foreningar())
             and ((storage.foldername(name))[1]::uuid in (select public.mina_styrelser()) or not public.styrelsens_fil(name)))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- 2. Mötet spelas in
alter table public.moten add column spelas_in boolean not null default false;

-- Samma funktion som förut, med ett val till. Utan valet behåller ett möte det som redan gäller.
drop function public.planera_mote(uuid, uuid, date, time, text, jsonb);
create function public.planera_mote(p_forening uuid, p_mote uuid, p_datum date, p_tid time, p_plats text, p_dagordning jsonb,
  p_spelas_in boolean default null)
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
    insert into public.moten (forening_id, typ, datum, plats, dagordning, planerat_av, spelas_in)
    values (p_forening, 'styrelsemote', (p_datum + p_tid) at time zone 'Europe/Stockholm', nullif(btrim(p_plats), ''), ren, jag, coalesce(p_spelas_in, false))
    returning moten.id into ny;
    return ny;
  end if;
  update public.moten m
     set datum = (p_datum + p_tid) at time zone 'Europe/Stockholm', plats = nullif(btrim(p_plats), ''), dagordning = ren,
         spelas_in = coalesce(p_spelas_in, m.spelas_in), andrad = clock_timestamp()
   where m.id = p_mote and m.forening_id = p_forening and m.typ = 'styrelsemote'
     and not exists (select 1 from public.protokoll x where x.mote_id = m.id);
  if not found then
    raise exception 'Mötet finns inte, eller har redan ett protokoll' using errcode = '42501';
  end if;
  return p_mote;
end $$;
revoke execute on function public.planera_mote(uuid, uuid, date, time, text, jsonb, boolean) from public, anon;
grant execute on function public.planera_mote(uuid, uuid, date, time, text, jsonb, boolean) to authenticated;

-- ---------------------------------------------------------------- 3. När förslaget används
alter table public.motesinspelningar add column anvant timestamptz;

create or replace function public.anvand_protokollforslag(p_inspelning uuid, p_ersatt boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; pr public.protokoll; pid uuid; punkter jsonb := '[]'; punkt jsonb; besluten jsonb; b jsonb; har_text boolean;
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
  -- Egen text är allt utom de meningar Styrsam själv fyller i när protokollet börjar.
  select exists (
    select 1 from jsonb_array_elements(coalesce(pr.innehall -> 'punkter', '[]')) x
     where jsonb_array_length(coalesce(x -> 'beslut', '[]')) > 0
        or (btrim(coalesce(x ->> 'text', '')) <> '' and x ->> 'text' not in (
             'Ordföranden öppnade mötet.', 'Dagordningen godkändes.', 'Föregående protokoll lades till handlingarna.', 'Ordföranden avslutade mötet.'))
  ) into har_text;
  if har_text and p_ersatt is distinct from true and not pr.ai_utkast then
    raise exception 'Protokollet har redan egen text. Bekräfta att punkterna ska bytas mot förslaget.' using errcode = '22023';
  end if;
  for punkt in select * from jsonb_array_elements(i.forslag -> 'punkter') loop
    besluten := '[]';
    for b in select * from jsonb_array_elements(coalesce(punkt -> 'beslut', '[]')) loop
      besluten := besluten || jsonb_build_array(jsonb_build_object('text', b ->> 'text'));
    end loop;
    punkter := punkter || jsonb_build_array(jsonb_build_object('rubrik', punkt ->> 'rubrik', 'text', coalesce(punkt ->> 'text', ''), 'beslut', besluten));
  end loop;
  update public.protokoll
     set innehall = public.rensa_protokoll(i.forening_id, jsonb_set(coalesce(pr.innehall, '{}'::jsonb), '{punkter}', punkter)),
         ai_utkast = true, andrad = now()
   where id = pr.id;
  update public.motesinspelningar set anvant = now() where id = i.id;
  return pr.id;
end $$;

-- ---------------------------------------------------------------- 4. Förslag att ta bort när protokollet är justerat
-- Utskrifter och förslag från möten vars protokoll är justerat: justerat med BankID, eller klart med det underskrivna
-- protokollet kopplat, som appen räknar som justerat. Läses med den inloggades rättigheter,
-- så bara styrelsen får några svar. Ingenting tas bort här: styrelsen väljer själv.
create function public.motesdokument_att_ta_bort(p_forening uuid) returns setof uuid
language sql stable set search_path = '' as $$
  select distinct d.id
    from public.dokument d
    join public.moten m on m.forening_id = d.forening_id and m.typ = 'styrelsemote'
                       and (m.datum at time zone 'Europe/Stockholm')::date = d.datum
    join public.protokoll p on p.mote_id = m.id
                           and (p.status = 'justerat' or (p.status = 'for_justering' and p.underskrivet is not null))
   where d.forening_id = p_forening and public.bara_styrelsen(d.typ) and d.borttagen is null
$$;
revoke execute on function public.motesdokument_att_ta_bort(uuid) from public, anon;
grant execute on function public.motesdokument_att_ta_bort(uuid) to authenticated;
