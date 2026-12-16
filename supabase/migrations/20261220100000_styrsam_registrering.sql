-- Registrering av nya föreningar och inbjudan av hela styrelsen.
--
-- 1. Registreringen på hemsidan tar också föreningens organisationsnummer, så att vi kan kontrollera
--    styrelsen hos Bolagsverket utan att fråga igen.
-- 2. Styrsam godkänner en registrering med ett enda kommando, godkann_anmalan. Föreningen läggs upp,
--    provperioden startar och den som registrerade får en inbjudan som bara fungerar med hennes eller
--    hans e-postadress.
-- 3. Den första personen kan bjuda in resten av styrelsen även om hon eller han inte är ordförande,
--    om Bolagsverket visar att personen är firmatecknare.
-- 4. En inbjudan som ingen har svarat på kan skickas igen med en ny länk. Den gamla slutar fungera.

-- ---------------------------------------------------------------- 1. Organisationsnummer i registreringen
alter table public.intresseanmalningar
  add column orgnr text check (orgnr is null or orgnr ~ '^\d{6}-\d{4}$'),
  add column forening_id uuid references public.foreningar (id) on delete set null;
comment on column public.intresseanmalningar.orgnr is 'Föreningens organisationsnummer, som NNNNNN-NNNN.';
comment on column public.intresseanmalningar.forening_id is 'Föreningen som lades upp när registreringen godkändes.';

drop function public.anmal_intresse(text, int, text, text, text, text, text);
create function public.anmal_intresse(p_forening text, p_hushall int, p_namn text, p_roll text, p_epost text,
                                      p_telefon text, p_meddelande text, p_orgnr text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ep text := lower(btrim(coalesce(p_epost, '')));
  nr text := regexp_replace(coalesce(p_orgnr, ''), '[\s-]', '', 'g');
begin
  -- Gallring: en registrering sparas i tolv månader.
  delete from public.intresseanmalningar where skapad < now() - interval '12 months';
  if (select count(*) from public.intresseanmalningar where skapad > now() - interval '1 hour') >= 30 then
    raise exception 'Många registreringar just nu. Försök igen om en stund.' using errcode = '54000';
  end if;
  if length(btrim(coalesce(p_forening, ''))) < 2 then
    raise exception 'Skriv föreningens namn' using errcode = '22023';
  end if;
  if nr !~ '^\d{10}$' then
    raise exception 'Skriv föreningens organisationsnummer, tio siffror' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_namn, ''))) < 2 then
    raise exception 'Skriv ditt namn' using errcode = '22023';
  end if;
  if ep !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(ep) > 200 then
    raise exception 'Skriv en e-postadress vi kan svara till' using errcode = '22023';
  end if;
  if p_roll is null or p_roll not in ('ordforande', 'kassor', 'sekreterare', 'ledamot', 'forvaltare', 'annan') then
    raise exception 'Välj vad du gör i föreningen' using errcode = '22023';
  end if;
  -- Samma adress två gånger samma dag sparas en gång.
  if exists (select 1 from public.intresseanmalningar where epost = ep and skapad > now() - interval '1 day') then
    return;
  end if;
  insert into public.intresseanmalningar (forening, orgnr, hushall, namn, roll, epost, telefon, meddelande)
  values (left(btrim(p_forening), 200), substr(nr, 1, 6) || '-' || substr(nr, 7, 4), p_hushall,
          left(btrim(p_namn), 120), p_roll, ep,
          nullif(left(btrim(coalesce(p_telefon, '')), 40), ''), nullif(left(btrim(coalesce(p_meddelande, '')), 2000), ''));
end $$;
revoke execute on function public.anmal_intresse(text, int, text, text, text, text, text, text) from public;
grant execute on function public.anmal_intresse(text, int, text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------- 2. Inbjudan minns när den skickades och om personen är firmatecknare
alter table public.inbjudningar
  add column skapad timestamptz not null default now(),
  add column firmatecknare boolean not null default false;
comment on column public.inbjudningar.skapad is 'När inbjudan skickades, eller skickades igen.';
comment on column public.inbjudningar.firmatecknare is 'Sätts bara av Styrsam, när Bolagsverket visar att personen är firmatecknare.';

drop function public.tacka_ja(text, text);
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
  insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till, firmatecknare)
    values (i.forening_id, jag, i.roll, i.mandat_fran, i.mandat_till, i.firmatecknare)
    on conflict (forening_id, person_id, roll) do update
      set mandat_fran = excluded.mandat_fran, mandat_till = excluded.mandat_till,
          firmatecknare = public.roller.firmatecknare or excluded.firmatecknare;
  return i.forening_id;
end $$;
revoke execute on function public.tacka_ja(text, text) from public, anon;
grant execute on function public.tacka_ja(text, text) to authenticated;

