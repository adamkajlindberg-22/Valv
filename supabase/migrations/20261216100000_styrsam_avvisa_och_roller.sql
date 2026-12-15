-- Styrsam: fakturor som avvisas, ett andra ja för ändrade bankgiron, vem som ringde, och tydligare roller.
--
-- 1. En faktura som är fel (fel belopp, fel leverantör, inte vår) avvisas med ett skäl. Den som lade in den
--    eller en ledamot som får attestera gör det. En felaktigt inlagd faktura rättas genom att avvisas och läggas in igen.
-- 2. Ett samtal till leverantören släpper fakturan, men leverantörens kända bankgiro byts först när en annan
--    ledamot som får attestera har sagt ja. Annars räcker ett enda samtal för att ändra bankgirot för gott.
-- 3. Samtalet sparar vem som ringde.
-- 4. Suppleanter läser och lägger in, men det som är svårt att ta tillbaka görs av ordinarie ledamöter:
--    radera dokument, byta formulärets länk, ändra jour, förvaltare och vem som betalar, och bocka av beslut.
-- 5. Den som är ansvarig för ett beslut sitter i styrelsen, inte revisorn.

-- ---------------------------------------------------------------- 1. Avvisa en faktura
alter table public.fakturor
  add column avvisad_av uuid references public.personer (id) on delete set null,
  add column avvisad_nar timestamptz,
  add column avvisad_orsak text check (avvisad_orsak is null or length(avvisad_orsak) between 3 and 300);
create index fakturor_avvisad_av on public.fakturor (avvisad_av);

create function public.avvisa_faktura(p_faktura uuid, p_orsak text) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; jag uuid := public.min_person_id(); o text := btrim(coalesce(p_orsak, ''));
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or jag is null or f.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status not in ('sparrad', 'att_attestera') then
    raise exception 'Fakturan är redan %', case f.status when 'attesterad' then 'attesterad' else 'avvisad' end using errcode = '22023';
  end if;
  if not (f.inlagd_av = jag or public.far_attestera(f.forening_id)) then
    raise exception 'Bara den som lade in fakturan eller en ledamot som attesterar kan avvisa den' using errcode = '42501';
  end if;
  if length(o) < 3 then
    raise exception 'Skriv varför fakturan avvisas' using errcode = '22023';
  end if;
  update public.fakturor
     set status = 'avvisad', avvisad_av = jag, avvisad_nar = now(), avvisad_orsak = left(o, 300)
   where id = p_faktura;
end $$;
revoke execute on function public.avvisa_faktura(uuid, text) from public, anon;
grant execute on function public.avvisa_faktura(uuid, text) to authenticated;

-- ---------------------------------------------------------------- 3. Vem som ringde
alter table public.leverantorskontroller add column kontrollerad_av uuid references public.personer (id) on delete set null;
create index leverantorskontroller_av on public.leverantorskontroller (kontrollerad_av);

create function public.satt_kontrollerad_av() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Den inloggade är alltid den som kontrollerade. Utan inloggning (vi som lägger upp) får fältet stå som det står.
  if auth.uid() is not null then
    new.kontrollerad_av := public.min_person_id();
  end if;
  return new;
end $$;
create trigger leverantorskontroller_av before insert on public.leverantorskontroller
  for each row execute function public.satt_kontrollerad_av();

-- ---------------------------------------------------------------- 2. Samtalet släpper fakturan, en andra ledamot byter bankgirot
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
    -- Någon annan har redan föreslagit samma bankgiro. Två personer är överens, så det blir det kända.
    update public.leverantorer x
       set bankgiro = f.bankgiro,
           bankgiro_historik = x.bankgiro_historik || jsonb_build_array(jsonb_build_object(
             'bankgiro', f.bankgiro, 'fran', current_date, 'tidigare', l.bankgiro,
             'inlagt_av', l.foreslaget_av, 'kontrollerad_av', jag, 'satt', 'samtal_och_godkant')),
           foreslaget_bankgiro = null, foreslaget_av = null, foreslaget_nar = null
     where x.id = l.id;
  elsif l.bankgiro is distinct from f.bankgiro then
    -- Bankgirot väntar på en andra ledamot. Den här fakturan släpps redan nu, med två attester.
    update public.leverantorer
       set foreslaget_bankgiro = f.bankgiro, foreslaget_av = jag, foreslaget_nar = now()
     where id = l.id;
  end if;
  update public.fakturor set status = 'att_attestera', sparr_skal = null, bankgiro_bekraftat_av = jag where id = p_faktura;
