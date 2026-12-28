-- Styrelsen når varandra. Appen säger ofta att något väntar på en annan ledamot, men hade inget sätt att nå den personen.
-- Nu kan var och en lägga in sitt eget telefonnummer, och de som har ett pågående uppdrag i föreningen ser varandras
-- nummer och e-post. Boende, tidigare ledamöter och andra föreningar ser dem aldrig.
-- Styrsam skickar inget av sig självt. Knapparna öppnar telefonens egna meddelanden, mejl och samtal.

-- Numret ändras bara genom satt_min_telefon(), och e-posten följer med inloggningen. Utan den här raden gick det att
-- skriva vad som helst i sin egen e-post, och den adressen hamnar i kollegornas mejl.
revoke update (epost, telefon) on public.personer from authenticated;
revoke insert (epost, telefon) on public.personer from authenticated;
alter table public.personer add constraint personer_telefon check (telefon is null or telefon ~ '^[0-9+][0-9 ()-]{5,19}$');

create function public.satt_min_telefon(p_telefon text) returns text
language plpgsql security definer set search_path = '' as $$
declare t text := nullif(btrim(regexp_replace(coalesce(p_telefon, ''), '\s+', ' ', 'g')), ''); jag uuid := public.min_person_id();
begin
  if jag is null or not exists (select 1 from public.mina_foreningar()) then
    raise exception 'Bara den som har ett uppdrag i en förening kan lägga in sitt nummer' using errcode = '42501';
  end if;
  if t is not null and (t !~ '^[0-9+][0-9 ()-]{5,19}$' or length(regexp_replace(t, '\D', '', 'g')) < 6) then
    raise exception 'Skriv telefonnumret med siffror, till exempel 070-123 45 67' using errcode = '22023';
  end if;
  update public.personer set telefon = t where id = jag;
  return t;
end $$;
revoke execute on function public.satt_min_telefon(text) from public, anon;
grant execute on function public.satt_min_telefon(text) to authenticated;

-- Fungerar också i läsläge: att ringa en kollega ändrar ingenting i Styrsam.
create function public.styrelsens_kontakt(p_forening uuid) returns table (person_id uuid, epost text, telefon text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, nullif(p.epost, ''), p.telefon
    from public.roller r join public.personer p on p.id = r.person_id
   where r.forening_id = p_forening and p_forening in (select public.mina_foreningar())
     and r.roll <> 'boende'
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
$$;
revoke execute on function public.styrelsens_kontakt(uuid) from public, anon;
grant execute on function public.styrelsens_kontakt(uuid) to authenticated;

-- Numret behövs bara så länge uppdraget pågår. Natten efter att det sista uppdraget har tagit slut tas det bort.
create or replace function public.rensa_egna_uppgifter() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare reg int; syn int; fel int; brev int; tel int;
begin
  delete from public.intresseanmalningar where skapad < now() - interval '12 months'; get diagnostics reg = row_count;
  delete from public.synpunkter where skapad < now() - interval '24 months'; get diagnostics syn = row_count;
  delete from public.felrapporter where tid < now() - interval '90 days'; get diagnostics fel = row_count;
  delete from public.brev_logg where skickad < now() - interval '90 days'; get diagnostics brev = row_count;
  update public.personer p set telefon = null
   where p.telefon is not null and not exists (
     select 1 from public.roller r where r.person_id = p.id and r.roll <> 'boende' and (r.mandat_till is null or r.mandat_till >= current_date));
  get diagnostics tel = row_count;
  return jsonb_build_object('registreringar', reg, 'synpunkter', syn, 'felrapporter', fel, 'brev', brev, 'telefonnummer', tel);
end $$;
revoke execute on function public.rensa_egna_uppgifter() from public, anon, authenticated;
grant execute on function public.rensa_egna_uppgifter() to service_role;
