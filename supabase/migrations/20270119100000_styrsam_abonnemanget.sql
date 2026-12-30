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
  faktura_skickad date, faktura_forfaller date, faktura_betald date, betald_till date, uppsagd timestamptz, uppsagd_av_namn text, slutar date, senaste_besok date, gor text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  return query
    select f.id, f.namn, f.orgnr, f.typ, public.lage_av_datum(f.id), a.prov_till, a.hushall, a.pris_per_ar, a.leverans, a.mottagare,
      a.fakturaadress, a.referens, a.bestalld, a.bestalld_av_namn, a.bestallt_enligt, a.villkor_version, a.faktura_nummer, a.faktura_belopp,
      a.faktura_skickad, a.faktura_forfaller, a.faktura_betald, a.betald_till, a.uppsagd, a.uppsagd_av_namn, a.slutar,
      (select max(b.dag) from public.besok b where b.forening_id = f.id),
      case
        when a.bestalld is null then null
        when a.faktura_forfaller is not null and a.faktura_betald is null then case when a.faktura_forfaller < current_date then 'paminn' end
        when a.betald_till is null then 'fakturera'
        when a.uppsagd is not null and a.slutar <= a.betald_till then null
        when a.betald_till - interval '1 month' <= current_date then 'fakturera'
      end
    from public.foreningar f left join public.abonnemang a on a.forening_id = f.id
    where f.verifierad is not null
    order by f.namn;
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
