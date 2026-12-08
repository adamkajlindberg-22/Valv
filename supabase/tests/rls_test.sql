-- Test av radnivåskyddet: förening A kan aldrig se eller ändra förening B:s data.
-- Kör: psql -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
-- Allt körs i en transaktion som rullas tillbaka. Ett fel stoppar körningen med "FEL: ...".
\set ON_ERROR_STOP on
\set QUIET on
begin;

-- ---------------------------------------------------------------- testdata (som administratör)
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000a1'), -- Birgitta, ordförande i A
  ('00000000-0000-0000-0000-0000000000b1'), -- Bengt, ordförande i B
  ('00000000-0000-0000-0000-0000000000c1'), -- Rut, revisor i A
  ('00000000-0000-0000-0000-0000000000d1'); -- Dag, avgick ur styrelsen i A i går

insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'Birgitta Holm', 'hmac-a'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'Bengt Ek', 'hmac-b'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'Rut Revisor', 'hmac-c'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'Dag Avgått', 'hmac-d');

insert into public.foreningar (id, namn, orgnr, typ) values
  ('20000000-0000-0000-0000-00000000000a', 'Brf Linden', '769600-1962', 'brf'),
  ('20000000-0000-0000-0000-00000000000b', 'Brf Eken', '769600-1975', 'brf');

insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran, mandat_till) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000a1', 'ordforande', true, current_date - 100, null),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-0000000000b1', 'ordforande', true, current_date - 100, null),
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000c1', 'revisor', false, current_date - 100, current_date + 100),
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000d1', 'ledamot', false, current_date - 400, current_date - 1);

-- En rad i varje tabell för båda föreningarna.
do $$
declare f uuid; m uuid; d uuid;
begin
  foreach f in array array['20000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000b']::uuid[] loop
    insert into public.medlemmar (forening_id, lagenhet, namn) values (f, '1101', 'Medlem');
    insert into public.moten (forening_id, typ, datum) values (f, 'styrelsemote', now()) returning id into m;
    insert into public.protokoll (forening_id, mote_id, text) values (f, m, 'Hemligt protokoll');
    insert into public.beslut (forening_id, mote_id, beslutstext) values (f, m, 'Ett beslut');
    insert into public.arenden (forening_id, rubrik) values (f, 'Ett ärende');
    insert into public.dokument (forening_id, filvag, typ, titel) values (f, f || '/stadgar.pdf', 'Stadgar', 'Stadgar');
    select id into d from public.dokument where forening_id = f;
    insert into public.avtal (forening_id, motpart, dokument_id, slut, uppsagningstid_manader) values (f, 'Städbolaget', d, '2027-03-31', 3);
    insert into public.leverantorer (forening_id, namn, bankgiro) values (f, 'Hissbolaget', '274-8810');
    insert into public.arshjul (forening_id, handelse, datum) values (f, 'Stämma', '2027-05-20');
    insert into public.underhall (forening_id, komponent, atgard, planerat_ar) values (f, 'Stammar', 'Byte', 2029);
    insert into public.utskick (forening_id, rubrik, innehall) values (f, 'Vatten', 'Vattnet stängs av');
  end loop;
end $$;

create temp table tabeller (namn text);
insert into tabeller values ('medlemmar'), ('moten'), ('protokoll'), ('beslut'), ('arenden'), ('dokument'),
  ('avtal'), ('leverantorer'), ('arshjul'), ('underhall'), ('utskick'), ('roller'), ('logg');
grant select on tabeller to authenticated;

-- ---------------------------------------------------------------- 1. Birgitta i A ser bara A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null

do $$
declare t text; n int;
begin
  select count(*) into n from public.foreningar;
  if n <> 1 then raise exception 'FEL: Birgitta ser % föreningar, väntat 1', n; end if;
  select count(*) into n from public.foreningar where id = '20000000-0000-0000-0000-00000000000b';
  if n <> 0 then raise exception 'FEL: Birgitta ser förening B'; end if;

  for t in select namn from tabeller loop
    execute format('select count(*) from public.%I where forening_id = %L', t, '20000000-0000-0000-0000-00000000000b') into n;
    if n <> 0 then raise exception 'FEL: Birgitta ser % rader i %.% för förening B', n, 'public', t; end if;
    execute format('select count(*) from public.%I where forening_id = %L', t, '20000000-0000-0000-0000-00000000000a') into n;
    if n = 0 then raise exception 'FEL: Birgitta ser inga rader i % för sin egen förening', t; end if;
  end loop;
  raise notice 'ok 1: förening A ser sina egna rader och inga från B i % tabeller', (select count(*) from tabeller);

  select count(*) into n from public.personer where namn = 'Bengt Ek';
  if n <> 0 then raise exception 'FEL: Birgitta ser en person som bara finns i B'; end if;
  select count(*) into n from public.avtal_uppsagning;
  if n <> 1 then raise exception 'FEL: vyn avtal_uppsagning visar % rader, väntat 1', n; end if;
  raise notice 'ok 2: personer och vyer i B syns inte';
