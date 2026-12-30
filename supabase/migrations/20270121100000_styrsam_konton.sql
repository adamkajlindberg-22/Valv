-- Integritetspolicyn säger att kontot finns så länge personen har en roll i en förening. Hittills togs det bara bort när en
-- hel förening raderades. Nu tar natten bort kontot, e-postadressen och de egna anteckningarna tolv månader efter att det sista
-- uppdraget tog slut. Tolv månader, så att den som väljs om eller vars nya mandattid skrivs in sent har kvar sitt konto.
-- Namnet står kvar i protokoll, attester och logg, som föreningen måste kunna visa. Inbjudningar innehåller också en e-postadress
-- och tas bort tolv månader efter att de slutade gälla.
create function public.rensa_konton() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_personer uuid[]; v_konton uuid[]; utan int; inb int;
begin
  select array_agg(p.id), array_agg(p.auth_user_id) filter (where p.auth_user_id is not null) into v_personer, v_konton
  from public.personer p
  where (p.auth_user_id is not null or p.epost is not null)
    and p.skapad < now() - interval '12 months'
    and not exists (select 1 from public.roller r where r.person_id = p.id and (r.mandat_till is null or r.mandat_till >= current_date - interval '12 months'))
    and not exists (select 1 from public.styrsam_admin s where s.user_id = p.auth_user_id);
  delete from public.motesanteckningar where person_id = any (v_personer);
  update public.personer set auth_user_id = null, epost = null, telefon = null, paminnelser = false where id = any (v_personer);
  delete from auth.users where id = any (v_konton);
  -- Den som fick ett konto genom en inbjudan men aldrig tackade ja har inget namn i Styrsam.
  delete from auth.users u where u.created_at < now() - interval '12 months'
    and not exists (select 1 from public.personer p where p.auth_user_id = u.id)
    and not exists (select 1 from public.styrsam_admin s where s.user_id = u.id);
  get diagnostics utan = row_count;
  delete from public.inbjudningar where giltig_till < now() - interval '12 months';
  get diagnostics inb = row_count;
  return jsonb_build_object('konton', coalesce(cardinality(v_personer), 0), 'utan_uppdrag', utan, 'inbjudningar', inb);
end $$;
revoke execute on function public.rensa_konton() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('styrsam-rensa-konton', '3 3 * * *', 'select public.rensa_konton()');
  end if;
end $$;
