-- Styrsam: fyra delar som stänger luckor i styrelsens kontroll.
--
-- 1. Avstämning mot banken. Kassören läser in bankens kontoutdrag. Bara utbetalningarna sparas, och varje
--    utbetalning jämförs med de attesterade fakturorna. Styrsam flyttar aldrig pengar och ser aldrig kontot.
-- 2. Beslut mellan möten. En fråga som inte kan vänta ställs till de ordinarie ledamöterna. Den är avgjord
--    först när alla har svarat och ingen har sagt nej. Ett enda nej flyttar frågan till nästa möte.
-- 3. Reservation i protokollet, och anmälan av besluten som fattats mellan mötena.
-- 4. Husets besiktningar med intyg, nästa datum och anmärkningar som ska åtgärdas.

-- ---------------------------------------------------------------- 1. Avstämning mot banken
create table public.avstamningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  fran date not null,
  till date not null,
  skapad timestamptz not null default now(),
  skapad_av uuid references public.personer (id) on delete set null,
  antal int not null default 0 check (antal >= 0),
  nya int not null default 0 check (nya >= 0),
  summa numeric(16, 2) not null default 0,
  unique (forening_id, id),
  check (fran <= till and till - fran <= 400)
);
create index avstamningar_forening on public.avstamningar (forening_id, till desc);
create index avstamningar_skapad_av on public.avstamningar (skapad_av);

-- En rad är en utbetalning från föreningens konto. Insättningar sparas aldrig.
-- nr skiljer två likadana utbetalningar samma dag åt, så att samma fil kan läsas in igen utan dubbletter.
create table public.bankrader (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  avstamning_id uuid not null,
  datum date not null,
  belopp numeric(14, 2) not null check (belopp > 0 and belopp <= 1000000000),
  text text not null check (length(text) <= 140),
  nr int not null default 1 check (nr between 1 and 500),
  faktura_id uuid,
  utfall text not null check (utfall in ('attesterad', 'fore_attest', 'inte_attesterad', 'dubbel', 'utan_faktura')),
  annat_bankgiro text check (annat_bankgiro is null or annat_bankgiro ~ '^[0-9]{3,4}-[0-9]{4}$'),
  varnat boolean not null default false,
  forklaring_typ text check (forklaring_typ in ('bankavgift', 'lan', 'skatt', 'arvode', 'autogiro', 'faktura_utanfor', 'annat')),
  forklaring text check (forklaring is null or length(forklaring) <= 300),
  forklarad_av uuid references public.personer (id) on delete set null,
  forklarad timestamptz,
  unique (forening_id, datum, belopp, text, nr),
  foreign key (forening_id, avstamning_id) references public.avstamningar (forening_id, id) on delete cascade,
  foreign key (forening_id, faktura_id) references public.fakturor (forening_id, id) on delete set null (faktura_id)
);
create index bankrader_avstamning on public.bankrader (forening_id, avstamning_id);
create index bankrader_faktura on public.bankrader (forening_id, faktura_id);
create index bankrader_forklarad_av on public.bankrader (forklarad_av);

alter table public.avstamningar enable row level security;
alter table public.bankrader enable row level security;
create policy avstamningar_las on public.avstamningar for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy bankrader_las on public.bankrader for select to authenticated using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.avstamningar, public.bankrader from anon, authenticated;
create trigger avstamningar_logg after insert or update or delete on public.avstamningar
  for each row execute function public.logga();
-- Bara förklaringarna loggas rad för rad. Inläsningen syns som en rad för hela avstämningen.
create trigger bankrader_logg after update on public.bankrader
  for each row execute function public.logga();

