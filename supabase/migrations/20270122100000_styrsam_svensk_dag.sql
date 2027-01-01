-- Dagens datum är den svenska dagen, överallt.
-- Databasens klocka går på UTC. Mellan midnatt och klockan ett, eller två på sommaren, är det ännu gårdagen där.
-- Appen räknar på svensk tid, och en del av funktionerna gjorde det. De andra använde current_date: då kunde en betalning
-- med dagens datum nekas, ett beslut få gårdagens datum och en ny ledamot få vänta en timme på att komma in.
do $mig$
declare f record;
begin
  for f in select p.oid, pg_get_functiondef(p.oid) as def from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosrc || coalesce(pg_get_function_arguments(p.oid), '') ~* '\mcurrent_date\M'
  loop
    execute regexp_replace(f.def, '\mcurrent_date\M', '(now() at time zone ''Europe/Stockholm'')::date', 'gi');
  end loop;
  for f in select c.table_name, c.column_name, c.column_default as def from information_schema.columns c
    where c.table_schema = 'public' and c.column_default ~* '\mcurrent_date\M'
  loop
    execute format('alter table public.%I alter column %I set default %s', f.table_name, f.column_name,
      regexp_replace(f.def, '\mcurrent_date\M', '(now() at time zone ''Europe/Stockholm'')::date', 'gi'));
  end loop;
  for f in select p.tablename, p.policyname, p.qual, p.with_check from pg_policies p
    where p.schemaname = 'public' and coalesce(p.qual, '') || coalesce(p.with_check, '') ~* '\mcurrent_date\M'
  loop
    execute format('alter policy %I on public.%I', f.policyname, f.tablename)
      || case when f.qual is null then '' else ' using (' || regexp_replace(f.qual, '\mcurrent_date\M', '(now() at time zone ''Europe/Stockholm'')::date', 'gi') || ')' end
      || case when f.with_check is null then '' else ' with check (' || regexp_replace(f.with_check, '\mcurrent_date\M', '(now() at time zone ''Europe/Stockholm'')::date', 'gi') || ')' end;
  end loop;
end $mig$;

-- Två ställen gjorde om en tidpunkt till datum på databasens klocka.
do $mig$
declare d text;
begin
  select pg_get_functiondef('public.boendesidan'::regproc) into d;
  execute replace(replace(d, 'x.uppladdad::date', '(x.uppladdad at time zone ''Europe/Stockholm'')::date'), 'd.uppladdad::date', '(d.uppladdad at time zone ''Europe/Stockholm'')::date');
  select pg_get_functiondef('public.hamta_profil'::regproc) into d;
  execute replace(d, 'extract(year from now())', 'extract(year from now() at time zone ''Europe/Stockholm'')');
end $mig$;

-- Protokollet och inspelningen börjar tidigast dagen för mötet. Det räknades som 24 timmar, och det dygn klockan ställs
-- om till vintertid är 25 timmar långt. Nu är det dagen som räknas, som appen säger.
do $mig$
declare d text; f text; gammal constant text := 'if m.datum > now() + interval ''1 day'' then';
begin
  foreach f in array array['public.protokoll_for_mote', 'public.starta_inspelning'] loop
    select pg_get_functiondef(f::regproc) into d;
    if position(gammal in d) = 0 then raise exception 'Regeln hittades inte i %', f; end if;
    execute replace(d, gammal, 'if (m.datum at time zone ''Europe/Stockholm'')::date > (now() at time zone ''Europe/Stockholm'')::date then');
  end loop;
end $mig$;
