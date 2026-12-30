-- Föreningen och de boende: kön till platserna följer rättade uppgifter, tar inte emot samma person två gånger
-- och går inte att ta sig före i. Underlaget till en ansökan försvinner tillsammans med ansökan.

/* ---------------------------------------------------------------- 1. kön till platserna */

-- Samma lägenhet, oavsett nollor framför och stora bokstäver. Samma regel som i appen.
create function public.samma_lagenhet(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select ltrim(lower(btrim(coalesce(a, ''))), '0') = ltrim(lower(btrim(coalesce(b, ''))), '0')
$$;
revoke execute on function public.samma_lagenhet(text, text) from public, anon;
grant execute on function public.samma_lagenhet(text, text) to authenticated;

create or replace function public.platsko_regler() returns trigger
language plpgsql set search_path = '' as $$
declare idag date := (now() at time zone 'Europe/Stockholm')::date; direkt boolean := current_user = 'authenticated'; v_ny text;
begin
  if new.kodatum > idag then raise exception 'Ködatumet kan inte ligga framåt i tiden' using errcode = '22023'; end if;
  if tg_op = 'INSERT' then
    if direkt and new.kodatum < idag and public.ar_jag(new.namn) then
      raise exception 'Du kan inte ge dig själv ett tidigare ködatum. Be en annan i styrelsen' using errcode = '42501';
    end if;
    return new;
  end if;
  new.andrad := clock_timestamp();
  if not direkt then return new; end if;
  if new.status is distinct from old.status then
    if not ((old.status = 'star' and new.status = 'ute') or (old.status = 'ute' and new.status = 'star')) then
      raise exception 'Det går inte att ändra så. Ta tillbaka erbjudandet först' using errcode = '42501';
    end if;
    new.avslutad := case when new.status = 'ute' then idag end;
  elsif old.status in ('klar', 'ute') then
    raise exception 'Den här raden är avslutad' using errcode = '42501';
  end if;
  -- Den som byter namnet på en rad till sitt eget skulle ta över någon annans plats i kön.
  if new.namn is distinct from old.namn and public.ar_jag(new.namn) and not public.ar_jag(old.namn) then
    raise exception 'Du kan inte sätta ditt eget namn på någon annans plats i kön. Be en annan i styrelsen' using errcode = '42501';
  end if;
  if new.kodatum is distinct from old.kodatum and (public.ar_jag(old.namn) or public.ar_jag(new.namn)) then
    raise exception 'Du kan inte ändra ditt eget ködatum. Be en annan i styrelsen' using errcode = '42501';
  end if;
  if new.svara_senast is distinct from old.svara_senast and (old.status <> 'erbjuden' or new.svara_senast is null or new.svara_senast < idag) then
    raise exception 'Välj en dag från och med i dag' using errcode = '22023';
  end if;
  -- Mejlen gick till adressen som styrelsen nu rättar. Då följer de med till den nya. Blir det ett telefonnummer slutar de.
  if new.kontakt is distinct from old.kontakt and old.avisera_epost is not null and old.avisera_epost = lower(btrim(coalesce(old.kontakt, ''))) then
    v_ny := lower(btrim(coalesce(new.kontakt, '')));
    new.avisera_epost := case when v_ny ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then v_ny end;
  end if;
  return new;
end $$;

-- Byter den boende sin adress på sin egen sida ser styrelsen den nya, om det var den gamla som stod som kontakt.
create or replace function public.andra_platsmejl(p_nyckel text, p_epost text) returns text
language plpgsql security definer set search_path = '' as $$
declare k public.platsko; e text := lower(nullif(btrim(coalesce(p_epost, '')), ''));
begin
  k := public.platsko_for_lank(p_nyckel);
  if e is not null and (length(e) > 200 or e !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$') then
    raise exception 'Skriv hela e-postadressen, till exempel namn@exempel.se' using errcode = '22023';
  end if;
  update public.platsko set avisera_epost = e,
         kontakt = case when e is not null and lower(btrim(kontakt)) = k.avisera_epost then e else kontakt end
   where id = k.id;
  return e;
end $$;

create or replace function public.stall_i_ko(
  p_nyckel text, p_slag text, p_lagenhet text, p_namn text, p_laddning boolean default false, p_onskemal text default null,
  p_kontakt text default null, p_avisera boolean default false
) returns table (lank text, nummer int, mejlad boolean)
language plpgsql security definer set search_path = '' as $$
declare fo public.foreningar; ny uuid; v_kontakt text := nullif(btrim(coalesce(p_kontakt, '')), ''); v_epost text; v_mejlad boolean := false;
begin
  fo := public.boendeforening(p_nyckel);
  if coalesce((select r.oppen from public.platsregler r where r.forening_id = fo.id), true) is false
     or not exists (select 1 from public.platser p where p.forening_id = fo.id and p.slag = p_slag) then
    raise exception 'Det går inte att ställa sig i den kön här. Fråga styrelsen' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_lagenhet, ''))) not between 1 and 60 or length(btrim(coalesce(p_namn, ''))) not between 1 and 100
     or length(v_kontakt) > 200 or length(p_onskemal) > 500 then
    raise exception 'Fyll i % och namn. Önskemålet får vara högst 500 tecken', case when fo.typ = 'samfallighet' then 'adress' else 'lägenhet' end using errcode = '22023';
  end if;
  if (select count(*) from public.platsko k where k.forening_id = fo.id and k.kalla = 'formular' and k.skapad > now() - interval '1 hour') >= public.formular_tak(fo.id) then
    raise exception 'Formuläret tar emot många just nu. Försök igen om en stund' using errcode = '54000';
  end if;
  -- Två tryck på knappen, eller en som har glömt att den redan står där. Låset gör att två samtidiga inte går förbi varandra.
  perform pg_advisory_xact_lock(hashtextextended(fo.id::text || p_slag, 0));
  if exists (select 1 from public.platsko k where k.forening_id = fo.id and k.slag = p_slag and k.status in ('star', 'erbjuden', 'ja')
             and lower(btrim(k.namn)) = lower(btrim(p_namn)) and public.samma_lagenhet(k.lagenhet, p_lagenhet)) then
    raise exception 'Du står redan i den här kön. Har du inte kvar länken kan styrelsen ge dig den' using errcode = '23505';
  end if;
  if v_kontakt ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then v_epost := lower(v_kontakt); end if;
  insert into public.platsko (forening_id, slag, lagenhet, namn, kontakt, avisera_epost, laddning, onskemal, kalla, skapad_av)
    values (fo.id, p_slag, btrim(p_lagenhet), btrim(p_namn), v_kontakt, case when coalesce(p_avisera, false) then v_epost end,
            coalesce(p_laddning, false) and p_slag in ('pplats', 'garage'), nullif(btrim(coalesce(p_onskemal, '')), ''), 'formular', null)
    returning id into ny;
  -- Högst tre kvitton om dagen till samma adress, så att formuläret inte kan användas för att skicka skräppost.
  if coalesce(p_avisera, false) and v_epost is not null
     and (select count(*) from public.platsko x where x.avisera_epost = v_epost and x.skapad > now() - interval '1 day') <= 3 then
    v_mejlad := public.plats_mejl(ny, 'mottaget');
  end if;
  return query select public.platsnyckel(ny), public.platsnummer(ny), v_mejlad;
