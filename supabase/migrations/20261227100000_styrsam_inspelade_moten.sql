-- Styrsam: styrelsemötet spelas in, skrivs ut och blir ett förslag till protokoll.
--
-- 1. Inspelningen. Någon i styrelsen startar den från mötet i appen, efter att ha bekräftat att alla som är med
--    vet att mötet spelas in. Ljudet sparas i delar om några minuter, så att en lång inspelning aldrig blir en
--    enda stor fil och så att det mesta redan är utskrivet när mötet slutar. En inspelning från en annan app
--    kan också laddas upp efteråt.
-- 2. Utskriften. Varje del skrivs ut av en svensk taltjänst (se funktionen motesutskrift). Ljudet tas bort
--    så fort delen är utskriven. Kvar blir texten.
-- 3. Förslaget. När alla delar är utskrivna skriver en språkmodell ett förslag till protokoll efter dagordningen.
--    Förslaget ändrar aldrig protokollet av sig självt. Den som skriver protokollet väljer att använda det,
--    och protokollet märks då som ett AI-förslag tills det är klart.
-- 4. Dokumenten. Utskriften och förslaget sparas som pdf under Dokument, så att de finns kvar för styrelsen.
--
-- Inspelningarna och texterna läses bara av styrelsen. Bara funktionerna här ändrar dem.

-- ---------------------------------------------------------------- 1. Lagringen för ljudet
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('inspelningar', 'inspelningar', false, 26214400,
            array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/x-m4a', 'audio/m4a'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
                                   allowed_mime_types = excluded.allowed_mime_types;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "styrsam ljud läsa" on storage.objects';
    execute 'drop policy if exists "styrsam ljud ladda upp" on storage.objects';
    execute 'drop policy if exists "styrsam ljud ta bort" on storage.objects';
    execute $p$create policy "styrsam ljud läsa" on storage.objects for select to authenticated
      using (bucket_id = 'inspelningar' and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser()))$p$;
    execute $p$create policy "styrsam ljud ladda upp" on storage.objects for insert to authenticated
      with check (bucket_id = 'inspelningar' and name !~ '(^|/)\.\.(/|$)' and name !~ '\\'
                  and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser()))$p$;
    execute $p$create policy "styrsam ljud ta bort" on storage.objects for delete to authenticated
      using (bucket_id = 'inspelningar' and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser()))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- 2. Tabellerna
create table public.motesinspelningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  mote_id uuid not null,
  satt text not null check (satt in ('inspelning', 'uppladdad')),
  startad timestamptz not null default now(),
  startad_av uuid references public.personer (id) on delete set null,
  -- När den som startade bekräftade att alla som är med vet att mötet spelas in.
  samtycke timestamptz not null,
  avslutad timestamptz,
  antal_delar int check (antal_delar between 0 and 200),
  forslag jsonb check (forslag is null or length(forslag::text) <= 200000),
  forslag_tid timestamptz,
  utskrift_dokument uuid,
  forslag_dokument uuid,
  unique (forening_id, id),
  foreign key (forening_id, mote_id) references public.moten (forening_id, id) on delete cascade,
  constraint motesinspelningar_utskrift foreign key (forening_id, utskrift_dokument)
    references public.dokument (forening_id, id) on delete set null (utskrift_dokument),
  constraint motesinspelningar_forslag foreign key (forening_id, forslag_dokument)
    references public.dokument (forening_id, id) on delete set null (forslag_dokument)
);
create index motesinspelningar_mote on public.motesinspelningar (forening_id, mote_id);
create index motesinspelningar_startad_av on public.motesinspelningar (startad_av);
create index motesinspelningar_utskrift on public.motesinspelningar (forening_id, utskrift_dokument);
create index motesinspelningar_forslag_dok on public.motesinspelningar (forening_id, forslag_dokument);

