-- Styrsam: kontrollen, från tomt till klart.
--
-- 1. Avstämningen parar ihop en betalning med en faktura på nummer, OCR, bankgiro eller leverantörens namn innan den
--    går på bara beloppet. Bara beloppet räcker aldrig för att säga att en avvisad eller oattesterad faktura är betald,
--    eller att något är betalt två gånger. Då blir det en ledtråd som styrelsen själv tar ställning till.
-- 2. En betalning till ett annat eller varnat bankgiro går att förklara, även när fakturan är attesterad.
-- 3. En inläsning som blev fel går att ta bort, och en ny jämförelse går att göra när fakturor har kommit till.
-- 4. Fakturan minns hur många attester den krävde när den attesterades, så att nya regler inte ändrar gamla rapporter.
-- 5. Fakturor som banken visar är betalda kan markeras som betalda, med bankens dag.

-- ---------------------------------------------------------------- 1. Hur säker ihopparningen är
alter table public.bankrader add column parad_pa text check (parad_pa in ('nummer', 'bankgiro', 'namn', 'belopp'));
comment on column public.bankrader.parad_pa is
  'Vad som band ihop utbetalningen med fakturan. Är utfallet utan_faktura och faktura_id satt är fakturan bara en ledtråd: samma belopp, inget mer.';

-- Bara förklaringarna loggas rad för rad. Jämförelsen i sig loggas inte.
drop trigger bankrader_logg on public.bankrader;
create trigger bankrader_logg after update on public.bankrader for each row
  when (old.forklarad is distinct from new.forklarad or old.forklaring is distinct from new.forklaring or old.forklaring_typ is distinct from new.forklaring_typ)
  execute function public.logga();

-- Bankerna skriver ofta utan prickar och ringar. RORJOUREN är Rörjouren.
create function public.enkel_text(t text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(coalesce(t, '')), 'åäöéèüáà', 'aaoeeuaa')
$$;
revoke execute on function public.enkel_text(text) from public, anon, authenticated;

-- Hur väl en betalning passar en faktura med samma belopp. Lägst är bäst. 0 nummer eller OCR, 1 bankgiro, 2 namn, 3 bara
-- beloppet, 4 bara beloppet och ett annat bankgiro i texten. Korta nummer måste stå för
-- sig själva i texten, och siffrorna i ett bankgiro är inget fakturanummer.
create function public.betalning_passar(p_text text, p_bg text, p_fakturanummer text, p_ocr text, p_bankgiro text, p_namn text) returns int
language sql immutable set search_path = '' as $$
  with u as (select regexp_replace(coalesce(p_text, ''), '(bg|bankgiro)[ :.]*[0-9]{3,4}-?[0-9]{4}(?![0-9])', ' ', 'gi') as rest),
  d as (
    select regexp_replace(u.rest, '[^0-9]', '', 'g') as siffror,
           ' ' || regexp_replace(u.rest, '[^0-9]+', ' ', 'g') || ' ' as tal,
           public.enkel_text(p_text) as ren,
           public.enkel_text(split_part(btrim(coalesce(p_namn, '')), ' ', 1)) as ord,
           array[regexp_replace(coalesce(p_fakturanummer, ''), '[^0-9]', '', 'g'), regexp_replace(coalesce(p_ocr, ''), '[^0-9]', '', 'g')] as nummer
      from u)
  select case
    when exists (select 1 from unnest(d.nummer) as n (v)
                  where (length(n.v) >= 4 and position(' ' || n.v || ' ' in d.tal) > 0) or (length(n.v) >= 6 and position(n.v in d.siffror) > 0)) then 0
    when p_bg = p_bankgiro or (p_bg is null and position(p_bankgiro in p_text) > 0) then 1
    when length(d.ord) >= 3 and position(d.ord in d.ren) > 0 then 2
    when p_bg is null then 3
    else 4 end
    from d
$$;
revoke execute on function public.betalning_passar(text, text, text, text, text, text) from public, anon, authenticated;

create function public.bankgiro_i_text(t text) returns text
language sql immutable set search_path = '' as $$
  select case when x.bg is null then null when position('-' in x.bg) > 0 then x.bg
              else left(x.bg, length(x.bg) - 4) || '-' || right(x.bg, 4) end
    from (select substring(coalesce(t, '') from '(?i)(?:bg|bankgiro)[ :.]*([0-9]{3,4}-?[0-9]{4})(?![0-9])') as bg) x
$$;
revoke execute on function public.bankgiro_i_text(text) from public, anon, authenticated;