-- Läser in utbetalningarna och jämför dem med fakturorna. p_rader är [{datum, belopp, text}], med belopp som positivt tal.
create function public.spara_avstamning(p_forening uuid, p_fran date, p_till date, p_rader jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id(); idag date := (now() at time zone 'Europe/Stockholm')::date;
  av uuid; r record; k record; siffror text; bg text; utf text; fid uuid; annat text; varn boolean;
  n int := 0; n_nya int := 0; s numeric := 0; sista_attest date;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen stämmer av mot banken' using errcode = '42501';
  end if;
  if p_fran is null or p_till is null or p_fran > p_till or p_till - p_fran > 400 or p_till > idag + 1 or p_fran < date '2015-01-01' then
    raise exception 'Perioden i kontoutdraget kunde inte läsas' using errcode = '22023';
  end if;
  if p_rader is null or jsonb_typeof(p_rader) <> 'array' or jsonb_array_length(p_rader) not between 1 and 3000 then
    raise exception 'Kontoutdraget behöver mellan en och 3 000 utbetalningar' using errcode = '22023';
  end if;
  if (select count(*) from public.avstamningar a where a.forening_id = p_forening and a.skapad > now() - interval '1 day') >= 20 then
    raise exception 'Det har redan lästs in tjugo kontoutdrag det senaste dygnet. Försök igen i morgon.' using errcode = '54000';
  end if;
  insert into public.avstamningar (forening_id, fran, till, skapad_av) values (p_forening, p_fran, p_till, jag) returning id into av;
  begin
    for r in
      select x.datum, x.belopp, x.text, x.n,
             row_number() over (partition by x.datum, x.belopp, x.text order by x.n) as nr
        from (select (e ->> 'datum')::date as datum, round((e ->> 'belopp')::numeric, 2) as belopp,
                     left(btrim(regexp_replace(coalesce(e ->> 'text', ''), '[[:cntrl:]]+', ' ', 'g')), 140) as text, t.n
                from jsonb_array_elements(p_rader) with ordinality as t (e, n)) x
       order by x.datum, x.n
    loop
      if r.datum is null or r.belopp is null or r.datum < p_fran or r.datum > p_till
         or r.belopp <= 0 or r.belopp > 1000000000 or r.nr > 500 then
        raise exception 'rad' using errcode = '22007';
      end if;
      n := n + 1; s := s + r.belopp;
      -- Raden finns redan från en tidigare inläsning.
      if exists (select 1 from public.bankrader b where b.forening_id = p_forening and b.datum = r.datum
                    and b.belopp = r.belopp and b.text = r.text and b.nr = r.nr) then
        continue;
      end if;
      siffror := regexp_replace(r.text, '[^0-9]', '', 'g');
      bg := substring(r.text from '(?i)(?:bg|bankgiro)[ :.]*([0-9]{3,4}-?[0-9]{4})(?![0-9])');
      if bg is not null and position('-' in bg) = 0 then bg := left(bg, length(bg) - 4) || '-' || right(bg, 4); end if;
      utf := 'utan_faktura'; fid := null; annat := null;
      varn := bg is not null and exists (select 1 from public.varnade_bankgiron v where v.bankgiro = bg);

      -- En faktura med samma belopp som inte redan har en betalning. Fakturanummer eller OCR i texten väger tyngst,
      -- sedan leverantörens namn, sedan den förfallodag som ligger närmast.
      select f.id, f.status, f.bankgiro, f.inkom into k
        from public.fakturor f
        join public.leverantorer l on l.forening_id = f.forening_id and l.id = f.leverantor_id
        cross join lateral (select regexp_replace(f.fakturanummer, '[^0-9]', '', 'g') as fnr,
                                   regexp_replace(coalesce(f.ocr, ''), '[^0-9]', '', 'g') as ocr,
                                   lower(split_part(btrim(l.namn), ' ', 1)) as ord) d
       where f.forening_id = p_forening and f.belopp = r.belopp
         and r.datum between f.forfaller - 60 and f.forfaller + 90
         and not exists (select 1 from public.bankrader b where b.forening_id = p_forening and b.faktura_id = f.id
                            and b.utfall in ('attesterad', 'fore_attest', 'inte_attesterad'))
       order by case when length(d.fnr) >= 4 and position(d.fnr in siffror) > 0 then 0
                     when length(d.ocr) >= 4 and position(d.ocr in siffror) > 0 then 0
                     when length(d.ord) >= 3 and position(d.ord in lower(r.text)) > 0 then 1
                     else 2 end,
                abs(f.forfaller - r.datum), f.inkom
       limit 1;
      if found then
        fid := k.id;
        if k.status <> 'attesterad' then
          utf := 'inte_attesterad';
        else
          select max((a.attesterad at time zone 'Europe/Stockholm')::date) into sista_attest
            from public.attester a where a.forening_id = p_forening and a.faktura_id = k.id;
          -- Fanns fakturan i Styrsam när den betalades, men attesterades först efteråt?
          if sista_attest is not null and sista_attest > r.datum
             and (k.inkom at time zone 'Europe/Stockholm')::date <= r.datum then
            utf := 'fore_attest';
          else
            utf := 'attesterad';
          end if;
        end if;
        if bg is not null and bg <> k.bankgiro then annat := bg; end if;
        varn := varn or exists (select 1 from public.varnade_bankgiron v where v.bankgiro = k.bankgiro);
      else
        -- Samma belopp som en faktura som redan har en betalning: kan vara betald två gånger.
        select f.id into fid from public.fakturor f
         where f.forening_id = p_forening and f.belopp = r.belopp
           and r.datum between f.forfaller - 60 and f.forfaller + 90
           and exists (select 1 from public.bankrader b where b.forening_id = p_forening and b.faktura_id = f.id
                          and b.utfall in ('attesterad', 'fore_attest', 'inte_attesterad'))
         order by abs(f.forfaller - r.datum) limit 1;
        if found then utf := 'dubbel'; else fid := null; end if;
      end if;
      insert into public.bankrader (forening_id, avstamning_id, datum, belopp, text, nr, faktura_id, utfall, annat_bankgiro, varnat)
      values (p_forening, av, r.datum, r.belopp, r.text, r.nr, fid, utf, annat, varn);
      n_nya := n_nya + 1;
    end loop;
  exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'En rad i kontoutdraget kunde inte läsas' using errcode = '22023';
  end;
  if n_nya = 0 then
    raise exception 'Alla utbetalningar i filen är redan inlästa' using errcode = '23505';
  end if;
  update public.avstamningar set antal = n, nya = n_nya, summa = s where id = av;
  return av;
end $$;
revoke execute on function public.spara_avstamning(uuid, date, date, jsonb) from public, anon;
grant execute on function public.spara_avstamning(uuid, date, date, jsonb) to authenticated;

-- Styrelsen förklarar utbetalningar som inte hör till en attesterad faktura. Flera rader kan förklaras på en gång.
create function public.forklara_betalningar(p_rader uuid[], p_typ text, p_text text) returns int
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); t text := nullif(btrim(coalesce(p_text, '')), ''); n int;
begin
  if jag is null or p_rader is null or coalesce(array_length(p_rader, 1), 0) not between 1 and 500 then
    raise exception 'Välj mellan en och 500 utbetalningar' using errcode = '22023';
  end if;
  if p_typ is null or p_typ not in ('bankavgift', 'lan', 'skatt', 'arvode', 'autogiro', 'faktura_utanfor', 'annat') then
    raise exception 'Välj vad utbetalningen gäller' using errcode = '22023';
  end if;
  if length(coalesce(t, '')) > 300 then
    raise exception 'Förklaringen får vara högst 300 tecken' using errcode = '22023';
  end if;
  if exists (select 1 from public.bankrader b where b.id = any (p_rader)
              and (b.forening_id not in (select public.mina_styrelser()) or b.utfall = 'attesterad')) then
    raise exception 'Bara styrelsen förklarar utbetalningar, och bara dem som inte hör till en attesterad faktura' using errcode = '42501';
  end if;
  if length(coalesce(t, '')) < 3 and (p_typ = 'annat' or exists (select 1 from public.bankrader b where b.id = any (p_rader)
        and (b.utfall in ('fore_attest', 'inte_attesterad', 'dubbel') or b.varnat or b.annat_bankgiro is not null))) then
    raise exception 'Skriv en förklaring med minst tre tecken' using errcode = '22023';
  end if;
  update public.bankrader b set forklaring_typ = p_typ, forklaring = t, forklarad_av = jag, forklarad = clock_timestamp()
   where b.id = any (p_rader);
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'Utbetalningarna finns inte' using errcode = '42501';
  end if;
  return n;
