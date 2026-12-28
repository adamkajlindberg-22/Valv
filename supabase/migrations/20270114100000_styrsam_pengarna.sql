-- Styrsam: pengarna, färdiga för kund.
--
-- 1. En avvisad faktura går att lägga in igen. Bara fakturor som gäller räknas när databasen letar dubbletter.
-- 2. En attesterad faktura som inte är betald går att stoppa. Är den betald går den att märka som misstänkt,
--    så att leverantören spärras och andra föreningar varnas.
-- 3. Ett bankgiro som föreningen själv har avvisat som bedrägeri stoppas direkt nästa gång, utan att vänta på
--    en andra ledamot. Andra föreningar varnas som förut först efter bekräftelsen.
-- 4. Pekar organisationsnumret och namnet på två olika leverantörer säger databasen till i stället för att gissa.
--    Föreningens eget organisationsnummer tas inte emot som leverantörens.
-- 5. En leverantör som blev fel går att rätta och ta bort, så länge den inte har några fakturor.
-- 6. Husets yta ändras bara av ordinarie ledamöter, som jourens nummer.

-- ---------------------------------------------------------------- 1. Avvisade fakturor är inte dubbletter
alter table public.fakturor drop constraint fakturor_forening_id_leverantor_id_fakturanummer_key;
create unique index fakturor_en_gang on public.fakturor (forening_id, leverantor_id, fakturanummer) where status <> 'avvisad';

-- ---------------------------------------------------------------- 2. Stoppa en attesterad faktura
create or replace function public.avvisa_faktura(p_faktura uuid, p_orsak text) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; jag uuid := public.min_person_id(); o text := btrim(coalesce(p_orsak, ''));
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or jag is null or f.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status = 'avvisad' then
    raise exception 'Fakturan är redan avvisad' using errcode = '22023';
  end if;
  if f.betald is not null then
    raise exception 'Fakturan är markerad som betald och kan inte avvisas. Kontakta leverantören om beloppet blev fel.' using errcode = '22023';
  end if;
  if not (f.inlagd_av is not distinct from jag or public.far_attestera(f.forening_id)) then
    raise exception 'Bara den som lade in fakturan eller en ledamot som attesterar kan avvisa den' using errcode = '42501';
  end if;
  if length(o) < 3 then
    raise exception 'Skriv varför fakturan avvisas' using errcode = '22023';
  end if;
  update public.fakturor
     set status = 'avvisad', avvisad_av = jag, avvisad_nar = now(), avvisad_orsak = left(o, 300)
   where id = p_faktura;
end $$;

create or replace function public.misstankt_bedrageri(p_faktura uuid, p_skal text) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; l public.leverantorer; jag uuid := public.min_person_id(); o text := btrim(coalesce(p_skal, ''));
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or jag is null or f.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status = 'avvisad' then
    raise exception 'Fakturan är redan avvisad' using errcode = '22023';
  end if;
  if f.misstankt then
    raise exception 'Fakturan är redan märkt som misstänkt bedrägeri' using errcode = '22023';
  end if;
  if length(o) < 3 then
    raise exception 'Skriv varför ni tror att fakturan är falsk' using errcode = '22023';
  end if;
  select * into l from public.leverantorer where forening_id = f.forening_id and id = f.leverantor_id for update;
  -- En betald faktura är betald. Den behåller sin status och får bara märkningen och skälet.
  update public.fakturor
     set status = case when f.betald is null then 'avvisad' else f.status end, misstankt = true,
         avvisad_av = jag, avvisad_nar = now(), avvisad_orsak = left('Misstänkt bedrägeri: ' || o, 300)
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

-- ---------------------------------------------------------------- 3. Föreningens egen varning gäller direkt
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
  -- Är det leverantörens kända bankgiro har styrelsen redan hävt en felaktig spärr, och då gäller inte den gamla varningen.
  elsif l.bankgiro is distinct from new.bankgiro
        and exists (select 1 from public.bedrageri_rapporter r where r.forening_id = new.forening_id and r.bankgiro = new.bankgiro) then
    new.status := 'sparrad'; new.sparr_typ := 'varnat_bankgiro';
    new.sparr_skal := format('Styrelsen har tidigare avvisat en faktura till bankgirot %s som misstänkt bedrägeri. Ring leverantören på numret i avtalet, inte numret på fakturan.', new.bankgiro);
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

