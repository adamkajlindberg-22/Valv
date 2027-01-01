-- Test av radnivåskyddet: förening A kan aldrig se eller ändra förening B:s data.
-- Kör: psql -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
-- Allt körs i en transaktion som rullas tillbaka. Ett fel stoppar körningen med "FEL: ...".
\set ON_ERROR_STOP on
\set QUIET on
begin;

-- Funktioner som appen inte använder är stängda. De öppnas här, bara i testet, så att deras egna regler fortsätter att provas.
do $$ begin
  if has_function_privilege('anon', 'public.hamta_profil(text)', 'execute') or has_function_privilege('authenticated', 'public.hamta_profil(text)', 'execute')
     or has_function_privilege('authenticated', 'public.skapa_profillank(uuid, text)', 'execute') or has_function_privilege('authenticated', 'public.jamfor_avtal(uuid, text)', 'execute') then
    raise exception 'FEL: en funktion som appen inte använder är öppen';
  end if;
end $$;
grant execute on function public.hamta_profil(text) to anon, authenticated;
grant execute on function public.skapa_profillank(uuid, text), public.jamfor_avtal(uuid, text) to authenticated;

-- Testerna körs på databasens egen klocka, UTC, som i driften. Dagens datum är ändå den svenska dagen, som i appen.
-- Förut ställde testerna om klockan till svensk tid, och då syntes det inte att funktionerna räknade på UTC.
set local timezone = 'UTC';
create function pg_temp.idag() returns date language sql stable as $$ select (now() at time zone 'Europe/Stockholm')::date $$;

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

insert into public.foreningar (id, namn, orgnr, typ, verifierad) values
  ('20000000-0000-0000-0000-00000000000a', 'Brf Linden', '769600-1962', 'brf', now()),
  ('20000000-0000-0000-0000-00000000000b', 'Brf Eken', '769600-1975', 'brf', now());

insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran, mandat_till) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000a1', 'ordforande', true, pg_temp.idag() - 100, null),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-0000000000b1', 'ordforande', true, pg_temp.idag() - 100, null),
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000c1', 'revisor', false, pg_temp.idag() - 100, pg_temp.idag() + 100),
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000d1', 'ledamot', false, pg_temp.idag() - 400, pg_temp.idag() - 1);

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
-- Adressen går inte att läsa med en inloggning, så testerna frågar som ägare.
create function pg_temp.epost(u uuid) returns text language sql security definer as $$ select epost from public.personer where auth_user_id = u $$;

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
  delete from public.beslut where forening_id = '20000000-0000-0000-0000-00000000000b';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEL: Birgitta raderade beslut i B'; end if;
  -- Protokoll ändras bara genom funktionerna, så att ingen kan radera ett protokoll direkt.
  begin
    delete from public.protokoll where forening_id = '20000000-0000-0000-0000-00000000000b';
    raise exception 'FEL: Birgitta kunde radera protokoll direkt';
  exception when insufficient_privilege then null;
  end;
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

-- 6. Bara BankID-signaturer kan justera ett protokoll, och sedan är det låst
do $$
declare p uuid;
begin
  begin
    update public.protokoll set status = 'justerat' where forening_id = '20000000-0000-0000-0000-00000000000a';
    raise exception 'FEL: en ledamot kunde själv sätta protokollet som justerat';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.protokoll (forening_id, mote_id, text, status, signaturer)
      select forening_id, id, 'Falskt', 'justerat', '[{"namn":"Påhittad"}]' from public.moten where forening_id = '20000000-0000-0000-0000-00000000000a';
    raise exception 'FEL: ett färdigjusterat protokoll kunde skapas';
  exception when insufficient_privilege then null;
  end;
  select id into p from public.protokoll where forening_id = '20000000-0000-0000-0000-00000000000a';
  begin
    perform public.skicka_for_justering(p);
    raise exception 'FEL: en ledamot kunde göra protokollet klart utan att besluten lades in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.registrera_justering(p, '[{"a":1},{"b":2}]');
    raise exception 'FEL: en ledamot kunde registrera signaturer själv';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select public.skicka_for_justering(id) from public.protokoll where forening_id = '20000000-0000-0000-0000-00000000000a' \g /dev/null
select public.registrera_justering(id, '[{"namn":"Erik"},{"namn":"Anna"}]') from public.protokoll where forening_id = '20000000-0000-0000-0000-00000000000a' \g /dev/null
set local role authenticated;
do $$
begin
  begin
    update public.protokoll set text = 'Efterhandsändring' where forening_id = '20000000-0000-0000-0000-00000000000a';
    raise exception 'FEL: ett justerat protokoll gick att ändra';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 6: bara servern registrerar BankID-justering, och justerade protokoll är låsta';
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
begin
  if has_function_privilege('authenticated', 'public.skapa_forening(text, text, text)', 'execute') then
    raise exception 'FEL: en inloggad kan själv lägga upp en förening';
  end if;
end $$;
-- Funktionen finns kvar för servern. Resten av testerna bygger på föreningen den skapar.
reset role;
do $$
declare ny uuid := public.skapa_forening('Brf Ny', '769600-2024'); n int;
begin
  select count(*) into n from public.roller where forening_id = ny and roll = 'ordforande';
  if n <> 1 then raise exception 'FEL: skapa_forening gav ingen ordföranderoll'; end if;
end $$;
set local role authenticated;
do $$
declare n int;
begin
  select count(*) into n from public.foreningar;
  if n <> 2 then raise exception 'FEL: Bengt ser % föreningar, väntat 2', n; end if;
  raise notice 'ok 10: bara servern lägger upp föreningar, och den som läggs upp blir ordförande';
end $$;

-- ---------------------------------------------------------------- 11. Lån och nyckeltal följer samma skydd
reset role;
create temp table lank (nyckel text);
grant select, insert on lank to authenticated, anon;
insert into public.arsbokslut (forening_id, ar, boarea_bostadsratt, arsavgifter, totala_intakter, skuld, sparande, energikostnad)
  values ('20000000-0000-0000-0000-00000000000a', 2025, 2940, 2380000, 2600000, 18600000, 630000, 980000);
insert into public.foreningsprofil (forening_id, fakta, godkand_datum)
  values ('20000000-0000-0000-0000-00000000000a', '[{"fraga":"Pågående tvister","svar":"Inga"}]', pg_temp.idag());
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare n int; k numeric;
begin
  insert into public.lan (forening_id, namn, belopp, ranta) values ('20000000-0000-0000-0000-00000000000a', 'Lån 1', 6200000, 2.85);
  select rantekanslighet_procent into k from public.nyckeltal where forening_id = '20000000-0000-0000-0000-00000000000a';
  if k <> 7.8 then raise exception 'FEL: räntekänsligheten blev %, väntat 7.8', k; end if;
  begin
    insert into public.lan (forening_id, namn, belopp, ranta) values ('20000000-0000-0000-0000-00000000000b', 'Smuggellån', 1, 1);
    raise exception 'FEL: A kunde lägga ett lån i B';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.logg where tabell = 'lan';
  if n <> 1 then raise exception 'FEL: lånet loggades inte'; end if;
  raise notice 'ok 11: lån och nyckeltal skyddas och loggas som allt annat';
end $$;

-- ---------------------------------------------------------------- 12. Bara styrelsen kan dela föreningsprofilen
do $$
declare nyckel text; n int;
begin
  nyckel := public.skapa_profillank('20000000-0000-0000-0000-00000000000a', 'Mäklarfirman');
  if length(nyckel) <> 64 then raise exception 'FEL: nyckeln har fel längd'; end if;
  insert into lank values (nyckel);
  select count(*) into n from public.profil_delningar where nyckel_hash = convert_to(nyckel, 'UTF8');
  if n <> 0 then raise exception 'FEL: nyckeln sparades i klartext'; end if;
  begin
    insert into public.profil_delningar (forening_id, nyckel_hash) values ('20000000-0000-0000-0000-00000000000a', '\x00');
    raise exception 'FEL: en länk kunde skapas utan funktionen';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.skapa_profillank('20000000-0000-0000-0000-00000000000b');
    raise exception 'FEL: A kunde dela B:s profil';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true) \g /dev/null
do $$
begin
  begin
    perform public.skapa_profillank('20000000-0000-0000-0000-00000000000a');
    raise exception 'FEL: revisorn kunde dela profilen';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 12: bara styrelsen kan dela profilen, och nyckeln sparas bara som hash';
end $$;

-- ---------------------------------------------------------------- 13. Mäklaren ser profilen och inget annat
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare p jsonb; nyckel text;
begin
  select l.nyckel into nyckel from lank l;
  p := public.hamta_profil(nyckel);
  if p #>> '{forening,namn}' <> 'Brf Linden' then raise exception 'FEL: profilen kom inte fram: %', p; end if;
  if (p #>> '{nyckeltal,skuld_per_kvm}')::numeric <> 6327 then raise exception 'FEL: nyckeltalen saknas i profilen'; end if;
  if p::text ilike '%protokoll%' or p::text ilike '%Medlem%' then raise exception 'FEL: profilen läcker annat än profilen'; end if;
  if public.hamta_profil(repeat('0', 64)) is not null then raise exception 'FEL: en påhittad nyckel gav en profil'; end if;
  if public.hamta_profil(null) is not null then raise exception 'FEL: tom nyckel gav en profil'; end if;
  begin
    perform 1 from public.profil_delningar;
    raise exception 'FEL: anonym kunde läsa länkarna';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update public.profil_delningar set giltig_till = now() - interval '1 minute';
set local role anon;
do $$
begin
  if public.hamta_profil((select nyckel from lank)) is not null then raise exception 'FEL: en utgången länk fungerade'; end if;
  raise notice 'ok 13: mäklaren ser bara profilen, utgångna och påhittade länkar ger ingenting';
end $$;

-- ---------------------------------------------------------------- 14. Visningar loggas och kan läsas av föreningen
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare n int;
begin
  select count(*) into n from public.profil_visningar;
  if n <> 1 then raise exception 'FEL: % visningar loggade, väntat 1', n; end if;
  begin
    insert into public.profil_visningar (delning_id, forening_id) select id, forening_id from public.profil_delningar;
    raise exception 'FEL: visningsloggen gick att skriva i';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 14: varje visning av profilen loggas och loggen kan inte ändras';
end $$;

-- ---------------------------------------------------------------- 15. Ingen kan kapa en annan förenings organisationsnummer
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
reset role;
create temp table falsk_id (id uuid);
grant select on falsk_id to authenticated;
insert into falsk_id select public.skapa_forening('Falska Linden', '769600-1962');
set local role authenticated;
do $$
declare falsk uuid := (select id from falsk_id); n int;
begin
  -- Ett påhittat anspråk ger bara ett tomt, overifierat skal. Det avslöjar inget och stänger inte ute den riktiga föreningen.
  select count(*) into n from public.foreningar where id = falsk and verifierad is null;
  if n <> 1 then raise exception 'FEL: anspråket blev verifierat'; end if;
  select count(*) into n from public.roller where forening_id = falsk and firmatecknare;
  if n <> 0 then raise exception 'FEL: den som skapar en förening blir firmatecknare utan kontroll'; end if;
  select count(*) into n from public.protokoll where forening_id = '20000000-0000-0000-0000-00000000000a';
  if n <> 0 then raise exception 'FEL: anspråket gav åtkomst till den riktiga föreningen'; end if;
  begin
    update public.foreningar set orgnr = '769699-9999' where id = '20000000-0000-0000-0000-00000000000b';
    raise exception 'FEL: styrelsen kunde byta organisationsnummer';
  exception when insufficient_privilege then null;
  end;
  update public.foreningar set adress = 'Ekvägen 1' where id = '20000000-0000-0000-0000-00000000000b';
  begin
    insert into public.personer (auth_user_id, namn, inloggningssatt) values (auth.uid(), 'Bengt igen', 'bankid');
    raise exception 'FEL: en användare kunde själv påstå att den loggat in med BankID';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 15: organisationsnummer och BankID-status kan inte förfalskas';
end $$;

-- ---------------------------------------------------------------- 16. Roller ges bara genom inbjudan som personen själv tackar ja till
reset role;
update auth.users set email = 'dag@exempel.se' where id = '00000000-0000-0000-0000-0000000000d1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare nyckel text; n int;
begin
  nyckel := public.bjud_in('20000000-0000-0000-0000-00000000000a', 'ledamot', ' Dag@Exempel.se ');
  if (select epost from public.inbjudningar where nyckel_hash = sha256(convert_to(nyckel, 'UTF8'))) <> 'dag@exempel.se' then
    raise exception 'FEL: inbjudan sparade inte adressen';
  end if;
  begin
    perform public.bjud_in('20000000-0000-0000-0000-00000000000a', 'ledamot', 'ingen adress');
    raise exception 'FEL: en inbjudan utan riktig adress godtogs';
  exception when invalid_parameter_value then null;
  end;
  insert into lank values (nyckel);
  update public.roller set mandat_till = pg_temp.idag() + 9999 where person_id = public.min_person_id();
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEL: man kunde ändra sin egen roll'; end if;
  begin
    update public.roller set firmatecknare = true where forening_id = '20000000-0000-0000-0000-00000000000a';
    raise exception 'FEL: firmateckning kunde sättas utan Bolagsverket';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.personer where namn = 'Bengt Ek';
  if n <> 0 then raise exception 'FEL: Birgitta ser Bengt i en annan förening'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true) \g /dev/null
do $$
begin
  begin
    perform public.bjud_in('20000000-0000-0000-0000-00000000000a', 'ordforande', 'rut@exempel.se');
    raise exception 'FEL: revisorn kunde bjuda in';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true) \g /dev/null
do $$
declare n int; k text;
begin
  for k in select nyckel from lank loop
    begin perform public.tacka_ja(k); exception when invalid_parameter_value then null; end;
  end loop;
  select count(*) into n from public.protokoll;
  if n <> 1 then raise exception 'FEL: Dag fick ingen behörighet efter att ha tackat ja'; end if;
  begin
    perform public.tacka_ja((select nyckel from lank limit 1));
    perform public.tacka_ja(repeat('a', 64));
    raise exception 'FEL: en använd eller påhittad inbjudan fungerade';
  exception when invalid_parameter_value then null;
  end;
  raise notice 'ok 16: roller ges bara via inbjudan, och ingen kan ändra sin egen roll';
end $$;

-- ---------------------------------------------------------------- 17. Föreningen står aldrig utan ordförande
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
begin
  begin
    delete from public.roller where person_id = public.min_person_id() and forening_id = '20000000-0000-0000-0000-00000000000a';
    set constraints all immediate;
    raise exception 'FEL: den sista ordföranden kunde ta bort sig själv';
  exception when insufficient_privilege then null;
  end;
  set constraints all deferred;
  raise notice 'ok 17: föreningen kan inte bli utan någon som hanterar roller';
end $$;

-- ---------------------------------------------------------------- 18. Rader kan inte peka in i en annan förening
reset role;
do $$
declare b uuid;
begin
  select id into b from public.moten where forening_id = '20000000-0000-0000-0000-00000000000b';
  begin
    insert into public.protokoll (forening_id, mote_id, text) values ('20000000-0000-0000-0000-00000000000a', b, 'Pekar på B');
    raise exception 'FEL: ett protokoll i A kunde peka på ett möte i B';
  exception when foreign_key_violation then null;
  end;
  perform public.verifiera_forening('20000000-0000-0000-0000-00000000000a', array['10000000-0000-0000-0000-0000000000a1']::uuid[]);
  if exists (select 1 from public.foreningar where orgnr = '769600-1962' and verifierad is null) then
    raise exception 'FEL: falska anspråk blev kvar efter verifieringen';
  end if;
  raise notice 'ok 18: rader kan inte peka på något i en annan förening, och falska anspråk rensas';
end $$;

-- ---------------------------------------------------------------- 19. Föreningar och personer går att radera helt (GDPR)
do $$
declare n int;
begin
  update public.protokoll set status = 'for_justering' where forening_id = '20000000-0000-0000-0000-00000000000b';
  perform public.registrera_justering(id, '[{"x":1},{"y":2}]') from public.protokoll where forening_id = '20000000-0000-0000-0000-00000000000b';
  delete from public.foreningar where id = '20000000-0000-0000-0000-00000000000b';
  select count(*) into n from public.logg where forening_id = '20000000-0000-0000-0000-00000000000b';
  if n <> 0 then raise exception 'FEL: % loggrader blev kvar efter att föreningen togs bort', n; end if;
  delete from public.personer where namn in ('Rut Revisor', 'Dag Avgått');
  set constraints all immediate;
  select count(*) into n from public.logg where person_id is null;
  if n = 0 then raise exception 'FEL: loggen behöll inte raderna utan person'; end if;
  raise notice 'ok 19: en förening eller en person kan raderas helt, loggen behåller bara att något hände';
end $$;

-- ---------------------------------------------------------------- 20. Medlemmarnas formulär
reset role;
create temp table formular (nyckel text, ref text);
insert into formular select formular_nyckel, null from public.foreningar where id = '20000000-0000-0000-0000-00000000000a';
grant select, update on formular to anon, authenticated;
set local role anon;
do $$
declare n int; k text := (select nyckel from formular);
begin
  update formular set ref = public.lamna_arende(k, '1101', 'Lars Berg', 'felanmalan', 'Kranen i tvättstugan droppar', '070-000 00 00');
  if (select length(ref) from formular) <> 6 then raise exception 'FEL: formuläret gav inget referensnummer'; end if;
  begin
    perform public.lamna_arende(repeat('0', 32), '1101', 'Lars', 'fraga', 'Hej');
    raise exception 'FEL: formuläret tog emot ett meddelande med fel nyckel';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lamna_arende(k, '1101', 'Lars', 'fraga', '   ');
    raise exception 'FEL: formuläret tog emot ett tomt meddelande';
  exception when invalid_parameter_value then null;
  end;
  begin
    select count(*) into n from public.arenden;
    raise exception 'FEL: någon utan inloggning kunde läsa ärenden';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 20: medlemmar kan lämna ärenden utan att logga in, men inte läsa något';
end $$;

-- Ärendet hamnar hos styrelsen, kopplat till rätt medlem.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
begin
  if not exists (select 1 from public.arenden where kanal = 'formular' and medlem_id is not null and rubrik = 'Felanmälan från lägenhet 1101') then
    raise exception 'FEL: ärendet från formuläret syns inte för styrelsen eller saknar medlem';
  end if;
end $$;

-- ---------------------------------------------------------------- 21. Formuläret tål inte att fyllas automatiskt
reset role;
set local role anon;
do $$
declare k text := (select nyckel from formular);
begin
  for i in 1..39 loop
    perform public.lamna_arende(k, '1101', 'Robot', 'ovrigt', 'Meddelande ' || i);
  end loop;
  begin
    perform public.lamna_arende(k, '1101', 'Robot', 'ovrigt', 'Ett för mycket');
    raise exception 'FEL: formuläret tog emot fler än 40 meddelanden i timmen';
  exception when program_limit_exceeded then null;
  end;
  raise notice 'ok 21: en liten förening tar emot högst 40 meddelanden i timmen i formuläret';
end $$;

-- ---------------------------------------------------------------- 22. Stämman: fullmakter och digital stämma
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare s uuid; m uuid := (select id from public.medlemmar where forening_id = '20000000-0000-0000-0000-00000000000a' limit 1);
begin
  begin
    insert into public.stammor (forening_id, form) values ('20000000-0000-0000-0000-00000000000a', 'digital');
    raise exception 'FEL: en helt digital stämma skapades utan stöd i stadgarna';
  exception when check_violation then null;
  end;
  insert into public.stammor (forening_id, form) values ('20000000-0000-0000-0000-00000000000a', 'hybrid') returning id into s;
  begin
    insert into public.fullmakter (forening_id, stamma_id, medlem_id, ombud_namn, utfardad, giltig_till)
      values ('20000000-0000-0000-0000-00000000000a', s, m, 'Ombud', pg_temp.idag(), pg_temp.idag() + 400);
    raise exception 'FEL: en fullmakt fick gälla längre än ett år';
  exception when check_violation then null;
  end;
  insert into public.fullmakter (forening_id, stamma_id, medlem_id, ombud_namn, giltig_till)
    values ('20000000-0000-0000-0000-00000000000a', s, m, 'Ombud', pg_temp.idag() + 60);
  begin
    update public.fullmakter set bankid_signerad = now() where stamma_id = s;
    raise exception 'FEL: en styrelseledamot kunde markera en fullmakt som signerad med BankID';
  exception when insufficient_privilege then null;
  end;
  insert into public.motioner (forening_id, stamma_id, medlem_id, rubrik, text)
    values ('20000000-0000-0000-0000-00000000000a', s, m, 'Laddplatser', 'Jag föreslår laddplatser på gården.');
  insert into public.omrostningar (forening_id, stamma_id, fraga, oppen) values ('20000000-0000-0000-0000-00000000000a', s, 'Laddplatser?', true);
  raise notice 'ok 22: digital stämma kräver stadgestöd, fullmakter gäller högst ett år och BankID sätts av servern';
end $$;

-- ---------------------------------------------------------------- 23. Omröstning: en röst per medlem, och valet är hemligt
do $$
declare o uuid := (select id from public.omrostningar limit 1); m uuid := (select id from public.medlemmar where forening_id = '20000000-0000-0000-0000-00000000000a' limit 1); n int;
begin
  begin
    perform public.registrera_rost(o, m, 'ja');
    raise exception 'FEL: en inloggad kunde registrera en röst utan BankID-kontroll på servern';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.roster;
    raise exception 'FEL: en inloggad kunde läsa enskilda röster';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
declare o uuid := (select id from public.omrostningar limit 1); m uuid := (select id from public.medlemmar where forening_id = '20000000-0000-0000-0000-00000000000a' limit 1);
begin
  perform public.registrera_rost(o, m, 'ja');
  begin
    perform public.registrera_rost(o, m, 'nej');
    raise exception 'FEL: samma medlem kunde rösta två gånger';
  exception when unique_violation then null;
  end;
  update public.omrostningar set oppen = false where id = o;
  insert into public.medlemmar (forening_id, lagenhet, namn) values ('20000000-0000-0000-0000-00000000000a', '1102', 'Sen medlem') returning id into m;
  begin
    perform public.registrera_rost(o, m, 'ja');
    raise exception 'FEL: en röst registrerades i en stängd omröstning';
  exception when invalid_parameter_value then null;
  end;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare n bigint;
begin
  select antal into n from public.rostresultat((select id from public.omrostningar limit 1)) where val = 'ja';
  if n is distinct from 1 then raise exception 'FEL: resultatet visar % ja-röster, väntat 1', n; end if;
  raise notice 'ok 23: en röst per medlem, bara när omröstningen är öppen, och styrelsen ser bara resultatet';
end $$;
reset role;

-- ---------------------------------------------------------------- 24. Avtalskollen: styrelsen sätter pris och väljer att dela
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
begin
  update public.avtal set kategori = 'stadning', kostnad_per_ar = 120000 where forening_id = '20000000-0000-0000-0000-00000000000a';
  insert into public.arsbokslut (forening_id, ar, boarea_bostadsratt, arsavgifter, totala_intakter, skuld, sparande, energikostnad)
    values ('20000000-0000-0000-0000-00000000000a', 2026, 3000, 2400000, 2600000, 18000000, 600000, 980000)
    on conflict (forening_id, ar) do update set boarea_bostadsratt = excluded.boarea_bostadsratt;
  begin
    perform * from public.jamfor_avtal('20000000-0000-0000-0000-00000000000a', 'stadning');
    raise exception 'FEL: en förening som inte delar sina priser fick se andras';
  exception when sqlstate 'VA001' then null;
  end;
  update public.foreningar set delar_jamforelser = true where id = '20000000-0000-0000-0000-00000000000a';
  if not (select delar_jamforelser from public.foreningar where id = '20000000-0000-0000-0000-00000000000a') then
    raise exception 'FEL: styrelsen kunde inte slå på jämförelser';
  end if;
  raise notice 'ok 24: styrelsen sätter avtalets pris och väljer själv att dela det';
end $$;

-- ---------------------------------------------------------------- 25. Jämförelsen visar aldrig en enskild förening
reset role;
do $$
declare i int; f uuid;
begin
  for i in 1..6 loop
    insert into public.foreningar (namn, orgnr, typ, verifierad, delar_jamforelser)
      values ('Brf Jämförelse ' || i, '769700-00' || lpad(i::text, 2, '0'), 'brf', case when i = 6 then null else now() end, true)
      returning id into f;
    insert into public.avtal (forening_id, motpart, kategori, kostnad_per_ar) values (f, 'Städ ' || i, 'stadning', 30000 * i);
    insert into public.arsbokslut (forening_id, ar, boarea_bostadsratt, arsavgifter, totala_intakter, skuld, sparande, energikostnad)
      values (f, 2025, 1000, 1, 1, 1, 1, 1);
  end loop;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare r record;
begin
  -- Fem verifierade föreningar delar (den sjätte är inte verifierad och räknas inte).
  select * into r from public.jamfor_avtal('20000000-0000-0000-0000-00000000000a', 'stadning');
  if r.andra_foreningar <> 5 then raise exception 'FEL: jämförelsen räknade % föreningar, väntat 5', r.andra_foreningar; end if;
  if r.median <> 90 or r.kvartil_1 <> 60 or r.kvartil_3 <> 120 then
    raise exception 'FEL: fel spridning: % / % / %', r.kvartil_1, r.median, r.kvartil_3;
  end if;
  if r.egen <> 40 then raise exception 'FEL: egen kostnad per kvadratmeter blev %, väntat 40', r.egen; end if;
  begin
    perform * from public.jamfor_avtal((select id from public.foreningar where namn = 'Brf Jämförelse 1' limit 1), 'stadning');
    raise exception 'FEL: Birgitta kunde jämföra för en förening hon inte har någon roll i';
  exception when insufficient_privilege then null;
  end;
  -- Birgitta ser inte de andra föreningarnas avtal direkt.
  if exists (select 1 from public.avtal where motpart like 'Städ %') then
    raise exception 'FEL: andra föreningars avtal syns direkt';
  end if;
end $$;
reset role;
update public.foreningar set delar_jamforelser = false where namn = 'Brf Jämförelse 1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare r record;
begin
  select * into r from public.jamfor_avtal('20000000-0000-0000-0000-00000000000a', 'stadning');
  if r.andra_foreningar <> 4 or r.median is not null then
    raise exception 'FEL: med färre än fem föreningar visades ändå en spridning (% föreningar, median %)', r.andra_foreningar, r.median;
  end if;
  raise notice 'ok 25: jämförelsen kräver fem andra föreningar som delar, visar bara kvartiler och aldrig enskilda avtal';
end $$;
reset role;

-- ---------------------------------------------------------------- 26. Medlemsprövning vid köp: två ledamöter med BankID, sedan låst
-- Test 19 raderade revisorn, den avgångna ledamoten och Brf Eken. Här kommer nya: en ledamot, en revisor,
-- en ledamot vars mandat gick ut i går, och Bengt som ordförande i Brf Aspen.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000e1'), ('00000000-0000-0000-0000-0000000000f1'), ('00000000-0000-0000-0000-0000000000f2');
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'Erik Sandberg', 'hmac-e'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'Rut Revisor', 'hmac-f1'),
  ('10000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2', 'Dag Avgått', 'hmac-f2');
insert into public.foreningar (id, namn, orgnr, typ, verifierad) values
  ('20000000-0000-0000-0000-00000000000c', 'Brf Aspen', '769600-2007', 'brf', now());
insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000e1', 'ledamot', pg_temp.idag() - 100, null),
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000f1', 'revisor', pg_temp.idag() - 100, null),
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000f2', 'ledamot', pg_temp.idag() - 400, pg_temp.idag() - 1),
  ('20000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-0000000000b1', 'ordforande', pg_temp.idag() - 100, null);
insert into public.medlemmar (forening_id, lagenhet, namn) values ('20000000-0000-0000-0000-00000000000a', '1206', 'Säljaren');
create temp table forsaljning (id uuid);
grant select, insert on forsaljning to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare o uuid; s uuid := (select id from public.medlemmar where lagenhet = '1206' and forening_id = '20000000-0000-0000-0000-00000000000a');
begin
  insert into public.overlatelser (forening_id, lagenhet, saljare_medlem_id, kopare, pris, kontrakt_datum, tilltrade)
    values ('20000000-0000-0000-0000-00000000000a', '1206', s, '[{"namn":"Johanna Lund","andel":50},{"namn":"Viktor Lund","andel":50}]',
            2450000, pg_temp.idag() - 4, pg_temp.idag() + 55)
    returning id into o;
  insert into forsaljning values (o);
  begin
    update public.overlatelser set status = 'beviljad', beslut_datum = pg_temp.idag(),
      beslut_signerare = array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000e1']::uuid[] where id = o;
    raise exception 'FEL: en inloggad ledamot kunde bevilja medlemskap utan BankID';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.registrera_medlemsbeslut(o, 'beviljad', array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000e1']::uuid[]);
    raise exception 'FEL: en inloggad användare kunde anropa serverns beslutsfunktion';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.overlatelser (forening_id, lagenhet) values ('20000000-0000-0000-0000-00000000000c', '1101');
    raise exception 'FEL: Birgitta kunde lägga in en försäljning i en annan förening';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Servern registrerar beslutet efter BankID. Underskrifterna prövas mot styrelsen i just den föreningen.
do $$
declare o uuid := (select id from forsaljning);
begin
  begin
    perform public.registrera_medlemsbeslut(o, 'beviljad', array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1']::uuid[]);
    raise exception 'FEL: samma person räknades som två underskrifter';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.registrera_medlemsbeslut(o, 'beviljad', array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000b1']::uuid[]);
    raise exception 'FEL: en ledamot i en annan förening fick skriva under';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.registrera_medlemsbeslut(o, 'beviljad', array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000f2']::uuid[]);
    raise exception 'FEL: en ledamot som avgått fick skriva under';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.registrera_medlemsbeslut(o, 'beviljad', array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000f1']::uuid[]);
    raise exception 'FEL: revisorn fick skriva under ett styrelsebeslut';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.registrera_medlemsbeslut(o, 'nekad', array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000e1']::uuid[]);
    raise exception 'FEL: ett nej registrerades utan skäl';
  exception when check_violation then null;
  end;
  perform public.registrera_medlemsbeslut(o, 'beviljad', array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000e1']::uuid[]);
  begin
    update public.overlatelser set pris = 1 where id = o;
    raise exception 'FEL: ett fattat beslut om medlemskap gick att ändra';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.registrera_medlemsbeslut(o, 'nekad', array['10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000e1']::uuid[], 'Ändrat oss');
    raise exception 'FEL: ett fattat beslut gick att fatta om';
  exception when invalid_parameter_value then null;
  end;
  -- Säljaren kan raderas helt (GDPR). Beslutet står kvar.
  delete from public.medlemmar where lagenhet = '1206' and forening_id = '20000000-0000-0000-0000-00000000000a';
  if (select status from public.overlatelser where id = o) <> 'beviljad' or (select saljare_medlem_id from public.overlatelser where id = o) is not null then
    raise exception 'FEL: beslutet ändrades eller säljaren låg kvar när säljaren raderades';
  end if;
  raise notice 'ok 26: medlemskap beviljas bara av servern med BankID från två ledamöter i föreningen, och beslutet är sedan låst';
end $$;

-- ---------------------------------------------------------------- 27. Banken varnas i tid om obetalda avgifter på pantsatt lägenhet
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; n integer; r record;
begin
  insert into public.pantsattningar (forening_id, lagenhet, panthavare, underrattad) values
    (f, '1103', 'Mälarbanken', pg_temp.idag() - 60),
    (f, '1104', 'Mälarbanken', pg_temp.idag() - 60),
    (f, '1107', 'Mälarbanken', pg_temp.idag() - 60);
  update public.pantsattningar set avregistrerad = pg_temp.idag() where lagenhet = '1107';
  insert into public.avgifter (forening_id, lagenhet, typ, belopp, forfaller, betald) values
    -- 1103: mer än en månad obetald, äldsta förföll för 20 dagar sedan: banken ska varnas
    (f, '1103', 'arsavgift', 4800, pg_temp.idag() - 20, null),
    (f, '1103', 'pantsattningsavgift', 596, pg_temp.idag() - 20, null),
    (f, '1103', 'arsavgift', 4800, pg_temp.idag() + 10, null),
    -- 1104: två månader obetalda men bara tio dagar sedan: inte än
    (f, '1104', 'arsavgift', 4800, pg_temp.idag() - 10, null),
    (f, '1104', 'arsavgift', 4800, pg_temp.idag() - 5, null),
    -- 1105: skuld men ingen pant. 1107: pant som är avregistrerad
    (f, '1105', 'arsavgift', 4800, pg_temp.idag() - 50, null),
    (f, '1105', 'arsavgift', 4800, pg_temp.idag() - 20, null),
    (f, '1107', 'arsavgift', 4800, pg_temp.idag() - 50, null),
    (f, '1107', 'arsavgift', 4800, pg_temp.idag() - 20, null),
    -- 1103 har också betalt en gammal avgift, som inte ska räknas
    (f, '1103', 'arsavgift', 4800, pg_temp.idag() - 50, pg_temp.idag() - 45);
  select count(*) into n from public.pant_att_varna(f);
  select * into r from public.pant_att_varna(f);
  if n <> 1 or r.lagenhet <> '1103' or r.obetalt <> 5396 then
    raise exception 'FEL: fel lägenheter att varna banken om (% st, %, %)', n, r.lagenhet, r.obetalt;
  end if;
  update public.pantsattningar set senast_varnad = pg_temp.idag() where lagenhet = '1103';
  if exists (select 1 from public.pant_att_varna(f)) then
    raise exception 'FEL: banken skulle varnas igen fast den redan fått veta';
  end if;
end $$;

-- En annan förening ser ingenting, och revisorn läser men lägger inte in.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  update public.pantsattningar set senast_varnad = null where lagenhet = '1103';
  if exists (select 1 from public.pantsattningar) or exists (select 1 from public.avgifter)
     or exists (select 1 from public.pant_att_varna('20000000-0000-0000-0000-00000000000a')) then
    raise exception 'FEL: Bengt i Brf Aspen såg pantsättningar eller avgifter i Brf Linden';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true) \g /dev/null
do $$
begin
  if (select count(*) from public.pantsattningar) <> 3 then
    raise exception 'FEL: revisorn ser inte föreningens pantsättningar';
  end if;
  begin
    insert into public.pantsattningar (forening_id, lagenhet, panthavare, underrattad)
      values ('20000000-0000-0000-0000-00000000000a', '1101', 'Banken', pg_temp.idag());
    raise exception 'FEL: revisorn kunde anteckna en pantsättning';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 27: pantsatta lägenheter med mer än en månads obetald avgift i över två veckor flaggas, en gång, bara för den egna föreningen';
end $$;
reset role;

-- ---------------------------------------------------------------- 28. Fakturaattest: ledamöter attesterar, över gränsen krävs två
-- Fakturorna läggs in av servern. Per är suppleant och attesterar inte.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a7');
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000a7', 'Per Suppleant', 'hmac-g1');
insert into public.roller (forening_id, person_id, roll, mandat_fran) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000a7', 'suppleant', pg_temp.idag() - 100);
insert into public.attestordning (forening_id, grans, beslutad) values ('20000000-0000-0000-0000-00000000000a', 25000, pg_temp.idag() - 30);
create temp table attest (namn text, id uuid);
grant select on attest to authenticated;
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a';
        l uuid := (select id from public.leverantorer where forening_id = '20000000-0000-0000-0000-00000000000a' and namn = 'Hissbolaget');
        x uuid;
begin
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller)
    values (f, l, '1001', 9400, '274-8810', pg_temp.idag() + 12) returning id into x;
  insert into attest values ('liten', x);
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller)
    values (f, l, '1002', 42000, '274-8810', pg_temp.idag() + 12) returning id into x;
  insert into attest values ('stor', x);
  -- Ett nytt bankgiro på en känd leverantörs faktura. Statusen som skickas med räknas inte.
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, status)
    values (f, l, '1003', 9400, '5512-0937', pg_temp.idag() + 12, 'attesterad') returning id into x;
  insert into attest values ('nytt bankgiro', x);
  if (select status from public.fakturor where id = x) <> 'sparrad' then
    raise exception 'FEL: en faktura till ett nytt bankgiro spärrades inte';
  end if;
  begin
    insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller)
      values (f, l, '1001', 9400, '274-8810', pg_temp.idag() + 12);
    raise exception 'FEL: samma faktura kunde läggas in två gånger';
  exception when unique_violation then null;
  end;
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a';
begin
  begin
    insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller)
      select f, leverantor_id, '9999', 100, '111-2222', pg_temp.idag() from public.fakturor limit 1;
    raise exception 'FEL: en ledamot kunde lägga in en egen faktura';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.fakturor set status = 'attesterad' where id = (select id from attest where namn = 'nytt bankgiro');
    raise exception 'FEL: en ledamot kunde ändra status på en faktura';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leverantorer set bankgiro = '5512-0937' where forening_id = f;
    raise exception 'FEL: en ledamot kunde byta en leverantörs bankgiro';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.leverantorer (forening_id, namn, bankgiro) values (f, 'Nytt bolag', '5512-0937');
    raise exception 'FEL: en ledamot kunde lägga in en leverantör med eget bankgiro';
  exception when insufficient_privilege then null;
  end;
  insert into public.attester (forening_id, faktura_id) select f, id from attest where namn = 'liten';
  insert into public.attester (forening_id, faktura_id) select f, id from attest where namn = 'stor';
  if (select status from public.fakturor where id = (select id from attest where namn = 'liten')) <> 'attesterad' then
    raise exception 'FEL: en faktura under gränsen blev inte attesterad av en ledamot';
  end if;
  if (select status from public.fakturor where id = (select id from attest where namn = 'stor')) <> 'att_attestera' then
    raise exception 'FEL: en faktura över gränsen blev attesterad av en enda person';
  end if;
  begin
    insert into public.attester (forening_id, faktura_id) select f, id from attest where namn = 'stor';
    raise exception 'FEL: samma person kunde attestera två gånger';
  exception when unique_violation then null;
  end;
  begin
    insert into public.attester (forening_id, faktura_id, person_id)
      select f, id, '10000000-0000-0000-0000-0000000000e1' from attest where namn = 'stor';
    raise exception 'FEL: Birgitta kunde attestera i Eriks namn';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.attester (forening_id, faktura_id) select f, id from attest where namn = 'nytt bankgiro';
    raise exception 'FEL: en spärrad faktura gick att attestera';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.attester;
    raise exception 'FEL: en attest gick att ta bort';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Revisorn, en avgången ledamot och en suppleant attesterar inte.
do $$
declare p text; f uuid := '20000000-0000-0000-0000-00000000000a';
begin
  foreach p in array array['00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a7'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', p)::text, true);
    begin
      insert into public.attester (forening_id, faktura_id) select f, id from attest where namn = 'stor';
      raise exception 'FEL: % kunde attestera en faktura', p;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
begin
  insert into public.attester (forening_id, faktura_id) select '20000000-0000-0000-0000-00000000000a', id from attest where namn = 'stor';
  if (select status from public.fakturor where id = (select id from attest where namn = 'stor')) <> 'attesterad' then
    raise exception 'FEL: två attester räckte inte för fakturan över gränsen';
  end if;
end $$;
reset role;
do $$
begin
  begin
    update public.fakturor set bankgiro = '5512-0937' where id = (select id from attest where namn = 'stor');
    raise exception 'FEL: bankgirot på en attesterad faktura gick att ändra';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 28: ordinarie ledamöter attesterar, över gränsen krävs två olika, och en attesterad faktura är låst';
end $$;

-- ---------------------------------------------------------------- 29. Nytt bankgiro: spärrat tills någon ringt, sedan två attester
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare x uuid := (select id from attest where namn = 'nytt bankgiro'); f uuid := '20000000-0000-0000-0000-00000000000a';
        l uuid := (select leverantor_id from public.fakturor where id = (select id from attest where namn = 'nytt bankgiro'));
begin
  begin
    perform public.bekrafta_bankgiro(x);
    raise exception 'FEL: bankgirot bekräftades utan att någon ringt leverantören';
  exception when insufficient_privilege then null;
  end;
  -- Ett samtal daterat i framtiden räknas inte.
  insert into public.leverantorskontroller (forening_id, leverantor_id, typ, resultat, kalla, kontrollerad)
    values (f, l, 'ringd_pa_avtalets_nummer', 'stammer', 'ledamot', now() + interval '30 days');
  begin
    perform public.bekrafta_bankgiro(x);
    raise exception 'FEL: ett framtida samtal räknades som kontroll';
  exception when insufficient_privilege then null;
  end;
  -- Samtalet och bekräftelsen är ett steg. Utan nummer och namn sparas inget.
  begin
    perform public.bekrafta_bankgiro(x, ' ', 'Kundtjänst');
    raise exception 'FEL: samtalet sparades utan nummer';
  exception when invalid_parameter_value then null;
  end;
  perform public.bekrafta_bankgiro(x, '010-000 00 00', 'Kundtjänst');
  if not exists (select 1 from public.leverantorskontroller where leverantor_id = l and detalj = 'Bankgiro 5512-0937 bekräftat i telefon. Ringde 010-000 00 00 och talade med Kundtjänst.') then
    raise exception 'FEL: samtalet sparades inte med bekräftelsen';
  end if;
  -- Säger databasen nej till bankgirot sparas inte samtalet heller.
  declare fore int := (select count(*) from public.leverantorskontroller where leverantor_id = l); begin
    begin
      perform public.bekrafta_bankgiro(x, '010-000 00 00', 'Kundtjänst');
      raise exception 'FEL: bankgirot bekräftades två gånger';
    exception when invalid_parameter_value then null;
    end;
    if (select count(*) from public.leverantorskontroller where leverantor_id = l) <> fore then raise exception 'FEL: samtalet sparades fast bankgirot inte bekräftades'; end if;
  end;
  -- Samtalet släpper fakturan, men det kända bankgirot byts först när en annan ledamot säger ja.
  if (select bankgiro from public.leverantorer where id = l) = '5512-0937'
     or (select foreslaget_bankgiro from public.leverantorer where id = l) <> '5512-0937' then
    raise exception 'FEL: ett enda samtal bytte leverantörens kända bankgiro';
  end if;
  insert into public.attester (forening_id, faktura_id) values (f, x);
  if (select status from public.fakturor where id = x) <> 'att_attestera' then
    raise exception 'FEL: första betalningen till ett nytt bankgiro attesterades av en person';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.fakturor) or exists (select 1 from public.attester) then
    raise exception 'FEL: Bengt i Brf Aspen ser fakturor eller attester i Brf Linden';
  end if;
  begin
    perform public.bekrafta_bankgiro((select id from attest where namn = 'nytt bankgiro'));
    raise exception 'FEL: Bengt kunde bekräfta ett bankgiro i en annan förening';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
begin
  insert into public.attester (forening_id, faktura_id) select '20000000-0000-0000-0000-00000000000a', id from attest where namn = 'nytt bankgiro';
  if (select status from public.fakturor where id = (select id from attest where namn = 'nytt bankgiro')) <> 'attesterad' then
    raise exception 'FEL: fakturan blev inte attesterad efter två attester';
  end if;
  -- En andra ledamot säger ja till det nya bankgirot. Först då blir det det kända.
  perform public.godkann_leverantor((select leverantor_id from public.fakturor where id = (select id from attest where namn = 'nytt bankgiro')));
end $$;
reset role;
do $$
declare x uuid;
begin
  if (select l.bankgiro from public.leverantorer l join public.fakturor f on f.leverantor_id = l.id where f.id = (select id from attest where namn = 'nytt bankgiro')) <> '5512-0937' then
    raise exception 'FEL: bankgirot blev inte det kända efter den andra ledamotens ja';
  end if;
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller)
    select forening_id, leverantor_id, '1004', 9400, '5512-0937', pg_temp.idag() + 40 from public.fakturor where id = (select id from attest where namn = 'nytt bankgiro')
    returning id into x;
  if (select status from public.fakturor where id = x) <> 'att_attestera' then
    raise exception 'FEL: nästa faktura till det bekräftade bankgirot spärrades';
  end if;
  raise notice 'ok 29: en faktura till ett nytt bankgiro spärras tills någon ringt leverantören, och första betalningen kräver två attester';
end $$;

create function pg_temp.nekas(q text, vad text) returns text language plpgsql as $f$
begin
  execute q;
  raise exception 'FEL: %', vad;
exception when others then
  if sqlerrm like 'FEL: %' then raise; end if;
  if sqlstate not in ('42501', '23503', '23505', '22023') then
    raise exception 'FEL: "%" nekades av fel skäl: % (%)', vad, sqlerrm, sqlstate;
  end if;
  return sqlstate;
end $f$;

-- ---------------------------------------------------------------- 30. Offerterna läggs in av styrelsen och ligger fast när en är vald
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; w uuid; w2 uuid; o1 uuid; o2 uuid; o3 uuid; r record;
begin
  insert into public.offertforfragningar (forening_id, rubrik, underlag) values (f, 'Snöröjning', 'Gården och trottoaren') returning id into w;
  insert into public.offertforfragningar (forening_id, rubrik, sista_svarsdag) values (f, 'Trapphusmålning', pg_temp.idag() + 14) returning id into w2;
  insert into public.offerter (forening_id, forfragan_id, anbudsgivare, pris, moms) values (f, w, 'Snöab', 41000, 'exkl') returning id into o1;
  insert into public.offerter (forening_id, forfragan_id, anbudsgivare, pris) values (f, w, 'Vinterservice', 48500) returning id into o2;
  insert into public.offerter (forening_id, forfragan_id, anbudsgivare, pris) values (f, w2, 'Målarna', 90000) returning id into o3;
  update public.offerter set pris = 48000 where id = o2;
  perform pg_temp.nekas(format('update public.offertforfragningar set vald_offert = %L where id = %L', o3, w), 'en offert på ett annat arbete gick att välja');
  update public.offertforfragningar set vald_offert = o2, motivering = 'Lägst pris med moms' where id = w;
  select * into r from public.offertforfragningar where id = w;
  if r.vald_nar is null or r.vald_av is distinct from public.min_person_id() then raise exception 'FEL: det sparades inte vem som valde'; end if;
  perform pg_temp.nekas(format('update public.offerter set pris = 1 where id = %L', o1), 'en offert ändrades efter valet');
  perform pg_temp.nekas(format('delete from public.offerter where id = %L', o1), 'en offert togs bort efter valet');
  perform pg_temp.nekas(format('insert into public.offerter (forening_id, forfragan_id, anbudsgivare, pris) values (%L, %L, %L, 1)', f, w, 'Kompisen'), 'en offert lades in efter valet');
  delete from public.offertforfragningar where id = w;
  if not exists (select 1 from public.offertforfragningar where id = w) then raise exception 'FEL: ett arbete med en vald offert gick att ta bort'; end if;
  update public.offertforfragningar set vald_offert = null where id = w;
  if exists (select 1 from public.offertforfragningar where id = w and (vald_nar is not null or motivering is not null)) then raise exception 'FEL: det ångrade valet ligger kvar'; end if;
  delete from public.offertforfragningar where id = w2;
  if exists (select 1 from public.offerter where forfragan_id = w2) then raise exception 'FEL: offerterna låg kvar när arbetet togs bort'; end if;
  delete from public.offerter where id = o1;
  if not exists (select 1 from public.logg where tabell = 'offerter' and rad_id = o1 and handling = 'delete') then raise exception 'FEL: loggen saknar offerten'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.offerter where forening_id = '20000000-0000-0000-0000-00000000000a') or exists (select 1 from public.offertforfragningar where forening_id = '20000000-0000-0000-0000-00000000000a') then
    raise exception 'FEL: Bengt i Brf Aspen ser offerter i Brf Linden';
  end if;
  raise notice 'ok 30: styrelsen lägger in offerterna, valet sparas med vem och varför, och jämförelsen ligger sedan fast';
end $$;
reset role;

-- ---------------------------------------------------------------- 31. Ingen kan tömma en tabell eller anropa en trigger
do $$
declare t text; f text;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'p') loop
    if has_table_privilege('authenticated', 'public.' || t, 'truncate') or has_table_privilege('anon', 'public.' || t, 'truncate') then
      raise exception 'FEL: en inloggad kan tömma %', t;
    end if;
  end loop;
  foreach f in array array['logga()', 'skydda_sista_ordforande()', 'las_justerat()', 'las_medlemsbeslut()',
                           'las_attesterad_faktura()', 'budget_regler()', 'offert_regler()', 'forfragan_regler()', 'granska_ny_faktura()', 'prova_attest()', 'rakna_attester()'] loop
    if has_function_privilege('authenticated', 'public.' || f, 'execute') or has_function_privilege('anon', 'public.' || f, 'execute') then
      raise exception 'FEL: triggerfunktionen % kan anropas utifrån', f;
    end if;
  end loop;
  if has_table_privilege('authenticated', 'public.nyckeltal', 'update') then
    raise exception 'FEL: nyckeltalen går att skriva i';
  end if;
  raise notice 'ok 31: ingen inloggad kan tömma en tabell, skriva i en vy eller anropa en triggerfunktion';
end $$;

-- ---------------------------------------------------------------- 32. Styrelsen avslutar ärenden, databasen sätter dagen
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare a uuid; d timestamptz;
begin
  select id into a from public.arenden where rubrik = 'Felanmälan från lägenhet 1101' limit 1;
  update public.arenden set status = 'klart' where id = a;
  select avslutad into d from public.arenden where id = a;
  if d is null then raise exception 'FEL: avslutet fick ingen dag'; end if;
  if (select ansvarig_person_id from public.arenden where id = a) <> public.min_person_id() then
    raise exception 'FEL: den som avslutade blev inte ansvarig';
  end if;
  begin
    update public.arenden set avslutad = now() - interval '3 years' where id = a;
    raise exception 'FEL: avslutsdagen gick att hitta på, så att ärendet rensas för tidigt';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.arenden set meddelande = 'Allt är bra' where id = a;
    raise exception 'FEL: styrelsen kunde ändra det medlemmen skrev';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.arenden set avsandare_namn = 'Någon annan' where id = a;
    raise exception 'FEL: styrelsen kunde ändra vem som skrev';
  exception when insufficient_privilege then null;
  end;
  update public.arenden set rubrik = 'Droppande kran i tvättstugan' where id = a;
  if (select avslutad from public.arenden where id = a) <> d then raise exception 'FEL: avslutsdagen flyttades av en annan ändring'; end if;
  update public.arenden set status = 'nytt' where id = a;
  if (select avslutad from public.arenden where id = a) is not null then raise exception 'FEL: ett öppnat ärende behöll sin avslutsdag'; end if;
  if has_function_privilege('authenticated', 'public.stang_arende()', 'execute') then
    raise exception 'FEL: triggerfunktionen stang_arende kan anropas utifrån';
  end if;
  raise notice 'ok 32: styrelsen avslutar ärenden, databasen sätter dagen och det medlemmen skrev står kvar';
end $$;
reset role;

-- ---------------------------------------------------------------- 33. Formuläret visar bara föreningens namn
set local role anon;
do $$
declare k text := (select nyckel from formular);
begin
  if public.formular_forening(k) is null then raise exception 'FEL: formuläret visar inte föreningens namn'; end if;
  if public.formular_forening(repeat('0', 32)) is not null or public.formular_forening(null) is not null then
    raise exception 'FEL: en felaktig nyckel gav ett föreningsnamn';
  end if;
  begin
    perform formular_nyckel from public.foreningar;
    raise exception 'FEL: någon utan inloggning kunde läsa formulärnycklarna';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 33: formuläret visar föreningens namn för rätt nyckel och inget annat';
end $$;
reset role;

-- ---------------------------------------------------------------- 34. Inbjudan skapar konto bara för en adress
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e5', 'Eva.Ek@exempel.se'),
  ('00000000-0000-0000-0000-0000000000e6', 'fel@exempel.se');
create temp table inb (nyckel text);
grant select, insert on inb to authenticated, anon, service_role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$ begin insert into inb values (public.bjud_in('20000000-0000-0000-0000-00000000000a', 'suppleant', 'Eva.Ek@exempel.se')); end $$;
reset role;
set local role anon;
do $$
declare k text := (select nyckel from inb);
begin
  if (select roll from public.inbjudan_info(k)) is distinct from 'suppleant' or (select forening from public.inbjudan_info(k)) is null then
    raise exception 'FEL: inbjudan visar inte förening och roll';
  end if;
  if exists (select 1 from public.inbjudan_info(repeat('0', 64))) then raise exception 'FEL: en påhittad inbjudan visade något'; end if;
  if has_function_privilege('anon', 'public.reservera_inbjudan(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.reservera_inbjudan(text, text)', 'execute') then
    raise exception 'FEL: någon annan än servern kan låsa en inbjudan';
  end if;
  if has_function_privilege('anon', 'public.tacka_ja(text, text)', 'execute') then raise exception 'FEL: någon utan inloggning kan tacka ja'; end if;
end $$;
reset role;
set local role service_role;
do $$
declare k text := (select nyckel from inb);
begin
  if not public.reservera_inbjudan(k, 'Eva.Ek@exempel.se') then raise exception 'FEL: servern kunde inte låsa inbjudan'; end if;
  if not public.reservera_inbjudan(k, ' eva.ek@exempel.se ') then raise exception 'FEL: samma adress en gång till gick inte'; end if;
  if public.reservera_inbjudan(k, 'annan@exempel.se') then raise exception 'FEL: inbjudan kunde låsas till en andra adress'; end if;
  if public.reservera_inbjudan(k, 'inte en adress') then raise exception 'FEL: en felaktig adress godtogs'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e6"}', true) \g /dev/null
do $$
begin
  perform public.tacka_ja((select nyckel from inb), 'Fel Person');
  raise exception 'FEL: någon med en annan adress kunde tacka ja';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e5"}', true) \g /dev/null
do $$
declare k text := (select nyckel from inb); f uuid;
begin
  begin
    perform public.tacka_ja(k);
    raise exception 'FEL: en ny person kunde tacka ja utan namn';
  exception when invalid_parameter_value then null;
  end;
  f := public.tacka_ja(k, '  Eva Ek ');
  if f <> '20000000-0000-0000-0000-00000000000a' then raise exception 'FEL: tacka ja gav fel förening'; end if;
  if (select namn from public.personer where auth_user_id = auth.uid()) <> 'Eva Ek' or pg_temp.epost(auth.uid()) <> 'eva.ek@exempel.se' then
    raise exception 'FEL: profilen fick fel namn eller adress';
  end if;
  if not exists (select 1 from public.roller where person_id = public.min_person_id() and roll = 'suppleant') then
    raise exception 'FEL: Eva fick ingen roll';
  end if;
  if exists (select 1 from public.inbjudan_info(k)) then raise exception 'FEL: en använd inbjudan visas fortfarande'; end if;
  raise notice 'ok 34: inbjudan låses till en adress, bara den kan tacka ja, och en ny person får sin profil i samma steg';
end $$;
reset role;


-- ---------------------------------------------------------------- 35–41. Abonnemang, läsläge, piloten och styrelsebytet
-- 35. Priset i databasen är samma som i appen (src/pris.ts).
do $$
begin
  if public.pris_per_ar('brf', 15) <> 1600 or public.pris_per_ar('brf', 16) <> 2800 or public.pris_per_ar('brf', 30) <> 2800
     or public.pris_per_ar('brf', 31) <> 4000 or public.pris_per_ar('brf', 50) <> 4000 or public.pris_per_ar('brf', 51) <> 5600
     or public.pris_per_ar('brf', 80) <> 5600 or public.pris_per_ar('brf', 81) <> 7200 or public.pris_per_ar('brf', 120) <> 7200
     or public.pris_per_ar('brf', 121) <> 9600 or public.pris_per_ar('samfallighet', 30) <> 1200
     or public.pris_per_ar('samfallighet', 31) <> 2400 or public.pris_per_ar('samfallighet', 100) <> 2400
     or public.pris_per_ar('samfallighet', 300) <> 3600 then
    raise exception 'FEL: priset i databasen stämmer inte med src/pris.ts';
  end if;
  if (select prov_till from public.abonnemang where forening_id = '20000000-0000-0000-0000-00000000000a') <> pg_temp.idag() + 90 then
    raise exception 'FEL: en förening fick inte 90 dagars provperiod';
  end if;
  raise notice 'ok 35: priset är samma i databasen och appen, och varje förening får 90 dagars prov';
end $$;

-- 36. Styrelsen läser abonnemanget men kan inte ändra det. Bara ordföranden eller en firmatecknare beställer.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; n int;
begin
  if public.abonnemang_lage(f) <> 'prov' then raise exception 'FEL: läget är inte prov'; end if;
  if not exists (select 1 from public.abonnemang where forening_id = f) then raise exception 'FEL: ledamoten ser inte abonnemanget'; end if;
  begin
    update public.abonnemang set betald_till = pg_temp.idag() + 1000 where forening_id = f;
    raise exception 'FEL: en ledamot kunde ändra abonnemanget';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bestall(f, 30, 'Brf Linden, Box 1, 123 45 Linköping', 'pdf', 'kassor@linden.se', null, '2027-01');
    raise exception 'FEL: en vanlig ledamot kunde beställa utan styrelsebeslut';
  exception when invalid_parameter_value then null;
  end;
  select count(*) into n from public.abonnemang;
  if n <> 1 then raise exception 'FEL: ledamoten ser % abonnemang, väntat 1', n; end if;
  raise notice 'ok 36: styrelsen ser sitt abonnemang, ingen kan ändra det, och en ledamot beställer bara med styrelsebeslut';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true) \g /dev/null
do $$
begin
  begin
    perform public.bestall('20000000-0000-0000-0000-00000000000a', 30, 'Brf Linden, Box 1, 123 45 Linköping', 'pdf',
      'kassor@linden.se', null, '2027-01', 'Protokoll 2027-01-12 § 5');
    raise exception 'FEL: revisorn kunde beställa';
  exception when insufficient_privilege then null;
  end;
  if public.abonnemang_lage('20000000-0000-0000-0000-00000000000c') is not null then
    raise exception 'FEL: revisorn i Linden ser abonnemanget för Aspen';
  end if;
end $$;
reset role;

-- 37. Läsläge när provet är slut utan beställning. Beställningen tar föreningen ur läsläget.
update public.abonnemang set prov_till = pg_temp.idag() - 1 where forening_id = '20000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a';
begin
  if public.abonnemang_lage(f) <> 'slut' then raise exception 'FEL: läget är inte slut'; end if;
  if not exists (select 1 from public.arenden where forening_id = f) then raise exception 'FEL: i läsläge gick det inte att läsa'; end if;
  begin
    insert into public.arenden (forening_id, rubrik) values (f, 'I läsläge');
    raise exception 'FEL: i läsläge gick det att lägga till';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; pris numeric;
begin
  begin
    perform public.bestall(f, 30, 'Brf Linden, Box 1, 123 45 Linköping', 'pdf', 'inte en adress', null, '2027-01');
    raise exception 'FEL: en felaktig e-postadress godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.bestall(f, 30, 'Brf Linden, Box 1, 123 45 Linköping', 'pdf', 'kassor@linden.se', null, '');
    raise exception 'FEL: beställningen gick utan godkända villkor';
  exception when invalid_parameter_value then null;
  end;
  pris := public.bestall(f, 30, ' Brf Linden, Box 1, 123 45 Linköping ', 'pdf', ' Kassor@Linden.se ', 'Birgitta', '2027-01');
  if pris <> 2800 then raise exception 'FEL: priset blev %, väntat 2800', pris; end if;
  if (select bestalld_av_namn || ' ' || villkor_version || ' ' || mottagare from public.abonnemang where forening_id = f)
     <> 'Birgitta Holm 2027-01 kassor@linden.se' then
    raise exception 'FEL: beställningen sparade inte vem, vilken version eller adressen';
  end if;
  begin
    perform public.bestall(f, 30, 'Brf Linden, Box 1, 123 45 Linköping', 'pdf', 'kassor@linden.se', null, '2027-01');
    raise exception 'FEL: föreningen kunde beställa två gånger';
  exception when invalid_parameter_value then null;
  end;
  if public.abonnemang_lage(f) <> 'bestalld' then raise exception 'FEL: läget är inte beställd'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
begin
  insert into public.arenden (forening_id, rubrik) values ('20000000-0000-0000-0000-00000000000a', 'Efter beställningen');
  raise notice 'ok 37: läsläge när provet är slut, allt går att läsa, och beställningen öppnar igen';
end $$;
reset role;

-- 38. Läsläge 60 dagar efter förfallodagen. Betalningen öppnar igen, ett år i taget.
set local role service_role;
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; till date;
begin
  perform public.markera_fakturerad(f, 'V-1001', 4375, pg_temp.idag() - 100, pg_temp.idag() - 61);
  if public.abonnemang_lage(f) <> 'last' then raise exception 'FEL: läget är inte läsläge efter 60 dagar'; end if;
  perform public.markera_fakturerad(f, 'V-1001', 4375, pg_temp.idag() - 100, pg_temp.idag() - 60);
  if public.abonnemang_lage(f) <> 'obetald' then raise exception 'FEL: läget är inte obetald inom 60 dagar'; end if;
  perform public.markera_fakturerad(f, 'V-1001', 4375, pg_temp.idag() - 100, pg_temp.idag() - 61);
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
begin
  insert into public.arenden (forening_id, rubrik) values ('20000000-0000-0000-0000-00000000000a', 'Obetalt');
  raise exception 'FEL: med en obetald faktura i 61 dagar gick det att lägga till';
exception when insufficient_privilege then null;
end $$;
reset role;
set local role service_role;
do $$
declare till date := public.markera_betald('20000000-0000-0000-0000-00000000000a');
begin
  if till <> pg_temp.idag() + interval '1 year' then raise exception 'FEL: betalt till %, väntat ett år från i dag', till; end if;
  if public.abonnemang_lage('20000000-0000-0000-0000-00000000000a') <> 'aktiv' then raise exception 'FEL: läget är inte aktiv'; end if;
  begin
    perform public.markera_betald('20000000-0000-0000-0000-00000000000a');
    raise exception 'FEL: samma faktura kunde betalas två gånger';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.forlang_prov('20000000-0000-0000-0000-00000000000a', pg_temp.idag() + 91);
    raise exception 'FEL: provperioden kunde bli längre än 90 dagar';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
begin
  insert into public.arenden (forening_id, rubrik) values ('20000000-0000-0000-0000-00000000000a', 'Betalt');
  raise notice 'ok 38: läsläge först 60 dagar efter förfallodagen, och betalningen öppnar för ett år';
end $$;

-- 39. Appen kan aldrig fakturera, lägga upp föreningar eller läsa besöksdagarna. Besök räknas bara i egen förening.
do $$
begin
  if has_function_privilege('authenticated', 'public.markera_fakturerad(uuid, text, numeric, date, date)', 'execute')
     or has_function_privilege('authenticated', 'public.markera_betald(uuid, date)', 'execute')
     or has_function_privilege('authenticated', 'public.forlang_prov(uuid, date)', 'execute')
     or has_function_privilege('authenticated', 'public.admin_ny_forening(text, text, text, int, text)', 'execute')
     or has_function_privilege('authenticated', 'public.pilot_lage()', 'execute')
     or has_function_privilege('anon', 'public.registrera_besok(uuid)', 'execute')
     or has_table_privilege('authenticated', 'public.besok', 'select') then
    raise exception 'FEL: appen kommer åt något som bara är för servern';
  end if;
  perform public.registrera_besok('20000000-0000-0000-0000-00000000000a');
  perform public.registrera_besok('20000000-0000-0000-0000-00000000000a');
  perform public.registrera_besok('20000000-0000-0000-0000-00000000000c');
end $$;
reset role;
do $$
begin
  if (select count(*) from public.besok where forening_id::text like '20000000-%') <> 1 then raise exception 'FEL: besöken räknades fel, eller i en annan förening'; end if;
  raise notice 'ok 39: appen kan inte fakturera eller läsa besöken, och ett besök räknas en gång per dag i egen förening';
end $$;

-- 40. Vi lägger upp en förening åt den. Ordföranden tackar ja med länken och kan sedan beställa.
create temp table upplagd (forening uuid, nyckel text);
grant select, insert on upplagd to authenticated, service_role;
set local role service_role;
do $$
begin
  insert into upplagd select * from public.admin_ny_forening('Samfälligheten Björken', '717900-1234', 'samfallighet', 75, 'erik@exempel.se');
  begin
    perform public.admin_ny_forening('För lång', '717900-9999', 'brf', 91, 'x@exempel.se');
    raise exception 'FEL: en provperiod på 91 dagar godtogs';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
do $$
declare f uuid := (select forening from upplagd);
begin
  if (select verifierad from public.foreningar where id = f) is null then raise exception 'FEL: föreningen blev inte kontrollerad'; end if;
  if (select prov_till from public.abonnemang where forening_id = f) <> pg_temp.idag() + 75 then raise exception 'FEL: provperioden blev fel'; end if;
  if (select pilot.lage from public.pilot_lage() pilot where pilot.forening_id = f) <> 'prov' then raise exception 'FEL: piloten syns inte i pilot_lage'; end if;
  if (select giltig_till from public.inbjudningar where forening_id = f) > now() + interval '7 days 1 minute' then
    raise exception 'FEL: ordförandens inbjudan gäller längre än sju dagar';
  end if;
end $$;
update auth.users set email = 'erik@exempel.se' where id = '00000000-0000-0000-0000-0000000000e1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
declare f uuid := (select forening from upplagd);
begin
  if exists (select 1 from public.abonnemang where forening_id = f) then raise exception 'FEL: en utomstående ser den nya föreningens abonnemang'; end if;
  if public.tacka_ja((select nyckel from upplagd)) <> f then raise exception 'FEL: tacka ja gav fel förening'; end if;
  if (select roll from public.roller where forening_id = f and person_id = public.min_person_id()) <> 'ordforande' then
    raise exception 'FEL: den som tackade ja blev inte ordförande';
  end if;
  if public.bestall(f, 300, 'Björkvägen 1, 123 45 Ort', 'peppol', '0007:7179001234', null, '2027-01') <> 3600 then
    raise exception 'FEL: en samfällighet fick fel pris';
  end if;
  raise notice 'ok 40: vi lägger upp föreningen med provperiod, ordföranden tackar ja och beställer';
end $$;
reset role;

-- 41. Vid styrelsebytet avslutar ordföranden en avgående ledamots uppdrag. Behörigheten upphör direkt.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a7"}', true) \g /dev/null
do $$
begin
  perform public.avsluta_uppdrag((select id from public.roller where person_id = '10000000-0000-0000-0000-0000000000e1' and forening_id = '20000000-0000-0000-0000-00000000000a'));
  raise exception 'FEL: en suppleant kunde avsluta ett uppdrag';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
begin
  begin
    perform public.avsluta_uppdrag((select id from public.roller where person_id = '10000000-0000-0000-0000-0000000000a1' and forening_id = '20000000-0000-0000-0000-00000000000a' and roll = 'ordforande'));
    raise exception 'FEL: ordföranden kunde avsluta sitt eget uppdrag';
  exception when insufficient_privilege then null;
  end;
  perform public.avsluta_uppdrag((select id from public.roller where person_id = '10000000-0000-0000-0000-0000000000e1' and forening_id = '20000000-0000-0000-0000-00000000000a'));
  if (select mandat_till from public.roller where person_id = '10000000-0000-0000-0000-0000000000e1' and forening_id = '20000000-0000-0000-0000-00000000000a') <> pg_temp.idag() - 1 then
    raise exception 'FEL: uppdraget slutade inte i går';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.arenden where forening_id = '20000000-0000-0000-0000-00000000000a') then
    raise exception 'FEL: den avgångna ledamoten ser fortfarande föreningen';
  end if;
  raise notice 'ok 41: ordföranden avslutar en avgående ledamots uppdrag, behörigheten upphör direkt, och ingen avslutar sitt eget';
end $$;
reset role;


-- 42. Styrelsen lägger in en faktura själv. Ett okänt bankgiro spärras, samma faktura går inte att lägga in två gånger,
-- och bilden måste ligga i föreningens egen mapp. Revisorn och andra föreningar kan inte.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a9');
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000a9', 'Karin Kassör', 'hmac-a9');
insert into public.roller (forening_id, person_id, roll, mandat_fran) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000a9', 'kassor', pg_temp.idag() - 10);
create temp table hand (namn text, id uuid);
grant select, insert on hand to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; x uuid;
begin
  x := public.lagg_in_faktura(f, 'Takfirman Nord AB', '556677-1234', 'T-55', 18400, '5050-1234', pg_temp.idag() + 20, f || '/fakturor/t55.jpg');
  insert into hand values ('ny leverantör', x);
  if (select status from public.fakturor where id = x) <> 'sparrad' then raise exception 'FEL: en faktura från en ny leverantör spärrades inte'; end if;
  if (select inlagd_av from public.fakturor where id = x) <> '10000000-0000-0000-0000-0000000000a1' then raise exception 'FEL: Styrsam sparade inte vem som lade in fakturan'; end if;
  x := public.lagg_in_faktura(f, 'hissbolaget', null, '2001', 3200, '5512-0937', pg_temp.idag() + 20, null);
  insert into hand values ('känd leverantör', x);
  if (select status from public.fakturor where id = x) <> 'att_attestera' then raise exception 'FEL: en faktura till ett känt bankgiro gick inte till attest'; end if;
  if (select count(*) from public.leverantorer where forening_id = f and lower(namn) = 'hissbolaget') <> 1 then raise exception 'FEL: leverantören kändes inte igen på namnet'; end if;
  begin
    perform public.lagg_in_faktura(f, 'Hissbolaget', null, '2001', 3200, '5512-0937', pg_temp.idag() + 20, null);
    raise exception 'FEL: samma faktura kunde läggas in två gånger';
  exception when unique_violation then null;
  end;
  begin
    perform public.lagg_in_faktura(f, 'Hissbolaget', null, '2002', 3200, '5512-0937', pg_temp.idag() + 20, '20000000-0000-0000-0000-00000000000c/x.pdf');
    raise exception 'FEL: bilden kunde ligga i en annan förenings mapp';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lagg_in_faktura(f, 'Hissbolaget', null, '2003', 3200, '2748810', pg_temp.idag() + 20, null);
    raise exception 'FEL: ett felskrivet bankgiro gick igenom';
  exception when invalid_parameter_value then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true) \g /dev/null
do $$
begin
  perform public.lagg_in_faktura('20000000-0000-0000-0000-00000000000a', 'Revisorns firma', null, 'R-1', 100, '111-2222', pg_temp.idag() + 5, null);
  raise exception 'FEL: revisorn kunde lägga in en faktura';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  perform public.lagg_in_faktura('20000000-0000-0000-0000-00000000000a', 'Fel förening', null, 'B-1', 100, '111-2222', pg_temp.idag() + 5, null);
  raise exception 'FEL: en annan förenings ordförande kunde lägga in en faktura';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  raise notice 'ok 42: styrelsen lägger in fakturor, nya bankgiron spärras, dubbletter och fel mapp stoppas, och bara den egna styrelsen kan';
end $$;
reset role;

-- 43. Den som lade in fakturan kan inte attestera den. En annan ledamot kan.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
begin
  insert into public.attester (forening_id, faktura_id) select '20000000-0000-0000-0000-00000000000a', id from hand where namn = 'känd leverantör';
  raise exception 'FEL: den som lade in fakturan kunde attestera den';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a9"}', true) \g /dev/null
do $$
begin
  insert into public.attester (forening_id, faktura_id) select '20000000-0000-0000-0000-00000000000a', id from hand where namn = 'känd leverantör';
  if (select status from public.fakturor where id = (select id from hand where namn = 'känd leverantör')) <> 'attesterad' then
    raise exception 'FEL: kassörens attest räckte inte under gränsen';
  end if;
  raise notice 'ok 43: den som lade in fakturan attesterar den inte, en annan ledamot gör det';
end $$;
reset role;

-- 44. Svar till medlemmen sparas med vem, hur och när. Det går inte att skriva i svaret direkt.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a9"}', true) \g /dev/null
do $$
declare a uuid;
begin
  insert into public.arenden (forening_id, rubrik, kanal, meddelande) values ('20000000-0000-0000-0000-00000000000a', 'Droppande kran', 'formular', 'Kranen droppar') returning id into a;
  insert into hand values ('ärende', a);
  perform public.svara_arende(a, 'Hej. Fastighetsskötaren kommer på torsdag förmiddag.', 'epost');
  if (select besvarad_av || ' ' || svar_via || ' ' || status from public.arenden where id = a) <> '10000000-0000-0000-0000-0000000000a9 epost pagar' then
    raise exception 'FEL: svaret sparades inte med vem och hur';
  end if;
  begin
    update public.arenden set svar = 'Ändrat i efterhand' where id = a;
    raise exception 'FEL: svaret kunde skrivas om direkt';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.svara_arende(a, 'x', 'epost');
    raise exception 'FEL: ett tomt svar gick igenom';
  exception when invalid_parameter_value then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true) \g /dev/null
do $$
begin
  perform public.svara_arende((select id from hand where namn = 'ärende'), 'Revisorn svarar', 'brev');
  raise exception 'FEL: revisorn kunde svara på ett ärende';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  perform public.svara_arende((select id from hand where namn = 'ärende'), 'Fel förening svarar', 'brev');
  raise exception 'FEL: en annan förening kunde svara på ärendet';
exception when insufficient_privilege then null;
end $$;
do $$ begin raise notice 'ok 44: svaret till medlemmen sparas med vem, hur och när, och bara den egna styrelsen kan svara'; end $$;
reset role;

-- 45. Dokumentarkivet: en rad pekar bara på den egna mappen. Revisorn läser. I läsläge kan inget läggas till.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a9"}', true) \g /dev/null
do $$
declare d uuid;
begin
  insert into public.dokument (forening_id, filvag, typ, titel, datum)
    values ('20000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a/forsakring-2027.pdf', 'forsakring', 'Försäkringsbrev 2027', pg_temp.idag()) returning id into d;
  insert into hand values ('dokument', d);
  if (select uppladdad_av from public.dokument where id = d) <> '10000000-0000-0000-0000-0000000000a9' then raise exception 'FEL: Styrsam sparade inte vem som laddade upp'; end if;
  begin
    insert into public.dokument (forening_id, filvag, typ, titel) values ('20000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000c/stadgar.pdf', 'stadgar', 'Andras stadgar');
    raise exception 'FEL: ett dokument kunde peka på en annan förenings fil';
  exception when check_violation then null;
  end;
  insert into public.beslut (forening_id, beslutstext, ansvarig_person_id, uppfoljning)
    values ('20000000-0000-0000-0000-00000000000a', 'Byta lås till cykelrummet', '10000000-0000-0000-0000-0000000000a9', pg_temp.idag() + 30);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true) \g /dev/null
do $$
begin
  if not exists (select 1 from public.dokument where id = (select id from hand where namn = 'dokument')) then raise exception 'FEL: revisorn ser inte dokumentet'; end if;
  begin
    insert into public.dokument (forening_id, filvag, typ, titel) values ('20000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a/r.pdf', 'ovrigt', 'Revisorns fil');
    raise exception 'FEL: revisorn kunde lägga till ett dokument';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- 31 dagar efter provperioden, så att respiten för attest och svar också är slut.
insert into public.abonnemang (forening_id, prov_till) values ('20000000-0000-0000-0000-00000000000c', pg_temp.idag() - 31)
  on conflict (forening_id) do update set prov_till = pg_temp.idag() - 31, bestalld = null, betald_till = null;
insert into public.arenden (forening_id, rubrik) values ('20000000-0000-0000-0000-00000000000c', 'Ärende i Aspen');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
declare c uuid := '20000000-0000-0000-0000-00000000000c';
begin
  if public.abonnemang_lage(c) <> 'slut' then raise exception 'FEL: Aspen är inte i läsläge'; end if;
  begin
    perform public.lagg_in_faktura(c, 'Städbolaget', null, 'S-1', 500, '111-2222', pg_temp.idag() + 5, null);
    raise exception 'FEL: en faktura kunde läggas in i läsläge';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.svara_arende((select id from public.arenden where forening_id = c limit 1), 'Svar i läsläge', 'brev');
    raise exception 'FEL: ett svar kunde sparas i läsläge efter respiten';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.dokument (forening_id, filvag, typ, titel) values (c, c || '/s.pdf', 'stadgar', 'Stadgar');
    raise exception 'FEL: ett dokument kunde läggas till i läsläge';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.beslut (forening_id, beslutstext) values (c, 'Beslut i läsläge');
    raise exception 'FEL: ett beslut kunde läggas till i läsläge';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 45: dokument pekar bara på den egna mappen, revisorn läser men lägger inte till, och i läsläge stängs allt nytt';
end $$;
reset role;

-- 46. Efter granskningen: den som lade in en faktura häver inte heller spärren, ett känt bankgiro som ändrats spärras,
-- svaret till medlemmen skrivs inte över, uppladdaren kan inte fejkas, ".." stoppas och dokument och avtal sparas tillsammans.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; x uuid; lev uuid;
begin
  x := (select id from hand where namn = 'ny leverantör');
  lev := (select leverantor_id from public.fakturor where id = x);
  insert into public.leverantorskontroller (forening_id, leverantor_id, typ, resultat, kalla) values (f, lev, 'ringd_pa_avtalets_nummer', 'stammer', 'ledamot');
  begin
    perform public.bekrafta_bankgiro(x);
    raise exception 'FEL: den som lade in fakturan kunde själv häva spärren';
  exception when insufficient_privilege then null;
  end;
  x := public.lagg_in_faktura(f, 'Hissbolaget', null, '2010', 4100, '1234-5678', pg_temp.idag() + 20, null);
  if (select status from public.fakturor where id = x) <> 'sparrad' then raise exception 'FEL: ett ändrat bankgiro hos en känd leverantör spärrades inte'; end if;
  begin
    insert into public.dokument (forening_id, filvag, typ, titel, uppladdad_av)
      values (f, f || '/fejk.pdf', 'ovrigt', 'Fejk', '10000000-0000-0000-0000-0000000000a9');
    raise exception 'FEL: någon annan kunde anges som uppladdare';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.dokument (forening_id, filvag, typ, titel) values (f, f || '/../20000000-0000-0000-0000-00000000000c/stadgar.pdf', 'stadgar', 'Smyg');
    raise exception 'FEL: en sökväg med .. gick igenom';
  exception when check_violation then null;
  end;
  x := public.spara_dokument(f, f || '/dokument/stad.pdf', 'avtal', 'Avtal städning', pg_temp.idag(), 'Städbolaget Syd AB', pg_temp.idag() + 400, 3);
  if not exists (select 1 from public.avtal where dokument_id = x and motpart = 'Städbolaget Syd AB') then raise exception 'FEL: avtalet sparades inte med dokumentet'; end if;
  begin
    perform public.spara_dokument(f, f || '/dokument/trasig.pdf', 'avtal', 'Trasigt avtal', null, '', pg_temp.idag() + 400, 3);
    raise exception 'FEL: ett avtal utan motpart gick igenom';
  exception when check_violation then null;
  end;
  if exists (select 1 from public.dokument where filvag = f || '/dokument/trasig.pdf') then raise exception 'FEL: dokumentet blev kvar fast avtalet inte sparades'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a9"}', true) \g /dev/null
do $$
declare x uuid := (select id from hand where namn = 'ny leverantör');
begin
  perform public.bekrafta_bankgiro(x);
  if (select status from public.fakturor where id = x) <> 'att_attestera' then raise exception 'FEL: en annan ledamot kunde inte häva spärren'; end if;
  begin
    perform public.svara_arende((select id from hand where namn = 'ärende'), 'Ett nytt svar ovanpå', 'brev');
    raise exception 'FEL: svaret till medlemmen kunde skrivas över';
  exception when unique_violation then null;
  end;
  raise notice 'ok 46: spärren hävs av någon annan, ändrat bankgiro spärras, svaret står kvar, uppladdaren och sökvägen kan inte fejkas, dokument och avtal sparas tillsammans';
end $$;
reset role;

-- 47. Papperskorgen: inget raderas direkt, protokoll sparas för gott efter första dygnet, att radera för gott
-- kräver två personer, revisorn kan inte kasta något, och ett beslut kan peka på sitt protokoll.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; gammal uuid; nytt uuid; annat uuid; b uuid; svar text;
begin
  insert into public.dokument (forening_id, filvag, typ, titel) values (f, f || '/dokument/prot-gammalt.pdf', 'protokoll', 'Protokoll mars') returning id into gammal;
  insert into public.dokument (forening_id, filvag, typ, titel) values (f, f || '/dokument/prot-nytt.pdf', 'protokoll', 'Protokoll fel fil') returning id into nytt;
  insert into public.dokument (forening_id, filvag, typ, titel) values (f, f || '/dokument/broschyr.pdf', 'ovrigt', 'Broschyr') returning id into annat;
  insert into hand values ('protokoll gammalt', gammal), ('protokoll nytt', nytt), ('annat dokument', annat);
  reset role;
  update public.dokument set uppladdad = now() - interval '3 days' where id = gammal;
  insert into public.dokument (forening_id, filvag, typ, titel)
    values ('20000000-0000-0000-0000-00000000000c', '20000000-0000-0000-0000-00000000000c/prot.pdf', 'protokoll', 'Annans protokoll') returning id into b;
  insert into hand values ('annans protokoll', b);
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);

  begin
    delete from public.dokument where id = annat;
    raise exception 'FEL: ett dokument kunde raderas direkt';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.kasta_dokument(gammal);
    raise exception 'FEL: ett protokoll äldre än ett dygn kunde läggas i papperskorgen';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.dokument set typ = 'ovrigt' where id = gammal;
    raise exception 'FEL: ett gammalt protokoll kunde byta typ';
  exception when insufficient_privilege then null;
  end;
  perform public.kasta_dokument(nytt);
  if (select borttagen_av from public.dokument where id = nytt) <> '10000000-0000-0000-0000-0000000000a1' then raise exception 'FEL: Styrsam sparade inte vem som kastade'; end if;
  begin
    update public.dokument set borttagen = null where id = nytt;
    raise exception 'FEL: papperskorgen kunde ändras direkt';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.radera_dokument(annat);
    raise exception 'FEL: ett dokument utanför papperskorgen kunde raderas';
  exception when invalid_parameter_value then null;
  end;
  perform public.kasta_dokument(annat);
  svar := public.radera_dokument(annat);
  if svar <> 'begard' then raise exception 'FEL: första personen raderade direkt'; end if;
  begin
    perform public.radera_dokument(annat);
    raise exception 'FEL: samma person kunde säga ja två gånger';
  exception when insufficient_privilege then null;
  end;
  insert into public.beslut (forening_id, beslutstext, dokument_id, paragraf) values (f, 'Måla trapphuset', gammal, '§ 7') returning id into b;
  insert into hand values ('beslut med protokoll', b);
  begin
    insert into public.beslut (forening_id, beslutstext, dokument_id) values (f, 'Smyg', (select id from hand where namn = 'annans protokoll'));
    raise exception 'FEL: ett beslut kunde peka på en annan förenings protokoll';
  exception when foreign_key_violation then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true) \g /dev/null
do $$
begin
  if (select count(*) from public.dokument where borttagen is not null and forening_id = '20000000-0000-0000-0000-00000000000a') < 2 then
    raise exception 'FEL: revisorn ser inte papperskorgen';
  end if;
  begin
    perform public.aterstall_dokument((select id from hand where namn = 'annat dokument'));
    raise exception 'FEL: revisorn kunde lägga tillbaka ett dokument';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.radera_dokument((select id from hand where namn = 'annat dokument'));
    raise exception 'FEL: revisorn kunde säga ja till att radera';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a9"}', true) \g /dev/null
do $$
declare annat uuid := (select id from hand where namn = 'annat dokument'); nytt uuid := (select id from hand where namn = 'protokoll nytt'); svar text;
begin
  perform public.aterstall_dokument(nytt);
  if (select borttagen from public.dokument where id = nytt) is not null then raise exception 'FEL: dokumentet lades inte tillbaka'; end if;
  insert into public.avtal (forening_id, motpart, dokument_id) values ('20000000-0000-0000-0000-00000000000a', 'Broschyrtryck AB', annat);
  svar := public.radera_dokument(annat);
  if svar <> '20000000-0000-0000-0000-00000000000a/dokument/broschyr.pdf' then raise exception 'FEL: den andra personens ja raderade inte, svar %', svar; end if;
  if exists (select 1 from public.dokument where id = annat) then raise exception 'FEL: dokumentet finns kvar'; end if;
  if exists (select 1 from public.avtal where motpart = 'Broschyrtryck AB') then raise exception 'FEL: avtalet till dokumentet blev kvar'; end if;
  if not exists (select 1 from public.logg where rad_id = annat and handling = 'delete') then raise exception 'FEL: raderingen syns inte i loggen'; end if;
  if (select dokument_id from public.beslut where id = (select id from hand where namn = 'beslut med protokoll')) is null then raise exception 'FEL: beslutet tappade sitt protokoll'; end if;
  raise notice 'ok 47: inget raderas direkt, protokoll sparas för gott, radering kräver två, revisorn kastar inget, beslut pekar på protokoll';
end $$;
reset role;

-- 48. Respit i läsläget, suppleanter som attesterar, ny formulärnyckel
reset role;
insert into public.abonnemang (forening_id, prov_till) values ('20000000-0000-0000-0000-00000000000c', pg_temp.idag() - 10)
  on conflict (forening_id) do update set prov_till = pg_temp.idag() - 10, bestalld = null, betald_till = null,
    faktura_forfaller = null, faktura_betald = null;
create temp table resp (namn text, id uuid);
grant select on resp to authenticated;
do $$
declare l uuid;
begin
  insert into public.leverantorer (forening_id, namn, bankgiro) values ('20000000-0000-0000-0000-00000000000c', 'Snöröjning AB', '555-0101')
    returning id into l;
  with x as (insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller)
    values ('20000000-0000-0000-0000-00000000000c', l, 'S-48', 900, '555-0101', pg_temp.idag() + 10) returning id)
  insert into resp select 'faktura', id from x;
  with x as (insert into public.arenden (forening_id, rubrik) values ('20000000-0000-0000-0000-00000000000c', 'Fråga under respiten') returning id)
  insert into resp select 'ärende', id from x;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
declare c uuid := '20000000-0000-0000-0000-00000000000c';
begin
  if public.abonnemang_lage(c) <> 'slut' then raise exception 'FEL: Aspen är inte i läsläge'; end if;
  if public.respit_till(c) <> pg_temp.idag() + 20 then raise exception 'FEL: respiten räknas fel: %', public.respit_till(c); end if;
  insert into public.attester (forening_id, faktura_id)
    values (c, (select id from resp where namn = 'faktura'));
  if (select status from public.fakturor where id = (select id from resp where namn = 'faktura')) <> 'attesterad' then
    raise exception 'FEL: attesten under respiten gick inte igenom';
  end if;
  perform public.svara_arende((select id from resp where namn = 'ärende'), 'Vi tittar på det i veckan', 'telefon');
  begin
    perform public.lagg_in_faktura(c, 'Ny leverantör', null, 'N-1', 100, '111-2222', pg_temp.idag() + 5, null);
    raise exception 'FEL: en ny faktura kunde läggas in i läsläge';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update public.abonnemang set prov_till = pg_temp.idag() - 31 where forening_id = '20000000-0000-0000-0000-00000000000c';
update public.fakturor set status = 'att_attestera' where id = (select id from resp where namn = 'faktura');
delete from public.attester where faktura_id = (select id from resp where namn = 'faktura');
set local role authenticated;
do $$
begin
  if public.respit_till('20000000-0000-0000-0000-00000000000c') >= pg_temp.idag() then raise exception 'FEL: respiten tog inte slut'; end if;
  begin
    insert into public.attester (forening_id, faktura_id)
      values ('20000000-0000-0000-0000-00000000000c', (select id from resp where namn = 'faktura'));
    raise exception 'FEL: attest gick efter respiten';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Suppleanter attesterar bara om styrelsen beslutat det
reset role;
update public.abonnemang set prov_till = pg_temp.idag() + 30 where forening_id = '20000000-0000-0000-0000-00000000000c';
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000b8');
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000b8', 'Sara Suppleant', 'hmac-b8');
insert into public.roller (forening_id, person_id, roll, mandat_fran) values
  ('20000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-0000000000b8', 'suppleant', pg_temp.idag() - 10);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b8"}', true) \g /dev/null
do $$
begin
  insert into public.attester (forening_id, faktura_id)
    values ('20000000-0000-0000-0000-00000000000c', (select id from resp where namn = 'faktura'));
  raise exception 'FEL: en suppleant attesterade utan beslut';
exception when insufficient_privilege then null;
end $$;
reset role;
insert into public.attestordning (forening_id, grans, suppleanter_attesterar) values ('20000000-0000-0000-0000-00000000000c', 25000, true)
  on conflict (forening_id) do update set suppleanter_attesterar = true;
set local role authenticated;
do $$
declare c uuid := '20000000-0000-0000-0000-00000000000c'; gammal text; ny text;
begin
  insert into public.attester (forening_id, faktura_id)
    values (c, (select id from resp where namn = 'faktura'));
  if (select status from public.fakturor where id = (select id from resp where namn = 'faktura')) <> 'attesterad' then
    raise exception 'FEL: suppleanten kunde inte attestera trots beslut';
  end if;
  -- Formulärets länk och jouren ändras av ordinarie ledamöter, inte av suppleanten.
  begin
    perform public.ny_formularnyckel(c);
    raise exception 'FEL: suppleanten bytte formulärets länk';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.foreningar set jour_telefon = '08-999 999 99' where id = c;
    raise exception 'FEL: suppleanten ändrade jouren';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
declare c uuid := '20000000-0000-0000-0000-00000000000c'; gammal text; ny text;
begin
  gammal := (select formular_nyckel from public.foreningar where id = c);
  ny := public.ny_formularnyckel(c);
  if ny = gammal or (select formular_nyckel from public.foreningar where id = c) <> ny then raise exception 'FEL: formulärets nyckel byttes inte'; end if;
  begin
    perform public.ny_formularnyckel('20000000-0000-0000-0000-00000000000a');
    raise exception 'FEL: ordföranden i en annan förening bytte formulärets nyckel';
  exception when insufficient_privilege then null;
  end;
  update public.foreningar set jour_telefon = '08-123 456 78', forvaltare = 'Exempelförvaltning' where id = c;
  if (select jour_telefon from public.formular_info(ny)) <> '08-123 456 78' then raise exception 'FEL: formuläret visar inte jouren'; end if;
  if exists (select 1 from public.formular_info(gammal)) then raise exception 'FEL: den gamla nyckeln fungerar fortfarande'; end if;
  begin
    update public.foreningar set jour_telefon = 'ring mig' where id = c;
    raise exception 'FEL: ett jourummer med text godtogs';
  exception when check_violation then null;
  end;
  raise notice 'ok 48: attest och svar fungerar 30 dagar in i läsläget, suppleanter attesterar bara efter beslut, styrelsen byter formulärets nyckel och lägger in jouren';
end $$;
reset role;

-- 49. Betalningen och leverantörerna: en egen förening med ordförande, kassör, ledamot, suppleant och revisor.
reset role;
insert into auth.users (id) values
  ('00000000-0000-0000-0000-000000000091'), ('00000000-0000-0000-0000-000000000092'), ('00000000-0000-0000-0000-000000000093'),
  ('00000000-0000-0000-0000-000000000094'), ('00000000-0000-0000-0000-000000000095');
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000091', 'Olle Ordförande', 'hmac-91'),
  ('10000000-0000-0000-0000-000000000092', '00000000-0000-0000-0000-000000000092', 'Karin Kassör', 'hmac-92'),
  ('10000000-0000-0000-0000-000000000093', '00000000-0000-0000-0000-000000000093', 'Lena Ledamot', 'hmac-93'),
  ('10000000-0000-0000-0000-000000000094', '00000000-0000-0000-0000-000000000094', 'Sven Suppleant', 'hmac-94'),
  ('10000000-0000-0000-0000-000000000095', '00000000-0000-0000-0000-000000000095', 'Rolf Revisor', 'hmac-95');
insert into public.foreningar (id, namn, orgnr, typ, verifierad) values
  ('20000000-0000-0000-0000-00000000000d', 'Brf Dungen', '769600-2002', 'brf', now());
insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran) values
  ('20000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-000000000091', 'ordforande', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-000000000092', 'kassor', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-000000000093', 'ledamot', false, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-000000000094', 'suppleant', false, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-000000000095', 'revisor', false, pg_temp.idag() - 50);
create temp table bet (namn text primary key, id uuid);
grant select, insert, update on bet to authenticated;

-- Kassören lägger in en faktura från en ny leverantör och lägger in leverantören som känd.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare d uuid := '20000000-0000-0000-0000-00000000000d'; x uuid; lev uuid;
begin
  x := public.lagg_in_faktura(d, 'Städ AB', null, 'S-1', 5000, '123-4567', pg_temp.idag() + 10, null, '  12345 67890 ');
  insert into bet values ('faktura', x);
  if (select status from public.fakturor where id = x) <> 'sparrad' then raise exception 'FEL: första fakturan från en ny leverantör spärrades inte'; end if;
  if (select ocr from public.fakturor where id = x) <> '12345 67890' then raise exception 'FEL: OCR-numret sparades inte rensat'; end if;
  begin
    perform public.faktura_betald(x);
    raise exception 'FEL: en spärrad faktura kunde markeras som betald';
  exception when invalid_parameter_value then null;
  end;
  lev := public.foresla_leverantor(d, 'städ ab', null, '123-4567');
  insert into bet values ('leverantör', lev);
  if lev <> (select leverantor_id from public.fakturor where id = x) then raise exception 'FEL: leverantören kändes inte igen på namnet'; end if;
  if (select bankgiro from public.leverantorer where id = lev) is not null then raise exception 'FEL: bankgirot gällde utan att någon annan godkänt det'; end if;
  begin
    perform public.godkann_leverantor(lev);
    raise exception 'FEL: den som lade in leverantören godkände själv bankgirot';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leverantorer set bankgiro = '123-4567' where id = lev;
    raise exception 'FEL: bankgirot kunde skrivas direkt';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leverantorer set foreslaget_av = '10000000-0000-0000-0000-000000000093' where id = lev;
    raise exception 'FEL: avsändaren av förslaget kunde bytas';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.fakturor set betald = pg_temp.idag() where id = x;
    raise exception 'FEL: betald kunde skrivas direkt';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.foresla_leverantor(d, 'X', null, '123-4567');
    raise exception 'FEL: ett namn med en bokstav godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.foresla_leverantor(d, 'Måleri AB', null, '12345678');
    raise exception 'FEL: ett bankgiro utan bindestreck godtogs';
  exception when invalid_parameter_value then null;
  end;
end $$;
-- Suppleanten utan beslut, revisorn och en ordförande i en annan förening godkänner inte.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000094"}', true) \g /dev/null
do $$ begin
  perform public.godkann_leverantor((select id from bet where namn = 'leverantör'));
  raise exception 'FEL: en suppleant utan beslut godkände ett bankgiro';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true) \g /dev/null
do $$ begin
  begin
    perform public.godkann_leverantor((select id from bet where namn = 'leverantör'));
    raise exception 'FEL: revisorn godkände ett bankgiro';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.foresla_leverantor('20000000-0000-0000-0000-00000000000d', 'Revisorns firma', null, '999-0000');
    raise exception 'FEL: revisorn lade in en leverantör';
  exception when insufficient_privilege then null;
  end;
  if (select foreslaget_bankgiro from public.leverantorer where id = (select id from bet where namn = 'leverantör')) <> '123-4567' then
    raise exception 'FEL: revisorn ser inte förslaget';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$ begin
  begin
    perform public.godkann_leverantor((select id from bet where namn = 'leverantör'));
    raise exception 'FEL: en annan förenings ordförande godkände bankgirot';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.faktura_betald((select id from bet where namn = 'faktura'));
    raise exception 'FEL: en annan förening kunde markera fakturan som betald';
  exception when insufficient_privilege then null;
  end;
  update public.foreningar set betalar_sjalv = false where id = '20000000-0000-0000-0000-00000000000d';
  if found then raise exception 'FEL: en annan förening ändrade vem som betalar'; end if;
end $$;
-- Ordföranden godkänner. Fakturan släpps och kräver två attester, och kassören som lade in den attesterar inte.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$
declare d uuid := '20000000-0000-0000-0000-00000000000d'; x uuid := (select id from bet where namn = 'faktura'); lev uuid := (select id from bet where namn = 'leverantör');
begin
  perform public.godkann_leverantor(lev);
  if (select bankgiro from public.leverantorer where id = lev) <> '123-4567' then raise exception 'FEL: bankgirot gäller inte efter godkännandet'; end if;
  if (select foreslaget_bankgiro from public.leverantorer where id = lev) is not null then raise exception 'FEL: förslaget ligger kvar'; end if;
  if (select jsonb_array_length(bankgiro_historik) from public.leverantorer where id = lev) <> 1
     or (select bankgiro_historik -> 0 ->> 'inlagt_av' from public.leverantorer where id = lev) <> '10000000-0000-0000-0000-000000000092' then
    raise exception 'FEL: historiken visar inte vem som lade in och vem som godkände';
  end if;
  if (select status from public.fakturor where id = x) <> 'att_attestera' then raise exception 'FEL: fakturan släpptes inte när bankgirot godkändes'; end if;
  insert into public.attester (forening_id, faktura_id) values (d, x);
  if (select status from public.fakturor where id = x) <> 'att_attestera' then raise exception 'FEL: en attest räckte fast bankgirot var nytt'; end if;
  begin
    perform public.foresla_leverantor(d, 'Städ AB', null, '999-0000');
    raise exception 'FEL: ett bankgiro som redan gäller kunde bytas med ett förslag';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.foresla_leverantor(d, 'Städ AB', null, '123-4567');
    raise exception 'FEL: samma bankgiro kunde föreslås igen';
  exception when unique_violation then null;
  end;
  update public.foreningar set betalar_sjalv = true where id = d;
  if not found then raise exception 'FEL: ordföranden kunde inte säga vem som betalar'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000093"}', true) \g /dev/null
do $$
declare d uuid := '20000000-0000-0000-0000-00000000000d'; x uuid := (select id from bet where namn = 'faktura'); y uuid; lev2 uuid;
begin
  insert into public.attester (forening_id, faktura_id) values (d, x);
  if (select status from public.fakturor where id = x) <> 'attesterad' then raise exception 'FEL: två attester räckte inte'; end if;
  -- Nästa faktura från samma leverantör med samma bankgiro spärras inte. Det gamla anropet utan OCR fungerar.
  y := public.lagg_in_faktura(d, 'Städ AB', null, 'S-2', 100, '123-4567', pg_temp.idag() + 5, null);
  insert into bet values ('faktura2', y);
  if (select status from public.fakturor where id = y) <> 'att_attestera' then raise exception 'FEL: en känd leverantör spärrades'; end if;
  -- Ett förslag som tas bort försvinner helt när leverantören inte har några fakturor.
  lev2 := public.foresla_leverantor(d, 'Hiss AB', '556600-0001', '222-3333');
  perform public.avvisa_leverantor(lev2);
  if exists (select 1 from public.leverantorer where id = lev2) then raise exception 'FEL: en avvisad leverantör utan fakturor låg kvar'; end if;
end $$;
-- Betalningen: revisorn läser men markerar inte, kassören markerar och kan ta tillbaka det, ingen annan.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true) \g /dev/null
do $$ begin
  perform public.faktura_betald((select id from bet where namn = 'faktura'));
  raise exception 'FEL: revisorn markerade en faktura som betald';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare x uuid := (select id from bet where namn = 'faktura');
begin
  perform public.faktura_betald(x);
  if (select betald from public.fakturor where id = x) is null
     or (select betald_av from public.fakturor where id = x) <> '10000000-0000-0000-0000-000000000092' then
    raise exception 'FEL: betalningen sparades inte med vem och när';
  end if;
  begin
    perform public.faktura_betald(x);
    raise exception 'FEL: samma faktura markerades som betald två gånger';
  exception when invalid_parameter_value then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$
declare d uuid := '20000000-0000-0000-0000-00000000000d';
begin
  begin
    perform public.faktura_inte_betald((select id from bet where namn = 'faktura'));
    raise exception 'FEL: någon annan tog tillbaka betalningen';
  exception when insufficient_privilege then null;
  end;
  insert into public.attester (forening_id, faktura_id) values (d, (select id from bet where namn = 'faktura2'));
  if (select status from public.fakturor where id = (select id from bet where namn = 'faktura2')) <> 'attesterad' then
    raise exception 'FEL: en liten faktura till ett känt bankgiro behövde mer än en attest';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true) \g /dev/null
do $$ begin
  if (select betald_av from public.fakturor where id = (select id from bet where namn = 'faktura')) is null then
    raise exception 'FEL: revisorn ser inte vem som markerade fakturan som betald';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare x uuid := (select id from bet where namn = 'faktura');
begin
  perform public.faktura_inte_betald(x);
  if (select betald from public.fakturor where id = x) is not null then raise exception 'FEL: betalningen gick inte att ta tillbaka'; end if;
  perform public.faktura_betald(x);
end $$;
reset role;
update public.fakturor set betald_markerad = now() - interval '8 days' where id = (select id from bet where namn = 'faktura');
do $$ begin
  update public.fakturor set ocr = '999' where id = (select id from bet where namn = 'faktura');
  raise exception 'FEL: OCR-numret kunde ändras efter attesten';
exception when insufficient_privilege then null;
end $$;
-- I läsläget, under respiten, går det att markera som betald men inte att lägga in leverantörer.
update public.abonnemang set prov_till = pg_temp.idag() - 10 where forening_id = '20000000-0000-0000-0000-00000000000d';
set local role authenticated;
do $$
declare d uuid := '20000000-0000-0000-0000-00000000000d';
begin
  begin
    perform public.faktura_inte_betald((select id from bet where namn = 'faktura'));
    raise exception 'FEL: betalningen togs tillbaka efter sju dagar';
  exception when insufficient_privilege then null;
  end;
  perform public.faktura_betald((select id from bet where namn = 'faktura2'));
  begin
    perform public.foresla_leverantor(d, 'Måleri AB', null, '444-5555');
    raise exception 'FEL: en leverantör lades in i läsläge';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 49: OCR sparas, en känd leverantör kräver två i styrelsen, fakturan släpps med två attester, och betalningen markeras av styrelsen, också under respiten';
end $$;
reset role;
update public.abonnemang set prov_till = pg_temp.idag() + 30 where forening_id = '20000000-0000-0000-0000-00000000000d';

-- 50. Årets uppgifter: styrelsen lägger in, bara databasen bockar av och flyttar fram dagen.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$
declare d uuid := '20000000-0000-0000-0000-00000000000d'; u uuid;
begin
  insert into public.arshjul (forening_id, handelse, datum, upprepning, ansvarig_person_id)
    values (d, 'Årsstämma', pg_temp.idag() - 5, 'arligen', '10000000-0000-0000-0000-000000000093') returning id into u;
  insert into bet values ('stämma', u);
  if (select typ from public.arshjul where id = u) <> 'ovrigt' then raise exception 'FEL: en ny uppgift märks som lag'; end if;
  insert into public.arshjul (forening_id, handelse, datum, upprepning) values (d, 'Byta lås i källaren', pg_temp.idag() + 20, 'ingen') returning id into u;
  insert into bet values ('lås', u);
  insert into public.arshjul (forening_id, handelse, datum, upprepning) values (d, 'Ventilationskontroll', (pg_temp.idag() - interval '4 years')::date, 'vart_tredje_ar') returning id into u;
  insert into bet values ('ovk', u);
  begin
    insert into public.arshjul (forening_id, handelse, datum, ansvarig_person_id) values (d, 'Smyg', pg_temp.idag(), '10000000-0000-0000-0000-0000000000a1');
    raise exception 'FEL: en person utan uppdrag i föreningen blev ansvarig';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.arshjul set avslutad = true where id = u;
    raise exception 'FEL: en uppgift kunde avslutas direkt';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.arshjul (forening_id, handelse, datum) values (d, '', pg_temp.idag());
    raise exception 'FEL: en uppgift utan text godtogs';
  exception when check_violation then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true) \g /dev/null
do $$ begin
  if not exists (select 1 from public.arshjul where id = (select id from bet where namn = 'stämma')) then raise exception 'FEL: revisorn ser inte årets uppgifter'; end if;
  perform public.arshjul_klart((select id from bet where namn = 'stämma'));
  raise exception 'FEL: revisorn bockade av en uppgift';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$ begin
  if exists (select 1 from public.arshjul where forening_id = '20000000-0000-0000-0000-00000000000d') then raise exception 'FEL: en annan förening ser årets uppgifter'; end if;
  perform public.arshjul_klart((select id from bet where namn = 'stämma'));
  raise exception 'FEL: en annan förening bockade av en uppgift';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000093"}', true) \g /dev/null
do $$
declare n date; gammal date;
begin
  gammal := (select datum from public.arshjul where id = (select id from bet where namn = 'stämma'));
  n := public.arshjul_klart((select id from bet where namn = 'stämma'));
  if n <> (gammal + interval '1 year')::date or (select datum from public.arshjul where id = (select id from bet where namn = 'stämma')) <> n then
    raise exception 'FEL: årsstämman flyttades inte ett år fram: %', n;
  end if;
  if (select klar_av from public.arshjul where id = (select id from bet where namn = 'stämma')) <> '10000000-0000-0000-0000-000000000093' then
    raise exception 'FEL: det syns inte vem som bockade av';
  end if;
  gammal := (select datum from public.arshjul where id = (select id from bet where namn = 'ovk'));
  n := public.arshjul_klart((select id from bet where namn = 'ovk'));
  if n <> (gammal + interval '6 years')::date or n <= pg_temp.idag() then raise exception 'FEL: en försenad uppgift vart tredje år hamnade på fel dag: %', n; end if;
  n := public.arshjul_klart((select id from bet where namn = 'lås'));
  if n is not null or not (select avslutad from public.arshjul where id = (select id from bet where namn = 'lås')) then
    raise exception 'FEL: en uppgift som inte kommer tillbaka avslutades inte';
  end if;
  begin
    perform public.arshjul_klart((select id from bet where namn = 'lås'));
    raise exception 'FEL: en avslutad uppgift bockades av igen';
  exception when invalid_parameter_value then null;
  end;
  raise notice 'ok 50: årets uppgifter läggs in av styrelsen, bockas av genom databasen, kommer tillbaka rätt år och syns inte för andra';
end $$;
reset role;

-- 51. Påminnelser: veckobrevet räknar rätt per person, och ingenting går sönder utan nyckel eller pg_net.
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000071', 'ordf@exempel.test'), ('00000000-0000-0000-0000-000000000072', 'kassor@exempel.test'),
  ('00000000-0000-0000-0000-000000000073', 'ledamot@exempel.test'), ('00000000-0000-0000-0000-000000000074', 'suppleant@exempel.test'),
  ('00000000-0000-0000-0000-000000000075', 'revisor@exempel.test'), ('00000000-0000-0000-0000-000000000076', null);
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000071', 'Ove Ordförande', 'hmac-71'),
  ('10000000-0000-0000-0000-000000000072', '00000000-0000-0000-0000-000000000072', 'Kim Kassör', 'hmac-72'),
  ('10000000-0000-0000-0000-000000000073', '00000000-0000-0000-0000-000000000073', 'Lo <b>Ledamot</b>', 'hmac-73'),
  ('10000000-0000-0000-0000-000000000074', '00000000-0000-0000-0000-000000000074', 'Siv Suppleant', 'hmac-74'),
  ('10000000-0000-0000-0000-000000000075', '00000000-0000-0000-0000-000000000075', 'Rut Revisor', 'hmac-75'),
  ('10000000-0000-0000-0000-000000000076', '00000000-0000-0000-0000-000000000076', 'Utan Adress', 'hmac-76');
insert into public.foreningar (id, namn, orgnr, typ, verifierad, betalar_sjalv) values
  ('20000000-0000-0000-0000-0000000000f0', 'Brf Gläntan', '769600-2003', 'brf', now(), true);
insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran) values
  ('20000000-0000-0000-0000-0000000000f0', '10000000-0000-0000-0000-000000000071', 'ordforande', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-0000000000f0', '10000000-0000-0000-0000-000000000072', 'kassor', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-0000000000f0', '10000000-0000-0000-0000-000000000073', 'ledamot', false, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-0000000000f0', '10000000-0000-0000-0000-000000000074', 'suppleant', false, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-0000000000f0', '10000000-0000-0000-0000-000000000075', 'revisor', false, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-0000000000f0', '10000000-0000-0000-0000-000000000076', 'ledamot', false, pg_temp.idag() - 50);

do $$
begin
  if exists (select 1 from public.veckobrev_rader() where forening_id = '20000000-0000-0000-0000-0000000000f0') then
    raise exception 'FEL: någon skulle få ett mejl fast ingenting väntar';
  end if;
end $$;

-- Kassören lägger in en faktura från en ny leverantör. Den spärras, och mejlet får inte stoppa den.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; x uuid;
begin
  x := public.lagg_in_faktura(g, 'Tak och Plåt AB', null, 'T-1', 8000, '555-1234', pg_temp.idag() + 10, null, null);
  if (select status from public.fakturor where id = x) <> 'sparrad' then raise exception 'FEL: fakturan spärrades inte'; end if;
  if not public.mina_paminnelser() then raise exception 'FEL: påminnelserna är inte på från början'; end if;
  begin
    perform public.skicka_veckobrev(true);
    raise exception 'FEL: en inloggad kunde köra veckobrevet';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.veckobrev_rader();
    raise exception 'FEL: en inloggad kunde läsa vad som väntar på andra';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.brev_logg;
    raise exception 'FEL: en inloggad kunde läsa loggen över mejl';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.brev_installningar;
    raise exception 'FEL: en inloggad kunde läsa inställningarna för mejl';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.personer set paminnelser = false where auth_user_id = auth.uid();
    raise exception 'FEL: påminnelserna kunde ändras förbi funktionen';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- En medlem väntar på svar, ett beslut ska följas upp av ledamoten, och en av årets uppgifter är nära.
insert into public.arenden (forening_id, rubrik) values ('20000000-0000-0000-0000-0000000000f0', 'Trasig lampa i trapphuset');
insert into public.beslut (forening_id, beslutstext, ansvarig_person_id, uppfoljning)
  values ('20000000-0000-0000-0000-0000000000f0', 'Ta in offert på taket', '10000000-0000-0000-0000-000000000073', pg_temp.idag() + 7);
insert into public.arshjul (forening_id, handelse, datum, upprepning)
  values ('20000000-0000-0000-0000-0000000000f0', 'Årsstämma', pg_temp.idag() + 20, 'arligen');

do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; r record; n int;
begin
  if (select count(*) from public.brev_logg where forening_id = g) <> 0 then raise exception 'FEL: ett mejl loggades som skickat utan nyckel'; end if;

  -- Ordföranden: kan kontrollera den spärrade fakturan, ser ärendet och årets uppgift, men inte ledamotens beslut.
  select * into r from public.veckobrev_rader() where person_id = '10000000-0000-0000-0000-000000000071' and forening_id = g;
  if not found or (r.attestera, r.sparrade, r.betala, r.arenden, r.leverantorer, r.beslut, r.aret) is distinct from (0, 1, 0, 1, 0, 0, 1) then
    raise exception 'FEL: ordförandens rad blev %', r;
  end if;
  if r.epost <> 'ordf@exempel.test' then raise exception 'FEL: fel adress för ordföranden'; end if;
  -- Kassören lade in fakturan själv och kan inte kontrollera den.
  select * into r from public.veckobrev_rader() where person_id = '10000000-0000-0000-0000-000000000072' and forening_id = g;
  if (r.sparrade, r.arenden, r.aret) is distinct from (0, 1, 1) then raise exception 'FEL: kassörens rad blev %', r; end if;
  -- Ledamoten har dessutom beslutet.
  select * into r from public.veckobrev_rader() where person_id = '10000000-0000-0000-0000-000000000073' and forening_id = g;
  if (r.sparrade, r.beslut) is distinct from (1, 1) then raise exception 'FEL: ledamotens rad blev %', r; end if;
  -- Suppleanten attesterar inte och får därför inte veta om spärren, men ser ärendet.
  select * into r from public.veckobrev_rader() where person_id = '10000000-0000-0000-0000-000000000074' and forening_id = g;
  if (r.sparrade, r.attestera, r.arenden) is distinct from (0, 0, 1) then raise exception 'FEL: suppleantens rad blev %', r; end if;
  -- Revisorn och den utan adress får inget.
  if exists (select 1 from public.veckobrev_rader() where person_id in ('10000000-0000-0000-0000-000000000075', '10000000-0000-0000-0000-000000000076')) then
    raise exception 'FEL: revisorn eller någon utan adress skulle få ett mejl';
  end if;

  -- Torrkörning räknar fyra. Den riktiga körningen skickar ingenting här, för nyckeln och pg_net saknas.
  select count(*) into n from public.veckobrev_rader() where forening_id = g;
  if n <> 4 then raise exception 'FEL: % personer skulle få veckobrevet, inte fyra', n; end if;
  if public.skicka_veckobrev(true) < 4 then raise exception 'FEL: torrkörningen räknade för få'; end if;
  if public.skicka_veckobrev() <> 0 then raise exception 'FEL: veckobrevet påstod sig ha skickat något utan nyckel'; end if;
  if public.skicka_sparrbrev((select id from public.fakturor where forening_id = g limit 1)) <> 0 then
    raise exception 'FEL: mejlet om spärren påstod sig ha skickat något utan nyckel';
  end if;
  if (select count(*) from public.brev_logg where forening_id = g) <> 0 then raise exception 'FEL: loggen fylldes utan att något skickades'; end if;

  -- Den som redan har fått veckans mejl får inget till.
  insert into public.brev_logg (person_id, forening_id, typ) values ('10000000-0000-0000-0000-000000000071', g, 'vecka');
  if public.skicka_veckobrev(true) <> (select count(*) from public.veckobrev_rader()) - 1 then
    raise exception 'FEL: den som redan fått veckans mejl räknades igen';
  end if;
  -- Text från användare görs ofarlig.
  if public.brev_ren('Lo <b>Ledamot</b> & "Co"') <> 'Lo &lt;b&gt;Ledamot&lt;/b&gt; &amp; &quot;Co&quot;' then
    raise exception 'FEL: text i mejlet rensades inte';
  end if;
  if public.brev_rad(1, 'En sak', 'saker') <> '<li>En sak</li>' or public.brev_rad(3, 'En sak', 'saker') <> '<li>3 saker</li>' or public.brev_rad(0, 'En sak', 'saker') <> '' then
    raise exception 'FEL: raderna i mejlet blev fel';
  end if;
end $$;

-- Ledamoten stänger av sina mejl, och föreningen hamnar sedan i läsläge.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
begin
  if public.satt_paminnelser(false) then raise exception 'FEL: påminnelserna stängdes inte av'; end if;
  if public.mina_paminnelser() then raise exception 'FEL: avstängda påminnelser lästes som på'; end if;
end $$;
reset role;
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0';
begin
  if exists (select 1 from public.veckobrev_rader() where person_id = '10000000-0000-0000-0000-000000000073') then
    raise exception 'FEL: den som stängt av mejlen står kvar på listan';
  end if;
  update public.abonnemang set prov_till = pg_temp.idag() - 10, bestalld = null, betald_till = null where forening_id = g;
  if not exists (select 1 from public.veckobrev_rader() where forening_id = g) then
    raise exception 'FEL: under respiten ska mejlen fortsätta';
  end if;
  update public.abonnemang set prov_till = pg_temp.idag() - 40 where forening_id = g;
  if exists (select 1 from public.veckobrev_rader() where forening_id = g) then
    raise exception 'FEL: en låst förening fick fortfarande mejl';
  end if;
  raise notice 'ok 51: veckobrevet räknar rätt per person, hoppar över den som stängt av, revisorn och låsta föreningar, och ingenting skickas eller går sönder utan nyckel';
end $$;

-- 52. Attestreglerna ändras av två ordinarie ledamöter, aldrig av en ensam.
reset role;
update public.abonnemang set prov_till = pg_temp.idag() + 30 where forening_id = '20000000-0000-0000-0000-0000000000f0';
insert into public.attestordning (forening_id, grans) values ('20000000-0000-0000-0000-0000000000f0', 25000)
  on conflict (forening_id) do update set grans = 25000, suppleanter_attesterar = false;
set local role authenticated;
-- Suppleanten får inte föreslå.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000074"}', true) \g /dev/null
do $$
begin
  begin
    perform public.foresla_attestregler('20000000-0000-0000-0000-0000000000f0', 40000, false, 'Styrelsemöte 3 december, § 6');
    raise exception 'FEL: suppleanten kunde föreslå nya attestregler';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Ordföranden föreslår, men kan inte godkänna sitt eget förslag. Beslutet måste anges.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0';
begin
  begin
    perform public.foresla_attestregler(g, 40000, true, '  ');
    raise exception 'FEL: förslaget sparades utan beslut';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.foresla_attestregler(g, 25000.5, false, 'Styrelsemöte 3 december, § 6');
    raise exception 'FEL: en gräns med ören godtogs';
  exception when invalid_parameter_value then null;
  end;
  perform public.foresla_attestregler(g, 40000, true, 'Styrelsemöte 3 december, § 6');
  begin
    perform public.godkann_attestregler(g);
    raise exception 'FEL: ordföranden kunde godkänna sitt eget förslag';
  exception when insufficient_privilege then null;
  end;
  if (select grans from public.attestordning where forening_id = g) <> 25000 then
    raise exception 'FEL: gränsen ändrades innan någon annan godkänt';
  end if;
  -- Ingen kan skriva i tabellen direkt.
  begin
    update public.attestordning set grans = 1000000 where forening_id = g;
    if (select grans from public.attestordning where forening_id = g) = 1000000 then raise exception 'FEL: gränsen kunde ändras direkt i tabellen'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;
-- Revisorn ser förslaget men kan inte godkänna det.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
begin
  if (select foreslagen_grans from public.attestordning where forening_id = '20000000-0000-0000-0000-0000000000f0') <> 40000 then
    raise exception 'FEL: revisorn ser inte förslaget';
  end if;
  begin
    perform public.godkann_attestregler('20000000-0000-0000-0000-0000000000f0');
    raise exception 'FEL: revisorn kunde godkänna attestregler';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Kassören godkänner. Nu gäller de nya reglerna, och de gamla står i historiken.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true) \g /dev/null
do $$
declare a public.attestordning;
begin
  perform public.godkann_attestregler('20000000-0000-0000-0000-0000000000f0');
  select * into a from public.attestordning where forening_id = '20000000-0000-0000-0000-0000000000f0';
  if a.grans <> 40000 or not a.suppleanter_attesterar or a.beslut <> 'Styrelsemöte 3 december, § 6' or a.beslutad <> pg_temp.idag() then
    raise exception 'FEL: reglerna blev inte de godkända: %', a;
  end if;
  if a.foreslagen_grans is not null or a.foreslaget_av is not null then raise exception 'FEL: förslaget låg kvar efter godkännandet'; end if;
  if jsonb_array_length(a.historik) <> 1 or (a.historik -> 0 ->> 'grans')::numeric <> 25000
     or a.historik -> 0 ->> 'godkant_av' <> '10000000-0000-0000-0000-000000000072' then
    raise exception 'FEL: historiken blev fel: %', a.historik;
  end if;
  -- Ett nytt förslag kan tas bort av vem som helst i styrelsen.
  perform public.foresla_attestregler('20000000-0000-0000-0000-0000000000f0', 30000, true, 'Styrelsemöte 10 december, § 2');
  perform public.avvisa_attestregler('20000000-0000-0000-0000-0000000000f0');
  if (select foreslagen_grans from public.attestordning where forening_id = '20000000-0000-0000-0000-0000000000f0') is not null then
    raise exception 'FEL: förslaget gick inte att ta bort';
  end if;
end $$;
-- I läsläge går reglerna inte att ändra.
reset role;
update public.abonnemang set prov_till = pg_temp.idag() - 40 where forening_id = '20000000-0000-0000-0000-0000000000f0';
set local role authenticated;
do $$
begin
  begin
    perform public.foresla_attestregler('20000000-0000-0000-0000-0000000000f0', 50000, false, 'Styrelsemöte 12 december, § 4');
    raise exception 'FEL: attestreglerna kunde ändras i läsläge';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 52: attestreglerna ändras av en ordinarie ledamot och godkänns av en annan, med beslutet angivet; suppleanter, revisorn, den som föreslog och läsläget stoppas, och historiken sparas';
end $$;
reset role;

-- 53. En faktura avvisas med skäl, ett ändrat bankgiro kräver ett samtal och en andra ledamot, och det som är svårt att ta tillbaka görs av ordinarie ledamöter.
update public.abonnemang set prov_till = pg_temp.idag() + 30 where forening_id = '20000000-0000-0000-0000-0000000000f0';
insert into public.leverantorer (forening_id, namn, bankgiro) values ('20000000-0000-0000-0000-0000000000f0', 'Städ Syd AB', '123-4567');
insert into public.dokument (forening_id, filvag, typ, titel, borttagen)
  values ('20000000-0000-0000-0000-0000000000f0', '20000000-0000-0000-0000-0000000000f0/dokument/gammal.pdf', 'ovrigt', 'Gammal lapp', now());
create temp table av (namn text primary key, id uuid);
grant all on av to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0';
begin
  insert into av values ('bytt', public.lagg_in_faktura(g, 'Städ Syd AB', null, 'S-90', 6200, '987-6543', pg_temp.idag() + 10, null, null));
  if (select status from public.fakturor where id = (select id from av where namn = 'bytt')) <> 'sparrad' then raise exception 'FEL: ett ändrat bankgiro spärrades inte'; end if;
  insert into av values ('egen', public.lagg_in_faktura(g, 'Städ Syd AB', null, 'S-91', 300, '123-4567', pg_temp.idag() + 10, null, null));
  -- Kassören avvisar sin egen faktura, med skäl.
  perform public.avvisa_faktura((select id from av where namn = 'egen'), 'Fel belopp, läggs in igen');
  if (select status from public.fakturor where id = (select id from av where namn = 'egen')) <> 'avvisad' then raise exception 'FEL: den som lade in fakturan kunde inte avvisa den'; end if;
end $$;
-- Revisorn kan inte avvisa.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$ begin
  perform public.avvisa_faktura((select id from av where namn = 'bytt'), 'Ser konstig ut');
  raise exception 'FEL: revisorn avvisade en faktura';
exception when insufficient_privilege then null;
end $$;
-- Ledamoten ringer. Samtalet sparas med ledamoten som den som ringde, vad som än skickas med.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; x uuid := (select id from av where namn = 'bytt'); lev uuid;
begin
  lev := (select leverantor_id from public.fakturor where id = x);
  insert into public.leverantorskontroller (forening_id, leverantor_id, typ, resultat, kalla, kontrollerad_av)
    values (g, lev, 'ringd_pa_avtalets_nummer', 'stammer', 'ledamot', '10000000-0000-0000-0000-000000000071');
  if (select kontrollerad_av from public.leverantorskontroller where leverantor_id = lev order by kontrollerad desc limit 1) <> '10000000-0000-0000-0000-000000000073' then
    raise exception 'FEL: samtalet sparades inte med den som ringde';
  end if;
  perform public.bekrafta_bankgiro(x);
  if (select status from public.fakturor where id = x) <> 'att_attestera' then raise exception 'FEL: samtalet släppte inte fakturan'; end if;
  if (select bankgiro from public.leverantorer where id = lev) <> '123-4567' then raise exception 'FEL: ett samtal bytte det kända bankgirot'; end if;
  if (select foreslaget_bankgiro from public.leverantorer where id = lev) <> '987-6543'
     or (select foreslaget_av from public.leverantorer where id = lev) <> '10000000-0000-0000-0000-000000000073' then
    raise exception 'FEL: det nya bankgirot väntar inte på en andra ledamot';
  end if;
  begin
    perform public.godkann_leverantor(lev);
    raise exception 'FEL: den som ringde kunde själv godkänna bankgirot';
  exception when insufficient_privilege then null;
  end;
  -- Nästa faktura till det nya bankgirot spärras tills någon annan har sagt ja.
  insert into av values ('nasta', public.lagg_in_faktura(g, 'Städ Syd AB', null, 'S-92', 6200, '987-6543', pg_temp.idag() + 40, null, null));
  if (select status from public.fakturor where id = (select id from av where namn = 'nasta')) <> 'sparrad' then raise exception 'FEL: nästa faktura släpptes utan ett andra ja'; end if;
  -- En beslutsansvarig måste sitta i styrelsen.
  begin
    insert into public.beslut (forening_id, beslutstext, ansvarig_person_id) values (g, 'Revisorn ska följa upp', '10000000-0000-0000-0000-000000000075');
    raise exception 'FEL: revisorn blev ansvarig för ett beslut';
  exception when invalid_parameter_value then null;
  end;
  insert into public.beslut (forening_id, beslutstext, ansvarig_person_id) values (g, 'Byta lampor i trapphuset', '10000000-0000-0000-0000-000000000074');
  insert into public.beslut (forening_id, beslutstext, ansvarig_person_id) values (g, 'Beställa ny hängränna', '10000000-0000-0000-0000-000000000073');
end $$;
-- Ordföranden säger ja. Nu är det nya bankgirot det kända, med det gamla i historiken.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true) \g /dev/null
do $$
declare x uuid := (select id from av where namn = 'bytt'); lev uuid; h jsonb;
begin
  lev := (select leverantor_id from public.fakturor where id = x);
  perform public.godkann_leverantor(lev);
  select bankgiro_historik into h from public.leverantorer where id = lev;
  if (select bankgiro from public.leverantorer where id = lev) <> '987-6543' or h -> -1 ->> 'tidigare' <> '123-4567'
     or h -> -1 ->> 'satt' <> 'samtal_och_godkant' then
    raise exception 'FEL: bankgirot byttes inte rätt efter det andra ja: %', h;
  end if;
  if (select status from public.fakturor where id = (select id from av where namn = 'nasta')) <> 'att_attestera' then
    raise exception 'FEL: den spärrade fakturan till det godkända bankgirot släpptes inte';
  end if;
  -- Ordföranden avvisar en faktura. Utan skäl går det inte, och en avvisad faktura kan inte attesteras.
  begin
    perform public.avvisa_faktura(x, ' ');
    raise exception 'FEL: en faktura avvisades utan skäl';
  exception when invalid_parameter_value then null;
  end;
  perform public.avvisa_faktura(x, 'Dubbelfakturerad, samma som S-92');
  if (select (status, avvisad_av, avvisad_orsak) from public.fakturor where id = x)
     is distinct from ('avvisad'::text, '10000000-0000-0000-0000-000000000071'::uuid, 'Dubbelfakturerad, samma som S-92'::text) then
    raise exception 'FEL: avvisningen sparades inte med vem och varför';
  end if;
  begin
    insert into public.attester (forening_id, faktura_id) values ('20000000-0000-0000-0000-0000000000f0', x);
    raise exception 'FEL: en avvisad faktura kunde attesteras';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.avvisa_faktura(x, 'En gång till');
    raise exception 'FEL: en faktura kunde avvisas två gånger';
  exception when invalid_parameter_value then null;
  end;
end $$;
-- Suppleanten bockar av sitt eget beslut men inte någon annans, och raderar inte dokument.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000074"}', true) \g /dev/null
do $$
begin
  update public.beslut set status = 'genomfort' where beslutstext = 'Byta lampor i trapphuset';
  if (select status from public.beslut where beslutstext = 'Byta lampor i trapphuset') <> 'genomfort' then raise exception 'FEL: den ansvarige suppleanten kunde inte bocka av'; end if;
  begin
    update public.beslut set status = 'genomfort' where beslutstext = 'Beställa ny hängränna';
    raise exception 'FEL: suppleanten bockade av någon annans beslut';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.radera_dokument((select id from public.dokument where titel = 'Gammal lapp'));
    raise exception 'FEL: suppleanten bad om att radera ett dokument';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 53: fakturor avvisas med skäl av rätt personer, ett ändrat bankgiro kräver samtal och en andra ledamot, samtalet sparar vem som ringde, beslutsansvariga sitter i styrelsen och suppleanter gör inte det som är svårt att ta tillbaka';
end $$;
-- 54. Årets uppgifter varje månad och kvartal, och stämman med kallelsetid och motioner.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true) \g /dev/null
do $$
declare m uuid; k uuid; mote uuid; st uuid;
begin
  insert into public.arshjul (forening_id, handelse, datum, upprepning, typ)
    values ('20000000-0000-0000-0000-0000000000f0', 'Stäm av bankkontot', '2099-01-31', 'manadsvis', 'ekonomi') returning id into m;
  insert into public.arshjul (forening_id, handelse, datum, upprepning, typ)
    values ('20000000-0000-0000-0000-0000000000f0', 'Gå igenom budgeten', '2099-01-15', 'kvartalsvis', 'ekonomi') returning id into k;
  if public.arshjul_klart(m) <> '2099-02-28' then raise exception 'FEL: en månadsuppgift den 31 januari flyttades inte till sista februari'; end if;
  if public.arshjul_klart(k) <> '2099-04-15' then raise exception 'FEL: en kvartalsuppgift flyttades inte tre månader'; end if;
  begin
    insert into public.arshjul (forening_id, handelse, datum, upprepning, typ)
      values ('20000000-0000-0000-0000-0000000000f0', 'Varje vecka', '2099-01-01', 'veckovis', 'ovrigt');
    raise exception 'FEL: en okänd upprepning sparades';
  exception when check_violation then null;
  end;
  insert into public.moten (forening_id, typ, datum, plats, dagordning)
    values ('20000000-0000-0000-0000-0000000000f0', 'stamma', '2099-05-27 16:30+00', 'Föreningslokalen', '["Stämmans öppnande"]') returning id into mote;
  insert into public.stammor (forening_id, mote_id, motion_sista_dag, kallelse_veckor)
    values ('20000000-0000-0000-0000-0000000000f0', mote, '2099-02-28', 3) returning id into st;
  begin
    update public.stammor set kallelse_veckor = 8 where id = st;
    raise exception 'FEL: en kallelsetid på åtta veckor sparades';
  exception when check_violation then null;
  end;
  insert into public.motioner (forening_id, stamma_id, rubrik, text, inlamnad_av)
    values ('20000000-0000-0000-0000-0000000000f0', st, 'Laddplatser', 'Ta in offerter på laddplatser.', 'Lena, lägenhet 1102');
  update public.motioner set styrelsens_yttrande = 'Styrelsen föreslår bifall.' where stamma_id = st;
  update public.stammor set kallelse_skickad = now() where id = st;
  if (select count(*) from public.motioner where stamma_id = st and styrelsens_yttrande is not null and inlamnad_av is not null) <> 1
     or (select kallelse_skickad from public.stammor where id = st) is null then
    raise exception 'FEL: motionen eller kallelsen sparades inte';
  end if;
end $$;
-- Revisorn läser stämman men lägger inte in motioner.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
begin
  if (select count(*) from public.stammor where kallelse_veckor = 3) <> 1 then raise exception 'FEL: revisorn ser inte stämman'; end if;
  begin
    insert into public.motioner (forening_id, stamma_id, rubrik, text)
      values ('20000000-0000-0000-0000-0000000000f0', (select id from public.stammor where kallelse_veckor = 3), 'Från revisorn', 'Text');
    raise exception 'FEL: revisorn lade in en motion';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 54: årets uppgifter kommer tillbaka varje månad och kvartal, stämman sparar kallelsetid, motioner och yttranden, och revisorn läser men skriver inte';
end $$;
reset role;

-- 55. Bedrägeriskyddet: varje faktura säger vad den gäller, uppdelade fakturor kräver två attester, och en falsk faktura
--     spärrar leverantören och varnar bankgirot för andra föreningar när en andra ordinarie ledamot har bekräftat.
reset role;
update public.abonnemang set prov_till = pg_temp.idag() + 30 where forening_id = '20000000-0000-0000-0000-0000000000f0';
insert into public.attestordning (forening_id, grans) values ('20000000-0000-0000-0000-0000000000f0', 25000)
  on conflict (forening_id) do update set grans = 25000, foreslagen_grans = null, suppleanter_attesterar = false;
insert into public.leverantorer (forening_id, namn, bankgiro) values ('20000000-0000-0000-0000-0000000000f0', 'Takfirman Norr AB', '555-1111');
insert into public.avtal (forening_id, motpart) values ('20000000-0000-0000-0000-0000000000f0', 'Takfirman Norr AB');
insert into public.avtal (forening_id, motpart)
  select id, 'Annan förenings avtal' from public.foreningar where id <> '20000000-0000-0000-0000-0000000000f0' limit 1;
create temp table bf (namn text primary key, id uuid);
grant all on bf to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0';
  eget uuid := (select id from public.avtal where forening_id = g and motpart = 'Takfirman Norr AB');
  annat uuid := (select id from public.avtal where motpart = 'Annan förenings avtal');
begin
  begin
    perform public.lagg_in_faktura(g, 'Takfirman Norr AB', null, 'T-1', 900, '555-1111', pg_temp.idag() + 10, null, null, 'avtal', annat);
    raise exception 'FEL: en faktura kunde peka på en annan förenings avtal';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lagg_in_faktura(g, 'Takfirman Norr AB', null, 'T-1', 900, '555-1111', pg_temp.idag() + 10, null, null, 'bestallning', null, null,
                                   '10000000-0000-0000-0000-000000000075');
    raise exception 'FEL: revisorn angavs som den som beställde';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lagg_in_faktura(g, 'Takfirman Norr AB', null, 'T-1', 900, '555-1111', pg_temp.idag() + 10, null, null, 'nagot');
    raise exception 'FEL: ett okänt svar om vad fakturan gäller godtogs';
  exception when invalid_parameter_value then null;
  end;
  -- Ingen vet vad fakturan gäller: den spärras, och ett samtal om bankgirot släpper den inte.
  insert into bf values ('okand', public.lagg_in_faktura(g, 'Takfirman Norr AB', null, 'T-2', 900, '555-1111', pg_temp.idag() + 10, null, null, 'okand'));
  if (select status || '/' || sparr_typ from public.fakturor where id = (select id from bf where namn = 'okand')) <> 'sparrad/okand_grund' then
    raise exception 'FEL: en faktura som ingen beställt spärrades inte';
  end if;
  begin
    perform public.bekrafta_bankgiro((select id from bf where namn = 'okand'));
    raise exception 'FEL: ett samtal om bankgirot släppte en faktura som ingen beställt';
  exception when invalid_parameter_value then null;
  end;
  -- Fakturor enligt avtal och beställningar.
  insert into bf values ('avtal', public.lagg_in_faktura(g, 'Takfirman Norr AB', null, 'T-3', 15000, '555-1111', pg_temp.idag() + 10, null, null, 'avtal', eget));
  insert into bf values ('del1', public.lagg_in_faktura(g, 'Takfirman Norr AB', null, 'T-4', 15000, '555-1111', pg_temp.idag() + 10, null, null,
                                                       'bestallning', null, null, '10000000-0000-0000-0000-000000000073'));
  insert into bf values ('del2', public.lagg_in_faktura(g, 'Takfirman Norr AB', null, 'T-5', 15000, '555-1111', pg_temp.idag() + 12, null, null,
                                                       'bestallning', null, null, '10000000-0000-0000-0000-000000000073'));
  if (select grund_avtal from public.fakturor where id = (select id from bf where namn = 'avtal')) <> eget
     or (select bestalld_av from public.fakturor where id = (select id from bf where namn = 'del1')) <> '10000000-0000-0000-0000-000000000073' then
    raise exception 'FEL: vad fakturan gäller sparades inte';
  end if;
  -- En ny leverantör som styrelsen sedan tror är falsk.
  insert into bf values ('falsk', public.lagg_in_faktura(g, 'Exempelregistret Norden', null, 'FR-1', 4900, '777-8888', pg_temp.idag() + 5, null, null, 'okand'));
end $$;
-- Ledamoten svarar på vad fakturan gäller. Revisorn kan inte.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$ begin
  perform public.ange_grund((select id from bf where namn = 'okand'), 'bestallning', null, null, '10000000-0000-0000-0000-000000000073');
  raise exception 'FEL: revisorn kunde svara på vad en faktura gäller';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; x uuid := (select id from bf where namn = 'okand');
begin
  begin
    perform public.ange_grund(x, 'okand');
    raise exception 'FEL: vet inte godtogs som svar';
  exception when invalid_parameter_value then null;
  end;
  perform public.ange_grund(x, 'bestallning', null, null, '10000000-0000-0000-0000-000000000073');
  if (select status from public.fakturor where id = x) <> 'att_attestera' or (select sparr_typ from public.fakturor where id = x) is not null then
    raise exception 'FEL: svaret släppte inte fakturan till attest';
  end if;
  -- Två fakturor på 15 000 från samma leverantör inom 30 dagar är över gränsen 25 000 och kräver två attester.
  insert into public.attester (forening_id, faktura_id) values (g, (select id from bf where namn = 'del1'));
  if (select status from public.fakturor where id = (select id from bf where namn = 'del1')) <> 'att_attestera' then
    raise exception 'FEL: en uppdelad faktura attesterades av en person';
  end if;
  -- En faktura enligt avtal räknas inte ihop, och en liten faktura klarar sig med en attest.
  insert into public.attester (forening_id, faktura_id) values (g, (select id from bf where namn = 'avtal'));
  if (select status from public.fakturor where id = (select id from bf where namn = 'avtal')) <> 'attesterad' then
    raise exception 'FEL: en faktura enligt avtal under gränsen krävde två attester';
  end if;
  insert into public.attester (forening_id, faktura_id) values (g, x);
  if (select status from public.fakturor where id = x) <> 'attesterad' then
    raise exception 'FEL: en liten faktura krävde två attester';
  end if;
  -- Ledamoten tror att fakturan från en okänd leverantör är falsk.
  begin
    perform public.misstankt_bedrageri((select id from bf where namn = 'falsk'), ' ');
    raise exception 'FEL: en misstanke sparades utan skäl';
  exception when invalid_parameter_value then null;
  end;
  perform public.misstankt_bedrageri((select id from bf where namn = 'falsk'), 'Ingen har beställt en registrering');
  if (select status from public.fakturor where id = (select id from bf where namn = 'falsk')) <> 'avvisad'
     or not (select misstankt from public.fakturor where id = (select id from bf where namn = 'falsk')) then
    raise exception 'FEL: den falska fakturan avvisades inte som misstänkt bedrägeri';
  end if;
  if (select blockerad from public.leverantorer where forening_id = g and namn = 'Exempelregistret Norden') is null then
    raise exception 'FEL: leverantören spärrades inte';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0';
begin
  -- Nästa faktura från den spärrade leverantören stoppas, och ett samtal släpper den inte.
  insert into bf values ('falsk2', public.lagg_in_faktura(g, 'Exempelregistret Norden', null, 'FR-2', 4900, '777-8888', pg_temp.idag() + 5, null, null,
                                                         'bestallning', null, null, '10000000-0000-0000-0000-000000000071'));
  if (select sparr_typ from public.fakturor where id = (select id from bf where namn = 'falsk2')) <> 'blockerad' then
    raise exception 'FEL: en spärrad leverantörs nya faktura släpptes';
  end if;
  begin
    perform public.bekrafta_bankgiro((select id from bf where namn = 'falsk2'));
    raise exception 'FEL: ett samtal släppte en spärrad leverantörs faktura';
  exception when insufficient_privilege then null;
  end;
  -- Ett okänt bankgiro i en känd leverantörs namn: bankgirot rapporteras, leverantören spärras inte.
  insert into bf values ('kapad', public.lagg_in_faktura(g, 'Takfirman Norr AB', null, 'T-9', 8100, '777-9999', pg_temp.idag() + 5, null, null,
                                                        'bestallning', null, null, '10000000-0000-0000-0000-000000000071'));
  perform public.misstankt_bedrageri((select id from bf where namn = 'kapad'), 'Takfirman Norr AB har inte bytt bankgiro');
  if (select blockerad from public.leverantorer where forening_id = g and namn = 'Takfirman Norr AB') is not null then
    raise exception 'FEL: den riktiga leverantören spärrades när någon använde dess namn';
  end if;
end $$;
-- Den som rapporterade och en suppleant kan inte bekräfta. Ordföranden kan.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$ begin
  perform public.bekrafta_bedrageri((select id from public.bedrageri_rapporter where bankgiro = '777-8888'));
  raise exception 'FEL: den som rapporterade kunde bekräfta själv';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000074"}', true) \g /dev/null
do $$ begin
  perform public.bekrafta_bedrageri((select id from public.bedrageri_rapporter where bankgiro = '777-8888'));
  raise exception 'FEL: en suppleant kunde bekräfta en misstanke';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0';
begin
  perform public.bekrafta_bedrageri((select id from public.bedrageri_rapporter where bankgiro = '777-8888'));
  begin
    perform 1 from public.varnade_bankgiron;
    raise exception 'FEL: listan över varnade bankgiron gick att läsa';
  exception when insufficient_privilege then null;
  end;
  -- Ett annat företagsnamn med samma bankgiro stoppas.
  insert into bf values ('varnad', public.lagg_in_faktura(g, 'Nordisk Företagskatalog', null, 'NF-1', 3200, '777-8888', pg_temp.idag() + 5, null, null,
                                                         'bestallning', null, null, '10000000-0000-0000-0000-000000000071'));
  if (select sparr_typ from public.fakturor where id = (select id from bf where namn = 'varnad')) <> 'varnat_bankgiro' then
    raise exception 'FEL: ett varnat bankgiro stoppades inte under ett nytt namn';
  end if;
  -- Den som spärrade kan inte häva spärren, men ordföranden kan.
  perform public.hav_blockering((select id from public.leverantorer where forening_id = g and namn = 'Exempelregistret Norden'));
  if (select sparr_typ from public.fakturor where id = (select id from bf where namn = 'falsk2')) <> 'ny_leverantor' then
    raise exception 'FEL: fakturan väntade inte på ett samtal när spärren hävdes';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$ begin
  if (select count(*) from public.bedrageri_rapporter where forening_id = '20000000-0000-0000-0000-0000000000f0') <> 2 then
    raise exception 'FEL: revisorn ser inte föreningens rapporter';
  end if;
  begin
    perform public.misstankt_bedrageri((select id from bf where namn = 'del2'), 'Revisorn tycker den ser konstig ut');
    raise exception 'FEL: revisorn kunde rapportera en faktura';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  if (select antal_foreningar from public.varnade_bankgiron where bankgiro = '777-8888') <> 1
     or exists (select 1 from public.varnade_bankgiron where bankgiro = '777-9999') then
    raise exception 'FEL: varnade bankgiron räknades fel';
  end if;
  raise notice 'ok 55: fakturan säger vad den gäller, uppdelade fakturor kräver två attester, en falsk faktura spärrar leverantören och varnar bankgirot efter ett andra ja';
end $$;


-- 56. Skydd och stöd: telefonnummer från avtalet, behörigheter utanför Styrsam, jäv och rutinen mot bedrägerier.
reset role;
insert into public.leverantorer (forening_id, namn, bankgiro) values ('20000000-0000-0000-0000-0000000000f0', 'Städfirman Norr AB', '555-2222');
create temp table sk (namn text primary key, id uuid);
grant all on sk to authenticated;
insert into sk select 'lev', id from public.leverantorer where namn = 'Städfirman Norr AB';
set local role authenticated;
-- Kassören sparar numret från avtalet och lägger in en faktura. Ledamoten 73 har jäv.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; lev uuid := (select id from sk where namn = 'lev');
begin
  perform public.satt_leverantor_telefon(lev, '08-123 45 67');
  if (select telefon from public.leverantorer where id = lev) <> '08-123 45 67' then
    raise exception 'FEL: telefonnumret sparades inte';
  end if;
  begin
    perform public.satt_leverantor_telefon(lev, 'ring mig');
    raise exception 'FEL: ett telefonnummer utan siffror godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lagg_till_behorighet(g, '10000000-0000-0000-0000-000000000072', 'annat', '');
    raise exception 'FEL: en behörighet av sorten annat utan beskrivning godtogs';
  exception when invalid_parameter_value then null;
  end;
  insert into sk values ('bank73', public.lagg_till_behorighet(g, '10000000-0000-0000-0000-000000000073', 'bank_betala', 'Handelsbanken'));
  insert into sk values ('kort72', public.lagg_till_behorighet(g, '10000000-0000-0000-0000-000000000072', 'kort', null));
  begin
    perform public.ta_bort_behorighet((select id from sk where namn = 'kort72'));
    raise exception 'FEL: kassören bekräftade att den egna behörigheten var borttagen';
  exception when insufficient_privilege then null;
  end;
  perform public.ta_bort_behorighet((select id from sk where namn = 'bank73'));
  begin
    perform public.ta_bort_behorighet((select id from sk where namn = 'bank73'));
    raise exception 'FEL: en behörighet togs bort två gånger';
  exception when invalid_parameter_value then null;
  end;
  insert into sk values ('f1', public.lagg_in_faktura(g, 'Städfirman Norr AB', null, 'S-1', 900, '555-2222', pg_temp.idag() + 10, null, null,
                                                     'bestallning', null, null, '10000000-0000-0000-0000-000000000071'));
  insert into sk values ('f2', public.lagg_in_faktura(g, 'Städfirman Norr AB', null, 'S-2', 800, '555-2222', pg_temp.idag() + 10, null, null,
                                                     'bestallning', null, null, '10000000-0000-0000-0000-000000000071'));
end $$;
-- Revisorn läser men ändrar inte.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0';
begin
  if (select count(*) from public.behorigheter where forening_id = g) <> 2 then
    raise exception 'FEL: revisorn ser inte behörigheterna';
  end if;
  begin
    perform public.satt_leverantor_telefon((select id from sk where namn = 'lev'), '08-999 99 99');
    raise exception 'FEL: revisorn ändrade leverantörens telefonnummer';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.lagg_till_behorighet(g, '10000000-0000-0000-0000-000000000073', 'nycklar', null);
    raise exception 'FEL: revisorn lade in en behörighet';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.lamna_javsdeklaration(g, '[]'::jsonb);
    raise exception 'FEL: revisorn lämnade en jävsdeklaration';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.las_rutin(g, 'g25000-s0-v1');
    raise exception 'FEL: revisorn bekräftade styrelsens rutin';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Ledamoten 73 anmäler jäv mot städfirman och kan inte attestera dess fakturor.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; lev uuid := (select id from sk where namn = 'lev');
begin
  begin
    perform public.lamna_javsdeklaration(g, jsonb_build_array(jsonb_build_object('leverantor', lev, 'beskrivning', 'x')));
    raise exception 'FEL: en koppling utan beskrivning godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lamna_javsdeklaration(g, jsonb_build_array(jsonb_build_object('leverantor', gen_random_uuid(), 'beskrivning', 'Min bror')));
    raise exception 'FEL: jäv mot en leverantör utanför föreningen godtogs';
  exception when invalid_parameter_value then null;
  end;
  perform public.lamna_javsdeklaration(g, jsonb_build_array(jsonb_build_object('leverantor', lev, 'beskrivning', 'Min bror äger firman')));
  begin
    insert into public.attester (forening_id, faktura_id) values (g, (select id from sk where namn = 'f1'));
    raise exception 'FEL: en ledamot med jäv attesterade leverantörens faktura';
  exception when insufficient_privilege then null;
  end;
  perform public.las_rutin(g, 'g25000-s0-v1');
  perform public.las_rutin(g, 'g25000-s0-v1');
  begin
    perform public.las_rutin(g, 'Version 1!');
    raise exception 'FEL: en felaktig version av rutinen godtogs';
  exception when invalid_parameter_value then null;
  end;
end $$;
-- Ordföranden har inget jäv och attesterar. Suppleanten bekräftar rutinen.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true) \g /dev/null
insert into public.attester (forening_id, faktura_id) select '20000000-0000-0000-0000-0000000000f0', id from sk where namn = 'f1';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000074"}', true) \g /dev/null
select public.las_rutin('20000000-0000-0000-0000-0000000000f0', 'g25000-s0-v1') \g /dev/null
-- När ledamoten 73 inte längre anmäler jäv upphör det, och attesten går igenom.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
select public.lamna_javsdeklaration('20000000-0000-0000-0000-0000000000f0', '[]'::jsonb) \g /dev/null
insert into public.attester (forening_id, faktura_id) select '20000000-0000-0000-0000-0000000000f0', id from sk where namn = 'f2';
reset role;
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0';
begin
  if (select status from public.fakturor where id = (select id from sk where namn = 'f1')) <> 'attesterad'
     or (select status from public.fakturor where id = (select id from sk where namn = 'f2')) <> 'attesterad' then
    raise exception 'FEL: attesterna utan jäv gick inte igenom';
  end if;
  if (select count(*) from public.jav where forening_id = g and upphort is null) <> 0
     or (select count(*) from public.jav where forening_id = g) <> 1 then
    raise exception 'FEL: jävet upphörde inte men sparades';
  end if;
  if (select count(*) from public.javsdeklarationer where forening_id = g and person_id = '10000000-0000-0000-0000-000000000073') <> 1 then
    raise exception 'FEL: årets jävsdeklaration sparades inte en gång';
  end if;
  if (select count(*) from public.rutin_lasningar where forening_id = g) <> 2 then
    raise exception 'FEL: läsningarna av rutinen räknades fel';
  end if;
  if (select borttagen_av from public.behorigheter where id = (select id from sk where namn = 'bank73')) <> '10000000-0000-0000-0000-000000000072' then
    raise exception 'FEL: det syns inte vem som tog bort behörigheten';
  end if;
  raise notice 'ok 56: telefonnummer från avtalet, behörigheter som en annan bekräftar borttagna, jäv som stoppar attest, och rutinen mot bedrägerier';
end $$;

-- 57. Protokollet skrivs i appen och besluten blir uppföljningar. Anmälan från hemsidan sparas, men ingen kan läsa den.
reset role;
create temp table pk (namn text primary key, id uuid);
grant all on pk to authenticated, anon;
insert into public.dokument (forening_id, filvag, typ, titel) values
  ('20000000-0000-0000-0000-0000000000f0', '20000000-0000-0000-0000-0000000000f0/prot.pdf', 'protokoll', 'Underskrivet protokoll');
insert into pk select 'dok', id from public.dokument where titel = 'Underskrivet protokoll';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; pr uuid; n int; innehall jsonb;
begin
  innehall := jsonb_build_object(
    'narvarande', jsonb_build_array('10000000-0000-0000-0000-000000000071', '10000000-0000-0000-0000-000000000073'),
    'ordforande', '10000000-0000-0000-0000-000000000071', 'sekreterare', '10000000-0000-0000-0000-000000000073',
    'punkter', jsonb_build_array(
      jsonb_build_object('rubrik', 'Mötets öppnande', 'text', 'Ordföranden öppnade mötet.'),
      jsonb_build_object('rubrik', 'Cykelrummet', 'text', 'Låset är trasigt.', 'beslut', jsonb_build_array(
        jsonb_build_object('text', 'Byta lås till cykelrummet', 'ansvarig', '10000000-0000-0000-0000-000000000072', 'uppfoljning', (pg_temp.idag() + 14)::text),
        jsonb_build_object('text', 'Sätta upp en lapp om det nya låset'))),
      jsonb_build_object('rubrik', 'Avslutning', 'text', '', 'okänt', 'tas bort')));
  pr := public.spara_protokoll(g, null, pg_temp.idag(), 'Föreningslokalen', innehall);
  insert into pk values ('pr', pr);
  if (select p.innehall #>> '{punkter,2,okänt}' from public.protokoll p where p.id = pr) is not null then
    raise exception 'FEL: okända fält sparades i protokollet';
  end if;
  begin
    perform public.protokoll_klart(pr);
    raise exception 'FEL: ett protokoll utan justerare blev klart';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_protokoll(g, pr, pg_temp.idag(), '', innehall || jsonb_build_object('justerare', '10000000-0000-0000-0000-0000000000a1'));
    raise exception 'FEL: en justerare utanför föreningen godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_protokoll(g, pr, pg_temp.idag(), '', jsonb_build_object('punkter', jsonb_build_array(jsonb_build_object('rubrik', ''))));
    raise exception 'FEL: en punkt utan rubrik godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.protokoll set innehall = '{}' where id = pr;
    raise exception 'FEL: protokollet gick att ändra utan funktionen';
  exception when insufficient_privilege then null;
  end;
  perform public.spara_protokoll(g, pr, pg_temp.idag(), 'Föreningslokalen', innehall || jsonb_build_object('justerare', '10000000-0000-0000-0000-000000000076'));
  begin
    perform public.koppla_underskrivet(pr, (select id from pk where namn = 'dok'));
    raise exception 'FEL: ett utkast kopplades till ett underskrivet protokoll';
  exception when insufficient_privilege then null;
  end;
  n := public.protokoll_klart(pr);
  if n <> 2 or (select count(*) from public.beslut where forening_id = g and mote_id = (select mote_id from public.protokoll where id = pr)) <> 2 then
    raise exception 'FEL: besluten i protokollet blev inte två uppföljningar (%)', n;
  end if;
  if (select paragraf from public.beslut where beslutstext = 'Byta lås till cykelrummet' and forening_id = g) <> '§ 2' then
    raise exception 'FEL: beslutet fick fel paragraf';
  end if;
  if (select status from public.protokoll where id = pr) <> 'for_justering' or (select text from public.protokoll where id = pr) not like '§ 1 Mötets öppnande%' then
    raise exception 'FEL: protokollet sparades inte som klart med sin text';
  end if;
  begin
    perform public.spara_protokoll(g, pr, pg_temp.idag(), '', innehall);
    raise exception 'FEL: ett klart protokoll gick att ändra';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ta_bort_protokollutkast(pr);
    raise exception 'FEL: ett klart protokoll gick att ta bort';
  exception when insufficient_privilege then null;
  end;
  perform public.koppla_underskrivet(pr, (select id from pk where namn = 'dok'));
  if (select underskrivet from public.protokoll where id = pr) <> (select id from pk where namn = 'dok') then
    raise exception 'FEL: det underskrivna protokollet kopplades inte';
  end if;
  -- Ett utkast som inte blev något tas bort med sitt möte.
  pr := public.spara_protokoll(g, null, pg_temp.idag(), '', jsonb_build_object('punkter', jsonb_build_array(jsonb_build_object('rubrik', 'Prov'))));
  n := (select count(*) from public.moten where forening_id = g);
  perform public.ta_bort_protokollutkast(pr);
  if exists (select 1 from public.protokoll where id = pr) or (select count(*) from public.moten where forening_id = g) <> n - 1 then
    raise exception 'FEL: utkastet och mötet togs inte bort';
  end if;
end $$;
-- Revisorn läser protokollet men skriver inga.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
begin
  if (select count(*) from public.protokoll where id = (select id from pk where namn = 'pr')) <> 1 then
    raise exception 'FEL: revisorn ser inte protokollet';
  end if;
  begin
    perform public.spara_protokoll('20000000-0000-0000-0000-0000000000f0', null, pg_temp.idag(), '', '{"punkter":[]}');
    raise exception 'FEL: revisorn skrev ett protokoll';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Ingen utanför föreningen ser protokollet.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.protokoll where id = (select id from pk where namn = 'pr')) then
    raise exception 'FEL: en ledamot i en annan förening ser protokollet';
  end if;
  begin
    perform public.protokoll_klart((select id from pk where namn = 'pr'));
    raise exception 'FEL: en ledamot i en annan förening rörde protokollet';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Anmälan från hemsidan: vem som helst lämnar en, ingen läser den, och samma adress samma dag sparas en gång.
reset role;
set local role anon;
do $$
declare n int;
begin
  perform public.anmal_intresse('Brf Provet', 42, 'Testa Testsson', 'ordforande', 'Ordf@Exempel.se', '', 'Vi vill prova.', '769600-1234');
  perform public.anmal_intresse('Brf Provet', 42, 'Testa Testsson', 'ordforande', 'ordf@exempel.se', '', 'Igen.', '769600-1234');
  begin
    perform public.anmal_intresse('Brf Provet', 42, 'Testa Testsson', 'ordforande', 'inte en adress', '', '', '769600-1234');
    raise exception 'FEL: en felaktig e-postadress godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.anmal_intresse('Brf Provet', 42, 'Testa Testsson', 'kung', 'a@exempel.se', '', '', '769600-1234');
    raise exception 'FEL: en okänd roll godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    select count(*) into n from public.intresseanmalningar;
    raise exception 'FEL: anmälningarna gick att läsa utan konto';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true) \g /dev/null
do $$
declare n int;
begin
  begin
    select count(*) into n from public.intresseanmalningar;
    raise exception 'FEL: en inloggad kunde läsa anmälningarna';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.intresseanmalningar where epost = 'ordf@exempel.se') <> 1 then
    raise exception 'FEL: samma adress samma dag sparades inte en gång';
  end if;
  raise notice 'ok 57: protokollet skrivs i appen, besluten blir uppföljningar, klara protokoll är låsta, och anmälningar från hemsidan sparas men läses bara av Styrsam';
end $$;


-- 58. Registrering och inbjudan av hela styrelsen. Registreringen kräver organisationsnummer, bara Styrsam kan
-- godkänna den, och den första personen kan bjuda in resten om hon eller han är firmatecknare.
reset role;
set local role anon;
do $$
begin
  begin
    perform public.anmal_intresse('Brf Kassan', 30, 'Karin Kassör', 'kassor', 'karin@exempel.se', '', '');
    raise exception 'FEL: en registrering utan organisationsnummer godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.anmal_intresse('Brf Kassan', 30, 'Karin Kassör', 'kassor', 'karin@exempel.se', '', '', '12345');
    raise exception 'FEL: ett för kort organisationsnummer godtogs';
  exception when invalid_parameter_value then null;
  end;
  perform public.anmal_intresse('Brf Kassan', 30, 'Karin Kassör', 'kassor', 'Karin@Exempel.se', '', '', '769612 3456');
end $$;
reset role;
do $$
begin
  if (select orgnr from public.intresseanmalningar where epost = 'karin@exempel.se') <> '769612-3456' then
    raise exception 'FEL: organisationsnumret sparades inte som NNNNNN-NNNN';
  end if;
  if has_function_privilege('authenticated', 'public.godkann_anmalan(uuid, text, boolean, text, int, text)', 'execute')
     or has_function_privilege('anon', 'public.godkann_anmalan(uuid, text, boolean, text, int, text)', 'execute') then
    raise exception 'FEL: appen kan godkänna en registrering';
  end if;
end $$;
create temp table godkand (forening uuid, nyckel text, epost text, mejl text);
create temp table registrering as select id from public.intresseanmalningar where epost = 'karin@exempel.se';
grant select, insert on godkand to authenticated, service_role;
grant select on registrering to service_role;
set local role service_role;
do $$
declare a uuid := (select id from registrering);
begin
  begin
    perform public.godkann_anmalan(a);
    raise exception 'FEL: en kassör som inte är firmatecknare godkändes som första person';
  exception when invalid_parameter_value then null;
  end;
  insert into godkand select * from public.godkann_anmalan(a, null, true);
  begin
    perform public.godkann_anmalan(a, null, true);
    raise exception 'FEL: samma registrering godkändes två gånger';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
do $$
declare g godkand;
begin
  select * into g from godkand;
  if g.epost <> 'karin@exempel.se' or position(g.nyckel in g.mejl) = 0 or position('Brf Kassan' in g.mejl) = 0 then
    raise exception 'FEL: mejlet saknar länken eller föreningen';
  end if;
  if (select orgnr from public.foreningar where id = g.forening) <> '769612-3456'
     or (select verifierad from public.foreningar where id = g.forening) is null then
    raise exception 'FEL: föreningen lades inte upp rätt';
  end if;
  if (select prov_till from public.abonnemang where forening_id = g.forening) <> pg_temp.idag() + 90 then
    raise exception 'FEL: provperioden blev fel';
  end if;
  if (select hanterad from public.intresseanmalningar where epost = 'karin@exempel.se') is null
     or (select forening_id from public.intresseanmalningar where epost = 'karin@exempel.se') <> g.forening then
    raise exception 'FEL: registreringen markerades inte som hanterad';
  end if;
end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000005b8', 'karin@exempel.se');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000005b8"}', true) \g /dev/null
do $$
declare
  f uuid := (select forening from godkand);
  k1 text; k2 text; gammal bytea; i uuid;
begin
  if public.tacka_ja((select nyckel from godkand), 'Karin Kassör') <> f then raise exception 'FEL: tacka ja gav fel förening'; end if;
  if not (select firmatecknare from public.roller where forening_id = f and person_id = public.min_person_id() and roll = 'kassor') then
    raise exception 'FEL: kassören blev inte firmatecknare';
  end if;
  if not public.far_hantera_roller(f) then raise exception 'FEL: firmatecknaren kan inte bjuda in'; end if;
  k1 := public.bjud_in(f, 'ledamot', 'Lena@exempel.se');
  k2 := public.bjud_in(f, 'ledamot', 'lena@exempel.se');
  if (select count(*) from public.inbjudningar where forening_id = f and epost = 'lena@exempel.se' and anvand is null) <> 1 then
    raise exception 'FEL: samma person och roll bjöds in två gånger';
  end if;
  perform public.bjud_in(f, 'sekreterare', 'sven@exempel.se');
  perform public.bjud_in(f, 'suppleant', 'sara@exempel.se');
  if (select count(*) from public.inbjudningar where forening_id = f and anvand is null) <> 3 then
    raise exception 'FEL: hela styrelsen bjöds inte in';
  end if;
  select id, nyckel_hash into i, gammal from public.inbjudningar where forening_id = f and epost = 'lena@exempel.se';
  if public.forny_inbjudan(i) = k2 then raise exception 'FEL: skicka igen gav samma länk'; end if;
  if (select nyckel_hash from public.inbjudningar where id = i) = gammal then raise exception 'FEL: den gamla länken fungerar fortfarande'; end if;
  if (select skapad from public.inbjudningar where id = i) < now() - interval '1 minute' then
    raise exception 'FEL: skicka igen räknas inte som en ny inbjudan';
  end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true) \g /dev/null
do $$
declare i uuid;
begin
  select id into i from public.inbjudningar where epost = 'lena@exempel.se';
  if i is not null then raise exception 'FEL: en utomstående ser föreningens inbjudningar'; end if;
end $$;
reset role;
do $$
declare i uuid := (select id from public.inbjudningar where epost = 'lena@exempel.se');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true);
  set local role authenticated;
  begin
    perform public.forny_inbjudan(i);
    raise exception 'FEL: en utomstående skickade en inbjudan igen';
  exception when insufficient_privilege then null;
  end;
  reset role;
  raise notice 'ok 58: registreringen kräver organisationsnummer, bara Styrsam godkänner den, och en firmatecknare kan bjuda in hela styrelsen och skicka igen';
end $$;

-- 59. Styrelsemötet före mötet och underhållsplanen. Styrelsen bestämmer mötet med dagordning, kallelsen märks som
--     skickad, protokollet börjar med dagordningens punkter, och revisorn och utomstående kan inte ändra något.
reset role;
update public.personer set epost = 'ove@exempel.se' where id = '10000000-0000-0000-0000-000000000071';
update public.personer set epost = 'lo@exempel.se' where id = '10000000-0000-0000-0000-000000000073';
update public.personer set epost = 'rut@exempel.se' where id = '10000000-0000-0000-0000-000000000075';
create temp table mt (namn text primary key, id uuid);
grant all on mt to authenticated, anon;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; m uuid; m2 uuid; pr uuid; u uuid; n int;
begin
  begin
    perform public.planera_mote(g, null, pg_temp.idag() - 1, '18:30', 'Lokalen', '["Öppnande"]');
    raise exception 'FEL: ett möte i går gick att bestämma';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.planera_mote(g, null, pg_temp.idag() + 10, '18:30', 'Lokalen', '["", "  "]');
    raise exception 'FEL: en tom dagordning godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.planera_mote(g, null, pg_temp.idag() + 10, '18:30', 'Lokalen', '[{"rubrik":"x"}]');
    raise exception 'FEL: en dagordning som inte är text godtogs';
  exception when invalid_parameter_value then null;
  end;
  m := public.planera_mote(g, null, pg_temp.idag() + 10, '18:30', ' Föreningslokalen ', '["Mötets öppnande", " Ekonomi ", "", "Mötets avslutande"]');
  insert into mt values ('m', m);
  if (select jsonb_array_length(dagordning) from public.moten where id = m) <> 3
     or (select dagordning ->> 1 from public.moten where id = m) <> 'Ekonomi'
     or (select plats from public.moten where id = m) <> 'Föreningslokalen'
     or (select to_char(datum at time zone 'Europe/Stockholm', 'HH24:MI') from public.moten where id = m) <> '18:30' then
    raise exception 'FEL: mötet sparades inte med rensad dagordning, plats och svensk tid';
  end if;
  if (select kallelse_skickad from public.moten where id = m) is not null then raise exception 'FEL: kallelsen räknas som skickad direkt'; end if;
  perform public.markera_kallelse(m);
  if (select kallelse_skickad from public.moten where id = m) is null then raise exception 'FEL: kallelsen märktes inte som skickad'; end if;
  perform pg_sleep(0.01);
  perform public.planera_mote(g, m, pg_temp.idag() + 11, '19:00', 'Föreningslokalen', '["Mötets öppnande", "Ekonomi", "Taket", "Mötets avslutande"]');
  if (select andrad <= kallelse_skickad from public.moten where id = m) then
    raise exception 'FEL: det syns inte att mötet ändrades efter kallelsen';
  end if;
  begin
    perform public.protokoll_for_mote(m);
    raise exception 'FEL: protokollet gick att börja på långt före mötet';
  exception when invalid_parameter_value then null;
  end;
  -- Mötet i dag: protokollet börjar med dagordningen, och ett andra anrop ger samma protokoll.
  m2 := public.planera_mote(g, null, pg_temp.idag(), '00:01', '', '["Mötets öppnande", "Cykelrummet", "Mötets avslutande"]');
  pr := public.protokoll_for_mote(m2);
  if public.protokoll_for_mote(m2) <> pr then raise exception 'FEL: mötet fick två protokoll'; end if;
  if (select innehall #>> '{punkter,1,rubrik}' from public.protokoll where id = pr) <> 'Cykelrummet'
     or (select innehall #>> '{punkter,0,text}' from public.protokoll where id = pr) <> 'Ordföranden öppnade mötet.'
     or (select innehall ->> 'ordforande' from public.protokoll where id = pr) <> '10000000-0000-0000-0000-000000000071'
     or (select innehall ->> 'sekreterare' from public.protokoll where id = pr) <> '10000000-0000-0000-0000-000000000073'
     or (select jsonb_array_length(innehall -> 'narvarande') from public.protokoll where id = pr) <> 4 then
    raise exception 'FEL: protokollet börjar inte med dagordningen, ordföranden och de ordinarie ledamöterna';
  end if;
  begin
    perform public.planera_mote(g, m2, pg_temp.idag() + 3, '18:00', '', '["Öppnande"]');
    raise exception 'FEL: ett möte med protokoll gick att ändra';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ta_bort_mote(m2);
    raise exception 'FEL: ett möte med protokoll gick att ta bort';
  exception when insufficient_privilege then null;
  end;
  -- Utkastet tas bort, men det bestämda mötet står kvar.
  perform public.ta_bort_protokollutkast(pr);
  if not exists (select 1 from public.moten where id = m2) then raise exception 'FEL: det bestämda mötet försvann med utkastet'; end if;
  perform public.ta_bort_mote(m2);
  if exists (select 1 from public.moten where id = m2) then raise exception 'FEL: mötet togs inte bort'; end if;
  n := (select count(*) from public.styrelsens_epost(g));
  if n <> 2 or exists (select 1 from public.styrelsens_epost(g) where epost = 'rut@exempel.se') then
    raise exception 'FEL: kallelsen går inte till just styrelsens adresser (%)', n;
  end if;

  -- Underhållsplanen: styrelsen lägger in, ändrar och tar bort. Orimliga värden stoppas.
  insert into public.underhall (forening_id, komponent, atgard, planerat_ar, kostnad)
  values (g, 'Tak', 'Lägga om taket', 2029, 1800000) returning id into u;
  insert into mt values ('u', u);
  update public.underhall set genomfort = true, genomfort_ar = 2026 where id = u;
  begin
    insert into public.underhall (forening_id, komponent, atgard, planerat_ar) values (g, 'Fasad', 'Måla', 1800);
    raise exception 'FEL: ett orimligt år godtogs i underhållsplanen';
  exception when check_violation then null;
  end;
  begin
    insert into public.underhall (forening_id, komponent, atgard, kostnad) values (g, 'Fasad', 'Måla', -5);
    raise exception 'FEL: en negativ kostnad godtogs i underhållsplanen';
  exception when check_violation then null;
  end;
  begin
    insert into public.underhall (forening_id, komponent, atgard) values (g, ' ', 'Måla');
    raise exception 'FEL: en rad utan del av huset godtogs';
  exception when check_violation then null;
  end;
end $$;
-- Revisorn läser men ändrar inte.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; m uuid := (select id from mt where namn = 'm'); u uuid := (select id from mt where namn = 'u'); n int;
begin
  if not exists (select 1 from public.moten where id = m) or not exists (select 1 from public.underhall where id = u) then
    raise exception 'FEL: revisorn ser inte mötet och underhållsplanen';
  end if;
  begin
    perform public.planera_mote(g, m, pg_temp.idag() + 12, '18:00', '', '["Öppnande"]');
    raise exception 'FEL: revisorn ändrade mötet';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.markera_kallelse(m);
    raise exception 'FEL: revisorn märkte kallelsen som skickad';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.styrelsens_epost(g)) then raise exception 'FEL: revisorn fick styrelsens e-postadresser'; end if;
  update public.underhall set atgard = 'Ändrad av revisorn' where id = u;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEL: revisorn ändrade underhållsplanen'; end if;
  begin
    insert into public.underhall (forening_id, komponent, atgard) values (g, 'Fasad', 'Måla');
    raise exception 'FEL: revisorn lade in en rad i underhållsplanen';
  exception when insufficient_privilege then null;
  end;
end $$;
-- En utomstående ser ingenting och kan inget ändra.
reset role;
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; m uuid := (select id from mt where namn = 'm'); u uuid := (select id from mt where namn = 'u');
  ute uuid := (select auth_user_id from public.personer where id = '10000000-0000-0000-0000-0000000000a1');
begin
  if ute is null then raise exception 'FEL: testet hittar ingen utomstående'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', ute)::text, true);
  set local role authenticated;
  if exists (select 1 from public.moten where id = m) or exists (select 1 from public.underhall where id = u) then
    raise exception 'FEL: en utomstående ser mötet eller underhållsplanen';
  end if;
  if exists (select 1 from public.styrelsens_epost(g)) then raise exception 'FEL: en utomstående fick styrelsens e-postadresser'; end if;
  begin
    perform public.planera_mote(g, null, pg_temp.idag() + 5, '18:00', '', '["Öppnande"]');
    raise exception 'FEL: en utomstående bestämde ett möte';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ta_bort_mote(m);
    raise exception 'FEL: en utomstående tog bort mötet';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.protokoll_for_mote(m);
    raise exception 'FEL: en utomstående började på protokollet';
  exception when insufficient_privilege then null;
  end;
  reset role;
  raise notice 'ok 59: styrelsen bestämmer mötet med dagordning och kallelse, protokollet börjar med dagordningen, och underhållsplanen skyddas';
end $$;

-- 60. Avstämning mot banken, beslut mellan möten, reservation i protokollet och husets besiktningar.
reset role;
create temp table t60 (namn text primary key, id uuid);
grant all on t60 to authenticated, anon;
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; l uuid; f1 uuid; f2 uuid; f3 uuid; d uuid;
begin
  insert into public.leverantorer (forening_id, namn, bankgiro) values (g, 'Rörjouren Norr AB', '5050-1055') returning id into l;
  -- Tre fakturor: en attesterad i tid, en som väntar på attest, och en som attesterades först efter betalningen.
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom)
  values (g, l, 'F-88001', 12500, '5050-1055', pg_temp.idag() - 20, now() - interval '40 days') returning id into f1;
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom)
  values (g, l, 'F-88002', 3300, '5050-1055', pg_temp.idag() - 10, now() - interval '30 days') returning id into f2;
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom)
  values (g, l, 'F-88003', 7000, '5050-1055', pg_temp.idag() - 15, now() - interval '30 days') returning id into f3;
  update public.fakturor set status = 'attesterad' where id in (f1, f3);
  update public.fakturor set status = 'att_attestera' where id = f2;
  alter table public.attester disable trigger user;
  insert into public.attester (forening_id, faktura_id, person_id, attesterad) values
    (g, f1, '10000000-0000-0000-0000-000000000071', now() - interval '30 days'),
    (g, f3, '10000000-0000-0000-0000-000000000071', now() - interval '2 days');
  alter table public.attester enable trigger user;
  insert into public.varnade_bankgiron (bankgiro) values ('999-9999') on conflict do nothing;
  insert into public.dokument (forening_id, filvag, typ, titel) values (g, g || '/ovk.pdf', 'Besiktning', 'OVK-protokoll') returning id into d;
  insert into t60 values ('f1', f1), ('f2', f2), ('f3', f3), ('d', d);
  insert into public.dokument (forening_id, filvag, typ, titel)
  select x.id, x.id || '/hiss.pdf', 'Besiktning', 'Hissintyg' from public.foreningar x where x.id <> g order by x.id limit 1 returning id into d;
  if d is null then raise exception 'FEL: testet hittar ingen annan förening'; end if;
  insert into t60 values ('dB', d);
  if (select count(*) from public.ordinarie_ledamoter(g)) < 3 then raise exception 'FEL: testet behöver minst tre ordinarie ledamöter'; end if;
end $$;

-- Kassören läser in kontoutdraget.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; av uuid; av2 uuid; n int; r record;
  f1 uuid := (select id from t60 where namn = 'f1'); f3 uuid := (select id from t60 where namn = 'f3');
begin
  begin
    perform public.spara_avstamning(g, pg_temp.idag() - 60, pg_temp.idag(), '[]');
    raise exception 'FEL: ett tomt kontoutdrag godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_avstamning(g, pg_temp.idag() - 60, pg_temp.idag(), jsonb_build_array(jsonb_build_object('datum', pg_temp.idag() - 90, 'belopp', 100, 'text', 'x')));
    raise exception 'FEL: en rad utanför perioden godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_avstamning(g, pg_temp.idag() - 60, pg_temp.idag(), jsonb_build_array(jsonb_build_object('datum', 'i går', 'belopp', 100, 'text', 'x')));
    raise exception 'FEL: en rad med oläsligt datum godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_avstamning(g, pg_temp.idag() - 60, pg_temp.idag(), jsonb_build_array(jsonb_build_object('datum', pg_temp.idag() - 5, 'belopp', -100, 'text', 'x')));
    raise exception 'FEL: en insättning godtogs som utbetalning';
  exception when invalid_parameter_value then null;
  end;
  if exists (select 1 from public.avstamningar where forening_id = g) then raise exception 'FEL: en misslyckad inläsning lämnade spår'; end if;

  av := public.spara_avstamning(g, pg_temp.idag() - 60, pg_temp.idag(), jsonb_build_array(
    jsonb_build_object('datum', pg_temp.idag() - 21, 'belopp', 12500, 'text', 'Rörjouren F-88001'),
    jsonb_build_object('datum', pg_temp.idag() - 19, 'belopp', 12500.00, 'text', 'RORJOUREN NORR'),
    jsonb_build_object('datum', pg_temp.idag() - 12, 'belopp', 3300, 'text', 'Bg 5050-1055 88002'),
    jsonb_build_object('datum', pg_temp.idag() - 14, 'belopp', 7000, 'text', 'Betalning BG 9999999'),
    jsonb_build_object('datum', pg_temp.idag() - 8, 'belopp', 45.5, 'text', E'Bankavgift\tmånad'),
    jsonb_build_object('datum', pg_temp.idag() - 8, 'belopp', 45.5, 'text', 'Bankavgift månad'),
    jsonb_build_object('datum', pg_temp.idag() - 3, 'belopp', 18000, 'text', 'Okänd mottagare')));
  insert into t60 values ('av', av);
  select * into r from public.avstamningar where id = av;
  if r.antal <> 7 or r.nya <> 7 or r.summa <> 53391 then raise exception 'FEL: avstämningen räknade fel (%, %, %)', r.antal, r.nya, r.summa; end if;
  select * into r from public.bankrader where avstamning_id = av and datum = pg_temp.idag() - 21;
  if r.utfall <> 'attesterad' or r.faktura_id <> f1 then raise exception 'FEL: betalningen av en attesterad faktura kändes inte igen (%)', r.utfall; end if;
  select * into r from public.bankrader where avstamning_id = av and datum = pg_temp.idag() - 19;
  if r.utfall <> 'dubbel' or r.faktura_id <> f1 then
    raise exception 'FEL: en andra betalning av samma faktura flaggades inte som möjlig dubbelbetalning (%)', r.utfall;
  end if;
  select * into r from public.bankrader where avstamning_id = av and belopp = 3300;
  if r.utfall <> 'inte_attesterad' or r.annat_bankgiro is not null or r.varnat then
    raise exception 'FEL: en betald faktura som inte är attesterad flaggades inte rätt (%, %)', r.utfall, r.annat_bankgiro;
  end if;
  select * into r from public.bankrader where avstamning_id = av and belopp = 7000;
  if r.utfall <> 'fore_attest' or r.faktura_id <> f3 or r.annat_bankgiro <> '999-9999' or not r.varnat then
    raise exception 'FEL: betald före attest, annat bankgiro och varnat bankgiro syns inte (%, %, %)', r.utfall, r.annat_bankgiro, r.varnat;
  end if;
  if (select count(*) from public.bankrader where avstamning_id = av and belopp = 45.5 and utfall = 'utan_faktura' and text = 'Bankavgift månad') <> 2
     or (select max(nr) from public.bankrader where avstamning_id = av and belopp = 45.5) <> 2 then
    raise exception 'FEL: två likadana utbetalningar samma dag hölls inte isär';
  end if;

  -- Samma fil igen ger inga nya rader. En fil som överlappar ger bara de nya.
  begin
    perform public.spara_avstamning(g, pg_temp.idag() - 60, pg_temp.idag(), jsonb_build_array(
      jsonb_build_object('datum', pg_temp.idag() - 21, 'belopp', 12500, 'text', 'Rörjouren F-88001')));
    raise exception 'FEL: samma utbetalning lästes in två gånger';
  exception when unique_violation then null;
  end;
  av2 := public.spara_avstamning(g, pg_temp.idag() - 10, pg_temp.idag(), jsonb_build_array(
    jsonb_build_object('datum', pg_temp.idag() - 3, 'belopp', 18000, 'text', 'Okänd mottagare'),
    jsonb_build_object('datum', pg_temp.idag() - 1, 'belopp', 900, 'text', 'Swish arvode')));
  if (select nya from public.avstamningar where id = av2) <> 1 or (select count(*) from public.bankrader where forening_id = g) <> 8 then
    raise exception 'FEL: en överlappande fil gav dubbletter';
  end if;

  -- Förklaringar. En flaggad rad kräver text, och en attesterad rad förklaras inte.
  begin
    perform public.forklara_betalningar(array(select id from public.bankrader where avstamning_id = av and utfall = 'dubbel'), 'faktura_utanfor', '');
    raise exception 'FEL: en möjlig dubbelbetalning förklarades utan text';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.forklara_betalningar(array(select id from public.bankrader where avstamning_id = av and utfall = 'attesterad'), 'annat', 'Hej hej');
    raise exception 'FEL: en attesterad betalning gick att förklara';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.forklara_betalningar(array(select id from public.bankrader where avstamning_id = av and belopp = 45.5), 'gissning', null);
    raise exception 'FEL: en okänd sorts förklaring godtogs';
  exception when invalid_parameter_value then null;
  end;
  n := public.forklara_betalningar(array(select id from public.bankrader where avstamning_id = av and belopp = 45.5), 'bankavgift', null);
  if n <> 2 or (select count(*) from public.bankrader where forening_id = g and forklarad is not null
                   and forklarad_av = '10000000-0000-0000-0000-000000000072' and forklaring_typ = 'bankavgift') <> 2 then
    raise exception 'FEL: två bankavgifter förklarades inte på en gång';
  end if;
  begin
    insert into public.bankrader (forening_id, avstamning_id, datum, belopp, text, utfall) values (g, av, pg_temp.idag(), 1, 'x', 'attesterad');
    raise exception 'FEL: en rad gick att skriva direkt i tabellen';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.bankrader set utfall = 'attesterad' where forening_id = g;
    raise exception 'FEL: utfallet gick att ändra direkt i tabellen';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Beslut mellan möten: ledamoten frågar, alla ordinarie svarar.
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; fo uuid; fo2 uuid; fo3 uuid; p uuid; utslag text; b uuid;
  jag uuid := '10000000-0000-0000-0000-000000000073';
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true);
  begin
    perform public.foresla_beslut(g, 'Köpa snöslunga', null, pg_temp.idag() - 1, null, null);
    raise exception 'FEL: en svarstid i går godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.foresla_beslut(g, 'Köpa snöslunga', null, pg_temp.idag() + 5, '10000000-0000-0000-0000-000000000075', null);
    raise exception 'FEL: revisorn blev ansvarig för ett beslut';
  exception when invalid_parameter_value then null;
  end;
  fo := public.foresla_beslut(g, ' Köpa en ny snöslunga för högst 9 000 kronor ', 'Den gamla gick sönder i går.', pg_temp.idag() + 5, jag, pg_temp.idag() + 30);
  insert into t60 values ('fo', fo);
  if (select text from public.forslag where id = fo) <> 'Köpa en ny snöslunga för högst 9 000 kronor'
     or (select svar from public.forslag_svar where forslag_id = fo and person_id = jag) <> 'ja' then
    raise exception 'FEL: frågan sparades inte med frågarens ja';
  end if;
  -- Suppleanten och revisorn svarar inte.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000074"}', true);
  begin
    perform public.svara_forslag(fo, 'ja', null);
    raise exception 'FEL: suppleanten svarade på frågan';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true);
  begin
    perform public.svara_forslag(fo, 'ja', null);
    raise exception 'FEL: revisorn svarade på frågan';
  exception when insufficient_privilege then null;
  end;
  -- De övriga ordinarie svarar ja, en i taget. Frågan är avgjord först efter den sista.
  for p in select distinct r.person_id from public.roller r where r.forening_id = g and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
             and r.person_id <> jag and r.mandat_fran <= pg_temp.idag() and (r.mandat_till is null or r.mandat_till >= pg_temp.idag()) order by 1 loop
    if (select status from public.forslag where id = fo) <> 'oppet' then raise exception 'FEL: frågan avgjordes innan alla hade svarat'; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', (select auth_user_id from public.personer where id = p))::text, true);
    -- Den första har jäv och deltar inte. Det hindrar inte beslutet, men ska stå i protokollet.
    utslag := public.svara_forslag(fo, case when exists (select 1 from public.forslag_svar where forslag_id = fo and svar = 'jav') then 'ja' else 'jav' end, 'Bra förslag');
  end loop;
  if utslag <> 'beslutat' or (select status from public.forslag where id = fo) <> 'beslutat' then raise exception 'FEL: frågan blev inte ett beslut när alla hade svarat och ingen sagt nej (%)', utslag; end if;
  select beslut_id into b from public.forslag where id = fo;
  if b is null or (select paragraf from public.beslut where id = b) <> 'Mellan möten'
     or (select ansvarig_person_id from public.beslut where id = b) <> jag
     or (select uppfoljning from public.beslut where id = b) <> pg_temp.idag() + 30 then
    raise exception 'FEL: beslutet mellan möten blev inte en uppföljning med ansvarig och datum';
  end if;
  begin
    perform public.svara_forslag(fo, 'nej', null);
    raise exception 'FEL: ett avgjort beslut gick att svara på igen';
  exception when invalid_parameter_value then null;
  end;

  -- Ett nej flyttar frågan till nästa möte, direkt.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true);
  fo2 := public.foresla_beslut(g, 'Byta förvaltare', null, pg_temp.idag() + 5, null, null);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true);
  utslag := public.svara_forslag(fo2, 'nej', 'Det här vill jag prata om');
  if utslag <> 'till_mote' or (select status from public.forslag where id = fo2) <> 'till_mote'
     or exists (select 1 from public.beslut where beslutstext = 'Byta förvaltare') then
    raise exception 'FEL: ett nej flyttade inte frågan till nästa möte';
  end if;
  insert into t60 values ('fo2', fo2);

  -- Bara den som frågade eller ordföranden drar tillbaka en fråga i förtid.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true);
  fo3 := public.foresla_beslut(g, 'Måla om tvättstugan', null, pg_temp.idag() + 5, null, null);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072"}', true);
  begin
    perform public.avsluta_forslag(fo3, 'aterkallat');
    raise exception 'FEL: en annan ledamot drog tillbaka frågan i förtid';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true);
  perform public.avsluta_forslag(fo3, 'aterkallat');
  if (select status from public.forslag where id = fo3) <> 'aterkallat' then raise exception 'FEL: ordföranden kunde inte dra tillbaka frågan'; end if;
  begin
    insert into public.forslag_svar (forslag_id, forening_id, person_id, svar) values (fo2, g, '10000000-0000-0000-0000-000000000071', 'ja');
    raise exception 'FEL: ett svar gick att skriva direkt i tabellen';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Protokollet anmäler beslutet mellan mötena och sparar en reservation.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; m uuid; pr uuid; inn jsonb; ny jsonb; b record;
  fo uuid := (select id from t60 where namn = 'fo'); fo2 uuid := (select id from t60 where namn = 'fo2');
begin
  m := public.planera_mote(g, null, pg_temp.idag(), '00:01', '', '["Mötets öppnande", "Anmälan av beslut mellan möten", "Taket", "Mötets avslutande"]');
  pr := public.protokoll_for_mote(m);
  select innehall into inn from public.protokoll where id = pr;
  if inn -> 'anmalda' <> jsonb_build_array(fo) or position('snöslunga' in inn #>> '{punkter,1,text}') = 0
     or position('ingen har sagt nej' in inn #>> '{punkter,1,text}') = 0 or position('Deltog inte på grund av jäv: ' in inn #>> '{punkter,1,text}') = 0 then
    raise exception 'FEL: protokollet anmäler inte beslutet som fattades mellan mötena (%)', inn -> 'anmalda';
  end if;
  begin
    perform public.spara_protokoll(g, pr, pg_temp.idag(), '', inn || jsonb_build_object('anmalda', jsonb_build_array(fo, fo2)));
    raise exception 'FEL: en fråga som inte blev ett beslut gick att anmäla i protokollet';
  exception when invalid_parameter_value then null;
  end;
  ny := jsonb_set(inn, '{punkter,2,beslut}', jsonb_build_array(jsonb_build_object('text', 'Lägga om taket under våren',
          'reservationer', jsonb_build_array(jsonb_build_object('person', '10000000-0000-0000-0000-0000000000a1', 'skal', 'x')))));
  begin
    perform public.spara_protokoll(g, pr, pg_temp.idag(), '', ny);
    raise exception 'FEL: en utomstående gick att skriva in som reservant';
  exception when invalid_parameter_value then null;
  end;
  ny := jsonb_set(inn || jsonb_build_object('justerare', '10000000-0000-0000-0000-000000000072'), '{punkter,2,beslut}',
          jsonb_build_array(jsonb_build_object('text', 'Lägga om taket under våren', 'reservationer', jsonb_build_array(
            jsonb_build_object('person', '10000000-0000-0000-0000-000000000076', 'skal', ' För dyrt just nu '),
            jsonb_build_object('person', '10000000-0000-0000-0000-000000000076', 'skal', 'En gång till')))));
  perform public.spara_protokoll(g, pr, pg_temp.idag(), '', ny);
  select innehall into inn from public.protokoll where id = pr;
  if jsonb_array_length(inn #> '{punkter,2,beslut,0,reservationer}') <> 1
     or inn #>> '{punkter,2,beslut,0,reservationer,0,skal}' <> 'För dyrt just nu'
     or inn -> 'anmalda' <> jsonb_build_array(fo) then
    raise exception 'FEL: reservationen eller anmälan sparades inte rensad i utkastet';
  end if;
  perform public.protokoll_klart(pr);
  select * into b from public.beslut where forening_id = g and beslutstext = 'Lägga om taket under våren';
  if b.reservationer #>> '{0,namn}' <> 'Utan Adress' or b.reservationer #>> '{0,skal}' <> 'För dyrt just nu'
     or b.reservationer #>> '{0,person_id}' <> '10000000-0000-0000-0000-000000000076' then
    raise exception 'FEL: reservationen följde inte med beslutet (%)', b.reservationer;
  end if;
  if position('Reservation: Utan Adress reserverade sig mot beslutet. Skäl: För dyrt just nu' in (select text from public.protokoll where id = pr)) = 0 then
    raise exception 'FEL: reservationen står inte i protokollets text';
  end if;
  if (select anmalt_i from public.forslag where id = fo) is distinct from pr or (select anmalt_i from public.forslag where id = fo2) is not null then
    raise exception 'FEL: beslutet mellan mötena märktes inte som anmält i protokollet';
  end if;
  insert into t60 values ('pr', pr);
end $$;

-- Husets besiktningar.
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; d uuid := (select id from t60 where namn = 'd'); dB uuid := (select id from t60 where namn = 'dB');
  bs uuid; bs2 uuid; a uuid;
begin
  begin
    perform public.spara_besiktning(g, null, 'ovk', 'Ventilationen', pg_temp.idag() + 1, null, 'utan', null, null, null, null);
    raise exception 'FEL: en besiktning i morgon godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_besiktning(g, null, 'ovk', 'Ventilationen', pg_temp.idag() - 30, null, 'utan', pg_temp.idag() - 40, null, null, null);
    raise exception 'FEL: nästa besiktning före den här godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_besiktning(g, null, 'ovk', 'Ventilationen', pg_temp.idag() - 30, null, 'utan', null, null, null, '["Smutsigt don"]');
    raise exception 'FEL: utan anmärkning, men med anmärkningar, godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_besiktning(g, null, 'ovk', 'Ventilationen', pg_temp.idag() - 30, null, 'utan', null, dB, null, null);
    raise exception 'FEL: ett intyg från en annan förening gick att koppla';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.spara_besiktning(g, null, 'bastu', 'Bastun', pg_temp.idag() - 30, null, 'utan', null, null, null, null);
    raise exception 'FEL: en okänd sorts besiktning godtogs';
  exception when invalid_parameter_value then null;
  end;
  if exists (select 1 from public.besiktningar where forening_id = g) then raise exception 'FEL: en misslyckad besiktning lämnade spår'; end if;
  bs := public.spara_besiktning(g, null, 'ovk', ' Ventilationen i hus A ', pg_temp.idag() - 30, 'Sotaren i Norr AB', 'med', pg_temp.idag() - 30 + 1095, d, null,
          '["Smutsigt don i lägenhet 1101", "  ", "Fläkten på vinden låter"]');
  insert into t60 values ('bs', bs);
  if (select namn from public.besiktningar where id = bs) <> 'Ventilationen i hus A'
     or (select count(*) from public.besiktningsanmarkningar where besiktning_id = bs) <> 2 then
    raise exception 'FEL: besiktningen sparades inte med två anmärkningar';
  end if;
  select id into a from public.besiktningsanmarkningar where besiktning_id = bs and text like 'Smutsigt%';
  insert into t60 values ('a', a);
  perform public.anmarkning_atgardad(a, true, ' Rengjort av fastighetsskötaren ');
  if (select atgard from public.besiktningsanmarkningar where id = a) <> 'Rengjort av fastighetsskötaren'
     or (select atgardad_av from public.besiktningsanmarkningar where id = a) <> '10000000-0000-0000-0000-000000000073' then
    raise exception 'FEL: anmärkningen märktes inte som åtgärdad av den som gjorde det';
  end if;
  perform public.anmarkning_atgardad(a, false, null);
  if (select atgardad from public.besiktningsanmarkningar where id = a) is not null then raise exception 'FEL: märkningen gick inte att ta tillbaka'; end if;
  perform public.spara_besiktning(g, bs, 'ovk', 'Ventilationen i hus A och B', pg_temp.idag() - 30, null, 'med', pg_temp.idag() + 700, d, 'Ny tid bokad', null);
  if (select namn from public.besiktningar where id = bs) <> 'Ventilationen i hus A och B'
     or (select count(*) from public.besiktningsanmarkningar where besiktning_id = bs) <> 2 then
    raise exception 'FEL: besiktningen gick inte att ändra utan att anmärkningarna försvann';
  end if;
  bs2 := public.spara_besiktning(g, null, 'hiss', 'Hissen i trapphus B', pg_temp.idag() - 5, null, 'utan', pg_temp.idag() + 360, null, null, null);
  perform public.ny_anmarkning(bs2, 'Nödtelefonen svarar inte');
  if (select resultat from public.besiktningar where id = bs2) <> 'med' then raise exception 'FEL: en ny anmärkning ändrade inte resultatet'; end if;
  perform public.ta_bort_besiktning(bs2);
  if exists (select 1 from public.besiktningar where id = bs2) or exists (select 1 from public.besiktningsanmarkningar where besiktning_id = bs2) then
    raise exception 'FEL: besiktningen togs inte bort med sina anmärkningar';
  end if;
  begin
    insert into public.besiktningar (forening_id, typ, namn, utford, resultat) values (g, 'hiss', 'Hiss', pg_temp.idag(), 'utan');
    raise exception 'FEL: en besiktning gick att skriva direkt i tabellen';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Revisorn läser allt men ändrar inget.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; av uuid := (select id from t60 where namn = 'av');
  fo2 uuid := (select id from t60 where namn = 'fo2'); bs uuid := (select id from t60 where namn = 'bs'); a uuid := (select id from t60 where namn = 'a');
begin
  if (select count(*) from public.bankrader where forening_id = g) <> 8 or not exists (select 1 from public.avstamningar where id = av)
     or (select count(*) from public.forslag where forening_id = g) <> 3 or not exists (select 1 from public.forslag_svar where forening_id = g)
     or not exists (select 1 from public.besiktningar where id = bs) or (select count(*) from public.besiktningsanmarkningar where besiktning_id = bs) <> 2 then
    raise exception 'FEL: revisorn ser inte avstämningen, frågorna och besiktningarna';
  end if;
  begin
    perform public.spara_avstamning(g, pg_temp.idag() - 5, pg_temp.idag(), jsonb_build_array(jsonb_build_object('datum', pg_temp.idag() - 2, 'belopp', 10, 'text', 'x')));
    raise exception 'FEL: revisorn läste in ett kontoutdrag';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.forklara_betalningar(array(select id from public.bankrader where forening_id = g and utfall = 'utan_faktura'), 'annat', 'Revisorns förklaring');
    raise exception 'FEL: revisorn förklarade utbetalningar';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.foresla_beslut(g, 'Revisorns fråga', null, pg_temp.idag() + 5, null, null);
    raise exception 'FEL: revisorn ställde en fråga till styrelsen';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.avsluta_forslag(fo2, 'aterkallat');
    raise exception 'FEL: revisorn avslutade en fråga';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.spara_besiktning(g, bs, 'ovk', 'Ändrad av revisorn', pg_temp.idag() - 30, null, 'med', null, null, null, null);
    raise exception 'FEL: revisorn ändrade en besiktning';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.anmarkning_atgardad(a, true, null);
    raise exception 'FEL: revisorn märkte en anmärkning som åtgärdad';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ny_anmarkning(bs, 'Revisorns anmärkning');
    raise exception 'FEL: revisorn lade till en anmärkning';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ta_bort_besiktning(bs);
    raise exception 'FEL: revisorn tog bort en besiktning';
  exception when insufficient_privilege then null;
  end;
end $$;

-- En utomstående ser ingenting och kan inget ändra.
reset role;
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; fo2 uuid := (select id from t60 where namn = 'fo2'); bs uuid := (select id from t60 where namn = 'bs');
  ute uuid := (select auth_user_id from public.personer where id = '10000000-0000-0000-0000-0000000000a1');
begin
  if ute is null then raise exception 'FEL: testet hittar ingen utomstående'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', ute)::text, true);
  set local role authenticated;
  if exists (select 1 from public.avstamningar where forening_id = g) or exists (select 1 from public.bankrader where forening_id = g)
     or exists (select 1 from public.forslag where forening_id = g) or exists (select 1 from public.forslag_svar where forening_id = g)
     or exists (select 1 from public.besiktningar where forening_id = g) or exists (select 1 from public.besiktningsanmarkningar where forening_id = g) then
    raise exception 'FEL: en utomstående ser avstämningen, frågorna eller besiktningarna';
  end if;
  begin
    perform public.spara_avstamning(g, pg_temp.idag() - 5, pg_temp.idag(), jsonb_build_array(jsonb_build_object('datum', pg_temp.idag() - 2, 'belopp', 10, 'text', 'x')));
    raise exception 'FEL: en utomstående läste in ett kontoutdrag';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.forklara_betalningar(array['00000000-0000-0000-0000-000000000001']::uuid[], 'annat', 'Hej hej');
    raise exception 'FEL: en utomstående förklarade en utbetalning som inte finns';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.foresla_beslut(g, 'En utomståendes fråga', null, pg_temp.idag() + 5, null, null);
    raise exception 'FEL: en utomstående ställde en fråga';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.svara_forslag(fo2, 'ja', null);
    raise exception 'FEL: en utomstående svarade på en fråga';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.spara_besiktning(g, null, 'hiss', 'Hissen', pg_temp.idag() - 5, null, 'utan', null, null, null, null);
    raise exception 'FEL: en utomstående sparade en besiktning';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ta_bort_besiktning(bs);
    raise exception 'FEL: en utomstående tog bort en besiktning';
  exception when insufficient_privilege then null;
  end;
  reset role;
  raise notice 'ok 60: kontoutdraget jämförs med fakturorna, beslut mellan möten kräver att alla svarar och ingen säger nej, reservationen följer beslutet, och besiktningarna skyddas';
end $$;

-- 61. Svar på kallelsen, handlingar till punkterna, egna anteckningar och händelseloggen på ärenden.
--     Styrelsen svarar och skriver genom funktionerna, anteckningarna läser bara den som skrev dem,
--     en rad i händelseloggen går inte att ändra, och revisorn och utomstående kan inte skriva något.
reset role;
create temp table hl (namn text primary key, id uuid);
grant all on hl to authenticated, anon;
insert into public.dokument (forening_id, filvag, typ, titel)
values ('20000000-0000-0000-0000-0000000000f0', '20000000-0000-0000-0000-0000000000f0/budget.pdf', 'ekonomi', 'Budget 2027');
insert into hl select 'd', id from public.dokument where titel = 'Budget 2027' and forening_id = '20000000-0000-0000-0000-0000000000f0';
insert into hl select 'd_annan', id from public.dokument where forening_id <> '20000000-0000-0000-0000-0000000000f0' limit 1;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; jag uuid := '10000000-0000-0000-0000-000000000073';
  m uuid; m0 uuid; h uuid; a uuid; e uuid; d uuid := (select id from hl where namn = 'd'); da uuid := (select id from hl where namn = 'd_annan');
begin
  m := public.planera_mote(g, null, pg_temp.idag() + 10, '18:30', 'Lokalen', '["Mötets öppnande", "Ekonomi", "Mötets avslutande"]');
  insert into hl values ('m', m);
  -- Svar på kallelsen
  begin
    perform public.svara_mote(m, 'kanske', null);
    raise exception 'FEL: ett svar som inte finns godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.svara_mote(m, 'kommer', repeat('x', 201));
    raise exception 'FEL: en för lång kommentar godtogs';
  exception when invalid_parameter_value then null;
  end;
  perform public.svara_mote(m, 'kommer', null);
  perform public.svara_mote(m, 'kommer_inte', ' Bortrest ');
  if (select count(*) from public.motessvar where mote_id = m) <> 1
     or (select svar || '/' || kommentar from public.motessvar where mote_id = m and person_id = jag) <> 'kommer_inte/Bortrest' then
    raise exception 'FEL: ett ändrat svar blev inte en rad med det nya svaret';
  end if;
  begin
    insert into public.motessvar (mote_id, forening_id, person_id, svar) values (m, g, '10000000-0000-0000-0000-000000000071', 'kommer');
    raise exception 'FEL: ett svar gick att skriva åt någon annan';
  exception when insufficient_privilege then null;
  end;
  m0 := public.planera_mote(g, null, pg_temp.idag(), '00:01', '', '["Mötets öppnande"]');
  begin
    perform public.svara_mote(m0, 'kommer', null);
    raise exception 'FEL: det gick att svara på ett möte som har börjat';
  exception when invalid_parameter_value then null;
  end;
  perform public.ta_bort_mote(m0);
  -- Handlingar till punkterna
  begin
    perform public.lagg_till_handling(m, 'Taket', null, 'Offert');
    raise exception 'FEL: en handling lades till en punkt som inte finns';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lagg_till_handling(m, 'Ekonomi', null, '  ');
    raise exception 'FEL: en tom handling godtogs';
  exception when invalid_parameter_value then null;
  end;
  if da is not null then
    begin
      perform public.lagg_till_handling(m, 'Ekonomi', da, null);
      raise exception 'FEL: en annan förenings dokument gick att lägga till';
    exception when invalid_parameter_value then null;
    end;
  end if;
  h := public.lagg_till_handling(m, 'Ekonomi', d, ' Läs sidan två ');
  insert into hl values ('h', h);
  if (select text from public.moteshandlingar where id = h) <> 'Läs sidan två' or (select skapad_av from public.moteshandlingar where id = h) <> jag then
    raise exception 'FEL: handlingen sparades inte med rensad text och vem som lade till den';
  end if;
  h := public.lagg_till_handling(m, 'Ekonomi', null, 'Elpriset höjs i mars');
  perform public.ta_bort_handling(h);
  if (select count(*) from public.moteshandlingar where mote_id = m) <> 1 then raise exception 'FEL: handlingen togs inte bort'; end if;
  begin
    update public.moteshandlingar set text = 'Ändrad' where mote_id = m;
    raise exception 'FEL: en handling gick att ändra direkt';
  exception when insufficient_privilege then null;
  end;
  -- Egna anteckningar
  perform public.spara_anteckning(m, 'Ekonomi', 'Fråga om elpriset');
  perform public.spara_anteckning(m, 'Ekonomi', ' Fråga om elpriset och räntan ');
  perform public.spara_anteckning(m, 'Mötets öppnande', 'Hälsa Lo välkommen');
  perform public.spara_anteckning(m, 'Mötets öppnande', '   ');
  if (select count(*) from public.motesanteckningar where mote_id = m) <> 1
     or (select text from public.motesanteckningar where mote_id = m) <> 'Fråga om elpriset och räntan' then
    raise exception 'FEL: anteckningen sparades inte som en rad, eller en tom anteckning togs inte bort';
  end if;
  begin
    perform public.spara_anteckning(m, 'Ekonomi', repeat('x', 2001));
    raise exception 'FEL: en för lång anteckning godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    delete from public.motesanteckningar where mote_id = m;
    raise exception 'FEL: en anteckning gick att ta bort direkt';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.logg where tabell = 'motesanteckningar') then raise exception 'FEL: de egna anteckningarna hamnade i loggen'; end if;
  if not exists (select 1 from public.logg where tabell = 'motessvar' and forening_id = g)
     or not exists (select 1 from public.logg where tabell = 'moteshandlingar' and forening_id = g) then
    raise exception 'FEL: svar och handlingar loggades inte';
  end if;
  -- Ett ärende som styrelsen lägger upp själv, och händelseloggen
  insert into public.arenden (forening_id, rubrik, kategori, kanal, meddelande, avsandare_namn)
  values (g, 'Hög musik på nätterna', 'storning', 'telefon', 'Grannen ringde ordföranden.', 'Lo Lind') returning id into a;
  insert into hl values ('a', a);
  begin
    perform public.logga_handelse(a, pg_temp.idag() + 1, 'samtal', 'Ringde den som stör', null);
    raise exception 'FEL: en händelse i framtiden godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.logga_handelse(a, pg_temp.idag(), 'skvaller', 'Ringde den som stör', null);
    raise exception 'FEL: en händelse av okänt slag godtogs';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.logga_handelse(a, pg_temp.idag(), 'samtal', ' x ', null);
    raise exception 'FEL: en händelse utan text godtogs';
  exception when invalid_parameter_value then null;
  end;
  if da is not null then
    begin
      perform public.logga_handelse(a, pg_temp.idag(), 'brev', 'Skickade en rättelseanmaning', da);
      raise exception 'FEL: en annan förenings dokument gick att koppla till händelsen';
    exception when invalid_parameter_value then null;
    end;
  end if;
  e := public.logga_handelse(a, pg_temp.idag() - 3, 'samtal', ' Ringde den som stör. Lovade att sänka. ', d);
  insert into hl values ('e', e);
  if (select text from public.arendehandelser where id = e) <> 'Ringde den som stör. Lovade att sänka.'
     or (select skapad_av from public.arendehandelser where id = e) <> jag then
    raise exception 'FEL: händelsen sparades inte med rensad text och vem som skrev den';
  end if;
  begin
    update public.arendehandelser set text = 'Ändrad i efterhand' where id = e;
    raise exception 'FEL: en rad i händelseloggen gick att ändra';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.arendehandelser where id = e;
    raise exception 'FEL: en rad i händelseloggen gick att ta bort';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.arendehandelser (forening_id, arende_id, datum, typ, text) values (g, a, pg_temp.idag(), 'annat', 'Direkt in');
    raise exception 'FEL: en händelse gick att skriva förbi funktionen';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Ordföranden ser svaren och handlingarna men inte sekreterarens anteckningar.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000071"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; m uuid := (select id from hl where namn = 'm'); m2 uuid; pr uuid;
begin
  if (select count(*) from public.motessvar where mote_id = m) <> 1 or (select count(*) from public.moteshandlingar where mote_id = m) <> 1 then
    raise exception 'FEL: ordföranden ser inte svaren och handlingarna';
  end if;
  if exists (select 1 from public.motesanteckningar) then raise exception 'FEL: ordföranden ser någon annans anteckningar'; end if;
  perform public.spara_anteckning(m, 'Ekonomi', 'Min egen');
  if (select count(*) from public.motesanteckningar where mote_id = m) <> 1 then raise exception 'FEL: ordföranden ser inte sin egen anteckning'; end if;
  perform public.svara_mote(m, 'kommer', null);
  -- Flyttas mötet gäller svaren inte längre. Handlingar och anteckningar står kvar.
  perform public.planera_mote(g, m, pg_temp.idag() + 12, '18:30', 'Lokalen', '["Mötets öppnande", "Ekonomi", "Mötets avslutande"]');
  if exists (select 1 from public.motessvar where mote_id = m) then raise exception 'FEL: svaren står kvar fast mötet flyttades'; end if;
  if (select count(*) from public.moteshandlingar where mote_id = m) <> 1 or (select count(*) from public.motesanteckningar where mote_id = m) <> 1 then
    raise exception 'FEL: handlingar eller anteckningar försvann när mötet flyttades';
  end if;
  -- Protokollet föreslår närvaro efter svaren: den som har svarat nej står inte med.
  -- Protokollet och inspelningen hör till mötets dag, hur många timmar det än är kvar dit.
  m2 := public.planera_mote(g, null, pg_temp.idag() + 1, '00:05', '', '["Mötets öppnande", "Mötets avslutande"]');
  perform pg_temp.nekas(format('select public.protokoll_for_mote(%L)', m2), 'protokollet går att börja på dagen före mötet');
  perform pg_temp.nekas(format('select public.starta_inspelning(%L, ''inspelning'', true)', m2), 'mötet går att spela in dagen före');
  perform public.ta_bort_mote(m2);
  m2 := public.planera_mote(g, null, pg_temp.idag(), '23:59', '', '["Mötets öppnande", "Mötets avslutande"]');
  perform public.svara_mote(m2, 'kommer_inte', null);
  pr := public.protokoll_for_mote(m2);
  if (select jsonb_array_length(innehall -> 'narvarande') from public.protokoll where id = pr) <> 3
     or (select innehall -> 'narvarande' from public.protokoll where id = pr) ? '10000000-0000-0000-0000-000000000071' then
    raise exception 'FEL: protokollet föreslår inte närvaro efter svaren på kallelsen';
  end if;
  perform public.ta_bort_protokollutkast(pr);
  perform public.ta_bort_mote(m2);
  if exists (select 1 from public.motessvar where mote_id = m2) then raise exception 'FEL: svaren följde inte med mötet när det togs bort'; end if;
end $$;
-- Revisorn läser svar, handlingar och händelser men skriver ingenting och ser inga anteckningar.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
declare m uuid := (select id from hl where namn = 'm'); a uuid := (select id from hl where namn = 'a'); h uuid := (select id from hl where namn = 'h');
begin
  if not exists (select 1 from public.moteshandlingar where mote_id = m) or not exists (select 1 from public.arendehandelser where arende_id = a) then
    raise exception 'FEL: revisorn ser inte handlingarna och händelseloggen';
  end if;
  if exists (select 1 from public.motesanteckningar) then raise exception 'FEL: revisorn ser anteckningar'; end if;
  begin perform public.svara_mote(m, 'kommer', null); raise exception 'FEL: revisorn svarade på kallelsen';
  exception when insufficient_privilege then null; end;
  begin perform public.lagg_till_handling(m, 'Ekonomi', null, 'Från revisorn'); raise exception 'FEL: revisorn lade till en handling';
  exception when insufficient_privilege then null; end;
  begin perform public.ta_bort_handling(h); raise exception 'FEL: revisorn tog bort en handling';
  exception when insufficient_privilege then null; end;
  begin perform public.spara_anteckning(m, 'Ekonomi', 'Från revisorn'); raise exception 'FEL: revisorn antecknade inför mötet';
  exception when insufficient_privilege then null; end;
  begin perform public.logga_handelse(a, pg_temp.idag(), 'annat', 'Från revisorn', null); raise exception 'FEL: revisorn skrev i händelseloggen';
  exception when insufficient_privilege then null; end;
end $$;
-- En utomstående ser ingenting och kan inget skriva. Händelserna följer ärendet när det tas bort.
reset role;
do $$
declare m uuid := (select id from hl where namn = 'm'); a uuid := (select id from hl where namn = 'a'); h uuid := (select id from hl where namn = 'h');
  ute uuid := (select auth_user_id from public.personer where id = '10000000-0000-0000-0000-0000000000a1');
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ute)::text, true);
  set local role authenticated;
  if exists (select 1 from public.motessvar) or exists (select 1 from public.moteshandlingar where mote_id = m)
     or exists (select 1 from public.motesanteckningar) or exists (select 1 from public.arendehandelser where arende_id = a) then
    raise exception 'FEL: en utomstående ser svar, handlingar, anteckningar eller händelser';
  end if;
  begin perform public.svara_mote(m, 'kommer', null); raise exception 'FEL: en utomstående svarade på kallelsen';
  exception when insufficient_privilege then null; end;
  begin perform public.lagg_till_handling(m, 'Ekonomi', null, 'Utifrån'); raise exception 'FEL: en utomstående lade till en handling';
  exception when insufficient_privilege then null; end;
  begin perform public.ta_bort_handling(h); raise exception 'FEL: en utomstående tog bort en handling';
  exception when insufficient_privilege then null; end;
  begin perform public.spara_anteckning(m, 'Ekonomi', 'Utifrån'); raise exception 'FEL: en utomstående antecknade';
  exception when insufficient_privilege then null; end;
  begin perform public.logga_handelse(a, pg_temp.idag(), 'annat', 'Utifrån', null); raise exception 'FEL: en utomstående skrev i händelseloggen';
  exception when insufficient_privilege then null; end;
  reset role;
  delete from public.arenden where id = a;
  if exists (select 1 from public.arendehandelser where arende_id = a) then raise exception 'FEL: händelserna står kvar fast ärendet är borta'; end if;
  raise notice 'ok 61: styrelsen svarar på kallelsen och lägger handlingar till punkterna, anteckningarna är den enskildes, och händelseloggen går inte att ändra';
end $$;

-- 62. Synpunkter till oss och revisorns frågor till styrelsen.
--     Bara revisorn frågar, bara en ordinarie ledamot svarar, ett svar går inte att ändra,
--     och synpunkterna kan ingen i föreningen läsa.
reset role;
create temp table rf (namn text primary key, id uuid);
grant all on rf to authenticated, anon;
insert into public.beslut (forening_id, beslutstext) values ('20000000-0000-0000-0000-0000000000f0', 'Styrelsen beslutar att byta lås i källaren.');
insert into rf select 'b', id from public.beslut where beslutstext = 'Styrelsen beslutar att byta lås i källaren.';
insert into rf select 'f', id from public.fakturor where forening_id = '20000000-0000-0000-0000-0000000000f0' order by inkom limit 1;
insert into rf select 'f_annan', id from public.fakturor where forening_id <> '20000000-0000-0000-0000-0000000000f0' limit 1;
do $$ begin
  if (select count(*) from rf where id is not null) <> 3 then raise exception 'FEL: testet saknar en faktura eller ett beslut att fråga om'; end if;
end $$;
-- Revisorn frågar.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; f uuid := (select id from rf where namn = 'f'); b uuid := (select id from rf where namn = 'b');
  fa uuid := (select id from rf where namn = 'f_annan'); q1 uuid; q2 uuid; q3 uuid; q4 uuid;
begin
  begin perform public.stall_revisorsfraga(g, f, b, 'Vad gäller det här?'); raise exception 'FEL: en fråga gällde både en faktura och ett beslut';
  exception when invalid_parameter_value then null; end;
  begin perform public.stall_revisorsfraga(g, null, null, ' a '); raise exception 'FEL: en för kort fråga godtogs';
  exception when invalid_parameter_value then null; end;
  begin perform public.stall_revisorsfraga(g, fa, null, 'Vems faktura är det här?'); raise exception 'FEL: revisorn frågade om en annan förenings faktura';
  exception when invalid_parameter_value then null; end;
  q1 := public.stall_revisorsfraga(g, f, null, ' Vem beställde arbetet? ');
  q2 := public.stall_revisorsfraga(g, null, b, 'Har låsen bytts?');
  q3 := public.stall_revisorsfraga(g, null, null, 'När hålls stämman?');
  q4 := public.stall_revisorsfraga(g, null, null, 'En fråga som jag tar tillbaka.');
  insert into rf values ('q1', q1), ('q2', q2), ('q3', q3), ('q4', q4);
  if (select galler from public.revisorsfragor where id = q1) not like 'Fakturan från %, nummer %, % kr'
     or (select galler from public.revisorsfragor where id = q2) <> 'Beslutet: Styrelsen beslutar att byta lås i källaren.'
     or (select galler from public.revisorsfragor where id = q3) is not null
     or (select text from public.revisorsfragor where id = q1) <> 'Vem beställde arbetet?' then
    raise exception 'FEL: frågan fick inte rätt text eller beskrivning: %', (select galler from public.revisorsfragor where id = q1);
  end if;
  begin
    insert into public.revisorsfragor (forening_id, text) values (g, 'Skriven direkt');
    raise exception 'FEL: en fråga gick att skriva utan funktionen';
  exception when insufficient_privilege then null; end;
  begin
    update public.revisorsfragor set svar = 'Eget svar', svarad = now() where id = q1;
    raise exception 'FEL: revisorn skrev ett svar direkt i tabellen';
  exception when insufficient_privilege then null; end;
  begin perform public.svara_revisorsfraga(q1, 'Jag svarar själv'); raise exception 'FEL: revisorn svarade på sin egen fråga';
  exception when insufficient_privilege then null; end;
  -- Revisorn kan skriva en synpunkt till oss, men inte läsa synpunkterna.
  perform public.lamna_synpunkt(g, 'kontroll', ' Rapporten är svår att hitta. ', true);
  begin
    perform 1 from public.synpunkter;
    raise exception 'FEL: synpunkterna gick att läsa';
  exception when insufficient_privilege then null; end;
end $$;
-- En ledamot svarar. Svaret står kvar.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000073"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; q1 uuid := (select id from rf where namn = 'q1'); q2 uuid := (select id from rf where namn = 'q2'); i int;
begin
  begin perform public.stall_revisorsfraga(g, null, null, 'En fråga från en ledamot'); raise exception 'FEL: en ledamot ställde en fråga som revisor';
  exception when insufficient_privilege then null; end;
  begin perform public.svara_revisorsfraga(q2, '   '); raise exception 'FEL: ett tomt svar godtogs';
  exception when invalid_parameter_value then null; end;
  perform public.svara_revisorsfraga(q1, ' Ordföranden, efter beslut i mars. ');
  if (select svar from public.revisorsfragor where id = q1) <> 'Ordföranden, efter beslut i mars.'
     or (select svarad_av from public.revisorsfragor where id = q1) <> '10000000-0000-0000-0000-000000000073'
     or (select svarad from public.revisorsfragor where id = q1) is null then
    raise exception 'FEL: svaret sparades inte med vem som svarade och när';
  end if;
  begin perform public.svara_revisorsfraga(q1, 'Ett annat svar'); raise exception 'FEL: ett svar gick att byta ut';
  exception when unique_violation then null; end;
  begin
    update public.revisorsfragor set svar = 'Ändrat' where id = q1;
    raise exception 'FEL: ett svar gick att ändra direkt i tabellen';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.revisorsfragor where id = q2;
    raise exception 'FEL: en fråga gick att ta bort direkt i tabellen';
  exception when insufficient_privilege then null; end;
  begin perform public.ta_tillbaka_revisorsfraga(q2); raise exception 'FEL: en ledamot tog tillbaka revisorns fråga';
  exception when insufficient_privilege then null; end;
  -- Synpunkter: för kort text, och högst tio om dygnet.
  begin perform public.lamna_synpunkt(g, null, 'ab', false); raise exception 'FEL: en för kort synpunkt godtogs';
  exception when invalid_parameter_value then null; end;
  begin perform public.lamna_synpunkt(g, repeat('x', 41), 'En synpunkt', false); raise exception 'FEL: ett för långt namn på sidan godtogs';
  exception when invalid_parameter_value then null; end;
  for i in 1..10 loop perform public.lamna_synpunkt(g, 'idag', 'Synpunkt nummer ' || i, false); end loop;
  begin perform public.lamna_synpunkt(g, 'idag', 'Den elfte', false); raise exception 'FEL: en elfte synpunkt samma dygn godtogs';
  exception when program_limit_exceeded then null; end;
end $$;
-- En suppleant svarar inte revisorn.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000074"}', true) \g /dev/null
do $$
declare q2 uuid := (select id from rf where namn = 'q2');
begin
  begin perform public.svara_revisorsfraga(q2, 'Från suppleanten'); raise exception 'FEL: en suppleant svarade revisorn';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.revisorsfragor) <> 4 then raise exception 'FEL: suppleanten ser inte revisorns frågor'; end if;
end $$;
-- Revisorn tar tillbaka en obesvarad fråga, men inte en besvarad.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000075"}', true) \g /dev/null
do $$
declare q1 uuid := (select id from rf where namn = 'q1'); q4 uuid := (select id from rf where namn = 'q4');
begin
  begin perform public.ta_tillbaka_revisorsfraga(q1); raise exception 'FEL: en besvarad fråga togs tillbaka';
  exception when unique_violation then null; end;
  perform public.ta_tillbaka_revisorsfraga(q4);
  if exists (select 1 from public.revisorsfragor where id = q4) then raise exception 'FEL: frågan står kvar fast den togs tillbaka'; end if;
  if (select svar from public.revisorsfragor where id = q1) is null then raise exception 'FEL: revisorn ser inte svaret'; end if;
end $$;
-- En utomstående ser ingenting och kan inget skriva. Frågan står kvar när beslutet tas bort.
reset role;
do $$
declare g uuid := '20000000-0000-0000-0000-0000000000f0'; q2 uuid := (select id from rf where namn = 'q2'); b uuid := (select id from rf where namn = 'b');
  ute uuid := (select auth_user_id from public.personer where id = '10000000-0000-0000-0000-0000000000a1');
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ute)::text, true);
  set local role authenticated;
  if exists (select 1 from public.revisorsfragor where forening_id = g) then raise exception 'FEL: en utomstående ser revisorns frågor'; end if;
  begin perform public.stall_revisorsfraga(g, null, null, 'Utifrån'); raise exception 'FEL: en utomstående ställde en fråga';
  exception when insufficient_privilege then null; end;
  begin perform public.svara_revisorsfraga(q2, 'Utifrån'); raise exception 'FEL: en utomstående svarade revisorn';
  exception when insufficient_privilege then null; end;
  begin perform public.ta_tillbaka_revisorsfraga(q2); raise exception 'FEL: en utomstående tog bort en fråga';
  exception when insufficient_privilege then null; end;
  begin perform public.lamna_synpunkt(g, null, 'Utifrån', false); raise exception 'FEL: en utomstående skrev en synpunkt i föreningens namn';
  exception when insufficient_privilege then null; end;
  reset role;
  if (select count(*) from public.synpunkter where forening_id = g) <> 11
     or (select roll || '/' || sida || '/' || vill_ha_svar from public.synpunkter where text = 'Rapporten är svår att hitta.') <> 'revisor/kontroll/true'
     or (select count(*) from public.synpunkter where forening_id = g and roll = 'ledamot') <> 10 then
    raise exception 'FEL: synpunkterna sparades inte med roll, sida och önskan om svar';
  end if;
  if not exists (select 1 from public.logg where tabell = 'revisorsfragor' and forening_id = g) then raise exception 'FEL: revisorns frågor står inte i loggen'; end if;
  if exists (select 1 from public.logg where tabell = 'synpunkter') then raise exception 'FEL: synpunkterna hamnade i föreningens logg'; end if;
  delete from public.beslut where id = b;
  if (select beslut_id from public.revisorsfragor where id = q2) is not null
     or (select galler from public.revisorsfragor where id = q2) <> 'Beslutet: Styrelsen beslutar att byta lås i källaren.' then
    raise exception 'FEL: frågan tappade sin beskrivning när beslutet togs bort';
  end if;
  raise notice 'ok 62: bara revisorn frågar och bara en ordinarie ledamot svarar, svaret står kvar, och synpunkterna läser ingen i föreningen';
end $$;

-- ---------------------------------------------------------------- 63. Samma person i flera föreningar: rätten följer rollen i varje förening
-- Maj är ledamot i Ett, revisor i Två och sekreterare i Tre. Hon läser alla tre, skriver i Ett och Tre,
-- frågar som revisor bara i Två, och inget hon skriver i en förening kan peka på något i en annan.
reset role;
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000d7'), ('00000000-0000-0000-0000-0000000000d8');
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000d7', 'Maj Dubbel', 'hmac-d7'),
  ('10000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-0000000000d8', 'Olle Ordförande', 'hmac-d8');
insert into public.foreningar (id, namn, orgnr, typ, verifierad, betalar_sjalv) values
  ('20000000-0000-0000-0000-000000000d01', 'Brf Dubbel Ett', '769600-3101', 'brf', now(), true),
  ('20000000-0000-0000-0000-000000000d02', 'Brf Dubbel Två', '769600-3102', 'brf', now(), true),
  ('20000000-0000-0000-0000-000000000d03', 'Brf Dubbel Tre', '769600-3103', 'brf', now(), true);
insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran) values
  ('20000000-0000-0000-0000-000000000d01', '10000000-0000-0000-0000-0000000000d8', 'ordforande', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000d02', '10000000-0000-0000-0000-0000000000d8', 'ordforande', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000d03', '10000000-0000-0000-0000-0000000000d8', 'ordforande', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000d01', '10000000-0000-0000-0000-0000000000d7', 'ledamot', false, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000d02', '10000000-0000-0000-0000-0000000000d7', 'revisor', false, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000d03', '10000000-0000-0000-0000-0000000000d7', 'sekreterare', false, pg_temp.idag() - 50);
create temp table dub (forening int, namn text, id uuid);
grant select on dub to authenticated;
do $$
declare f uuid; l uuid; x uuid; i int;
begin
  for i in 1..3 loop
    f := ('20000000-0000-0000-0000-000000000d0' || i)::uuid;
    insert into public.attestordning (forening_id, grans, beslutad) values (f, 25000, pg_temp.idag() - 30);
    insert into public.leverantorer (forening_id, namn, bankgiro) values (f, 'Hissbolaget', '274-8810') returning id into l;
    insert into dub values (i, 'leverantor', l);
    insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller)
      values (f, l, '7001', 5000, '274-8810', pg_temp.idag() + 12) returning id into x;
    insert into dub values (i, 'faktura', x);
    insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller)
      values (f, l, '7002', 6000, '274-8810', pg_temp.idag() + 12) returning id into x;
    insert into dub values (i, 'faktura2', x);
    insert into public.moten (forening_id, typ, datum, dagordning, planerat_av) values (f, 'styrelsemote', now() + interval '9 days', '["Ekonomi"]', '10000000-0000-0000-0000-0000000000d8') returning id into x;
    insert into dub values (i, 'mote', x);
    insert into public.beslut (forening_id, mote_id, beslutstext) values (f, x, 'Styrelsen beslutar att byta lås.') returning id into x;
    insert into dub values (i, 'beslut', x);
    insert into public.arenden (forening_id, rubrik) values (f, 'Trasig lampa') returning id into x;
    insert into dub values (i, 'arende', x);
    insert into public.dokument (forening_id, filvag, typ, titel) values (f, f || '/offert.pdf', 'Offert', 'Offert') returning id into x;
    insert into dub values (i, 'dokument', x);
  end loop;
end $$;
-- Kör en sats som ska nekas och svarar med felkoden. Går satsen igenom stoppas testet.


set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d7"}', true) \g /dev/null
do $$
declare ett uuid := '20000000-0000-0000-0000-000000000d01'; tva uuid := '20000000-0000-0000-0000-000000000d02'; tre uuid := '20000000-0000-0000-0000-000000000d03';
        n int; q uuid; t text;
begin
  -- Vilka föreningar hon har och vad hon är i var och en.
  if (select array_agg(x order by x) from public.mina_foreningar() x) <> array[ett, tva, tre] then
    raise exception 'FEL: hon ser inte sina tre föreningar';
  end if;
  if (select array_agg(x order by x) from public.mina_styrelser() x) <> array[ett, tre] then
    raise exception 'FEL: revisorsuppdraget räknas som en plats i styrelsen';
  end if;
  if not public.ar_ordinarie(ett) or public.ar_ordinarie(tva) or not public.ar_ordinarie(tre)
     or public.ar_revisor(ett) or not public.ar_revisor(tva) or public.ar_revisor(tre)
     or not public.far_attestera(ett) or public.far_attestera(tva) or not public.far_attestera(tre)
     or public.ar_styrelse(tva) or public.far_hantera_roller(ett) or public.far_hantera_roller(tva) then
    raise exception 'FEL: rollen i en förening följde med till en annan';
  end if;

  -- Hon läser i alla tre, och det appen räknar på Idag för de andra föreningarna stämmer.
  for n in 1..3 loop
    if (select count(*) from public.fakturor where forening_id = ('20000000-0000-0000-0000-000000000d0' || n)::uuid and status in ('sparrad', 'att_attestera')) <> 2
       or (select count(*) from public.arenden where forening_id = ('20000000-0000-0000-0000-000000000d0' || n)::uuid and status <> 'klart' and besvarad is null) <> 1
       or (select count(*) from public.beslut where forening_id = ('20000000-0000-0000-0000-000000000d0' || n)::uuid) <> 1 then
      raise exception 'FEL: hon läser inte fakturor, ärenden och beslut i förening %', n;
    end if;
  end loop;

  -- I Två är hon revisor: inget går att skriva, varken direkt i tabellerna eller genom funktionerna.
  perform pg_temp.nekas(format('insert into public.beslut (forening_id, beslutstext) values (%L, %L)', tva, 'Revisorn bestämmer'), 'revisorn skrev ett beslut i Två');
  perform pg_temp.nekas(format('insert into public.attester (forening_id, faktura_id) values (%L, %L)', tva, (select id from dub where forening = 2 and namn = 'faktura')), 'revisorn attesterade i Två');
  perform pg_temp.nekas(format('insert into public.arshjul (forening_id, handelse, datum) values (%L, %L, pg_temp.idag())', tva, 'Påhitt'), 'revisorn lade in en uppgift i Två');
  perform pg_temp.nekas(format('select public.avvisa_faktura(%L, %L)', (select id from dub where forening = 2 and namn = 'faktura'), 'Stämmer inte'), 'revisorn avvisade en faktura i Två');
  perform pg_temp.nekas(format('select public.faktura_betald(%L)', (select id from dub where forening = 2 and namn = 'faktura')), 'revisorn markerade en faktura som betald i Två');
  perform pg_temp.nekas(format('select public.bekrafta_bankgiro(%L)', (select id from dub where forening = 2 and namn = 'faktura')), 'revisorn bekräftade ett bankgiro i Två');
  perform pg_temp.nekas(format('select public.misstankt_bedrageri(%L, %L)', (select id from dub where forening = 2 and namn = 'faktura'), 'Okänd avsändare'), 'revisorn spärrade en faktura i Två');
  perform pg_temp.nekas(format('select public.ange_grund(%L, %L, null, %L, null)', (select id from dub where forening = 2 and namn = 'faktura'), 'beslut', (select id from dub where forening = 2 and namn = 'beslut')), 'revisorn angav grund för en faktura i Två');
  perform pg_temp.nekas(format('select public.svara_arende(%L, %L, %L)', (select id from dub where forening = 2 and namn = 'arende'), 'Vi byter lampan i veckan.', 'brev'), 'revisorn svarade en medlem i Två');
  perform pg_temp.nekas(format('select public.logga_handelse(%L, pg_temp.idag(), %L, %L, null)', (select id from dub where forening = 2 and namn = 'arende'), 'samtal', 'Ringde medlemmen.'), 'revisorn loggade en händelse i Två');
  perform pg_temp.nekas(format('select public.foresla_beslut(%L, %L, null, pg_temp.idag() + 5, null, null)', tva, 'Ska vi byta lås i källaren?'), 'revisorn ställde en fråga till styrelsen i Två');
  perform pg_temp.nekas(format('select public.planera_mote(%L, null, pg_temp.idag() + 20, %L, %L, %L)', tva, '18:30', 'Föreningslokalen', '[]'), 'revisorn planerade ett möte i Två');
  perform pg_temp.nekas(format('select public.svara_mote(%L, %L, null)', (select id from dub where forening = 2 and namn = 'mote'), 'kommer'), 'revisorn svarade på kallelsen i Två');
  perform pg_temp.nekas(format('select public.spara_anteckning(%L, %L, %L)', (select id from dub where forening = 2 and namn = 'mote'), '1', 'Egen anteckning'), 'revisorn skrev mötesanteckningar i Två');
  perform pg_temp.nekas(format('select public.foresla_leverantor(%L, %L, null, %L)', tva, 'Nytt bolag', '5512-0937'), 'revisorn föreslog en leverantör i Två');
  perform pg_temp.nekas(format('select public.lagg_in_faktura(%L, %L, null, %L, 100, %L, pg_temp.idag() + 10, null, null, null, null, null, null)', tva, 'Hissbolaget', '7999', '274-8810'), 'revisorn lade in en faktura i Två');
  perform pg_temp.nekas(format('select public.las_rutin(%L, %L)', tva, '1'), 'revisorn kvitterade styrelsens rutin i Två');
  update public.arenden set status = 'klart' where forening_id = tva;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEL: revisorn avslutade ett ärende i Två'; end if;
  update public.beslut set beslutstext = 'Ändrat av revisorn' where forening_id = tva;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEL: revisorn ändrade ett beslut i Två'; end if;
  delete from public.leverantorer where forening_id = tva;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEL: revisorn tog bort en leverantör i Två'; end if;

  -- Revisorns frågor: bara i Två, och bara om något i Två.
  perform pg_temp.nekas(format('select public.stall_revisorsfraga(%L, null, null, %L)', ett, 'Fråga från en ledamot'), 'en ledamot ställde en revisorsfråga i Ett');
  perform pg_temp.nekas(format('select public.stall_revisorsfraga(%L, %L, null, %L)', tva, (select id from dub where forening = 1 and namn = 'faktura'), 'Varför betalades den?'), 'en revisorsfråga i Två pekade på en faktura i Ett');
  perform pg_temp.nekas(format('select public.stall_revisorsfraga(%L, null, %L, %L)', tva, (select id from dub where forening = 3 and namn = 'beslut'), 'Vem beslutade?'), 'en revisorsfråga i Två pekade på ett beslut i Tre');
  q := public.stall_revisorsfraga(tva, (select id from dub where forening = 2 and namn = 'faktura'), null, 'Vem beställde hissarbetet?');
  perform pg_temp.nekas(format('select public.svara_revisorsfraga(%L, %L)', q, 'Jag svarar mig själv'), 'revisorn svarade på sin egen fråga');

  -- I Ett är hon ledamot: hon skriver och attesterar.
  insert into public.beslut (forening_id, mote_id, beslutstext) values (ett, (select id from dub where forening = 1 and namn = 'mote'), 'Styrelsen beslutar att måla trapphuset.');
  insert into public.attester (forening_id, faktura_id) values (ett, (select id from dub where forening = 1 and namn = 'faktura'));
  if (select status from public.fakturor where id = (select id from dub where forening = 1 and namn = 'faktura')) <> 'attesterad' then
    raise exception 'FEL: ledamoten kunde inte attestera i Ett';
  end if;
  perform public.svara_mote((select id from dub where forening = 1 and namn = 'mote'), 'kommer', null);
  perform public.logga_handelse((select id from dub where forening = 1 and namn = 'arende'), pg_temp.idag(), 'samtal', 'Ringde medlemmen om lampan.', null);

  -- Hon sitter i styrelsen i både Ett och Tre, men en rad i Ett kan inte peka på något i Tre eller Två.
  perform pg_temp.nekas(format('insert into public.attester (forening_id, faktura_id) values (%L, %L)', ett, (select id from dub where forening = 3 and namn = 'faktura')), 'en attest i Ett pekade på en faktura i Tre');
  perform pg_temp.nekas(format('insert into public.attester (forening_id, faktura_id) values (%L, %L)', ett, (select id from dub where forening = 2 and namn = 'faktura')), 'en attest i Ett pekade på en faktura i Två');
  perform pg_temp.nekas(format('insert into public.beslut (forening_id, mote_id, beslutstext) values (%L, %L, %L)', ett, (select id from dub where forening = 3 and namn = 'mote'), 'Pekar på Tre'), 'ett beslut i Ett pekade på ett möte i Tre');
  perform pg_temp.nekas(format('select public.ange_grund(%L, %L, null, %L, null)', (select id from dub where forening = 1 and namn = 'faktura2'), 'beslut', (select id from dub where forening = 3 and namn = 'beslut')), 'en faktura i Ett fick ett beslut i Tre som grund');
  perform pg_temp.nekas(format('select public.lagg_till_handling(%L, %L, %L, null)', (select id from dub where forening = 1 and namn = 'mote'), 'Ekonomi', (select id from dub where forening = 3 and namn = 'dokument')), 'ett möte i Ett fick ett dokument i Tre som underlag');
  perform public.lagg_till_handling((select id from dub where forening = 1 and namn = 'mote'), 'Ekonomi', (select id from dub where forening = 1 and namn = 'dokument'), null);
  perform pg_temp.nekas(format('select public.logga_handelse(%L, pg_temp.idag(), %L, %L, %L)', (select id from dub where forening = 1 and namn = 'arende'), 'brev', 'Skickade brev.', (select id from dub where forening = 3 and namn = 'dokument')), 'en händelse i Ett pekade på ett dokument i Tre');
  perform pg_temp.nekas(format('select public.planera_mote(%L, %L, pg_temp.idag() + 20, %L, %L, %L)', ett, (select id from dub where forening = 3 and namn = 'mote'), '18:30', 'Föreningslokalen', '["Ekonomi"]'), 'ett möte i Tre planerades om som om det låg i Ett');
  perform public.planera_mote(ett, (select id from dub where forening = 1 and namn = 'mote'), pg_temp.idag() + 20, '18:30', 'Föreningslokalen', '["Ekonomi", "Underhåll"]');
  q := public.spara_protokoll(tre, null, pg_temp.idag(), 'Lokalen', '{}');
  perform pg_temp.nekas(format('select public.spara_protokoll(%L, %L, pg_temp.idag(), %L, %L)', ett, q, 'Lokalen', '{}'), 'ett protokoll i Tre sparades om som om det låg i Ett');
  perform pg_temp.nekas(format('select public.spara_protokoll(%L, %L, pg_temp.idag(), %L, %L)', tva, q, 'Lokalen', '{}'), 'revisorn i Två skrev i ett protokoll');

  -- Synpunkten sparas med rollen i den förening den lämnades i.
  perform public.lamna_synpunkt(ett, 'idag', 'Från ledamoten i Ett', false);
  perform public.lamna_synpunkt(tva, 'kontroll', 'Från revisorn i Två', false);
end $$;
reset role;
do $$
begin
  if (select roll from public.synpunkter where text = 'Från ledamoten i Ett') <> 'ledamot'
     or (select roll from public.synpunkter where text = 'Från revisorn i Två') <> 'revisor' then
    raise exception 'FEL: synpunkten sparades med rollen från en annan förening';
  end if;
  if exists (select 1 from public.attester where forening_id <> '20000000-0000-0000-0000-000000000d01' and person_id = '10000000-0000-0000-0000-0000000000d7') then
    raise exception 'FEL: det finns en attest av henne utanför Ett';
  end if;
  if (select count(*) from public.beslut where forening_id in ('20000000-0000-0000-0000-000000000d02', '20000000-0000-0000-0000-000000000d03')) <> 2 then
    raise exception 'FEL: besluten i Två och Tre ändrades';
  end if;
  if (select count(*) from public.revisorsfragor where forening_id = '20000000-0000-0000-0000-000000000d02') <> 1
     or exists (select 1 from public.revisorsfragor where forening_id in ('20000000-0000-0000-0000-000000000d01', '20000000-0000-0000-0000-000000000d03')) then
    raise exception 'FEL: revisorns fråga hamnade i fel förening';
  end if;
  raise notice 'ok 63: den som har uppdrag i flera föreningar läser alla, skriver bara där rollen tillåter, och inget pekar över till en annan förening';
end $$;

-- ---------------------------------------------------------------- 64. Inspelade möten: bara styrelsen, med samtycke, och förslaget ändrar inget av sig självt
-- Sara är sekreterare i Inspelningen, Rut är revisor där, och Otto är ordförande i Grannen.
reset role;
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000ee1'), ('00000000-0000-0000-0000-000000000ee2'), ('00000000-0000-0000-0000-000000000ee3');
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-000000000ee1', '00000000-0000-0000-0000-000000000ee1', 'Sara Sekreterare', 'hmac-ee1'),
  ('10000000-0000-0000-0000-000000000ee2', '00000000-0000-0000-0000-000000000ee2', 'Rut Granskare', 'hmac-ee2'),
  ('10000000-0000-0000-0000-000000000ee3', '00000000-0000-0000-0000-000000000ee3', 'Otto Granne', 'hmac-ee3');
insert into public.foreningar (id, namn, orgnr, typ, verifierad, betalar_sjalv) values
  ('20000000-0000-0000-0000-000000000ee1', 'Brf Inspelningen', '769600-3201', 'brf', now(), true),
  ('20000000-0000-0000-0000-000000000ee2', 'Brf Grannen', '769600-3202', 'brf', now(), true);
insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran) values
  ('20000000-0000-0000-0000-000000000ee1', '10000000-0000-0000-0000-000000000ee1', 'sekreterare', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000ee1', '10000000-0000-0000-0000-000000000ee2', 'revisor', false, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000ee2', '10000000-0000-0000-0000-000000000ee3', 'ordforande', true, pg_temp.idag() - 50);
create temp table insp (namn text primary key, id uuid);
grant all on insp to authenticated;
do $$
declare x uuid;
begin
  insert into public.moten (forening_id, typ, datum, dagordning, planerat_av) values ('20000000-0000-0000-0000-000000000ee1', 'styrelsemote', now(),
    '["Mötets öppnande", "Ekonomi", "Taket", "Mötets avslutande"]', '10000000-0000-0000-0000-000000000ee1') returning id into x;
  insert into insp values ('idag', x);
  insert into public.moten (forening_id, typ, datum, dagordning, planerat_av) values ('20000000-0000-0000-0000-000000000ee1', 'styrelsemote', now() + interval '9 days',
    '["Ekonomi"]', '10000000-0000-0000-0000-000000000ee1') returning id into x;
  insert into insp values ('sen', x);
  insert into public.moten (forening_id, typ, datum, dagordning, planerat_av) values ('20000000-0000-0000-0000-000000000ee2', 'styrelsemote', now(),
    '["Ekonomi"]', '10000000-0000-0000-0000-000000000ee3') returning id into x;
  insert into insp values ('granne', x);
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000ee1'; i uuid; m uuid := (select id from insp where namn = 'idag'); vag text; pr uuid; d uuid; filer text[];
begin
  -- Utan bekräftelse, för ett möte om nio dagar och för grannens möte blir det ingen inspelning.
  perform pg_temp.nekas(format('select public.starta_inspelning(%L, %L, false)', m, 'inspelning'), 'en inspelning startade utan att alla visste om det');
  perform pg_temp.nekas(format('select public.starta_inspelning(%L, %L, null)', m, 'inspelning'), 'en inspelning startade utan bekräftelse');
  perform pg_temp.nekas(format('select public.starta_inspelning(%L, %L, true)', (select id from insp where namn = 'sen'), 'inspelning'), 'ett möte om nio dagar spelades in');
  perform pg_temp.nekas(format('select public.starta_inspelning(%L, %L, true)', (select id from insp where namn = 'granne'), 'inspelning'), 'Sara spelade in grannens möte');
  perform pg_temp.nekas(format('select public.starta_inspelning(%L, %L, true)', m, 'video'), 'ett okänt sätt att spela in gick igenom');
  i := public.starta_inspelning(m, 'inspelning', true);
  insert into insp values ('inspelning', i);
  if (select samtycke from public.motesinspelningar where id = i) is null then raise exception 'FEL: bekräftelsen sparades inte'; end if;

  -- Ljudet måste ligga i inspelningens egen mapp, och finnas där.
  perform pg_temp.nekas(format('select public.lagg_till_inspelningsdel(%L, 1, %L, 0, 300)', i, f || '/annat/1.webm'), 'ljud utanför inspelningens mapp godtogs');
  perform pg_temp.nekas(format('select public.lagg_till_inspelningsdel(%L, 1, %L, 0, 300)', i, '20000000-0000-0000-0000-000000000ee2/' || i || '/1.webm'), 'ljud i grannens mapp godtogs');
  perform pg_temp.nekas(format('select public.lagg_till_inspelningsdel(%L, 1, %L, 0, 300)', i, f || '/' || i || '/../x.webm'), 'en sökväg med .. godtogs');
  perform pg_temp.nekas(format('select public.lagg_till_inspelningsdel(%L, 0, %L, 0, 300)', i, f || '/' || i || '/0.webm'), 'del 0 godtogs');
  perform pg_temp.nekas(format('select public.lagg_till_inspelningsdel(%L, 1, %L, 0, 0)', i, f || '/' || i || '/1.webm'), 'en del utan längd godtogs');
  if to_regclass('storage.objects') is not null then
    perform pg_temp.nekas(format('select public.lagg_till_inspelningsdel(%L, 1, %L, 0, 300)', i, f || '/' || i || '/1.webm'), 'en del vars ljud aldrig laddades upp godtogs');
  end if;
end $$;

-- Ljudet laddas upp. Lokalt finns ingen lagring, i den riktiga databasen läggs filerna in som de skulle ha laddats upp.
reset role;
do $$
declare f text := '20000000-0000-0000-0000-000000000ee1'; i uuid := (select id from insp where namn = 'inspelning');
begin
  if to_regclass('storage.objects') is not null then
    execute format('insert into storage.objects (bucket_id, name) values (%L, %L), (%L, %L)', 'inspelningar', f || '/' || i || '/1.webm', 'inspelningar', f || '/' || i || '/2.webm');
  end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000ee1'; i uuid := (select id from insp where namn = 'inspelning'); vag text; pr uuid; d uuid; n int;
begin
  perform public.lagg_till_inspelningsdel(i, 1, f || '/' || i || '/1.webm', 0, 300);
  perform public.lagg_till_inspelningsdel(i, 1, f || '/' || i || '/1.webm', 0, 300);
  perform pg_temp.nekas(format('select public.lagg_till_inspelningsdel(%L, 1, %L, 0, 300)', i, f || '/' || i || '/2.webm'), 'del 1 byttes mot en annan fil');
  -- Allt ljud har inte kommit fram: inspelningen kan inte avslutas med fel antal delar.
  perform pg_temp.nekas(format('select public.avsluta_inspelning(%L, 2)', i), 'inspelningen avslutades fast en del saknades');
  perform public.lagg_till_inspelningsdel(i, 2, f || '/' || i || '/2.webm', 300, 120);
  -- Förslag och dokument går inte före utskriften.
  perform pg_temp.nekas(format('select public.spara_protokollforslag(%L, %L)', i, '{"punkter":[{"rubrik":"Ekonomi","text":"x","beslut":[]}]}'), 'ett förslag sparades innan inspelningen var slut');
  perform public.avsluta_inspelning(i, 2);
  perform pg_temp.nekas(format('select public.lagg_till_inspelningsdel(%L, 3, %L, 420, 60)', i, f || '/' || i || '/3.webm'), 'en del lades till efter att inspelningen var slut');
  perform pg_temp.nekas(format('select public.spara_protokollforslag(%L, %L)', i, '{"punkter":[{"rubrik":"Ekonomi","text":"x","beslut":[]}]}'), 'ett förslag sparades innan allt var utskrivet');
  perform pg_temp.nekas(format('select public.spara_motesdokument(%L, %L, %L, %L)', i, 'utskrift', f || '/moten/u.pdf', 'Utskrift'), 'utskriften sparades innan allt var utskrivet');

  -- Utskriften sparas och ljudet släpps. Samma del en gång till gör ingenting.
  vag := public.spara_inspelningstext(i, 1, '[18.00] Ordföranden öppnade mötet. Vi beslutar att byta taket.');
  if vag <> f || '/' || i || '/1.webm' then raise exception 'FEL: var ljudet låg kom inte tillbaka (%)', vag; end if;
  if public.spara_inspelningstext(i, 1, 'Något annat') is not null then raise exception 'FEL: en utskriven del skrevs över'; end if;
  if (select filvag from public.inspelningsdelar where inspelning_id = i and nr = 1) is not null then raise exception 'FEL: ljudet släpptes inte'; end if;
  perform public.inspelningsdel_fel(i, 2, 'Tjänsten svarade inte');
  if (select status from public.inspelningsdelar where inspelning_id = i and nr = 2) <> 'fel'
     or (select filvag from public.inspelningsdelar where inspelning_id = i and nr = 2) is null then
    raise exception 'FEL: en del som inte gick att skriva ut tappade sitt ljud';
  end if;
  perform public.spara_inspelningstext(i, 2, '[18.05] Mötet avslutades.');

  -- Förslaget måste gå att använda som protokoll.
  perform pg_temp.nekas(format('select public.spara_protokollforslag(%L, %L)', i, '{"punkter":[]}'), 'ett tomt förslag sparades');
  perform pg_temp.nekas(format('select public.spara_protokollforslag(%L, %L)', i, '{"punkter":[{"rubrik":"","text":"x","beslut":[]}]}'), 'en punkt utan rubrik sparades');
  perform pg_temp.nekas(format('select public.spara_protokollforslag(%L, %L)', i, '{"punkter":[{"rubrik":"Taket","text":"x","beslut":[{"text":"x"}]}]}'), 'ett beslut utan text sparades');
  perform public.spara_protokollforslag(i, '{"punkter":[{"rubrik":"Mötets öppnande","text":"Ordföranden öppnade mötet.","beslut":[]},{"rubrik":"Taket","text":"Styrelsen diskuterade taket.","beslut":[{"text":"Styrelsen beslutade att byta taket."}]}],"oklart":["Vem som justerar"]}');

  -- Förslaget har inte ändrat något protokoll.
  if exists (select 1 from public.protokoll where mote_id = (select id from insp where namn = 'idag')) then raise exception 'FEL: förslaget skapade ett protokoll av sig självt'; end if;

  -- Sekreteraren skriver egen text i protokollet. Då byts den bara mot förslaget om hon säger det.
  pr := public.protokoll_for_mote((select id from insp where namn = 'idag'));
  perform public.spara_protokoll(f, pr, pg_temp.idag(), 'Lokalen', jsonb_build_object('narvarande', jsonb_build_array('10000000-0000-0000-0000-000000000ee1'),
    'punkter', jsonb_build_array(jsonb_build_object('rubrik', 'Ekonomi', 'text', 'Kassören redogjorde för ekonomin.', 'beslut', '[]'::jsonb))));
  perform pg_temp.nekas(format('select public.anvand_protokollforslag(%L, false)', i), 'förslaget skrev över sekreterarens egen text');
  if public.anvand_protokollforslag(i, true) <> pr then raise exception 'FEL: förslaget hamnade i ett annat protokoll'; end if;
  if not (select ai_utkast from public.protokoll where id = pr) then raise exception 'FEL: protokollet märktes inte som ett AI-förslag'; end if;
  if jsonb_array_length((select innehall -> 'punkter' from public.protokoll where id = pr)) <> 2
     or (select innehall -> 'punkter' -> 1 -> 'beslut' -> 0 ->> 'text' from public.protokoll where id = pr) <> 'Styrelsen beslutade att byta taket.' then
    raise exception 'FEL: förslagets punkter kom inte in i protokollet';
  end if;
  if (select innehall -> 'narvarande' from public.protokoll where id = pr) <> '["10000000-0000-0000-0000-000000000ee1"]'::jsonb then
    raise exception 'FEL: förslaget ändrade vilka som var med';
  end if;

  -- Ett förslag som ingen har rört får bytas utan fråga. Har någon sparat sedan dess är texten styrelsens.
  if public.anvand_protokollforslag(i, false) <> pr then raise exception 'FEL: ett orört förslag gick inte att byta'; end if;
  -- Den som har läst in en äldre version skriver inte över den andras text.
  begin
    perform public.spara_protokollutkast(f, pr, pg_temp.idag(), 'Lokalen', '{"punkter":[{"rubrik":"Ekonomi","text":"Gammal text","beslut":[]}]}', now() - interval '1 minute');
    raise exception 'FEL: en äldre version skrev över utkastet';
  exception when sqlstate 'PT409' then null; end;
  begin
    perform public.spara_protokollutkast(f, pr, pg_temp.idag(), 'Lokalen', '{"punkter":[{"rubrik":"Ekonomi","text":"Gammal text","beslut":[]}]}', null);
    raise exception 'FEL: utkastet skrevs över utan att säga vilken version';
  exception when sqlstate 'PT409' then null; end;
  if public.spara_protokollutkast(f, pr, pg_temp.idag(), 'Lokalen', (select innehall from public.protokoll where id = pr), (select andrad from public.protokoll where id = pr)) ->> 'id' <> pr::text then
    raise exception 'FEL: utkastet sparades inte med rätt version';
  end if;

  -- Utskriften och förslaget blir dokument i föreningens mapp, en gång var.
  perform pg_temp.nekas(format('select public.spara_motesdokument(%L, %L, %L, %L)', i, 'utskrift', '20000000-0000-0000-0000-000000000ee2/moten/u.pdf', 'Utskrift'), 'utskriften sparades i grannens mapp');
  perform pg_temp.nekas(format('select public.spara_motesdokument(%L, %L, %L, %L)', i, 'utskrift', f || '/moten/u.exe', 'Utskrift'), 'en fil som inte är pdf sparades');
  perform pg_temp.nekas(format('select public.spara_motesdokument(%L, %L, %L, %L)', i, 'annat', f || '/moten/u.pdf', 'Utskrift'), 'ett okänt slags dokument sparades');
  d := public.spara_motesdokument(i, 'utskrift', f || '/moten/utskrift.pdf', 'Utskrift av styrelsemötet');
  if public.spara_motesdokument(i, 'utskrift', f || '/moten/utskrift2.pdf', 'Utskrift av styrelsemötet') <> d then raise exception 'FEL: utskriften sparades två gånger'; end if;
  perform public.spara_motesdokument(i, 'forslag', f || '/moten/forslag.pdf', 'Förslag till protokoll, skrivet av AI');
  if (select count(*) from public.dokument where forening_id = f and typ in ('motesutskrift', 'protokollforslag')) <> 2 then raise exception 'FEL: dokumenten sparades inte'; end if;
  if (select utskrift_dokument from public.motesinspelningar where id = i) <> d then raise exception 'FEL: utskriften kopplades inte till inspelningen'; end if;

  -- Ingen kan skriva i tabellerna direkt.
  perform pg_temp.nekas(format('update public.inspelningsdelar set text = %L where inspelning_id = %L', 'ändrat', i), 'utskriften ändrades direkt i tabellen');
  perform pg_temp.nekas(format('insert into public.motesinspelningar (forening_id, mote_id, satt, samtycke) values (%L, %L, %L, now())', f, (select id from insp where namn = 'idag'), 'inspelning'), 'en inspelning lades in direkt i tabellen');
  begin
    update public.motesinspelningar set forslag = null where id = i;
    raise exception 'FEL: förslaget ändrades direkt i tabellen';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Revisorn och grannen ser ingenting och kan inte göra något.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee2"}', true) \g /dev/null
do $$
declare i uuid := (select id from insp where namn = 'inspelning');
begin
  if exists (select 1 from public.motesinspelningar) or exists (select 1 from public.inspelningsdelar) then raise exception 'FEL: revisorn läste inspelningarna'; end if;
  perform pg_temp.nekas(format('select public.starta_inspelning(%L, %L, true)', (select id from insp where namn = 'idag'), 'inspelning'), 'revisorn startade en inspelning');
  perform pg_temp.nekas(format('select public.spara_inspelningstext(%L, 1, %L)', i, 'Revisorn skrev'), 'revisorn skrev i utskriften');
  perform pg_temp.nekas(format('select public.ta_bort_inspelning(%L)', i), 'revisorn tog bort inspelningen');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee3"}', true) \g /dev/null
do $$
declare i uuid := (select id from insp where namn = 'inspelning');
begin
  if exists (select 1 from public.motesinspelningar) or exists (select 1 from public.inspelningsdelar) then raise exception 'FEL: grannen läste inspelningarna'; end if;
  perform pg_temp.nekas(format('select public.anvand_protokollforslag(%L, true)', i), 'grannen använde förslaget');
  perform pg_temp.nekas(format('select public.spara_motesdokument(%L, %L, %L, %L)', i, 'forslag', '20000000-0000-0000-0000-000000000ee2/moten/x.pdf', 'X'), 'grannen sparade ett dokument från inspelningen');
end $$;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.motesinspelningar) then raise exception 'FEL: den som inte är inloggad läste inspelningarna'; end if;
end $$;

-- Sekreteraren tar bort inspelningen. Dokumenten ligger kvar.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$
declare i uuid := (select id from insp where namn = 'inspelning');
begin
  perform public.ta_bort_inspelning(i);
  if exists (select 1 from public.motesinspelningar where id = i) or exists (select 1 from public.inspelningsdelar where inspelning_id = i) then
    raise exception 'FEL: inspelningen togs inte bort';
  end if;
  if (select count(*) from public.dokument where forening_id = '20000000-0000-0000-0000-000000000ee1' and typ in ('motesutskrift', 'protokollforslag')) <> 2 then
    raise exception 'FEL: dokumenten försvann med inspelningen';
  end if;
  raise notice 'ok 64: bara styrelsen spelar in, med bekräftelse, ljudet släpps när det är utskrivet, och förslaget ändrar protokollet först när någon väljer det';
end $$;

-- ---------------------------------------------------------------- 65. Inspelade möten runt om: bara styrelsen läser utskriften, kallelsen och påminnelserna
-- Fortsätter i Brf Inspelningen från 64. Utskriften och förslaget finns kvar som dokument.
reset role;
insert into public.dokument (forening_id, filvag, typ, titel, datum)
  values ('20000000-0000-0000-0000-000000000ee1', '20000000-0000-0000-0000-000000000ee1/vanligt.pdf', 'ovrigt', 'Vanligt dokument', pg_temp.idag());
do $$
declare f text := '20000000-0000-0000-0000-000000000ee1';
begin
  if to_regclass('storage.objects') is not null then
    execute format('insert into storage.objects (bucket_id, name) values (%L, %L), (%L, %L), (%L, %L)',
      'dokument', f || '/moten/utskrift.pdf', 'dokument', f || '/moten/forslag.pdf', 'dokument', f || '/vanligt.pdf');
  end if;
end $$;
-- Ett förslag som någon ska använda, och ett möte som ska spelas in.
do $$
declare x uuid;
begin
  insert into public.motesinspelningar (forening_id, mote_id, satt, samtycke, avslutad, antal_delar, forslag, forslag_tid)
  values ('20000000-0000-0000-0000-000000000ee1', (select id from insp where namn = 'idag'), 'uppladdad', now(), now(), 0,
          '{"punkter":[{"rubrik":"Taket","text":"Styrelsen diskuterade taket.","beslut":[]}],"oklart":[]}', now())
  returning id into x;
  insert into insp values ('forslag', x);
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee2"}', true) \g /dev/null
do $$
declare f text := '20000000-0000-0000-0000-000000000ee1';
begin
  -- Revisorn läser föreningens vanliga dokument, men inte utskriften eller förslaget.
  if not exists (select 1 from public.dokument where titel = 'Vanligt dokument') then raise exception 'FEL: revisorn läste inte föreningens vanliga dokument'; end if;
  if exists (select 1 from public.dokument where typ in ('motesutskrift', 'protokollforslag')) then raise exception 'FEL: revisorn läste utskriften av styrelsemötet'; end if;
  if to_regclass('storage.objects') is not null then
    if exists (select 1 from storage.objects where bucket_id = 'dokument' and name like f || '/moten/%') then raise exception 'FEL: revisorn läste filen med utskriften'; end if;
    if not exists (select 1 from storage.objects where bucket_id = 'dokument' and name = f || '/vanligt.pdf') then raise exception 'FEL: revisorn läste inte en vanlig fil'; end if;
  end if;
  if exists (select 1 from public.motesdokument_att_ta_bort(f::uuid)) then raise exception 'FEL: revisorn fick förslag på dokument att ta bort'; end if;
  perform pg_temp.nekas(format('select public.planera_mote(%L, null, pg_temp.idag() + 3, %L, %L, %L, true)', f, '18:00', 'Lokalen', '["Ekonomi"]'), 'revisorn bestämde ett möte');
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$
declare f text := '20000000-0000-0000-0000-000000000ee1'; m uuid; pr uuid;
begin
  -- Styrelsen läser fortfarande båda.
  if (select count(*) from public.dokument where typ in ('motesutskrift', 'protokollforslag')) <> 2 then raise exception 'FEL: sekreteraren läste inte utskriften och förslaget'; end if;
  if to_regclass('storage.objects') is not null then
    if (select count(*) from storage.objects where bucket_id = 'dokument' and name like f || '/moten/%') <> 2 then raise exception 'FEL: sekreteraren läste inte filerna'; end if;
  end if;
  -- Filen följer dokumentet, och en fil i mötesmappen utan dokument räknas som styrelsens.
  if not public.styrelsens_fil(f || '/moten/utskrift.pdf') or public.styrelsens_fil(f || '/vanligt.pdf') or not public.styrelsens_fil(f || '/moten/ny.pdf') then
    raise exception 'FEL: Styrsam visste inte vilka filer som är styrelsens';
  end if;

  -- Mötet märks som inspelat när det bestäms. Utan valet behåller mötet det som gällde.
  m := public.planera_mote(f::uuid, null, pg_temp.idag() + 3, '18:00', 'Lokalen', '["Ekonomi"]', true);
  if not (select spelas_in from public.moten where id = m) then raise exception 'FEL: mötet märktes inte som inspelat'; end if;
  perform public.planera_mote(f::uuid, m, pg_temp.idag() + 4, '18:00', 'Lokalen', '["Ekonomi"]');
  if not (select spelas_in from public.moten where id = m) then raise exception 'FEL: märkningen försvann när mötet ändrades'; end if;
  perform public.planera_mote(f::uuid, m, pg_temp.idag() + 4, '18:00', 'Lokalen', '["Ekonomi"]', false);
  if (select spelas_in from public.moten where id = m) then raise exception 'FEL: märkningen gick inte att ta bort'; end if;
  if (select spelas_in from public.moten where id = public.planera_mote(f::uuid, null, pg_temp.idag() + 5, '18:00', '', '["Ekonomi"]')) then
    raise exception 'FEL: ett nytt möte märktes som inspelat utan att någon valde det';
  end if;

  -- Styrsam vet när förslaget har använts.
  perform public.anvand_protokollforslag((select id from insp where namn = 'forslag'), true);
  if (select anvant from public.motesinspelningar where id = (select id from insp where namn = 'forslag')) is null then raise exception 'FEL: Styrsam visste inte att förslaget användes'; end if;

  -- Innan protokollet är justerat föreslås inget att ta bort.
  if exists (select 1 from public.motesdokument_att_ta_bort(f::uuid)) then raise exception 'FEL: dokument föreslogs innan protokollet var justerat'; end if;
end $$;

-- Protokollet blir klart men är inte underskrivet: inget föreslås än.
reset role;
update public.protokoll set status = 'for_justering' where mote_id = (select id from insp where namn = 'idag');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.motesdokument_att_ta_bort('20000000-0000-0000-0000-000000000ee1')) then raise exception 'FEL: dokument föreslogs innan protokollet var underskrivet'; end if;
end $$;
-- Det underskrivna protokollet kopplas. Då räknas protokollet som justerat.
reset role;
insert into public.dokument (id, forening_id, filvag, typ, titel, datum) values ('30000000-0000-0000-0000-000000000ee9',
  '20000000-0000-0000-0000-000000000ee1', '20000000-0000-0000-0000-000000000ee1/underskrivet.pdf', 'protokoll', 'Underskrivet', pg_temp.idag());
update public.protokoll set underskrivet = '30000000-0000-0000-0000-000000000ee9' where mote_id = (select id from insp where namn = 'idag');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000ee1'; d uuid;
begin
  if (select count(*) from public.motesdokument_att_ta_bort(f)) <> 2 then raise exception 'FEL: utskriften och förslaget föreslogs inte när protokollet var justerat'; end if;
  -- Ingenting är borttaget av sig självt. Sekreteraren lägger utskriften i papperskorgen.
  if (select count(*) from public.dokument where typ in ('motesutskrift', 'protokollforslag') and borttagen is null) <> 2 then raise exception 'FEL: något togs bort av sig självt'; end if;
  d := (select id from public.dokument where typ = 'motesutskrift');
  perform public.kasta_dokument(d);
  if (select count(*) from public.motesdokument_att_ta_bort(f)) <> 1 then raise exception 'FEL: ett dokument i papperskorgen föreslogs igen'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee3"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.motesdokument_att_ta_bort('20000000-0000-0000-0000-000000000ee1')) then raise exception 'FEL: grannen fick förslag på dokument att ta bort'; end if;
  raise notice 'ok 65: bara styrelsen läser utskriften och förslaget, kallelsen kan säga att mötet spelas in, och styrelsen väljer själv när de tas bort';
end $$;

-- ---------------------------------------------------------------- 66. Ett utkast till protokoll läses bara av styrelsen
reset role;
insert into public.protokoll (forening_id, mote_id, text, status)
  values ('20000000-0000-0000-0000-000000000ee1', (select id from insp where namn = 'idag'), 'Utkast med förslaget', 'utkast');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee2"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.protokoll where status = 'utkast') then raise exception 'FEL: revisorn läste ett utkast till protokoll'; end if;
  if not exists (select 1 from public.protokoll where status <> 'utkast') then raise exception 'FEL: revisorn läste inte protokollet för justering'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$
begin
  if not exists (select 1 from public.protokoll where status = 'utkast') then raise exception 'FEL: sekreteraren läste inte utkastet'; end if;
  raise notice 'ok 66: bara styrelsen läser ett utkast till protokoll';
end $$;

-- ---------------------------------------------------------------- 67. Medlemmen följer sitt ärende med en egen länk
-- Ella är ordförande i Brf Storgården (900 lägenheter). Otto i Brf Grannen ska aldrig se något härifrån.
reset role;
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000ff1');
insert into public.personer (id, auth_user_id, namn, personnummer_hash) values
  ('10000000-0000-0000-0000-000000000ff1', '00000000-0000-0000-0000-000000000ff1', 'Ella Ordförande', 'hmac-ff1');
insert into public.foreningar (id, namn, orgnr, typ, verifierad, betalar_sjalv, jour_telefon) values
  ('20000000-0000-0000-0000-000000000ff1', 'Brf Storgården', '769600-3301', 'brf', now(), true, '08-000 00 00');
insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran) values
  ('20000000-0000-0000-0000-000000000ff1', '10000000-0000-0000-0000-000000000ff1', 'ordforande', true, pg_temp.idag() - 50);
insert into public.abonnemang (forening_id, hushall) values ('20000000-0000-0000-0000-000000000ff1', 900)
  on conflict (forening_id) do update set hushall = 900;
create temp table folj (namn text primary key, varde text);
grant all on folj to anon, authenticated;
insert into folj select 'formular', formular_nyckel from public.foreningar where id = '20000000-0000-0000-0000-000000000ff1';

do $$
begin
  if public.formular_tak('20000000-0000-0000-0000-000000000ff1') <> 180 then raise exception 'FEL: en förening med 900 lägenheter tar inte emot 180 ärenden i timmen'; end if;
  if public.formular_tak('20000000-0000-0000-0000-00000000000a') <> 40 then raise exception 'FEL: en liten förening har inte golvet 40'; end if;
end $$;

-- Medlemmen skickar två ärenden utan att vara inloggad: en störning med mejl, och en fråga utan.
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare k text := (select varde from folj where namn = 'formular'); r record;
begin
  select * into r from public.skicka_arende(k, '1203', 'Lars Berg', 'storning', 'Det spelas hög musik på nätterna', 'lars@exempel.se', true);
  if r.lank !~ '^[0-9a-f]{64}$' or r.kod !~ '^[0-9A-F]{6}$' then raise exception 'FEL: ärendet fick ingen riktig länk eller kod: % %', r.kod, r.lank; end if;
  insert into folj values ('lars', r.lank), ('lars_kod', r.kod);
  select * into r from public.skicka_arende(k, '0907', 'Maja Ek', 'fraga', 'När byts fönstren?', '070-111 11 11', true);
  insert into folj values ('maja', r.lank);
  -- Den gamla vägen in fungerar fortfarande.
  if public.lamna_arende(k, '1101', 'Per', 'felanmalan', 'Lampan i trappan är trasig') !~ '^[0-9A-F]{6}$' then raise exception 'FEL: den gamla vägen in slutade fungera'; end if;
  begin
    perform public.skicka_arende(k, '1203', 'Lars', 'reklam', 'Köp', null, false);
    raise exception 'FEL: en okänd kategori togs emot';
  exception when sqlstate '22023' then null;
  end;
end $$;

do $$
declare j jsonb := public.mitt_arende((select varde from folj where namn = 'lars'));
begin
  if j->>'kod' <> (select varde from folj where namn = 'lars_kod') or j->>'forening' <> 'Brf Storgården' or j->>'status' <> 'nytt'
     or j->>'kategori' <> 'storning' or j->>'epost' <> 'lars@exempel.se' or jsonb_array_length(j->'meddelanden') <> 0 then
    raise exception 'FEL: medlemmen ser fel om sitt ärende: %', j;
  end if;
  if j::text ~* 'Ella Ordförande|10000000-' then raise exception 'FEL: medlemmen ser namn eller id från styrelsen'; end if;
  if (public.mitt_arende((select varde from folj where namn = 'maja'))->>'epost') is not null then
    raise exception 'FEL: ett telefonnummer blev en mejladress';
  end if;
  perform pg_temp.nekas($q$select public.mitt_arende(repeat('a', 64))$q$, 'en påhittad länk visade ett ärende');
  perform pg_temp.nekas($q$select public.mitt_arende('inte en länk')$q$, 'en trasig länk visade ett ärende');
  perform pg_temp.nekas($q$select public.mitt_arende(upper($q$ || quote_literal((select varde from folj where namn = 'lars')) || $q$))$q$, 'en ändrad länk visade ett ärende');
  -- Den som inte är inloggad läser inget direkt i tabellerna och når inte hjälpfunktionerna.
  perform pg_temp.nekas('select count(*) from public.arende_meddelanden', 'den som inte är inloggad läste meddelanden');
  perform pg_temp.nekas('select count(*) from public.arende_lankar', 'den som inte är inloggad läste länkarna');
  perform pg_temp.nekas($q$select public.arende_for_lank(repeat('a', 64))$q$, 'den som inte är inloggad nådde arende_for_lank');
  perform pg_temp.nekas($q$select public.arende_mejl(gen_random_uuid(), 'x', 'klart')$q$, 'den som inte är inloggad nådde arende_mejl');
  perform pg_temp.nekas($q$select public.skriv_till_medlem(gen_random_uuid(), 'Hej')$q$, 'den som inte är inloggad skrev som styrelsen');
end $$;

-- Medlemmen skriver, byter mejl och stänger av mejlen.
do $$
declare l text := (select varde from folj where namn = 'lars');
begin
  perform public.skriv_till_styrelsen(l, 'Det hände igen i natt, mellan ett och tre.');
  begin
    perform public.skriv_till_styrelsen(l, '   ');
    raise exception 'FEL: ett tomt meddelande togs emot';
  exception when sqlstate '22023' then null;
  end;
  if public.andra_arendemejl(l, 'Lars.Berg@Exempel.se') <> 'lars.berg@exempel.se' then raise exception 'FEL: mejladressen byttes inte'; end if;
  begin
    perform public.andra_arendemejl(l, 'lars@');
    raise exception 'FEL: en halv mejladress togs emot';
  exception when sqlstate '22023' then null;
  end;
  if public.andra_arendemejl(l, '') is not null then raise exception 'FEL: mejlen stängdes inte av'; end if;
  if jsonb_array_length(public.mitt_arende(l)->'meddelanden') <> 1 then raise exception 'FEL: medlemmens meddelande syns inte'; end if;
end $$;

-- Styrelsen ser ärendet som väntande, läser tråden och skriver tillbaka.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ff1"}', true) \g /dev/null
do $$
declare a uuid; m uuid; n int;
begin
  select id into a from public.arenden where kategori = 'storning' and forening_id = '20000000-0000-0000-0000-000000000ff1';
  select id into m from public.arenden where kategori = 'fraga' and forening_id = '20000000-0000-0000-0000-000000000ff1';
  insert into folj values ('lars_id', a), ('maja_id', m);
  if not (select vantar_pa_svar from public.arenden where id = a) then raise exception 'FEL: ärendet väntar inte på svar'; end if;
  select count(*) into n from public.arendemeddelanden(array[a]);
  if n <> 1 then raise exception 'FEL: styrelsen ser % meddelanden, väntat 1', n; end if;
  perform public.skriv_till_medlem(a, 'Tack. Vi pratar med grannen och hör av oss inom en vecka.');
  if (select status from public.arenden where id = a) <> 'pagar' or (select vantar_pa_svar from public.arenden where id = a)
     or (select svar_via from public.arenden where id = a) <> 'styrsam' or (select besvarad from public.arenden where id = a) is null then
    raise exception 'FEL: ärendet ändrades inte rätt när styrelsen skrev';
  end if;
  if (select person_id from public.arende_meddelanden where arende_id = a and fran = 'styrelsen') <> '10000000-0000-0000-0000-000000000ff1' then
    raise exception 'FEL: det sparades inte vem i styrelsen som skrev';
  end if;
  perform pg_temp.nekas(format('select public.skriv_till_medlem(%L, %L)', a, ' '), 'styrelsen skickade ett tomt meddelande');
  perform pg_temp.nekas(format('insert into public.arende_meddelanden (forening_id, arende_id, fran, text) values (%L, %L, %L, %L)',
    '20000000-0000-0000-0000-000000000ff1', a, 'styrelsen', 'Direkt i tabellen'), 'ett meddelande lades in direkt i tabellen');
  -- Medlemmen skriver igen, så väntar ärendet på nytt.
  perform set_config('role', 'anon', true);
  perform public.skriv_till_styrelsen((select varde from folj where namn = 'lars'), 'Tack för svaret.');
  perform set_config('role', 'authenticated', true);
  if not (select vantar_pa_svar from public.arenden where id = a) then raise exception 'FEL: ärendet väntar inte igen när medlemmen skrev'; end if;
  -- Ett svar på gammalt sätt räknas också.
  perform public.svara_arende(m, 'Fönstren byts i maj.', 'epost');
  if (select vantar_pa_svar from public.arenden where id = m) then raise exception 'FEL: ett svar med e-post tog inte bort väntandet'; end if;
end $$;

-- Medlemmen ser styrelsens svar men inte namnet, och ser svaret som gick med e-post.
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare j jsonb := public.mitt_arende((select varde from folj where namn = 'lars'));
begin
  if jsonb_array_length(j->'meddelanden') <> 3 or j->'meddelanden'->1->>'fran' <> 'styrelsen' or j->>'status' <> 'pagar' then
    raise exception 'FEL: medlemmen ser inte tråden rätt: %', j;
  end if;
  if j::text ~* 'Ella Ordförande|10000000-' then raise exception 'FEL: medlemmen ser vem i styrelsen som skrev'; end if;
  j := public.mitt_arende((select varde from folj where namn = 'maja'));
  if j->'tidigt_svar'->>'text' <> 'Fönstren byts i maj.' then raise exception 'FEL: svaret med e-post syns inte för medlemmen'; end if;
end $$;

-- Grannen ser inget av det här och kan inte skriva.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee3"}', true) \g /dev/null
do $$
declare a uuid := (select varde from folj where namn = 'lars_id');
begin
  if exists (select 1 from public.arende_meddelanden) then raise exception 'FEL: grannen läste meddelanden i en annan förening'; end if;
  if exists (select 1 from public.arendemeddelanden(array[a])) then raise exception 'FEL: grannen läste tråden genom funktionen'; end if;
  perform pg_temp.nekas(format('select public.skriv_till_medlem(%L, %L)', a, 'Hej från grannen'), 'grannen skrev till en medlem i en annan förening');
  perform pg_temp.nekas(format('select public.ny_medlemslank(%L)', a), 'grannen gav medlemmen en ny länk');
end $$;

-- Styrelsen ger medlemmen en ny länk. Den gamla slutar fungera. Sedan avslutas ärendet.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ff1"}', true) \g /dev/null
do $$
declare a uuid := (select varde from folj where namn = 'lars_id'); ny text;
begin
  ny := public.ny_medlemslank(a);
  if ny !~ '^[0-9a-f]{64}$' or ny = (select varde from folj where namn = 'lars') then raise exception 'FEL: ingen ny länk'; end if;
  insert into folj values ('lars_ny', ny) on conflict (namn) do update set varde = ny;
  update public.arenden set status = 'klart' where id = a;
  if (select vantar_pa_svar from public.arenden where id = a) then raise exception 'FEL: ett avslutat ärende väntar fortfarande'; end if;
  perform pg_temp.nekas(format('select public.skriv_till_medlem(%L, %L)', a, 'Ett till'), 'styrelsen skrev i ett avslutat ärende');
end $$;
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
begin
  perform pg_temp.nekas(format('select public.mitt_arende(%L)', (select varde from folj where namn = 'lars')), 'den gamla länken fungerade efter bytet');
  if public.mitt_arende((select varde from folj where namn = 'lars_ny'))->>'status' <> 'klart' then raise exception 'FEL: den nya länken visar inte att ärendet är klart'; end if;
  perform pg_temp.nekas(format('select public.skriv_till_styrelsen(%L, %L)', (select varde from folj where namn = 'lars_ny'), 'En sak till'), 'medlemmen skrev i ett avslutat ärende');
end $$;

-- Gränserna: 20 meddelanden om dagen i ett ärende, och formuläret tar emot fler i en stor förening.
reset role;
do $$
declare k text := (select varde from folj where namn = 'formular'); l text := (select varde from folj where namn = 'maja'); i int; n int;
begin
  for i in 1..20 loop perform public.skriv_till_styrelsen(l, 'Meddelande ' || i); end loop;
  begin
    perform public.skriv_till_styrelsen(l, 'Ett för mycket');
    raise exception 'FEL: medlemmen kunde skriva mer än 20 meddelanden om dagen';
  exception when sqlstate '54000' then null;
  end;
  select count(*) into n from public.arenden where forening_id = '20000000-0000-0000-0000-000000000ff1' and kanal = 'formular';
  for i in n + 1..180 loop perform public.skicka_arende(k, 'L' || i, 'Robot', 'ovrigt', 'Meddelande ' || i); end loop;
  begin
    perform public.skicka_arende(k, '9999', 'Robot', 'ovrigt', 'Ett för mycket');
    raise exception 'FEL: formuläret tog emot mer än 180 i timmen';
  exception when sqlstate '54000' then null;
  end;
  -- Utan nyckel till e-posttjänsten skickas inget mejl, och inget går sönder.
  if public.arende_mejl((select id from public.arenden where kategori = 'storning' and forening_id = '20000000-0000-0000-0000-000000000ff1'), repeat('a', 64), 'klart') then
    raise exception 'FEL: ett mejl räknades som skickat utan e-posttjänst';
  end if;
  if (select count(*) from public.veckobrev_rader() v) is null then raise exception 'FEL: veckobrevet gick inte att läsa'; end if;
  raise notice 'ok 67: medlemmen följer sitt ärende med en egen länk, skriver med styrelsen, ser inga namn, och en förening med 900 lägenheter får plats';
end $$;


-- ---------------------------------------------------------------- 68. Från styrelsen: nyheter, dokument och mejl till de boende
-- Ella är ordförande i Brf Storgården. De boende läser utan konto. Otto i en annan förening ser inget.
reset role;
insert into public.dokument (id, forening_id, filvag, typ, titel, datum) values
  ('30000000-0000-0000-0000-000000000ff1', '20000000-0000-0000-0000-000000000ff1', '20000000-0000-0000-0000-000000000ff1/stadgar.pdf', 'stadgar', 'Stadgar', pg_temp.idag()),
  ('30000000-0000-0000-0000-000000000ff2', '20000000-0000-0000-0000-000000000ff1', '20000000-0000-0000-0000-000000000ff1/ansokan.pdf', 'ansokan', 'Ansökan från 1203', pg_temp.idag()),
  ('30000000-0000-0000-0000-000000000ff3', '20000000-0000-0000-0000-000000000ff1', '20000000-0000-0000-0000-000000000ff1/protokoll.pdf', 'protokoll', 'Styrelseprotokoll', pg_temp.idag());
insert into public.nyheter (forening_id, rubrik, text, visas_till)
  values ('20000000-0000-0000-0000-000000000ff1', 'Julgransinsamling', 'Ställ granen vid soprummet.', pg_temp.idag() - 1);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ff1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000ff1'; j jsonb; n public.nyheter;
begin
  j := public.publicera_nyhet(f, '  Vattnet stängs av på tisdag  ', E'Mellan 9 och 12 är vattnet avstängt i hus B.\nSpara gärna vatten i en kanna.', null, false);
  select * into n from public.nyheter where id = (j->>'id')::uuid;
  if n.rubrik <> 'Vattnet stängs av på tisdag' or n.av <> '10000000-0000-0000-0000-000000000ff1' or n.mejlad is not null then
    raise exception 'FEL: nyheten sparades fel: %', to_jsonb(n);
  end if;
  insert into folj values ('nyhet', n.id::text);
  perform pg_temp.nekas(format('select public.publicera_nyhet(%L, %L, %L, %L, false)', f, 'Gammal', 'Text', pg_temp.idag() - 1), 'en nyhet som redan slutat visas lades ut');
  perform pg_temp.nekas(format('select public.publicera_nyhet(%L, %L, %L)', f, 'X', 'Text'), 'en rubrik på ett tecken togs emot');
  -- Styrelsen rättar texten. Vem som skrev och när står kvar.
  update public.nyheter set text = 'Mellan 9 och 13 är vattnet avstängt i hus B.' where id = n.id;
  select * into n from public.nyheter where id = n.id;
  if n.andrad is null or n.av is null then raise exception 'FEL: en rättad nyhet märktes inte som ändrad'; end if;
  perform pg_temp.nekas(format('update public.nyheter set av = null, publicerad = now() - interval %L where id = %L', '9 days', n.id), 'styrelsen ändrade vem som skrev eller när');
  perform pg_temp.nekas(format('update public.nyheter set mejlad = now() where id = %L', n.id), 'styrelsen märkte en nyhet som mejlad utan att mejla');
  -- Dokument för de boende. En ansökan kan aldrig visas.
  update public.dokument set for_boende = true where id = '30000000-0000-0000-0000-000000000ff1';
  begin
    update public.dokument set for_boende = true where id = '30000000-0000-0000-0000-000000000ff2';
    raise exception 'FEL: en ansökan med personuppgifter visades för de boende';
  exception when check_violation then null;
  end;
  if public.nyhetsmejl_antal(f) <> 0 then raise exception 'FEL: någon fick mejl innan någon bett om det'; end if;
end $$;

-- En boende öppnar sidan utan att vara inloggad.
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare k text := (select varde from folj where namn = 'formular'); j jsonb;
begin
  j := public.boendesidan(k);
  if j->>'forening' <> 'Brf Storgården' or j->>'jour' <> '08-000 00 00' then raise exception 'FEL: sidan visar fel förening: %', j; end if;
  if jsonb_array_length(j->'nyheter') <> 1 or j->'nyheter'->0->>'rubrik' <> 'Vattnet stängs av på tisdag' then
    raise exception 'FEL: sidan visar fel nyheter, eller en som slutat visas: %', j->'nyheter';
  end if;
  if jsonb_array_length(j->'dokument') <> 1 or j->'dokument'->0->>'titel' <> 'Stadgar' then raise exception 'FEL: sidan visar fel dokument: %', j->'dokument'; end if;
  if j::text ~ 'Ella Ordförande|10000000-' then raise exception 'FEL: sidan visar vem i styrelsen som skrev'; end if;
  perform pg_temp.nekas($q$select public.boendesidan('inte en nyckel')$q$, 'en trasig länk visade en sida');
  perform pg_temp.nekas($q$select public.boendesidan(repeat('a', 32))$q$, 'en påhittad länk visade en sida');
  if not public.boendefil('20000000-0000-0000-0000-000000000ff1/stadgar.pdf') then raise exception 'FEL: stadgarna gick inte att hämta'; end if;
  if public.boendefil('20000000-0000-0000-0000-000000000ff1/protokoll.pdf') or public.boendefil('20000000-0000-0000-0000-000000000ff1/ansokan.pdf') then
    raise exception 'FEL: ett dokument som inte visas för de boende gick att hämta';
  end if;
  perform pg_temp.nekas('select count(*) from public.nyheter', 'den som inte är inloggad läste nyheterna direkt');
  perform pg_temp.nekas('select count(*) from public.nyhetsmejl', 'den som inte är inloggad läste adresserna');
  perform pg_temp.nekas('select count(*) from public.lank_hemlighet', 'den som inte är inloggad läste hemligheten');
  perform pg_temp.nekas($q$select public.nyhetsnyckel(gen_random_uuid())$q$, 'den som inte är inloggad räknade fram en länk');
  perform pg_temp.nekas($q$select public.publicera_nyhet('20000000-0000-0000-0000-000000000ff1', 'Hej', 'Text')$q$, 'den som inte är inloggad lade ut en nyhet');
  -- Den boende vill ha mejl. Samma svar oavsett om adressen redan finns.
  perform public.prenumerera_nyheter(k, ' Anna.Lind@Exempel.se ');
  perform public.prenumerera_nyheter(k, 'anna.lind@exempel.se');
  perform pg_temp.nekas(format('select public.prenumerera_nyheter(%L, %L)', k, 'anna@'), 'en halv adress togs emot');
end $$;

reset role;
do $$
declare n public.nyhetsmejl;
begin
  if (select count(*) from public.nyhetsmejl where forening_id = '20000000-0000-0000-0000-000000000ff1') <> 1 then raise exception 'FEL: samma adress sparades två gånger'; end if;
  select * into n from public.nyhetsmejl where epost = 'anna.lind@exempel.se';
  if n.bekraftad is not null or n.lank_hash <> sha256(convert_to(public.nyhetsnyckel(n.id), 'UTF8')) then raise exception 'FEL: adressen bekräftades av sig själv eller fick fel länk'; end if;
  insert into folj values ('anna', public.nyhetsnyckel(n.id));
  -- En adress som aldrig bekräftas tas bort efter en vecka.
  insert into public.nyhetsmejl (id, forening_id, epost, lank_hash, bekraftelse_skickad)
    values ('40000000-0000-0000-0000-000000000ff1', '20000000-0000-0000-0000-000000000ff1', 'gammal@exempel.se', '\x00', now() - interval '8 days');
  if public.rensa_nyhetsmejl() <> 1 then raise exception 'FEL: en obekräftad adress tog inte bort efter en vecka'; end if;
end $$;

set local role anon;
do $$
declare l text := (select varde from folj where namn = 'anna'); j jsonb;
begin
  j := public.nyhetsmejl_status(l);
  if j->>'forening' <> 'Brf Storgården' or (j->>'bekraftad')::boolean or j->>'epost' <> 'anna.lind@exempel.se' then raise exception 'FEL: länken visar fel: %', j; end if;
  perform public.bekrafta_nyhetsmejl(l);
  if not (public.nyhetsmejl_status(l)->>'bekraftad')::boolean then raise exception 'FEL: adressen bekräftades inte'; end if;
  perform pg_temp.nekas($q$select public.nyhetsmejl_status(repeat('b', 64))$q$, 'en påhittad länk visade en adress');
  perform pg_temp.nekas($q$select public.bekrafta_nyhetsmejl('inte en länk')$q$, 'en trasig länk bekräftade en adress');
end $$;

-- Styrelsen mejlar nyheter, högst tre om dagen.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ff1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000ff1'; j jsonb;
begin
  if public.nyhetsmejl_antal(f) <> 1 then raise exception 'FEL: styrelsen ser inte att en boende vill ha mejl'; end if;
  j := public.publicera_nyhet(f, 'Städdag 4 maj', 'Vi ses på gården klockan 10.', pg_temp.idag() + 30, true);
  -- Utan e-posttjänst lämnas inget mejl, men styrelsen ser att en boende väntar på det.
  if (j->>'mottagare')::int <> 1 or (j->>'mejlade')::int <> 0 then raise exception 'FEL: mejlet räknades fel: %', j; end if;
  if (select mejlad from public.nyheter where id = (j->>'id')::uuid) is null then raise exception 'FEL: nyheten märktes inte som mejlad'; end if;
  perform public.publicera_nyhet(f, 'Andra', 'Text', null, true);
  perform public.publicera_nyhet(f, 'Tredje', 'Text', null, true);
  begin
    perform public.publicera_nyhet(f, 'Fjärde', 'Text', null, true);
    raise exception 'FEL: styrelsen kunde mejla fler än tre nyheter om dagen';
  exception when sqlstate '54000' then null;
  end;
  perform public.publicera_nyhet(f, 'Fjärde', 'Text utan mejl', null, false);
  delete from public.nyheter where rubrik in ('Andra', 'Tredje', 'Fjärde');
  if (select count(*) from public.nyheter where forening_id = f) <> 3 then raise exception 'FEL: styrelsen kunde inte ta bort nyheter'; end if;
end $$;

-- Grannen i en annan förening ser och ändrar inget.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee3"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000ff1';
begin
  if exists (select 1 from public.nyheter where forening_id = f) then raise exception 'FEL: grannen läste nyheter i en annan förening'; end if;
  perform pg_temp.nekas(format('select public.publicera_nyhet(%L, %L, %L)', f, 'Hej', 'Från grannen'), 'grannen lade ut en nyhet i en annan förening');
  if public.nyhetsmejl_antal(f) is not null then raise exception 'FEL: grannen såg hur många som får mejl'; end if;
  update public.dokument set for_boende = true where id = '30000000-0000-0000-0000-000000000ff3';
  update public.nyheter set rubrik = 'Kapad' where forening_id = f;
end $$;
reset role;
do $$
begin
  if (select for_boende from public.dokument where id = '30000000-0000-0000-0000-000000000ff3') then raise exception 'FEL: grannen visade ett protokoll för de boende'; end if;
  if exists (select 1 from public.nyheter where rubrik = 'Kapad') then raise exception 'FEL: grannen ändrade en nyhet'; end if;
end $$;

-- Den boende slutar få mejl. Länken fungerar sedan inte längre.
set local role anon;
do $$
declare l text := (select varde from folj where namn = 'anna');
begin
  perform public.sluta_nyhetsmejl(l);
  perform pg_temp.nekas(format('select public.nyhetsmejl_status(%L)', l), 'länken fungerade efter att den boende slutat få mejl');
  raise notice 'ok 68: de boende läser styrelsens nyheter och utvalda dokument utan konto, får mejl bara efter att ha bekräftat, och kan sluta när de vill';
end $$;


-- ---------------------------------------------------------------- driftkollen
-- Bara den som driver Styrsam ser driftläget, felen, registreringarna och synpunkterna.
-- Vem som helst kan lämna en felrapport, men ingen kan läsa dem, och e-post, id, nycklar och siffror tvättas bort.
reset role;
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000ad');
insert into public.styrsam_admin (user_id) values ('00000000-0000-0000-0000-0000000000ad');
insert into public.intresseanmalningar (forening, orgnr, namn, roll, epost) values
  ('Brf Driftprovet', '769600-0099', 'Ada Ordförande', 'ordforande', 'ada@exempel.se'),
  ('Brf Avslaget', '769600-0098', 'Bo Ledamot', 'ordforande', 'bo@exempel.se');
create temp table drift_godkand (forening uuid, nyckel text, epost text, mejl text);
grant select, insert on drift_godkand to authenticated;

select set_config('request.jwt.claims', '', true) \g /dev/null
set local role anon;
do $$
begin
  perform public.rapportera_fel('fel', 'Kan inte läsa egenskapen namn hos ada@exempel.se på ?formular=hemlignyckel123 med bankgiro 5555-1234 och id 30000000-0000-0000-0000-000000000ff3', 'https://exempel.se/app/assets/index-ab12.js?formular=hemlig:12:34', 'idag', 'abc1234', 'Chrome 140');
  perform public.rapportera_fel('okänt', 'Sorten finns inte', null, null, null, null);
  perform pg_temp.nekas('select count(*) from public.felrapporter', 'en besökare läste felrapporterna');
  perform pg_temp.nekas('select public.admin_driftlage()', 'en besökare läste driftläget');
end $$;
reset role;
do $$
declare r public.felrapporter;
begin
  if (select count(*) from public.felrapporter where text like '%Sorten finns inte%') <> 0 then raise exception 'FEL: en felrapport av okänd sort sparades'; end if;
  select * into r from public.felrapporter where text like 'Kan inte läsa%' order by id desc limit 1;
  if r.id is null then raise exception 'FEL: felrapporten sparades inte'; end if;
  if r.text ~ '@|hemlig|5555|1234|30000000' or r.plats ~ 'hemlig' or r.inloggad then
    raise exception 'FEL: felrapporten innehåller sådant som skulle ha tvättats bort: % | %', r.text, r.plats;
  end if;
  if r.plats not like '%index-ab12.js%' then raise exception 'FEL: platsen för felet försvann: %', r.plats; end if;
  if has_function_privilege('authenticated', 'public.notera_sakerhetskopia(boolean, text)', 'execute')
     or has_function_privilege('anon', 'public.notera_sakerhetskopia(boolean, text)', 'execute')
     or has_function_privilege('service_role', 'public.notera_sakerhetskopia(boolean, text)', 'execute') then
    raise exception 'FEL: någon annan än databasen själv kan skriva kvitton från säkerhetskopian';
  end if;
  perform public.notera_sakerhetskopia(true, 'Provkopia');
end $$;

-- En vanlig ordförande är inte administratör.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
begin
  if public.ar_styrsam_admin() then raise exception 'FEL: en ordförande räknades som administratör'; end if;
  perform pg_temp.nekas('select public.admin_driftlage()', 'en ordförande läste driftläget');
  perform pg_temp.nekas('select * from public.admin_felrapporter(7)', 'en ordförande läste felrapporterna');
  perform pg_temp.nekas('select * from public.admin_registreringar()', 'en ordförande läste registreringarna');
  perform pg_temp.nekas('select * from public.admin_synpunkter(60)', 'en ordförande läste synpunkterna');
  perform pg_temp.nekas(format('select * from public.admin_godkann_anmalan(%L)', gen_random_uuid()), 'en ordförande godkände en registrering');
  perform pg_temp.nekas(format('select public.admin_avsla_anmalan(%L)', gen_random_uuid()), 'en ordförande avslog en registrering');
  perform pg_temp.nekas('insert into public.styrsam_admin (user_id) values (auth.uid())', 'en ordförande gjorde sig till administratör');
  perform public.rapportera_fel('lofte', 'Något gick fel', null, 'meny', null, null);
end $$;

-- Administratören ser läget och godkänner en registrering och avslår en annan.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad"}', true) \g /dev/null
do $$
declare
  l jsonb;
  g uuid := (select r.id from public.admin_registreringar() r where r.orgnr = '769600-0099');
  b uuid := (select r.id from public.admin_registreringar() r where r.orgnr = '769600-0098');
begin
  if not public.ar_styrsam_admin() then raise exception 'FEL: administratören kändes inte igen'; end if;
  l := public.admin_driftlage();
  if (l ->> 'registreringar')::int < 2 or l ->> 'kopia_lyckad' is null or (l ->> 'fel_7d')::int < 2 then
    raise exception 'FEL: driftläget stämmer inte: %', l;
  end if;
  if not exists (select 1 from public.admin_felrapporter(7) f where f.text = 'Något gick fel' and f.inloggade = 1) then
    raise exception 'FEL: administratören såg inte felrapporterna';
  end if;
  if g is null or b is null then raise exception 'FEL: administratören såg inte registreringarna'; end if;
  insert into drift_godkand select * from public.admin_godkann_anmalan(g);
  perform public.admin_avsla_anmalan(b);
  begin
    perform public.admin_avsla_anmalan(b);
    raise exception 'FEL: samma registrering avslogs två gånger';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
do $$
declare d drift_godkand;
begin
  select * into d from drift_godkand;
  if d.epost <> 'ada@exempel.se' or position(d.nyckel in d.mejl) = 0
     or (select orgnr from public.foreningar where id = d.forening) <> '769600-0099' then
    raise exception 'FEL: registreringen godkändes inte rätt i appen';
  end if;
  if (select hanterad_av from public.intresseanmalningar where orgnr = '769600-0099') <> '00000000-0000-0000-0000-0000000000ad'
     or not (select avslagen from public.intresseanmalningar where orgnr = '769600-0098')
     or exists (select 1 from public.foreningar where orgnr = '769600-0098') then
    raise exception 'FEL: det sparades inte vem som godkände och avslog';
  end if;
  raise notice 'ok 69: bara den som driver Styrsam ser driftläget, felen, registreringarna och synpunkterna, och felrapporterna är tvättade från e-post, id, nycklar och siffror';
end $$;

-- ---------------------------------------------------------------- 70. Föreningens lån och Om något händer
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare a uuid := '20000000-0000-0000-0000-00000000000a'; b uuid := '20000000-0000-0000-0000-00000000000b'; h uuid;
begin
  insert into public.lan (forening_id, namn, kreditgivare, belopp, ranta, bunden_till, amortering, anteckning)
    values (a, 'Taklånet', 'Banken', 4000000, 3.1, pg_temp.idag() + 80, 40000, 'Ring i god tid');
  update public.foreningar set boarea = 2940 where id = a;
  if (select boarea from public.foreningar where id = a) <> 2940 then raise exception 'FEL: ytan sparades inte'; end if;
  begin update public.foreningar set boarea = 2 where id = a; raise exception 'FEL: en orimlig yta sparades';
  exception when check_violation then null; end;
  update public.foreningar set boarea = 500 where id = b;
  if found then raise exception 'FEL: A ändrade ytan i B'; end if;
  insert into public.handelseuppgifter (forening_id, slag, typ, rubrik, telefon, for_boende) values (a, 'ring', 'hiss', 'Hissfirman', '08-465 00 99', true);
  insert into public.handelseuppgifter (forening_id, slag, typ, rubrik, text) values (a, 'plats', 'vatten', 'Huvudkranen', 'I källaren, till höger om tvättstugan') returning id into h;
  update public.handelseuppgifter set text = 'I källaren, till vänster', andrad = now() where id = h;
  if (select text from public.handelseuppgifter where id = h) <> 'I källaren, till vänster' then raise exception 'FEL: platsen ändrades inte'; end if;
  begin insert into public.handelseuppgifter (forening_id, slag, typ, rubrik) values (a, 'ring', 'el', 'Elektriker'); raise exception 'FEL: ett nummer saknas men raden sparades';
  exception when check_violation then null; end;
  begin insert into public.handelseuppgifter (forening_id, slag, typ, rubrik, text, for_boende) values (a, 'plats', 'nycklar', 'Nycklar', 'Hos Eva', true); raise exception 'FEL: nycklarnas plats visas för de boende';
  exception when check_violation then null; end;
  begin insert into public.handelseuppgifter (forening_id, slag, typ, rubrik, telefon) values (b, 'ring', 'el', 'Elektriker', '112'); raise exception 'FEL: A skrev i B';
  exception when insufficient_privilege then null; end;
  if not exists (select 1 from public.logg where tabell = 'handelseuppgifter' and rad_id = h) then raise exception 'FEL: ändringen loggades inte'; end if;
end $$;
reset role;
do $$
declare s jsonb; n text; antal int;
begin
  -- Föreningen behöver vara kontrollerad för att sidan ska visas.
  update public.foreningar set verifierad = coalesce(verifierad, now()) where id = '20000000-0000-0000-0000-00000000000a' returning formular_nyckel::text into n;
  s := public.boendesidan(n);
  if jsonb_array_length(s->'handelse') <> 1 or s->'handelse'->0->>'rubrik' <> 'Hissfirman' then
    raise exception 'FEL: de boende ser fel uppgifter: %', s->'handelse';
  end if;
  select count(*) into antal from public.handelseuppgifter where forening_id = '20000000-0000-0000-0000-00000000000a';
  insert into public.handelseuppgifter (forening_id, slag, typ, rubrik, telefon)
    select '20000000-0000-0000-0000-00000000000a', 'ring', 'annat', 'Rad ' || i, '08-1' from generate_series(1, 60 - antal) i;
  begin
    insert into public.handelseuppgifter (forening_id, slag, typ, rubrik, telefon) values ('20000000-0000-0000-0000-00000000000a', 'ring', 'annat', 'En för mycket', '08-1');
    raise exception 'FEL: fler än 60 rader';
  exception when program_limit_exceeded then null; end;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.handelseuppgifter where forening_id = '20000000-0000-0000-0000-00000000000a')
     or exists (select 1 from public.lan where forening_id = '20000000-0000-0000-0000-00000000000a') then
    raise exception 'FEL: B ser lånen eller uppgifterna i A';
  end if;
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform 1 from public.handelseuppgifter; raise exception 'FEL: utan inloggning går uppgifterna att läsa';
  exception when insufficient_privilege then null; end;
  raise notice 'ok 70: lånen och det som gäller när något händer skyddas, och de boende ser bara det styrelsen har valt';
end $$;
reset role;

-- 71. Protokollets text skyddas: ett förslag som styrelsen har ändrat byts inte utan fråga, och en utomstående sparar inget utkast.
do $$
declare m uuid; i uuid;
begin
  insert into public.moten (forening_id, typ, datum) values ('20000000-0000-0000-0000-000000000ee1', 'styrelsemote', now() - interval '1 hour') returning id into m;
  insert into public.motesinspelningar (forening_id, mote_id, satt, samtycke, avslutad, antal_delar, forslag, forslag_tid)
  values ('20000000-0000-0000-0000-000000000ee1', m, 'uppladdad', now(), now(), 0, '{"punkter":[{"rubrik":"Taket","text":"Styrelsen diskuterade taket.","beslut":[]}],"oklart":[]}', now())
  returning id into i;
  insert into insp values ('mote71', m), ('insp71', i);
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$ begin perform public.anvand_protokollforslag((select id from insp where namn = 'insp71'), false); end $$;
reset role;
-- Någon i styrelsen sparade efter att förslaget lades in.
update public.motesinspelningar set anvant = now() - interval '1 minute' where id = (select id from insp where namn = 'insp71');
set local role authenticated;
do $$
begin
  perform pg_temp.nekas(format('select public.anvand_protokollforslag(%L, false)', (select id from insp where namn = 'insp71')), 'förslaget skrev över det styrelsen hade ändrat');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  perform pg_temp.nekas(format('select public.spara_protokollutkast(%L, null, pg_temp.idag(), %L, %L, null)', '20000000-0000-0000-0000-000000000ee1', '', '{"punkter":[]}'), 'en utomstående sparade ett utkast');
  raise notice 'ok 71: protokollets text skrivs inte över av ett förslag eller av en äldre version';
end $$;
reset role;

-- 72. Styrsams egna uppgifter raderas varje natt, så länge som integritetspolicyn säger, och ingen användare kan köra raderingen.
do $$
declare svar jsonb; f uuid := '20000000-0000-0000-0000-00000000000a';
begin
  insert into public.intresseanmalningar (forening, namn, roll, epost, skapad) values
    ('Brf Gammal', 'Test Testsson', 'ordforande', 'gammal@exempel.se', now() - interval '12 months 1 day'),
    ('Brf Nyare', 'Test Testsson', 'ordforande', 'nyare@exempel.se', now() - interval '11 months');
  insert into public.synpunkter (forening_id, text, skapad) values (f, 'gammal synpunkt', now() - interval '24 months 1 day'), (f, 'nyare synpunkt', now() - interval '23 months');
  insert into public.felrapporter (slag, text, tid) values ('fel', 'gammalt fel', now() - interval '91 days'), ('fel', 'nyare fel', now() - interval '89 days');
  svar := public.rensa_egna_uppgifter();
  if (svar->>'registreringar')::int < 1 or (svar->>'synpunkter')::int < 1 or (svar->>'felrapporter')::int < 1
     or exists (select 1 from public.intresseanmalningar where forening = 'Brf Gammal') or not exists (select 1 from public.intresseanmalningar where forening = 'Brf Nyare')
     or exists (select 1 from public.synpunkter where text = 'gammal synpunkt') or not exists (select 1 from public.synpunkter where text = 'nyare synpunkt')
     or exists (select 1 from public.felrapporter where text = 'gammalt fel') or not exists (select 1 from public.felrapporter where text = 'nyare fel') then
    raise exception 'FEL: raderingen följer inte integritetspolicyn: %', svar;
  end if;
end $$;
set local role authenticated;
do $$
begin
  perform pg_temp.nekas('select public.rensa_egna_uppgifter()', 'en användare körde raderingen');
  raise notice 'ok 72: registreringar, synpunkter och felrapporter raderas när integritetspolicyn säger det';
end $$;
reset role;

-- 73. Mejlens gemensamma brevhuvud
do $$
declare h text := public.brev_ram('Brf <Ek>', '<p>Hej</p>');
begin
  if h not like '%<html lang="sv">%' or h not like '%<title>Brf &lt;Ek&gt;</title>%' or h not like '%>Styrsam</p><p>Hej</p></body>%' then
    raise exception 'FEL: brevhuvudet blev fel: %', h;
  end if;
  if public.brev_lank() not like '%background:#161B24%Öppna Styrsam</a>%' then raise exception 'FEL: knappen i mejlen blev fel'; end if;
end $$;
set local role authenticated;
do $$
begin
  perform pg_temp.nekas($q$select public.brev_ram('a', 'b')$q$, 'en användare körde mejlens ram');
  raise notice 'ok 73: alla mejl har samma brevhuvud';
end $$;
reset role;

-- 74. Budgeten: den som är antagen ligger fast, bara en ordinarie ledamot antar, och den som har jäv väljer inte offert
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare a uuid := '20000000-0000-0000-0000-00000000000a'; b uuid; l uuid; w uuid; o uuid; o2 uuid; r record;
begin
  insert into public.budgetar (forening_id, ar, rader, hojning) values (a, 2031, '[{"id":"in","slag":"arsavgifter","belopp":1000000},{"id":"el","slag":"el","belopp":90000}]', 3) returning id into b;
  perform pg_temp.nekas(format('insert into public.budgetar (forening_id, ar, rader) values (%L, 2032, %L)', a, '[{"id":"x","slag":"hittepå","belopp":1}]'), 'ett okänt slag sparades');
  perform pg_temp.nekas(format('insert into public.budgetar (forening_id, ar, rader) values (%L, 2032, %L)', a, '[{"id":"x","slag":"el","belopp":-1}]'), 'ett negativt belopp sparades');
  perform pg_temp.nekas(format('insert into public.budgetar (forening_id, ar, rader) values (%L, 2032, %L)', a, '[{"id":"x","slag":"el","belopp":1},{"id":"x","slag":"el","belopp":1}]'), 'två rader med samma id sparades');
  perform pg_temp.nekas(format('update public.budgetar set utfall = %L where id = %L', '{"el":100}', b), 'utfall utan dag sparades');
  perform pg_temp.nekas(format('update public.budgetar set antagen = pg_temp.idag() + 5 where id = %L', b), 'budgeten antogs i framtiden');
  update public.budgetar set antagen = pg_temp.idag() - 1 where id = b;
  select * into r from public.budgetar where id = b;
  if r.antagen_av is distinct from public.min_person_id() then raise exception 'FEL: det sparades inte vem som antog'; end if;
  perform pg_temp.nekas(format('update public.budgetar set hojning = 9 where id = %L', b), 'en antagen budget ändrades');
  update public.budgetar set utfall = '{"el":70000}', utfall_till = pg_temp.idag() where id = b;
  delete from public.budgetar where id = b;
  if not exists (select 1 from public.budgetar where id = b) then raise exception 'FEL: en antagen budget togs bort'; end if;
  update public.budgetar set antagen = null where id = b;
  update public.budgetar set hojning = 4 where id = b;
  if not exists (select 1 from public.logg where tabell = 'budgetar' and rad_id = b and 'hojning' = any (andrade_falt)) then raise exception 'FEL: ändringen loggades inte'; end if;

  insert into public.leverantorer (forening_id, namn) values (a, 'Svågerns Bygg') returning id into l;
  update public.leverantorer set kostnadsslag = 'reparationer' where id = l;
  begin update public.leverantorer set kostnadsslag = 'annat' where id = l; raise exception 'FEL: okänt kostnadsslag'; exception when check_violation then null; end;
  insert into public.offertforfragningar (forening_id, rubrik) values (a, 'Balkonger') returning id into w;
  insert into public.offerter (forening_id, forfragan_id, anbudsgivare, pris) values (a, w, 'svågerns bygg', 100) returning id into o;
  insert into public.offerter (forening_id, forfragan_id, anbudsgivare, pris) values (a, w, 'Balkongfirman', 200) returning id into o2;
  perform public.lamna_javsdeklaration(a, jsonb_build_array(jsonb_build_object('leverantor', l, 'beskrivning', 'Min svåger äger firman')));
  perform pg_temp.nekas(format('update public.offertforfragningar set vald_offert = %L where id = %L', o, w), 'den som har jäv valde firman');
  update public.offertforfragningar set vald_offert = o2 where id = w;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.budgetar where forening_id = '20000000-0000-0000-0000-00000000000a') then raise exception 'FEL: B ser budgeten i A'; end if;
  perform pg_temp.nekas($q$insert into public.budgetar (forening_id, ar) values ('20000000-0000-0000-0000-00000000000a', 2040)$q$, 'B skrev en budget i A');
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform 1 from public.budgetar; raise exception 'FEL: budgeten går att läsa utan inloggning'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.offerter; raise exception 'FEL: offerterna går att läsa utan inloggning'; exception when insufficient_privilege then null; end;
  raise notice 'ok 74: en antagen budget ligger fast, och den som har jäv väljer inte offert';
end $$;
reset role;

-- ---------------------------------------------------------------- 75. Den som har lämnat styrelsen står kvar med namn
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000751'), ('00000000-0000-0000-0000-000000000752');
insert into public.personer (id, auth_user_id, namn) values ('10000000-0000-0000-0000-000000000751', '00000000-0000-0000-0000-000000000751', 'Ines Revisor'),
  ('10000000-0000-0000-0000-000000000752', '00000000-0000-0000-0000-000000000752', 'Olle Avgått');
insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000751', 'revisor', pg_temp.idag() - 5, pg_temp.idag() + 100),
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000752', 'ledamot', pg_temp.idag() - 400, pg_temp.idag() - 1);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare t text;
begin
  if not exists (select 1 from public.personer where namn = 'Olle Avgått') then raise exception 'FEL: ordföranden ser inte namnet på den som avgick i går'; end if;
  if not exists (select 1 from public.roller r join public.personer p on p.id = r.person_id where p.namn = 'Olle Avgått' and r.mandat_till < pg_temp.idag()) then raise exception 'FEL: det avslutade uppdraget saknar namn'; end if;
  foreach t in array array['epost', 'telefon', 'inloggningssatt', 'personnummer_hash'] loop
    begin execute format('select %I from public.personer limit 1', t); raise exception 'FEL: % går att läsa', t; exception when insufficient_privilege then null; end;
  end loop;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000751"}', true) \g /dev/null
do $$ begin if not exists (select 1 from public.personer where namn = 'Olle Avgått') then raise exception 'FEL: revisorn ser inte vem som avgick'; end if; end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$ begin if exists (select 1 from public.personer where namn = 'Olle Avgått') then raise exception 'FEL: en annan förening ser den som avgick i A'; end if; end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000752"}', true) \g /dev/null
do $$
begin
  if (select count(*) from public.personer) <> 1 then raise exception 'FEL: den som har avgått ser andra än sig själv'; end if;
  if exists (select 1 from public.foreningar) or exists (select 1 from public.roller) then raise exception 'FEL: den som har avgått ser föreningen'; end if;
  raise notice 'ok 75: den som har lämnat styrelsen står kvar med namn, men ser själv ingenting';
end $$;
reset role;

-- ---------------------------------------------------------------- 32. Ansökningar: från formuläret till beslut, besked och slut
insert into public.personer (id, auth_user_id, namn) values ('10000000-0000-0000-0000-000000000761', '00000000-0000-0000-0000-000000000761', 'Sune Suppleant');
insert into public.roller (forening_id, person_id, roll, mandat_fran) values ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000761', 'suppleant', pg_temp.idag() - 5);
-- Provet av formulärets tak fyllde timmen. De ärendena räknas inte här.
update public.arenden set skapad = skapad - interval '1 day' where kanal = 'formular';
create temp table lankar (vad text, lank text);
grant select, insert on lankar to anon, authenticated;
create function pg_temp.nyckel(f uuid) returns text language sql security definer as $$ select formular_nyckel from public.foreningar where id = f $$;
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare n text := pg_temp.nyckel('20000000-0000-0000-0000-00000000000a'); l text; m jsonb;
begin
  perform pg_temp.nekas(format('select * from public.skicka_ansokan(%L, ''1203'', ''Karin Berg'', ''andrahand'', ''{"skal":"arbete","fran":"2027-03-01"}'')', n), 'en andrahandsansökan utan slutdag gick in');
  perform pg_temp.nekas(format('select * from public.skicka_ansokan(%L, ''1203'', ''Karin Berg'', ''andrahand'', ''{"skal":"arbete","fran":"2027-03-01","till":"2027-02-01"}'')', n), 'slutet före början gick in');
  perform pg_temp.nekas(format('select * from public.skicka_ansokan(%L, ''1203'', ''Karin Berg'', ''andrahand'', ''{"skal":"annat","fran":"2027-03-01","till":"2027-06-01"}'')', n), 'skälet annat utan text gick in');
  perform pg_temp.nekas(format('select * from public.skicka_ansokan(%L, ''1203'', ''Karin Berg'', ''andrahand'', ''{"skal":"arbete","fran":"i morgon","till":"2027-06-01"}'')', n), 'ett datum i ord gick in');
  perform pg_temp.nekas(format('select * from public.skicka_ansokan(%L, ''1203'', ''Karin Berg'', ''medlem'', ''{"fran":"2027-03-01"}'')', n), 'en ansökan om medlemskap gick in genom formuläret');
  perform pg_temp.nekas(format('select * from public.skicka_ansokan(%L, ''1203'', ''Karin Berg'', ''ombyggnad'', ''{"fran":"2027-03-01","beskrivning":"Badrum","delar":["tak"]}'')', n), 'ett okänt val gick in');
  perform pg_temp.nekas('select * from public.skicka_ansokan(''finnsinte'', ''1203'', ''Karin Berg'', ''andrahand'', ''{"skal":"arbete","fran":"2027-03-01","till":"2027-06-01"}'')', 'fel nyckel gick in');
  select x.lank into l from public.skicka_ansokan(n, ' 1203 ', 'Karin Berg', 'andrahand', '{"skal":"arbete","fran":"2027-03-01","till":"2028-02-29","motpart":"Nils Ek","beskrivning":"Jag ska arbeta i Umeå."}', 'karin@exempel.se', true) x;
  insert into lankar values ('andrahand', l);
  m := public.mitt_arende(l);
  if m ->> 'rubrik' <> 'Ansökan om andrahand från lägenhet 1203' or m ->> 'meddelande' not like 'Skäl: arbete på annan ort.%1 mars 2027 till 29 februari 2028.%Ska hyra: Nils Ek.%Umeå.'
     or m #>> '{ansokan,status}' <> 'provas' then raise exception 'FEL: medlemmen ser fel om sin ansökan: %', m; end if;
  select x.lank into l from public.skicka_ansokan(n, '0902', 'birgitta holm', 'ombyggnad', '{"fran":"2027-04-01","beskrivning":"Nytt badrum","delar":["vatten","el","vatten"]}') x;
  insert into lankar values ('ombyggnad', l);
  perform pg_temp.nekas('select * from public.ansokningar', 'en utloggad läser ansökningarna');
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; s public.ansokningar; o public.ansokningar; k uuid; ar uuid; d uuid; m jsonb;
begin
  select * into s from public.ansokningar where forening_id = f and lagenhet = '1203';
  if s.slag <> 'andrahand' or s.motpart <> 'Nils Ek' or s.kontakt <> 'karin@exempel.se' or s.skapad_av is not null or s.arende_id is null then raise exception 'FEL: ansökan kom inte in rätt'; end if;
  select * into o from public.ansokningar where forening_id = f and lagenhet = '0902';
  if o.delar <> array['el', 'vatten'] then raise exception 'FEL: valen i ombyggnaden är fel: %', o.delar; end if;
  perform pg_temp.nekas(format('update public.ansokningar set status = ''beviljad'' where id = %L', s.id), 'ett beslut utan dag');
  perform pg_temp.nekas(format('update public.ansokningar set status = ''beviljad'', beslut_datum = pg_temp.idag() + 1 where id = %L', s.id), 'ett beslut framåt i tiden');
  perform pg_temp.nekas(format('update public.ansokningar set status = ''nekad'', beslut_datum = pg_temp.idag() where id = %L', s.id), 'ett nej utan skäl');
  perform pg_temp.nekas(format('update public.ansokningar set status = ''beviljad'', beslut_datum = pg_temp.idag() where id = %L', o.id), 'ordföranden beviljade sin egen ansökan');
  perform pg_temp.nekas(format('update public.ansokningar set besked = ''Ja'', besked_lamnat = now() where id = %L', s.id), 'beskedet skrevs direkt i tabellen');
  perform pg_temp.nekas(format('select public.lamna_besked(%L, ''Styrelsen säger ja.'', ''styrsam'')', s.id), 'ett besked utan beslut');
  update public.ansokningar set kollat = array['skal', 'tid'], status = 'beviljad', beslut_datum = pg_temp.idag(), beslutsform = 'mote', villkor = 'Högst ett år', avgift = 5960, till = '2028-01-31' where id = s.id;
  select * into s from public.ansokningar where id = s.id;
  if s.beslut_av is distinct from public.min_person_id() then raise exception 'FEL: det sparades inte vem som skrev in beslutet'; end if;
  perform pg_temp.nekas(format('update public.ansokningar set avgift = 1 where id = %L', s.id), 'ett beslut ändrades utan att öppnas');
  perform pg_temp.nekas(format('update public.ansokningar set status = ''nekad'', skal_nej = ''Nej'', beslut_datum = pg_temp.idag() where id = %L', s.id), 'ett ja blev ett nej utan att öppnas');
  m := public.mitt_arende((select lank from lankar where vad = 'andrahand'));
  if m #>> '{ansokan,status}' <> 'provas' or m #>> '{ansokan,beslutad}' is not null then raise exception 'FEL: medlemmen ser beslutet innan beskedet är lämnat'; end if;
  update public.ansokningar set status = 'ny' where id = s.id;
  if exists (select 1 from public.ansokningar where id = s.id and (beslut_datum is not null or beslut_av is not null)) then raise exception 'FEL: det öppnade beslutet ligger kvar'; end if;
  update public.ansokningar set status = 'beviljad', beslut_datum = pg_temp.idag() where id = s.id;
  delete from public.ansokningar where id = s.id;
  if not exists (select 1 from public.ansokningar where id = s.id) then raise exception 'FEL: en beviljad ansökan gick att ta bort'; end if;
  perform public.lamna_besked(s.id, 'Styrelsen har beviljat din ansökan.', 'styrsam');
  perform pg_temp.nekas(format('update public.ansokningar set status = ''ny'' where id = %L', s.id), 'beslutet öppnades efter beskedet');
  perform pg_temp.nekas(format('update public.ansokningar set till = ''2030-01-01'' where id = %L', s.id), 'tiden ändrades efter beskedet');
  perform pg_temp.nekas(format('update public.ansokningar set avslutad = pg_temp.idag() + 1 where id = %L', s.id), 'uthyrningen slutade framåt i tiden');
  update public.ansokningar set avslutad = pg_temp.idag() where id = s.id;
  if (select avslutad_av from public.ansokningar where id = s.id) is distinct from public.min_person_id() then raise exception 'FEL: det sparades inte vem som avslutade'; end if;
  if (select status from public.arenden where id = s.arende_id) <> 'klart' then raise exception 'FEL: ärendet avslutades inte med beskedet'; end if;
  m := public.mitt_arende((select lank from lankar where vad = 'andrahand'));
  if m #>> '{ansokan,status}' <> 'beviljad' or m #>> '{ansokan,till}' <> '2028-01-31' or m #>> '{meddelanden,0,text}' not like '%beviljat%' then raise exception 'FEL: medlemmen läser inte beskedet: %', m; end if;

  -- Styrelsen lägger in en ansökan själv, ur ett ärende, och lämnar beskedet med brev.
  insert into public.arenden (forening_id, rubrik) values (f, 'Vill hyra ut') returning id into ar;
  insert into public.dokument (forening_id, filvag, typ, titel) values (f, f || '/avtal.pdf', 'ansokan', 'Överlåtelseavtalet') returning id into d;
  insert into public.ansokningar (forening_id, slag, arende_id, lagenhet, sokande, fran, underlag_dokument_id) values (f, 'medlem', ar, '0301', 'Lisa Ny', pg_temp.idag() + 40, d) returning id into k;
  perform pg_temp.nekas(format('insert into public.ansokningar (forening_id, slag, lagenhet, sokande, status) values (%L, ''medlem'', ''1'', ''X'', ''beviljad'')', f), 'en ansökan lades in som redan beviljad');
  perform pg_temp.nekas(format('insert into public.ansokningar (forening_id, slag, lagenhet, sokande) values (''20000000-0000-0000-0000-00000000000b'', ''medlem'', ''1'', ''X'')'), 'en ansökan lades in i en annan förening');
  update public.ansokningar set status = 'nekad', skal_nej = 'Uppfyller inte stadgarnas krav', beslut_datum = pg_temp.idag() where id = k;
  perform pg_temp.nekas(format('select public.lamna_besked(%L, ''Styrelsen säger nej.'', ''styrsam'')', k), 'ett besked via Styrsam till någon utan länk');
  perform public.lamna_besked(k, 'Styrelsen har sagt nej till ansökan.', 'brev', false);
  if (select status from public.arenden where id = ar) <> 'pagar' then raise exception 'FEL: ärendet skulle vara öppet'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000761"}', true) \g /dev/null
do $$
declare o uuid := (select id from public.ansokningar where lagenhet = '0902');
begin
  update public.ansokningar set status = 'kompletteras', kollat = array['ritning'] where id = o;
  perform pg_temp.nekas(format('update public.ansokningar set status = ''beviljad'', beslut_datum = pg_temp.idag() where id = %L', o), 'en suppleant skrev in ett beslut');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000751"}', true) \g /dev/null
do $$
begin
  if not exists (select 1 from public.ansokningar) then raise exception 'FEL: revisorn ser inte ansökningarna'; end if;
  update public.ansokningar set lagenhet = '9';
  if exists (select 1 from public.ansokningar where lagenhet = '9') then raise exception 'FEL: revisorn ändrade en ansökan'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
declare k uuid := '00000000-0000-0000-0000-000000000000';
begin
  if exists (select 1 from public.ansokningar) then raise exception 'FEL: Bengt i Brf Eken ser ansökningar i Brf Linden'; end if;
  perform pg_temp.nekas(format('select public.lamna_besked(%L, ''Ett besked till någon.'', ''brev'')', k), 'ett besked på en okänd ansökan');
end $$;
reset role;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; n int; ar uuid; bort int;
begin
  -- Raderas ärendet eller dokumentet släpper ansökan bara kopplingen, även efter beskedet.
  select arende_id into ar from public.ansokningar where lagenhet = '1203';
  delete from public.arenden where id = ar;
  delete from public.dokument where titel = 'Överlåtelseavtalet';
  if exists (select 1 from public.ansokningar where (lagenhet = '1203' and arende_id is not null) or (lagenhet = '0301' and underlag_dokument_id is not null)) then raise exception 'FEL: kopplingen ligger kvar'; end if;
  alter table public.ansokningar disable trigger ansokningar_regler;
  insert into public.ansokningar (forening_id, slag, lagenhet, sokande, status, beslut_datum, fran, till, skal_nej) values
    (f, 'andrahand', 'G1', 'Gammal', 'beviljad', pg_temp.idag() - 1200, pg_temp.idag() - 1190, pg_temp.idag() - 800, null),
    (f, 'andrahand', 'G2', 'Nyss slut', 'beviljad', pg_temp.idag() - 1200, pg_temp.idag() - 1190, pg_temp.idag() - 700, null),
    (f, 'ombyggnad', 'G3', 'Badrum', 'beviljad', pg_temp.idag() - 3000, null, null, null),
    (f, 'ombyggnad', 'G4', 'Nej', 'nekad', pg_temp.idag() - 800, null, null, 'Bärande vägg'),
    (f, 'medlem', 'G5', 'Inflyttad', 'beviljad', pg_temp.idag() - 800, null, null, null);
  alter table public.ansokningar enable trigger ansokningar_regler;
  bort := public.rensa_ansokningar();
  select count(*) into n from public.ansokningar where lagenhet in ('G2', 'G3');
  if bort <> 3 or n <> 2 then raise exception 'FEL: gallringen tog % och lämnade %', bort, n; end if;
  raise notice 'ok 76: ansökningarna kommer in genom formuläret, beslutet skrivs av rätt person, beskedet ligger fast och gamla ansökningar gallras';
end $$;

-- ---------------------------------------------------------------- 33. Platser och kö: från formuläret till erbjudande, svar och överlämning
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; g1 uuid; g2 uuid; p1 uuid; h uuid;
begin
  insert into public.platser (forening_id, slag, beteckning, avgift, laddning) values (f, 'garage', ' 1 ', 650, true) returning id into g1;
  insert into public.platser (forening_id, slag, beteckning, avgift) values (f, 'garage', '2', 650) returning id into g2;
  insert into public.platser (forening_id, slag, beteckning, avgift) values (f, 'pplats', '1', 350) returning id into p1;
  perform pg_temp.nekas(format('insert into public.platser (forening_id, slag, beteckning) values (%L, ''garage'', ''1'')', f), 'samma garageplats lades in två gånger');
  perform pg_temp.nekas('insert into public.platser (forening_id, slag, beteckning) values (''20000000-0000-0000-0000-00000000000b'', ''garage'', ''9'')', 'en plats lades in i en annan förening');
  insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn, fran) values (f, g1, '1101', 'Nils Ek', pg_temp.idag() - 400) returning id into h;
  perform pg_temp.nekas(format('insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn) values (%L, %L, ''1102'', ''Någon Annan'')', f, g1), 'två fick samma plats');
  update public.platsinnehav set till = pg_temp.idag() + 10 where id = h;
  perform pg_temp.nekas(format('insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn, fran) values (%L, %L, ''1102'', ''Någon Annan'', pg_temp.idag() + 5)', f, g1), 'två hade platsen samma vecka');
  insert into public.platsregler (forening_id, regler, vid_nej, svarsdagar) values (f, 'En plats per lägenhet.', 'sist', 7);
  insert into public.platsko (forening_id, slag, lagenhet, namn, kodatum) values (f, 'garage', '1301', 'Först Ström', pg_temp.idag() - 300);
  insert into public.platsko (forening_id, slag, lagenhet, namn, kodatum) values (f, 'garage', '1302', 'Andra Ström', pg_temp.idag() - 200);
  perform pg_temp.nekas(format('insert into public.platsko (forening_id, slag, lagenhet, namn, kodatum) values (%L, ''garage'', ''1'', ''X'', pg_temp.idag() + 1)', f), 'ett ködatum framåt i tiden');
  perform pg_temp.nekas(format('insert into public.platsko (forening_id, slag, lagenhet, namn, kodatum) values (%L, ''garage'', ''0902'', ''birgitta holm'', pg_temp.idag() - 900)', f), 'ordföranden gav sig själv ett gammalt ködatum');
  perform pg_temp.nekas(format('insert into public.platsko (forening_id, slag, lagenhet, namn, status) values (%L, ''garage'', ''1'', ''X'', ''ja'')', f), 'en rad lades in som redan erbjuden');
  insert into public.platsko (forening_id, slag, lagenhet, namn) values (f, 'garage', '0902', 'Birgitta Holm');
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare n text := pg_temp.nyckel('20000000-0000-0000-0000-00000000000a'); r record; m jsonb;
begin
  m := public.platskoer(n);
  if m #>> '{koer,0,slag}' <> 'pplats' or m #>> '{koer,1,ko}' <> '3' or (m #>> '{koer,1,laddning}')::boolean is not true or m ->> 'regler' <> 'En plats per lägenhet.' then raise exception 'FEL: de boende ser fel köer: %', m; end if;
  if m::text like '%Ström%' then raise exception 'FEL: de boende ser vem som står i kön'; end if;
  select * into r from public.stall_i_ko(n, 'garage', ' 1401 ', 'Karin Berg', true, 'Helst nära porten', 'karin@exempel.se', true);
  if r.nummer <> 4 or r.lank !~ '^[0-9a-f]{64}$' then raise exception 'FEL: Karin fick nummer % i kön', r.nummer; end if;
  insert into lankar values ('garage', r.lank);
  m := public.min_koplats(r.lank);
  if (m ->> 'nummer')::int <> 4 or (m ->> 'antal')::int <> 4 or m ->> 'status' <> 'star' or m ->> 'plats' is not null then raise exception 'FEL: Karin ser fel om sin plats i kön: %', m; end if;
  perform pg_temp.nekas(format('select * from public.stall_i_ko(%L, ''bat'', ''1'', ''Karin Berg'')', n), 'någon ställde sig i kö till båtplatser som inte finns');
  perform pg_temp.nekas(format('select * from public.stall_i_ko(%L, ''garage'', '' '', ''Karin Berg'')', n), 'en rad i kön utan lägenhet');
  perform pg_temp.nekas('select * from public.stall_i_ko(''finnsinte'', ''garage'', ''1'', ''Karin Berg'')', 'fel nyckel gick in i kön');
  perform pg_temp.nekas(format('select public.svara_om_plats(%L, true)', r.lank), 'ett svar utan erbjudande');
  perform pg_temp.nekas(format('select public.min_koplats(%L)', repeat('a', 64)), 'en påhittad länk fungerade');
  perform pg_temp.nekas('select * from public.platsko', 'en utloggad läser kön');
  perform pg_temp.nekas('select * from public.platslankar', 'en utloggad läser länkarna');
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; g2 uuid; g1 uuid; p1 uuid; k1 uuid; k2 uuid; k4 uuid; eg uuid; x public.platsko;
begin
  select id into g1 from public.platser where forening_id = f and slag = 'garage' and beteckning = '1';
  select id into g2 from public.platser where forening_id = f and slag = 'garage' and beteckning = '2';
  select id into p1 from public.platser where forening_id = f and slag = 'pplats' and beteckning = '1';
  select id into k1 from public.platsko where lagenhet = '1301'; select id into k2 from public.platsko where lagenhet = '1302';
  select id into k4 from public.platsko where lagenhet = '1401'; select id into eg from public.platsko where lagenhet = '0902' and slag = 'garage';
  perform pg_temp.nekas(format('update public.platsko set status = ''ja'', plats_id = %L where id = %L', g2, k2), 'styrelsen skrev ett ja direkt i tabellen');
  perform pg_temp.nekas(format('update public.platsko set status = ''klar'' where id = %L', k2), 'en rad blev klar utan plats');
  perform pg_temp.nekas(format('update public.platsko set kodatum = pg_temp.idag() - 1000 where id = %L', eg), 'ordföranden ändrade sitt eget ködatum');
  perform pg_temp.nekas(format('select public.erbjud_plats(%L, %L, pg_temp.idag() + 7)', k2, g2), 'nummer två fick platsen utan skäl');
  perform pg_temp.nekas(format('select public.erbjud_plats(%L, %L, pg_temp.idag() + 7, ''Jag vill ha den'')', eg, g2), 'ordföranden gick före i kön');
  perform pg_temp.nekas(format('select public.erbjud_plats(%L, %L, pg_temp.idag() + 7)', k1, p1), 'en p-plats erbjöds i garagekön');
  perform pg_temp.nekas(format('select public.erbjud_plats(%L, %L, pg_temp.idag() - 1)', k1, g2), 'ett erbjudande som redan gått ut');
  perform public.erbjud_plats(k1, g2, pg_temp.idag() + 7);
  perform pg_temp.nekas(format('select public.erbjud_plats(%L, %L, pg_temp.idag() + 7, ''Behöver den'')', k2, g2), 'samma plats erbjöds till två');
  perform pg_temp.nekas(format('select public.lamna_over_plats(%L, pg_temp.idag())', k1), 'platsen lämnades över utan ja');
  perform pg_temp.nekas(format('update public.platsko set status = ''ute'' where id = %L', k1), 'en med erbjudande ströks utan att det togs tillbaka');
  -- Ett nej ställer den boende sist, för så har föreningen bestämt. Sedan är nummer två först till just den platsen.
  perform public.skriv_in_platssvar(k1, false);
  select * into x from public.platsko where id = k1;
  if x.status <> 'star' or x.kodatum <> pg_temp.idag() or x.antal_nej <> 1 or not g2 = any (x.nej_platser) or x.plats_id is not null then raise exception 'FEL: nejet skrevs in fel: %', x; end if;
  perform public.erbjud_plats(k2, g2, pg_temp.idag() + 7);
  perform public.skriv_in_platssvar(k2, true);
  perform public.lamna_over_plats(k2, pg_temp.idag(), true);
  if not exists (select 1 from public.platsinnehav where plats_id = g2 and lagenhet = '1302' and till is null and momsklausul) then raise exception 'FEL: platsen kom inte till den som tackade ja'; end if;
  if (select status from public.platsko where id = k2) <> 'klar' then raise exception 'FEL: raden i kön är inte klar'; end if;
  perform pg_temp.nekas(format('update public.platsko set namn = ''Annan'' where id = %L', k2), 'en avslutad rad ändrades');
  perform pg_temp.nekas(format('select public.erbjud_plats(%L, %L, pg_temp.idag() + 7)', eg, g2), 'en upptagen plats erbjöds');
  -- Garage 1 blir ledigt om tio dagar. Karin får det före Birgitta, med ett skäl, och svarar själv med sin länk.
  perform public.erbjud_plats(k4, g1, pg_temp.idag() + 5, 'Behöver ladda bilen, och platsen har laddare');
  if (select skal from public.platsko where id = k4) is null then raise exception 'FEL: skälet sparades inte'; end if;
  if public.platslank(k4) <> (select lank from lankar where vad = 'garage') then raise exception 'FEL: styrelsens länk är inte den boendes'; end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare l text := (select lank from lankar where vad = 'garage'); m jsonb;
begin
  m := public.min_koplats(l);
  if m ->> 'status' <> 'erbjuden' or m #>> '{plats,beteckning}' <> '1' or (m #>> '{plats,ledig_fran}')::date <> pg_temp.idag() + 11 or m::text like '%laddare%' then raise exception 'FEL: Karin ser fel erbjudande: %', m; end if;
  perform public.svara_om_plats(l, true);
  perform pg_temp.nekas(format('select public.svara_om_plats(%L, false)', l), 'ett svar ändrades efteråt');
  perform pg_temp.nekas(format('select public.lamna_platsko(%L)', l), 'kön lämnades efter ett ja');
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare k4 uuid; eg uuid;
begin
  select id into k4 from public.platsko where lagenhet = '1401'; select id into eg from public.platsko where lagenhet = '0902' and slag = 'garage';
  perform pg_temp.nekas(format('select public.lamna_over_plats(%L, pg_temp.idag() + 2)', k4), 'platsen lämnades över medan någon annan hade den');
  perform public.lamna_over_plats(k4, pg_temp.idag() + 11);
  update public.platsko set status = 'ute' where id = eg;
  if (select avslutad from public.platsko where id = eg) is null then raise exception 'FEL: dagen saknas när någon lämnar kön'; end if;
  update public.platsko set status = 'star' where id = eg;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000751"}', true) \g /dev/null
do $$
begin
  if not exists (select 1 from public.platsko) or not exists (select 1 from public.platsinnehav) then raise exception 'FEL: revisorn ser inte platserna'; end if;
  update public.platser set avgift = 1;
  if exists (select 1 from public.platser where avgift = 1) then raise exception 'FEL: revisorn ändrade en avgift'; end if;
  perform pg_temp.nekas(format('select public.platslank(%L)', (select id from public.platsko limit 1)), 'revisorn fick en boendes länk');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.platser) or exists (select 1 from public.platsko) or exists (select 1 from public.platsinnehav) or exists (select 1 from public.platsregler) then raise exception 'FEL: Bengt i Brf Eken ser platserna i Brf Linden'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; bort int; g2 uuid := (select id from public.platser where slag = 'garage' and beteckning = '2'); k uuid;
begin
  -- Mejlen: en påhittad utgång i stället för Brevo, så att texten och länken går att läsa.
  create schema net;
  create table net.ut (kropp jsonb);
  create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $f$ insert into net.ut values (body); select 1::bigint $f$;
  create schema vault;
  create view vault.decrypted_secrets as select 'brevo_api_key'::text as name, 'prov'::text as decrypted_secret;
  k := (select id from public.platsko where lagenhet = '1401');
  update public.platsko set svara_senast = pg_temp.idag() + 5 where id = k;
  if not (public.plats_mejl(k, 'mottaget') and public.plats_mejl(k, 'erbjudande') and public.plats_mejl(k, 'taget') and public.plats_mejl(k, 'plats')) then raise exception 'FEL: mejlen till den som står i kön gick inte iväg'; end if;
  if (select count(*) from net.ut where kropp ->> 'htmlContent' like '%?plats=' || (select lank from lankar where vad = 'garage') || '%' and kropp #>> '{to,0,email}' = 'karin@exempel.se') <> 4
     or not exists (select 1 from net.ut where kropp ->> 'subject' = 'Du får ett erbjudande om garageplats' and kropp ->> 'htmlContent' like '%erbjuder dig garageplats.%senast%') then
    raise exception 'FEL: mejlen är fel: %', (select string_agg(kropp ->> 'subject', ', ') from net.ut); end if;
  if public.plats_mejl((select id from public.platsko where lagenhet = '1301'), 'plats') then raise exception 'FEL: ett mejl gick till någon utan adress'; end if;
  update public.platsinnehav set till = pg_temp.idag() - 800, fran = null where plats_id = g2;
  update public.platsko set avslutad = pg_temp.idag() - 400 where lagenhet = '1302';
  bort := public.rensa_platser();
  if bort <> 2 then raise exception 'FEL: gallringen av platser tog %', bort; end if;
  raise notice 'ok 77: platserna, kön, erbjudandet, svaret från den boende och överlämningen, och ingen går före utan skäl';
end $$;

-- ---------------------------------------------------------------- 78. Styrelsen når varandra
update public.personer set epost = 'birgitta@exempel.se' where id = '10000000-0000-0000-0000-0000000000a1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-00000000000a'; n int;
begin
  if public.satt_min_telefon('  070-123  45 67 ') <> '070-123 45 67' then raise exception 'FEL: numret sparades inte som det skrevs'; end if;
  perform pg_temp.nekas('select public.satt_min_telefon(''ring mig'')', 'ett nummer utan siffror gick att spara');
  perform pg_temp.nekas('select public.satt_min_telefon(''(((((((('')', 'ett nummer med bara tecken gick att spara');
  perform pg_temp.nekas('select public.satt_min_telefon(''070123456?body=x'')', 'ett nummer med annat än siffror gick att spara');
  perform pg_temp.nekas('update public.personer set telefon = ''112'' where auth_user_id = auth.uid()', 'numret gick att skriva förbi kontrollen');
  perform pg_temp.nekas('update public.personer set epost = ''nagon@annan.se'' where auth_user_id = auth.uid()', 'någon bytte sin egen e-post');
  perform pg_temp.nekas('select telefon from public.personer', 'numren gick att läsa direkt ur tabellen');
  select count(*) into n from public.styrelsens_kontakt(f);
  if n <> (select count(distinct r.person_id) from public.roller r where r.forening_id = f and r.roll <> 'boende' and r.mandat_fran <= pg_temp.idag() and (r.mandat_till is null or r.mandat_till >= pg_temp.idag())) then
    raise exception 'FEL: kontaktlistan har % personer', n; end if;
  if not exists (select 1 from public.styrelsens_kontakt(f) where person_id = '10000000-0000-0000-0000-0000000000a1' and telefon = '070-123 45 67' and epost = 'birgitta@exempel.se') then
    raise exception 'FEL: Birgittas nummer saknas'; end if;
  if exists (select 1 from public.styrelsens_kontakt(f) where person_id = '10000000-0000-0000-0000-0000000000d1') then raise exception 'FEL: den som har lämnat står kvar i kontaktlistan'; end if;
  if exists (select 1 from public.styrelsens_kontakt('20000000-0000-0000-0000-00000000000b')) then raise exception 'FEL: Birgitta ser en annan styrelses nummer'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.styrelsens_kontakt('20000000-0000-0000-0000-00000000000a')) then raise exception 'FEL: den som har lämnat ser styrelsens nummer'; end if;
  perform pg_temp.nekas('select public.satt_min_telefon(''070-765 43 21'')', 'den som har lämnat lade in ett nummer');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.styrelsens_kontakt('20000000-0000-0000-0000-00000000000a')) then raise exception 'FEL: Bengt i Brf Eken ser numren i Brf Linden'; end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true) \g /dev/null
do $$
begin
  perform pg_temp.nekas('select * from public.styrelsens_kontakt(''20000000-0000-0000-0000-00000000000a'')', 'någon utan inloggning läste numren');
  perform pg_temp.nekas('select public.satt_min_telefon(''070-765 43 21'')', 'någon utan inloggning sparade ett nummer');
end $$;
reset role;
do $$
declare svar jsonb;
begin
  if exists (select 1 from public.logg where andrade_falt::text like '%telefon%' and tabell = 'personer') then raise exception 'FEL: ett privat nummer syns i loggen'; end if;
  insert into public.personer (id, namn, telefon) values ('10000000-0000-0000-0000-000000000781', 'Tor Tidigare', '070-765 43 21');
  insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till) values ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000781', 'suppleant', pg_temp.idag() - 400, pg_temp.idag() - 1);
  svar := public.rensa_egna_uppgifter();
  if (svar ->> 'telefonnummer')::int <> 1 or (select telefon from public.personer where id = '10000000-0000-0000-0000-000000000781') is not null then raise exception 'FEL: numret låg kvar efter uppdraget: %', svar; end if;
  if (select telefon from public.personer where id = '10000000-0000-0000-0000-0000000000a1') is null then raise exception 'FEL: numret togs bort under uppdraget'; end if;
  raise notice 'ok 78: styrelsen ser varandras nummer och e-post, ingen annan gör det, och numret försvinner med uppdraget';
end $$;

-- ---------------------------------------------------------------- 79. Mejlkön: inget mejl försvinner, och koderna får plats
do $$
declare
  f uuid := '20000000-0000-0000-0000-00000000000a'; v_id uuid; j jsonb; n int; m public.mejlko; v_ny uuid; v_pren uuid;
begin
  -- Prov 77 har redan lagt upp en påhittad utgång. Svaren från Brevo skrivs här för hand.
  create table net._http_response (id bigint, status_code int, content text, error_msg text, timed_out boolean, created timestamptz default now());
  drop function net.http_post(text, jsonb, jsonb, int);
  create sequence net.nr start 1000;
  create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $f$ insert into net.ut values (body); select nextval('net.nr') $f$;
  delete from public.mejlko; delete from net.ut;
  update public.brev_installningar set varde = '20' where nyckel = 'mejl_per_dygn';
  update public.brev_installningar set varde = '10' where nyckel = 'mejl_till_koder';
  if public.mejlko_tak('person') <> 10 or public.mejlko_tak('nyhet') <> 8 then raise exception 'FEL: dygnsgränsen räknas fel'; end if;

  -- Ett mejl till en person lämnas direkt, och är klart först när Brevo har svarat.
  if not public.brev_skicka('anna@exempel.se', 'Anna', 'Prov', '<p>Hej</p>') then raise exception 'FEL: mejlet togs inte emot av kön'; end if;
  select * into m from public.mejlko;
  if m.status <> 'lamnat' or m.epost is null then raise exception 'FEL: mejlet lämnades inte direkt: %', m.status; end if;
  if (select kropp #>> '{headers,idempotencyKey}' from net.ut) <> m.id::text then raise exception 'FEL: mejlet saknar engångsnyckel'; end if;
  insert into net._http_response (id, status_code, content) values (m.svar_id, 201, '{"messageId":"x"}');
  perform public.skicka_mejlko();
  select * into m from public.mejlko;
  if m.status <> 'framme' or m.epost is not null or m.html is not null then raise exception 'FEL: adressen eller texten ligger kvar när mejlet är framme'; end if;

  -- Brevo har tillfälligt fel: mejlet ligger kvar och försöker igen med samma engångsnyckel.
  delete from public.mejlko; delete from net.ut;
  perform public.brev_skicka('anna@exempel.se', 'Anna', 'Prov', '<p>Hej</p>');
  insert into net._http_response (id, status_code, content) select svar_id, 503, 'nere' from public.mejlko;
  perform public.skicka_mejlko();
  select * into m from public.mejlko;
  if m.status <> 'vantar' or m.nasta <= now() or m.epost is null then raise exception 'FEL: ett tillfälligt fel gav inget nytt försök: %', m.status; end if;
  update public.mejlko set nasta = now();
  perform public.skicka_mejlko();
  if (select count(*) from net.ut) <> 2 or (select count(distinct kropp #>> '{headers,idempotencyKey}') from net.ut) <> 1 then raise exception 'FEL: det nya försöket är inte samma mejl'; end if;

  -- Fel adress: mejlet är slut, felet syns, men adressen sparas inte.
  insert into net._http_response (id, status_code, content) select svar_id, 400, '{"code":"invalid_parameter","message":"anna@exempel.se is not valid"}' from public.mejlko;
  perform public.skicka_mejlko();
  select * into m from public.mejlko;
  if m.status <> 'fel' or m.fel like '%anna@%' or m.epost is not null then raise exception 'FEL: ett mejl med fel adress hanteras fel: % %', m.status, m.fel; end if;

  -- Slut på mejl för dagen: hela kön väntar i stället för att kasta mejl efter mejl.
  delete from public.mejlko; delete from net.ut;
  perform public.brev_skicka('anna@exempel.se', 'Anna', 'Ett', '<p>Hej</p>');
  insert into net._http_response (id, status_code, content) select svar_id, 402, '{"code":"not_enough_credits"}' from public.mejlko;
  perform public.skicka_mejlko();
  if not public.brev_skicka('bo@exempel.se', 'Bo', 'Två', '<p>Hej</p>') then raise exception 'FEL: kön tog inte emot mejlet under pausen'; end if;
  if (select count(*) from net.ut) <> 1 or (select count(*) from public.mejlko where status = 'vantar') <> 2 then raise exception 'FEL: kön stannade inte när mejlen var slut'; end if;
  update public.mejlko set stopp = now() - interval '1 minute', nasta = now() where stopp is not null;
  perform public.skicka_mejlko();
  if (select count(*) from net.ut) <> 3 then raise exception 'FEL: kön kom inte i gång igen'; end if;

  -- En nyhet till tolv boende: åtta får plats i dag, och ett svar till en enskild går ändå fram.
  delete from public.mejlko; delete from net.ut; delete from public.nyhetsmejl where forening_id = f;
  for n in 1..12 loop
    v_pren := gen_random_uuid();
    insert into public.nyhetsmejl (id, forening_id, epost, lank_hash, bekraftad) values (v_pren, f, 'boende' || n || '@exempel.se', sha256(convert_to(public.nyhetsnyckel(v_pren), 'UTF8')), now());
  end loop;
  insert into public.nyheter (forening_id, rubrik, text) values (f, 'Vattnet', 'Avstängt på tisdag.') returning id into v_ny;
  insert into public.mejlko (slag, nyhet_id, prenumerant_id, giltig_till) select 'nyhet', v_ny, x.id, now() + interval '10 days' from public.nyhetsmejl x where x.forening_id = f;
  perform public.skicka_mejlko();
  if (select count(*) from net.ut) <> 8 then raise exception 'FEL: % nyhetsmejl lämnades, inte 8', (select count(*) from net.ut); end if;
  if not exists (select 1 from net.ut where kropp ->> 'htmlContent' like '%Avstängt på tisdag.%' and kropp #>> '{headers,List-Unsubscribe}' like '<%?nyheter=%>') then raise exception 'FEL: nyhetsmejlet saknar text eller länk för att sluta'; end if;
  perform public.brev_skicka('anna@exempel.se', 'Anna', 'Svar', '<p>Hej</p>');
  if (select count(*) from net.ut) <> 9 then raise exception 'FEL: ett enskilt mejl fick vänta på en nyhet'; end if;

  -- Den som slutar följa får inget mer. Tas nyheten bort går resten aldrig iväg.
  delete from public.nyhetsmejl where id = (select prenumerant_id from public.mejlko where status = 'vantar' and slag = 'nyhet' order by skapad limit 1);
  update public.mejlko set lamnat = now() - interval '25 hours' where status = 'lamnat';
  insert into net._http_response (id, status_code, content, created) select svar_id, 201, '{}', now() from public.mejlko where status = 'lamnat';
  perform public.skicka_mejlko();
  if (select count(*) from public.mejlko where status = 'struket') <> 1 or (select count(*) from net.ut) <> 12 then raise exception 'FEL: någon som slutat följa fick nyheten, eller så stannade kön: %', (select count(*) from net.ut); end if;

  -- Mejl som aldrig får svar blir till sist fel, och gammalt tas bort.
  update public.mejlko set lamnat = now() - interval '1 hour', forsok = 8, svar_id = null where status = 'lamnat';
  perform public.mejlko_svar();
  if exists (select 1 from public.mejlko where status in ('lamnat', 'vantar')) then raise exception 'FEL: ett mejl utan svar ligger kvar'; end if;
  update public.mejlko set klar = now() - interval '31 days';
  perform public.rensa_mejlko();
  if exists (select 1 from public.mejlko) then raise exception 'FEL: gamla mejl ligger kvar'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$
declare j jsonb; f uuid := '20000000-0000-0000-0000-00000000000a';
begin
  perform pg_temp.nekas('select * from public.mejlko', 'en ordförande läste mejlkön');
  perform pg_temp.nekas('select public.skicka_mejlko()', 'en ordförande körde mejlkön');
  perform pg_temp.nekas('select public.brev_koa(''person'', ''1 day'', ''a@b.se'', null, ''x'', ''y'')', 'en ordförande lade ett eget mejl i kön');
  j := public.publicera_nyhet(f, 'Städdag', 'Klockan tio.', null, true);
  if (j ->> 'mejlade')::int <> 11 or (j ->> 'dagar')::int <> 2 then raise exception 'FEL: nyheten säger fel om mejlen: %', j; end if;
  if (select framme + vantar + fel from public.nyhetsmejl_lage(f) where nyhet_id = (j ->> 'id')::uuid) <> 11 then raise exception 'FEL: styrelsen ser inte hur långt mejlen har kommit'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
begin
  if exists (select 1 from public.nyhetsmejl_lage('20000000-0000-0000-0000-00000000000a')) then raise exception 'FEL: Bengt i Brf Eken ser mejlen i Brf Linden'; end if;
end $$;
reset role;
do $$ begin raise notice 'ok 79: inget mejl försvinner, koderna får plats och adresserna ligger inte kvar'; end $$;

-- ---------------------------------------------------------------- 80. Vägen in: två registreringar, ny förstalänk och byte av uppdrag
set local role anon;
do $$
begin
  perform public.anmal_intresse('Brf Nyporten', 20, 'Nora Ny', 'ordforande', 'nora@exempel.se', '', '', '769600-2201');
  perform public.anmal_intresse('Brf Nyporten', 24, 'Nora Nyqvist', 'kassor', 'nora@exempel.se', '08-465 004 10', 'Rättat antal', '769600-2201');
  perform public.anmal_intresse('Brf Andra Porten', 12, 'Nora Nyqvist', 'kassor', 'nora@exempel.se', '', '', '769600-2219');
end $$;
reset role;
do $$
declare a public.intresseanmalningar;
begin
  if (select count(*) from public.intresseanmalningar where epost = 'nora@exempel.se') <> 2 then raise exception 'FEL: två föreningar från samma person blev inte två registreringar'; end if;
  select * into a from public.intresseanmalningar where epost = 'nora@exempel.se' and orgnr = '769600-2201';
  if a.namn <> 'Nora Nyqvist' or a.hushall <> 24 or a.roll <> 'kassor' or a.telefon is null then raise exception 'FEL: den rättade registreringen kastades: %', a; end if;
end $$;
create temp table lank80 (n int, forening uuid, nyckel text, epost text, mejl text);
grant select, insert on lank80 to authenticated;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000008001', 'nora.ny@exempel.se'), ('00000000-0000-0000-0000-000000008002', 'olle@exempel.se');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad"}', true) \g /dev/null
do $$
declare a uuid := (select r.id from public.admin_registreringar() r where r.orgnr = '769600-2201');
begin
  insert into lank80 select 1, * from public.admin_godkann_anmalan(a, 'kassor', true);
  if (select r.tackat_ja from public.admin_registreringar() r where r.id = a) or (select r.lank_till from public.admin_registreringar() r where r.id = a) < now() then raise exception 'FEL: listan säger fel om vem som har tackat ja'; end if;
  insert into lank80 select 2, * from public.admin_ny_forsta_lank(a, ' Nora.Ny@exempel.se ');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true) \g /dev/null
do $$ begin perform pg_temp.nekas(format('select * from public.admin_ny_forsta_lank(%L)', gen_random_uuid()), 'en ordförande skapade en förstalänk'); end $$;
-- Den gamla länken är död. Den nya fungerar med den rättade adressen, och firmateckningen är kvar.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000008001"}', true) \g /dev/null
do $$
declare f uuid := (select forening from lank80 where n = 1); k text; r uuid;
begin
  begin perform public.tacka_ja((select nyckel from lank80 where n = 1), 'Nora Nyqvist'); raise exception 'FEL: den gamla länken fungerar fortfarande';
  exception when invalid_parameter_value then null; end;
  perform public.tacka_ja((select nyckel from lank80 where n = 2), 'Nora Nyqvist');
  if not public.far_hantera_roller(f) then raise exception 'FEL: den nya länken tappade firmateckningen'; end if;
  k := public.bjud_in(f, 'ledamot', 'olle@exempel.se');
  insert into lank80 values (3, f, k, 'olle@exempel.se', '');
  select id into r from public.roller where forening_id = f and person_id = public.min_person_id();
  begin perform public.byt_uppdrag(r, 'ledamot'); raise exception 'FEL: någon bytte sitt eget uppdrag'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad"}', true) \g /dev/null
do $$
begin
  begin perform public.admin_ny_forsta_lank((select r.id from public.admin_registreringar() r where r.orgnr = '769600-2201')); raise exception 'FEL: en ny förstalänk skapades fast någon har tackat ja';
  exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000008002"}', true) \g /dev/null
do $$ begin perform public.tacka_ja((select nyckel from lank80 where n = 3), 'Olle Ny'); end $$;
reset role;
-- Olle har suttit ett år och blir ordförande. Det gamla uppdraget står kvar i historiken.
update public.roller set mandat_fran = pg_temp.idag() - 365 where person_id = (select id from public.personer where namn = 'Olle Ny');
set local role authenticated;
do $$
declare r uuid := (select id from public.roller where person_id = public.min_person_id());
begin
  begin perform public.byt_uppdrag(r, 'ordforande'); raise exception 'FEL: en ledamot gjorde sig till ordförande'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000008001"}', true) \g /dev/null
do $$
declare f uuid := (select forening from lank80 where n = 1); r uuid := (select x.id from public.roller x join public.personer p on p.id = x.person_id where p.namn = 'Olle Ny');
begin
  begin perform public.byt_uppdrag(r, 'revisor'); raise exception 'FEL: en ledamot blev revisor'; exception when invalid_parameter_value then null; end;
  perform public.byt_uppdrag(r, 'ordforande');
  if (select count(*) from public.roller x where x.person_id = (select person_id from public.roller where id = r)) <> 2
     or (select mandat_till from public.roller where id = r) <> pg_temp.idag() - 1
     or not exists (select 1 from public.roller x where x.forening_id = f and x.roll = 'ordforande' and x.mandat_fran = pg_temp.idag() and x.mandat_till is null) then
    raise exception 'FEL: bytet av uppdrag blev fel';
  end if;
  -- Samma uppdrag igen, senare: den gamla tiden skrivs inte över.
  insert into lank80 values (4, f, public.bjud_in(f, 'ledamot', 'olle@exempel.se'), 'olle@exempel.se', '');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000008002"}', true) \g /dev/null
do $$
begin
  perform public.tacka_ja((select nyckel from lank80 where n = 4));
  if (select count(*) from public.roller where person_id = public.min_person_id() and roll = 'ledamot') <> 2 then raise exception 'FEL: det gamla uppdraget skrevs över'; end if;
end $$;
reset role;
do $$ begin raise notice 'ok 80: registreringar rättas, förstalänken går att göra om och uppdrag går att byta'; end $$;

-- 81. Pengarna: en avvisad faktura går att lägga in igen, en attesterad går att stoppa, den egna varningen gäller direkt,
--     nummer och namn som pekar åt olika håll stoppas, och en felskriven leverantör går att rätta och ta bort.
reset role;
insert into public.foreningar (id, namn, orgnr, typ, verifierad) values ('20000000-0000-0000-0000-000000000081', 'Brf Slanten', '769600-8181', 'brf', now());
insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran) values
  ('20000000-0000-0000-0000-000000000081', '10000000-0000-0000-0000-000000000091', 'ordforande', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000081', '10000000-0000-0000-0000-000000000092', 'kassor', true, pg_temp.idag() - 50),
  ('20000000-0000-0000-0000-000000000081', '10000000-0000-0000-0000-000000000094', 'suppleant', false, pg_temp.idag() - 50);
insert into public.leverantorer (forening_id, namn, orgnr, bankgiro) values
  ('20000000-0000-0000-0000-000000000081', 'Takbolaget AB', '556600-8101', '811-0001'),
  ('20000000-0000-0000-0000-000000000081', 'Rörbolaget AB', '556600-8102', '811-0002');
insert into public.leverantorer (forening_id, namn) values ('20000000-0000-0000-0000-000000000081', 'Felskrivet AB');
create temp table p81 (namn text primary key, id uuid);
grant all on p81 to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-000000000081'; x uuid; y uuid;
begin
  x := public.lagg_in_faktura(g, 'Takbolaget AB', null, 'T-1', 1000, '811-0001', pg_temp.idag() + 10, null, null);
  begin perform public.lagg_in_faktura(g, 'Takbolaget AB', null, 'T-1', 1100, '811-0001', pg_temp.idag() + 10, null, null); raise exception 'FEL: samma faktura lades in två gånger';
  exception when unique_violation then null; end;
  perform public.avvisa_faktura(x, 'Fel belopp');
  y := public.lagg_in_faktura(g, 'takbolaget ab', null, 'T-1', 1100, '811-0001', pg_temp.idag() + 10, null, null);
  if (select status from public.fakturor where id = y) <> 'att_attestera' then raise exception 'FEL: en rättad faktura gick inte att lägga in igen'; end if;
  begin perform public.lagg_in_faktura(g, 'Takbolaget AB', null, 'T-1', 1100, '811-0001', pg_temp.idag() + 10, null, null); raise exception 'FEL: den rättade fakturan lades in två gånger';
  exception when unique_violation then null; end;
  insert into p81 values ('attesteras', y), ('betalas', public.lagg_in_faktura(g, 'Takbolaget AB', null, 'T-2', 900, '811-0001', pg_temp.idag() + 10, null, null));

  -- Numret hör till Takbolaget, namnet till Rörbolaget.
  begin perform public.lagg_in_faktura(g, 'Rörbolaget AB', '556600-8101', 'X-1', 500, '811-0002', pg_temp.idag() + 10, null, null); raise exception 'FEL: fakturan hamnade hos fel leverantör';
  exception when invalid_parameter_value then if sqlerrm not like '%hör till Takbolaget AB%' then raise; end if; end;
  begin perform public.lagg_in_faktura(g, 'Nytt AB', '769600-8181', 'X-2', 500, '811-0009', pg_temp.idag() + 10, null, null); raise exception 'FEL: föreningens eget nummer togs emot som leverantörens';
  exception when invalid_parameter_value then if sqlerrm not like '%föreningens eget%' then raise; end if; end;
  begin perform public.foresla_leverantor(g, 'Rörbolaget AB', '556600-8101', '811-0008'); raise exception 'FEL: förslaget hamnade hos fel leverantör';
  exception when invalid_parameter_value then null; end;

  -- Rätta en leverantör. Direkt i tabellen går det inte.
  x := (select id from public.leverantorer where forening_id = g and namn = 'Felskrivet AB');
  perform pg_temp.nekas(format('update public.leverantorer set namn = %L where id = %L', 'Annat', x), 'en leverantör döptes om förbi kontrollen');
  perform public.andra_leverantor(x, ' Rättstavat AB ', '556600-8103');
  if (select namn || orgnr from public.leverantorer where id = x) <> 'Rättstavat AB556600-8103' then raise exception 'FEL: leverantören rättades inte'; end if;
  begin perform public.andra_leverantor(x, 'Rättstavat AB', '556600-8102'); raise exception 'FEL: två leverantörer fick samma nummer';
  exception when unique_violation then null; end;
  begin perform public.ta_bort_leverantor((select id from public.leverantorer where forening_id = g and namn = 'Takbolaget AB')); raise exception 'FEL: en leverantör med fakturor togs bort';
  exception when invalid_parameter_value then null; end;
end $$;
-- Suppleanten ändrar inte husets yta och tar inte bort leverantörer.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000094"}', true) \g /dev/null
do $$
begin
  perform pg_temp.nekas('update public.foreningar set boarea = 900 where id = ''20000000-0000-0000-0000-000000000081''', 'en suppleant ändrade husets yta');
  perform pg_temp.nekas(format('select public.ta_bort_leverantor(%L)', (select id from public.leverantorer where forening_id = '20000000-0000-0000-0000-000000000081' and namn = 'Rättstavat AB')), 'en suppleant tog bort en leverantör');
end $$;
-- Ordföranden attesterar två fakturor. Den ena stoppas innan den betalas, den andra visar sig vara falsk efteråt.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$
declare g uuid := '20000000-0000-0000-0000-000000000081'; x uuid; lev uuid;
begin
  update public.foreningar set boarea = 900 where id = g;
  perform public.ta_bort_leverantor((select id from public.leverantorer where forening_id = g and namn = 'Rättstavat AB'));
  if exists (select 1 from public.leverantorer where forening_id = g and namn = 'Rättstavat AB') then raise exception 'FEL: leverantören togs inte bort'; end if;
  insert into public.attester (forening_id, faktura_id) select g, id from p81;
  if (select count(*) from public.fakturor where forening_id = g and status = 'attesterad') <> 2 then raise exception 'FEL: fakturorna attesterades inte'; end if;
  perform public.avvisa_faktura((select id from p81 where namn = 'attesteras'), 'Arbetet är inte gjort');
  if (select status from public.fakturor where id = (select id from p81 where namn = 'attesteras')) <> 'avvisad' then raise exception 'FEL: en attesterad faktura gick inte att stoppa'; end if;
  perform public.faktura_betald((select id from p81 where namn = 'betalas'));
  begin perform public.avvisa_faktura((select id from p81 where namn = 'betalas'), 'Ångrar mig'); raise exception 'FEL: en betald faktura avvisades';
  exception when invalid_parameter_value then null; end;
  perform public.misstankt_bedrageri((select id from p81 where namn = 'betalas'), 'Bolaget finns inte');
  if (select (status, misstankt, betald is not null)::text from public.fakturor where id = (select id from p81 where namn = 'betalas')) <> '(attesterad,t,t)' then raise exception 'FEL: den betalda fakturan ändrade status'; end if;
  if (select blockerad from public.leverantorer where forening_id = g and namn = 'Takbolaget AB') is null then raise exception 'FEL: leverantören spärrades inte'; end if;
  -- Ett falskt bankgiro i en känd leverantörs namn. Nästa faktura dit stoppas direkt, vem den än säger sig komma från.
  x := public.lagg_in_faktura(g, 'Rörbolaget AB', null, 'R-1', 700, '666-0001', pg_temp.idag() + 10, null, null);
  perform public.misstankt_bedrageri(x, 'Rörbolaget har inte bytt bankgiro');
  if (select blockerad from public.leverantorer where forening_id = g and namn = 'Rörbolaget AB') is not null then raise exception 'FEL: den riktiga leverantören spärrades'; end if;
  x := public.lagg_in_faktura(g, 'Helt Annat AB', null, 'H-1', 700, '666-0001', pg_temp.idag() + 10, null, null);
  if (select (status, sparr_typ)::text from public.fakturor where id = x) <> '(sparrad,varnat_bankgiro)' or (select sparr_skal from public.fakturor where id = x) not like 'Styrelsen har tidigare avvisat%' then raise exception 'FEL: föreningens egen varning gällde inte direkt'; end if;
  -- Den riktiga leverantörens vanliga bankgiro är orört.
  x := public.lagg_in_faktura(g, 'Rörbolaget AB', null, 'R-2', 700, '811-0002', pg_temp.idag() + 10, null, null);
  if (select status from public.fakturor where id = x) <> 'att_attestera' then raise exception 'FEL: den riktiga leverantören stoppades'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.varnade_bankgiron where bankgiro = '666-0001') then raise exception 'FEL: andra föreningar varnades innan någon hade bekräftat'; end if;
  raise notice 'ok 81: fakturor rättas och stoppas, den egna varningen gäller direkt och leverantörer går att rätta';
end $$;

-- ---------------------------------------------------------------- 82. Mötena
-- En inspelning som pågår avslutas bara av den som spelar in, det som är klart står kvar som det skrevs,
-- styrelsen läser sina möten också i läsläget, och stämman går att ändra, ställa in och kalla till på nytt.
reset role;
insert into public.foreningar (id, namn, orgnr, typ, verifierad) values
  ('20000000-0000-0000-0000-000000000082', 'Brf Klubban', '769600-8282', 'brf', now()),
  ('20000000-0000-0000-0000-000000000083', 'Vägens samfällighetsförening', '717900-8383', 'samfallighet', now());
insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran, mandat_till) values
  ('20000000-0000-0000-0000-000000000082', '10000000-0000-0000-0000-000000000091', 'ordforande', true, pg_temp.idag() - 50, null),
  ('20000000-0000-0000-0000-000000000082', '10000000-0000-0000-0000-000000000092', 'kassor', true, pg_temp.idag() - 50, null),
  ('20000000-0000-0000-0000-000000000082', '10000000-0000-0000-0000-000000000093', 'ledamot', false, pg_temp.idag() - 50, pg_temp.idag() - 5),
  ('20000000-0000-0000-0000-000000000082', '10000000-0000-0000-0000-000000000095', 'revisor', false, pg_temp.idag() - 50, null),
  ('20000000-0000-0000-0000-000000000083', '10000000-0000-0000-0000-000000000091', 'ordforande', true, pg_temp.idag() - 50, null);
create temp table p82 (namn text primary key, id uuid);
grant all on p82 to authenticated;
insert into p82 values ('idag', gen_random_uuid()), ('forut', gen_random_uuid());
insert into public.moten (id, forening_id, typ, datum, dagordning, planerat_av)
select id, '20000000-0000-0000-0000-000000000082', 'styrelsemote',
       case namn when 'idag' then now() else ((pg_temp.idag() - 10) + time '18:30') at time zone 'Europe/Stockholm' end,
       '["Mötets öppnande", "Anmälan av beslut mellan möten", "Taket", "Mötets avslutande"]', '10000000-0000-0000-0000-000000000091' from p82;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$
declare i uuid := public.starta_inspelning((select id from p82 where namn = 'idag'), 'inspelning', true);
begin
  insert into p82 values ('insp', i);
  if to_regclass('storage.objects') is null then
    perform public.lagg_till_inspelningsdel(i, 1, '20000000-0000-0000-0000-000000000082/' || i || '/1.webm', 0, 300);
  end if;
end $$;
reset role;
insert into public.inspelningsdelar (forening_id, inspelning_id, nr, filvag, start_sekund, sekunder)
select '20000000-0000-0000-0000-000000000082', id, 1, '20000000-0000-0000-0000-000000000082/' || id || '/1.webm', 0, 300 from p82 where namn = 'insp'
on conflict do nothing;

-- Kassören kan inte avsluta, ta bort eller ta bort mötet medan ordföranden spelar in.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare i uuid := (select id from p82 where namn = 'insp'); m uuid := (select id from p82 where namn = 'idag');
begin
  begin perform public.avsluta_inspelning(i, 1); raise exception 'FEL: en annan enhet avslutade inspelningen';
  exception when invalid_parameter_value then if sqlerrm not like '%på en annan enhet%' then raise; end if; end;
  begin perform public.ta_bort_inspelning(i); raise exception 'FEL: en annan enhet tog bort inspelningen';
  exception when invalid_parameter_value then null; end;
  begin perform public.ta_bort_mote(m); raise exception 'FEL: mötet togs bort medan det spelades in';
  exception when invalid_parameter_value then null; end;
  perform public.inspelning_lever(i);
end $$;
reset role;
update public.motesinspelningar set senast_liv = now() - interval '20 minutes' where id = (select id from p82 where namn = 'insp');
update public.inspelningsdelar set skapad = now() - interval '20 minutes' where inspelning_id = (select id from p82 where namn = 'insp');
set local role authenticated;
do $$
declare i uuid := (select id from p82 where namn = 'insp');
begin
  -- Kassören håller inte inspelningen vid liv. När den har varit tyst i tio minuter kan vem som helst i styrelsen avsluta den.
  perform public.inspelning_lever(i);
  if (select senast_liv from public.motesinspelningar where id = i) > now() - interval '15 minutes' then raise exception 'FEL: en annan enhet höll inspelningen vid liv'; end if;
  perform public.avsluta_inspelning(i, 1);
  perform public.spara_inspelningstext(i, 1, '[18.00] Vi tar taket.');
  perform public.spara_protokollforslag(i, '{"punkter":[{"rubrik":"Mötets öppnande","text":"Ordföranden öppnade mötet.","beslut":[]},{"rubrik":"Taket","text":"Taket diskuterades.","beslut":[{"text":"Laga taket"}]}],"oklart":[]}');
  insert into p82 values ('utskrift', public.spara_motesdokument(i, 'utskrift', '20000000-0000-0000-0000-000000000082/moten/u.pdf', 'Utskrift')),
                         ('forslag', public.spara_motesdokument(i, 'forslag', '20000000-0000-0000-0000-000000000082/moten/f.pdf', 'Förslag'));
end $$;

-- En fråga som avgjordes mellan mötena anmäls i protokollet, och punkten står kvar när AI-förslaget läggs in.
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; fr uuid; pr uuid; n int; p jsonb;
begin
  fr := public.foresla_beslut(f, 'Köpa en snöslunga', null, pg_temp.idag() + 3, null, null);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true);
  perform public.svara_forslag(fr, 'ja', null);
  if (select status from public.forslag where id = fr) <> 'beslutat' then raise exception 'FEL: frågan blev inte beslutad'; end if;
  pr := public.anvand_protokollforslag((select id from p82 where namn = 'insp'), false);
  insert into p82 values ('protokoll', pr);
  select innehall -> 'punkter' into p from public.protokoll where id = pr;
  if not exists (select 1 from jsonb_array_elements(p) x where x ->> 'rubrik' = 'Anmälan av beslut mellan möten' and x ->> 'text' like '%Köpa en snöslunga%') then
    raise exception 'FEL: anmälan av beslut mellan möten försvann när förslaget lades in: %', p;
  end if;
  perform public.spara_protokoll(f, pr, pg_temp.idag(), 'Lokalen',
    (select jsonb_set(jsonb_set(innehall, '{justerare}', '"10000000-0000-0000-0000-000000000092"'), '{ordforande}', '"10000000-0000-0000-0000-000000000091"') from public.protokoll where id = pr));
  n := public.protokoll_klart(pr);
  if n <> 1 then raise exception 'FEL: protokollet gav % beslut', n; end if;
end $$;

-- Beslutet står i ett klart protokoll. Ansvarig och uppföljning ändras, men inte texten, och det går inte att ta bort.
do $$
declare b uuid := (select id from public.beslut where forening_id = '20000000-0000-0000-0000-000000000082' and beslutstext = 'Laga taket');
        s uuid := (select id from public.beslut where forening_id = '20000000-0000-0000-0000-000000000082' and beslutstext = 'Köpa en snöslunga'); eget uuid;
begin
  if b is null or s is null then raise exception 'FEL: besluten finns inte'; end if;
  update public.beslut set ansvarig_person_id = '10000000-0000-0000-0000-000000000092', uppfoljning = pg_temp.idag() + 30 where id = b;
  begin update public.beslut set beslutstext = 'Byta taket' where id = b; raise exception 'FEL: ett protokollfört beslut skrevs om';
  exception when insufficient_privilege then null; end;
  begin update public.beslut set beslutstext = 'Köpa två snöslungor' where id = s; raise exception 'FEL: ett beslut mellan möten skrevs om';
  exception when insufficient_privilege then null; end;
  begin delete from public.beslut where id = b; raise exception 'FEL: ett protokollfört beslut togs bort';
  exception when insufficient_privilege then null; end;
  begin update public.moten set datum = now() - interval '3 days' where id = (select id from p82 where namn = 'idag'); raise exception 'FEL: mötet flyttades efter att protokollet var klart';
  exception when insufficient_privilege then null; end;
  update public.beslut set status = 'avbrutet' where id = b;
  update public.beslut set status = 'beslutat' where id = b;
  insert into public.beslut (forening_id, beslutstext) values ('20000000-0000-0000-0000-000000000082', 'Skrevs in av misstag') returning id into eget;
  update public.beslut set beslutstext = 'Skrevs in fel' where id = eget;
  delete from public.beslut where id = eget;
  if exists (select 1 from public.beslut where id = eget) then raise exception 'FEL: ett eget inskrivet beslut gick inte att ta bort'; end if;
end $$;

-- Protokollet från ett möte som har varit: de som satt då står som närvarande, svaren och klockslaget står kvar.
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; m uuid := (select id from p82 where namn = 'forut'); pr uuid;
begin
  pr := public.protokoll_for_mote(m);
  if not (select innehall -> 'narvarande' from public.protokoll where id = pr) ? '10000000-0000-0000-0000-000000000093' then
    raise exception 'FEL: ledamoten som satt på mötesdagen står inte som närvarande';
  end if;
  perform public.spara_protokoll(f, pr, pg_temp.idag() - 10, 'Lokalen', (select innehall from public.protokoll where id = pr));
  if (select (datum at time zone 'Europe/Stockholm')::time from public.moten where id = m) <> time '18:30' then raise exception 'FEL: mötets klockslag försvann när protokollet sparades'; end if;
  perform public.spara_protokoll(f, pr, pg_temp.idag() - 11, 'Lokalen', (select innehall from public.protokoll where id = pr));
  if (select (datum at time zone 'Europe/Stockholm') from public.moten where id = m) <> (pg_temp.idag() - 11) + time '18:30' then raise exception 'FEL: mötet flyttades fel'; end if;
  if public.ta_bort_protokollutkast(pr) <> '{}' or not exists (select 1 from public.moten where id = m) then raise exception 'FEL: ett bestämt möte försvann med sitt utkast'; end if;
end $$;

-- Läsläget: styrelsen läser utkast, utskrifter och inspelningar men ändrar inget. Revisorn ser dem aldrig.
reset role;
insert into public.abonnemang (forening_id, prov_till) values ('20000000-0000-0000-0000-000000000082', pg_temp.idag() - 200)
on conflict (forening_id) do update set prov_till = excluded.prov_till;
do $$ begin if public.far_skriva('20000000-0000-0000-0000-000000000082') then raise exception 'FEL: provet kom inte i läsläget'; end if; end $$;
set local role authenticated;
do $$
begin
  if not exists (select 1 from public.motesinspelningar where id = (select id from p82 where namn = 'insp')) then raise exception 'FEL: styrelsen läser inte sin inspelning i läsläget'; end if;
  if (select count(*) from public.dokument where id in (select id from p82 where namn in ('utskrift', 'forslag'))) <> 2 then raise exception 'FEL: styrelsen läser inte utskriften i läsläget'; end if;
  begin perform public.ta_bort_inspelning((select id from p82 where namn = 'insp')); raise exception 'FEL: inspelningen togs bort i läsläget';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true);
  if exists (select 1 from public.motesinspelningar where id = (select id from p82 where namn = 'insp'))
     or exists (select 1 from public.dokument where id in (select id from p82 where namn in ('utskrift', 'forslag'))) then raise exception 'FEL: revisorn läser utskriften'; end if;
end $$;
reset role;
update public.abonnemang set prov_till = pg_temp.idag() + 60 where forening_id = '20000000-0000-0000-0000-000000000082';

-- Texten från mötet går att ta bort också efter att protokollet är klart, med dokumenten i papperskorgen.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$ begin
  perform public.ta_bort_inspelning((select id from p82 where namn = 'insp'), true);
  if (select count(*) from public.dokument where id in (select id from p82 where namn in ('utskrift', 'forslag')) and borttagen is not null) <> 2 then raise exception 'FEL: utskriften och förslaget kom inte i papperskorgen'; end if;
end $$;

-- Stämman: planeras, ändras utan att bli två, kallas till, blir extra stämma och ställs in med sina frister.
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; s uuid; s2 uuid; d jsonb := '["Stämmans öppnande", "Val av styrelse"]'; fr jsonb;
begin
  fr := jsonb_build_array(jsonb_build_object('text', 'Skicka kallelsen till stämman', 'datum', pg_temp.idag() + 30, 'typ', 'lag'),
                          jsonb_build_object('text', 'En frist som har varit', 'datum', pg_temp.idag() - 1, 'typ', 'mote'));
  s := public.planera_stamma(f, null, 'stamma', pg_temp.idag() + 60, '18:00', 'Lokalen', d, 4, pg_temp.idag() + 20, fr);
  if (select count(*) from public.arshjul where stamma_id = s) <> 1 then raise exception 'FEL: stämmans frister blev fel'; end if;
  if public.planera_stamma(f, s, 'stamma', pg_temp.idag() + 70, '19:00', 'Skolan', d, 4, pg_temp.idag() + 20,
       jsonb_build_array(jsonb_build_object('text', 'Skicka kallelsen till stämman', 'datum', pg_temp.idag() + 40, 'typ', 'lag'))) <> s then raise exception 'FEL: ändringen gjorde en ny stämma'; end if;
  if (select count(*) from public.stammor where forening_id = f) <> 1 or (select array_agg(datum) from public.arshjul where stamma_id = s) <> array[pg_temp.idag() + 40] then
    raise exception 'FEL: fristerna flyttades inte med stämman';
  end if;
  perform public.stammans_kallelse(s, true);
  if (select kallelse_skickad from public.stammor where id = s) is null then raise exception 'FEL: kallelsen blev inte skickad'; end if;
  perform public.stammans_kallelse(s, false);
  if (select kallelse_skickad from public.stammor where id = s) is not null then raise exception 'FEL: kallelsen gick inte att ångra'; end if;
  s2 := public.planera_stamma(f, null, 'extrastamma', pg_temp.idag() + 30, '18:00', null, d, 2, null, '[]');
  insert into public.motioner (forening_id, stamma_id, rubrik, text, inlamnad_av) values (f, s, 'Fler cykelställ', 'Gården behöver fler.', 'Kim Berg');
  begin perform public.planera_stamma(f, null, 'stamma', pg_temp.idag() + 60, '18:00', null, d, 1, null, '[]'); raise exception 'FEL: kallelsen en vecka före gick igenom';
  exception when invalid_parameter_value then null; end;
  begin perform public.planera_stamma(f, null, 'stamma', pg_temp.idag() + 60, '18:00', null, d, 4, pg_temp.idag() + 60, '[]'); raise exception 'FEL: motioner efter stämman gick igenom';
  exception when invalid_parameter_value then null; end;
  begin perform public.planera_stamma(f, null, 'styrelsemote', pg_temp.idag() + 60, '18:00', null, d, 4, null, '[]'); raise exception 'FEL: ett styrelsemöte blev stämma';
  exception when invalid_parameter_value then null; end;
  perform public.ta_bort_stamma(s);
  if exists (select 1 from public.stammor where id = s) or exists (select 1 from public.arshjul where stamma_id = s) or exists (select 1 from public.motioner where stamma_id = s)
     or (select count(*) from public.stammor where forening_id = f) <> 1 then raise exception 'FEL: stämman ställdes inte in helt'; end if;
  -- En samfällighet kan ha en vecka i sina stadgar.
  perform public.planera_stamma('20000000-0000-0000-0000-000000000083', null, 'stamma', pg_temp.idag() + 60, '18:00', null, d, 1, null, '[]');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true) \g /dev/null
do $$
declare s uuid := (select id from public.stammor where forening_id = '20000000-0000-0000-0000-000000000082');
begin
  begin perform public.ta_bort_stamma(s); raise exception 'FEL: revisorn ställde in stämman'; exception when insufficient_privilege then null; end;
  begin perform public.stammans_kallelse(s, true); raise exception 'FEL: revisorn märkte kallelsen som skickad'; exception when insufficient_privilege then null; end;
  begin perform public.planera_stamma('20000000-0000-0000-0000-000000000082', null, 'stamma', pg_temp.idag() + 60, '18:00', null, '["A"]', 4, null, '[]'); raise exception 'FEL: revisorn planerade en stämma';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Raderas utskriften för gott försvinner också texten den gjordes av.
insert into public.moten (id, forening_id, typ, datum) values ('30000000-0000-0000-0000-000000000082', '20000000-0000-0000-0000-000000000082', 'styrelsemote', now() - interval '40 days');
insert into public.dokument (id, forening_id, filvag, typ, titel) values ('40000000-0000-0000-0000-000000000082', '20000000-0000-0000-0000-000000000082', '20000000-0000-0000-0000-000000000082/moten/x.pdf', 'motesutskrift', 'Utskrift');
insert into public.motesinspelningar (forening_id, mote_id, satt, samtycke, avslutad, utskrift_dokument)
values ('20000000-0000-0000-0000-000000000082', '30000000-0000-0000-0000-000000000082', 'inspelning', now(), now(), '40000000-0000-0000-0000-000000000082');
delete from public.dokument where id = '40000000-0000-0000-0000-000000000082';
do $$ begin
  if exists (select 1 from public.motesinspelningar where mote_id = '30000000-0000-0000-0000-000000000082') then raise exception 'FEL: texten från mötet stod kvar när utskriften raderades'; end if;
  raise notice 'ok 82: inspelningen skyddas, det klara står kvar, mötena läses i läsläget och stämman går att ändra och ställa in';
end $$;

-- 83. Huset: avtal som förlängs, ärenden under respiten, länken som byts, långa adresser, månadsslut och intyg i papperskorgen.
create temp table p83 (namn text primary key, id uuid, t text);
grant all on p83 to authenticated, anon;
update public.foreningar set formular_nyckel = '83838383838383838383838383838383', verifierad = now(), formular_bytt = null where id = '20000000-0000-0000-0000-000000000082';
update public.foreningar set formular_nyckel = '84848484848484848484848484848484', verifierad = now(), typ = 'samfallighet' where id = '20000000-0000-0000-0000-000000000083';

do $$
begin
  if public.avtal_loper_till('2026-12-31', 3, true, 12, '2026-09-30') <> date '2026-12-31' then raise exception 'FEL: sista dagen räknades som passerad'; end if;
  if public.avtal_loper_till('2026-12-31', 3, true, 12, '2026-10-01') <> date '2027-12-31' then raise exception 'FEL: avtalet förlängdes inte'; end if;
  if public.avtal_loper_till('2026-01-31', 1, true, 1, '2026-02-15') <> date '2026-03-31' then raise exception 'FEL: månadsslutet gled: %', public.avtal_loper_till('2026-01-31', 1, true, 1, '2026-02-15'); end if;
  if public.avtal_loper_till('2020-12-31', 3, false, 12, '2026-10-01') <> date '2020-12-31' or public.avtal_loper_till(null, 3, true, 12, '2026-10-01') is not null
     or public.avtal_loper_till('2020-12-31', 3, true, null, '2026-10-01') <> date '2020-12-31' then raise exception 'FEL: ett avtal utan känd förlängning flyttades'; end if;
end $$;

-- Tre ärenden: ett före bytet av länken, ett efter, och ett från en samfällighet med en lång adress.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true) \g /dev/null
insert into p83 select 'fore', null, lank from public.skicka_arende('83838383838383838383838383838383', '1201', 'Kim Berg', 'fraga', 'När öppnar bastun?', null, false);
insert into p83 select 'samf', null, lank from public.skicka_arende('84848484848484848484848484848484', 'Trädgårdsmästarvägen 114 B, Björken 1:23', 'Kim Berg', 'felanmalan', 'Lampan vid infarten är trasig.', null, false);
do $$
begin
  perform pg_temp.nekas(format('select * from public.skicka_arende(''83838383838383838383838383838383'', %L, ''Kim Berg'', ''fraga'', ''Hej'')', repeat('a', 61)), 'en adress på 61 tecken');
  perform pg_temp.nekas(format('select * from public.skicka_arende(''83838383838383838383838383838383'', ''1'', ''Kim Berg'', ''fraga'', %L)', repeat('a', 4001)), 'ett meddelande på 4 001 tecken');
  if (select public.mitt_arende(t) ->> 'formular' from p83 where namn = 'fore') <> '83838383838383838383838383838383' then raise exception 'FEL: formuläret saknas på medlemmens sida'; end if;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.arenden where forening_id = '20000000-0000-0000-0000-000000000083' and rubrik = 'Felanmälan från Trädgårdsmästarvägen 114 B, Björken 1:23') then
    raise exception 'FEL: rubriken i en samfällighet blev fel: %', (select rubrik from public.arenden where forening_id = '20000000-0000-0000-0000-000000000083' order by skapad desc limit 1);
  end if;
  update p83 set id = (select id from public.arenden where forening_id = '20000000-0000-0000-0000-000000000082' and meddelande = 'När öppnar bastun?') where namn = 'fore';
  -- Tiden står stilla i provet, så ärendet flyttas till före bytet.
  update public.arenden set skapad = now() - interval '1 day' where id = (select id from p83 where namn = 'fore');
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; d uuid; av uuid; a uuid := (select id from p83 where namn = 'fore'); u uuid; b uuid; v record; i int; dagar date[] := '{}'; x date;
begin
  -- Avtalet: förlängs av sig självt, ändras, går inte att ta bort när en faktura gäller det.
  d := public.spara_dokument(f, f || '/dokument/avtal.pdf', 'avtal', 'Snöröjning', pg_temp.idag(), 'Björkens Trädgård', (pg_temp.idag() - 400)::date, 3, true, 12);
  select * into v from public.avtal_uppsagning where dokument_id = d;
  if v.sag_upp_senast < pg_temp.idag() or v.sag_upp_senast > pg_temp.idag() + 370 or v.loper_till <= v.sag_upp_senast then raise exception 'FEL: nästa dag att säga upp blev %', v.sag_upp_senast; end if;
  av := v.id;
  update public.avtal set forlangs_automatiskt = false, slut = pg_temp.idag() + 40 where id = av;
  select * into v from public.avtal_uppsagning where id = av;
  if v.sag_upp_senast is not null or v.loper_till <> pg_temp.idag() + 40 then raise exception 'FEL: ett avtal som upphör fick en dag att säga upp'; end if;
  -- De åtta uppgifterna räcker fortfarande, för en app som är öppen i en gammal version.
  perform public.spara_dokument(p_forening => f, p_filvag => f || '/dokument/b.pdf', p_typ => 'ovrigt', p_titel => 'Ritning', p_datum => null, p_motpart => null, p_slut => null, p_uppsagningstid => null);
  insert into p83 values ('avtal', av), ('dok', d);

  -- Ärendet: den som tar hand om det, svar med e-post och sedan i Styrsam, avslut och öppning.
  update public.arenden set ansvarig_person_id = public.min_person_id() where id = a;
  begin update public.arenden set ansvarig_person_id = '10000000-0000-0000-0000-0000000000b1' where id = a;
    raise exception 'FEL: någon utanför föreningen fick ta hand om ärendet';
  exception when insufficient_privilege or foreign_key_violation then null; end;
  perform public.svara_arende(a, 'Bastun öppnar i oktober.', 'epost');
  perform public.skriv_till_medlem(a, 'Den öppnar redan i september.');
  if public.mitt_arende((select t from p83 where namn = 'fore')) -> 'tidigt_svar' ->> 'text' <> 'Bastun öppnar i oktober.' then raise exception 'FEL: svaret med e-post försvann från medlemmens sida'; end if;
  perform public.avsluta_arende(a);
  if (select avslutad from public.arenden where id = a) is null then raise exception 'FEL: ärendet avslutades inte'; end if;
  perform public.oppna_arende(a);
  if (select status || coalesce(avslutad::text, '') from public.arenden where id = a) <> 'pagar' then raise exception 'FEL: ärendet öppnades inte'; end if;

  -- Uppgiften den 31:a: februari får sin sista dag, mars får sin 31:a igen, och två bockar flyttar den bara en gång.
  insert into public.arshjul (forening_id, handelse, datum, upprepning) values (f, 'Stäm av kontot', (date_trunc('year', pg_temp.idag()) + interval '1 year' + interval '30 days')::date, 'manadsvis') returning id, datum into u, x;
  for i in 1..3 loop dagar := dagar || public.arshjul_klart(u, x); x := dagar[i]; end loop;
  if extract(day from dagar[1]) not in (28, 29) or extract(day from dagar[2]) <> 31 or extract(day from dagar[3]) <> 30 then raise exception 'FEL: dagen i månaden gled: %', dagar; end if;
  begin perform public.arshjul_klart(u, dagar[1]); raise exception 'FEL: samma uppgift bockades av två gånger';
  exception when invalid_parameter_value then null; end;
  update public.arshjul set datum = dagar[1] where id = u;
  if extract(day from public.arshjul_klart(u)) not in (28, 29) then raise exception 'FEL: dagen som styrelsen valde gäller inte'; end if;

  -- Besiktningen går att ändra fast intyget ligger i papperskorgen, men ett annat dokument därifrån går inte att välja.
  b := public.spara_besiktning(f, null, 'hiss', 'Hissen', pg_temp.idag() - 10, 'Kiwa', 'utan', null, d, null, '[]');
  perform public.kasta_dokument(d);
  perform public.spara_besiktning(f, b, 'hiss', 'Hissen i A', pg_temp.idag() - 10, 'Kiwa', 'utan', null, d, null, '[]');
  if (select namn from public.besiktningar where id = b) <> 'Hissen i A' then raise exception 'FEL: besiktningen ändrades inte'; end if;
  begin perform public.spara_besiktning(f, null, 'hiss', 'En annan hiss', pg_temp.idag() - 10, 'Kiwa', 'utan', null, d, null, '[]'); raise exception 'FEL: ett kastat intyg gick att välja';
  exception when invalid_parameter_value then null; end;

  -- Länken byts. Den som skrev före bytet får inte den nya.
  perform public.ny_formularnyckel(f);
  if public.mitt_arende((select t from p83 where namn = 'fore')) ->> 'formular' is not null then raise exception 'FEL: den gamla länken lämnar ut den nya'; end if;
end $$;
reset role;
insert into public.leverantorer (forening_id, namn, bankgiro) values ('20000000-0000-0000-0000-000000000082', 'Björkens Trädgård', '5555-5551');
insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, grund, grund_avtal)
select '20000000-0000-0000-0000-000000000082', l.id, 'AVT-83', 100, coalesce(l.bankgiro, '5555-5551'), pg_temp.idag() + 20, 'avtal', (select id from p83 where namn = 'avtal')
from public.leverantorer l where l.forening_id = '20000000-0000-0000-0000-000000000082' limit 1;
set local role authenticated;
do $$ begin
  if exists (select 1 from public.fakturor where fakturanummer = 'AVT-83') then
    begin delete from public.avtal where id = (select id from p83 where namn = 'avtal'); raise exception 'FEL: ett avtal med faktura togs bort';
    exception when insufficient_privilege then null; end;
  else raise exception 'FEL: provet saknar en leverantör'; end if;
end $$;
-- I läsläget, under respiten, avslutas och öppnas ärenden. Efteråt inte.
reset role;
update public.abonnemang set prov_till = pg_temp.idag() - 5 where forening_id = '20000000-0000-0000-0000-000000000082';
set local role authenticated;
do $$ declare a uuid := (select id from p83 where namn = 'fore'); begin
  perform public.avsluta_arende(a);
  if (select status from public.arenden where id = a) <> 'klart' then raise exception 'FEL: ärendet gick inte att avsluta under respiten'; end if;
  perform public.oppna_arende(a);
end $$;
reset role;
update public.abonnemang set prov_till = pg_temp.idag() - 40 where forening_id = '20000000-0000-0000-0000-000000000082';
set local role authenticated;
do $$ declare a uuid := (select id from p83 where namn = 'fore'); begin
  begin perform public.avsluta_arende(a); raise exception 'FEL: ärendet avslutades efter respiten'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true);
  begin perform public.oppna_arende(a); raise exception 'FEL: revisorn öppnade ett ärende'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.abonnemang set prov_till = pg_temp.idag() + 60 where forening_id = '20000000-0000-0000-0000-000000000082';
-- Raderas avtalets dokument för gott följer ett avtal utan faktura med. Avtalet som en faktura gäller sparas utan dokument.
do $$ declare d uuid; k uuid; v uuid := (select id from p83 where namn = 'avtal'); begin
  update public.avtal set dokument_id = null where id = v;
  insert into public.dokument (forening_id, typ, titel, filvag, borttagen, radering_begard, radering_begard_av)
    values ('20000000-0000-0000-0000-000000000082', 'avtal', 'Snöröjning', '20000000-0000-0000-0000-000000000082/' || gen_random_uuid() || '.pdf', now(), now(), '10000000-0000-0000-0000-000000000091') returning id into d;
  update public.avtal set dokument_id = d where id = v;
  insert into public.avtal (forening_id, motpart, dokument_id) values ('20000000-0000-0000-0000-000000000082', 'Utan faktura', d) returning id into k;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true);
  set local role authenticated;
  perform public.radera_dokument(d);
  reset role;
  if exists (select 1 from public.dokument where id = d) or exists (select 1 from public.avtal where id = k) then raise exception 'FEL: dokumentet eller avtalet utan faktura finns kvar'; end if;
  if not exists (select 1 from public.avtal where id = v and dokument_id is null) then raise exception 'FEL: avtalet som en faktura gäller försvann med dokumentet'; end if;
end $$;
do $$ begin raise notice 'ok 83: avtal förlängs och skyddas, ärenden avslutas och öppnas under respiten, den bytta länken lämnas inte ut, månadsslutet glider inte'; end $$;


-- 84. Kontrollen: avstämningen gissar inte på bara beloppet, ett annat bankgiro går att förklara, en inläsning går att
--     ta bort, fakturan minns hur många attester den krävde, och banken kan markera fakturor som betalda.
create temp table p84 (namn text primary key, id uuid);
grant all on p84 to authenticated, anon;
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; h uuid; g uuid; a uuid; x uuid; i int;
begin
  if public.betalning_passar('Bg 5050-1055', '5050-1055', '1055', null, '1111-2222', 'Hiss AB') <> 4 then raise exception 'FEL: ett kort nummer hittades inne i ett bankgiro'; end if;
  if public.betalning_passar('RORJOUREN NORR', null, '1', null, '1111-2222', 'Rörjouren Norr AB') <> 2 then raise exception 'FEL: namnet kändes inte igen utan prickar'; end if;
  if public.betalning_passar('OCR 2026-118', null, '2026-118', null, '1111-2222', 'X') <> 0 or public.betalning_passar('bet 4711', null, 'F4711', null, '1111-2222', 'X') <> 0 then raise exception 'FEL: numret kändes inte igen'; end if;
  insert into public.leverantorer (forening_id, namn, bankgiro) values (f, 'Hisservice Mellan AB', '5555-1111') returning id into h;
  insert into public.leverantorer (forening_id, namn, bankgiro) values (f, 'Glasmästaren i Norr', '5555-2222') returning id into g;
  -- Hissen kostar 1 850 kr varje månad. Bara två av fyra fakturor finns i Styrsam.
  for i in 1..2 loop
    insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom, status)
    values (f, h, 'H-' || (7000 + i), 1850, '5555-1111', pg_temp.idag() - 10 - 30 * (i - 1), now() - interval '90 days', 'att_attestera') returning id into x;
    insert into p84 values ('h' || i, x);
  end loop;
  -- En avvisad faktura på 4 200 kr, och en på 9 000 kr som väntar på attest.
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom, status, avvisad_nar, avvisad_orsak)
  values (f, g, 'G-1', 4200, '5555-2222', pg_temp.idag() - 12, now() - interval '40 days', 'avvisad', now(), 'Fel förening') returning id into x;
  insert into p84 values ('avvisad', x);
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom, status)
  values (f, g, 'G-20260', 9000, '5555-2222', pg_temp.idag() - 5, now() - interval '20 days', 'att_attestera') returning id into x;
  insert into p84 values ('vantar', x);
  -- Två fakturor med samma belopp: den ena känns igen på numret, den andra bara på beloppet.
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom, status)
  values (f, g, 'G-30001', 6100, '5555-2222', pg_temp.idag() - 8, now() - interval '20 days', 'att_attestera') returning id into x;
  insert into p84 values ('g1', x);
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom, status)
  values (f, h, 'H-30002', 6100, '5555-1111', pg_temp.idag() - 9, now() - interval '20 days', 'att_attestera') returning id into x;
  insert into p84 values ('g2', x);
  update public.fakturor set status = 'attesterad' where id in (select id from p84 where namn in ('h1', 'h2', 'g1', 'g2'));
  alter table public.attester disable trigger user;
  insert into public.attester (forening_id, faktura_id, person_id, attesterad)
  select f, p.id, '10000000-0000-0000-0000-000000000091', now() - interval '80 days' from p84 p where p.namn in ('h1', 'h2', 'g1', 'g2');
  alter table public.attester enable trigger user;
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; av uuid; r record; n int;
  id_av uuid := (select id from p84 where namn = 'avvisad'); id_v uuid := (select id from p84 where namn = 'vantar');
begin
  av := public.spara_avstamning(f, pg_temp.idag() - 110, pg_temp.idag(), jsonb_build_array(
    jsonb_build_object('datum', pg_temp.idag() - 100, 'belopp', 1850, 'text', 'Hisservice Mellan'),
    jsonb_build_object('datum', pg_temp.idag() - 70, 'belopp', 1850, 'text', 'Hisservice Mellan'),
    jsonb_build_object('datum', pg_temp.idag() - 40, 'belopp', 1850, 'text', 'Hisservice Mellan'),
    jsonb_build_object('datum', pg_temp.idag() - 10, 'belopp', 1850, 'text', 'Hisservice Mellan'),
    jsonb_build_object('datum', pg_temp.idag() - 12, 'belopp', 4200, 'text', 'Kortköp byggvaror'),
    jsonb_build_object('datum', pg_temp.idag() - 5, 'belopp', 9000, 'text', 'Glasmastaren G-20260'),
    jsonb_build_object('datum', pg_temp.idag() - 9, 'belopp', 6100, 'text', 'Betalning via internet'),
    jsonb_build_object('datum', pg_temp.idag() - 8, 'belopp', 6100, 'text', 'Bg 777-1234 30001')));
  insert into p84 values ('av', av);
  -- Månadsavgiften: de två fakturorna får var sin betalning, den som ligger närmast. De äldre är ingen dubbelbetalning.
  if (select string_agg(utfall, ',' order by datum) from public.bankrader where avstamning_id = av and belopp = 1850) <> 'utan_faktura,utan_faktura,attesterad,attesterad' then
    raise exception 'FEL: månadsavgiften parades fel: %', (select string_agg(utfall, ',' order by datum) from public.bankrader where avstamning_id = av and belopp = 1850);
  end if;
  select * into r from public.bankrader where avstamning_id = av and belopp = 4200;
  if r.utfall <> 'utan_faktura' or r.faktura_id <> id_av or r.parad_pa <> 'belopp' then raise exception 'FEL: ett kortköp påstods vara den avvisade fakturan (%)', r.utfall; end if;
  select * into r from public.bankrader where avstamning_id = av and belopp = 9000;
  if r.utfall <> 'inte_attesterad' or r.faktura_id <> id_v or r.parad_pa <> 'nummer' then raise exception 'FEL: en betald faktura som väntar på attest flaggades inte (%)', r.utfall; end if;
  select * into r from public.bankrader where avstamning_id = av and belopp = 6100 and datum = pg_temp.idag() - 8;
  if r.faktura_id <> (select id from p84 where namn = 'g1') or r.parad_pa <> 'nummer' or r.annat_bankgiro <> '777-1234' then raise exception 'FEL: numret vägde inte tyngst'; end if;
  select * into r from public.bankrader where avstamning_id = av and belopp = 6100 and datum = pg_temp.idag() - 9;
  if r.faktura_id <> (select id from p84 where namn = 'g2') or r.parad_pa <> 'belopp' or r.utfall <> 'attesterad' then raise exception 'FEL: den andra betalningen fick fel faktura'; end if;

  -- Ett annat bankgiro kräver en förklaring och går att förklara. Den som stämmer helt gör det inte.
  perform pg_temp.nekas(format('select public.forklara_betalningar(array[%L]::uuid[], ''annat'', '''')', (select id from public.bankrader where annat_bankgiro = '777-1234' and forening_id = f)), 'ett annat bankgiro utan text');
  if public.forklara_betalningar(array(select id from public.bankrader where annat_bankgiro = '777-1234' and forening_id = f), 'annat', 'Leverantören har två bankgiron, vi ringde.') <> 1 then raise exception 'FEL: förklaringen sparades inte'; end if;
  perform pg_temp.nekas(format('select public.forklara_betalningar(array[%L]::uuid[], ''annat'', ''Hej hej'')', (select id from public.bankrader where avstamning_id = av and belopp = 1850 and datum = pg_temp.idag() - 10)), 'en betalning som stämmer');

  -- Betald enligt banken: bara attesterade fakturor, med bankens dag.
  n := public.betald_enligt_banken(array(select id from public.bankrader where avstamning_id = av));
  if n <> 4 or (select betald from public.fakturor where id = (select id from p84 where namn = 'h1')) <> pg_temp.idag() - 10
     or (select betald from public.fakturor where id = id_v) is not null then raise exception 'FEL: fakturorna markerades fel (%)', n; end if;
  perform pg_temp.nekas(format('select public.betald_enligt_banken(array(select id from public.bankrader where avstamning_id = %L))', av), 'samma fakturor en gång till');
  if public.jamfor_betalningar(f) <> 0 then raise exception 'FEL: en ny jämförelse ändrade något utan att något har hänt'; end if;
end $$;
reset role;

-- Fakturan som väntade attesteras nu, efter betalningen. Den nya jämförelsen säger det.
do $$ begin
  update public.fakturor set status = 'attesterad' where id = (select id from p84 where namn = 'vantar');
  alter table public.attester disable trigger user;
  insert into public.attester (forening_id, faktura_id, person_id) select '20000000-0000-0000-0000-000000000082', id, '10000000-0000-0000-0000-000000000091' from p84 where namn = 'vantar';
  alter table public.attester enable trigger user;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true) \g /dev/null
do $$ begin
  if not exists (select 1 from public.bankrader where avstamning_id = (select id from p84 where namn = 'av')) then raise exception 'FEL: revisorn ser inte avstämningen'; end if;
  perform pg_temp.nekas(format('select public.ta_bort_avstamning(%L)', (select id from p84 where namn = 'av')), 'revisorn tar bort en avstämning');
  perform pg_temp.nekas('select public.jamfor_betalningar(''20000000-0000-0000-0000-000000000082'')', 'revisorn jämför om');
  perform pg_temp.nekas(format('select public.betald_enligt_banken(array(select id from public.bankrader where avstamning_id = %L))', (select id from p84 where namn = 'av')), 'revisorn markerar som betald');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$ begin
  perform pg_temp.nekas(format('select public.ta_bort_avstamning(%L)', (select id from p84 where namn = 'av')), 'en annan förening tar bort avstämningen');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; av uuid := (select id from p84 where namn = 'av'); n int;
begin
  n := public.jamfor_betalningar(f);
  if n <> 1 or (select utfall from public.bankrader where avstamning_id = av and belopp = 9000) <> 'fore_attest' then raise exception 'FEL: den nya jämförelsen såg inte attesten (%)', n; end if;
  n := public.ta_bort_avstamning(av);
  if n <> 8 or exists (select 1 from public.bankrader where avstamning_id = av) then raise exception 'FEL: inläsningen togs inte bort'; end if;
  if not exists (select 1 from public.logg where forening_id = f and tabell = 'avstamningar' and handling = 'delete' and rad_id = av) then raise exception 'FEL: borttagningen syns inte i loggen'; end if;
end $$;
reset role;

-- Fakturan minns att den krävde två attester, även när gränsen höjs efteråt.
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; l uuid := (select leverantor_id from public.fakturor where id = (select id from p84 where namn = 'h1')); x uuid;
begin
  insert into public.attestordning (forening_id, grans) values (f, 25000) on conflict (forening_id) do update set grans = 25000;
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, status, inlagd_av)
  values (f, l, 'H-90001', 30000, '5555-1111', pg_temp.idag() + 10, 'att_attestera', '10000000-0000-0000-0000-000000000095') returning id into x;
  insert into p84 values ('stor', x);
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
insert into public.attester (forening_id, faktura_id) select '20000000-0000-0000-0000-000000000082', id from p84 where namn = 'stor';
do $$ begin if (select status from public.fakturor where id = (select id from p84 where namn = 'stor')) <> 'att_attestera' then raise exception 'FEL: en attest räckte över gränsen'; end if; end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
insert into public.attester (forening_id, faktura_id) select '20000000-0000-0000-0000-000000000082', id from p84 where namn = 'stor';
reset role;
do $$ begin
  update public.attestordning set grans = 50000 where forening_id = '20000000-0000-0000-0000-000000000082';
  if (select status || kravda_attester from public.fakturor where id = (select id from p84 where namn = 'stor')) <> 'attesterad2' then raise exception 'FEL: fakturan minns inte sitt krav'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- 85. Föreningen och de boende: rättade uppgifter i kön, dubbletter, någon annans plats, och underlaget till en ansökan
-- ---------------------------------------------------------------------------
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; n text; k uuid; l text; m jsonb;
begin
  update public.foreningar set verifierad = coalesce(verifierad, now()) where id = f;
  select formular_nyckel into n from public.foreningar where id = f;
  insert into public.platser (forening_id, slag, beteckning) values (f, 'pplats', 'K1');
  select lank into l from public.stall_i_ko(n, 'pplats', '0207', 'Stina Fel', false, null, 'Stina@Fel.se', true);
  select id into k from public.platsko where forening_id = f and namn = 'Stina Fel';
  if (select avisera_epost from public.platsko where id = k) <> 'stina@fel.se' then raise exception 'FEL: adressen sparades inte'; end if;
  perform pg_temp.nekas(format('select * from public.stall_i_ko(%L, ''pplats'', ''207'', ''stina fel '')', n), 'samma person ställde sig två gånger i kön');
  -- Någon annan i samma lägenhet får ställa sig i kön.
  perform public.stall_i_ko(n, 'pplats', '207', 'Olof Fel');
  create temp table p85 (namn text, id uuid, lank text) on commit drop; grant select on p85 to authenticated;
  insert into p85 values ('stina', k, l), ('olof', (select id from public.platsko where forening_id = f and namn = 'Olof Fel'), null);
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare k uuid := (select id from p85 where namn = 'stina'); jag text;
begin
  select namn into jag from public.personer where id = public.min_person_id();
  perform pg_temp.nekas(format('update public.platsko set namn = %L where id = %L', jag, k), 'kassören tog över någon annans plats i kön');
  update public.platsko set kontakt = 'stina@ratt.se' where id = k;
  if (select avisera_epost from public.platsko where id = k) <> 'stina@ratt.se' then raise exception 'FEL: mejlen följde inte med till den rättade adressen'; end if;
  update public.platsko set namn = 'Stina Rätt', onskemal = 'Nära porten' where id = k;
  if (select avisera_epost from public.platsko where id = k) <> 'stina@ratt.se' then raise exception 'FEL: mejlen stängdes av när något annat ändrades'; end if;
end $$;
reset role;
do $$
declare k uuid := (select id from p85 where namn = 'stina'); l text := (select lank from p85 where namn = 'stina');
begin
  -- Den boende byter själv: styrelsen ser den nya adressen.
  perform public.andra_platsmejl(l, 'Stina@Ny.se');
  if (select kontakt || ' ' || avisera_epost from public.platsko where id = k) <> 'stina@ny.se stina@ny.se' then raise exception 'FEL: styrelsen ser inte den nya adressen'; end if;
  perform public.andra_platsmejl(l, null);
  if (select kontakt from public.platsko where id = k) <> 'stina@ny.se' or (select avisera_epost from public.platsko where id = k) is not null then raise exception 'FEL: avstängda mejl ändrade kontakten'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare k uuid := (select id from p85 where namn = 'stina');
begin
  update public.platsko set kontakt = 'stina@tredje.se' where id = k;
  if (select avisera_epost from public.platsko where id = k) is not null then raise exception 'FEL: den som har stängt av mejlen fick dem igen'; end if;
end $$;
reset role;
do $$ begin
  perform public.andra_platsmejl((select lank from p85 where namn = 'stina'), 'stina@tredje.se');
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$ begin
  update public.platsko set kontakt = '070-174 06 05' where id = (select id from p85 where namn = 'stina');
  if (select avisera_epost from public.platsko where id = (select id from p85 where namn = 'stina')) is not null then raise exception 'FEL: mejlen går till en adress som inte gäller längre'; end if;
end $$;

-- Nästa innehavare går att skriva in i förväg, och en felaktig sista dag går att rätta efteråt.
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; p uuid := (select id from public.platser where forening_id = '20000000-0000-0000-0000-000000000082' and beteckning = 'K1'); a uuid;
begin
  insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn, till) values (f, p, '1', 'Först', pg_temp.idag() + 10) returning id into a;
  perform pg_temp.nekas(format('insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn, fran) values (%L, %L, ''2'', ''Nästa'', pg_temp.idag() + 10)', f, p), 'två fick platsen samma dag');
  insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn, fran) values (f, p, '2', 'Nästa', pg_temp.idag() + 11);
  update public.platsinnehav set till = pg_temp.idag() - 5 where id = a;
  update public.platsinnehav set till = pg_temp.idag() + 5 where id = a;
  if (select till from public.platsinnehav where id = a) <> pg_temp.idag() + 5 then raise exception 'FEL: sista dagen gick inte att rätta'; end if;
end $$;

-- Kassören skriver inte in sig själv förbi kön, men en annan i styrelsen kan göra det. Raderna från Excel läggs in alla eller inga.
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; p uuid; jag text; n int;
begin
  select namn into jag from public.personer where id = public.min_person_id();
  insert into public.platser (forening_id, slag, beteckning) values (f, 'pplats', 'K2') returning id into p;
  perform pg_temp.nekas(format('insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn) values (%L, %L, ''9'', %L)', f, p, jag), 'kassören gav sig själv en plats förbi kön');
  insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn) values (f, p, '9', 'Någon Annan');
  perform pg_temp.nekas(format('update public.platsinnehav set namn = %L where plats_id = %L', jag, p), 'kassören bytte till sitt eget namn på platsen');
  n := public.lagg_in_platsrader(f, 'garage', '[{"beteckning":"G01","avgift":900,"lagenhet":"0101","namn":"Ett Namn","kontakt":"","fran":"2024-05-01"},{"beteckning":"G02"}]');
  if n <> 2 or (select count(*) from public.platsinnehav x join public.platser y on y.id = x.plats_id where y.forening_id = f and y.slag = 'garage') <> 1 then raise exception 'FEL: raderna från Excel blev fel (%)', n; end if;
  perform pg_temp.nekas(format('select public.lagg_in_platsrader(%L, ''garage'', ''[{"beteckning":"G03"},{"beteckning":"g01"}]'')', f), 'en plats som redan finns lades in igen');
  if exists (select 1 from public.platser where forening_id = f and beteckning = 'G03') then raise exception 'FEL: halva listan blev kvar'; end if;
  perform pg_temp.nekas('select public.lagg_in_platsrader(''20000000-0000-0000-0000-00000000000b'', ''garage'', ''[{"beteckning":"G09"}]'')', 'platser lades in i en annan förening');
end $$;

-- Underlaget följer med ansökan i papperskorgen, men inte om en annan ansökan använder det.
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; d uuid; e uuid; a uuid; b uuid; c uuid;
begin
  insert into public.dokument (forening_id, typ, titel, filvag) values (f, 'ansokan', 'Ansökan 85', f || '/dokument/a85.pdf') returning id into d;
  insert into public.dokument (forening_id, typ, titel, filvag) values (f, 'ovrigt', 'Ritning 85', f || '/dokument/b85.pdf') returning id into e;
  insert into public.ansokningar (forening_id, slag, lagenhet, sokande, underlag_dokument_id) values (f, 'medlem', '3', 'Ny Ett', d) returning id into a;
  insert into public.ansokningar (forening_id, slag, lagenhet, sokande, underlag_dokument_id) values (f, 'medlem', '3', 'Ny Två', d) returning id into b;
  insert into public.ansokningar (forening_id, slag, lagenhet, sokande, underlag_dokument_id) values (f, 'medlem', '3', 'Ny Tre', e) returning id into c;
  delete from public.ansokningar where id = a;
  if (select borttagen from public.dokument where id = d) is not null then raise exception 'FEL: underlaget kastades fast en annan ansökan använder det'; end if;
  delete from public.ansokningar where id in (b, c);
  if (select borttagen from public.dokument where id = d) is null then raise exception 'FEL: underlaget ligger kvar efter ansökan'; end if;
  if (select borttagen from public.dokument where id = e) is not null then raise exception 'FEL: ett annat dokument kastades'; end if;
  -- Ett underlag som byts ut läggs också i papperskorgen.
  insert into public.dokument (forening_id, typ, titel, filvag) values (f, 'ansokan', 'Ansökan 85 b', f || '/dokument/c85.pdf') returning id into d;
  insert into public.ansokningar (forening_id, slag, lagenhet, sokande, underlag_dokument_id) values (f, 'medlem', '3', 'Ny Fem', d) returning id into a;
  update public.ansokningar set lagenhet = '4' where id = a;
  if (select borttagen from public.dokument where id = d) is not null then raise exception 'FEL: underlaget kastades av en annan ändring'; end if;
  update public.ansokningar set underlag_dokument_id = e where id = a;
  if (select borttagen from public.dokument where id = d) is null then raise exception 'FEL: det utbytta underlaget ligger kvar'; end if;
  insert into public.ansokningar (forening_id, slag, lagenhet, sokande, underlag_dokument_id) values (f, 'medlem', '3', 'Ny Fyra', e);
end $$;
reset role;
-- En förening med ansökningar, underlag och kö går att ta bort helt.
savepoint s85;
delete from public.foreningar where id = '20000000-0000-0000-0000-000000000082';
do $$ begin
  if exists (select 1 from public.dokument where forening_id = '20000000-0000-0000-0000-000000000082') then raise exception 'FEL: dokument ligger kvar efter föreningen'; end if;
end $$;
rollback to savepoint s85;
do $$ begin raise notice 'ok 85: rättade uppgifter i kön följer med mejlen, inga dubbletter, ingen tar någon annans plats, underlaget följer ansökan'; end $$;

-- ---------------------------------------------------------------------------
-- 86. Egna uppgifter och firmatecknare: namnet rättas av personen själv, adressen följer inloggningen, föreningen kryssar för firmatecknarna
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$
declare jag uuid := public.min_person_id(); f uuid := '20000000-0000-0000-0000-000000000082';
begin
  perform pg_temp.nekas('update public.personer set namn = ''X Y'' where auth_user_id = auth.uid()', 'namnet ändrades utan att det hamnade i loggen');
  perform pg_temp.nekas('select public.satt_mitt_namn('' '')', 'ett tomt namn');
  perform pg_temp.nekas(format('select public.satt_mitt_namn(%L)', (select p.namn from public.roller r join public.personer p on p.id = r.person_id where r.forening_id = f and r.person_id <> jag and r.roll = 'ordforande' limit 1)), 'kassören tog ordförandens namn');
  if public.satt_mitt_namn('  Karin   Berg-Ny ') <> 'Karin Berg-Ny' then raise exception 'FEL: namnet städades inte'; end if;
  if (select namn from public.personer where id = jag) <> 'Karin Berg-Ny' then raise exception 'FEL: namnet ändrades inte'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000093"}', true) \g /dev/null
do $$ begin
  perform pg_temp.nekas(format('select public.satt_firmatecknare(''20000000-0000-0000-0000-00000000000d'', array[%L]::uuid[])', public.min_person_id()), 'en ledamot gjorde sig själv till firmatecknare');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000082'; k uuid := (select id from public.personer where auth_user_id = '00000000-0000-0000-0000-000000000092');
begin
  if not exists (select 1 from public.logg where forening_id = f and tabell = 'personer' and rad_id = k and andrade_falt = array['namn']) then raise exception 'FEL: namnbytet syns inte i loggen'; end if;
  perform public.satt_firmatecknare(f, array[k]);
  if (select array_agg(distinct person_id) from public.roller where forening_id = f and firmatecknare and (mandat_till is null or mandat_till >= pg_temp.idag())) <> array[k] then raise exception 'FEL: fel personer är firmatecknare'; end if;
  perform pg_temp.nekas(format('select public.satt_firmatecknare(%L, array[''10000000-0000-0000-0000-0000000000b1'']::uuid[])', f), 'någon utanför styrelsen blev firmatecknare');
  perform pg_temp.nekas(format('select public.satt_firmatecknare(''20000000-0000-0000-0000-00000000000b'', array[%L]::uuid[])', k), 'firmatecknare ändrades i en annan förening');
end $$;
reset role;
do $$ begin
  update auth.users set email = 'Karin.Ny@Exempel.se' where id = '00000000-0000-0000-0000-000000000092';
  if (select epost from public.personer where auth_user_id = '00000000-0000-0000-0000-000000000092') <> 'karin.ny@exempel.se' then raise exception 'FEL: adressen följde inte med inloggningen'; end if;
end $$;
do $$ begin raise notice 'ok 86: namnet rättas av personen själv och hamnar i loggen, adressen följer inloggningen, föreningen kryssar för firmatecknarna'; end $$;

-- ---------------------------------------------------------------------------
-- 87. Abonnemanget hela vägen: beställa, ändra fakturauppgifterna, fakturan skickad och betald, säga upp, ångra och beställa igen
-- ---------------------------------------------------------------------------
create temp table ab87 (f uuid); insert into ab87 values ('20000000-0000-0000-0000-000000000082'); grant select on ab87 to authenticated;
delete from public.abonnemang where forening_id = (select f from ab87);
insert into public.abonnemang (forening_id, prov_till) select f, pg_temp.idag() + 20 from ab87;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$ declare fo uuid := (select f from ab87); begin
  perform pg_temp.nekas(format('select public.sag_upp_abonnemang(%L)', fo), 'en förening som inte har beställt sade upp');
  perform pg_temp.nekas(format('select public.andra_fakturauppgifter(%L, ''Brf Klubban, Box 1'', ''pdf'', ''a@b.se'', null)', fo), 'fakturauppgifter ändrades utan beställning');
  perform public.bestall(fo, 40, 'Brf Klubban, Box 1, 123 45 Ort', 'pdf', 'kassor@klubban.se', null, 'v1');
  perform pg_temp.nekas(format('select public.bestall(%L, 40, ''Brf Klubban, Box 1, 123 45 Ort'', ''pdf'', ''kassor@klubban.se'', null, ''v1'')', fo), 'föreningen beställde två gånger');
  perform pg_temp.nekas('select * from public.admin_abonnemang()', 'en ordförande såg alla abonnemang');
  perform pg_temp.nekas(format('select public.admin_betald(%L)', fo), 'en ordförande markerade sin egen faktura som betald');
  perform pg_temp.nekas(format('select public.admin_fakturerad(%L, ''1'', pg_temp.idag(), pg_temp.idag() + 30)', fo), 'en ordförande markerade fakturan som skickad');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000095"}', true) \g /dev/null
do $$ declare fo uuid := (select f from ab87); begin
  perform pg_temp.nekas(format('select public.andra_fakturauppgifter(%L, ''Revisorns väg 1'', ''pdf'', ''r@r.se'', null)', fo), 'revisorn ändrade fakturauppgifterna');
  perform pg_temp.nekas(format('select public.sag_upp_abonnemang(%L, ''Beslut 1'')', fo), 'revisorn sade upp Styrsam');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$ declare fo uuid := (select f from ab87); begin
  perform public.andra_fakturauppgifter(fo, ' Brf Klubban, Nya vägen 2 ', 'pdf', ' Ny.Kassor@Klubban.se ', 'Karin');
  if (select mottagare || fakturaadress || referens from public.abonnemang where forening_id = fo) <> 'ny.kassor@klubban.seBrf Klubban, Nya vägen 2Karin' then raise exception 'FEL: fakturauppgifterna sparades inte'; end if;
  perform pg_temp.nekas(format('select public.andra_fakturauppgifter(%L, ''Brf Klubban, Nya vägen 2'', ''pdf'', ''halv'', null)', fo), 'en halv adress sparades');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad"}', true) \g /dev/null
do $$ declare fo uuid := (select f from ab87); r record; begin
  select * into r from public.admin_abonnemang() x where x.forening_id = fo;
  if r.gor is distinct from 'fakturera' or r.lage <> 'bestalld' or r.mottagare <> 'ny.kassor@klubban.se' then raise exception 'FEL: beställningen syns inte för den som driver Styrsam: %', r; end if;
  if public.far_skriva(fo) then raise exception 'FEL: den som driver Styrsam får skriva i föreningen'; end if;
  perform pg_temp.nekas(format('select public.admin_betald(%L)', fo), 'en betalning utan faktura');
  perform pg_temp.nekas(format('select public.admin_fakturerad(%L, ''S-1'', pg_temp.idag(), pg_temp.idag() + 2)', fo), 'två dagars betalningstid');
  if public.admin_fakturerad(fo, 'S-1', pg_temp.idag(), pg_temp.idag() + 30) <> 5000 then raise exception 'FEL: fakturans belopp'; end if;
  if public.admin_fakturerad(fo, 'S-2', pg_temp.idag(), pg_temp.idag() + 30, 60) <> 7000 then raise exception 'FEL: rättad faktura med nytt antal'; end if;
  if (select x.gor from public.admin_abonnemang() x where x.forening_id = fo) is not null then raise exception 'FEL: inget ska göras medan fakturan väntar'; end if;
  if public.admin_betald(fo) <> (pg_temp.idag() + 30 + interval '1 year')::date then raise exception 'FEL: året räknas inte från förfallodagen'; end if;
  perform pg_temp.nekas(format('select public.admin_fakturerad(%L, ''S-3'', pg_temp.idag(), pg_temp.idag() + 30)', fo), 'nästa år fakturerades ett år för tidigt');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000092"}', true) \g /dev/null
do $$ declare fo uuid := (select f from ab87); d date; begin
  d := public.sag_upp_abonnemang(fo);
  if d <> (select betald_till from public.abonnemang where forening_id = fo) or public.abonnemang_lage(fo) <> 'aktiv' then raise exception 'FEL: uppsägningen gäller inte från årets slut'; end if;
  perform pg_temp.nekas(format('select public.sag_upp_abonnemang(%L)', fo), 'Styrsam sades upp två gånger');
  perform public.angra_uppsagning(fo);
  if (select uppsagd is not null or slutar is not null from public.abonnemang where forening_id = fo) then raise exception 'FEL: uppsägningen ångrades inte'; end if;
end $$;
reset role; update public.abonnemang set betald_till = pg_temp.idag() + 10 where forening_id = (select f from ab87); set local role authenticated;
do $$ declare fo uuid := (select f from ab87); begin
  if public.sag_upp_abonnemang(fo) <> (pg_temp.idag() + 10 + interval '1 year')::date then raise exception 'FEL: en sen uppsägning ska gälla ett år till'; end if;
end $$;
reset role; update public.abonnemang set betald_till = pg_temp.idag() - 5, slutar = pg_temp.idag() - 5 where forening_id = (select f from ab87); set local role authenticated;
do $$ declare fo uuid := (select f from ab87); begin
  if public.abonnemang_lage(fo) <> 'slut' or public.far_skriva(fo) or public.respit_till(fo) <> pg_temp.idag() + 25 then raise exception 'FEL: Styrsam slutade inte dagen efter uppsägningen'; end if;
  perform pg_temp.nekas(format('select public.angra_uppsagning(%L)', fo), 'en uppsägning ångrades efter att året tagit slut');
  perform public.bestall(fo, 60, 'Brf Klubban, Nya vägen 2', 'pdf', 'ny.kassor@klubban.se', null, 'v1');
  if public.abonnemang_lage(fo) <> 'bestalld' or not public.far_skriva(fo) then raise exception 'FEL: en ny beställning öppnade inte Styrsam'; end if;
  -- Uppsagt innan det första året är betalt: året gäller ändå, och sedan är det slut.
  if public.sag_upp_abonnemang(fo) is not null then raise exception 'FEL: sista dagen är inte känd innan året är betalt'; end if;
end $$;
reset role;
do $$ declare fo uuid := (select f from ab87); d date; begin
  perform public.markera_fakturerad(fo, 'S-9', 7000, pg_temp.idag(), pg_temp.idag() + 30); d := public.markera_betald(fo);
  if (select slutar from public.abonnemang where forening_id = fo) <> d then raise exception 'FEL: sista dagen sattes inte när året betalades'; end if;
end $$;
do $$ begin raise notice 'ok 87: beställa, ändra fakturauppgifter, fakturera, betala, säga upp, ångra och beställa igen'; end $$;

-- ---------------------------------------------------------------------------
-- 88. När en förening har slutat: besked, ånger och radering av allt, men aldrig för en förening som använder Styrsam
-- ---------------------------------------------------------------------------
create temp table ra88 (f uuid, annan uuid); insert into ra88 values ('20000000-0000-0000-0000-000000000083', '20000000-0000-0000-0000-000000000082');
grant select on ra88 to authenticated;
delete from public.abonnemang where forening_id = (select f from ra88);
insert into public.abonnemang (forening_id, prov_till) select f, pg_temp.idag() + 20 from ra88;
-- En person som bara finns i den här föreningen, och lite av det som brukar vara låst.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000088', 'ensam88@exempel.se');
insert into public.personer (id, auth_user_id, namn, epost) values ('10000000-0000-0000-0000-000000000088', '00000000-0000-0000-0000-000000000088', 'Ensam Ek', 'ensam88@exempel.se');
insert into public.roller (forening_id, person_id, roll, mandat_fran) select f, '10000000-0000-0000-0000-000000000088', 'ledamot', pg_temp.idag() - 10 from ra88;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000088"}', true) \g /dev/null
do $$ declare fo uuid := (select f from ra88); begin
  perform pg_temp.nekas(format('select public.begar_radering(%L)', fo), 'en ledamot begärde radering utan styrelsebeslut');
  if public.raderas_den(fo) is not null then raise exception 'FEL: en förening som provar har en raderingsdag'; end if;
  if public.begar_radering(fo, 'Styrelsemöte 3, paragraf 4') <> pg_temp.idag() + 30 then raise exception 'FEL: raderingen ska ske om 30 dagar'; end if;
  perform pg_temp.nekas(format('select public.begar_radering(%L, ''Styrelsemöte 3'')', fo), 'radering begärdes två gånger');
  perform pg_temp.nekas(format('select public.admin_radera_forening(%L, ''Brf'')', fo), 'en ledamot raderade föreningen');
  perform pg_temp.nekas(format('select public.admin_besked_lamnat(%L)', fo), 'en ledamot markerade beskedet som lämnat');
  perform pg_temp.nekas('select * from public.admin_raderade()', 'en ledamot såg kvittona');
  perform pg_temp.nekas(format('select public.skicka_raderingsbesked(%L)', fo), 'en ledamot skickade beskedet för hand');
  perform public.angra_radering(fo);
  if public.raderas_den(fo) is not null then raise exception 'FEL: begäran togs inte tillbaka'; end if;
  perform pg_temp.nekas(format('select public.angra_radering(%L)', fo), 'en begäran som inte finns togs tillbaka');
  perform public.begar_radering(fo, 'Styrelsemöte 3, paragraf 4');
end $$;
-- Den som inte är med i föreningen får inget veta, och den andra föreningen använder Styrsam.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$ declare fo uuid := (select f from ra88); begin
  if public.raderas_den(fo) is not null then raise exception 'FEL: en utomstående såg raderingsdagen'; end if;
  perform pg_temp.nekas(format('select public.angra_radering(%L)', fo), 'en utomstående tog tillbaka begäran');
end $$;
reset role; update public.abonnemang set radering_besked = null where forening_id = (select f from ra88); set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad"}', true) \g /dev/null
do $$ declare fo uuid := (select f from ra88); an uuid := (select annan from ra88); n text; r record; begin
  select x.namn into n from public.admin_abonnemang() x where x.forening_id = fo;
  select * into r from public.admin_abonnemang() x where x.forening_id = fo;
  if r.gor <> 'besked' or r.kontakt is null or r.radering_begard_av_namn <> 'Ensam Ek' then raise exception 'FEL: beskedet som inte gick iväg syns inte: %', r; end if;
  perform pg_temp.nekas(format('select public.admin_radera_forening(%L, %L)', fo, n), 'föreningen raderades utan besked');
  if public.admin_besked_lamnat(fo) <> pg_temp.idag() + 30 then raise exception 'FEL: 30 dagar från beskedet'; end if;
  perform pg_temp.nekas(format('select public.admin_besked_lamnat(%L)', fo), 'beskedet lämnades två gånger');
  perform pg_temp.nekas(format('select public.admin_radera_forening(%L, %L)', fo, n), 'föreningen raderades innan månaden gått');
  select x.namn into n from public.admin_abonnemang() x where x.forening_id = an;
  perform pg_temp.nekas(format('select public.admin_radera_forening(%L, %L)', an, n), 'en förening som använder Styrsam raderades');
  perform pg_temp.nekas(format('select public.admin_besked_lamnat(%L)', an), 'besked om radering till en förening som använder Styrsam');
  if public.overgiven_fil(fo || '/protokoll.pdf') then raise exception 'FEL: driften kommer åt filer från en förening som finns'; end if;
end $$;
-- En beställning stoppar raderingen, liksom ett längre prov.
reset role;
do $$ declare fo uuid := (select f from ra88); begin
  update public.abonnemang set prov_till = prov_till + 1 where forening_id = fo;
  if (select radering_begard is not null or radering_besked is not null from public.abonnemang where forening_id = fo) then raise exception 'FEL: ett längre prov stoppade inte raderingen'; end if;
  -- Tolv månader efter att provet tog slut, med en månad kvar: natten skickar beskedet när mejlen är på.
  update public.abonnemang set prov_till = (pg_temp.idag() + 20 - interval '12 months')::date where forening_id = fo;
  if public.radering_av_datum(fo) <> pg_temp.idag() + 20 then raise exception 'FEL: tolv månader räknas fel: %', public.radering_av_datum(fo); end if;
  perform public.varna_om_radering();
  update public.abonnemang set radering_besked = now() - interval '40 days', prov_till = prov_till where forening_id = fo;
  update public.abonnemang set prov_till = (pg_temp.idag() - interval '12 months')::date where forening_id = fo;
  update public.abonnemang set radering_besked = now() - interval '31 days' where forening_id = fo;
end $$;
insert into public.offertforfragningar (id, forening_id, rubrik) select '88000000-0000-0000-0000-000000000001', f, 'Tak' from ra88;
insert into public.offerter (id, forening_id, forfragan_id, anbudsgivare, pris) select '88000000-0000-0000-0000-000000000002', f, '88000000-0000-0000-0000-000000000001', 'Takfirman', 1000 from ra88;
update public.offertforfragningar set vald_offert = '88000000-0000-0000-0000-000000000002' where id = '88000000-0000-0000-0000-000000000001';
set local role authenticated;
do $$ declare fo uuid := (select f from ra88); r record; k int; begin
  select * into r from public.admin_abonnemang() x where x.forening_id = fo;
  if r.gor <> 'radera' then raise exception 'FEL: raderingen syns inte: %', r; end if;
  perform pg_temp.nekas(format('select public.admin_radera_forening(%L, ''Fel namn'')', fo), 'raderades med fel namn');
  perform public.admin_radera_forening(fo, upper(r.namn));
  if not public.overgiven_fil(fo || '/protokoll.pdf') then raise exception 'FEL: filerna går inte att ta bort efteråt'; end if;
  if public.overgiven_fil((select annan from ra88) || '/protokoll.pdf') then raise exception 'FEL: driften kommer åt en annan förenings filer'; end if;
  select konton into k from public.admin_raderade() where id = fo;
  if k is distinct from 1 then raise exception 'FEL: bara den som inte har något annat uppdrag ska tas bort: %', k; end if;
  perform public.admin_filer_borta(fo);
  if (select filer_borta from public.admin_raderade() where id = fo) is null then raise exception 'FEL: kvittot saknas'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000091"}', true) \g /dev/null
do $$ begin if public.overgiven_fil((select f from ra88) || '/protokoll.pdf') then raise exception 'FEL: en ordförande kommer åt en raderad förenings filer'; end if; end $$;
reset role;
do $$ declare fo uuid := (select f from ra88); t record; n bigint; begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'forening_id' and b.table_type = 'BASE TABLE' loop
    execute format('select count(*) from public.%I where forening_id = $1', t.table_name) into n using fo;
    if n > 0 then raise exception 'FEL: % rader är kvar i % efter raderingen', n, t.table_name; end if;
  end loop;
  if exists (select 1 from public.foreningar where id = fo) or exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000088')
     or exists (select 1 from public.personer where id = '10000000-0000-0000-0000-000000000088') then raise exception 'FEL: föreningen eller kontot är kvar'; end if;
  if not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000091') then raise exception 'FEL: en person med uppdrag i en annan förening togs bort'; end if;
end $$;
do $$ begin raise notice 'ok 88: besked, ånger och radering när en förening har slutat, och aldrig annars'; end $$;

-- 89. Kontot tas bort tolv månader efter det sista uppdraget. Namnet står kvar, och ingen med uppdrag berörs.
insert into auth.users (id, email, created_at) values
  ('89000000-0000-0000-0000-000000000001', 'forr@exempel.se', now() - interval '4 years'),
  ('89000000-0000-0000-0000-000000000002', 'nyss@exempel.se', now() - interval '4 years'),
  ('89000000-0000-0000-0000-000000000003', 'vald@exempel.se', now() - interval '4 years'),
  ('89000000-0000-0000-0000-000000000004', 'tackade-aldrig-ja@exempel.se', now() - interval '13 months'),
  ('89000000-0000-0000-0000-000000000005', 'inbjuden@exempel.se', now() - interval '3 days');
insert into public.personer (id, auth_user_id, namn, epost, telefon, skapad) select ('89100000-0000-0000-0000-00000000000' || n)::uuid, ('89000000-0000-0000-0000-00000000000' || n)::uuid, namn, epost, null, now() - interval '4 years'
  from (values (1, 'Förra Fors', 'forr@exempel.se'), (2, 'Nyss Nord', 'nyss@exempel.se'), (3, 'Vald Vik', 'vald@exempel.se')) x(n, namn, epost);
create temp table k89 as select forening_id as f from public.roller where person_id = (select id from public.personer where auth_user_id = '00000000-0000-0000-0000-000000000091') limit 1;
insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till)
  select f, '89100000-0000-0000-0000-000000000001'::uuid, 'ledamot', pg_temp.idag() - 1200, (pg_temp.idag() - interval '13 months')::date from k89
  union all select f, '89100000-0000-0000-0000-000000000002'::uuid, 'ledamot', pg_temp.idag() - 1200, (pg_temp.idag() - interval '11 months')::date from k89
  union all select f, '89100000-0000-0000-0000-000000000003'::uuid, 'ledamot', pg_temp.idag() - 1200, (pg_temp.idag() - interval '13 months')::date from k89
  union all select f, '89100000-0000-0000-0000-000000000003'::uuid, 'suppleant', pg_temp.idag() - 10, null from k89;
insert into public.inbjudningar (forening_id, nyckel_hash, roll, giltig_till, epost) select f, sha256('gammal89'), 'ledamot', now() - interval '13 months', 'x@exempel.se' from k89
  union all select f, sha256('ny89'), 'ledamot', now() + interval '3 days', 'y@exempel.se' from k89;
do $$ declare fore int := (select count(*) from public.personer where auth_user_id is not null); r jsonb; begin
  r := public.rensa_konton();
  if (select (namn, auth_user_id, epost, paminnelser)::text from public.personer where id = '89100000-0000-0000-0000-000000000001') <> '("Förra Fors",,,f)' then raise exception 'FEL: kontot efter ett gammalt uppdrag är kvar'; end if;
  if (select count(*) from public.personer where auth_user_id is not null) <> fore - 1 then raise exception 'FEL: fel konton togs bort: %', r; end if;
  if not exists (select 1 from public.roller where person_id = '89100000-0000-0000-0000-000000000001') then raise exception 'FEL: uppdraget försvann ur historiken'; end if;
  if (select array_agg(right(id::text, 1) order by id) from auth.users where id::text like '89000000%') <> '{2,3,5}' then raise exception 'FEL: fel inloggningar kvar: %', (select array_agg(id) from auth.users where id::text like '89000000%'); end if;
  if exists (select 1 from public.inbjudningar where nyckel_hash = sha256('gammal89')) or not exists (select 1 from public.inbjudningar where nyckel_hash = sha256('ny89')) then raise exception 'FEL: inbjudningarna'; end if;
  if not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000ad') then raise exception 'FEL: driftens konto togs bort'; end if;
end $$;
set local role authenticated;
do $$ begin perform pg_temp.nekas('select public.rensa_konton()', 'en användare kan rensa konton'); raise notice 'ok 89: kontot tas bort tolv månader efter det sista uppdraget, namnet står kvar'; end $$;
reset role;

-- ---------------------------------------------------------------- svensk dag
do $$ declare fel text; begin
  select string_agg(x, ', ') into fel from (
    select p.proname::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc || coalesce(pg_get_function_arguments(p.oid), '') ~* '\mcurrent_date\M'
    union all select c.table_name || '.' || c.column_name from information_schema.columns c where c.table_schema = 'public' and c.column_default ~* '\mcurrent_date\M'
    union all select p.tablename || ': ' || p.policyname from pg_policies p where p.schemaname = 'public' and coalesce(p.qual, '') || coalesce(p.with_check, '') ~* '\mcurrent_date\M') x(x);
  if fel is not null then raise exception 'FEL: räknar dagens datum på databasens klocka i stället för (now() at time zone ''Europe/Stockholm'')::date: %', fel; end if;
  raise notice 'ok 90: dagens datum är den svenska dagen i alla funktioner, förval och regler';
end $$;

-- ---------------------------------------------------------------- två som arbetar samtidigt
-- Den som trycker på något en kollega nyss tog bort får veta det, i stället för att få höra att den inte sitter i styrelsen.
-- En rad som finns i en annan förening ger samma nej som förut.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$
declare x record; borta uuid := 'ffffffff-0000-0000-0000-000000000091'; kod text; txt text;
begin
  for x in select * from (values
    ('public.markera_kallelse(%L)'), ('public.stammans_kallelse(%L, true)'), ('public.ta_bort_besiktning(%L)'), ('public.anmarkning_atgardad(%L, true, '''')'),
    ('public.protokoll_for_mote(%L)'), ('public.ta_bort_inspelning(%L)'), ('public.ta_bort_stamma(%L)'), ('public.ta_bort_avstamning(%L)'),
    ('public.ta_bort_protokollutkast(%L)'), ('public.protokoll_klart(%L)'), ('public.anvand_protokollforslag(%L, false)')) v(anrop)
  loop
    kod := null;
    begin execute 'select ' || format(x.anrop, borta); exception when others then get stacked diagnostics kod = returned_sqlstate, txt = message_text; end;
    if kod is distinct from 'PT409' or txt !~ '(finns inte kvar|redan borttage)' then raise exception 'FEL: fel besked när raden är borta, %: % %', x.anrop, kod, txt; end if;
  end loop;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true) \g /dev/null
do $$
declare kod text; txt text;
begin
  begin perform public.markera_kallelse((select id from insp where namn = 'mote71')); exception when others then get stacked diagnostics kod = returned_sqlstate, txt = message_text; end;
  if kod is distinct from '42501' or txt <> 'Bara styrelsen skickar kallelsen' then raise exception 'FEL: grannen fick fel nej: % %', kod, txt; end if;
  raise notice 'ok 91: den som trycker på något en kollega har tagit bort får veta det, och en utomstående får samma nej som förut';
end $$;
reset role;

-- ---------------------------------------------------------------- uppdraget som är slut
-- Den som har slutat får veta vilket uppdrag det gällde. Den som har ett uppdrag, och den som aldrig har haft något, får inget svar.
do $$ declare f uuid := '20000000-0000-0000-0000-000000000ee1'; begin
  insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000920', 'slut92@exempel.se');
  insert into public.personer (id, namn, auth_user_id) values ('92000000-0000-0000-0000-000000000001', 'Slut Slutsson', '00000000-0000-0000-0000-000000000920');
  insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till) values (f, '92000000-0000-0000-0000-000000000001', 'ledamot', pg_temp.idag() - 400, pg_temp.idag() - 1);
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000920"}', true) \g /dev/null
do $$ declare r record; begin
  if exists (select 1 from public.foreningar) or exists (select 1 from public.roller) then raise exception 'FEL: den som har slutat ser föreningen'; end if;
  select * into r from public.mitt_uppdrag_utanfor();
  if r.roll is distinct from 'ledamot' or r.till is distinct from pg_temp.idag() - 1 or r.forening is null then raise exception 'FEL: uppdraget som är slut: %', r; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
do $$ begin
  if exists (select 1 from public.mitt_uppdrag_utanfor() u where u.roll <> 'ordforande' and u.forening is not null and u.till is null) then raise exception 'FEL: ett pågående uppdrag räknades som slut'; end if;
end $$;
reset role;
update public.roller set mandat_fran = pg_temp.idag() + 10, mandat_till = null where person_id = '92000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000920"}', true) \g /dev/null
do $$ begin
  if (select u.fran from public.mitt_uppdrag_utanfor() u) is distinct from pg_temp.idag() + 10 then raise exception 'FEL: uppdraget som inte har börjat'; end if;
end $$;
reset role;
set local role anon;
do $$ begin perform pg_temp.nekas('select public.mitt_uppdrag_utanfor()', 'en utomstående frågar om uppdrag'); raise notice 'ok 92: den vars uppdrag är slut eller inte har börjat får veta vilket, och ser inget annat'; end $$;
reset role;

-- ---------------------------------------------------------------- en sparning tas emot en gång
-- Samma nummer en gång till gör ingenting nytt, och svaret från första gången lämnas igen. Ett nej från databasen förbrukar inget nummer.
do $$ declare namn text; begin
  select string_agg(p.proname, ', ') into namn from pg_proc p join pg_language l on l.oid = p.prolang
  where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.provolatile = 'v' and l.lanname = 'plpgsql'
    and p.prorettype not in ('void'::regtype, 'trigger'::regtype) and p.proname not like 'admin\_%' and p.proname <> 'minns'
    and p.proname not in ('hamta_profil', 'skapa_profillank')   -- stängda i produktionen, öppnas bara av provet ovan
    and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
    and p.prosrc not like '%public.minns(%';
  if namn is not null then raise exception 'FEL: ändrar något och svarar, men minns inte svaret: %', namn; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1"}', true) \g /dev/null
select set_config('request.headers', '{"x-styrsam-nyckel":"93000000-0000-4000-8000-000000000001"}', true) \g /dev/null
do $$
declare f uuid := '20000000-0000-0000-0000-000000000ee1'; svar uuid; kod text; tips text; detalj text; n int;
begin
  perform public.fore_anrop();
  svar := public.foresla_leverantor(f, 'Nittiotre Snöröjning', null, '5402-9681');
  if svar is null then raise exception 'FEL: svaret försvann på vägen'; end if;
  perform set_config('styrsam.nyckel', '', true);
  begin perform public.fore_anrop(); exception when others then get stacked diagnostics kod = returned_sqlstate, tips = pg_exception_hint, detalj = pg_exception_detail; end;
  if kod is distinct from 'PT409' or tips <> 'redan_sparat' or detalj::jsonb #>> '{}' <> svar::text then raise exception 'FEL: samma nummer två gånger: % % %', kod, tips, detalj; end if;

  -- Ett nej rullar tillbaka numret, så att det går att rätta och försöka igen.
  perform set_config('request.headers', '{"x-styrsam-nyckel":"93000000-0000-4000-8000-000000000002"}', true);
  begin perform public.fore_anrop(); raise exception 'nej'; exception when others then null; end;
  perform public.fore_anrop();

  -- Utan nummer, eller med något som inte är ett nummer, går anropet rakt igenom.
  perform set_config('request.headers', '{"x-styrsam-nyckel":"93; drop table"}', true); perform public.fore_anrop(); perform public.fore_anrop();
  perform set_config('request.headers', '{}', true); perform public.fore_anrop();
  perform set_config('request.headers', '', true); perform public.fore_anrop();
  perform pg_temp.nekas('select 1 from public.sparnycklar', 'en inloggad läser numren');
  perform pg_temp.nekas('select public.rensa_sparnycklar()', 'en inloggad tömmer numren');
end $$;
reset role;
set local role anon;
do $$ begin
  perform public.fore_anrop();
  perform pg_temp.nekas('select 1 from public.sparnycklar', 'en utomstående läser numren');
end $$;
reset role;
do $$ begin
  update public.sparnycklar set skapad = now() - interval '2 hours' where nyckel = '93000000-0000-4000-8000-000000000001';
  perform public.rensa_sparnycklar();
  if exists (select 1 from public.sparnycklar where nyckel = '93000000-0000-4000-8000-000000000001') or not exists (select 1 from public.sparnycklar where nyckel = '93000000-0000-4000-8000-000000000002') then
    raise exception 'FEL: gallringen av numren'; end if;
  raise notice 'ok 93: en sparning tas emot en gång, också när svaret försvann på vägen';
end $$;

-- ---------------------------------------------------------------- 94. En länk till ett videomöte som plats
-- En riktig länk från Teams är ofta över 200 tecken och kapades förr av gränsen för platsen. Nu får den tusen.
do $$
declare f uuid := '20000000-0000-0000-0000-000000000ee1'; lank text := 'https://teams.microsoft.com/l/meetup-join/' || repeat('a', 300); m uuid; pr uuid;
begin
  perform set_config('request.headers', '{}', true);
  m := public.planera_mote(f, null, pg_temp.idag() + 9, '18:00', lank, '["Mötet öppnas", "Mötet avslutas"]', false);
  if (select plats from public.moten where id = m) is distinct from lank then raise exception 'FEL: länken till mötet kapades'; end if;
  begin perform public.planera_mote(f, m, pg_temp.idag() + 9, '18:00', repeat('x', 1001), '["Mötet öppnas"]', false); raise exception 'FEL: platsen får vara hur lång som helst';
  exception when sqlstate '22023' then null; end;
  pr := public.spara_protokoll(f, null, pg_temp.idag(), lank, '{"narvarande":[],"punkter":[{"rubrik":"Mötet öppnas","text":"Ordföranden öppnade mötet.","beslut":[]}]}');
  if not exists (select 1 from public.protokoll p join public.moten x on x.id = p.mote_id where p.id = pr and x.plats = lank) then raise exception 'FEL: länken i protokollet kapades'; end if;
  if pg_get_functiondef('public.planera_stamma(uuid, uuid, text, date, time, text, jsonb, integer, date, jsonb)'::regprocedure) not like '%) > 1000 then%' then raise exception 'FEL: stämmans plats har kvar den gamla gränsen'; end if;
  raise notice 'ok 94: en länk till ett videomöte får plats, i mötet, stämman och protokollet';
end $$;

rollback;