end $$;
revoke execute on function public.forklara_betalningar(uuid[], text, text) from public, anon;
grant execute on function public.forklara_betalningar(uuid[], text, text) to authenticated;

-- ---------------------------------------------------------------- 2. Beslut mellan möten
create function public.ordinarie_ledamoter(f uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct r.person_id from public.roller r
   where r.forening_id = f and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
$$;
revoke execute on function public.ordinarie_ledamoter(uuid) from public, anon, authenticated;

create table public.forslag (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  text text not null check (length(btrim(text)) between 3 and 500),
  bakgrund text check (bakgrund is null or length(bakgrund) <= 2000),
  skapad timestamptz not null default now(),
  skapad_av uuid references public.personer (id) on delete set null,
  svara_senast date not null,
  ansvarig_person_id uuid references public.personer (id) on delete set null,
  uppfoljning date,
  status text not null default 'oppet' check (status in ('oppet', 'beslutat', 'till_mote', 'aterkallat')),
  avgjort timestamptz,
  beslut_id uuid,
  anmalt_i uuid references public.protokoll (id) on delete set null,
  unique (forening_id, id),
  foreign key (forening_id, beslut_id) references public.beslut (forening_id, id) on delete set null (beslut_id)
);
create index forslag_forening on public.forslag (forening_id, status);
create index forslag_skapad_av on public.forslag (skapad_av);
create index forslag_ansvarig on public.forslag (ansvarig_person_id);
create index forslag_beslut on public.forslag (forening_id, beslut_id);
create index forslag_anmalt_i on public.forslag (anmalt_i);

create table public.forslag_svar (
  forslag_id uuid not null,
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  svar text not null check (svar in ('ja', 'nej', 'jav')),
  kommentar text check (kommentar is null or length(kommentar) <= 300),
  svarat timestamptz not null default now(),
  primary key (forslag_id, person_id),
  foreign key (forening_id, forslag_id) references public.forslag (forening_id, id) on delete cascade
);
create index forslag_svar_forening on public.forslag_svar (forening_id, forslag_id);
create index forslag_svar_person on public.forslag_svar (person_id);

alter table public.forslag enable row level security;
alter table public.forslag_svar enable row level security;
create policy forslag_las on public.forslag for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy forslag_svar_las on public.forslag_svar for select to authenticated using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.forslag, public.forslag_svar from anon, authenticated;
create trigger forslag_logg after insert or update or delete on public.forslag
  for each row execute function public.logga();

-- En ordinarie ledamot ställer frågan. Den som frågar räknas som ja.
create function public.foresla_beslut(p_forening uuid, p_text text, p_bakgrund text, p_svara_senast date, p_ansvarig uuid, p_uppfoljning date)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); idag date := (now() at time zone 'Europe/Stockholm')::date; ny uuid;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser())
     or jag not in (select public.ordinarie_ledamoter(p_forening)) then
    raise exception 'Bara ordinarie ledamöter föreslår beslut mellan möten' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_text, ''))) not between 3 and 500 then
    raise exception 'Skriv vad styrelsen ska besluta, med mellan tre och 500 tecken' using errcode = '22023';
  end if;
  if length(coalesce(p_bakgrund, '')) > 2000 then
    raise exception 'Bakgrunden får vara högst 2 000 tecken' using errcode = '22023';
  end if;
  if p_svara_senast is null or p_svara_senast < idag or p_svara_senast > idag + 30 then
    raise exception 'Välj en sista dag att svara, från i dag och högst 30 dagar framåt' using errcode = '22023';
  end if;
  if p_uppfoljning is not null and (p_uppfoljning < idag or p_uppfoljning > idag + 1100) then
    raise exception 'Välj en dag för uppföljning från i dag och framåt' using errcode = '22023';
  end if;
  if p_ansvarig is not null and not exists (select 1 from public.roller r
        where r.forening_id = p_forening and r.person_id = p_ansvarig
          and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
          and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)) then
    raise exception 'Den som är ansvarig för ett beslut måste sitta i styrelsen' using errcode = '22023';
  end if;
  if (select count(*) from public.ordinarie_ledamoter(p_forening)) < 2 then
    raise exception 'Det behövs minst två ordinarie ledamöter för ett beslut mellan möten' using errcode = '22023';
  end if;
  if (select count(*) from public.forslag fo where fo.forening_id = p_forening and fo.status = 'oppet') >= 10 then
    raise exception 'Det finns redan tio öppna frågor. Avsluta en först.' using errcode = '54000';
  end if;
  insert into public.forslag (forening_id, text, bakgrund, skapad_av, svara_senast, ansvarig_person_id, uppfoljning)
  values (p_forening, btrim(p_text), nullif(btrim(coalesce(p_bakgrund, '')), ''), jag, p_svara_senast, p_ansvarig, p_uppfoljning)
  returning forslag.id into ny;
  insert into public.forslag_svar (forslag_id, forening_id, person_id, svar) values (ny, p_forening, jag, 'ja');
  return ny;
