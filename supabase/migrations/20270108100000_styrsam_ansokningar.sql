-- Styrsam: Ansökningar. Andrahandsuthyrning, ombyggnad och nya medlemmar.
-- 1. En ansökan kommer från de boendes formulär, ur ett ärende eller läggs in av styrelsen. Den prövas, får ett beslut
--    och ett skriftligt besked. Ett beslut skrivs in av en ordinarie ledamot, aldrig av den som själv har sökt.
-- 2. När beskedet är lämnat ligger beslutet fast. Efteråt går det bara att skriva in när uthyrningen slutade
--    eller arbetet blev klart, och att lägga till intyget.
-- 3. Tabellen overlatelser från den första versionen används inte av appen och rörs inte här.

create table public.ansokningar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  slag text not null check (slag in ('andrahand', 'ombyggnad', 'medlem')),
  arende_id uuid,
  lagenhet text not null check (length(btrim(lagenhet)) between 1 and 20),
  sokande text not null check (length(btrim(sokande)) between 1 and 200),
  kontakt text check (kontakt is null or length(kontakt) <= 200),
  -- Andrahand: den som ska hyra. Ombyggnad: firman som gör arbetet. Ny medlem: den som säljer.
  motpart text check (motpart is null or length(motpart) <= 200),
  skal text check (skal is null or skal in ('arbete', 'studier', 'provbo', 'utland', 'svarsald', 'annat')),
  delar text[] not null default '{}' check (delar <@ array['barande', 'vatten', 'el', 'ventilation', 'planlosning', 'brand', 'golv']::text[]),
  -- Andrahand: tiden den ska hyras ut. Ombyggnad: när arbetet börjar och ska vara klart. Ny medlem: tillträdet.
  fran date,
  till date,
  beskrivning text check (beskrivning is null or length(beskrivning) <= 4000),
  underlag_dokument_id uuid,
  svar_senast date,
  kollat text[] not null default '{}' check (cardinality(kollat) <= 20),
  status text not null default 'ny' check (status in ('ny', 'kompletteras', 'beviljad', 'nekad', 'aterkallad')),
  villkor text check (villkor is null or length(villkor) <= 2000),
  avgift numeric(10, 0) check (avgift is null or avgift between 0 and 100000),
  skal_nej text check (skal_nej is null or length(skal_nej) <= 2000),
  beslut_datum date,
  beslutsform text check (beslutsform is null or beslutsform in ('mote', 'mellan')),
  beslut_av uuid references public.personer (id) on delete set null,
  besked text check (besked is null or length(besked) <= 4000),
  besked_lamnat timestamptz,
  besked_via text check (besked_via is null or besked_via in ('styrsam', 'epost', 'brev')),
  besked_av uuid references public.personer (id) on delete set null,
  avslutad date,
  avslutad_av uuid references public.personer (id) on delete set null,
  intyg_dokument_id uuid,
  skapad timestamptz not null default now(),
  skapad_av uuid default public.min_person_id() references public.personer (id) on delete set null,
  andrad timestamptz not null default now(),
  unique (forening_id, id),
  unique (arende_id),
  check (till is null or fran is null or till >= fran),
  check (status not in ('beviljad', 'nekad') or beslut_datum is not null),
  check (status <> 'nekad' or length(btrim(coalesce(skal_nej, ''))) > 0),
  check (status <> 'beviljad' or slag <> 'andrahand' or (fran is not null and till is not null)),
  check ((besked_lamnat is null) = (besked is null)),
  check (besked_lamnat is null or status in ('beviljad', 'nekad')),
  constraint ansokningar_arende foreign key (forening_id, arende_id) references public.arenden (forening_id, id) on delete set null (arende_id),
  constraint ansokningar_underlag foreign key (forening_id, underlag_dokument_id) references public.dokument (forening_id, id) on delete set null (underlag_dokument_id),
  constraint ansokningar_intyg foreign key (forening_id, intyg_dokument_id) references public.dokument (forening_id, id) on delete set null (intyg_dokument_id)
);
comment on table public.ansokningar is 'Ansökningar om andrahand, ombyggnad och medlemskap, med beslut och besked.';
create index ansokningar_forening on public.ansokningar (forening_id, status, skapad);
create index ansokningar_arende_idx on public.ansokningar (forening_id, arende_id);
create index ansokningar_underlag_idx on public.ansokningar (forening_id, underlag_dokument_id);
create index ansokningar_intyg_idx on public.ansokningar (forening_id, intyg_dokument_id);
create index ansokningar_beslut_av on public.ansokningar (beslut_av);
create index ansokningar_besked_av on public.ansokningar (besked_av);
create index ansokningar_avslutad_av on public.ansokningar (avslutad_av);
create index ansokningar_skapad_av on public.ansokningar (skapad_av);