-- ---------------------------------------------------------------- 4. Rätt leverantör
-- Hittar leverantören på organisationsnumret eller namnet. Pekar de åt olika håll får den som skriver in välja.
create function public.hitta_leverantor(p_forening uuid, p_namn text, p_orgnr text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare pa_nummer public.leverantorer; pa_namn public.leverantorer; eget text;
begin
  if p_orgnr is not null then
    select f.orgnr into eget from public.foreningar f where f.id = p_forening;
    if regexp_replace(coalesce(eget, ''), '[^0-9]', '', 'g') = regexp_replace(p_orgnr, '[^0-9]', '', 'g') then
      raise exception 'Det är föreningens eget organisationsnummer. Skriv leverantörens, eller lämna fältet tomt.' using errcode = '22023';
    end if;
    select * into pa_nummer from public.leverantorer l where l.forening_id = p_forening and l.orgnr = p_orgnr limit 1;
  end if;
  if pa_nummer.id is not null then
    if lower(btrim(pa_nummer.namn)) <> lower(p_namn) then
      select * into pa_namn from public.leverantorer l
       where l.forening_id = p_forening and lower(btrim(l.namn)) = lower(p_namn) and l.id <> pa_nummer.id limit 1;
      if pa_namn.id is not null then
        raise exception 'Organisationsnumret % hör till % i Styrsam, inte till %. Kontrollera namnet och numret mot fakturan.', p_orgnr, pa_nummer.namn, pa_namn.namn using errcode = '22023';
      end if;
    end if;
    return pa_nummer.id;
  end if;
  select * into pa_namn from public.leverantorer l
   where l.forening_id = p_forening and lower(btrim(l.namn)) = lower(p_namn) and (p_orgnr is null or l.orgnr is null)
   order by l.orgnr nulls last limit 1;
  return pa_namn.id;
end $$;
revoke execute on function public.hitta_leverantor(uuid, text, text) from public, anon, authenticated;

create or replace function public.lagg_in_faktura(p_forening uuid, p_leverantor text, p_orgnr text, p_fakturanummer text,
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

  lev := public.hitta_leverantor(p_forening, v_namn, v_org);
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

create or replace function public.foresla_leverantor(p_forening uuid, p_namn text, p_orgnr text, p_bankgiro text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_namn text := trim(coalesce(p_namn, ''));
  v_org text := nullif(trim(coalesce(p_orgnr, '')), '');
  v_bg text := trim(coalesce(p_bankgiro, ''));
  jag uuid := public.min_person_id();
  l public.leverantorer;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen kan lägga in leverantörer' using errcode = '42501';
  end if;
  if length(v_namn) < 2 or length(v_namn) > 200 then
    raise exception 'Skriv leverantörens namn' using errcode = '22023';
  end if;
  if v_org is not null and v_org !~ '^[0-9]{6}-[0-9]{4}$' then
    raise exception 'Skriv organisationsnumret med tio siffror, till exempel 556600-0001' using errcode = '22023';
  end if;
  if v_bg !~ '^[0-9]{3,4}-[0-9]{4}$' then
    raise exception 'Skriv bankgirot med bindestreck, till exempel 5512-0937' using errcode = '22023';
  end if;

  select * into l from public.leverantorer x where x.id = public.hitta_leverantor(p_forening, v_namn, v_org) for update;
  if l.id is null then
    insert into public.leverantorer (forening_id, namn, orgnr) values (p_forening, v_namn, v_org) returning * into l;
  elsif l.bankgiro = v_bg then
    raise exception '% finns redan med bankgiro %', l.namn, v_bg using errcode = '23505';
  elsif l.bankgiro is not null then
    raise exception '% har redan bankgiro %. Ett nytt bankgiro bekräftas när en faktura med det kommer in, efter ett samtal till leverantören.', l.namn, l.bankgiro using errcode = '42501';
  end if;
  update public.leverantorer
     set foreslaget_bankgiro = v_bg, foreslaget_av = jag, foreslaget_nar = now(), orgnr = coalesce(orgnr, v_org)
   where id = l.id;
  return l.id;
end $$;

-- ---------------------------------------------------------------- 5. Rätta och ta bort en leverantör
create function public.andra_leverantor(p_leverantor uuid, p_namn text, p_orgnr text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer; jag uuid := public.min_person_id(); n text := btrim(coalesce(p_namn, '')); o text := nullif(btrim(coalesce(p_orgnr, '')), ''); eget text;
begin
  select * into l from public.leverantorer where id = p_leverantor for update;
  if not found or jag is null or l.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Leverantören finns inte' using errcode = '42501';
  end if;
  if length(n) < 2 or length(n) > 200 then
    raise exception 'Skriv leverantörens namn' using errcode = '22023';
  end if;
  if o is not null and o !~ '^[0-9]{6}-[0-9]{4}$' then
    raise exception 'Skriv organisationsnumret med tio siffror, till exempel 556600-0001' using errcode = '22023';
  end if;
  select regexp_replace(coalesce(f.orgnr, ''), '[^0-9]', '', 'g') into eget from public.foreningar f where f.id = l.forening_id;
  if eget = regexp_replace(o, '[^0-9]', '', 'g') then
    raise exception 'Det är föreningens eget organisationsnummer. Skriv leverantörens, eller lämna fältet tomt.' using errcode = '22023';
  end if;
  if exists (select 1 from public.leverantorer x where x.forening_id = l.forening_id and x.id <> l.id and (x.orgnr = o or (lower(btrim(x.namn)) = lower(n) and x.orgnr is not distinct from o))) then
    raise exception 'Det finns redan en leverantör med det namnet eller organisationsnumret' using errcode = '23505';
  end if;
  update public.leverantorer set namn = n, orgnr = o where id = l.id;
end $$;
revoke execute on function public.andra_leverantor(uuid, text, text) from public, anon;
grant execute on function public.andra_leverantor(uuid, text, text) to authenticated;
-- Ändringen går bara genom funktionen, så att dubbletter och föreningens eget nummer alltid stoppas.
revoke update (namn, orgnr) on public.leverantorer from authenticated;

create function public.ta_bort_leverantor(p_leverantor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer; jag uuid := public.min_person_id();
begin
  select * into l from public.leverantorer where id = p_leverantor for update;
  if not found or jag is null or l.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Leverantören finns inte' using errcode = '42501';
  end if;
  if not public.ar_ordinarie(l.forening_id) then
    raise exception 'Bara ordinarie ledamöter tar bort en leverantör' using errcode = '42501';
  end if;
  if exists (select 1 from public.fakturor f where f.forening_id = l.forening_id and f.leverantor_id = l.id) then
    raise exception 'Leverantören har fakturor i Styrsam och går inte att ta bort. Är namnet fel går det att ändra.' using errcode = '22023';
  end if;
  if l.blockerad is not null then
    raise exception 'Leverantören är spärrad som misstänkt bedrägeri. Häv spärren först, om den var fel.' using errcode = '22023';
  end if;
  if exists (select 1 from public.jav j where j.forening_id = l.forening_id and j.leverantor_id = l.id and j.upphort is null) then
    raise exception 'En ledamot har anmält jäv mot leverantören. Den går inte att ta bort så länge jävet gäller.' using errcode = '22023';
  end if;
  delete from public.leverantorer where id = l.id;
end $$;
revoke execute on function public.ta_bort_leverantor(uuid) from public, anon;
grant execute on function public.ta_bort_leverantor(uuid) to authenticated;

-- ---------------------------------------------------------------- 6. Husets yta
create or replace function public.las_foreningens_kontakt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null
     and (new.jour_telefon, new.forvaltare, new.betalar_sjalv, new.boarea) is distinct from (old.jour_telefon, old.forvaltare, old.betalar_sjalv, old.boarea)
     and not public.ar_ordinarie(new.id) then
    raise exception 'Bara ordinarie ledamöter ändrar jour, förvaltare, husets yta och vem som betalar' using errcode = '42501';
  end if;
  return new;
end $$;
