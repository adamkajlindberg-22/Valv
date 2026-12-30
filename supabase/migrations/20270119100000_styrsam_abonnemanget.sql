-- Abonnemanget hela vägen: ändra fakturauppgifterna, säga upp och ångra det i appen,
-- och en lista där den som driver Styrsam ser beställningar och markerar fakturan som skickad och betald.

/* ---------------------------------------------------------------- 1. uppsägningen */

alter table public.abonnemang
  add column uppsagd timestamptz,
  add column uppsagd_av uuid references public.personer (id) on delete set null,
  add column uppsagd_av_namn text,
  add column uppsagd_enligt text check (uppsagd_enligt is null or length(uppsagd_enligt) <= 200),
  -- Sista dagen med Styrsam efter en uppsägning. Tomt så länge det första året inte är betalt: då sätts dagen när betalningen kommer.
  add column slutar date;
create index abonnemang_uppsagd_av on public.abonnemang (uppsagd_av);

-- Läget räknat ur datumen, utan att fråga vem som undrar. Bara databasens egna funktioner når den.
create function public.lage_av_datum(f uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when a.faktura_forfaller is not null and a.faktura_betald is null then
        case when current_date <= a.faktura_forfaller then 'fakturerad'
             when current_date <= a.faktura_forfaller + 60 then 'obetald'
             else 'last' end
      when a.betald_till >= current_date then 'aktiv'
      when a.uppsagd is not null and a.slutar < current_date then 'slut'
      when a.bestalld is not null then 'bestalld'
      when a.prov_till >= current_date then 'prov'
      else 'slut'
    end
    from public.abonnemang a where a.forening_id = f
  ), 'prov')
$$;
revoke execute on function public.lage_av_datum(uuid) from public, anon, authenticated;

