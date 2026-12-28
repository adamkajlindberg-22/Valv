-- Vägen in: den som registrerar sig två gånger, den som tappar bort sin första inbjudan och den som byter uppdrag.

-- ---------------------------------------------------------------- 1. Två registreringar samma dag
-- Förut kastades den andra utan ett ord. Nu rättar den den första, om det är samma förening, och en annan förening
-- från samma person sparas för sig.
create or replace function public.anmal_intresse(p_forening text, p_hushall int, p_namn text, p_roll text, p_epost text,
                                      p_telefon text, p_meddelande text, p_orgnr text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ep text := lower(btrim(coalesce(p_epost, '')));
  nr text := regexp_replace(coalesce(p_orgnr, ''), '[\s-]', '', 'g');
  org text; v_id uuid;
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
  org := substr(nr, 1, 6) || '-' || substr(nr, 7, 4);
  select id into v_id from public.intresseanmalningar where epost = ep and orgnr = org and hanterad is null order by skapad desc limit 1 for update;
  if v_id is not null then
    update public.intresseanmalningar set forening = left(btrim(p_forening), 200), hushall = p_hushall, namn = left(btrim(p_namn), 120), roll = p_roll,
      telefon = nullif(left(btrim(coalesce(p_telefon, '')), 40), ''), meddelande = nullif(left(btrim(coalesce(p_meddelande, '')), 2000), '')
      where id = v_id;
    return;
  end if;
  if (select count(*) from public.intresseanmalningar where epost = ep and skapad > now() - interval '1 day') >= 5 then
    raise exception 'Du har redan registrerat flera föreningar i dag. Försök igen i morgon.' using errcode = '54000';
  end if;
  insert into public.intresseanmalningar (forening, orgnr, hushall, namn, roll, epost, telefon, meddelande)
  values (left(btrim(p_forening), 200), org, p_hushall, left(btrim(p_namn), 120), p_roll, ep,
          nullif(left(btrim(coalesce(p_telefon, '')), 40), ''), nullif(left(btrim(coalesce(p_meddelande, '')), 2000), ''));
end $$;

-- ---------------------------------------------------------------- 2. Den första länken en gång till
-- Så länge ingen i föreningen har tackat ja kan den som driver Styrsam skapa länken på nytt, också till en rättad adress.
create function public.admin_ny_forsta_lank(p_anmalan uuid, p_epost text default null, p_adress text default 'https://adamkajlindberg-22.github.io/Valv/app/')
returns table (forening_id uuid, inbjudan text, epost text, mejl text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  a public.intresseanmalningar; i public.inbjudningar;
  nyckel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  e text; rollnamn text;
begin
  perform public.krav_styrsam_admin();
  select * into a from public.intresseanmalningar where id = p_anmalan;
  if not found or a.forening_id is null then raise exception 'Föreningen är inte upplagd' using errcode = '22023'; end if;
  if exists (select 1 from public.roller r where r.forening_id = a.forening_id) then
    raise exception 'Någon i föreningen har redan tackat ja. Då bjuder de själva in resten.' using errcode = '22023';
  end if;
  e := lower(btrim(coalesce(nullif(btrim(coalesce(p_epost, '')), ''), a.epost)));
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 254 then raise exception 'Skriv en e-postadress' using errcode = '22023'; end if;
  select * into i from public.inbjudningar where forening_id = a.forening_id and anvand is null order by skapad desc limit 1 for update;
  if not found then raise exception 'Det finns ingen inbjudan att skapa på nytt' using errcode = '22023'; end if;
  update public.inbjudningar set nyckel_hash = sha256(convert_to(nyckel, 'UTF8')), giltig_till = now() + interval '14 days', skapad = now(), epost = e where id = i.id;
  update public.intresseanmalningar set epost = e where id = a.id;
  rollnamn := case i.roll when 'ordforande' then 'ordförande' when 'kassor' then 'kassör' when 'sekreterare' then 'sekreterare'
                          when 'ledamot' then 'ledamot' when 'suppleant' then 'suppleant' else 'förvaltare' end;
  return query select a.forening_id, nyckel, e,
    'Hej ' || split_part(a.namn, ' ', 1) || E',\n\n'
    || 'Här är en ny länk till Styrsam för ' || a.forening || E'. Den gamla fungerar inte längre.\n\n'
    || 'Öppna länken nedan och logga in med den här e-postadressen. Du kommer in som ' || rollnamn
    || E' och kan sedan bjuda in resten av styrelsen.\n\n'
    || p_adress || '?inbjudan=' || nyckel || E'\n\n'
    || E'Länken gäller i 14 dagar och fungerar bara med din e-postadress.\n\n'
    || E'Hälsningar\nStyrsam';
end $$;

-- Listan säger om någon i föreningen har tackat ja än.
drop function public.admin_registreringar();
create function public.admin_registreringar()
returns table (id uuid, skapad timestamptz, forening text, orgnr text, hushall int, namn text, roll text, epost text,
               telefon text, meddelande text, hanterad timestamptz, avslagen boolean, forening_id uuid, tackat_ja boolean, lank_till timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.krav_styrsam_admin();
  return query
    select a.id, a.skapad, a.forening, a.orgnr, a.hushall, a.namn, a.roll, a.epost, a.telefon, a.meddelande, a.hanterad, a.avslagen, a.forening_id,
      a.forening_id is not null and exists (select 1 from public.roller r where r.forening_id = a.forening_id),
      (select max(i.giltig_till) from public.inbjudningar i where i.forening_id = a.forening_id and i.anvand is null)
    from public.intresseanmalningar a
    where a.hanterad is null or a.hanterad > now() - interval '30 days'
      or (a.forening_id is not null and not a.avslagen and not exists (select 1 from public.roller r where r.forening_id = a.forening_id))
    order by (a.hanterad is null) desc, coalesce(a.hanterad, a.skapad) desc
    limit 200;
end $$;

-- ---------------------------------------------------------------- 3. Uppdragen över tid
-- Samma person kan ha samma uppdrag flera gånger, med uppehåll. Förut skrevs den gamla tiden över, och då stod det
-- fel i kontrollrapporten och förvaltningsberättelsen.
alter table public.roller drop constraint roller_forening_id_person_id_roll_key;
create unique index roller_en_start on public.roller (forening_id, person_id, roll, mandat_fran);

create or replace function public.tacka_ja(p_nyckel text, p_namn text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.inbjudningar;
  jag uuid := public.min_person_id();
  min_epost text := (select lower(email) from auth.users where id = auth.uid());
  v_finns uuid;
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
  -- Har personen redan uppdraget fortsätter det, med samma första dag som förut.
  select id into v_finns from public.roller
    where forening_id = i.forening_id and person_id = jag and roll = i.roll and (mandat_till is null or mandat_till >= current_date) limit 1 for update;
  if v_finns is not null then
    update public.roller set mandat_till = i.mandat_till, firmatecknare = firmatecknare or i.firmatecknare where id = v_finns;
  else
    insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till, firmatecknare)
      values (i.forening_id, jag, i.roll, i.mandat_fran, i.mandat_till, i.firmatecknare)
      on conflict (forening_id, person_id, roll, mandat_fran) do update
        set mandat_till = excluded.mandat_till, firmatecknare = public.roller.firmatecknare or excluded.firmatecknare;
  end if;
  return i.forening_id;
end $$;

-- Byt uppdrag, till exempel efter stämman. Det gamla får en sista dag, och det nya börjar i dag. Firmateckningen
-- följer med personen: den ändras av Styrsam när Bolagsverket har registrerat den nya styrelsen.
create function public.byt_uppdrag(p_roll uuid, p_ny text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.roller;
begin
  select * into r from public.roller where id = p_roll for update;
  if not found or not public.far_hantera_roller(r.forening_id) then
    raise exception 'Bara ordföranden eller en firmatecknare kan byta ett uppdrag' using errcode = '42501';
  end if;
  if not public.far_skriva(r.forening_id) then raise exception 'Styrsam är i läsläge' using errcode = '42501'; end if;
  if r.person_id = public.min_person_id() then
    raise exception 'Ditt eget uppdrag byts av någon annan som får bjuda in' using errcode = '42501';
  end if;
  if p_ny is null or p_ny not in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
     or r.roll not in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant') then
    raise exception 'Välj ett uppdrag i styrelsen' using errcode = '22023';
  end if;
  if r.mandat_till < current_date then raise exception 'Uppdraget är redan avslutat' using errcode = '22023'; end if;
  if p_ny = r.roll then return; end if;
  if exists (select 1 from public.roller x where x.forening_id = r.forening_id and x.person_id = r.person_id and x.roll = p_ny
             and (x.mandat_till is null or x.mandat_till >= current_date)) then
    raise exception 'Personen har redan det uppdraget' using errcode = '22023';
  end if;
  if r.mandat_fran >= current_date then
    update public.roller set roll = p_ny where id = r.id;
  else
    insert into public.roller (forening_id, person_id, roll, mandat_fran, mandat_till, firmatecknare)
      values (r.forening_id, r.person_id, p_ny, current_date, r.mandat_till, r.firmatecknare);
    update public.roller set mandat_till = current_date - 1 where id = r.id;
  end if;
end $$;

revoke execute on function public.admin_ny_forsta_lank(uuid, text, text), public.admin_registreringar(), public.byt_uppdrag(uuid, text) from public, anon;
grant execute on function public.admin_ny_forsta_lank(uuid, text, text), public.admin_registreringar(), public.byt_uppdrag(uuid, text) to authenticated;