end $$;

-- 3. Birgitta kan inte skriva i B
do $$
declare n int;
begin
  begin
    insert into public.protokoll (forening_id, mote_id, text)
      select '20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'Intrång';
    raise exception 'FEL: Birgitta kunde skapa ett protokoll i förening B';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.roller (forening_id, person_id, roll) values ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-0000000000a1', 'ordforande');
    raise exception 'FEL: Birgitta kunde ge sig själv en roll i förening B';
  exception when insufficient_privilege then null;
  end;
  update public.medlemmar set namn = 'Ändrad' where forening_id = '20000000-0000-0000-0000-00000000000b';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEL: Birgitta ändrade % medlemmar i B', n; end if;
  delete from public.protokoll where forening_id = '20000000-0000-0000-0000-00000000000b';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEL: Birgitta raderade protokoll i B'; end if;
  raise notice 'ok 3: förening A kan inte skapa, ändra eller radera i B';
end $$;

-- 4. Personnummer går aldrig att läsa
do $$
begin
  begin
    perform personnummer_hash from public.personer;
    raise exception 'FEL: personnummer_hash gick att läsa';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.personer set personnummer_hash = 'x' where auth_user_id = auth.uid();
    raise exception 'FEL: personnummer_hash gick att skriva';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 4: personnummer kan varken läsas eller skrivas av inloggade';
end $$;

-- 5. Loggen fylls av triggern och kan inte ändras
do $$
declare n int;
begin
  insert into public.arenden (forening_id, rubrik) values ('20000000-0000-0000-0000-00000000000a', 'Läckage i källaren');
  update public.arenden set status = 'pagar' where rubrik = 'Läckage i källaren';
  select count(*) into n from public.logg
    where tabell = 'arenden' and person_id = '10000000-0000-0000-0000-0000000000a1' and handling in ('insert', 'update');
  if n <> 2 then raise exception 'FEL: loggen har % rader för Birgittas ändringar, väntat 2', n; end if;
  select count(*) into n from public.logg where tabell = 'arenden' and handling = 'update' and andrade_falt = array['status'];
  if n <> 1 then raise exception 'FEL: loggen visar inte vilket fält som ändrades'; end if;
  begin
    delete from public.logg;
    raise exception 'FEL: loggen gick att radera';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.logg (forening_id, tabell, handling) values ('20000000-0000-0000-0000-00000000000a', 'falsk', 'insert');
    raise exception 'FEL: någon kunde skriva direkt i loggen';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 5: varje ändring loggas med person och fält, och loggen kan inte ändras';
end $$;

-- 6. Ett justerat protokoll går inte att ändra
do $$
begin
  update public.protokoll set status = 'justerat' where forening_id = '20000000-0000-0000-0000-00000000000a';
  begin
    update public.protokoll set text = 'Efterhandsändring' where forening_id = '20000000-0000-0000-0000-00000000000a';
    raise exception 'FEL: ett justerat protokoll gick att ändra';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 6: justerade protokoll är låsta';
end $$;

-- ---------------------------------------------------------------- 7. Revisorn läser men skriver inte
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true) \g /dev/null
do $$
declare n int;
begin
  select count(*) into n from public.protokoll;
  if n <> 1 then raise exception 'FEL: revisorn ser % protokoll, väntat 1', n; end if;
  begin
    insert into public.beslut (forening_id, beslutstext) values ('20000000-0000-0000-0000-00000000000a', 'Revisorn bestämmer');
    raise exception 'FEL: revisorn kunde skapa ett beslut';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 7: revisorn kan läsa men inte skriva';
end $$;

-- ---------------------------------------------------------------- 8. Avgången ledamot har ingen behörighet
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true) \g /dev/null
do $$
declare n int;
begin
  select count(*) into n from public.protokoll;
  if n <> 0 then raise exception 'FEL: en avgången ledamot ser % protokoll', n; end if;
  raise notice 'ok 8: när mandatet gått ut försvinner behörigheten, arkivet stannar hos föreningen';
end $$;

-- ---------------------------------------------------------------- 9. Den som inte är inloggad ser ingenting
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
begin
  begin
    perform 1 from public.foreningar;
    raise exception 'FEL: anonym användare kunde läsa föreningar';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 9: utan inloggning går ingenting att läsa';
end $$;

-- ---------------------------------------------------------------- 10. Välkomstguiden skapar förening och ordföranderoll
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
declare ny uuid; n int;
begin
  ny := public.skapa_forening('Brf Ny', '769600-2024');
  select count(*) into n from public.roller where forening_id = ny and roll = 'ordforande';
  if n <> 1 then raise exception 'FEL: skapa_forening gav ingen ordföranderoll'; end if;
  select count(*) into n from public.foreningar;
  if n <> 2 then raise exception 'FEL: Bengt ser % föreningar, väntat 2', n; end if;
  raise notice 'ok 10: välkomstguiden skapar föreningen och gör skaparen till ordförande';
end $$;

rollback;
\echo 'Alla tester av radnivåskyddet gick igenom.'
