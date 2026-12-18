-- Mejlen säger det som gäller för just den fakturan, samma varning om koder står överallt,
-- och datum skrivs som i resten av Styrsam.

create or replace function public.datum_text(d date) returns text
language sql immutable set search_path = '' as $$
  select extract(day from d)::int || ' '
      || (array['januari','februari','mars','april','maj','juni','juli','augusti','september','oktober','november','december'])[extract(month from d)::int]
      || ' ' || extract(year from d)::int
$$;
revoke execute on function public.datum_text(date) from public, anon;

create or replace function public.brev_fot() returns text
language sql stable security definer set search_path = '' as $$
  select '<p style="font-size:16px;color:#525A66">Styrsam ber dig aldrig att lämna ut en kod i ett mejl eller ett samtal, och byter aldrig sitt bankgiro i ett mejl. '
      || 'Du kan alltid öppna Styrsam som vanligt i stället för att använda länken.</p>'
      || '<p style="font-size:16px;color:#525A66">Vill du inte ha de här mejlen stänger du av dem under Meny i Styrsam.</p>'
$$;

create or replace function public.skicka_veckobrev(p_torrt boolean default false) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; v_antal int; v_html text;
begin
  for r in
    select v.* from public.veckobrev_rader() v
    where not exists (select 1 from public.brev_logg u
                      where u.person_id = v.person_id and u.forening_id = v.forening_id
                        and u.typ = 'vecka' and u.skickad > now() - interval '6 days')
  loop
    if p_torrt then n := n + 1; continue; end if;
    v_antal := r.attestera + r.sparrade + r.betala + r.arenden + r.leverantorer + r.beslut + r.aret;
    v_html := '<div style="font-family:Avenir Next,Segoe UI,Helvetica Neue,Arial,sans-serif;font-size:18px;line-height:1.5;color:#161B24;max-width:560px">'
      || '<p>Hej ' || public.brev_ren(split_part(trim(r.namn), ' ', 1)) || ',</p>'
      || '<p>Det här väntar på dig i ' || public.brev_ren(r.forening) || ':</p><ul>'
      || public.brev_rad(r.attestera, 'En faktura att attestera', 'fakturor att attestera')
      || public.brev_rad(r.sparrade, 'En spärrad faktura att gå igenom', 'spärrade fakturor att gå igenom')
      || public.brev_rad(r.betala, 'En attesterad faktura att betala', 'attesterade fakturor att betala')
      || public.brev_rad(r.arenden, 'Ett ärende väntar på svar', 'ärenden väntar på svar')
      || public.brev_rad(r.leverantorer, 'Ett bankgiro för en leverantör att godkänna', 'bankgiron för leverantörer att godkänna')
      || public.brev_rad(r.beslut, 'Ett beslut att följa upp', 'beslut att följa upp')
      || public.brev_rad(r.aret, 'En uppgift från årets lista ska göras snart', 'uppgifter från årets lista ska göras snart')
      || '</ul>' || public.brev_lank()
      || '<p style="font-size:16px;color:#525A66">Mejlet kommer på måndagar, och bara när något väntar på dig.</p>'
      || public.brev_fot() || '</div>';
    begin
      if public.brev_skicka(r.epost, r.namn,
           case when v_antal = 1 then 'En sak väntar på dig i ' else v_antal || ' saker väntar på dig i ' end || r.forening,
           v_html) then
        insert into public.brev_logg (person_id, forening_id, typ) values (r.person_id, r.forening_id, 'vecka');
        n := n + 1;
      else
        return n;  -- ingen nyckel eller ingen pg_net: då är det ingen idé att fortsätta
      end if;
    exception when others then
      raise warning 'Veckobrevet till en ledamot gick inte att lämna: %', sqlerrm;
    end;
  end loop;
  delete from public.brev_logg where skickad < now() - interval '90 days';
  return n;
end $$;

create or replace function public.skicka_sparrbrev(p_faktura uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; r record; n int := 0; v_html text; v_forening text; v_varfor text;
begin
  select * into f from public.fakturor where id = p_faktura;
  if not found or f.status <> 'sparrad' then return 0; end if;
  if public.abonnemang_lage(f.forening_id) in ('slut', 'last')
     and not coalesce(public.respit_till(f.forening_id) >= current_date, false) then
    return 0;
  end if;
  -- En leverantör som just har stoppats som misstänkt bedrägeri får inget mejl med råd om att ringa.
  -- Styrelsen har redan bekräftat misstanken och ser fakturan i Styrsam.
  if f.sparr_typ = 'blockerad' then return 0; end if;
  v_varfor := case f.sparr_typ
    when 'ny_leverantor' then 'Den är den första fakturan från en ny leverantör.'
    when 'nytt_bankgiro' then 'Den har ett annat bankgiro än leverantören hade förut.'
    when 'varnat_bankgiro' then 'Bankgirot har bekräftats som misstänkt bedrägeri i en annan förening i Styrsam.'
    when 'okand_grund' then 'Ingen har skrivit vem som beställde det som fakturan gäller.'
    else 'Läs i Styrsam varför den är spärrad.' end;
  select namn into v_forening from public.foreningar where id = f.forening_id;
  for r in
    select p.id as person_id, u.email::text as epost, p.namn
    from public.roller ro
    join public.personer p on p.id = ro.person_id
    join auth.users u on u.id = p.auth_user_id
    left join public.attestordning ao on ao.forening_id = ro.forening_id
    where ro.forening_id = f.forening_id
      and (ro.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
           or (ro.roll = 'suppleant' and coalesce(ao.suppleanter_attesterar, false)))
      and ro.mandat_fran <= current_date and (ro.mandat_till is null or ro.mandat_till >= current_date)
      and p.paminnelser and u.email is not null and u.email like '%_@_%'
      and p.id is distinct from f.inlagd_av
      and not exists (select 1 from public.brev_logg x
                      where x.person_id = p.id and x.forening_id = f.forening_id
                        and x.typ = 'sparr' and x.skickad > now() - interval '12 hours')
    group by p.id, u.email, p.namn
  loop
    v_html := '<div style="font-family:Avenir Next,Segoe UI,Helvetica Neue,Arial,sans-serif;font-size:18px;line-height:1.5;color:#161B24;max-width:560px">'
      || '<p>Hej ' || public.brev_ren(split_part(trim(r.namn), ' ', 1)) || ',</p>'
      || '<p>En faktura är spärrad i ' || public.brev_ren(v_forening) || '. '
      || public.brev_ren(v_varfor) || '</p>'
      || '<p>Betala inte fakturan. Öppna Styrsam och läs vad som behöver kontrolleras innan den går att attestera.</p>'
      || public.brev_lank()
      || '<p style="font-size:16px;color:#525A66">Spärras fler fakturor inom tolv timmar kommer inget nytt mejl. De står i Styrsam.</p>'
      || public.brev_fot() || '</div>';
    if public.brev_skicka(r.epost, r.namn, 'En faktura är spärrad i ' || v_forening, v_html) then
      insert into public.brev_logg (person_id, forening_id, typ) values (r.person_id, f.forening_id, 'sparr');
      n := n + 1;
    else
      return n;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.godkann_anmalan(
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
    || public.datum_text(current_date + p_prov_dagar) || E'.\n\n'
    || 'Öppna länken nedan och logga in med den här e-postadressen. Du kommer in som ' || rollnamn
    || E' och kan sedan bjuda in resten av styrelsen.\n\n'
    || lank || E'\n\n'
    || E'Länken gäller i 14 dagar och fungerar bara med din e-postadress.\n\n'
    || E'Hälsningar\nStyrsam';
end $$;
