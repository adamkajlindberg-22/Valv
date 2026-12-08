-- Valv: styrelsen bjuder in sina ledamöter i den riktiga appen.
-- Supabase tar inte emot nya konton på egen hand. Ett konto skapas bara av servern, för den som har
-- en giltig inbjudan, och inbjudan låses då till den första e-postadressen. Den som tackar ja måste
-- vara inloggad med just den adressen.

alter table public.inbjudningar add column epost text check (length(epost) <= 254);

-- ---------------------------------------------------------------- 1. Vad inbjudan gäller
-- Den som har länken får se föreningens namn, rollen och hur länge inbjudan gäller. Inget annat.
create or replace function public.inbjudan_info(p_nyckel text)
returns table (forening text, roll text, giltig_till timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.namn, i.roll, i.giltig_till
  from public.inbjudningar i join public.foreningar f on f.id = i.forening_id
  where p_nyckel is not null and length(p_nyckel) = 64
    and i.nyckel_hash = sha256(convert_to(p_nyckel, 'UTF8')) and i.anvand is null and i.giltig_till > now()
$$;
revoke execute on function public.inbjudan_info(text) from public;
grant execute on function public.inbjudan_info(text) to anon, authenticated;

-- ---------------------------------------------------------------- 2. Inbjudan låses till en adress
-- Anropas bara av servern (funktionen ta-emot-inbjudan) innan den skapar kontot.
-- Samma adress igen går bra, så att den inbjudna kan be om en ny kod. En annan adress går inte.
create or replace function public.reservera_inbjudan(p_nyckel text, p_epost text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(p_epost));
begin
  if e is null or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 254 then return false; end if;
  update public.inbjudningar set epost = e
    where nyckel_hash = sha256(convert_to(coalesce(p_nyckel, ''), 'UTF8')) and anvand is null and giltig_till > now()
      and (epost is null or epost = e);
  return found;
end $$;
revoke execute on function public.reservera_inbjudan(text, text) from public, anon, authenticated;
grant execute on function public.reservera_inbjudan(text, text) to service_role;

-- ---------------------------------------------------------------- 3. Tacka ja, med namn första gången
-- Den som är ny i Valv får sin profil i samma steg, med namnet den själv skrev.
drop function public.tacka_ja(text);
create function public.tacka_ja(p_nyckel text, p_namn text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.inbjudningar;
  jag uuid := public.min_person_id();
  min_epost text := (select lower(email) from auth.users where id = auth.uid());
begin
  if auth.uid() is null then raise exception 'Logga in först' using errcode = '42501'; end if;
  select * into i from public.inbjudningar
    where nyckel_hash = sha256(convert_to(coalesce(p_nyckel, ''), 'UTF8')) and anvand is null and giltig_till > now()
    for update;
  if not found then raise exception 'Inbjudan gäller inte längre' using errcode = '22023'; end if;
  if i.epost is not null and i.epost is distinct from min_epost then
    raise exception 'Inbjudan är skickad till en annan e-postadress' using errcode = '42501';
  end if;
  if jag is null then
    if coalesce(length(trim(p_namn)), 0) = 0 or length(p_namn) > 100 then
      raise exception 'Skriv ditt namn' using errcode = '22023';
    end if;
    insert into public.personer (auth_user_id, namn, epost, inloggningssatt)
      values (auth.uid(), trim(p_namn), min_epost, 'epostkod') returning id into jag;
  end if;
  update public.inbjudningar set anvand = now() where id = i.id;
  insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till)
    values (i.forening_id, jag, i.roll, i.mandat_fran, i.mandat_till)
    on conflict (forening_id, person_id, roll) do update set mandat_fran = excluded.mandat_fran, mandat_till = excluded.mandat_till;
  return i.forening_id;
end $$;
revoke execute on function public.tacka_ja(text, text) from public, anon;
grant execute on function public.tacka_ja(text, text) to authenticated;