create table public.inspelningsdelar (
  forening_id uuid not null,
  inspelning_id uuid not null,
  nr int not null check (nr between 1 and 200),
  -- Var ljudet ligger tills delen är utskriven. Sedan är den tom.
  filvag text check (filvag is null or length(filvag) <= 300),
  start_sekund int not null check (start_sekund between 0 and 86400),
  sekunder int not null check (sekunder between 1 and 3600),
  text text check (text is null or length(text) <= 200000),
  status text not null default 'vantar' check (status in ('vantar', 'klar', 'fel')),
  fel text check (fel is null or length(fel) <= 500),
  skapad timestamptz not null default now(),
  utskriven timestamptz,
  primary key (inspelning_id, nr),
  foreign key (forening_id, inspelning_id) references public.motesinspelningar (forening_id, id) on delete cascade,
  constraint inspelningsdelar_egen_mapp check (filvag is null or filvag like forening_id::text || '/' || inspelning_id::text || '/%')
);

alter table public.motesinspelningar enable row level security;
alter table public.inspelningsdelar enable row level security;
create policy "styrelsen läser inspelningar" on public.motesinspelningar for select to authenticated
  using (forening_id in (select public.mina_styrelser()));
create policy "styrelsen läser utskrifter" on public.inspelningsdelar for select to authenticated
  using (forening_id in (select public.mina_styrelser()));
revoke insert, update, delete on public.motesinspelningar, public.inspelningsdelar from authenticated, anon;
revoke select on public.motesinspelningar, public.inspelningsdelar from anon;