end $$;
revoke execute on function public.foresla_beslut(uuid, text, text, date, uuid, date) from public, anon;
grant execute on function public.foresla_beslut(uuid, text, text, date, uuid, date) to authenticated;

-- En ordinarie ledamot svarar. Ett nej flyttar frågan till nästa möte. När alla har svarat och ingen har sagt nej
-- är frågan avgjord, om mer än hälften av ledamöterna har sagt ja. Annars går den till nästa möte.
create function public.svara_forslag(p_forslag uuid, p_svar text, p_kommentar text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id(); idag date := (now() at time zone 'Europe/Stockholm')::date;
  fo public.forslag; alla int; svarat int; ja int; b uuid;
begin
  select * into fo from public.forslag where id = p_forslag for update;
  if not found or jag is null or fo.forening_id not in (select public.mina_styrelser())
     or jag not in (select public.ordinarie_ledamoter(fo.forening_id)) then
    raise exception 'Bara ordinarie ledamöter svarar på frågan' using errcode = '42501';
  end if;
  if fo.status <> 'oppet' then
    raise exception 'Frågan är redan avslutad' using errcode = '22023';
  end if;
  if fo.svara_senast < idag then
    raise exception 'Tiden för att svara har gått ut. Ta upp frågan på nästa möte.' using errcode = '22023';
  end if;
  if p_svar is null or p_svar not in ('ja', 'nej', 'jav') then
    raise exception 'Svara ja, nej eller jäv' using errcode = '22023';
  end if;
  if length(coalesce(p_kommentar, '')) > 300 then
    raise exception 'Kommentaren får vara högst 300 tecken' using errcode = '22023';
  end if;
  insert into public.forslag_svar (forslag_id, forening_id, person_id, svar, kommentar)
  values (fo.id, fo.forening_id, jag, p_svar, nullif(btrim(coalesce(p_kommentar, '')), ''))
  on conflict (forslag_id, person_id) do update set svar = excluded.svar, kommentar = excluded.kommentar, svarat = clock_timestamp();
  if p_svar = 'nej' then
    update public.forslag set status = 'till_mote', avgjort = clock_timestamp() where id = fo.id;
    return 'till_mote';
  end if;
  select count(*) into alla from public.ordinarie_ledamoter(fo.forening_id);
  select count(*), count(*) filter (where s.svar = 'ja') into svarat, ja
    from public.forslag_svar s where s.forslag_id = fo.id and s.person_id in (select public.ordinarie_ledamoter(fo.forening_id));
  if svarat < alla then return 'oppet'; end if;
  if ja * 2 <= alla then
    update public.forslag set status = 'till_mote', avgjort = clock_timestamp() where id = fo.id;
    return 'till_mote';
  end if;
  insert into public.beslut (forening_id, paragraf, beslutstext, ansvarig_person_id, uppfoljning)
  values (fo.forening_id, 'Mellan möten', fo.text,
          (select r.person_id from public.roller r where r.forening_id = fo.forening_id and r.person_id = fo.ansvarig_person_id
              and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
              and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date) limit 1),
          fo.uppfoljning)
  returning beslut.id into b;
  update public.forslag set status = 'beslutat', avgjort = clock_timestamp(), beslut_id = b where id = fo.id;
  return 'beslutat';
end $$;
revoke execute on function public.svara_forslag(uuid, text, text) from public, anon;
grant execute on function public.svara_forslag(uuid, text, text) to authenticated;

