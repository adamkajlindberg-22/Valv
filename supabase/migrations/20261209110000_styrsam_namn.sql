-- Produkten heter Styrsam. Två felmeddelanden som visas för styrelsen nämnde det gamla namnet.
-- Funktionerna skrivs om från sin nuvarande definition, så att inget annat i dem ändras.
do $$
declare
  f record;
  d text;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('bestall', 'lagg_in_faktura')
  loop
    d := pg_get_functiondef(f.oid);
    d := replace(replace(d, 'beställt Valv''', 'beställt Styrsam'''), 'finns redan i Valv''', 'finns redan i Styrsam''');
    execute d;
  end loop;
end $$;