-- Jämför de utbetalningar som ingen har förklarat med fakturorna. Det bästa paret tas först, så att en säker träff
-- aldrig förlorar sin faktura till en rad som bara har samma belopp.
create function public.para_betalningar(p_forening uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k record; sista date;
begin
  -- En faktura som var oattesterad när den lästes in kan ha attesterats sedan dess, eller tagits bort.
  update public.bankrader b set utfall = 'utan_faktura', faktura_id = null, parad_pa = null, annat_bankgiro = null
   where b.forening_id = p_forening and b.forklarad is null and (b.utfall in ('utan_faktura', 'dubbel') or b.faktura_id is null
         or (b.utfall = 'inte_attesterad' and exists (select 1 from public.fakturor f where f.id = b.faktura_id and f.status = 'attesterad')));

  for k in
    select b.id as rad, b.datum, f.id as faktura, f.status, f.bankgiro, f.inkom, x.bg, x.rang
      from public.bankrader b
      join public.fakturor f on f.forening_id = b.forening_id and f.belopp = b.belopp and b.datum between f.forfaller - 60 and f.forfaller + 90
      join public.leverantorer l on l.forening_id = f.forening_id and l.id = f.leverantor_id
      cross join lateral (select public.bankgiro_i_text(b.text) as bg,
                                 public.betalning_passar(b.text, public.bankgiro_i_text(b.text), f.fakturanummer, f.ocr, f.bankgiro, l.namn) as rang) x
     where b.forening_id = p_forening and b.forklarad is null and b.utfall = 'utan_faktura'
       and (x.rang <= 2 or (f.status = 'attesterad' and abs(f.forfaller - b.datum) <= 40))
     order by x.rang, (f.status = 'attesterad') desc, abs(f.forfaller - b.datum), f.inkom, b.datum, b.nr, b.id
  loop
    if exists (select 1 from public.bankrader b where b.forening_id = p_forening and b.faktura_id = k.faktura
                  and b.utfall in ('attesterad', 'fore_attest', 'inte_attesterad'))
       or not exists (select 1 from public.bankrader b where b.id = k.rad and b.utfall = 'utan_faktura') then
      continue;
    end if;
    select max((a.attesterad at time zone 'Europe/Stockholm')::date) into sista
      from public.attester a where a.forening_id = p_forening and a.faktura_id = k.faktura;
    update public.bankrader b
       set faktura_id = k.faktura,
           parad_pa = (array['nummer', 'bankgiro', 'namn', 'belopp', 'belopp'])[k.rang + 1],
           -- Fanns fakturan i Styrsam när den betalades, men attesterades först efteråt?
           utfall = case when k.status <> 'attesterad' then 'inte_attesterad'
                         when sista > k.datum and (k.inkom at time zone 'Europe/Stockholm')::date <= k.datum then 'fore_attest'
                         else 'attesterad' end,
           annat_bankgiro = case when k.bg <> k.bankgiro then k.bg end,
           varnat = b.varnat or exists (select 1 from public.varnade_bankgiron v where v.bankgiro = k.bankgiro)
     where b.id = k.rad;
  end loop;

  -- Betald två gånger? Samma fakturanummer i texten räcker. Annars ska betalningen ligga nära den första och gå till
  -- samma mottagare. En månadsavgift med samma belopp varje månad är ingen dubbelbetalning.
  update public.bankrader b set utfall = 'dubbel', faktura_id = d.faktura, parad_pa = d.pa
    from (select distinct on (r.id) r.id as rad, f.id as faktura, case x.rang when 0 then 'nummer' when 1 then 'bankgiro' when 2 then 'namn' else 'belopp' end as pa
            from public.bankrader r
            join public.fakturor f on f.forening_id = r.forening_id and f.belopp = r.belopp and r.datum between f.forfaller - 60 and f.forfaller + 90
            join public.leverantorer l on l.forening_id = f.forening_id and l.id = f.leverantor_id
            join public.bankrader b1 on b1.forening_id = r.forening_id and b1.faktura_id = f.id and b1.id <> r.id
                 and b1.utfall in ('attesterad', 'fore_attest', 'inte_attesterad')
            cross join lateral (select public.betalning_passar(r.text, public.bankgiro_i_text(r.text), f.fakturanummer, f.ocr, f.bankgiro, l.namn) as rang) x
           where r.forening_id = p_forening and r.forklarad is null and r.utfall = 'utan_faktura'
             and (x.rang = 0 or (abs(r.datum - b1.datum) <= 25 and (x.rang <= 2 or lower(r.text) = lower(b1.text))))
           order by r.id, x.rang, abs(r.datum - b1.datum)) d
   where b.id = d.rad;

  -- Det som är kvar får en ledtråd om en faktura har samma belopp och förfaller i närheten.
  update public.bankrader b set faktura_id = d.faktura, parad_pa = 'belopp'
    from (select distinct on (r.id) r.id as rad, f.id as faktura
            from public.bankrader r
            join public.fakturor f on f.forening_id = r.forening_id and f.belopp = r.belopp and abs(f.forfaller - r.datum) <= 40
           where r.forening_id = p_forening and r.forklarad is null and r.utfall = 'utan_faktura'
           order by r.id, abs(f.forfaller - r.datum), f.inkom) d
   where b.id = d.rad;
end $$;
revoke execute on function public.para_betalningar(uuid) from public, anon, authenticated;

create or replace function public.spara_avstamning(p_forening uuid, p_fran date, p_till date, p_rader jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id(); idag date := (now() at time zone 'Europe/Stockholm')::date;
  av uuid; r record; bg text; n int := 0; n_nya int := 0; s numeric := 0;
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
  -- Två som läser in samtidigt får vänta på varandra, så att samma rad inte läses in två gånger.
  perform 1 from public.foreningar where id = p_forening for no key update;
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
      bg := public.bankgiro_i_text(r.text);
      -- Finns raden redan från en tidigare inläsning hoppas den över.
      insert into public.bankrader (forening_id, avstamning_id, datum, belopp, text, nr, utfall, varnat)
      values (p_forening, av, r.datum, r.belopp, r.text, r.nr, 'utan_faktura',
              bg is not null and exists (select 1 from public.varnade_bankgiron v where v.bankgiro = bg))
      on conflict (forening_id, datum, belopp, text, nr) do nothing;
      if found then n_nya := n_nya + 1; end if;
    end loop;
  exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'En rad i kontoutdraget kunde inte läsas' using errcode = '22023';
  end;
  if n_nya = 0 then
    raise exception 'Alla utbetalningar i filen är redan inlästa' using errcode = '23505';
  end if;
  update public.avstamningar set antal = n, nya = n_nya, summa = s where id = av;
  perform public.para_betalningar(p_forening);
  return av;
end $$;

-- ---------------------------------------------------------------- 2. Förklara, även ett annat bankgiro
create or replace function public.forklara_betalningar(p_rader uuid[], p_typ text, p_text text) returns int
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
              and (b.forening_id not in (select public.mina_styrelser())
                   or (b.utfall = 'attesterad' and not b.varnat and b.annat_bankgiro is null))) then
    raise exception 'Bara styrelsen förklarar utbetalningar, och bara dem som inte stämmer med en attesterad faktura' using errcode = '42501';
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

-- ---------------------------------------------------------------- 3. Ta bort en inläsning, jämför igen
create function public.ta_bort_avstamning(p_avstamning uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare a public.avstamningar; n int;
begin
  select * into a from public.avstamningar where id = p_avstamning for update;
  if not found or a.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen tar bort ett inläst kontoutdrag' using errcode = '42501';
  end if;
  select count(*) into n from public.bankrader where forening_id = a.forening_id and avstamning_id = a.id;
  delete from public.avstamningar where id = a.id;
  perform public.para_betalningar(a.forening_id);
  return n;
end $$;
revoke execute on function public.ta_bort_avstamning(uuid) from public, anon;
grant execute on function public.ta_bort_avstamning(uuid) to authenticated;

-- Säger hur många utbetalningar som fick ett annat svar än förut.
create function public.jamfor_betalningar(p_forening uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare forut jsonb; n int;
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen stämmer av mot banken' using errcode = '42501';
  end if;
  perform 1 from public.foreningar where id = p_forening for no key update;
  select coalesce(jsonb_object_agg(b.id, b.utfall || coalesce(b.faktura_id::text, '')), '{}') into forut
    from public.bankrader b where b.forening_id = p_forening and b.forklarad is null;
  perform public.para_betalningar(p_forening);
  select count(*) into n from public.bankrader b
   where b.forening_id = p_forening and b.forklarad is null and forut ->> b.id::text is distinct from b.utfall || coalesce(b.faktura_id::text, '');
  return n;
end $$;
revoke execute on function public.jamfor_betalningar(uuid) from public, anon;
grant execute on function public.jamfor_betalningar(uuid) to authenticated;

-- ---------------------------------------------------------------- 4. Fakturan minns sitt krav
alter table public.fakturor add column kravda_attester smallint check (kravda_attester in (1, 2));
comment on column public.fakturor.kravda_attester is
  'Hur många attester fakturan krävde när den attesterades. Tom för fakturor som attesterades innan uppgiften sparades.';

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
    update public.fakturor set status = 'attesterad', kravda_attester = kravs where id = f.id;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- 5. Betald enligt banken
create function public.betald_enligt_banken(p_rader uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); n int;
begin
  if jag is null or p_rader is null or coalesce(array_length(p_rader, 1), 0) not between 1 and 500 then
    raise exception 'Välj mellan en och 500 utbetalningar' using errcode = '22023';
  end if;
  if exists (select 1 from public.bankrader b where b.id = any (p_rader) and b.forening_id not in (select public.mina_styrelser())) then
    raise exception 'Bara styrelsen markerar fakturor som betalda' using errcode = '42501';
  end if;
  update public.fakturor f set betald = b.datum, betald_av = jag, betald_markerad = now()
    from public.bankrader b
   where b.id = any (p_rader) and b.forening_id = f.forening_id and b.faktura_id = f.id
     and b.utfall in ('attesterad', 'fore_attest') and f.status = 'attesterad' and f.betald is null;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'Fakturorna är redan markerade som betalda, eller inte attesterade' using errcode = '22023';
  end if;
  return n;
end $$;
revoke execute on function public.betald_enligt_banken(uuid[]) from public, anon;
grant execute on function public.betald_enligt_banken(uuid[]) to authenticated;