-- Den som frågade eller ordföranden drar tillbaka frågan eller flyttar den till nästa möte.
-- När svarstiden har gått ut får vilken ordinarie ledamot som helst flytta den till mötet.
create function public.avsluta_forslag(p_forslag uuid, p_hur text) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); idag date := (now() at time zone 'Europe/Stockholm')::date; fo public.forslag;
begin
  select * into fo from public.forslag where id = p_forslag for update;
  if not found or jag is null or fo.forening_id not in (select public.mina_styrelser())
     or jag not in (select public.ordinarie_ledamoter(fo.forening_id)) then
    raise exception 'Bara ordinarie ledamöter avslutar frågan' using errcode = '42501';
  end if;
  if p_hur is null or p_hur not in ('aterkallat', 'till_mote') then
    raise exception 'Välj om frågan dras tillbaka eller tas på nästa möte' using errcode = '22023';
  end if;
  if fo.status <> 'oppet' then
    raise exception 'Frågan är redan avslutad' using errcode = '22023';
  end if;
  if not (fo.skapad_av = jag
          or exists (select 1 from public.roller r where r.forening_id = fo.forening_id and r.person_id = jag and r.roll = 'ordforande'
                        and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date))
          or (p_hur = 'till_mote' and fo.svara_senast < idag)) then
    raise exception 'Bara den som frågade eller ordföranden avslutar frågan innan svarstiden har gått ut' using errcode = '42501';
  end if;
  update public.forslag set status = p_hur, avgjort = clock_timestamp() where id = fo.id;
end $$;
revoke execute on function public.avsluta_forslag(uuid, text) from public, anon;
grant execute on function public.avsluta_forslag(uuid, text) to authenticated;

-- ---------------------------------------------------------------- 3. Reservation och anmälan i protokollet
-- Varje beslut kan ha reservationer: {person, skal}. Protokollet kan anmäla beslut som fattats mellan mötena.
create or replace function public.rensa_protokoll(f uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  punkter jsonb := '[]'; punkt jsonb; beslutet jsonb; besluten jsonb; ansvarig uuid; folj date;
  narvarande jsonb := '[]'; x jsonb; roll text; roller jsonb := '{}';
  res jsonb; y jsonb; rader jsonb; anmalda jsonb := '[]';
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'Protokollet kunde inte läsas' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p -> 'narvarande', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'narvarande', '[]')) > 30 then
    raise exception 'Närvarolistan kunde inte läsas' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p -> 'narvarande', '[]')) loop
    if not public.ar_i_foreningen(f, (x #>> '{}')::uuid) then
      raise exception 'Den som var med på mötet måste finnas i föreningen' using errcode = '22023';
    end if;
    if not narvarande @> jsonb_build_array(x) then narvarande := narvarande || jsonb_build_array(x); end if;
  end loop;
  foreach roll in array array['ordforande', 'sekreterare', 'justerare'] loop
    if nullif(p ->> roll, '') is not null then
      if not public.ar_i_foreningen(f, (p ->> roll)::uuid) then
        raise exception 'Mötets ordförande, sekreterare och justerare måste finnas i föreningen' using errcode = '22023';
      end if;
      roller := roller || jsonb_build_object(roll, p ->> roll);
    end if;
  end loop;
  if jsonb_typeof(coalesce(p -> 'anmalda', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'anmalda', '[]')) > 20 then
    raise exception 'Listan över beslut mellan möten kunde inte läsas' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p -> 'anmalda', '[]')) loop
    if not exists (select 1 from public.forslag fo where fo.id = (x #>> '{}')::uuid and fo.forening_id = f and fo.status = 'beslutat') then
      raise exception 'Bara beslut som är fattade mellan mötena kan anmälas i protokollet' using errcode = '22023';
    end if;
    if not anmalda @> jsonb_build_array(x) then anmalda := anmalda || jsonb_build_array(x); end if;
  end loop;
  if jsonb_typeof(coalesce(p -> 'punkter', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'punkter', '[]')) > 40 then
    raise exception 'Protokollet får ha högst 40 punkter' using errcode = '22023';
  end if;
  for punkt in select * from jsonb_array_elements(coalesce(p -> 'punkter', '[]')) loop
    if length(btrim(coalesce(punkt ->> 'rubrik', ''))) not between 1 and 200 then
      raise exception 'Varje punkt behöver en rubrik' using errcode = '22023';
    end if;
    if length(coalesce(punkt ->> 'text', '')) > 6000 then
      raise exception 'En punkt är för lång. Dela upp den i flera.' using errcode = '22023';
    end if;
    besluten := '[]';
    if jsonb_typeof(coalesce(punkt -> 'beslut', '[]')) <> 'array' or jsonb_array_length(coalesce(punkt -> 'beslut', '[]')) > 10 then
      raise exception 'En punkt får ha högst tio beslut' using errcode = '22023';
    end if;
    for beslutet in select * from jsonb_array_elements(coalesce(punkt -> 'beslut', '[]')) loop
      if length(btrim(coalesce(beslutet ->> 'text', ''))) not between 3 and 500 then
        raise exception 'Skriv vad styrelsen beslutade, med minst tre tecken' using errcode = '22023';
      end if;
      ansvarig := nullif(beslutet ->> 'ansvarig', '')::uuid;
      folj := nullif(beslutet ->> 'uppfoljning', '')::date;
      if ansvarig is not null and not public.ar_i_foreningen(f, ansvarig) then
        raise exception 'Den som är ansvarig för ett beslut måste sitta i styrelsen' using errcode = '22023';
      end if;
      res := '[]';
      rader := coalesce(beslutet -> 'reservationer', '[]');
      if jsonb_typeof(rader) <> 'array' or jsonb_array_length(rader) > 10 then
        raise exception 'Reservationerna kunde inte läsas' using errcode = '22023';
      end if;
      for y in select * from jsonb_array_elements(rader) loop
        if nullif(y ->> 'person', '') is null or not public.ar_i_foreningen(f, (y ->> 'person')::uuid) then
          raise exception 'Den som reserverar sig måste finnas i föreningen' using errcode = '22023';
        end if;
        if length(coalesce(y ->> 'skal', '')) > 300 then
          raise exception 'Skälet till en reservation får vara högst 300 tecken' using errcode = '22023';
        end if;
        if not exists (select 1 from jsonb_array_elements(res) z where z ->> 'person' = y ->> 'person') then
          res := res || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
            'person', y ->> 'person', 'skal', nullif(btrim(coalesce(y ->> 'skal', '')), ''))));
        end if;
      end loop;
      besluten := besluten || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'text', btrim(beslutet ->> 'text'), 'ansvarig', ansvarig, 'uppfoljning', folj,
        'reservationer', case when jsonb_array_length(res) > 0 then res end)));
    end loop;
    punkter := punkter || jsonb_build_array(jsonb_build_object(
      'rubrik', btrim(punkt ->> 'rubrik'), 'text', coalesce(punkt ->> 'text', ''), 'beslut', besluten));
  end loop;
  return roller || jsonb_build_object('narvarande', narvarande, 'punkter', punkter)
    || case when jsonb_array_length(anmalda) > 0 then jsonb_build_object('anmalda', anmalda) else '{}'::jsonb end;
