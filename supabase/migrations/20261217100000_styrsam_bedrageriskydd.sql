-- Styrsam: skydd mot bluffakturor och bedrägerier, efter Brås rapport om bostadsrättsföreningars utsatthet (mars 2026).
-- De vanligaste brotten är fakturabedrägerier och social manipulation via e-post. Ekobrottsmyndigheten beskriver också
-- fakturor för arbeten som aldrig har gjorts.
--
-- 1. Varje faktura säger vad den gäller: ett avtal, ett beslut eller vem i styrelsen som beställde. Vet ingen det,
--    spärras fakturan tills någon har svarat. En faktura för något som ingen har beställt ska inte betalas.
-- 2. Flera fakturor från samma leverantör inom 30 dagar som tillsammans är över attestgränsen kräver två attester,
--    så att en stor faktura inte kan delas upp i små.
-- 3. En faktura som styrelsen tror är falsk avvisas som misstänkt bedrägeri. Leverantören spärras, eller bara bankgirot
--    om det var ett okänt bankgiro i en känd leverantörs namn.
-- 4. När en annan ordinarie ledamot har bekräftat misstanken varnas bankgirot för alla föreningar i Styrsam. Bara
--    bankgironumret delas, aldrig vilken förening som larmade eller något om fakturan.

-- ---------------------------------------------------------------- 1. Vad fakturan gäller
-- Fakturan pekar på föreningens eget avtal eller beslut, aldrig en annan förenings.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'avtal_forening_id_id') then
    alter table public.avtal add constraint avtal_forening_id_id unique (forening_id, id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'beslut_forening_id_id') then
    alter table public.beslut add constraint beslut_forening_id_id unique (forening_id, id);
  end if;
end $$;
alter table public.fakturor
  add column grund text check (grund in ('avtal', 'beslut', 'bestallning', 'okand')),
  add column grund_avtal uuid,
  add column grund_beslut uuid,
  add column bestalld_av uuid references public.personer (id) on delete set null,
  add column sparr_typ text check (sparr_typ in ('ny_leverantor', 'nytt_bankgiro', 'varnat_bankgiro', 'blockerad', 'okand_grund')),
  add column misstankt boolean not null default false,
  add constraint fakturor_grund_avtal foreign key (forening_id, grund_avtal) references public.avtal (forening_id, id) on delete set null (grund_avtal),
  add constraint fakturor_grund_beslut foreign key (forening_id, grund_beslut) references public.beslut (forening_id, id) on delete set null (grund_beslut);
create index fakturor_bestalld_av on public.fakturor (bestalld_av);
create index fakturor_grund_avtal_i on public.fakturor (forening_id, grund_avtal);
create index fakturor_grund_beslut_i on public.fakturor (forening_id, grund_beslut);
-- Fakturor som redan fanns har spärrats för bankgirot.
update public.fakturor set sparr_typ = case when sparr_skal like 'Första fakturan%' then 'ny_leverantor' else 'nytt_bankgiro' end
 where status = 'sparrad' and sparr_typ is null;

-- ---------------------------------------------------------------- 3. Spärrade leverantörer
alter table public.leverantorer
  add column blockerad timestamptz,
  add column blockerad_av uuid references public.personer (id) on delete set null,
  add column blockerad_skal text check (blockerad_skal is null or length(blockerad_skal) <= 300);
create index leverantorer_blockerad_av on public.leverantorer (blockerad_av);

-- ---------------------------------------------------------------- 4. Varnade bankgiron, gemensamt för alla föreningar
-- Ingen förening, ingen person och ingen faktura. Läses bara av databasen när en faktura kommer in.
create table public.varnade_bankgiron (
  bankgiro text primary key check (bankgiro ~ '^[0-9]{3,4}-[0-9]{4}$'),
  forst_varnad date not null default current_date,
  senast_varnad date not null default current_date,
  antal_foreningar int not null default 1 check (antal_foreningar >= 1)
);
alter table public.varnade_bankgiron enable row level security;
revoke all on public.varnade_bankgiron from anon, authenticated;

