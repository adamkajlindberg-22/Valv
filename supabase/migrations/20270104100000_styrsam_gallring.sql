-- Integritetspolicyn säger hur länge Styrsams egna uppgifter sparas: registreringar tolv månader, synpunkter 24 månader,
-- felrapporter och loggen över skickade brev 90 dagar. Hittills raderades de bara när en ny rad av samma slag kom in,
-- så utan nya registreringar låg gamla kvar. Nu görs det varje natt.
create function public.rensa_egna_uppgifter() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare reg int; syn int; fel int; brev int;
begin
  delete from public.intresseanmalningar where skapad < now() - interval '12 months'; get diagnostics reg = row_count;
  delete from public.synpunkter where skapad < now() - interval '24 months'; get diagnostics syn = row_count;
  delete from public.felrapporter where tid < now() - interval '90 days'; get diagnostics fel = row_count;
  delete from public.brev_logg where skickad < now() - interval '90 days'; get diagnostics brev = row_count;
  return jsonb_build_object('registreringar', reg, 'synpunkter', syn, 'felrapporter', fel, 'brev', brev);
end $$;
revoke execute on function public.rensa_egna_uppgifter() from public, anon, authenticated;
grant execute on function public.rensa_egna_uppgifter() to service_role;

do $outer$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('styrsam-rensa-egna', '47 2 * * *', 'select public.rensa_egna_uppgifter()');
    exception when others then
      raise notice 'Gallringen av Styrsams egna uppgifter schemalades inte: %', sqlerrm;
    end;
  end if;
end $outer$;