end $$;

create or replace function public.protokoll_klart(p_protokoll uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  pr public.protokoll; m public.moten; punkt jsonb; beslutet jsonb; i int := 0; antal int := 0; text_ text := '';
  res jsonb; y jsonb;
begin
  select * into pr from public.protokoll where id = p_protokoll for update;
  if not found or pr.forening_id not in (select public.mina_styrelser()) or not public.far_skriva(pr.forening_id) then
    raise exception 'Bara styrelsen gör protokollet klart' using errcode = '42501';
  end if;
  if pr.status <> 'utkast' then
    raise exception 'Protokollet är redan klart' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(pr.innehall -> 'punkter', '[]')) = 0 then
    raise exception 'Protokollet har inga punkter' using errcode = '22023';
  end if;
  if nullif(pr.innehall ->> 'justerare', '') is null then
    raise exception 'Välj vem som justerar protokollet' using errcode = '22023';
  end if;
  select * into m from public.moten where id = pr.mote_id;
  for punkt in select * from jsonb_array_elements(pr.innehall -> 'punkter') loop
    i := i + 1;
    text_ := text_ || '§ ' || i || ' ' || (punkt ->> 'rubrik') || E'\n' || coalesce(punkt ->> 'text', '') || E'\n';
    for beslutet in select * from jsonb_array_elements(coalesce(punkt -> 'beslut', '[]')) loop
      select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('person_id', r ->> 'person', 'namn', pe.namn, 'skal', r ->> 'skal'))), '[]')
        into res
        from jsonb_array_elements(coalesce(beslutet -> 'reservationer', '[]')) r
        left join public.personer pe on pe.id = (r ->> 'person')::uuid;
      insert into public.beslut (forening_id, mote_id, paragraf, beslutstext, ansvarig_person_id, uppfoljning, reservationer)
      values (pr.forening_id, pr.mote_id, '§ ' || i, beslutet ->> 'text',
              nullif(beslutet ->> 'ansvarig', '')::uuid, nullif(beslutet ->> 'uppfoljning', '')::date, res);
      text_ := text_ || 'Beslut: ' || (beslutet ->> 'text') || E'\n';
      for y in select * from jsonb_array_elements(res) loop
        text_ := text_ || 'Reservation: ' || coalesce(y ->> 'namn', 'En ledamot') || ' reserverade sig mot beslutet.'
                 || coalesce(' Skäl: ' || (y ->> 'skal'), '') || E'\n';
      end loop;
      antal := antal + 1;
    end loop;
    text_ := text_ || E'\n';
  end loop;
  update public.forslag fo set anmalt_i = pr.id
   where fo.forening_id = pr.forening_id and fo.status = 'beslutat' and fo.anmalt_i is null
     and fo.id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(pr.innehall -> 'anmalda', '[]')) x);
  update public.protokoll set status = 'for_justering', text = btrim(text_), andrad = now() where id = pr.id;
  return antal;
end $$;

