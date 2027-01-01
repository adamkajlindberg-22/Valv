-- En sparning tas emot en enda gång, också när svaret försvinner på vägen.
--
-- I källare och hissar hinner en sparning ofta fram till databasen men svaret kommer aldrig tillbaka. Då ser det ut som att
-- inget har sparats, och den som trycker igen får samma lån, möte eller ärende två gånger. Appen skickar därför med ett nummer
-- på varje sparning och försöker igen med samma nummer. Här tas numret emot innan något annat körs. Har det redan använts
-- görs ingenting nytt, och svaret från första gången lämnas en gång till.
--
-- Numret skrivs i samma transaktion som sparningen. Säger databasen nej till sparningen försvinner också numret.

create table public.sparnycklar (
  nyckel uuid primary key,
  skapad timestamptz not null default now(),
  svar jsonb
);
comment on table public.sparnycklar is 'Nummer på sparningar som har tagits emot, och vad de svarade. Tas bort efter 40 minuter.';
create index sparnycklar_skapad on public.sparnycklar (skapad);
alter table public.sparnycklar enable row level security;
revoke all on public.sparnycklar from public, anon, authenticated;

-- Körs av PostgREST före varje anrop. Hämtningar har inget nummer och går rakt igenom.
create function public.fore_anrop() returns void
language plpgsql security definer set search_path = '' as $$
declare
  k text := nullif(current_setting('request.headers', true), '')::json ->> 'x-styrsam-nyckel';
  gammalt jsonb;
begin
  if k is null or k !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or current_setting('transaction_read_only') = 'on' then
    return;
  end if;
  -- Pågår den första sparningen fortfarande väntar raden här tills den är klar.
  insert into public.sparnycklar (nyckel) values (k::uuid) on conflict do nothing;
  if found then
    perform set_config('styrsam.nyckel', k, true);
    return;
  end if;
  select s.svar into gammalt from public.sparnycklar s where s.nyckel = k::uuid;
  raise exception 'Det är redan sparat' using errcode = 'PT409', detail = coalesce(gammalt::text, ''), hint = 'redan_sparat';
end $$;
revoke all on function public.fore_anrop() from public;
grant execute on function public.fore_anrop() to anon, authenticated, service_role;

-- Lägger undan svaret och lämnar det vidare som det är: return public.minns((svaret)::typen).
create function public.minns(p anyelement) returns anyelement
language plpgsql security definer set search_path = '' as $$
declare k text := nullif(current_setting('styrsam.nyckel', true), '');
begin
  if k is not null then
    update public.sparnycklar set svar = to_jsonb(p) where nyckel = k::uuid;
  end if;
  return p;
end $$;
-- Två av funktionerna kör som den inloggade, så den behöver få använda den. Den når bara numret på sin egen pågående sparning.
revoke all on function public.minns(anyelement) from public;
grant execute on function public.minns(anyelement) to anon, authenticated, service_role;

-- Rader som läggs in direkt i en tabell, och där appen behöver veta vilken rad det blev.
create function public.minns_raden() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.minns(new.id);
  return null;
end $$;
revoke all on function public.minns_raden() from public, anon, authenticated;
create trigger minns_raden after insert on public.ansokningar for each row execute function public.minns_raden();
create trigger minns_raden after insert on public.offertforfragningar for each row execute function public.minns_raden();

-- Varje funktion som ändrar något och svarar med ett värde lägger undan sitt svar. Resten av funktionen är oförändrad.
-- Databastestet ok 93 säger till om en ny funktion glömmer det.
do $$
declare f record; ny text; antal int := 0;
begin
  for f in
    select p.oid, p.proname, pg_get_functiondef(p.oid) as def, pg_get_function_result(p.oid) as typ
    from pg_proc p join pg_language l on l.oid = p.prolang
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.provolatile = 'v' and l.lanname = 'plpgsql'
      and not p.proretset and p.prorettype not in ('void'::regtype, 'trigger'::regtype)
      and p.proname not like 'admin\_%' and p.proname <> 'minns'
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
  loop
    ny := regexp_replace(f.def, '\mreturn\s+([^;]+);', format('return public.minns((\1)::%s);', f.typ), 'g');
    if ny = f.def then raise exception 'Funktionen % har inget svar att lägga undan', f.proname; end if;
    execute ny;
    antal := antal + 1;
  end loop;
  raise notice '% funktioner minns sitt svar', antal;
end $$;

-- De boendes formulär svarar med en rad i stället för ett värde.
do $$
declare f record; ny text;
begin
  for f in
    select pg_get_functiondef(p.oid) as def, v.falt, v.typer
    from (values ('skicka_arende', array['kod', 'lank', 'mejlad'], 'kod text, lank text, mejlad boolean'),
                 ('skicka_ansokan', array['kod', 'lank', 'mejlad'], 'kod text, lank text, mejlad boolean'),
                 ('stall_i_ko', array['lank', 'nummer', 'mejlad'], 'lank text, nummer integer, mejlad boolean')) v(namn, falt, typer)
    join pg_proc p on p.proname = v.namn and p.pronamespace = 'public'::regnamespace
  loop
    ny := regexp_replace(f.def, '\mreturn query select ([^;]+?), ([^,;]+), ([^,;]+);',
      format('return query select x.* from jsonb_to_recordset(public.minns((select jsonb_agg(to_jsonb(s)) from (select \1 as %I, \2 as %I, \3 as %I) s))) as x(%s);',
             f.falt[1], f.falt[2], f.falt[3], f.typer), 'g');
    if ny = f.def then raise exception 'Formuläret svarar inte som väntat'; end if;
    execute ny;
  end loop;
end $$;

create function public.rensa_sparnycklar() returns void
language sql security definer set search_path = '' as $$
  delete from public.sparnycklar where skapad < now() - interval '40 minutes';
$$;
revoke all on function public.rensa_sparnycklar() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('styrsam-rensa-sparnycklar', '*/10 * * * *', 'select public.rensa_sparnycklar()');
  end if;
  -- Rollen finns i Supabase. Inställningen följer inte med i en kopia av databasen, se docs/drift/sakerhetskopia.md.
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'public.fore_anrop';
  end if;
end $$;
notify pgrst, 'reload schema';
notify pgrst, 'reload config';