end $$;

-- Ingen skriver in sig själv på en plats som andra köar till. Går det rätt till kommer platsen genom kön,
-- eller så skriver en annan i styrelsen in det. Körs som den som ändrar, så att överlämningen inte träffas.
create function public.platsinnehav_eget() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and public.ar_jag(new.namn)
     and (tg_op = 'INSERT' or not public.ar_jag(old.namn) or new.plats_id is distinct from old.plats_id)
     and exists (select 1 from public.platser p join public.platsko k on k.forening_id = p.forening_id and k.slag = p.slag
                  where p.id = new.plats_id and k.status = 'star' and not p.id = any (k.nej_platser) and not public.ar_jag(k.namn)) then
    raise exception 'Andra står i kö till platsen, så du kan inte skriva in dig själv. Be en annan i styrelsen' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.platsinnehav_eget() from public, anon, authenticated;
create trigger platsinnehav_eget before insert or update on public.platsinnehav for each row execute function public.platsinnehav_eget();

-- Raderna från Excel: platserna och vem som har dem läggs in tillsammans, allt eller inget. Reglerna gäller som när en rad läggs in.
create function public.lagg_in_platsrader(p_forening uuid, p_slag text, p_rader jsonb) returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  if jsonb_typeof(p_rader) is distinct from 'array' or jsonb_array_length(p_rader) not between 1 and 2000 then
    raise exception 'Klistra in högst 2 000 rader åt gången' using errcode = '22023';
  end if;
  insert into public.platser (forening_id, slag, beteckning, avgift)
    select p_forening, p_slag, btrim(r.beteckning), r.avgift from jsonb_to_recordset(p_rader) as r (beteckning text, avgift numeric);
  get diagnostics n = row_count;
  insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn, kontakt, fran)
    select p_forening, p.id, btrim(r.lagenhet), btrim(r.namn), nullif(btrim(coalesce(r.kontakt, '')), ''), r.fran
      from jsonb_to_recordset(p_rader) as r (beteckning text, lagenhet text, namn text, kontakt text, fran date)
      join public.platser p on p.forening_id = p_forening and p.slag = p_slag and lower(p.beteckning) = lower(btrim(r.beteckning))
     where btrim(coalesce(r.lagenhet, '')) <> '';
  return n;
end $$;
revoke execute on function public.lagg_in_platsrader(uuid, text, jsonb) from public, anon;
grant execute on function public.lagg_in_platsrader(uuid, text, jsonb) to authenticated;

/* ---------------------------------------------------------------- 2. ansökningar */