end $$;

create or replace function public.godkann_leverantor(p_leverantor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer; jag uuid := public.min_person_id();
begin
  select * into l from public.leverantorer where id = p_leverantor for update;
  if not found or jag is null or l.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Leverantören finns inte' using errcode = '42501';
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
  -- Spärrade fakturor till det godkända bankgirot släpps. De kräver två attester.
  update public.fakturor
     set status = 'att_attestera', sparr_skal = null, bankgiro_bekraftat_av = jag
   where forening_id = l.forening_id and leverantor_id = l.id and status = 'sparrad' and bankgiro = l.foreslaget_bankgiro;
  update public.fakturor
     set sparr_skal = format('Bankgirot %s skiljer sig från det kända %s. Ring numret i avtalet, inte numret på fakturan.', bankgiro, l.foreslaget_bankgiro)
   where forening_id = l.forening_id and leverantor_id = l.id and status = 'sparrad';
end $$;

-- ---------------------------------------------------------------- 4. Det som är svårt att ta tillbaka görs av ordinarie ledamöter
create or replace function public.radera_dokument(p_dokument uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.dokument; jag uuid := public.min_person_id();
begin
  select * into d from public.dokument where id = p_dokument for update;
  if not found or d.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Dokumentet finns inte' using errcode = '42501';
  end if;
  if d.borttagen is null then
    raise exception 'Lägg dokumentet i papperskorgen först' using errcode = '22023';
  end if;
  if jag is null then
    raise exception 'Logga in igen' using errcode = '42501';
  end if;
  if not public.ar_ordinarie(d.forening_id) then
    raise exception 'Bara ordinarie ledamöter kan radera ett dokument för gott' using errcode = '42501';
  end if;
  if d.radering_begard_av is null or d.radering_begard < now() - interval '30 days' then
    update public.dokument set radering_begard = now(), radering_begard_av = jag where id = p_dokument;
    return 'begard';
  end if;
  if d.radering_begard_av = jag then
    raise exception 'Du har redan bett om att radera dokumentet. En annan i styrelsen måste också säga ja.' using errcode = '42501';
  end if;
  delete from public.avtal where forening_id = d.forening_id and dokument_id = d.id;
  delete from public.dokument where id = d.id;
  return d.filvag;
end $$;

create or replace function public.ny_formularnyckel(p_forening uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ny text := replace(gen_random_uuid()::text, '-', '');
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) or not public.ar_ordinarie(p_forening) then
    raise exception 'Bara ordinarie ledamöter kan byta formulärets länk' using errcode = '42501';
  end if;
  update public.foreningar set formular_nyckel = ny where id = p_forening;
  return ny;
end $$;

create function public.las_foreningens_kontakt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null
     and (new.jour_telefon, new.forvaltare, new.betalar_sjalv) is distinct from (old.jour_telefon, old.forvaltare, old.betalar_sjalv)
     and not public.ar_ordinarie(new.id) then
    raise exception 'Bara ordinarie ledamöter ändrar jour, förvaltare och vem som betalar' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger foreningar_kontakt before update on public.foreningar
  for each row execute function public.las_foreningens_kontakt();

-- ---------------------------------------------------------------- 5. Beslut: ansvarig sitter i styrelsen, och bara den eller en ordinarie bockar av
create function public.prova_beslut() returns trigger
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id();
begin
  if new.ansvarig_person_id is not null
     and (tg_op = 'INSERT' or new.ansvarig_person_id is distinct from old.ansvarig_person_id)
     and not exists (select 1 from public.roller r
                     where r.forening_id = new.forening_id and r.person_id = new.ansvarig_person_id
                       and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
                       and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)) then
    raise exception 'Den som är ansvarig för ett beslut måste sitta i styrelsen' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and auth.uid() is not null
     and new.status is distinct from old.status and new.status in ('genomfort', 'avbrutet')
     and not (public.ar_ordinarie(new.forening_id) or old.ansvarig_person_id = jag) then
    raise exception 'Bara den ansvarige eller en ordinarie ledamot bockar av ett beslut' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger beslut_prova before insert or update on public.beslut
  for each row execute function public.prova_beslut();

revoke execute on function public.satt_kontrollerad_av(), public.las_foreningens_kontakt(), public.prova_beslut() from public, anon, authenticated;

-- ---------------------------------------------------------------- 6. Formuläret säger om styrelsen kan svara via Styrsam
-- I läsläget efter respiten läser styrelsen fortfarande, men kan inte svara här. Då lovar formuläret inget svar.
drop function public.formular_info(text);
create function public.formular_info(p_nyckel text)
returns table (namn text, typ text, jour_telefon text, svarar boolean)
language sql stable security definer set search_path = '' as $$
  select f.namn, f.typ, f.jour_telefon,
         coalesce(public.abonnemang_lage(f.id), 'prov') not in ('slut', 'last') or coalesce(public.respit_till(f.id) >= current_date, false)
  from public.foreningar f
  where p_nyckel is not null and length(p_nyckel) = 32 and f.formular_nyckel = p_nyckel and f.verifierad is not null
$$;
revoke execute on function public.formular_info(text) from public;
grant execute on function public.formular_info(text) to anon, authenticated;

-- ---------------------------------------------------------------- 7. Årets uppgifter: varje månad och varje kvartal
-- Avstämningen av bankkontot görs varje månad och genomgången mot budgeten varje kvartal.
alter table public.arshjul drop constraint arshjul_upprepning_check;
alter table public.arshjul add constraint arshjul_upprepning_check
  check (upprepning in ('ingen', 'manadsvis', 'kvartalsvis', 'arligen', 'vart_tredje_ar', 'vart_sjatte_ar', 'vart_tionde_ar'));

create or replace function public.arshjul_klart(p_uppgift uuid) returns date
language plpgsql security definer set search_path = '' as $$
declare
  u public.arshjul; jag uuid := public.min_person_id();
  idag date := (now() at time zone 'Europe/Stockholm')::date;
  man int; nasta date;
begin
  select * into u from public.arshjul where id = p_uppgift for update;
  if not found or jag is null or u.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Uppgiften finns inte' using errcode = '42501';
  end if;
  if u.avslutad then
    raise exception 'Uppgiften är redan klar' using errcode = '22023';
  end if;
  man := case u.upprepning when 'manadsvis' then 1 when 'kvartalsvis' then 3 when 'arligen' then 12
           when 'vart_tredje_ar' then 36 when 'vart_sjatte_ar' then 72 when 'vart_tionde_ar' then 120 end;
  if man is null then
    update public.arshjul set avslutad = true, senast_klar = idag, klar_av = jag where id = u.id;
    return null;
  end if;
  nasta := (u.datum + make_interval(months => man))::date;
  while nasta <= idag loop
    nasta := (nasta + make_interval(months => man))::date;
  end loop;
  update public.arshjul set datum = nasta, senast_klar = idag, klar_av = jag where id = u.id;
  return nasta;
end $$;

-- ---------------------------------------------------------------- 8. Stämman
-- Ett möte av typen stämma med en rad i stammor. Kallelsetiden enligt stadgarna sparas, så att fristerna kan räknas.
alter table public.stammor
  add column kallelse_veckor int not null default 2 check (kallelse_veckor between 1 and 6);
-- Motionen sparar vem som lämnade den när medlemmen inte finns i medlemsregistret.
alter table public.motioner
  add column inlamnad_av text check (inlamnad_av is null or length(inlamnad_av) <= 200);
