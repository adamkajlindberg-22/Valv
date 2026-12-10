-- Styrsam: påminnelser med e-post.
-- Ett mejl på måndagar till den som har något som väntar, och ett när en faktura spärras.
-- Mejlen innehåller bara antal och en länk. Inga namn på leverantörer, inga belopp och inga medlemmar.
-- Databasen skickar genom Brevo med pg_net. Nyckeln ligger i Vault under namnet brevo_api_key.
-- Utan nyckel, eller utan pg_net, skickas ingenting och inget går sönder.

-- ---------------------------------------------------------------- 1. Var och en väljer själv
alter table public.personer add column paminnelser boolean not null default true;
comment on column public.personer.paminnelser is 'Om personen vill ha mejl när något väntar. Ändras bara med satt_paminnelser.';

create function public.mina_paminnelser() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.paminnelser from public.personer p where p.auth_user_id = auth.uid()), false)
$$;

create function public.satt_paminnelser(p_pa boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id();
begin
  if jag is null then
    raise exception 'Du behöver vara inloggad' using errcode = '42501';
  end if;
  update public.personer set paminnelser = coalesce(p_pa, true) where id = jag;
  return coalesce(p_pa, true);
end $$;
revoke execute on function public.mina_paminnelser(), public.satt_paminnelser(boolean) from public, anon;
grant execute on function public.mina_paminnelser(), public.satt_paminnelser(boolean) to authenticated;

-- ---------------------------------------------------------------- 2. Inställningar och logg, bara för servern
create table public.brev_installningar (
  nyckel text primary key check (nyckel in ('app_adress', 'avsandare_epost', 'avsandare_namn')),
  varde text not null check (length(varde) between 1 and 300)
);
alter table public.brev_installningar enable row level security;
revoke all on public.brev_installningar from public, anon, authenticated;
insert into public.brev_installningar (nyckel, varde) values
  ('app_adress', 'https://adamkajlindberg-22.github.io/Valv/app/'),
  ('avsandare_epost', 'inloggning@styrsam.se'),
  ('avsandare_namn', 'Styrsam');
comment on table public.brev_installningar is 'Adressen i mejlen och avsändaren. Ändras av den som driver Styrsam, i SQL-editorn.';

-- Vem som fick ett mejl och när, så att ingen får samma mejl två gånger. Rensas efter 90 dagar.
create table public.brev_logg (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.personer (id) on delete cascade,
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  typ text not null check (typ in ('vecka', 'sparr')),
  skickad timestamptz not null default now()
);
create index brev_logg_person on public.brev_logg (person_id, forening_id, typ, skickad desc);
create index brev_logg_forening on public.brev_logg (forening_id);
alter table public.brev_logg enable row level security;
revoke all on public.brev_logg from public, anon, authenticated;
comment on table public.brev_logg is 'Logg över skickade påminnelser. Bara servern läser och skriver.';

-- ---------------------------------------------------------------- 3. Vad som väntar på var och en
-- En rad per person och förening där något väntar. Samma regler som listan Idag i appen.
create function public.veckobrev_rader() returns table (
  person_id uuid, epost text, namn text, forening_id uuid, forening text,
  attestera int, sparrade int, betala int, arenden int, leverantorer int, beslut int, aret int
)
language sql stable security definer set search_path = '' as $$
  with ledamot as (
    select p.id as person_id, u.email::text as epost, p.namn, fo.id as forening_id, fo.namn as forening,
           coalesce(fo.betalar_sjalv, false) as sjalv,
           bool_or(r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
                   or (r.roll = 'suppleant' and coalesce(ao.suppleanter_attesterar, false))) as far_attestera,
           bool_or(r.roll in ('ordforande', 'kassor')) as far_betala
    from public.roller r
    join public.personer p on p.id = r.person_id
    join auth.users u on u.id = p.auth_user_id
    join public.foreningar fo on fo.id = r.forening_id
    left join public.attestordning ao on ao.forening_id = fo.id
    where r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant')
      and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
      and p.paminnelser
      and u.email is not null and u.email like '%_@_%'
      -- Under läsläget går det inte att göra något åt det som väntar, utom under respiten.
      and (public.abonnemang_lage(fo.id) not in ('slut', 'last')
           or coalesce(public.respit_till(fo.id) >= current_date, false))
    group by p.id, u.email, p.namn, fo.id, fo.namn, fo.betalar_sjalv
  ), raknat as (
    select l.*,
      case when l.far_attestera then (
        select count(*) from public.fakturor f
        where f.forening_id = l.forening_id and f.status = 'att_attestera'
          and f.inlagd_av is distinct from l.person_id
          and not exists (select 1 from public.attester a where a.faktura_id = f.id and a.person_id = l.person_id)
      ) else 0 end::int as attestera,
      case when l.far_attestera then (
        select count(*) from public.fakturor f
        where f.forening_id = l.forening_id and f.status = 'sparrad' and f.inlagd_av is distinct from l.person_id
      ) else 0 end::int as sparrade,
      case when l.sjalv and l.far_betala then (
        select count(*) from public.fakturor f
        where f.forening_id = l.forening_id and f.status = 'attesterad' and f.betald is null
      ) else 0 end::int as betala,
      (select count(*) from public.arenden a
        where a.forening_id = l.forening_id and a.besvarad is null and a.status <> 'klart')::int as arenden,
      case when l.far_attestera then (
        select count(*) from public.leverantorer v
        where v.forening_id = l.forening_id and v.foreslaget_bankgiro is not null
          and v.foreslaget_av is distinct from l.person_id
      ) else 0 end::int as leverantorer,
      (select count(*) from public.beslut b
        where b.forening_id = l.forening_id and b.status in ('beslutat', 'pagar')
          and b.uppfoljning <= current_date + 14
          and (b.ansvarig_person_id is null or b.ansvarig_person_id = l.person_id))::int as beslut,
      (select count(*) from public.arshjul h
        where h.forening_id = l.forening_id and not h.avslutad and h.datum <= current_date + 30
          and (h.ansvarig_person_id is null or h.ansvarig_person_id = l.person_id))::int as aret
    from ledamot l
  )
  select person_id, epost, namn, forening_id, forening, attestera, sparrade, betala, arenden, leverantorer, beslut, aret
  from raknat
  where attestera + sparrade + betala + arenden + leverantorer + beslut + aret > 0
$$;

-- ---------------------------------------------------------------- 4. Att skicka
create function public.brev_rad(n int, en text, flera text) returns text
language sql immutable set search_path = '' as $$
  select case when n <= 0 then '' when n = 1 then '<li>' || en || '</li>' else '<li>' || n || ' ' || flera || '</li>' end
$$;

-- Text som kommer från användare, som föreningens namn, görs ofarlig innan den hamnar i ett mejl.
create function public.brev_ren(t text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

-- Lämnar ett mejl till Brevo. Svarar false om nyckeln eller pg_net saknas, och då skickas ingenting.
create function public.brev_skicka(p_epost text, p_namn text, p_amne text, p_html text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_nyckel text;
  v_fran text := (select varde from public.brev_installningar where nyckel = 'avsandare_epost');
  v_fran_namn text := (select varde from public.brev_installningar where nyckel = 'avsandare_namn');
begin
  if v_fran is null or p_epost is null then return false; end if;
  if not exists (select 1 from pg_catalog.pg_proc pr join pg_catalog.pg_namespace ns on ns.oid = pr.pronamespace
                 where ns.nspname = 'net' and pr.proname = 'http_post') then
    return false;
  end if;
  if pg_catalog.to_regclass('vault.decrypted_secrets') is null then return false; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v_nyckel using 'brevo_api_key';
  if v_nyckel is null or length(trim(v_nyckel)) = 0 then return false; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
    using 'https://api.brevo.com/v3/smtp/email',
      jsonb_build_object(
        'sender', jsonb_build_object('name', coalesce(v_fran_namn, 'Styrsam'), 'email', v_fran),
        'to', jsonb_build_array(jsonb_build_object('email', p_epost, 'name', coalesce(nullif(trim(p_namn), ''), p_epost))),
        'subject', p_amne,
        'htmlContent', p_html),
      jsonb_build_object('api-key', trim(v_nyckel), 'content-type', 'application/json', 'accept', 'application/json');
  return true;
end $$;

create function public.brev_fot() returns text
language sql stable security definer set search_path = '' as $$
  select '<p style="font-size:16px;color:#555">Styrsam ber aldrig om koder, lösenord eller betalningar i ett mejl. '
      || 'Du kan alltid öppna Styrsam som vanligt i stället för att använda länken.</p>'
      || '<p style="font-size:16px;color:#555">Vill du inte ha de här mejlen stänger du av dem under Meny i Styrsam.</p>'
$$;

create function public.brev_lank() returns text
language sql stable security definer set search_path = '' as $$
  select '<p style="margin:28px 0"><a href="' || public.brev_ren(varde)
      || '" style="background:#1F2A2E;color:#ffffff;padding:14px 22px;border-radius:8px;text-decoration:none;font-size:18px">Öppna Styrsam</a></p>'
      || '<p style="font-size:16px;color:#555">Fungerar inte knappen går du till ' || public.brev_ren(varde) || '</p>'
  from public.brev_installningar where nyckel = 'app_adress'
$$;

-- Veckobrevet. Med p_torrt räknas bara hur många som skulle få ett mejl.
create function public.skicka_veckobrev(p_torrt boolean default false) returns int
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
    v_html := '<div style="font-family:Georgia,serif;font-size:18px;line-height:1.5;color:#1c1c1c;max-width:560px">'
      || '<p>Hej ' || public.brev_ren(split_part(trim(r.namn), ' ', 1)) || ',</p>'
      || '<p>Det här väntar på dig i ' || public.brev_ren(r.forening) || ':</p><ul>'
      || public.brev_rad(r.attestera, 'En faktura att attestera', 'fakturor att attestera')
      || public.brev_rad(r.sparrade, 'En spärrad faktura där bankgirot behöver kontrolleras', 'spärrade fakturor där bankgirot behöver kontrolleras')
      || public.brev_rad(r.betala, 'En attesterad faktura att betala', 'attesterade fakturor att betala')
      || public.brev_rad(r.arenden, 'En medlem väntar på svar', 'medlemmar väntar på svar')
      || public.brev_rad(r.leverantorer, 'Ett bankgiro för en leverantör att godkänna', 'bankgiron för leverantörer att godkänna')
      || public.brev_rad(r.beslut, 'Ett beslut att följa upp', 'beslut att följa upp')
      || public.brev_rad(r.aret, 'En av årets uppgifter är nära', 'av årets uppgifter är nära')
      || '</ul>' || public.brev_lank()
      || '<p style="font-size:16px;color:#555">Mejlet kommer på måndagar, och bara när något väntar på dig.</p>'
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

-- En faktura har spärrats: de som kan kontrollera bankgirot får veta det samma dag.
-- Högst ett sådant mejl per person och förening på tolv timmar.
create function public.skicka_sparrbrev(p_faktura uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; r record; n int := 0; v_html text; v_forening text;
begin
  select * into f from public.fakturor where id = p_faktura;
  if not found or f.status <> 'sparrad' then return 0; end if;
  if public.abonnemang_lage(f.forening_id) in ('slut', 'last')
     and not coalesce(public.respit_till(f.forening_id) >= current_date, false) then
    return 0;
  end if;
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
    v_html := '<div style="font-family:Georgia,serif;font-size:18px;line-height:1.5;color:#1c1c1c;max-width:560px">'
      || '<p>Hej ' || public.brev_ren(split_part(trim(r.namn), ' ', 1)) || ',</p>'
      || '<p>En faktura är spärrad i ' || public.brev_ren(v_forening) || '. '
      || 'Den kommer från en ny leverantör eller har ett annat bankgiro än förut.</p>'
      || '<p>Fakturan går inte att attestera förrän någon annan än den som lade in den har kontrollerat bankgirot, '
      || 'till exempel med ett samtal till leverantören på ett nummer ni redan har.</p>'
      || public.brev_lank()
      || '<p style="font-size:16px;color:#555">Spärras fler fakturor inom tolv timmar kommer inget nytt mejl. De står i Styrsam.</p>'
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

-- Mejlet får aldrig stoppa en faktura. Går något fel lämnas fakturan som den är.
create function public.faktura_sparrad_brev() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform public.skicka_sparrbrev(new.id);
  exception when others then
    raise warning 'Mejlet om en spärrad faktura gick inte att lämna: %', sqlerrm;
  end;
  return null;
end $$;
create trigger fakturor_sparrad_brev after insert on public.fakturor
  for each row when (new.status = 'sparrad') execute function public.faktura_sparrad_brev();
create trigger fakturor_sparrad_brev_andrad after update of status on public.fakturor
  for each row when (new.status = 'sparrad' and old.status is distinct from 'sparrad') execute function public.faktura_sparrad_brev();

revoke execute on function public.veckobrev_rader(), public.skicka_veckobrev(boolean), public.skicka_sparrbrev(uuid),
  public.brev_skicka(text, text, text, text), public.brev_fot(), public.brev_lank(),
  public.brev_rad(int, text, text), public.brev_ren(text), public.faktura_sparrad_brev()
  from public, anon, authenticated;
grant execute on function public.veckobrev_rader(), public.skicka_veckobrev(boolean), public.skicka_sparrbrev(uuid) to service_role;

-- ---------------------------------------------------------------- 5. Schemat: måndagar klockan sex UTC
-- Sju på morgonen svensk vintertid, åtta på sommaren. Utan pg_cron eller pg_net hoppar vi över det.
do $outer$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    begin
      create extension if not exists pg_net;
    exception when others then
      raise notice 'pg_net slogs inte på: %', sqlerrm;
    end;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('styrsam-veckobrev', '0 6 * * 1', 'select public.skicka_veckobrev()');
    exception when others then
      raise notice 'Veckobrevet schemalades inte: %', sqlerrm;
    end;
  end if;
end $outer$;
