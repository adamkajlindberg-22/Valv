-- Testar det riktiga lägets flöde mot databasen: testföreningen läggs in, kassören loggar in,
-- ser fakturorna, attesterar, bekräftar ett nytt bankgiro, attesterar igen och avslutar ett ärende. Samma frågor som appen ställer.
-- Kör efter migreringarna: psql -v ON_ERROR_STOP=1 -f supabase/tests/live_flode_test.sql
\set QUIET on
begin;
-- Supabase har e-post på användarna. Den lokala ersättningen har det inte.
alter table auth.users add column if not exists email text;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000aa01', 'kassor@exempel.se');
-- Ingen adress anges: skriptet väljer den enda användaren, så som det körs i Supabase.
\ir ../seed/testforening.sql

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000aa01"}', true) \g /dev/null
do $$
declare jag uuid; f uuid; n int; x uuid; lev uuid;
begin
  -- hamtaMig: personen och föreningen via rollen
  select id into jag from public.personer where auth_user_id = '00000000-0000-0000-0000-00000000aa01';
  select r.forening_id into f from public.roller r join public.foreningar fo on fo.id = r.forening_id
   where r.person_id = jag and r.roll = 'kassor' and fo.namn = 'Brf Testlinden';
  if jag is null or f is null then raise exception 'FEL: kassören hittar inte sig själv eller föreningen'; end if;
  if (select namn from public.personer where id = jag) <> 'Kassor' then raise exception 'FEL: förnamnet togs inte från e-postadressen'; end if;
  if (select grans from public.attestordning where forening_id = f) <> 25000 then raise exception 'FEL: attestgränsen syns inte'; end if;

  -- hamtaFakturor: fyra fakturor, en spärrad, en med Annas attest
  select count(*) into n from public.fakturor where forening_id = f and status in ('sparrad', 'att_attestera', 'attesterad');
  if n <> 4 then raise exception 'FEL: kassören ser % fakturor, väntat 4', n; end if;
  if (select status from public.fakturor where fakturanummer = 'T-1003') <> 'sparrad' then raise exception 'FEL: fakturan med nytt bankgiro är inte spärrad'; end if;
  if (select count(*) from public.attester a join public.fakturor fa on fa.id = a.faktura_id where fa.fakturanummer = 'T-1004') <> 1 then
    raise exception 'FEL: Annas attest syns inte';
  end if;
  -- hamtaNamn: Anna syns som ledamot i samma förening
  if not exists (select 1 from public.personer where namn = 'Anna Testsson') then raise exception 'FEL: Annas namn syns inte'; end if;

  -- attestera: liten faktura blir klar direkt, stor blir klar med Annas och kassörens attest
  insert into public.attester (forening_id, faktura_id) select f, id from public.fakturor where fakturanummer = 'T-1001';
  insert into public.attester (forening_id, faktura_id) select f, id from public.fakturor where fakturanummer = 'T-1004';
  if (select count(*) from public.fakturor where fakturanummer in ('T-1001', 'T-1004') and status = 'attesterad') <> 2 then
    raise exception 'FEL: attesterna gav inte status attesterad';
  end if;

  -- bekraftaBankgiro: samtalet sparas, sedan bekräftas bankgirot, sedan krävs två attester
  select id, leverantor_id into x, lev from public.fakturor where fakturanummer = 'T-1003';
  insert into public.leverantorskontroller (forening_id, leverantor_id, typ, resultat, detalj, kalla)
    values (f, lev, 'ringd_pa_avtalets_nummer', 'stammer', 'Bankgiro 5512-0937 bekräftat i telefon på avtalets nummer', 'ledamot');
  perform public.bekrafta_bankgiro(x);
  insert into public.attester (forening_id, faktura_id) values (f, x);
  if (select status from public.fakturor where id = x) <> 'att_attestera' then
    raise exception 'FEL: första betalningen till det nya bankgirot räckte med en attest';
  end if;
  -- hamtaArenden: tre öppna ärenden från formuläret, det äldsta först; ett avslutat
  if (select count(*) from public.arenden where forening_id = f and status <> 'klart') <> 3 then raise exception 'FEL: kassören ser inte tre öppna ärenden'; end if;
  if (select avslutad from public.arenden where rubrik = 'Felanmälan från lägenhet 1101') is null then raise exception 'FEL: det avslutade ärendet saknar dag'; end if;
  -- avslutaArende: status klart, databasen sätter dagen och kassören som ansvarig
  update public.arenden set status = 'klart' where forening_id = f and rubrik = 'Fråga från lägenhet 1204';
  if (select ansvarig_person_id from public.arenden where rubrik = 'Fråga från lägenhet 1204') <> jag then raise exception 'FEL: kassören blev inte ansvarig för det avslutade ärendet'; end if;
  -- hamtaFormularNyckel: kassören ser länken till medlemmarnas formulär
  if (select formular_nyckel from public.foreningar where id = f) is null then raise exception 'FEL: kassören ser inte formulärets nyckel'; end if;
  raise notice 'ok: kassören loggar in, ser fakturorna, attesterar, bekräftar ett nytt bankgiro och avslutar ett ärende, precis som i appen';
