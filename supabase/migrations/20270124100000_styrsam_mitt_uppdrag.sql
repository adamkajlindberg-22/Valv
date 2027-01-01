-- Den vars uppdrag har tagit slut, eller inte har börjat än, fick läsa att kontot "inte är kopplat till någon förening ännu".
-- Nu får personen veta vilket uppdrag det gäller och dagen. Bara det egna uppdraget, och inget annat om föreningen än namnet.
create or replace function public.mitt_uppdrag_utanfor()
returns table (forening text, roll text, fran date, till date)
language sql stable security definer set search_path = '' as $$
  select f.namn, r.roll, r.mandat_fran, r.mandat_till
    from public.roller r join public.foreningar f on f.id = r.forening_id
   where r.person_id = public.min_person_id()
     and (r.mandat_fran > (now() at time zone 'Europe/Stockholm')::date or r.mandat_till < (now() at time zone 'Europe/Stockholm')::date)
   order by r.mandat_fran > (now() at time zone 'Europe/Stockholm')::date desc, r.mandat_till desc nulls first
   limit 1
$$;
revoke all on function public.mitt_uppdrag_utanfor() from public, anon;
grant execute on function public.mitt_uppdrag_utanfor() to authenticated;