alter table public.ansokningar enable row level security;
create policy "läsa" on public.ansokningar for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "styrelsen lägger in" on public.ansokningar for insert to authenticated with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen ändrar" on public.ansokningar for update to authenticated
  using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen tar bort före beslutet" on public.ansokningar for delete to authenticated
  using (status in ('ny', 'kompletteras', 'aterkallad') and forening_id in (select public.mina_styrelser()));
revoke all on public.ansokningar from public, anon, authenticated;
grant select, delete on public.ansokningar to authenticated;
grant insert (forening_id, slag, arende_id, lagenhet, sokande, kontakt, motpart, skal, delar, fran, till, beskrivning, underlag_dokument_id, svar_senast)
  on public.ansokningar to authenticated;
-- Beskedet skrivs bara av lamna_besked, så att det alltid finns en text och ett sätt det lämnades på.
grant update (lagenhet, sokande, kontakt, motpart, skal, delar, fran, till, beskrivning, underlag_dokument_id, svar_senast, kollat,
              status, villkor, avgift, skal_nej, beslut_datum, beslutsform, avslutad, intyg_dokument_id)
  on public.ansokningar to authenticated;
create trigger ansokningar_logg after insert or update or delete on public.ansokningar
  for each row execute function public.logga();

create function public.ansokan_regler() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id();
  idag date := (now() at time zone 'Europe/Stockholm')::date;
  -- Det som går att ändra efter beskedet, och det som databasen själv håller ordning på.
  efterat constant text[] := array['avslutad', 'avslutad_av', 'intyg_dokument_id', 'andrad'];
  egna constant text[] := array['arende_id', 'underlag_dokument_id', 'beslut_av', 'besked_av', 'avslutad_av', 'skapad_av'];
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.ansokningar a where a.forening_id = new.forening_id and a.status in ('ny', 'kompletteras')) >= 500 then
      raise exception 'Det finns redan 500 ansökningar som väntar. Avgör några av dem först' using errcode = '54000';
    end if;
    return new;
  end if;
  -- En person, ett ärende eller ett dokument som raderas släpper bara kopplingen.
  if to_jsonb(new) - egna - 'intyg_dokument_id' = to_jsonb(old) - egna - 'intyg_dokument_id' and jag is null then return new; end if;
  if to_jsonb(new) - egna = to_jsonb(old) - egna
     and ((new.arende_id is null and old.arende_id is not null and not exists (select 1 from public.arenden x where x.id = old.arende_id))
       or (new.underlag_dokument_id is null and old.underlag_dokument_id is not null and not exists (select 1 from public.dokument x where x.id = old.underlag_dokument_id))) then
    return new;
  end if;

  if old.besked_lamnat is not null then
    if to_jsonb(new) - efterat <> to_jsonb(old) - efterat then
      raise exception 'Beskedet är lämnat, så beslutet ligger fast. Lägg in en ny ansökan om något ska prövas igen' using errcode = '42501';
    end if;
  elsif old.status in ('beviljad', 'nekad') and new.status = old.status and new.besked_lamnat is null
        and to_jsonb(new) - efterat <> to_jsonb(old) - efterat then
    raise exception 'Beslutet är inskrivet. Öppna ansökan igen om något ska ändras' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if new.status in ('beviljad', 'nekad') then
      if old.status not in ('ny', 'kompletteras') then
        raise exception 'Ansökan väntar inte på beslut' using errcode = '22023';
      end if;
      if jag is not null and not public.ar_ordinarie(new.forening_id) then
        raise exception 'Bara en ordinarie ledamot skriver in beslutet' using errcode = '42501';
      end if;
      if jag is not null and exists (select 1 from public.personer p where p.id = jag and lower(btrim(p.namn)) = lower(btrim(new.sokande))) then
        raise exception 'Ansökan är din egen. En annan i styrelsen skriver in beslutet' using errcode = '42501';
      end if;
      if new.beslut_datum is null or new.beslut_datum > idag then
        raise exception 'Skriv vilken dag styrelsen beslutade. Den kan inte ligga framåt i tiden' using errcode = '22023';
      end if;
      if new.status = 'nekad' and length(btrim(coalesce(new.skal_nej, ''))) = 0 then
        raise exception 'Skriv varför styrelsen säger nej' using errcode = '22023';
      end if;
      if new.status = 'beviljad' and new.slag = 'andrahand' and (new.fran is null or new.till is null) then
        raise exception 'Skriv från och till vilken dag tillståndet gäller' using errcode = '22023';
      end if;
      new.beslut_av := jag;
      if new.status = 'beviljad' then new.skal_nej := null; else new.villkor := null; new.avgift := null; end if;
    elsif old.status in ('beviljad', 'nekad') then
      if jag is not null and not public.ar_ordinarie(new.forening_id) then
        raise exception 'Bara en ordinarie ledamot öppnar ett beslut igen' using errcode = '42501';
      end if;
      new.beslut_datum := null; new.beslutsform := null; new.beslut_av := null; new.skal_nej := null; new.avslutad := null;
    end if;
  elsif new.status in ('ny', 'kompletteras', 'aterkallad') then
    -- Ett beslut finns bara när ansökan är avgjord.
    new.beslut_datum := null; new.beslutsform := null; new.beslut_av := null;
  end if;

  if new.avslutad is distinct from old.avslutad then
    if new.status <> 'beviljad' then raise exception 'Bara en beviljad ansökan kan markeras som avslutad' using errcode = '22023'; end if;
    if new.avslutad > idag then raise exception 'Dagen kan inte ligga framåt i tiden' using errcode = '22023'; end if;
    new.avslutad_av := case when new.avslutad is null then null else jag end;
  end if;
  new.andrad := clock_timestamp();
  return new;