end $$;
reset role;

-- Medlemmens väg in: formuläret visar föreningens namn och ärendet hamnar hos kassören.
select set_config('valv.nyckel', (select formular_nyckel from public.foreningar where orgnr = '769699-0001'), true) \g /dev/null
set local role anon;
do $$
declare k text := current_setting('valv.nyckel');
begin
  if public.formular_forening(k) <> 'Brf Testlinden' then raise exception 'FEL: formuläret visar fel förening'; end if;
  if length(public.lamna_arende(k, '1402', 'Prova Lind', 'fraga', 'När sotas ventilationen?')) <> 6 then raise exception 'FEL: inget ärendenummer'; end if;
end $$;
reset role;
set local role authenticated;
do $$
begin
  if not exists (select 1 from public.arenden where rubrik = 'Fråga från lägenhet 1402' and avsandare_namn = 'Prova Lind') then
    raise exception 'FEL: ärendet från formuläret syns inte för kassören';
  end if;
  raise notice 'ok: ett ärende från formuläret hamnar hos styrelsen';
end $$;
reset role;

-- Kassören bjuder in en ny ledamot. Servern låser inbjudan och skapar kontot, ledamoten tackar ja.
create temp table inb_flode (nyckel text);
grant select, insert on inb_flode to authenticated, service_role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000aa01"}', true) \g /dev/null
do $$
declare f uuid := (select id from public.foreningar where orgnr = '769699-0001');
begin
  -- hamtaStyrelsen: kassören och Anna syns med namn och roll
  if (select count(*) from public.roller r join public.personer p on p.id = r.person_id where r.forening_id = f) <> 2 then
    raise exception 'FEL: styrelsen syns inte med namn';
  end if;
  if not public.far_hantera_roller(f) then raise exception 'FEL: kassören som firmatecknare får inte bjuda in'; end if;
  insert into inb_flode values (public.bjud_in(f, 'ledamot', 'ny.ledamot@exempel.se'));
  if (select count(*) from public.inbjudningar where forening_id = f and anvand is null) <> 1 then raise exception 'FEL: inbjudan syns inte'; end if;
end $$;
reset role;
set local role service_role;
do $$ begin if not public.reservera_inbjudan((select nyckel from inb_flode), 'ny.ledamot@exempel.se') then raise exception 'FEL: servern kunde inte låsa inbjudan'; end if; end $$;
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000aa02', 'ny.ledamot@exempel.se');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000aa02"}', true) \g /dev/null
do $$
begin
  if public.tacka_ja((select nyckel from inb_flode), 'Ny Ledamot') is null then raise exception 'FEL: tacka ja gav ingen förening'; end if;
  if not exists (select 1 from public.fakturor) then raise exception 'FEL: den nya ledamoten ser inte föreningens fakturor'; end if;
  raise notice 'ok: kassören bjuder in en ledamot, som tackar ja och ser föreningen';
end $$;
reset role;
rollback;
