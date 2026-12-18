-- Hemsidan lovar en provperiod till efter nästa styrelsemöte, högst 90 dagar.
-- Utan angiven längd blir provperioden därför 90 dagar, så att löftet alltid hålls.
-- En kortare period anges med p_prov_dagar när vi vet när styrelsen har sitt nästa möte.

create or replace function public.godkann_anmalan(
  p_anmalan uuid,
  p_roll text default null,
  p_firmatecknare boolean default false,
  p_typ text default 'brf',
  p_prov_dagar int default 90,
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
    || public.datum_text(current_date + p_prov_dagar) || E'.\n\n'
    || 'Öppna länken nedan och logga in med den här e-postadressen. Du kommer in som ' || rollnamn
    || E' och kan sedan bjuda in resten av styrelsen.\n\n'
    || lank || E'\n\n'
    || E'Länken gäller i 14 dagar och fungerar bara med din e-postadress.\n\n'
    || E'Hälsningar\nStyrsam';
end $$;

-- Samma längd när en förening läggs upp på annat sätt, till exempel med admin_ny_forening.
alter table public.abonnemang alter column prov_till set default current_date + 90;
