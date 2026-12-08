-- Testar det riktiga lägets flöde mot databasen: testföreningen läggs in, kassören loggar in,
-- ser fakturorna, attesterar, bekräftar ett nytt bankgiro och attesterar igen. Samma frågor som appen ställer.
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
  raise notice 'ok: kassören loggar in, ser fakturorna, attesterar och bekräftar ett nytt bankgiro, precis som i appen';
end $$;
reset role;
rollback;