-- Skrivskyddet bygger på den här. Den som inte har en roll i föreningen får inget svar, inte heller den som driver Styrsam.
create or replace function public.abonnemang_lage(f uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is not null and not exists (
      select 1 from public.roller r join public.personer p on p.id = r.person_id
      where p.auth_user_id = auth.uid() and r.forening_id = f) then null
    else public.lage_av_datum(f)
  end
$$;

create or replace function public.respit_till(f uuid) returns date
language sql stable security definer set search_path = '' as $$
  select case public.abonnemang_lage(f)
    when 'slut' then (select coalesce(a.slutar, a.prov_till) + 30 from public.abonnemang a where a.forening_id = f)
    when 'last' then (select a.faktura_forfaller + 90 from public.abonnemang a where a.forening_id = f)
  end
$$;

-- Den som får beställa får också säga upp: ordföranden eller en firmatecknare, eller en ordinarie ledamot med ett styrelsebeslut.
create function public.krav_bestallare(p_forening uuid, p_beslut text, p_vad text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if length(p_beslut) > 200 then raise exception 'Skriv styrelsebeslutet kortare' using errcode = '22023'; end if;
  if public.far_hantera_roller(p_forening) then return; end if;
  if not exists (select 1 from public.roller r where r.forening_id = p_forening and r.person_id = public.min_person_id()
       and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot') and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)) then
    raise exception 'Bara ordinarie ledamöter i styrelsen kan %', p_vad using errcode = '42501';
  end if;
  if coalesce(length(btrim(p_beslut)), 0) < 3 then
    raise exception 'Skriv vilket styrelsebeslut det bygger på, till exempel protokoll och paragraf' using errcode = '22023';
  end if;
end $$;
revoke execute on function public.krav_bestallare(uuid, text, text) from public, anon, authenticated;

create function public.sag_upp_abonnemang(p_forening uuid, p_beslut text default null) returns date
language plpgsql security definer set search_path = '' as $$
declare a public.abonnemang; s date;
begin
  perform public.krav_bestallare(p_forening, p_beslut, 'säga upp');
  select * into a from public.abonnemang where forening_id = p_forening for update;
  if a.bestalld is null then raise exception 'Föreningen har inte beställt Styrsam, så det finns inget att säga upp' using errcode = '22023'; end if;
  if a.uppsagd is not null then raise exception 'Styrsam är redan uppsagt' using errcode = '22023'; end if;
  -- Villkoren: senast en månad innan ett nytt år börjar. Senare än så gäller uppsägningen ett år till.
  s := case when a.betald_till is null then null
            when a.betald_till - interval '1 month' >= current_date then a.betald_till
            else (a.betald_till + interval '1 year')::date end;
  update public.abonnemang set uppsagd = now(), uppsagd_av = public.min_person_id(),
    uppsagd_av_namn = (select namn from public.personer where id = public.min_person_id()), uppsagd_enligt = nullif(btrim(coalesce(p_beslut, '')), ''), slutar = s
   where forening_id = p_forening;
  return s;
end $$;

create function public.angra_uppsagning(p_forening uuid, p_beslut text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.abonnemang;
begin
  perform public.krav_bestallare(p_forening, p_beslut, 'ångra uppsägningen');
  select * into a from public.abonnemang where forening_id = p_forening for update;
  if a.uppsagd is null then raise exception 'Styrsam är inte uppsagt' using errcode = '22023'; end if;
  if a.slutar < current_date then raise exception 'Abonnemanget har tagit slut. Beställ Styrsam på nytt' using errcode = '22023'; end if;
  update public.abonnemang set uppsagd = null, uppsagd_av = null, uppsagd_av_namn = null, uppsagd_enligt = null, slutar = null where forening_id = p_forening;
end $$;

/* ---------------------------------------------------------------- 2. fakturauppgifterna */

create function public.kolla_fakturauppgifter(p_fakturaadress text, p_leverans text, p_mottagare text) returns text
language plpgsql immutable set search_path = '' as $$
declare m text := lower(btrim(coalesce(p_mottagare, '')));
begin
  if coalesce(length(btrim(p_fakturaadress)), 0) < 5 or length(p_fakturaadress) > 500 then
    raise exception 'Skriv föreningens fakturaadress' using errcode = '22023';
  end if;
  if p_leverans is null or p_leverans not in ('peppol', 'pdf') then raise exception 'Välj hur fakturan ska komma' using errcode = '22023'; end if;
  if p_leverans = 'pdf' and (m !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(m) > 254) then
    raise exception 'Skriv e-postadressen som fakturan ska skickas till' using errcode = '22023';
  end if;
  if p_leverans = 'peppol' and (length(m) < 4 or length(m) > 254) then
    raise exception 'Skriv föreningens adress för e-faktura, som ni fått av banken eller förvaltaren' using errcode = '22023';
  end if;
  return m;
end $$;
revoke execute on function public.kolla_fakturauppgifter(text, text, text) from public, anon, authenticated;

-- Kassören byts och förvaltaren också. Uppgifterna går att ändra av alla ordinarie ledamöter, och ändringen hamnar i loggen.
create function public.andra_fakturauppgifter(p_forening uuid, p_fakturaadress text, p_leverans text, p_mottagare text, p_referens text) returns void
language plpgsql security definer set search_path = '' as $$
declare m text;
begin
  if not public.far_hantera_roller(p_forening) and not exists (
    select 1 from public.roller r where r.forening_id = p_forening and r.person_id = public.min_person_id()
       and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot') and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)) then
    raise exception 'Bara ordinarie ledamöter i styrelsen kan ändra fakturauppgifterna' using errcode = '42501';
  end if;
  m := public.kolla_fakturauppgifter(p_fakturaadress, p_leverans, p_mottagare);
  if length(btrim(coalesce(p_referens, ''))) > 100 then raise exception 'Skriv referensen kortare' using errcode = '22023'; end if;
  update public.abonnemang set fakturaadress = btrim(p_fakturaadress), leverans = p_leverans, mottagare = m, referens = nullif(btrim(coalesce(p_referens, '')), '')
   where forening_id = p_forening and bestalld is not null;
  if not found then raise exception 'Föreningen har inte beställt Styrsam än' using errcode = '22023'; end if;
end $$;

-- Den som har sagt upp och vill komma tillbaka beställer på nytt. Provperioden kommer inte tillbaka.
create or replace function public.bestall(p_forening uuid, p_hushall int, p_fakturaadress text, p_leverans text,
  p_mottagare text, p_referens text, p_villkor_version text, p_beslut text default null) returns numeric
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); pris numeric; m text;
begin
  perform public.krav_bestallare(p_forening, p_beslut, 'beställa');
  if p_hushall is null or p_hushall < 1 or p_hushall > 10000 then raise exception 'Skriv hur många hushåll föreningen har' using errcode = '22023'; end if;
  m := public.kolla_fakturauppgifter(p_fakturaadress, p_leverans, p_mottagare);
  if length(btrim(coalesce(p_referens, ''))) > 100 then raise exception 'Skriv referensen kortare' using errcode = '22023'; end if;
  if coalesce(length(btrim(p_villkor_version)), 0) = 0 then raise exception 'Villkoren måste godkännas' using errcode = '22023'; end if;
  insert into public.abonnemang (forening_id) values (p_forening) on conflict (forening_id) do nothing;
  perform 1 from public.abonnemang a where a.forening_id = p_forening for update;
  if exists (select 1 from public.abonnemang a where a.forening_id = p_forening and a.bestalld is not null and (a.uppsagd is null or a.slutar is null or a.slutar >= current_date)) then
    raise exception 'Föreningen har redan beställt Styrsam' using errcode = '22023';
  end if;
  if exists (select 1 from public.abonnemang a where a.forening_id = p_forening and a.faktura_forfaller is not null and a.faktura_betald is null) then
    raise exception 'Den förra fakturan är inte betald. Betala den först, så öppnas Styrsam igen' using errcode = '22023';
  end if;
  pris := public.pris_per_ar((select f.typ from public.foreningar f where f.id = p_forening), p_hushall);
  update public.abonnemang set
    hushall = p_hushall, fakturaadress = btrim(p_fakturaadress), leverans = p_leverans, mottagare = m,
    referens = nullif(btrim(coalesce(p_referens, '')), ''), pris_per_ar = pris, villkor_version = btrim(p_villkor_version),
    bestalld = now(), bestalld_av = jag, bestalld_av_namn = (select namn from public.personer where id = jag),
    bestallt_enligt = nullif(btrim(coalesce(p_beslut, '')), ''),
    uppsagd = null, uppsagd_av = null, uppsagd_av_namn = null, uppsagd_enligt = null, slutar = null,
    -- En ny beställning börjar på ett nytt år.
    betald_till = null, faktura_nummer = null, faktura_belopp = null, faktura_skickad = null, faktura_forfaller = null, faktura_betald = null
  where forening_id = p_forening;
  return pris;
end $$;

create or replace function public.markera_betald(p_forening uuid, p_betald date default current_date) returns date
language plpgsql security definer set search_path = '' as $$
declare till date;
begin
  update public.abonnemang
    set faktura_betald = p_betald,
        betald_till = (greatest(coalesce(betald_till, current_date), coalesce(faktura_forfaller, current_date), current_date) + interval '1 year')::date
  where forening_id = p_forening and faktura_forfaller is not null and faktura_betald is null
  returning betald_till into till;
  if till is null then raise exception 'Det finns ingen obetald faktura' using errcode = '22023'; end if;
  -- Sades det upp innan året var betalt slutar Styrsam när det betalda året är slut.
  update public.abonnemang set slutar = greatest(slutar, till) where forening_id = p_forening and uppsagd is not null;
  return till;
end $$;

revoke execute on function public.sag_upp_abonnemang(uuid, text), public.angra_uppsagning(uuid, text),
  public.andra_fakturauppgifter(uuid, text, text, text, text) from public, anon;
grant execute on function public.sag_upp_abonnemang(uuid, text), public.angra_uppsagning(uuid, text),
  public.andra_fakturauppgifter(uuid, text, text, text, text) to authenticated;

/* ---------------------------------------------------------------- 3. för den som driver Styrsam */

-- Det som behövs för att fakturera och hålla kontakten. Inget om föreningens egna fakturor, dokument eller ärenden.
create function public.admin_abonnemang()
returns table (forening_id uuid, namn text, orgnr text, typ text, lage text, prov_till date, hushall int, pris_per_ar numeric, leverans text, mottagare text,
  fakturaadress text, referens text, bestalld timestamptz, bestalld_av_namn text, bestallt_enligt text, villkor_version text, faktura_nummer text, faktura_belopp numeric,
  faktura_skickad date, faktura_forfaller date, faktura_betald date, betald_till date, uppsagd timestamptz, uppsagd_av_namn text, slutar date, senaste_besok date, gor text,
  raderas date, radering_begard timestamptz, radering_begard_av_namn text, radering_besked timestamptz, kontakt text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  return query
  select r.*, case when r.att_gora is not null then (
      -- Vem man ringer eller mejlar syns bara när det finns en anledning.
      select string_agg(concat_ws(', ', p.namn, p.epost, p.telefon), E'\n' order by p.namn) from public.roller ro join public.personer p on p.id = ro.person_id
      where ro.forening_id = r.fid and ro.roll = 'ordforande' and ro.mandat_fran <= current_date and (ro.mandat_till is null or ro.mandat_till >= current_date)) end
  from (
    select f.id as fid, f.namn as fnamn, f.orgnr, f.typ, public.lage_av_datum(f.id), a.prov_till, a.hushall, a.pris_per_ar, a.leverans, a.mottagare,
      a.fakturaadress, a.referens, a.bestalld, a.bestalld_av_namn, a.bestallt_enligt, a.villkor_version, a.faktura_nummer, a.faktura_belopp,
      a.faktura_skickad, a.faktura_forfaller, a.faktura_betald, a.betald_till, a.uppsagd, a.uppsagd_av_namn, a.slutar,
      (select max(b.dag) from public.besok b where b.forening_id = f.id),
      case
        when d.dag <= current_date + 31 and a.radering_besked is null then 'besked'
        when d.dag <= current_date and a.radering_besked is not null then 'radera'
        when a.bestalld is null then null
        when a.faktura_forfaller is not null and a.faktura_betald is null then case when a.faktura_forfaller < current_date then 'paminn' end
        when a.betald_till is null then 'fakturera'
        when a.uppsagd is not null and a.slutar <= a.betald_till then null
        when a.betald_till - interval '1 month' <= current_date then 'fakturera'
      end as att_gora,
      d.dag, a.radering_begard, a.radering_begard_av_namn, a.radering_besked
    from public.foreningar f left join public.abonnemang a on a.forening_id = f.id
    cross join lateral (select public.radering_av_datum(f.id) as dag) d
    where f.verifierad is not null) r
  order by r.fnamn;
end $$;

create function public.admin_fakturerad(p_forening uuid, p_nummer text, p_skickad date, p_forfaller date, p_hushall int default null) returns numeric
language plpgsql security definer set search_path = '' as $$
declare a public.abonnemang; p numeric; b numeric;
begin
  perform public.krav_styrsam_admin();
  select * into a from public.abonnemang where forening_id = p_forening for update;
  if a.bestalld is null then raise exception 'Föreningen har inte beställt Styrsam' using errcode = '22023'; end if;
  if a.faktura_betald is not null and a.betald_till - interval '1 month' > current_date then
    raise exception 'Året är betalt till %. Fakturan för nästa år skickas tidigast en månad innan', a.betald_till using errcode = '22023';
  end if;
  if a.uppsagd is not null and a.slutar <= a.betald_till then raise exception 'Föreningen har sagt upp Styrsam. Ingen mer faktura ska skickas' using errcode = '22023'; end if;
  if coalesce(length(btrim(p_nummer)), 0) = 0 or length(p_nummer) > 40 then raise exception 'Skriv fakturans nummer' using errcode = '22023'; end if;
  if p_skickad is null or p_skickad > current_date or p_skickad < current_date - 60 then raise exception 'Skriv dagen då fakturan skickades' using errcode = '22023'; end if;
  if p_forfaller is null or p_forfaller < p_skickad + 10 or p_forfaller > p_skickad + 120 then raise exception 'Förfallodagen ska vara mellan 10 och 120 dagar efter att fakturan skickades' using errcode = '22023'; end if;
  if p_hushall is not null and (p_hushall < 1 or p_hushall > 10000) then raise exception 'Skriv hur många hushåll föreningen har' using errcode = '22023'; end if;
  p := case when p_hushall is null then a.pris_per_ar else public.pris_per_ar((select f.typ from public.foreningar f where f.id = p_forening), p_hushall) end;
  b := round(p * 1.25, 2);
  update public.abonnemang set hushall = coalesce(p_hushall, hushall), pris_per_ar = p where forening_id = p_forening;
  perform public.markera_fakturerad(p_forening, btrim(p_nummer), b, p_skickad, p_forfaller);
  return b;
end $$;

create function public.admin_betald(p_forening uuid, p_betald date default current_date) returns date
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  if p_betald is null or p_betald > current_date then raise exception 'Skriv dagen då betalningen kom' using errcode = '22023'; end if;
  return public.markera_betald(p_forening, p_betald);
end $$;

create function public.admin_forlang_prov(p_forening uuid, p_till date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  if p_till is null or p_till < current_date then raise exception 'Välj en dag som inte har varit' using errcode = '22023'; end if;
  if exists (select 1 from public.abonnemang a where a.forening_id = p_forening and a.bestalld is not null) then raise exception 'Föreningen har redan beställt' using errcode = '22023'; end if;
  perform public.forlang_prov(p_forening, p_till);
end $$;

revoke execute on function public.admin_abonnemang(), public.admin_fakturerad(uuid, text, date, date, int), public.admin_betald(uuid, date), public.admin_forlang_prov(uuid, date) from public, anon;
grant execute on function public.admin_abonnemang(), public.admin_fakturerad(uuid, text, date, date, int), public.admin_betald(uuid, date), public.admin_forlang_prov(uuid, date) to authenticated;

/* ---------------------------------------------------------------- 4. när en förening har slutat */

-- Villkoren och biträdesavtalet: föreningen kan läsa och ta ut allt i tolv månader efter att Styrsam har slutat. Sedan raderas
-- det, och föreningen får besked en månad innan. Styrelsen kan också be om att allt raderas tidigare. Då gäller samma månad, så
-- att ingen ensam kan få allt att försvinna utan att resten av styrelsen har fått veta det och kunnat stoppa det.
-- Inget raderas av sig självt: den som driver Styrsam gör det, och bara när ett besked har gått fram minst 30 dagar innan.
alter table public.abonnemang
  add column radering_begard timestamptz,
  add column radering_begard_av uuid references public.personer (id) on delete set null,
  add column radering_begard_av_namn text,
  add column radering_besked timestamptz;
create index abonnemang_radering_begard_av on public.abonnemang (radering_begard_av);

-- Dagen då allt tidigast raderas, eller null när inget ska raderas.
create function public.radering_av_datum(f uuid) returns date
language sql stable security definer set search_path = '' as $$
  select greatest(d.dag, (a.radering_besked at time zone 'Europe/Stockholm')::date + 30)
  from public.abonnemang a
  cross join lateral (select case
      when a.radering_begard is not null then (a.radering_begard at time zone 'Europe/Stockholm')::date + 30
      when public.lage_av_datum(f) = 'slut' then (coalesce(a.slutar, a.prov_till) + interval '12 months')::date
    end as dag) d
  where a.forening_id = f and d.dag is not null
$$;
revoke execute on function public.radering_av_datum(uuid) from public, anon, authenticated;
create function public.raderas_den(f uuid) returns date
language sql stable security definer set search_path = '' as $$
  select case when public.abonnemang_lage(f) is not null then public.radering_av_datum(f) end
$$;

-- Beskedet går till alla i styrelsen, också den som har stängt av påminnelserna. Svaret är om minst ett mejl lades i kön.
create function public.skicka_raderingsbesked(p_forening uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r record; a public.abonnemang; v_namn text; v_dag text; v_amne text; v_html text; n int := 0;
begin
  select * into a from public.abonnemang where forening_id = p_forening;
  select f.namn into v_namn from public.foreningar f where f.id = p_forening;
  v_dag := public.svensk_dag(greatest(public.radering_av_datum(p_forening), current_date + 30));
  v_amne := 'Allt om ' || v_namn || ' raderas ur Styrsam ' || v_dag;
  for r in
    select u.email::text as epost, p.namn
    from public.roller ro join public.personer p on p.id = ro.person_id join auth.users u on u.id = p.auth_user_id
    where ro.forening_id = p_forening and ro.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
      and ro.mandat_fran <= current_date and (ro.mandat_till is null or ro.mandat_till >= current_date) and u.email like '%_@_%'
    group by p.id, u.email, p.namn
  loop
    v_html := '<div style="font-family:Avenir Next,Segoe UI,Helvetica Neue,Arial,sans-serif;font-size:18px;line-height:1.5;color:#161B24;max-width:560px">'
      || '<p>Hej ' || public.brev_ren(split_part(trim(r.namn), ' ', 1)) || ',</p><p>'
      || case when a.radering_begard is not null
           then public.brev_ren(coalesce(a.radering_begard_av_namn, 'Någon i styrelsen')) || ' har begärt att allt om ' || public.brev_ren(v_namn) || ' raderas ur Styrsam.'
           else 'Styrsam för ' || public.brev_ren(v_namn) || ' är avslutat sedan ' || public.svensk_dag(coalesce(a.slutar, a.prov_till)) || '.' end
      || '</p><p><strong>' || upper(left(v_dag, 1)) || substr(v_dag, 2) || ' raderas allt som föreningen har i Styrsam:</strong> fakturor, protokoll, ärenden, avtal och dokument. Efter det går inget att få tillbaka.</p>'
      || '<p>Ladda ner det ni vill spara innan dess. Öppna Styrsam och välj Meny, Föreningen och Ladda ner allt om föreningen. Fakturor, attester och loggen är räkenskapsinformation och ska sparas i sju år.</p>'
      || case when a.radering_begard is not null
           then '<p>Ska uppgifterna vara kvar tar en ordinarie ledamot tillbaka begäran i Styrsam, under Meny, Föreningen och Abonnemang.</p>'
           else '<p>Vill ni fortsätta beställer ni Styrsam igen i appen. Då raderas ingenting.</p>' end
      || public.brev_lank()
      || '<p style="font-size:16px;color:#525A66">Styrsam ber dig aldrig att lämna ut en kod i ett mejl eller ett samtal. Du kan alltid öppna Styrsam som vanligt i stället för att använda länken.</p></div>';
    if public.brev_skicka(r.epost, r.namn, v_amne, v_html) then n := n + 1; end if;
  end loop;
  if n > 0 then update public.abonnemang set radering_besked = now() where forening_id = p_forening; end if;
  return n > 0;
end $$;
revoke execute on function public.skicka_raderingsbesked(uuid) from public, anon, authenticated;

create function public.begar_radering(p_forening uuid, p_beslut text default null) returns date
language plpgsql security definer set search_path = '' as $$
declare a public.abonnemang;
begin
  perform public.krav_bestallare(p_forening, p_beslut, 'begära att allt raderas');
  select * into a from public.abonnemang where forening_id = p_forening for update;
  if a.forening_id is null then raise exception 'Föreningen har inget abonnemang' using errcode = '22023'; end if;
  if a.radering_begard is not null then raise exception 'Det är redan begärt att allt ska raderas' using errcode = '22023'; end if;
  if public.lage_av_datum(p_forening) not in ('prov', 'slut', 'last') and a.uppsagd is null then
    raise exception 'Säg upp Styrsam först. Sedan går det att begära att allt raderas' using errcode = '22023';
  end if;
  update public.abonnemang set radering_begard = now(), radering_begard_av = public.min_person_id(),
    radering_begard_av_namn = (select namn from public.personer where id = public.min_person_id()), radering_besked = null
   where forening_id = p_forening;
  perform public.skicka_raderingsbesked(p_forening);
  return public.radering_av_datum(p_forening);
end $$;

-- Vilken ordinarie ledamot som helst kan stoppa det.
create function public.angra_radering(p_forening uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.far_hantera_roller(p_forening) and not exists (
    select 1 from public.roller r where r.forening_id = p_forening and r.person_id = public.min_person_id()
       and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot') and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)) then
    raise exception 'Bara ordinarie ledamöter i styrelsen kan ta tillbaka begäran' using errcode = '42501';
  end if;
  update public.abonnemang set radering_begard = null, radering_begard_av = null, radering_begard_av_namn = null, radering_besked = null
   where forening_id = p_forening and radering_begard is not null;
  if not found then raise exception 'Ingen har begärt att allt ska raderas' using errcode = '22023'; end if;
end $$;
revoke execute on function public.raderas_den(uuid), public.begar_radering(uuid, text), public.angra_radering(uuid) from public, anon;
grant execute on function public.raderas_den(uuid), public.begar_radering(uuid, text), public.angra_radering(uuid) to authenticated;

-- Den som beställer, ångrar uppsägningen eller får längre prov vill vara kvar. Då raderas inget, och beskedet börjar om en annan gång.
create function public.nollstall_radering() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.bestalld is distinct from old.bestalld and new.bestalld is not null) or new.prov_till is distinct from old.prov_till
     or (new.uppsagd is null and old.uppsagd is not null) then
    new.radering_begard := null; new.radering_begard_av := null; new.radering_begard_av_namn := null; new.radering_besked := null;
  end if;
  return new;
end $$;
create trigger abonnemang_nollstall_radering before update on public.abonnemang for each row execute function public.nollstall_radering();
revoke execute on function public.nollstall_radering() from public, anon, authenticated;

-- Varje natt: de som har en månad kvar får beskedet. Går mejlet inte iväg försöker den igen nästa natt, och driften ser det.
create function public.varna_om_radering() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select a.forening_id from public.abonnemang a
           where a.radering_besked is null and public.radering_av_datum(a.forening_id) <= current_date + 31
  loop
    if public.skicka_raderingsbesked(r.forening_id) then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke execute on function public.varna_om_radering() from public, anon, authenticated;
grant execute on function public.varna_om_radering() to service_role;
do $$ begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('styrsam-radering-besked', '23 7 * * *', 'select public.varna_om_radering()');
  end if;
end $$;

-- En vald offert är låst, men följer med när hela föreningen tas bort. De andra låsen släpper redan då.
create or replace function public.offert_regler() returns trigger
language plpgsql security definer set search_path = '' as $$
declare fid uuid := case when tg_op = 'DELETE' then old.forfragan_id else new.forfragan_id end;
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.foreningar f where f.id = old.forening_id) then return old; end if;
  if exists (select 1 from public.offertforfragningar o where o.id = fid and o.vald_offert is not null) then
    -- Kopplingen till ett dokument som raderas släpps även efter valet.
    if tg_op = 'UPDATE' and new.dokument_id is null and to_jsonb(new) - 'dokument_id' = to_jsonb(old) - 'dokument_id' then return new; end if;
    raise exception 'Offerten är vald. Ångra valet först om något ska ändras' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.offerter o where o.forfragan_id = fid) >= 20 then
    raise exception 'Det finns redan 20 offerter på arbetet' using errcode = '54000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- Kvittot på en radering. Inget namn och inget organisationsnummer, bara att den är gjord och om filerna är borta.
create table public.raderade_foreningar (
  id uuid primary key,
  raderad timestamptz not null default now(),
  begard boolean not null,
  konton int not null default 0,
  filer_borta timestamptz
);
alter table public.raderade_foreningar enable row level security;
revoke all on public.raderade_foreningar from public, anon, authenticated;
comment on table public.raderade_foreningar is 'Kvitto på raderade föreningar. Bara den som driver Styrsam ser det, genom admin_raderade.';

create function public.admin_besked_lamnat(p_forening uuid) returns date
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  if public.radering_av_datum(p_forening) is null or public.radering_av_datum(p_forening) > current_date + 31 then
    raise exception 'Det är inte dags att lämna besked än' using errcode = '22023';
  end if;
  update public.abonnemang set radering_besked = now() where forening_id = p_forening and radering_besked is null;
  if not found then raise exception 'Beskedet är redan lämnat' using errcode = '22023'; end if;
  return public.radering_av_datum(p_forening);
end $$;

-- Raderar föreningen och allt som hör till den. Den som inte har något uppdrag någon annanstans tas också bort, med sitt konto.
-- Filerna ligger i lagringen och tas bort därefter i driftsidan, som bara kommer åt filer från föreningar som inte finns.
create function public.admin_radera_forening(p_forening uuid, p_namn text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.abonnemang; v_namn text; v_dag date; v_personer uuid[]; v_konton uuid[]; n int := 0;
begin
  perform public.krav_styrsam_admin();
  select f.namn into v_namn from public.foreningar f where f.id = p_forening for update;
  if v_namn is null then raise exception 'Föreningen finns inte' using errcode = '22023'; end if;
  if lower(btrim(coalesce(p_namn, ''))) <> lower(btrim(v_namn)) then raise exception 'Skriv föreningens namn precis som det står' using errcode = '22023'; end if;
  select * into a from public.abonnemang where forening_id = p_forening for update;
  v_dag := public.radering_av_datum(p_forening);
  if v_dag is null then raise exception 'Föreningen använder Styrsam. Den kan inte raderas' using errcode = '22023'; end if;
  if a.radering_besked is null then raise exception 'Styrelsen har inte fått något besked än. Det ska gå fram minst 30 dagar innan' using errcode = '22023'; end if;
  if v_dag > current_date then raise exception 'Föreningen raderas tidigast %', public.svensk_dag(v_dag) using errcode = '22023'; end if;

  select array_agg(distinct p.id), array_agg(distinct p.auth_user_id) filter (where p.auth_user_id is not null) into v_personer, v_konton
  from public.roller r join public.personer p on p.id = r.person_id
  where r.forening_id = p_forening
    and not exists (select 1 from public.roller x where x.person_id = p.id and x.forening_id <> p_forening)
    and not exists (select 1 from public.styrsam_admin s where s.user_id = p.auth_user_id);

  insert into public.raderade_foreningar (id, begard) values (p_forening, a.radering_begard is not null);
  delete from public.foreningar where id = p_forening;
  delete from public.personer where id = any (v_personer);
  delete from auth.users where id = any (v_konton);
  get diagnostics n = row_count;
  update public.raderade_foreningar set konton = n where id = p_forening;
end $$;

create function public.admin_raderade() returns table (id uuid, raderad timestamptz, begard boolean, konton int, filer_borta timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  return query select r.id, r.raderad, r.begard, r.konton, r.filer_borta from public.raderade_foreningar r order by r.raderad desc limit 50;
end $$;
create function public.admin_filer_borta(p_forening uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  update public.raderade_foreningar set filer_borta = now() where id = p_forening and filer_borta is null;
end $$;
revoke execute on function public.admin_besked_lamnat(uuid), public.admin_radera_forening(uuid, text), public.admin_raderade(), public.admin_filer_borta(uuid) from public, anon;
grant execute on function public.admin_besked_lamnat(uuid), public.admin_radera_forening(uuid, text), public.admin_raderade(), public.admin_filer_borta(uuid) to authenticated;

-- Filerna från en raderad förening. Den som driver Styrsam når aldrig filer från en förening som finns.
create function public.overgiven_fil(p_namn text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.ar_styrsam_admin() and exists (select 1 from public.raderade_foreningar r where r.id::text = split_part(p_namn, '/', 1))
     and not exists (select 1 from public.foreningar f where f.id::text = split_part(p_namn, '/', 1))
$$;
revoke execute on function public.overgiven_fil(text) from public, anon;
grant execute on function public.overgiven_fil(text) to authenticated;
do $$ begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "styrsam raderade läsa" on storage.objects';
    execute 'drop policy if exists "styrsam raderade ta bort" on storage.objects';
    execute $p$create policy "styrsam raderade läsa" on storage.objects for select to authenticated
      using ((select public.ar_styrsam_admin()) and bucket_id in ('dokument', 'inspelningar') and public.overgiven_fil(name))$p$;
    execute $p$create policy "styrsam raderade ta bort" on storage.objects for delete to authenticated
      using ((select public.ar_styrsam_admin()) and bucket_id in ('dokument', 'inspelningar') and public.overgiven_fil(name))$p$;
  end if;
end $$;