-- Föreningens egen rapport. Den bekräftas av en annan ordinarie ledamot innan bankgirot varnas för andra.
create table public.bedrageri_rapporter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  faktura_id uuid not null,
  bankgiro text not null,
  rapporterad_av uuid references public.personer (id) on delete set null,
  rapporterad timestamptz not null default now(),
  bekraftad_av uuid references public.personer (id) on delete set null,
  bekraftad timestamptz,
  unique (forening_id, faktura_id),
  foreign key (forening_id, faktura_id) references public.fakturor (forening_id, id) on delete cascade
);
create index bedrageri_rapporter_forening on public.bedrageri_rapporter (forening_id);
create index bedrageri_rapporter_av on public.bedrageri_rapporter (rapporterad_av);
create index bedrageri_rapporter_bekraftad_av on public.bedrageri_rapporter (bekraftad_av);
alter table public.bedrageri_rapporter enable row level security;
create policy bedrageri_rapporter_las on public.bedrageri_rapporter for select to authenticated
  using (forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.bedrageri_rapporter from anon, authenticated;

-- ---------------------------------------------------------------- Granskningen av en ny faktura
-- Ordningen: spärrad leverantör, varnat bankgiro, ny leverantör eller nytt bankgiro, och sist okänd grund.
create or replace function public.granska_ny_faktura() returns trigger
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer;
begin
  select * into l from public.leverantorer x where x.forening_id = new.forening_id and x.id = new.leverantor_id;
  new.bankgiro_bekraftat_av := null;
  new.misstankt := false;
  new.status := 'att_attestera'; new.sparr_skal := null; new.sparr_typ := null;
  if l.blockerad is not null then
    new.status := 'sparrad'; new.sparr_typ := 'blockerad';
    new.sparr_skal := 'Styrelsen har spärrat leverantören som misstänkt bedrägeri. Betala inte. Bestrid fakturan skriftligen.';
  elsif exists (select 1 from public.varnade_bankgiron v where v.bankgiro = new.bankgiro) then
    new.status := 'sparrad'; new.sparr_typ := 'varnat_bankgiro';
    new.sparr_skal := format('Bankgirot %s har stoppats som misstänkt bedrägeri i en annan förening i Styrsam. Ring leverantören på numret i avtalet, inte numret på fakturan.', new.bankgiro);
  elsif l.bankgiro is null then
    new.status := 'sparrad'; new.sparr_typ := 'ny_leverantor';
    new.sparr_skal := 'Första fakturan från leverantören. Ring numret i avtalet och kontrollera bankgirot.';
  elsif l.bankgiro <> new.bankgiro then
    new.status := 'sparrad'; new.sparr_typ := 'nytt_bankgiro';
    new.sparr_skal := format('Bankgirot %s skiljer sig från det kända %s. Ring numret i avtalet, inte numret på fakturan.', new.bankgiro, l.bankgiro);
  elsif new.grund = 'okand' then
    new.status := 'sparrad'; new.sparr_typ := 'okand_grund';
    new.sparr_skal := 'Ingen i styrelsen har sagt vad fakturan gäller. Betala inte för något som ingen har beställt.';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- Att lägga in en faktura, med vad den gäller
drop function public.lagg_in_faktura(uuid, text, text, text, numeric, text, date, text, text);
create function public.lagg_in_faktura(p_forening uuid, p_leverantor text, p_orgnr text, p_fakturanummer text,
  p_belopp numeric, p_bankgiro text, p_forfaller date, p_underlag text, p_ocr text default null,
  p_grund text default null, p_avtal uuid default null, p_beslut uuid default null, p_bestallare uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_namn text := trim(coalesce(p_leverantor, ''));
  v_org text := nullif(trim(coalesce(p_orgnr, '')), '');
  v_nummer text := trim(coalesce(p_fakturanummer, ''));
  v_bg text := trim(coalesce(p_bankgiro, ''));
  v_ocr text := nullif(trim(coalesce(p_ocr, '')), '');
  lev uuid;
  ny uuid;
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen kan lägga in fakturor' using errcode = '42501';
  end if;
  if length(v_namn) < 2 or length(v_namn) > 200 then
    raise exception 'Skriv leverantörens namn' using errcode = '22023';
  end if;
  if v_org is not null and v_org !~ '^[0-9]{6}-[0-9]{4}$' then
    raise exception 'Skriv organisationsnumret med tio siffror, till exempel 556600-0001' using errcode = '22023';
  end if;
  if length(v_nummer) < 1 or length(v_nummer) > 60 then
    raise exception 'Skriv fakturanumret' using errcode = '22023';
  end if;
  if p_belopp is null or p_belopp <= 0 or p_belopp >= 100000000 then
    raise exception 'Skriv beloppet att betala' using errcode = '22023';
  end if;
  if v_bg !~ '^[0-9]{3,4}-[0-9]{4}$' then
    raise exception 'Skriv bankgirot med bindestreck, till exempel 5512-0937' using errcode = '22023';
  end if;
  if p_forfaller is null or p_forfaller < current_date - 365 or p_forfaller > current_date + 365 then
    raise exception 'Skriv dagen fakturan förfaller' using errcode = '22023';
  end if;
  if v_ocr is not null and (length(v_ocr) > 60 or v_ocr ~ '[[:cntrl:]]') then
    raise exception 'OCR-numret eller meddelandet får vara högst 60 tecken' using errcode = '22023';
  end if;
  if p_underlag is not null and (length(p_underlag) > 300 or p_underlag not like p_forening::text || '/%') then
    raise exception 'Bilden på fakturan hittades inte' using errcode = '22023';
  end if;
  perform public.prova_grund(p_forening, p_grund, p_avtal, p_beslut, p_bestallare);

  select l.id into lev from public.leverantorer l
   where l.forening_id = p_forening and v_org is not null and l.orgnr = v_org limit 1;
  if lev is null then
    select l.id into lev from public.leverantorer l
     where l.forening_id = p_forening and lower(l.namn) = lower(v_namn) and (v_org is null or l.orgnr is null)
     order by l.orgnr nulls last limit 1;
  end if;
  if lev is null then
    insert into public.leverantorer (forening_id, namn, orgnr) values (p_forening, v_namn, v_org) returning id into lev;
  end if;

  begin
    insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, underlag, inlagd_av, ocr,
                                 grund, grund_avtal, grund_beslut, bestalld_av)
    values (p_forening, lev, v_nummer, round(p_belopp, 2), v_bg, p_forfaller, p_underlag, public.min_person_id(), v_ocr,
            p_grund, case when p_grund = 'avtal' then p_avtal end, case when p_grund = 'beslut' then p_beslut end,
            case when p_grund = 'bestallning' then p_bestallare end)
    returning id into ny;
  exception when unique_violation then
    raise exception 'Fakturan % från % finns redan i Styrsam', v_nummer, v_namn using errcode = '23505';
  end;
  return ny;
end $$;
revoke execute on function public.lagg_in_faktura(uuid, text, text, text, numeric, text, date, text, text, text, uuid, uuid, uuid) from public, anon;
grant execute on function public.lagg_in_faktura(uuid, text, text, text, numeric, text, date, text, text, text, uuid, uuid, uuid) to authenticated;

-- Grunden måste höra till föreningen: ett eget avtal, ett eget beslut eller någon som sitter i styrelsen.
create function public.prova_grund(p_forening uuid, p_grund text, p_avtal uuid, p_beslut uuid, p_bestallare uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  -- Utan svar sparas fakturan som den är. Appen frågar alltid, och kontrollrapporten visar fakturor som saknar svar.
  if p_grund is null then
    return;
  end if;
  if p_grund not in ('avtal', 'beslut', 'bestallning', 'okand') then
    raise exception 'Okänt svar om vad fakturan gäller' using errcode = '22023';
  end if;
  if p_grund = 'avtal' and not exists (select 1 from public.avtal a where a.id = p_avtal and a.forening_id = p_forening) then
    raise exception 'Välj vilket avtal fakturan gäller' using errcode = '22023';
  end if;
  if p_grund = 'beslut' and not exists (select 1 from public.beslut b where b.id = p_beslut and b.forening_id = p_forening) then
    raise exception 'Välj vilket beslut fakturan gäller' using errcode = '22023';
  end if;
  if p_grund = 'bestallning' and not exists (
      select 1 from public.roller r where r.forening_id = p_forening and r.person_id = p_bestallare
        and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
        and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)) then
    raise exception 'Välj vem i styrelsen som beställde' using errcode = '22023';
  end if;
end $$;
revoke execute on function public.prova_grund(uuid, text, uuid, uuid, uuid) from public, anon, authenticated;

-- Någon i styrelsen svarar på vad en faktura gäller. Var det det enda som saknades släpps fakturan till attest.
create function public.ange_grund(p_faktura uuid, p_grund text, p_avtal uuid default null, p_beslut uuid default null, p_bestallare uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor;
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or f.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status not in ('sparrad', 'att_attestera') then
    raise exception 'Fakturan är redan %', case f.status when 'attesterad' then 'attesterad' else 'avvisad' end using errcode = '22023';
  end if;
  if p_grund is null or p_grund = 'okand' then
    raise exception 'Välj ett avtal, ett beslut eller vem som beställde' using errcode = '22023';
  end if;
  perform public.prova_grund(f.forening_id, p_grund, p_avtal, p_beslut, p_bestallare);
  update public.fakturor
     set grund = p_grund,
         grund_avtal = case when p_grund = 'avtal' then p_avtal end,
         grund_beslut = case when p_grund = 'beslut' then p_beslut end,
         bestalld_av = case when p_grund = 'bestallning' then p_bestallare end,
         status = case when f.sparr_typ = 'okand_grund' then 'att_attestera' else f.status end,
         sparr_typ = case when f.sparr_typ = 'okand_grund' then null else f.sparr_typ end,
         sparr_skal = case when f.sparr_typ = 'okand_grund' then null else f.sparr_skal end
   where id = p_faktura;
end $$;
revoke execute on function public.ange_grund(uuid, text, uuid, uuid, uuid) from public, anon;
grant execute on function public.ange_grund(uuid, text, uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- Samtalet släpper bara en spärr för bankgirot
create or replace function public.bekrafta_bankgiro(p_faktura uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; l public.leverantorer; jag uuid := public.min_person_id();
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or f.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status <> 'sparrad' then
    raise exception 'Fakturan är inte spärrad' using errcode = '22023';
  end if;
  if f.sparr_typ = 'blockerad' then
    raise exception 'Leverantören är spärrad som misstänkt bedrägeri. Häv spärren under Leverantörer om det var fel.' using errcode = '42501';
  end if;
  if f.sparr_typ = 'okand_grund' then
    raise exception 'Fakturan väntar på att någon säger vad den gäller, inte på ett samtal' using errcode = '22023';
  end if;
  if jag is null then
    raise exception 'Logga in igen' using errcode = '42501';
  end if;
  if f.inlagd_av is not null and f.inlagd_av = jag then
    raise exception 'Du lade in fakturan själv. En annan ledamot ringer och bekräftar bankgirot.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.leverantorskontroller k
                 where k.forening_id = f.forening_id and k.leverantor_id = f.leverantor_id
                   and k.typ = 'ringd_pa_avtalets_nummer' and k.resultat = 'stammer' and k.kontrollerad >= f.inkom and k.kontrollerad <= now()) then
    raise exception 'Ring leverantören på avtalets nummer och spara samtalet innan bankgirot bekräftas' using errcode = '42501';
  end if;
  select * into l from public.leverantorer where forening_id = f.forening_id and id = f.leverantor_id for update;
  if l.foreslaget_bankgiro = f.bankgiro and l.foreslaget_av is not null and l.foreslaget_av <> jag then
    update public.leverantorer x
       set bankgiro = f.bankgiro,
           bankgiro_historik = x.bankgiro_historik || jsonb_build_array(jsonb_build_object(
             'bankgiro', f.bankgiro, 'fran', current_date, 'tidigare', l.bankgiro,
             'inlagt_av', l.foreslaget_av, 'kontrollerad_av', jag, 'satt', 'samtal_och_godkant')),
           foreslaget_bankgiro = null, foreslaget_av = null, foreslaget_nar = null
     where x.id = l.id;
  elsif l.bankgiro is distinct from f.bankgiro then
    update public.leverantorer
       set foreslaget_bankgiro = f.bankgiro, foreslaget_av = jag, foreslaget_nar = now()
     where id = l.id;
  end if;
  -- Saknas fortfarande svaret på vad fakturan gäller väntar den på det.
  if f.grund = 'okand' then
    update public.fakturor set sparr_typ = 'okand_grund', bankgiro_bekraftat_av = jag,
           sparr_skal = 'Bankgirot stämmer, men ingen i styrelsen har sagt vad fakturan gäller. Betala inte för något som ingen har beställt.'
     where id = p_faktura;
  else
    update public.fakturor set status = 'att_attestera', sparr_skal = null, sparr_typ = null, bankgiro_bekraftat_av = jag where id = p_faktura;
  end if;
end $$;

-- När en annan ledamot godkänner ett bankgiro släpps bara de spärrade fakturor som väntade på bankgirot.
create or replace function public.godkann_leverantor(p_leverantor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer; jag uuid := public.min_person_id();
begin
  select * into l from public.leverantorer where id = p_leverantor for update;
  if not found or jag is null or l.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Leverantören finns inte' using errcode = '42501';
  end if;
  if l.blockerad is not null then
    raise exception 'Leverantören är spärrad som misstänkt bedrägeri' using errcode = '42501';
  end if;
  if l.foreslaget_bankgiro is null then
    raise exception 'Det finns inget bankgiro att godkänna' using errcode = '22023';
  end if;
  if not public.far_attestera(l.forening_id) then
    raise exception 'Bara ledamöter som får attestera kan godkänna ett bankgiro' using errcode = '42501';
  end if;
  if l.foreslaget_av is null then
    raise exception 'Det går inte att se vem som lade in bankgirot. Lägg in leverantören igen.' using errcode = '42501';
  end if;
  if l.foreslaget_av = jag then
    raise exception 'Du lade in bankgirot själv. En annan ledamot godkänner det.' using errcode = '42501';
  end if;
  update public.leverantorer x
     set bankgiro = l.foreslaget_bankgiro,
         bankgiro_historik = x.bankgiro_historik || jsonb_build_array(jsonb_build_object(
           'bankgiro', l.foreslaget_bankgiro, 'fran', current_date, 'tidigare', l.bankgiro,
           'inlagt_av', l.foreslaget_av, 'kontrollerad_av', jag,
           'satt', case when l.bankgiro is null then 'godkant_av_tva' else 'samtal_och_godkant' end)),
         foreslaget_bankgiro = null, foreslaget_av = null, foreslaget_nar = null
   where x.id = l.id;
  update public.fakturor
     set status = case when grund = 'okand' then 'sparrad' else 'att_attestera' end,
         sparr_typ = case when grund = 'okand' then 'okand_grund' end,
         sparr_skal = case when grund = 'okand' then 'Bankgirot stämmer, men ingen i styrelsen har sagt vad fakturan gäller. Betala inte för något som ingen har beställt.' end,
         bankgiro_bekraftat_av = jag
   where forening_id = l.forening_id and leverantor_id = l.id and status = 'sparrad'
     and sparr_typ in ('ny_leverantor', 'nytt_bankgiro') and bankgiro = l.foreslaget_bankgiro;
  update public.fakturor
     set sparr_typ = 'nytt_bankgiro',
         sparr_skal = format('Bankgirot %s skiljer sig från det kända %s. Ring numret i avtalet, inte numret på fakturan.', bankgiro, l.foreslaget_bankgiro)
   where forening_id = l.forening_id and leverantor_id = l.id and status = 'sparrad'
     and sparr_typ in ('ny_leverantor', 'nytt_bankgiro');
end $$;

-- ---------------------------------------------------------------- 2. Uppdelade fakturor kräver två attester
create or replace function public.rakna_attester() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; grans numeric; kravs int; antal int; summa numeric;
begin
  select * into f from public.fakturor where id = new.faktura_id;
  grans := coalesce((select a.grans from public.attestordning a where a.forening_id = f.forening_id), 25000);
  -- En stor faktura som delas upp blir flera fakturor strax under gränsen. Samma leverantörs fakturor inom 30 dagar
  -- som var och en är minst 40 procent av gränsen räknas därför ihop. Små löpande fakturor och fakturor enligt
  -- ett avtal räknas inte, eftersom månadsavgifter och småjobb kommer så.
  summa := 0;
  if f.grund is distinct from 'avtal' and f.belopp <= grans and f.belopp >= grans * 0.4 then
    select coalesce(sum(x.belopp), 0) into summa from public.fakturor x
     where x.forening_id = f.forening_id and x.leverantor_id = f.leverantor_id and x.status in ('att_attestera', 'attesterad')
       and x.belopp <= grans and x.belopp >= grans * 0.4 and x.grund is distinct from 'avtal'
       and x.inkom between f.inkom - interval '30 days' and f.inkom + interval '30 days';
  end if;
  kravs := case when f.belopp > grans or summa > grans or f.bankgiro_bekraftat_av is not null then 2 else 1 end;
  select count(*) into antal from public.attester where faktura_id = f.id;
  if antal >= kravs then
    update public.fakturor set status = 'attesterad' where id = f.id;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- 3. Misstänkt bedrägeri
-- Fakturan avvisas och rapporteras. Leverantören spärras, utom när ett okänt bankgiro används i en känd
-- leverantörs namn: då är leverantören inte skyldig, och det är bankgirot som rapporteras.
create function public.misstankt_bedrageri(p_faktura uuid, p_skal text) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; l public.leverantorer; jag uuid := public.min_person_id(); o text := btrim(coalesce(p_skal, ''));
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or jag is null or f.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status not in ('sparrad', 'att_attestera') then
    raise exception 'Fakturan är redan %', case f.status when 'attesterad' then 'attesterad' else 'avvisad' end using errcode = '22023';
  end if;
  if length(o) < 3 then
    raise exception 'Skriv varför ni tror att fakturan är falsk' using errcode = '22023';
  end if;
  select * into l from public.leverantorer where forening_id = f.forening_id and id = f.leverantor_id for update;
  update public.fakturor
     set status = 'avvisad', misstankt = true, avvisad_av = jag, avvisad_nar = now(), avvisad_orsak = left('Misstänkt bedrägeri: ' || o, 300)
   where id = p_faktura;
  if l.bankgiro is null or l.bankgiro = f.bankgiro then
    update public.leverantorer set blockerad = now(), blockerad_av = jag, blockerad_skal = left(o, 300),
           foreslaget_bankgiro = null, foreslaget_av = null, foreslaget_nar = null
     where id = l.id;
    update public.fakturor set sparr_typ = 'blockerad',
           sparr_skal = 'Styrelsen har spärrat leverantören som misstänkt bedrägeri. Betala inte. Bestrid fakturan skriftligen.'
     where forening_id = f.forening_id and leverantor_id = l.id and status = 'sparrad';
    update public.fakturor set status = 'sparrad', sparr_typ = 'blockerad',
           sparr_skal = 'Styrelsen har spärrat leverantören som misstänkt bedrägeri. Betala inte. Bestrid fakturan skriftligen.'
     where forening_id = f.forening_id and leverantor_id = l.id and status = 'att_attestera';
  elsif l.foreslaget_bankgiro = f.bankgiro then
    update public.leverantorer set foreslaget_bankgiro = null, foreslaget_av = null, foreslaget_nar = null where id = l.id;
  end if;
  insert into public.bedrageri_rapporter (forening_id, faktura_id, bankgiro, rapporterad_av)
  values (f.forening_id, f.id, f.bankgiro, jag) on conflict (forening_id, faktura_id) do nothing;
end $$;
revoke execute on function public.misstankt_bedrageri(uuid, text) from public, anon;
grant execute on function public.misstankt_bedrageri(uuid, text) to authenticated;

-- En annan ordinarie ledamot bekräftar. Då varnas bankgirot för alla föreningar, utan att föreningen syns.
create function public.bekrafta_bedrageri(p_rapport uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.bedrageri_rapporter; jag uuid := public.min_person_id();
begin
  select * into r from public.bedrageri_rapporter where id = p_rapport for update;
  if not found or jag is null or r.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Rapporten finns inte' using errcode = '42501';
  end if;
  if r.bekraftad is not null then
    raise exception 'Rapporten är redan bekräftad' using errcode = '22023';
  end if;
  if not public.ar_ordinarie(r.forening_id) then
    raise exception 'Bara ordinarie ledamöter bekräftar en misstanke om bedrägeri' using errcode = '42501';
  end if;
  if r.rapporterad_av = jag then
    raise exception 'Du rapporterade fakturan själv. En annan ordinarie ledamot bekräftar.' using errcode = '42501';
  end if;
  update public.bedrageri_rapporter set bekraftad = now(), bekraftad_av = jag where id = r.id;
  insert into public.varnade_bankgiron (bankgiro) values (r.bankgiro)
  on conflict (bankgiro) do update
    set senast_varnad = current_date,
        antal_foreningar = (select count(distinct x.forening_id) from public.bedrageri_rapporter x
                             where x.bankgiro = excluded.bankgiro and x.bekraftad is not null);
end $$;
revoke execute on function public.bekrafta_bedrageri(uuid) from public, anon;
grant execute on function public.bekrafta_bedrageri(uuid) to authenticated;

-- Spärren av en leverantör hävs av en annan ordinarie ledamot än den som spärrade. Ett varnat bankgiro
-- ligger kvar för andra föreningar tills Styrsam har tagit bort det.
create function public.hav_blockering(p_leverantor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer; jag uuid := public.min_person_id();
begin
  select * into l from public.leverantorer where id = p_leverantor for update;
  if not found or jag is null or l.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Leverantören finns inte' using errcode = '42501';
  end if;
  if l.blockerad is null then
    raise exception 'Leverantören är inte spärrad' using errcode = '22023';
  end if;
  if not public.ar_ordinarie(l.forening_id) then
    raise exception 'Bara ordinarie ledamöter häver en spärr' using errcode = '42501';
  end if;
  if l.blockerad_av = jag then
    raise exception 'Du spärrade leverantören själv. En annan ordinarie ledamot häver spärren.' using errcode = '42501';
  end if;
  update public.leverantorer set blockerad = null, blockerad_av = null, blockerad_skal = null where id = l.id;
  update public.fakturor
     set sparr_typ = case when l.bankgiro is null then 'ny_leverantor' else 'nytt_bankgiro' end,
         sparr_skal = case when l.bankgiro is null then 'Första fakturan från leverantören. Ring numret i avtalet och kontrollera bankgirot.'
                           else format('Bankgirot %s skiljer sig från det kända %s. Ring numret i avtalet, inte numret på fakturan.', bankgiro, l.bankgiro) end
   where forening_id = l.forening_id and leverantor_id = l.id and status = 'sparrad' and sparr_typ = 'blockerad'
     and (l.bankgiro is null or bankgiro <> l.bankgiro);
  update public.fakturor
     set status = case when grund = 'okand' then 'sparrad' else 'att_attestera' end,
         sparr_typ = case when grund = 'okand' then 'okand_grund' end,
         sparr_skal = case when grund = 'okand' then 'Ingen i styrelsen har sagt vad fakturan gäller. Betala inte för något som ingen har beställt.' end
   where forening_id = l.forening_id and leverantor_id = l.id and status = 'sparrad' and sparr_typ = 'blockerad'
     and l.bankgiro is not null and bankgiro = l.bankgiro;
end $$;
revoke execute on function public.hav_blockering(uuid) from public, anon;
grant execute on function public.hav_blockering(uuid) to authenticated;
