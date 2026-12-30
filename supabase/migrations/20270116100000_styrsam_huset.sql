-- Huset: avtal som förlängs av sig själva och går att ändra, ärenden som avslutas och öppnas igen också under
-- respiten, länkar som slutar gälla på riktigt, långa adresser i en samfällighet, uppgifter i månadens slut
-- och besiktningar vars intyg ligger i papperskorgen.

/* ---------------------------------------------------------------- avtal */

-- Slutet på den period avtalet löper i nu. Ett avtal som förlängs av sig självt är bundet en period till så fort
-- sista dagen att säga upp har varit, så perioden räknas från den dagen. Räkningen utgår alltid från första slutet,
-- så att den 31:a inte glider till den 28:e.
create function public.avtal_loper_till(p_slut date, p_uppsagningstid int, p_forlangs boolean, p_forlangning int, p_idag date) returns date
language plpgsql immutable set search_path = '' as $$
declare n int := 0; d date := p_slut;
begin
  if p_slut is null or not coalesce(p_forlangs, false) or coalesce(p_forlangning, 0) <= 0 then
    return p_slut;
  end if;
  while (d - make_interval(months => coalesce(p_uppsagningstid, 0)))::date < p_idag and n < 1200 loop
    n := n + 1;
    d := (p_slut + make_interval(months => n * p_forlangning))::date;
  end loop;
  return d;
end $$;
revoke execute on function public.avtal_loper_till(date, int, boolean, int, date) from public, anon;
grant execute on function public.avtal_loper_till(date, int, boolean, int, date) to authenticated, service_role;

-- Ett avtal som upphör på slutdagen behöver ingen säga upp, så det får ingen sista dag.
create or replace view public.avtal_uppsagning with (security_invoker = true) as
  select a.id, a.forening_id, a.motpart, a.dokument_id, a.start, a.slut, a.uppsagningstid_manader, a.forlangs_automatiskt,
         case when a.forlangs_automatiskt then (l.till - make_interval(months => coalesce(a.uppsagningstid_manader, 0)))::date end as sag_upp_senast,
         a.kategori, a.kostnad_per_ar, a.forlangning_manader, a.uppsagd, l.till as loper_till
  from public.avtal a
  -- Ett uppsagt avtal löper till slutet på den period det sades upp i, eller uppsägningstiden ut om det saknar slutdag.
  cross join lateral (select case when a.slut is null and a.uppsagd is not null
                                    then (a.uppsagd + make_interval(months => coalesce(a.uppsagningstid_manader, 0)))::date
                                  else public.avtal_loper_till(a.slut, a.uppsagningstid_manader, a.forlangs_automatiskt, a.forlangning_manader,
                                         coalesce(a.uppsagd, (now() at time zone 'Europe/Stockholm')::date)) end as till) l;