-- Protokollet för ett bestämt möte: punkten om beslut mellan möten fylls i med de beslut som inte är anmälda än.
create or replace function public.protokoll_for_mote(p_mote uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id(); m public.moten; pr uuid; punkter jsonb; narvarande jsonb; ordf uuid;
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
   where r.forening_id = m.forening_id and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date);
  select r.person_id into ordf from public.roller r
   where r.forening_id = m.forening_id and r.roll = 'ordforande'
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date) limit 1;
  insert into public.protokoll (forening_id, mote_id, innehall, skapad_av)
  values (m.forening_id, m.id, public.rensa_protokoll(m.forening_id, jsonb_strip_nulls(jsonb_build_object(
            'narvarande', narvarande, 'ordforande', ordf, 'sekreterare', jag, 'punkter', punkter, 'anmalda', anm))), jag)
  returning protokoll.id into pr;
  return pr;
end $$;

-- ---------------------------------------------------------------- 4. Husets besiktningar
create table public.besiktningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  typ text not null check (typ in ('ovk', 'hiss', 'brandskydd', 'energideklaration', 'radon', 'portar', 'lekplats', 'el', 'annat')),
  namn text not null check (length(btrim(namn)) between 1 and 120),
  utford date not null check (utford >= date '1990-01-01'),
  utford_av text check (utford_av is null or length(utford_av) <= 120),
  resultat text not null check (resultat in ('utan', 'med', 'underkand')),
  nasta date,
  dokument_id uuid,
  anteckning text check (anteckning is null or length(anteckning) <= 1000),
  skapad timestamptz not null default now(),
  skapad_av uuid references public.personer (id) on delete set null,
  andrad timestamptz not null default now(),
  unique (forening_id, id),
  check (nasta is null or (nasta > utford and nasta <= utford + 5500)),
  foreign key (forening_id, dokument_id) references public.dokument (forening_id, id) on delete set null (dokument_id)
);
create index besiktningar_forening on public.besiktningar (forening_id, typ, utford desc);
create index besiktningar_dokument on public.besiktningar (forening_id, dokument_id);
create index besiktningar_skapad_av on public.besiktningar (skapad_av);

create table public.besiktningsanmarkningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  besiktning_id uuid not null,
  text text not null check (length(btrim(text)) between 1 and 300),
  skapad timestamptz not null default now(),
  atgardad timestamptz,
  atgardad_av uuid references public.personer (id) on delete set null,
  atgard text check (atgard is null or length(atgard) <= 300),
  foreign key (forening_id, besiktning_id) references public.besiktningar (forening_id, id) on delete cascade
);
create index besiktningsanmarkningar_besiktning on public.besiktningsanmarkningar (forening_id, besiktning_id);
create index besiktningsanmarkningar_atgardad_av on public.besiktningsanmarkningar (atgardad_av);

alter table public.besiktningar enable row level security;
alter table public.besiktningsanmarkningar enable row level security;
create policy besiktningar_las on public.besiktningar for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy besiktningsanmarkningar_las on public.besiktningsanmarkningar for select to authenticated using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.besiktningar, public.besiktningsanmarkningar from anon, authenticated;
create trigger besiktningar_logg after insert or update or delete on public.besiktningar
  for each row execute function public.logga();
create trigger besiktningsanmarkningar_logg after insert or update or delete on public.besiktningsanmarkningar
  for each row execute function public.logga();

