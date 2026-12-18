-- Kör databasens tester i den riktiga databasen, utan att något sparas.
-- Testerna körs inne i ett enda block som alltid slutar med ett fel, så allt rullas tillbaka.
-- Inga mejl skickas: mejlen går via pg_net först när transaktionen sparas, och det gör den aldrig här.
-- Körs i SQL-redigeraren i Supabase, i tre steg. Kör varje steg för sig.

-- Steg 1. Databasen hämtar testfilerna från GitHub. Byt COMMIT mot hela id:t för den version som ligger ute.
select net.http_get('https://raw.githubusercontent.com/adamkajlindberg-22/Valv/COMMIT/supabase/tests/rls_test.sql'),
       net.http_get('https://raw.githubusercontent.com/adamkajlindberg-22/Valv/COMMIT/supabase/tests/live_flode_test.sql'),
       net.http_get('https://raw.githubusercontent.com/adamkajlindberg-22/Valv/COMMIT/supabase/seed/testforening.sql');

-- Steg 2. Vänta några sekunder och kör sedan blocket. Svaret är alltid ett fel:
-- "SLUT: 65 av 65 databastester och 3 av 3 flödessteg ..." betyder att allt gick igenom.
-- "STOPP i ..." säger vilket test som inte gick igenom och varför.
do $k$
declare
  r text := (select content from net._http_response where content like '-- Test av radnivåskyddet%' order by id desc limit 1);
  fl text := (select content from net._http_response where content like '-- Testar det riktiga lägets flöde%' order by id desc limit 1);
  sd text := (select content from net._http_response where content like '-- Testförening för att prova Styrsam%' order by id desc limit 1);
  ok_rls int := 0; meddelande text; del text := 'databastesterna';
begin
  if r is null or fl is null or sd is null then raise exception 'Testfilerna är inte hämtade än. Kör steg 1 och vänta några sekunder.'; end if;
  begin
    -- Det som bara psql förstår tas bort, och varje godkänt test räknas.
    r := regexp_replace(r, '^\\set[^\n]*$', '', 'gn');
    r := regexp_replace(r, '^begin;$', '', 'n');
    r := regexp_replace(r, '^rollback;$', '', 'gn');
    r := replace(r, ' \g /dev/null', ';');
    r := replace(r, 'raise notice ''ok', 'perform set_config(''styrsam.ok'', coalesce(current_setting(''styrsam.ok'', true), '''') || ''x'', true); raise notice ''ok');
    execute r;
    reset role;
    ok_rls := length(current_setting('styrsam.ok', true));
    perform set_config('styrsam.ok', '', true);

    -- Flödet får en egen testförening, så att det går att köra även där Brf Testlinden redan finns.
    del := 'kassörens flöde';
    sd := replace(replace(sd, 'Brf Testlinden', 'Brf Provlinden'), '769699-0001', '769699-0006');
    fl := replace(replace(fl, 'Brf Testlinden', 'Brf Provlinden'), '769699-0001', '769699-0006');
    fl := regexp_replace(fl, '^\\set[^\n]*$', '', 'gn');
    fl := regexp_replace(fl, '^begin;$', '', 'n');
    fl := regexp_replace(fl, '^rollback;$', '', 'gn');
    fl := regexp_replace(fl, '^alter table auth\.users[^\n]*$', '', 'n');
    fl := replace(fl, '\ir ../seed/testforening.sql', 'select set_config(''valv.epost'', ''kassor@exempel.se'', true);' || chr(10) || sd);
    fl := replace(fl, ' \g /dev/null', ';');
    fl := replace(fl, 'raise notice ''ok', 'perform set_config(''styrsam.ok'', coalesce(current_setting(''styrsam.ok'', true), '''') || ''x'', true); raise notice ''ok');
    execute fl;
  exception when others then
    meddelande := sqlerrm;
    reset role;
    raise exception 'STOPP i %, efter % av 65 databastester: %', del, ok_rls, meddelande;
  end;
  reset role;
  raise exception 'SLUT: % av 65 databastester och % av 3 flödessteg gick igenom, inget sparat', ok_rls, length(current_setting('styrsam.ok', true));
end $k$;

-- Steg 3. Ta bort de hämtade filerna ur pg_net:s logg.
delete from net._http_response
 where content like '-- Test av radnivåskyddet%' or content like '-- Testar det riktiga lägets flöde%' or content like '-- Testförening för att prova Styrsam%';
