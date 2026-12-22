-- Två skydd för den som skriver protokoll.
-- 1. Skriver två i styrelsen i samma utkast skrivs den enas text inte över av den andra. Appen skickar med när
--    utkastet senast sparades, och har någon annan sparat sedan dess säger databasen nej.
-- 2. Förslaget från inspelningen byter bara ut punkterna utan fråga om ingen har ändrat dem sedan förslaget lades in.

create function public.spara_protokollutkast(p_forening uuid, p_protokoll uuid, p_datum date, p_plats text, p_innehall jsonb, p_sedan timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare senast timestamptz; pid uuid;
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) or not public.far_skriva(p_forening) then
    raise exception 'Bara styrelsen skriver protokoll' using errcode = '42501';
  end if;
  if p_protokoll is not null then
    -- Raden låses, så att två som sparar samtidigt tas i tur och ordning.
    select andrad into senast from public.protokoll
     where protokoll.id = p_protokoll and forening_id = p_forening and status = 'utkast' for update;
    if found and p_sedan is distinct from senast then
      raise exception 'Någon annan i styrelsen har sparat utkastet medan du skrev' using errcode = 'PT409';
    end if;
  end if;
  pid := public.spara_protokoll(p_forening, p_protokoll, p_datum, p_plats, p_innehall);
  select andrad into senast from public.protokoll where protokoll.id = pid;
  return jsonb_build_object('id', pid, 'andrad', senast);
end $$;
revoke execute on function public.spara_protokollutkast(uuid, uuid, date, text, jsonb, timestamptz) from public, anon;
grant execute on function public.spara_protokollutkast(uuid, uuid, date, text, jsonb, timestamptz) to authenticated;

create or replace function public.anvand_protokollforslag(p_inspelning uuid, p_ersatt boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; pr public.protokoll; pid uuid; punkter jsonb := '[]'; punkt jsonb; besluten jsonb; b jsonb; har_text boolean; orord boolean;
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
  -- Ett förslag som ingen har rört sedan det lades in får bytas utan fråga. Har någon sparat efter det är texten styrelsens.
  select pr.ai_utkast and pr.andrad <= max(x.anvant) into orord from public.motesinspelningar x where x.mote_id = i.mote_id;
  if har_text and p_ersatt is distinct from true and orord is distinct from true then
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

-- Index för de kopplingar som saknade ett, så att det går fort även när det finns många föreningar.
create index if not exists abonnemang_bestalld_av on public.abonnemang (bestalld_av);
create index if not exists arende_meddelanden_forening_arende on public.arende_meddelanden (forening_id, arende_id);
create index if not exists attestordning_foreslaget_av on public.attestordning (foreslaget_av);
create index if not exists inspelningsdelar_inspelning on public.inspelningsdelar (forening_id, inspelning_id);
create index if not exists intresseanmalningar_forening on public.intresseanmalningar (forening_id);
create index if not exists intresseanmalningar_hanterad_av on public.intresseanmalningar (hanterad_av);
create index if not exists moten_planerat_av on public.moten (planerat_av);
create index if not exists protokoll_skapad_av on public.protokoll (skapad_av);
create index if not exists protokoll_underskrivet_dokument on public.protokoll (forening_id, underskrivet);