-- Sparar en ny besiktning med sina anmärkningar, eller ändrar uppgifterna om en som finns.
create function public.spara_besiktning(p_forening uuid, p_besiktning uuid, p_typ text, p_namn text, p_utford date, p_utford_av text,
  p_resultat text, p_nasta date, p_dokument uuid, p_anteckning text, p_anmarkningar jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); idag date := (now() at time zone 'Europe/Stockholm')::date; ny uuid; x jsonb; t text; n int := 0;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen sparar besiktningar' using errcode = '42501';
  end if;
  if p_typ is null or p_typ not in ('ovk', 'hiss', 'brandskydd', 'energideklaration', 'radon', 'portar', 'lekplats', 'el', 'annat') then
    raise exception 'Välj vilken besiktning det gäller' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_namn, ''))) not between 1 and 120 then
    raise exception 'Skriv vad som besiktades, med högst 120 tecken' using errcode = '22023';
  end if;
  if p_utford is null or p_utford > idag or p_utford < date '1990-01-01' then
    raise exception 'Välj dagen då besiktningen gjordes. Den kan inte ligga i framtiden.' using errcode = '22023';
  end if;
  if p_nasta is not null and (p_nasta <= p_utford or p_nasta > p_utford + 5500) then
    raise exception 'Nästa besiktning ska ligga efter den här, och högst 15 år fram' using errcode = '22023';
  end if;
  if p_resultat is null or p_resultat not in ('utan', 'med', 'underkand') then
    raise exception 'Välj hur besiktningen gick' using errcode = '22023';
  end if;
  if length(coalesce(p_utford_av, '')) > 120 or length(coalesce(p_anteckning, '')) > 1000 then
    raise exception 'Texten är för lång' using errcode = '22023';
  end if;
  if p_dokument is not null and not exists (select 1 from public.dokument d
        where d.id = p_dokument and d.forening_id = p_forening and d.borttagen is null) then
    raise exception 'Intyget finns inte bland föreningens dokument' using errcode = '22023';
  end if;
  if p_besiktning is not null then
    update public.besiktningar b
       set typ = p_typ, namn = btrim(p_namn), utford = p_utford, utford_av = nullif(btrim(coalesce(p_utford_av, '')), ''),
           resultat = p_resultat, nasta = p_nasta, dokument_id = p_dokument,
           anteckning = nullif(btrim(coalesce(p_anteckning, '')), ''), andrad = clock_timestamp()
     where b.id = p_besiktning and b.forening_id = p_forening;
    if not found then
      raise exception 'Besiktningen finns inte' using errcode = '42501';
    end if;
    return p_besiktning;
  end if;
  if p_anmarkningar is not null and (jsonb_typeof(p_anmarkningar) <> 'array' or jsonb_array_length(p_anmarkningar) > 30) then
    raise exception 'En besiktning får ha högst 30 anmärkningar' using errcode = '22023';
  end if;
  if (select count(*) from public.besiktningar b where b.forening_id = p_forening) >= 300 then
    raise exception 'Det finns redan 300 besiktningar. Ta bort gamla först.' using errcode = '54000';
  end if;
  insert into public.besiktningar (forening_id, typ, namn, utford, utford_av, resultat, nasta, dokument_id, anteckning, skapad_av)
  values (p_forening, p_typ, btrim(p_namn), p_utford, nullif(btrim(coalesce(p_utford_av, '')), ''), p_resultat, p_nasta, p_dokument,
          nullif(btrim(coalesce(p_anteckning, '')), ''), jag)
  returning besiktningar.id into ny;
  for x in select * from jsonb_array_elements(coalesce(p_anmarkningar, '[]')) loop
    if jsonb_typeof(x) <> 'string' then
      raise exception 'Anmärkningarna kunde inte läsas' using errcode = '22023';
    end if;
    t := btrim(x #>> '{}');
    if t = '' then continue; end if;
    if length(t) > 300 then
      raise exception 'En anmärkning får vara högst 300 tecken' using errcode = '22023';
    end if;
    insert into public.besiktningsanmarkningar (forening_id, besiktning_id, text) values (p_forening, ny, t);
    n := n + 1;
  end loop;
  if n > 0 and p_resultat = 'utan' then
    raise exception 'En besiktning utan anmärkning kan inte ha anmärkningar. Ändra hur besiktningen gick.' using errcode = '22023';
  end if;
  return ny;
end $$;
revoke execute on function public.spara_besiktning(uuid, uuid, text, text, date, text, text, date, uuid, text, jsonb) from public, anon;
grant execute on function public.spara_besiktning(uuid, uuid, text, text, date, text, text, date, uuid, text, jsonb) to authenticated;

-- En anmärkning som upptäcks i efterhand läggs till.
create function public.ny_anmarkning(p_besiktning uuid, p_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b public.besiktningar; ny uuid;
begin
  select * into b from public.besiktningar where id = p_besiktning for update;
  if not found or b.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen lägger till anmärkningar' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_text, ''))) not between 1 and 300 then
    raise exception 'Skriv anmärkningen, med högst 300 tecken' using errcode = '22023';
  end if;
  if (select count(*) from public.besiktningsanmarkningar a where a.besiktning_id = b.id) >= 30 then
    raise exception 'En besiktning får ha högst 30 anmärkningar' using errcode = '54000';
  end if;
  insert into public.besiktningsanmarkningar (forening_id, besiktning_id, text) values (b.forening_id, b.id, btrim(p_text))
  returning besiktningsanmarkningar.id into ny;
  if b.resultat = 'utan' then update public.besiktningar set resultat = 'med', andrad = clock_timestamp() where id = b.id; end if;
  return ny;
end $$;
revoke execute on function public.ny_anmarkning(uuid, text) from public, anon;
grant execute on function public.ny_anmarkning(uuid, text) to authenticated;

-- Märker en anmärkning som åtgärdad, eller tar tillbaka märkningen.
create function public.anmarkning_atgardad(p_anmarkning uuid, p_klar boolean, p_atgard text) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id();
begin
  if length(coalesce(p_atgard, '')) > 300 then
    raise exception 'Texten får vara högst 300 tecken' using errcode = '22023';
  end if;
  update public.besiktningsanmarkningar a
     set atgardad = case when coalesce(p_klar, true) then clock_timestamp() end,
         atgardad_av = case when coalesce(p_klar, true) then jag end,
         atgard = case when coalesce(p_klar, true) then nullif(btrim(coalesce(p_atgard, '')), '') end
   where a.id = p_anmarkning and a.forening_id in (select public.mina_styrelser());
  if not found then
    raise exception 'Bara styrelsen märker anmärkningar som åtgärdade' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.anmarkning_atgardad(uuid, boolean, text) from public, anon;
grant execute on function public.anmarkning_atgardad(uuid, boolean, text) to authenticated;

create function public.ta_bort_besiktning(p_besiktning uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.besiktningar b where b.id = p_besiktning and b.forening_id in (select public.mina_styrelser());
  if not found then
    raise exception 'Bara styrelsen tar bort besiktningar' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.ta_bort_besiktning(uuid) from public, anon;
grant execute on function public.ta_bort_besiktning(uuid) to authenticated;