-- När en ansökan raderas, av styrelsen eller efter två år, läggs underlaget i papperskorgen. Så också när det byts mot ett annat.
-- Styrelsen raderar det sedan för gott, två personer som med andra dokument. Intygen efter en ombyggnad ligger kvar.
create function public.kasta_ansokans_underlag() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.underlag_dokument_id is not distinct from old.underlag_dokument_id then return null; end if;
  if old.underlag_dokument_id is not null and exists (select 1 from public.foreningar f where f.id = old.forening_id) then
    update public.dokument d set borttagen = now(), borttagen_av = public.min_person_id(), radering_begard = null, radering_begard_av = null
     where d.id = old.underlag_dokument_id and d.forening_id = old.forening_id and d.typ = 'ansokan' and d.borttagen is null
       and not exists (select 1 from public.ansokningar a where a.forening_id = old.forening_id and a.underlag_dokument_id = d.id);
  end if;
  return null;
end $$;
revoke execute on function public.kasta_ansokans_underlag() from public, anon, authenticated;
create trigger ansokan_underlag after delete or update of underlag_dokument_id on public.ansokningar for each row execute function public.kasta_ansokans_underlag();

/* ---------------------------------------------------------------- 3. egna uppgifter och firmatecknare */

-- Namnet rättas av personen själv. Det står på attester och beslut, så ändringen hamnar i varje förenings logg,
-- och ingen kan ta samma namn som någon annan i sin förening.
revoke update (namn) on public.personer from authenticated;
create function public.satt_mitt_namn(p_namn text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := btrim(regexp_replace(coalesce(p_namn, ''), '\s+', ' ', 'g')); jag uuid := public.min_person_id();
begin
  if jag is null then raise exception 'Logga in igen' using errcode = '42501'; end if;
  if length(n) not between 2 and 100 or n ~ '[<>@/\\]' then
    raise exception 'Skriv ditt för- och efternamn' using errcode = '22023';
  end if;
  if exists (select 1 from public.roller a join public.roller b on b.forening_id = a.forening_id and b.person_id <> a.person_id
              join public.personer p on p.id = b.person_id
             where a.person_id = jag and lower(btrim(p.namn)) = lower(n)) then
    raise exception 'Någon annan i föreningen heter redan så. Lägg till ett mellannamn eller en bokstav, så att ni går att skilja åt' using errcode = '23505';
  end if;
  if n = (select namn from public.personer where id = jag) then return n; end if;
  update public.personer set namn = n where id = jag;
  insert into public.logg (forening_id, person_id, tabell, rad_id, handling, andrade_falt)
    select distinct r.forening_id, jag, 'personer', jag, 'update', array['namn'] from public.roller r where r.person_id = jag;
  return n;
end $$;
revoke execute on function public.satt_mitt_namn(text) from public, anon;
grant execute on function public.satt_mitt_namn(text) to authenticated;

-- Byter någon sin adress att logga in med följer adressen med till påminnelserna och till Styrelsen, där de andra når personen.
-- Ett fel här får aldrig stoppa själva bytet.
create function public.folj_epost() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    update public.personer set epost = lower(new.email) where auth_user_id = new.id and epost is distinct from lower(new.email);
  exception when others then
    raise warning 'E-postadressen följde inte med: %', sqlerrm;
  end;
  return null;
end $$;
revoke execute on function public.folj_epost() from public, anon, authenticated;
create trigger styrsam_folj_epost after update of email on auth.users for each row when (new.email is distinct from old.email) execute function public.folj_epost();

-- När Bolagsverket eller Lantmäteriet har registrerat den nya styrelsen kryssar föreningen själv för dem som tecknar firman.
create function public.satt_firmatecknare(p_forening uuid, p_personer uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid[] := coalesce(p_personer, '{}');
begin
  if not public.far_hantera_roller(p_forening) then
    raise exception 'Bara ordföranden eller en firmatecknare kan ändra vilka som tecknar firman' using errcode = '42501';
  end if;
  if not public.far_skriva(p_forening) then raise exception 'Styrsam är i läsläge' using errcode = '42501'; end if;
  if exists (select 1 from unnest(v) x where not exists (
       select 1 from public.roller r where r.forening_id = p_forening and r.person_id = x and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
          and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date))) then
    raise exception 'Bara den som sitter i styrelsen går att kryssa för' using errcode = '22023';
  end if;
  if cardinality(v) = 0 and not exists (select 1 from public.roller r where r.forening_id = p_forening and r.roll = 'ordforande'
       and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)) then
    raise exception 'Utan ordförande behöver minst en vara firmatecknare. Annars kan ingen bjuda in nya ledamöter' using errcode = '22023';
  end if;
  update public.roller r set firmatecknare = r.person_id = any (v)
   where r.forening_id = p_forening and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
     and (r.mandat_till is null or r.mandat_till >= current_date) and r.firmatecknare is distinct from (r.person_id = any (v));
end $$;
revoke execute on function public.satt_firmatecknare(uuid, uuid[]) from public, anon;
grant execute on function public.satt_firmatecknare(uuid, uuid[]) to authenticated;