-- Samma adress och roll bjuds in en gång: en ny inbjudan ersätter den gamla som ingen har svarat på.
-- Högst 40 inbjudningar kan vänta samtidigt i en förening.
drop function public.bjud_in(uuid, text, text, date);
create function public.bjud_in(p_forening uuid, p_roll text, p_epost text, p_mandat_till date default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  e text := lower(trim(coalesce(p_epost, '')));
begin
  if not public.far_hantera_roller(p_forening) then
    raise exception 'Bara ordföranden eller en firmatecknare kan bjuda in' using errcode = '42501';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 254 then
    raise exception 'Skriv e-postadressen till den du bjuder in' using errcode = '22023';
  end if;
  delete from public.inbjudningar
    where forening_id = p_forening and epost = e and roll = p_roll and anvand is null;
  if (select count(*) from public.inbjudningar
      where forening_id = p_forening and anvand is null and giltig_till > now()) >= 40 then
    raise exception 'Många inbjudningar väntar redan. Dra tillbaka några först.' using errcode = '54000';
  end if;
  insert into public.inbjudningar (forening_id, nyckel_hash, roll, mandat_till, inbjuden_av, epost)
    values (p_forening, sha256(convert_to(nyckel, 'UTF8')), p_roll, p_mandat_till, public.min_person_id(), e);
  return nyckel;
end $$;
revoke execute on function public.bjud_in(uuid, text, text, date) from public, anon;
grant execute on function public.bjud_in(uuid, text, text, date) to authenticated;

-- ---------------------------------------------------------------- 3. Skicka igen
-- Ger en ny länk till samma person och roll, giltig i 14 dagar. Den gamla länken slutar fungera.
create function public.forny_inbjudan(p_inbjudan uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  i public.inbjudningar;
  nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select * into i from public.inbjudningar where id = p_inbjudan for update;
  if not found or not public.far_hantera_roller(i.forening_id) then
    raise exception 'Bara ordföranden eller en firmatecknare kan skicka en inbjudan igen' using errcode = '42501';
  end if;
  if i.anvand is not null then
    raise exception 'Inbjudan är redan använd' using errcode = '22023';
  end if;
  update public.inbjudningar
    set nyckel_hash = sha256(convert_to(nyckel, 'UTF8')), giltig_till = now() + interval '14 days', skapad = now()
    where id = i.id;
  return nyckel;
end $$;
revoke execute on function public.forny_inbjudan(uuid) from public, anon;
grant execute on function public.forny_inbjudan(uuid) to authenticated;

-- ---------------------------------------------------------------- 4. Godkänn en registrering
-- Körs av Styrsam i Supabase efter kontrollen hos Bolagsverket. Rollen tas från registreringen om den
-- är en roll i styrelsen; annars anges den. Den som inte är ordförande måste vara firmatecknare för att
-- kunna bjuda in resten av styrelsen.
create function public.godkann_anmalan(
  p_anmalan uuid,
  p_roll text default null,
  p_firmatecknare boolean default false,
  p_typ text default 'brf',
  p_prov_dagar int default 60,
  p_adress text default 'https://adamkajlindberg-22.github.io/Valv/app/'
) returns table (forening_id uuid, inbjudan text, epost text, mejl text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  a public.intresseanmalningar;
  ny uuid;
  nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  roll text;
  lank text;
  rollnamn text;
begin
  select * into a from public.intresseanmalningar where id = p_anmalan for update;
  if not found then raise exception 'Registreringen finns inte' using errcode = '22023'; end if;
  if a.hanterad is not null then raise exception 'Registreringen är redan hanterad' using errcode = '22023'; end if;
  if a.orgnr is null then raise exception 'Registreringen saknar organisationsnummer' using errcode = '22023'; end if;
  if exists (select 1 from public.foreningar f where f.orgnr = a.orgnr) then
    raise exception 'Föreningen % finns redan i Styrsam', a.orgnr using errcode = '23505';
  end if;
  if p_prov_dagar < 1 or p_prov_dagar > 90 then
    raise exception 'En provperiod kan vara 1 till 90 dagar' using errcode = '22023';
  end if;
  roll := coalesce(p_roll, case when a.roll in ('ordforande', 'kassor', 'sekreterare', 'ledamot') then a.roll end);
  if roll is null or roll not in ('ordforande', 'kassor', 'sekreterare', 'ledamot', 'suppleant', 'forvaltare') then
    raise exception 'Ange personens roll i styrelsen' using errcode = '22023';
  end if;
  if roll <> 'ordforande' and not p_firmatecknare then
    raise exception 'Den första personen måste vara ordförande eller firmatecknare för att kunna bjuda in resten av styrelsen'
      using errcode = '22023';
  end if;

  insert into public.foreningar (namn, orgnr, typ, verifierad) values (a.forening, a.orgnr, p_typ, now()) returning id into ny;
  update public.abonnemang set prov_till = current_date + p_prov_dagar, hushall = coalesce(abonnemang.hushall, a.hushall)
    where abonnemang.forening_id = ny;
  insert into public.inbjudningar (forening_id, nyckel_hash, roll, giltig_till, epost, firmatecknare)
    values (ny, sha256(convert_to(nyckel, 'UTF8')), roll, now() + interval '14 days', a.epost, p_firmatecknare);
  update public.intresseanmalningar set hanterad = now(), forening_id = ny where id = a.id;

  lank := p_adress || '?inbjudan=' || nyckel;
  rollnamn := case roll when 'ordforande' then 'ordförande' when 'kassor' then 'kassör' when 'sekreterare' then 'sekreterare'
                        when 'ledamot' then 'ledamot' when 'suppleant' then 'suppleant' else 'förvaltare' end;
  return query select ny, nyckel, a.epost,
    'Hej ' || split_part(a.namn, ' ', 1) || E',\n\n'
    || 'Tack för registreringen. ' || a.forening || ' är nu upplagd i Styrsam, och provperioden pågår till och med '
    || to_char(current_date + p_prov_dagar, 'YYYY-MM-DD') || E'.\n\n'
    || 'Öppna länken nedan och logga in med den här e-postadressen. Du kommer in som ' || rollnamn
    || E' och kan sedan bjuda in resten av styrelsen.\n\n'
    || lank || E'\n\n'
    || E'Länken gäller i 14 dagar och fungerar bara med din e-postadress.\n\n'
    || E'Hälsningar\nStyrsam';
end $$;
revoke execute on function public.godkann_anmalan(uuid, text, boolean, text, int, text) from public, anon, authenticated;
grant execute on function public.godkann_anmalan(uuid, text, boolean, text, int, text) to service_role;