end $$;
revoke execute on function public.ansokan_regler() from public, anon, authenticated;
create trigger ansokningar_regler before insert or update on public.ansokningar for each row execute function public.ansokan_regler();

-- ---------------------------------------------------------------- 2. Beskedet
-- Via Styrsam läggs beskedet i medlemmens ärende, så att medlemmen läser det med sin länk och får ett mejl om det.
-- Med e-post eller brev lämnar styrelsen det själv, och här sparas bara vad som lämnades, hur och när.
create function public.lamna_besked(p_ansokan uuid, p_text text, p_via text, p_avsluta boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.ansokningar; a public.arenden; jag uuid := public.min_person_id(); v_text text := btrim(coalesce(p_text, ''));
begin
  select * into s from public.ansokningar where id = p_ansokan for update;
  if not found or jag is null or s.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Ansökan finns inte' using errcode = '42501';
  end if;
  if s.status not in ('beviljad', 'nekad') then
    raise exception 'Skriv in styrelsens beslut först' using errcode = '22023';
  end if;
  if s.besked_lamnat is not null then
    raise exception 'Beskedet är redan lämnat' using errcode = '23505';
  end if;
  if length(v_text) not between 10 and 4000 then
    raise exception 'Skriv beskedet, högst 4 000 tecken' using errcode = '22023';
  end if;
  if p_via is null or p_via not in ('styrsam', 'epost', 'brev') then
    raise exception 'Välj hur beskedet når den som sökte' using errcode = '22023';
  end if;
  if s.arende_id is not null then select * into a from public.arenden where id = s.arende_id for update; end if;
  if p_via = 'styrsam' then
    if a.id is null or a.lank_hash is null then
      raise exception 'Den som sökte har ingen länk till ärendet. Lämna beskedet med e-post eller brev' using errcode = '22023';
    end if;
    if a.status = 'klart' then
      raise exception 'Ärendet är avslutat. Lämna beskedet med e-post eller brev' using errcode = '22023';
    end if;
  end if;
  update public.ansokningar set besked = v_text, besked_lamnat = now(), besked_via = p_via, besked_av = jag where id = s.id;
  if a.id is null or a.status = 'klart' then return; end if;
  -- Avslutas ärendet går mejlet om det först, och då skickas inte ett till för själva beskedet.
  update public.arenden
     set vantar_pa_svar = false,
         svar = coalesce(svar, v_text), svar_via = coalesce(svar_via, p_via),
         besvarad = coalesce(besvarad, now()), besvarad_av = coalesce(besvarad_av, jag),
         status = case when coalesce(p_avsluta, true) then 'klart' when status = 'nytt' then 'pagar' else status end
   where id = a.id;
  if p_via = 'styrsam' then
    insert into public.arende_meddelanden (forening_id, arende_id, fran, person_id, text) values (a.forening_id, a.id, 'styrelsen', jag, v_text);
  end if;
end $$;
revoke execute on function public.lamna_besked(uuid, text, text, boolean) from public, anon;
grant execute on function public.lamna_besked(uuid, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------- 3. Medlemmen ansöker i formuläret
-- Som förut, men ett ärende kan också vara en ansökan. Rubriken säger vilken.
create or replace function public.skicka_arende(
  p_nyckel text, p_lagenhet text, p_namn text, p_kategori text, p_meddelande text,
  p_kontakt text default null, p_avisera boolean default false
) returns table (kod text, lank text, mejlad boolean)
language plpgsql security definer set search_path = '' as $$
declare
  f uuid;
  m uuid;
  nytt uuid;
  namn_kat text;
  nyckel text := public.ny_arendenyckel();
  v_kontakt text := nullif(trim(coalesce(p_kontakt, '')), '');
  v_epost text;
  v_mejlad boolean := false;
begin
  if p_nyckel is null or length(p_nyckel) <> 32 then
    raise exception 'Formuläret hittades inte' using errcode = '22023';
  end if;
  select id into f from public.foreningar where formular_nyckel = p_nyckel and verifierad is not null;
  if not found then
    raise exception 'Formuläret hittades inte' using errcode = '22023';
  end if;
  if coalesce(length(trim(p_meddelande)), 0) = 0 or length(p_meddelande) > 4000
     or coalesce(length(trim(p_lagenhet)), 0) = 0 or length(p_lagenhet) > 20
     or coalesce(length(trim(p_namn)), 0) = 0 or length(p_namn) > 100
     or length(v_kontakt) > 200 then
    raise exception 'Fyll i lägenhet, namn och meddelande' using errcode = '22023';
  end if;
  namn_kat := case p_kategori when 'felanmalan' then 'Felanmälan' when 'fraga' then 'Fråga'
                              when 'storning' then 'Störning' when 'ovrigt' then 'Meddelande'
                              when 'andrahand' then 'Ansökan om andrahand' when 'renovering' then 'Ansökan om ombyggnad' end;
  if namn_kat is null then
    raise exception 'Okänd kategori' using errcode = '22023';
  end if;
  -- Skydd mot att någon fyller formuläret automatiskt. Taket följer föreningens storlek.
  if (select count(*) from public.arenden where forening_id = f and kanal = 'formular' and skapad > now() - interval '1 hour')
     >= public.formular_tak(f) then
    raise exception 'Formuläret tar emot många meddelanden just nu. Försök igen om en stund' using errcode = '54000';
  end if;
  if v_kontakt ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then
    v_epost := lower(v_kontakt);
  end if;

  select id into m from public.medlemmar where forening_id = f and lagenhet = trim(p_lagenhet) limit 1;
  insert into public.arenden (forening_id, rubrik, kategori, kanal, medlem_id, meddelande, avsandare_namn, avsandare_kontakt,
                              kalla, lank_hash, vantar_pa_svar, avisera_epost)
    values (f, namn_kat || ' från lägenhet ' || trim(p_lagenhet), p_kategori, 'formular', m, p_meddelande, trim(p_namn), v_kontakt,
            'formulär', public.arende_hash(nyckel), true, case when coalesce(p_avisera, false) then v_epost end)
    returning id into nytt;

  -- Ett kvitto med länken, högst tre om dagen till samma adress, så att formuläret inte kan användas för att skicka skräppost.
  if coalesce(p_avisera, false) and v_epost is not null
     and (select count(*) from public.arenden x where x.avisera_epost = v_epost and x.skapad > now() - interval '1 day') <= 3 then
    v_mejlad := public.arende_mejl(nytt, nyckel, 'mottaget');
    if v_mejlad then
      update public.arenden set aviserad = now() where id = nytt;
    end if;
  end if;
  -- mejlad säger bara att mejlet lämnades till e-posttjänsten, inte att det kom fram.
  return query select public.arende_kod(nytt), nyckel, v_mejlad;
end $$;

create function public.svensk_dag(d date) returns text
language sql immutable set search_path = '' as $$
  select extract(day from d)::int || ' ' || (array['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti',
    'september', 'oktober', 'november', 'december'])[extract(month from d)::int] || ' ' || extract(year from d)::int
$$;
revoke execute on function public.svensk_dag(date) from public, anon, authenticated;

-- Ansökan läggs både som ett ärende, så att medlemmen kan följa den med sin länk, och som en ansökan att pröva.
create function public.skicka_ansokan(
  p_nyckel text, p_lagenhet text, p_namn text, p_slag text, p_uppgifter jsonb,
  p_kontakt text default null, p_avisera boolean default false
) returns table (kod text, lank text, mejlad boolean)
language plpgsql security definer set search_path = '' as $$
declare
  u jsonb := coalesce(p_uppgifter, '{}');
  v_skal text := nullif(btrim(u ->> 'skal'), '');
  v_motpart text := nullif(btrim(u ->> 'motpart'), '');
  v_text text := nullif(btrim(u ->> 'beskrivning'), '');
  v_fran date; v_till date; v_delar text[] := '{}'; r record; a public.arenden; v_rader text[] := '{}'; v_typ text;
begin
  if p_slag is null or p_slag not in ('andrahand', 'ombyggnad') then
    raise exception 'Okänd ansökan' using errcode = '22023';
  end if;
  select f.typ into v_typ from public.foreningar f where f.formular_nyckel = p_nyckel and f.verifierad is not null;
  if v_typ is distinct from 'brf' then
    raise exception 'Formuläret hittades inte' using errcode = '22023';
  end if;
  if jsonb_typeof(u) <> 'object' or length(v_motpart) > 200 or length(v_text) > 3000 then
    raise exception 'Skriv kortare. Beskrivningen får vara högst 3 000 tecken' using errcode = '22023';
  end if;
  begin
    v_fran := nullif(u ->> 'fran', '')::date; v_till := nullif(u ->> 'till', '')::date;
  exception when others then
    raise exception 'Skriv datumen som år, månad och dag' using errcode = '22023';
  end;
  if v_fran is null then
    raise exception 'Skriv från vilken dag' using errcode = '22023';
  end if;
  if v_till < v_fran then
    raise exception 'Slutet kan inte ligga före början' using errcode = '22023';
  end if;
  if v_fran not between date '2000-01-01' and date '2100-01-01' or v_till > date '2100-01-01' then
    raise exception 'Kontrollera årtalet' using errcode = '22023';
  end if;
  if p_slag = 'andrahand' then
    if v_till is null then raise exception 'Skriv till vilken dag' using errcode = '22023'; end if;
    if v_skal is null or v_skal not in ('arbete', 'studier', 'provbo', 'utland', 'svarsald', 'annat') then
      raise exception 'Välj varför du vill hyra ut' using errcode = '22023';
    end if;
    if v_skal = 'annat' and v_text is null then
      raise exception 'Skriv varför du vill hyra ut' using errcode = '22023';
    end if;
    v_rader := array['Skäl: ' || case v_skal when 'arbete' then 'arbete på annan ort' when 'studier' then 'studier på annan ort'
        when 'provbo' then 'provbo tillsammans med någon' when 'utland' then 'längre vistelse utomlands'
        when 'svarsald' then 'lägenheten är svår att sälja' else 'annat, se nedan' end || '.',
      'Tid: ' || public.svensk_dag(v_fran) || ' till ' || public.svensk_dag(v_till) || '.',
      case when v_motpart is null then 'Det är inte klart än vem som ska hyra.' else 'Ska hyra: ' || v_motpart || '.' end];
  else
    if v_text is null then raise exception 'Beskriv vad du vill göra' using errcode = '22023'; end if;
    v_skal := null;
    if jsonb_typeof(u -> 'delar') = 'array' then
      select coalesce(array_agg(distinct x order by x), '{}') into v_delar from jsonb_array_elements_text(u -> 'delar') x;
      if not v_delar <@ array['barande', 'vatten', 'el', 'ventilation', 'planlosning', 'brand', 'golv']::text[] then
        raise exception 'Okänt val i ansökan' using errcode = '22023';
      end if;
    end if;
    v_rader := array['Berör: ' || case when cardinality(v_delar) = 0 then 'inget av det som formuläret frågar om' else (
        select string_agg(case x when 'barande' then 'en vägg ska bort' when 'vatten' then 'badrum, kök eller vatten' when 'el' then 'el'
          when 'ventilation' then 'ventilation' when 'planlosning' then 'ny rumsindelning' when 'brand' then 'lägenhetsdörr eller eldstad'
          else 'golv' end, ', ') from unnest(v_delar) x) end || '.',
      'Arbetet börjar ' || public.svensk_dag(v_fran) || case when v_till is null then '.' else ' och ska vara klart ' || public.svensk_dag(v_till) || '.' end,
      case when v_motpart is null then 'Det är inte klart än vem som gör arbetet.' else 'Gör arbetet: ' || v_motpart || '.' end];
  end if;

  select s.kod, s.lank, s.mejlad into r from public.skicka_arende(p_nyckel, p_lagenhet, p_namn,
    case p_slag when 'andrahand' then 'andrahand' else 'renovering' end,
    array_to_string(v_rader, E'\n') || coalesce(E'\n\n' || v_text, ''), p_kontakt, p_avisera) s;
  select * into a from public.arenden x where x.lank_hash = public.arende_hash(r.lank);
  insert into public.ansokningar (forening_id, slag, arende_id, lagenhet, sokande, kontakt, motpart, skal, delar, fran, till, beskrivning, skapad_av)
    values (a.forening_id, p_slag, a.id, btrim(p_lagenhet), btrim(p_namn), a.avsandare_kontakt, v_motpart, v_skal, v_delar, v_fran, v_till, v_text, null);
  return query select r.kod, r.lank, r.mejlad;
end $$;
revoke execute on function public.skicka_ansokan(text, text, text, text, jsonb, text, boolean) from public;
grant execute on function public.skicka_ansokan(text, text, text, text, jsonb, text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------- 4. Medlemmens sida
-- Beslutet syns för medlemmen först när styrelsen har lämnat beskedet. Dessförinnan står det bara att ansökan prövas.
create or replace function public.mitt_arende(p_nyckel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.arenden; fo public.foreningar;
begin
  a := public.arende_for_lank(p_nyckel);
  select * into fo from public.foreningar where id = a.forening_id;
  return jsonb_build_object(
    'kod', public.arende_kod(a.id),
    'forening', fo.namn,
    'samfallighet', fo.typ = 'samfallighet',
    'jour', fo.jour_telefon,
    'formular', fo.formular_nyckel,
    'kategori', a.kategori,
    'rubrik', a.rubrik,
    'skapad', a.skapad,
    'status', a.status,
    'avslutad', a.avslutad,
    'namn', a.avsandare_namn,
    'meddelande', a.meddelande,
    'epost', a.avisera_epost,
    'ansokan', (select jsonb_build_object('slag', s.slag,
                  'status', case when s.besked_lamnat is not null then s.status when s.status in ('kompletteras', 'aterkallad') then s.status else 'provas' end,
                  'fran', s.fran, 'till', s.till, 'beslutad', case when s.besked_lamnat is not null then s.beslut_datum end)
                from public.ansokningar s where s.arende_id = a.id),
    -- Ett svar som gick med e-post eller brev före den här sidan visas. Ett telefonsamtal visas bara som att styrelsen ringde.
    'tidigt_svar', case when a.svar is not null and a.svar_via in ('epost', 'brev')
                          and not exists (select 1 from public.arende_meddelanden x where x.arende_id = a.id and x.fran = 'styrelsen')
                        then jsonb_build_object('via', a.svar_via, 'text', a.svar, 'nar', a.besvarad)
                        when a.svar_via = 'telefon' then jsonb_build_object('via', 'telefon', 'nar', a.besvarad) end,
    'meddelanden', coalesce((select jsonb_agg(jsonb_build_object('fran', x.fran, 'text', x.text, 'skapad', x.skapad) order by x.skapad, x.id)
                             from public.arende_meddelanden x where x.arende_id = a.id), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------- 5. Hur länge ansökningarna sparas
-- Två år efter att uthyrningen skulle sluta, den nya medlemmen fick sitt beslut eller ansökan fick nej eller drogs tillbaka.
-- En beviljad ombyggnad sparas så länge föreningen finns i Styrsam, för nästa styrelse behöver veta vad som är ändrat i huset.
create function public.rensa_ansokningar() returns integer
language sql security definer set search_path = '' as $$
  with bort as (
    delete from public.ansokningar s
     where (s.status = 'beviljad' and s.slag = 'andrahand' and greatest(s.till, s.beslut_datum) < current_date - interval '2 years')
        or (s.status = 'beviljad' and s.slag = 'medlem' and s.beslut_datum < current_date - interval '2 years')
        or (s.status = 'nekad' and s.beslut_datum < current_date - interval '2 years')
        or (s.status = 'aterkallad' and s.andrad < now() - interval '2 years')
    returning 1
  )
  select count(*)::integer from bort
$$;
revoke execute on function public.rensa_ansokningar() from public, anon, authenticated;
grant execute on function public.rensa_ansokningar() to service_role;

do $outer$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('styrsam-rensa-ansokningar', '53 2 * * *', 'select public.rensa_ansokningar()');
    exception when others then
      raise notice 'Gallringen av ansökningar schemalades inte: %', sqlerrm;
    end;
  end if;
end $outer$;