-- Den som får spela in: styrelsen, inte i läsläge.
create function public.far_spela_in(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select f in (select public.mina_styrelser()) and public.far_skriva(f) and public.min_person_id() is not null
$$;
revoke execute on function public.far_spela_in(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 3. Starta, lägga till delar och avsluta
create function public.starta_inspelning(p_mote uuid, p_satt text, p_samtycke boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.moten; ny uuid;
begin
  select * into m from public.moten where id = p_mote;
  if not found or m.typ <> 'styrelsemote' or not public.far_spela_in(m.forening_id) then
    raise exception 'Bara styrelsen spelar in sina möten' using errcode = '42501';
  end if;
  if p_satt is null or p_satt not in ('inspelning', 'uppladdad') then
    raise exception 'Välj om mötet spelas in nu eller om en inspelning laddas upp' using errcode = '22023';
  end if;
  if p_samtycke is distinct from true then
    raise exception 'Bekräfta att alla som är med vet att mötet spelas in' using errcode = '22023';
  end if;
  if m.datum > now() + interval '1 day' then
    raise exception 'Mötet kan spelas in tidigast samma dag' using errcode = '22023';
  end if;
  if m.datum < now() - interval '1 year' then
    raise exception 'Mötet är mer än ett år gammalt' using errcode = '22023';
  end if;
  if exists (select 1 from public.protokoll p where p.mote_id = m.id and p.status <> 'utkast') then
    raise exception 'Protokollet från mötet är redan klart' using errcode = '22023';
  end if;
  if (select count(*) from public.motesinspelningar i where i.mote_id = m.id) >= 10 then
    raise exception 'Mötet har redan tio inspelningar. Ta bort en som inte behövs.' using errcode = '22023';
  end if;
  -- En uppladdad inspelning räknas från mötets början, så att klockslagen i utskriften blir ungefär rätt.
  insert into public.motesinspelningar (forening_id, mote_id, satt, startad, startad_av, samtycke)
  values (m.forening_id, m.id, p_satt, case when p_satt = 'uppladdad' then m.datum else now() end, public.min_person_id(), now())
  returning id into ny;
  return ny;
end $$;
revoke execute on function public.starta_inspelning(uuid, text, boolean) from public, anon;
grant execute on function public.starta_inspelning(uuid, text, boolean) to authenticated;

-- En del av ljudet är uppladdad. Samma del två gånger med samma fil gör ingenting.
create function public.lagg_till_inspelningsdel(p_inspelning uuid, p_nr int, p_filvag text, p_start int, p_sekunder int) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; finns public.inspelningsdelar; fil_finns boolean;
begin
  select * into i from public.motesinspelningar where id = p_inspelning for update;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen spelar in sina möten' using errcode = '42501';
  end if;
  if i.avslutad is not null then
    raise exception 'Inspelningen är redan avslutad' using errcode = '22023';
  end if;
  if p_nr is null or p_nr not between 1 and 200 then
    raise exception 'En inspelning får ha högst 200 delar' using errcode = '22023';
  end if;
  if p_sekunder is null or p_sekunder not between 1 and 3600 or p_start is null or p_start not between 0 and 86400 then
    raise exception 'Delens längd kunde inte läsas' using errcode = '22023';
  end if;
  if p_filvag is null or p_filvag not like i.forening_id::text || '/' || i.id::text || '/%' or p_filvag ~ '(^|/)\.\.(/|$)' or length(p_filvag) > 300 then
    raise exception 'Ljudet ligger inte i inspelningens mapp' using errcode = '22023';
  end if;
  -- Filen ska finnas i lagringen. Frågan ställs som text, eftersom en databas utan Supabase saknar lagringen.
  if to_regclass('storage.objects') is not null then
    execute 'select exists (select 1 from storage.objects o where o.bucket_id = $1 and o.name = $2)' into fil_finns using 'inspelningar', p_filvag;
    if not fil_finns then
      raise exception 'Ljudet kom inte fram. Försök igen.' using errcode = '22023';
    end if;
  end if;
  select * into finns from public.inspelningsdelar d where d.inspelning_id = i.id and d.nr = p_nr;
  if found then
    if finns.filvag is distinct from p_filvag and finns.status <> 'fel' then
      raise exception 'Delen finns redan' using errcode = '22023';
    end if;
    update public.inspelningsdelar set filvag = p_filvag, start_sekund = p_start, sekunder = p_sekunder, status = 'vantar', fel = null
     where inspelning_id = i.id and nr = p_nr and status = 'fel';
    return;
  end if;
  insert into public.inspelningsdelar (forening_id, inspelning_id, nr, filvag, start_sekund, sekunder)
  values (i.forening_id, i.id, p_nr, p_filvag, p_start, p_sekunder);
end $$;
revoke execute on function public.lagg_till_inspelningsdel(uuid, int, text, int, int) from public, anon;
grant execute on function public.lagg_till_inspelningsdel(uuid, int, text, int, int) to authenticated;

-- Inspelningen är slut. Antalet delar sägs, så att det syns om någon del aldrig kom fram.
-- En inspelning som avbröts, till exempel för att telefonen stängdes av, avslutas med de delar som kom fram.
create function public.avsluta_inspelning(p_inspelning uuid, p_delar int) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; finns int;
begin
  select * into i from public.motesinspelningar where id = p_inspelning for update;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen spelar in sina möten' using errcode = '42501';
  end if;
  if i.avslutad is not null then return; end if;
  select count(*) into finns from public.inspelningsdelar d where d.inspelning_id = i.id;
  if p_delar is null or p_delar <> finns then
    raise exception 'Alla delar har inte kommit fram än. Vänta en stund och försök igen.' using errcode = '22023';
  end if;
  if finns = 0 then
    raise exception 'Inget ljud kom med. Ta bort inspelningen och börja om.' using errcode = '22023';
  end if;
  update public.motesinspelningar set avslutad = now(), antal_delar = finns where id = i.id;
end $$;
revoke execute on function public.avsluta_inspelning(uuid, int) from public, anon;
grant execute on function public.avsluta_inspelning(uuid, int) to authenticated;

-- ---------------------------------------------------------------- 4. Utskriften
-- Texten för en del sparas och ljudet släpps. Lämnar tillbaka var ljudet låg, så att det kan tas bort.
create function public.spara_inspelningstext(p_inspelning uuid, p_nr int, p_text text) returns text
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; d public.inspelningsdelar;
begin
  select * into i from public.motesinspelningar where id = p_inspelning;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen spelar in sina möten' using errcode = '42501';
  end if;
  select * into d from public.inspelningsdelar x where x.inspelning_id = i.id and x.nr = p_nr for update;
  if not found then
    raise exception 'Delen finns inte' using errcode = '22023';
  end if;
  if length(coalesce(p_text, '')) > 200000 then
    raise exception 'Utskriften är för lång' using errcode = '22023';
  end if;
  if d.status = 'klar' then return null; end if;
  update public.inspelningsdelar set text = coalesce(p_text, ''), status = 'klar', fel = null, filvag = null, utskriven = now()
   where inspelning_id = i.id and nr = p_nr;
  return d.filvag;
end $$;
revoke execute on function public.spara_inspelningstext(uuid, int, text) from public, anon;
grant execute on function public.spara_inspelningstext(uuid, int, text) to authenticated;

-- En del som inte gick att skriva ut. Ljudet finns kvar, så att det går att försöka igen.
create function public.inspelningsdel_fel(p_inspelning uuid, p_nr int, p_fel text) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar;
begin
  select * into i from public.motesinspelningar where id = p_inspelning;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen spelar in sina möten' using errcode = '42501';
  end if;
  update public.inspelningsdelar set status = 'fel', fel = left(coalesce(nullif(btrim(p_fel), ''), 'Delen gick inte att skriva ut'), 500)
   where inspelning_id = i.id and nr = p_nr and status <> 'klar';
end $$;
revoke execute on function public.inspelningsdel_fel(uuid, int, text) from public, anon;
grant execute on function public.inspelningsdel_fel(uuid, int, text) to authenticated;

-- ---------------------------------------------------------------- 5. Förslaget till protokoll
-- Förslaget sparas bara. Punkternas längd följer samma regler som protokollet, så att det går att använda.
create function public.spara_protokollforslag(p_inspelning uuid, p_forslag jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; punkt jsonb; b jsonb;
begin
  select * into i from public.motesinspelningar where id = p_inspelning for update;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen spelar in sina möten' using errcode = '42501';
  end if;
  if i.avslutad is null then
    raise exception 'Avsluta inspelningen först' using errcode = '22023';
  end if;
  if exists (select 1 from public.inspelningsdelar d where d.inspelning_id = i.id and d.status <> 'klar') then
    raise exception 'Hela mötet är inte utskrivet än' using errcode = '22023';
  end if;
  if p_forslag is null or jsonb_typeof(p_forslag) <> 'object' or jsonb_typeof(p_forslag -> 'punkter') <> 'array'
     or jsonb_array_length(p_forslag -> 'punkter') not between 1 and 40 or length(p_forslag::text) > 200000 then
    raise exception 'Förslaget kunde inte läsas' using errcode = '22023';
  end if;
  for punkt in select * from jsonb_array_elements(p_forslag -> 'punkter') loop
    if length(btrim(coalesce(punkt ->> 'rubrik', ''))) not between 1 and 200 or length(coalesce(punkt ->> 'text', '')) > 6000
       or jsonb_typeof(coalesce(punkt -> 'beslut', '[]')) <> 'array' or jsonb_array_length(coalesce(punkt -> 'beslut', '[]')) > 10 then
      raise exception 'Förslaget kunde inte läsas' using errcode = '22023';
    end if;
    for b in select * from jsonb_array_elements(coalesce(punkt -> 'beslut', '[]')) loop
      if length(btrim(coalesce(b ->> 'text', ''))) not between 3 and 500 then
        raise exception 'Förslaget kunde inte läsas' using errcode = '22023';
      end if;
    end loop;
  end loop;
  update public.motesinspelningar set forslag = p_forslag, forslag_tid = now() where id = i.id;
end $$;
revoke execute on function public.spara_protokollforslag(uuid, jsonb) from public, anon;
grant execute on function public.spara_protokollforslag(uuid, jsonb) to authenticated;

-- Den som skriver protokollet använder förslaget. Punkterna i utkastet byts mot förslagets, och protokollet
-- märks som ett AI-förslag. Har utkastet redan egen text måste det sägas uttryckligen (p_ersatt).
create function public.anvand_protokollforslag(p_inspelning uuid, p_ersatt boolean) returns uuid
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
  return pr.id;
end $$;
revoke execute on function public.anvand_protokollforslag(uuid, boolean) from public, anon;
grant execute on function public.anvand_protokollforslag(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------- 6. Dokumenten
-- Utskriften och förslaget som pdf under Dokument. Filen laddas upp av appen; raden skapas här och kopplas till inspelningen.
create function public.spara_motesdokument(p_inspelning uuid, p_slag text, p_filvag text, p_titel text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; m public.moten; d uuid; finns uuid;
begin
  select * into i from public.motesinspelningar where id = p_inspelning for update;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen sparar dokument från möten' using errcode = '42501';
  end if;
  if p_slag is null or p_slag not in ('utskrift', 'forslag') then
    raise exception 'Välj utskrift eller förslag' using errcode = '22023';
  end if;
  if p_slag = 'forslag' and i.forslag is null then
    raise exception 'Det finns inget förslag än' using errcode = '22023';
  end if;
  if p_slag = 'utskrift' and (i.avslutad is null or exists (select 1 from public.inspelningsdelar x where x.inspelning_id = i.id and x.status <> 'klar')) then
    raise exception 'Hela mötet är inte utskrivet än' using errcode = '22023';
  end if;
  finns := case p_slag when 'utskrift' then i.utskrift_dokument else i.forslag_dokument end;
  if finns is not null and exists (select 1 from public.dokument x where x.id = finns and x.borttagen is null) then
    return finns;
  end if;
  if p_filvag is null or p_filvag not like i.forening_id::text || '/moten/%' or p_filvag ~ '(^|/)\.\.(/|$)' or p_filvag !~ '\.pdf$' then
    raise exception 'Dokumentet ligger inte i föreningens mapp' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_titel, ''))) not between 1 and 200 then
    raise exception 'Dokumentet behöver en titel' using errcode = '22023';
  end if;
  select * into m from public.moten where id = i.mote_id;
  insert into public.dokument (forening_id, filvag, typ, titel, datum, uppladdad_av)
  values (i.forening_id, p_filvag, case p_slag when 'utskrift' then 'motesutskrift' else 'protokollforslag' end, btrim(p_titel),
          (m.datum at time zone 'Europe/Stockholm')::date, public.min_person_id())
  returning id into d;
  if p_slag = 'utskrift' then
    update public.motesinspelningar set utskrift_dokument = d where id = i.id;
  else
    update public.motesinspelningar set forslag_dokument = d where id = i.id;
  end if;
  return d;
end $$;
revoke execute on function public.spara_motesdokument(uuid, text, text, text) from public, anon;
grant execute on function public.spara_motesdokument(uuid, text, text, text) to authenticated;

-- En inspelning som inte blev något tas bort med sina texter. Dokumenten som redan sparats ligger kvar under Dokument.
-- Lämnar tillbaka var ljud som ännu inte är utskrivet låg, så att appen kan ta bort det.
create function public.ta_bort_inspelning(p_inspelning uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare i public.motesinspelningar; filer text[];
begin
  select * into i from public.motesinspelningar where id = p_inspelning for update;
  if not found or not public.far_spela_in(i.forening_id) then
    raise exception 'Bara styrelsen tar bort inspelningar' using errcode = '42501';
  end if;
  select coalesce(array_agg(d.filvag) filter (where d.filvag is not null), '{}') into filer
    from public.inspelningsdelar d where d.inspelning_id = i.id;
  delete from public.motesinspelningar where id = i.id;
  return filer;
end $$;
revoke execute on function public.ta_bort_inspelning(uuid) from public, anon;
grant execute on function public.ta_bort_inspelning(uuid) to authenticated;