-- Dokumentet och avtalet sparas i ett steg, nu också med hur avtalet löper.
drop function public.spara_dokument(uuid, text, text, text, date, text, date, int);
create function public.spara_dokument(
  p_forening uuid, p_filvag text, p_typ text, p_titel text, p_datum date,
  p_motpart text default null, p_slut date default null, p_uppsagningstid int default null,
  p_forlangs boolean default true, p_forlangning int default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare d uuid;
begin
  insert into public.dokument (forening_id, filvag, typ, titel, datum)
  values (p_forening, p_filvag, p_typ, trim(p_titel), p_datum)
  returning id into d;
  if p_motpart is not null then
    insert into public.avtal (forening_id, motpart, dokument_id, slut, uppsagningstid_manader, forlangs_automatiskt, forlangning_manader)
    values (p_forening, trim(p_motpart), d, p_slut, p_uppsagningstid, coalesce(p_forlangs, true), p_forlangning);
  end if;
  return d;
end $$;
revoke execute on function public.spara_dokument(uuid, text, text, text, date, text, date, int, boolean, int) from public, anon;
grant execute on function public.spara_dokument(uuid, text, text, text, date, text, date, int, boolean, int) to authenticated;

-- En faktura som gäller ett avtal ska kunna visa vilket. Därför går ett sådant avtal inte att ta bort.
create function public.skydda_avtal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- När hela föreningen tas bort följer avtalen med.
  if auth.uid() is not null and exists (select 1 from public.foreningar x where x.id = old.forening_id)
     and exists (select 1 from public.fakturor f where f.forening_id = old.forening_id and f.grund_avtal = old.id) then
    raise exception 'Det finns fakturor som gäller avtalet, så det sparas. Har ni sagt upp det trycker du Det är uppsagt.' using errcode = '42501';
  end if;
  return old;
end $$;
revoke execute on function public.skydda_avtal() from public, anon, authenticated;
create trigger avtal_star_kvar before delete on public.avtal for each row execute function public.skydda_avtal();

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
  -- Ett avtal som en faktura gäller sparas utan sitt dokument.
  delete from public.avtal a where a.forening_id = d.forening_id and a.dokument_id = d.id
     and not exists (select 1 from public.fakturor f where f.forening_id = a.forening_id and f.grund_avtal = a.id);
  delete from public.dokument where id = d.id;
  return d.filvag;
end $$;

/* ---------------------------------------------------------------- ärenden */

-- Att avsluta hör till att svara, så det går också under respiten i läsläget.
create function public.avsluta_arende(p_arende uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.arenden;
begin
  select * into a from public.arenden where id = p_arende for update;
  if not found or a.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Ärendet finns inte' using errcode = '42501';
  end if;
  if a.status = 'klart' then return; end if;
  update public.arenden set status = 'klart' where id = a.id;
end $$;
revoke execute on function public.avsluta_arende(uuid) from public, anon;
grant execute on function public.avsluta_arende(uuid) to authenticated;

-- Ett ärende som avslutades för tidigt öppnas igen, med allt som skrivits.
create function public.oppna_arende(p_arende uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.arenden;
begin
  select * into a from public.arenden where id = p_arende for update;
  if not found or a.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Ärendet finns inte' using errcode = '42501';
  end if;
  if a.status <> 'klart' then return; end if;
  update public.arenden set status = 'pagar' where id = a.id;
end $$;
revoke execute on function public.oppna_arende(uuid) from public, anon;
grant execute on function public.oppna_arende(uuid) to authenticated;

-- Den som tar hand om ett ärende ska ha ett uppdrag i föreningen.
create trigger arenden_ansvarig before update of ansvarig_person_id on public.arenden for each row execute function public.arshjul_prova();

/* ---------------------------------------------------------------- formulärets länk */

-- Dagen länken byttes. En medlem som skrev med den gamla länken får inte den nya via sin egen sida.
alter table public.foreningar add column formular_bytt timestamptz;

create or replace function public.ny_formularnyckel(p_forening uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ny text := replace(gen_random_uuid()::text, '-', '');
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) or not public.ar_ordinarie(p_forening) then
    raise exception 'Bara ordinarie ledamöter kan byta formulärets länk' using errcode = '42501';
  end if;
  update public.foreningar set formular_nyckel = ny, formular_bytt = now() where id = p_forening;
  return ny;
end $$;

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
    'formular', case when fo.formular_bytt is null or a.skapad >= fo.formular_bytt then fo.formular_nyckel end,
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
    -- Ett svar som gick med e-post eller brev står kvar, också när styrelsen sedan skriver här. Ett telefonsamtal visas bara som att styrelsen ringde.
    'tidigt_svar', case when a.svar is not null and a.svar_via in ('epost', 'brev') then jsonb_build_object('via', a.svar_via, 'text', a.svar, 'nar', a.besvarad)
                        when a.svar_via = 'telefon' then jsonb_build_object('via', 'telefon', 'nar', a.besvarad) end,
    'meddelanden', coalesce((select jsonb_agg(jsonb_build_object('fran', x.fran, 'text', x.text, 'skapad', x.skapad) order by x.skapad, x.id)
                             from public.arende_meddelanden x where x.arende_id = a.id), '[]'::jsonb)
  );
end $$;

create or replace function public.min_koplats(p_nyckel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare k public.platsko; fo public.foreningar; r public.platsregler; pl public.platser;
begin
  k := public.platsko_for_lank(p_nyckel);
  select * into fo from public.foreningar where id = k.forening_id;
  select * into r from public.platsregler where forening_id = k.forening_id;
  if k.plats_id is not null then select * into pl from public.platser where id = k.plats_id; end if;
  return jsonb_build_object(
    'forening', fo.namn, 'samfallighet', fo.typ = 'samfallighet', 'formular', case when fo.formular_bytt is null or k.skapad >= fo.formular_bytt then fo.formular_nyckel end,
    'slag', k.slag, 'namn', k.namn, 'lagenhet', k.lagenhet, 'status', k.status, 'kodatum', k.kodatum, 'laddning', k.laddning, 'onskemal', k.onskemal,
    'nummer', case when k.status = 'star' then public.platsnummer(k.id) end,
    'antal', (select count(*) from public.platsko x where x.forening_id = k.forening_id and x.slag = k.slag and x.status in ('star', 'erbjuden', 'ja')),
    'svara_senast', k.svara_senast, 'fran', k.fran, 'avslutad', k.avslutad, 'epost', k.avisera_epost,
    'plats', case when pl.id is not null then jsonb_build_object('beteckning', pl.beteckning, 'laddning', pl.laddning, 'avgift', pl.avgift, 'avgift_per', pl.avgift_per,
               'ledig_fran', (select max(x.till) + 1 from public.platsinnehav x where x.plats_id = pl.id and x.till >= (now() at time zone 'Europe/Stockholm')::date)) end,
    'regler', r.regler, 'vid_nej', coalesce(r.vid_nej, 'behall'));
end $$;

/* ---------------------------------------------------------------- långa adresser */

-- I en samfällighet är det en adress eller en fastighet, och 20 tecken räcker inte till Trädgårdsmästarvägen 114 B.
alter table public.ansokningar drop constraint ansokningar_lagenhet_check, add constraint ansokningar_lagenhet_check check (length(btrim(lagenhet)) between 1 and 60);
alter table public.platsinnehav drop constraint platsinnehav_lagenhet_check, add constraint platsinnehav_lagenhet_check check (length(btrim(lagenhet)) between 1 and 60);
alter table public.platsko drop constraint platsko_lagenhet_check, add constraint platsko_lagenhet_check check (length(btrim(lagenhet)) between 1 and 60);

create or replace function public.skicka_arende(
  p_nyckel text, p_lagenhet text, p_namn text, p_kategori text, p_meddelande text,
  p_kontakt text default null, p_avisera boolean default false
) returns table (kod text, lank text, mejlad boolean)
language plpgsql security definer set search_path = '' as $$
declare
  f uuid;
  samf boolean;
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
  select id, typ = 'samfallighet' into f, samf from public.foreningar where formular_nyckel = p_nyckel and verifierad is not null;
  if not found then
    raise exception 'Formuläret hittades inte' using errcode = '22023';
  end if;
  if coalesce(length(trim(p_meddelande)), 0) = 0 or coalesce(length(trim(p_lagenhet)), 0) = 0 or coalesce(length(trim(p_namn)), 0) = 0 then
    raise exception 'Fyll i %, namn och meddelande', case when samf then 'adress' else 'lägenhet' end using errcode = '22023';
  end if;
  if length(p_meddelande) > 4000 then
    raise exception 'Meddelandet får vara högst 4 000 tecken. Korta det lite' using errcode = '22023';
  end if;
  if length(trim(p_lagenhet)) > 60 or length(trim(p_namn)) > 100 or length(v_kontakt) > 200 then
    raise exception '% är för lång. Korta uppgiften', case when length(trim(p_lagenhet)) > 60 then case when samf then 'Adressen' else 'Lägenheten' end
      when length(trim(p_namn)) > 100 then 'Raden med ditt namn' else 'Kontaktuppgiften' end using errcode = '22023';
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
    values (f, namn_kat || case when p_lagenhet ~ '[[:alpha:]]{3,}' then ' från ' else ' från lägenhet ' end || trim(p_lagenhet), p_kategori, 'formular', m, p_meddelande, trim(p_namn), v_kontakt,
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

/* ---------------------------------------------------------------- årets uppgifter */

-- Dagen i månaden som styrelsen valde. En uppgift den 31:a blir den 28 februari och sedan den 31 mars igen.
alter table public.arshjul add column dag_i_manaden smallint check (dag_i_manaden between 1 and 31);
update public.arshjul set dag_i_manaden = extract(day from datum);
create function public.arshjul_dag() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Bara arshjul_klart flyttar dagen utan att välja en ny.
  if coalesce(current_setting('styrsam.arshjul_flyttas', true), '') <> '1' then
    if tg_op = 'INSERT' or new.datum is distinct from old.datum then
      new.dag_i_manaden := extract(day from new.datum);
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.arshjul_dag() from public, anon, authenticated;
create trigger arshjul_dag before insert or update of datum on public.arshjul for each row execute function public.arshjul_dag();

-- Dagen skickas med, så att två som bockar av samma uppgift samtidigt inte hoppar över en gång.
drop function public.arshjul_klart(uuid);
create function public.arshjul_klart(p_uppgift uuid, p_datum date default null) returns date
language plpgsql security definer set search_path = '' as $$
declare
  u public.arshjul; jag uuid := public.min_person_id();
  idag date := (now() at time zone 'Europe/Stockholm')::date;
  man int; n int := 0; forsta date; nasta date;
begin
  select * into u from public.arshjul where id = p_uppgift for update;
  if not found or jag is null or u.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Uppgiften finns inte' using errcode = '42501';
  end if;
  if u.avslutad then
    raise exception 'Uppgiften är redan klar' using errcode = '22023';
  end if;
  if p_datum is not null and p_datum <> u.datum then
    raise exception 'Uppgiften är redan markerad som klar eller ändrad av någon annan. Titta på dagen i listan' using errcode = '22023';
  end if;
  man := case u.upprepning when 'manadsvis' then 1 when 'kvartalsvis' then 3 when 'arligen' then 12
           when 'vart_tredje_ar' then 36 when 'vart_sjatte_ar' then 72 when 'vart_tionde_ar' then 120 end;
  if man is null then
    update public.arshjul set avslutad = true, senast_klar = idag, klar_av = jag where id = u.id;
    return null;
  end if;
  forsta := date_trunc('month', u.datum)::date;
  loop
    n := n + 1;
    nasta := (forsta + make_interval(months => n * man))::date;
    nasta := nasta + least(coalesce(u.dag_i_manaden, extract(day from u.datum)::int),
                           extract(day from nasta + interval '1 month' - interval '1 day')::int) - 1;
    exit when nasta > idag or n >= 2400;
  end loop;
  perform set_config('styrsam.arshjul_flyttas', '1', true);
  update public.arshjul set datum = nasta, senast_klar = idag, klar_av = jag where id = u.id;
  perform set_config('styrsam.arshjul_flyttas', '', true);
  return nasta;
end $$;
revoke execute on function public.arshjul_klart(uuid, date) from public, anon;
grant execute on function public.arshjul_klart(uuid, date) to authenticated;

/* ---------------------------------------------------------------- besiktningar */

-- Intyget som redan hör till besiktningen får stå kvar när uppgifterna ändras, också om det ligger i papperskorgen.

create or replace function public.spara_besiktning(p_forening uuid, p_besiktning uuid, p_typ text, p_namn text, p_utford date, p_utford_av text,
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
        where d.id = p_dokument and d.forening_id = p_forening
          and (d.borttagen is null or exists (select 1 from public.besiktningar b where b.id = p_besiktning and b.forening_id = p_forening and b.dokument_id = d.id))) then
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
