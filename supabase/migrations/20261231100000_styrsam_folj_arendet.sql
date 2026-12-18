-- Styrsam: medlemmen följer sitt ärende och skriver med styrelsen, utan konto.
--
-- När medlemmen skickar formuläret får hen en egen länk med en lång slumpad nyckel. Länken visar bara
-- det ärendet: om det är mottaget, pågår eller är klart, och det medlemmen och styrelsen har skrivit.
-- Nyckeln sparas aldrig, bara dess sha256, på samma sätt som inbjudningarna.
--
-- Styrelsen skriver till medlemmen i appen. Har medlemmen lämnat sin e-post och vill ha mejl kommer ett
-- kort mejl med länken, utan det styrelsen skrev. Styrelsens interna händelselogg visas aldrig för medlemmen,
-- och inte heller vem i styrelsen som skrev.
--
-- Byggt för stora föreningar: gränserna för formuläret följer antalet hushåll, och styrelsen hämtar
-- meddelandena för de ärenden som visas, i ett anrop.

-- ---------------------------------------------------------------- 1. Nya kolumner på ärendet
alter table public.arenden
  add column lank_hash bytea,
  add column vantar_pa_svar boolean not null default true,
  add column avisera_epost text check (avisera_epost is null
    or (length(avisera_epost) <= 200 and avisera_epost ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$')),
  add column aviserad timestamptz,
  add column har_lank boolean generated always as (lank_hash is not null) stored;
comment on column public.arenden.lank_hash is 'sha256 av nyckeln i medlemmens länk. Nyckeln själv sparas inte.';
comment on column public.arenden.vantar_pa_svar is 'Sant när medlemmen väntar på styrelsen: ärendet är nytt eller medlemmen skrev senast.';
comment on column public.arenden.har_lank is 'Sant när medlemmen har en egen länk till ärendet. Appen läser den i stället för lank_hash.';
comment on column public.arenden.avisera_epost is 'Medlemmens e-post för mejl när styrelsen skriver. Medlemmen kan ta bort den själv.';
create unique index arenden_lank on public.arenden (lank_hash) where lank_hash is not null;
create index arenden_vantar on public.arenden (forening_id) where vantar_pa_svar and status <> 'klart';

update public.arenden set vantar_pa_svar = (besvarad is null and status <> 'klart');

-- Ett svar kan nu också gå i Styrsam, till medlemmens egen sida.
alter table public.arenden drop constraint arenden_svar_via_check;
alter table public.arenden add constraint arenden_svar_via_check check (svar_via in ('epost', 'brev', 'telefon', 'styrsam'));

-- Ett avslutat ärende väntar inte på något.
create or replace function public.stang_arende() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'klart' and old.status is distinct from 'klart' then
    new.avslutad := now();
    new.ansvarig_person_id := coalesce(new.ansvarig_person_id, public.min_person_id());
    new.vantar_pa_svar := false;
  elsif new.status <> 'klart' then
    new.avslutad := null;            -- öppnas ärendet igen räknas tiden om från nästa avslut
  else
    new.avslutad := old.avslutad;    -- ett avslutat ärende behåller sin dag
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- 2. Meddelanden mellan medlemmen och styrelsen
create table public.arende_meddelanden (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null,
  arende_id uuid not null,
  fran text not null check (fran in ('medlem', 'styrelsen')),
  person_id uuid references public.personer (id) on delete set null,
  text text not null check (length(btrim(text)) between 1 and 4000),
  skapad timestamptz not null default now(),
  foreign key (forening_id, arende_id) references public.arenden (forening_id, id) on delete cascade,
  check (fran = 'styrelsen' or person_id is null)
);
create index arende_meddelanden_arende on public.arende_meddelanden (arende_id, skapad);
create index arende_meddelanden_forening on public.arende_meddelanden (forening_id, skapad);
create index arende_meddelanden_person on public.arende_meddelanden (person_id);
comment on table public.arende_meddelanden is 'Det medlemmen och styrelsen skriver till varandra om ett ärende. Raderas med ärendet, två år efter avslut.';

alter table public.arende_meddelanden enable row level security;
create policy arende_meddelanden_las on public.arende_meddelanden for select to authenticated
  using (forening_id in (select public.mina_foreningar()));
revoke all on public.arende_meddelanden from public, anon, authenticated;
grant select on public.arende_meddelanden to authenticated;
create trigger arende_meddelanden_logg after insert or update or delete on public.arende_meddelanden
  for each row execute function public.logga();

-- ---------------------------------------------------------------- 3. Hjälpfunktioner, bara för servern
create function public.ny_arendenyckel() returns text
language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

create function public.arende_hash(p_nyckel text) returns bytea
language sql immutable set search_path = '' as $$
  select sha256(convert_to(p_nyckel, 'UTF8'))
$$;

create function public.arende_kod(p_id uuid) returns text
language sql immutable set search_path = '' as $$
  select upper(left(replace(p_id::text, '-', ''), 6))
$$;

-- Ett mejl behöver en nyckel, men nycklar sparas inte. Därför får varje mejl en egen nyckel till samma ärende,
-- och alla fungerar. Bara deras sha256 sparas, här.
create table public.arende_lankar (
  arende_id uuid not null references public.arenden (id) on delete cascade,
  lank_hash bytea primary key,
  skapad timestamptz not null default now()
);
create index arende_lankar_arende on public.arende_lankar (arende_id);
alter table public.arende_lankar enable row level security;
revoke all on public.arende_lankar from public, anon, authenticated;
comment on table public.arende_lankar is 'Fler länkar till samma ärende, de som skickats med mejl. Bara servern läser.';

-- Ärendet bakom en länk, även en länk från ett mejl.
create function public.arende_for_lank(p_nyckel text) returns public.arenden
language plpgsql stable security definer set search_path = '' as $$
declare a public.arenden; h bytea;
begin
  if p_nyckel is null or p_nyckel !~ '^[0-9a-f]{64}$' then
    raise exception 'Länken till ärendet fungerar inte. Den kan vara felskriven, eller så är ärendet borttaget.' using errcode = '22023';
  end if;
  h := public.arende_hash(p_nyckel);
  select x.* into a from public.arenden x join public.foreningar f on f.id = x.forening_id
   where f.verifierad is not null
     and (x.lank_hash = h or x.id = (select l.arende_id from public.arende_lankar l where l.lank_hash = h));
  if not found then
    raise exception 'Länken till ärendet fungerar inte. Den kan vara felskriven, eller så är ärendet borttaget.' using errcode = '22023';
  end if;
  return a;
end $$;

-- Hur många ärenden formuläret tar emot i timmen. Följer föreningens storlek, minst 40.
create function public.formular_tak(p_forening uuid) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(40, coalesce((select ab.hushall from public.abonnemang ab where ab.forening_id = p_forening), 0) / 5)
$$;

-- Ett mejl till medlemmen. Innehåller aldrig det styrelsen eller medlemmen skrev, bara länken.
create function public.arende_mejl(p_arende uuid, p_nyckel text, p_typ text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare a public.arenden; v_forening text; v_adress text; v_lank text; v_amne text; v_text text; v_html text;
begin
  select * into a from public.arenden where id = p_arende;
  if not found or a.avisera_epost is null then return false; end if;
  select namn into v_forening from public.foreningar where id = a.forening_id;
  select varde into v_adress from public.brev_installningar where nyckel = 'app_adress';
  if v_adress is null then return false; end if;
  if p_nyckel is null then return false; end if;
  v_lank := v_adress || '?arende=' || p_nyckel;
  v_amne := case p_typ
    when 'mottaget' then 'Ditt ärende ' || public.arende_kod(a.id) || ' har kommit fram'
    when 'klart' then 'Ditt ärende ' || public.arende_kod(a.id) || ' är avslutat'
    else 'Styrelsen har skrivit om ditt ärende ' || public.arende_kod(a.id) end;
  v_text := case p_typ
    when 'mottaget' then 'Styrelsen i ' || public.brev_ren(v_forening) || ' har fått ditt ärende. Med länken nedan ser du hur det går och kan skriva till styrelsen. Spara mejlet.'
    when 'klart' then 'Styrelsen i ' || public.brev_ren(v_forening) || ' har markerat ditt ärende som klart. Med länken nedan läser du allt som skrevs.'
    else 'Styrelsen i ' || public.brev_ren(v_forening) || ' har skrivit till dig om ditt ärende. Läs det och svara med länken nedan.' end;
  v_html := '<div style="font-family:Avenir Next,Segoe UI,Helvetica Neue,Arial,sans-serif;font-size:18px;line-height:1.5;color:#161B24;max-width:560px">'
    || '<p>Hej ' || public.brev_ren(split_part(trim(coalesce(a.avsandare_namn, '')), ' ', 1)) || ',</p>'
    || '<p>' || v_text || '</p>'
    || '<p style="margin:28px 0"><a href="' || public.brev_ren(v_lank)
    || '" style="background:#1F2A2E;color:#ffffff;padding:14px 22px;border-radius:8px;text-decoration:none;font-size:18px">Öppna ditt ärende</a></p>'
    || '<p style="font-size:16px;color:#525A66">Ärendenummer ' || public.arende_kod(a.id) || '. Länken visar bara ditt ärende. Dela den inte med någon annan.</p>'
    || '<p style="font-size:16px;color:#525A66">Styrelsen och Styrsam ber aldrig om koder, lösenord eller betalningar i ett mejl. '
    || 'Vill du inte ha fler mejl om ärendet stänger du av dem på sidan med ditt ärende.</p></div>';
  return public.brev_skicka(a.avisera_epost, a.avsandare_namn, v_amne, v_html);
end $$;

-- ---------------------------------------------------------------- 4. Medlemmen skickar ett ärende
-- Som lamna_arende, men medlemmen får också en egen länk. Kategorin Störning är ny i formuläret.
create function public.skicka_arende(
  p_nyckel text, p_lagenhet text, p_namn text, p_kategori text, p_meddelande text,
  p_kontakt text default null, p_avisera boolean default false
) returns table (kod text, lank text, mejlad boolean)
language plpgsql security definer set search_path = '' as $$
declare
  f uuid;
  m uuid;
  nytt uuid;
  namn_kat text;
  nyckel text := public.ny_arendenyckel();
  v_kontakt text := nullif(trim(coalesce(p_kontakt, '')), '');
  v_epost text;
  v_mejlad boolean := false;
begin
  if p_nyckel is null or length(p_nyckel) <> 32 then
    raise exception 'Formuläret hittades inte' using errcode = '22023';
  end if;
  select id into f from public.foreningar where formular_nyckel = p_nyckel and verifierad is not null;
  if not found then
    raise exception 'Formuläret hittades inte' using errcode = '22023';
  end if;
  if coalesce(length(trim(p_meddelande)), 0) = 0 or length(p_meddelande) > 4000
     or coalesce(length(trim(p_lagenhet)), 0) = 0 or length(p_lagenhet) > 20
     or coalesce(length(trim(p_namn)), 0) = 0 or length(p_namn) > 100
     or length(v_kontakt) > 200 then
    raise exception 'Fyll i lägenhet, namn och meddelande' using errcode = '22023';
  end if;
  namn_kat := case p_kategori when 'felanmalan' then 'Felanmälan' when 'fraga' then 'Fråga'
                              when 'storning' then 'Störning' when 'ovrigt' then 'Meddelande' end;
  if namn_kat is null then
    raise exception 'Okänd kategori' using errcode = '22023';
  end if;
  -- Skydd mot att någon fyller formuläret automatiskt. Taket följer föreningens storlek.
  if (select count(*) from public.arenden where forening_id = f and kanal = 'formular' and skapad > now() - interval '1 hour')
     >= public.formular_tak(f) then
    raise exception 'Formuläret tar emot många meddelanden just nu. Försök igen om en stund' using errcode = '54000';
  end if;
  if v_kontakt ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then
    v_epost := lower(v_kontakt);
  end if;

  select id into m from public.medlemmar where forening_id = f and lagenhet = trim(p_lagenhet) limit 1;
  insert into public.arenden (forening_id, rubrik, kategori, kanal, medlem_id, meddelande, avsandare_namn, avsandare_kontakt,
                              kalla, lank_hash, vantar_pa_svar, avisera_epost)
    values (f, namn_kat || ' från lägenhet ' || trim(p_lagenhet), p_kategori, 'formular', m, p_meddelande, trim(p_namn), v_kontakt,
            'formulär', public.arende_hash(nyckel), true, case when coalesce(p_avisera, false) then v_epost end)
    returning id into nytt;

  -- Ett kvitto med länken, högst tre om dagen till samma adress, så att formuläret inte kan användas för att skicka skräppost.
  if coalesce(p_avisera, false) and v_epost is not null
     and (select count(*) from public.arenden x where x.avisera_epost = v_epost and x.skapad > now() - interval '1 day') <= 3 then
    v_mejlad := public.arende_mejl(nytt, nyckel, 'mottaget');
    if v_mejlad then
      update public.arenden set aviserad = now() where id = nytt;
    end if;
  end if;
  -- mejlad säger bara att mejlet lämnades till e-posttjänsten, inte att det kom fram.
  return query select public.arende_kod(nytt), nyckel, v_mejlad;
end $$;

-- Den gamla vägen in fungerar som förut, för en sida som laddades före uppdateringen.
create or replace function public.lamna_arende(
  p_nyckel text, p_lagenhet text, p_namn text, p_kategori text, p_meddelande text, p_kontakt text default null
) returns text
language sql security definer set search_path = '' as $$
  select s.kod from public.skicka_arende(p_nyckel, p_lagenhet, p_namn, p_kategori, p_meddelande, p_kontakt, false) s
$$;

-- ---------------------------------------------------------------- 5. Medlemmens sida
-- Allt medlemmen får veta om sitt ärende. Inga namn från styrelsen och ingen händelselogg.
create function public.mitt_arende(p_nyckel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.arenden; fo public.foreningar;
begin
  a := public.arende_for_lank(p_nyckel);
  select * into fo from public.foreningar where id = a.forening_id;
  return jsonb_build_object(
    'kod', public.arende_kod(a.id),
    'forening', fo.namn,
    'samfallighet', fo.typ = 'samfallighet',
    'jour', fo.jour_telefon,
    'formular', fo.formular_nyckel,
    'kategori', a.kategori,
    'rubrik', a.rubrik,
    'skapad', a.skapad,
    'status', a.status,
    'avslutad', a.avslutad,
    'namn', a.avsandare_namn,
    'meddelande', a.meddelande,
    'epost', a.avisera_epost,
    -- Ett svar som gick med e-post eller brev före den här sidan visas. Ett telefonsamtal visas bara som att styrelsen ringde.
    'tidigt_svar', case when a.svar is not null and a.svar_via in ('epost', 'brev')
                          and not exists (select 1 from public.arende_meddelanden x where x.arende_id = a.id and x.fran = 'styrelsen')
                        then jsonb_build_object('via', a.svar_via, 'text', a.svar, 'nar', a.besvarad)
                        when a.svar_via = 'telefon' then jsonb_build_object('via', 'telefon', 'nar', a.besvarad) end,
    'meddelanden', coalesce((select jsonb_agg(jsonb_build_object('fran', x.fran, 'text', x.text, 'skapad', x.skapad) order by x.skapad, x.id)
                             from public.arende_meddelanden x where x.arende_id = a.id), '[]'::jsonb)
  );
end $$;

-- Medlemmen skriver till styrelsen. Bara medan ärendet pågår, och med gränser mot missbruk.
create function public.skriv_till_styrelsen(p_nyckel text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.arenden;
begin
  a := public.arende_for_lank(p_nyckel);
  if a.status = 'klart' then
    raise exception 'Ärendet är avslutat. Har du något nytt skickar du ett nytt ärende.' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_text, ''))) not between 1 and 2000 then
    raise exception 'Skriv ditt meddelande, högst 2 000 tecken' using errcode = '22023';
  end if;
  if (select count(*) from public.arende_meddelanden x where x.arende_id = a.id and x.fran = 'medlem' and x.skapad > now() - interval '1 day') >= 20 then
    raise exception 'Du har skrivit många meddelanden i dag. Vänta tills styrelsen har svarat' using errcode = '54000';
  end if;
  if (select count(*) from public.arende_meddelanden x where x.forening_id = a.forening_id and x.fran = 'medlem' and x.skapad > now() - interval '1 hour')
     >= public.formular_tak(a.forening_id) * 2 then
    raise exception 'Styrelsen tar emot många meddelanden just nu. Försök igen om en stund' using errcode = '54000';
  end if;
  insert into public.arende_meddelanden (forening_id, arende_id, fran, text) values (a.forening_id, a.id, 'medlem', btrim(p_text));
  update public.arenden set vantar_pa_svar = true where id = a.id;
end $$;

-- Medlemmen slår på, byter eller stänger av mejlen om ärendet.
create function public.andra_arendemejl(p_nyckel text, p_epost text) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.arenden; e text := lower(nullif(trim(coalesce(p_epost, '')), ''));
begin
  a := public.arende_for_lank(p_nyckel);
  if e is not null and (length(e) > 200 or e !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$') then
    raise exception 'Skriv hela e-postadressen, till exempel namn@exempel.se' using errcode = '22023';
  end if;
  update public.arenden set avisera_epost = e where id = a.id;
  return e;
end $$;

-- ---------------------------------------------------------------- 6. Styrelsen skriver till medlemmen
create function public.skriv_till_medlem(p_arende uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.arenden; jag uuid := public.min_person_id();
begin
  select * into a from public.arenden where id = p_arende for update;
  if not found or jag is null or a.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Ärendet finns inte' using errcode = '42501';
  end if;
  if a.lank_hash is null then
    raise exception 'Medlemmen har ingen länk till ärendet. Ge medlemmen en länk först, eller svara med e-post, brev eller telefon.' using errcode = '22023';
  end if;
  if a.status = 'klart' then
    raise exception 'Ärendet är avslutat. Öppna det igen om ni vill skriva mer.' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_text, ''))) not between 2 and 4000 then
    raise exception 'Skriv till medlemmen, högst 4 000 tecken' using errcode = '22023';
  end if;
  insert into public.arende_meddelanden (forening_id, arende_id, fran, person_id, text)
    values (a.forening_id, a.id, 'styrelsen', jag, btrim(p_text));
  update public.arenden
     set vantar_pa_svar = false,
         status = case when status = 'nytt' then 'pagar' else status end,
         svar = coalesce(svar, btrim(p_text)), svar_via = coalesce(svar_via, 'styrsam'),
         besvarad = coalesce(besvarad, now()), besvarad_av = coalesce(besvarad_av, jag)
   where id = a.id;
end $$;

-- Meddelandena för de ärenden styrelsen tittar på, i ett anrop. Radnivåskyddet gäller.
create function public.arendemeddelanden(p_arenden uuid[])
returns table (id uuid, arende_id uuid, fran text, person_id uuid, text text, skapad timestamptz)
language sql stable set search_path = '' as $$
  select m.id, m.arende_id, m.fran, m.person_id, m.text, m.skapad
  from public.arende_meddelanden m
  where m.arende_id = any (p_arenden[1:500])
  order by m.skapad, m.id
$$;

-- Svaret med e-post, brev eller telefon betyder också att medlemmen har fått svar.
create or replace function public.svara_arende(p_arende uuid, p_svar text, p_via text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.arenden;
begin
  select * into a from public.arenden where id = p_arende for update;
  if not found or a.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Ärendet finns inte' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_svar, ''))) < 2 or length(p_svar) > 4000 then
    raise exception 'Skriv svaret till medlemmen' using errcode = '22023';
  end if;
  if p_via is null or p_via not in ('epost', 'brev', 'telefon') then
    raise exception 'Välj hur svaret når medlemmen' using errcode = '22023';
  end if;
  if a.svar is not null then
    raise exception 'Ärendet är redan besvarat. Svaret som gick ut står kvar vid ärendet.' using errcode = '23505';
  end if;
  update public.arenden
     set svar = trim(p_svar), svar_via = p_via, besvarad = now(), besvarad_av = public.min_person_id(),
         vantar_pa_svar = false,
         status = case when status = 'nytt' then 'pagar' else status end
   where id = p_arende;
end $$;

-- ---------------------------------------------------------------- 7. Mejl när styrelsen skriver eller avslutar
-- En ny länk för ett mejl. Gamla mejllänkar finns kvar så länge ärendet finns, men högst 20 per ärende.
create function public.arende_mejllank(p_arende uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare nyckel text := public.ny_arendenyckel();
begin
  insert into public.arende_lankar (arende_id, lank_hash) values (p_arende, public.arende_hash(nyckel));
  delete from public.arende_lankar where lank_hash in (
    select l.lank_hash from public.arende_lankar l where l.arende_id = p_arende order by l.skapad desc offset 20);
  return nyckel;
end $$;

-- En ny länk från styrelsen tar bort alla gamla, även de i mejlen.
create function public.ny_medlemslank(p_arende uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.arenden; nyckel text := public.ny_arendenyckel();
begin
  select * into a from public.arenden where id = p_arende for update;
  if not found or a.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Ärendet finns inte' using errcode = '42501';
  end if;
  delete from public.arende_lankar where arende_id = a.id;
  update public.arenden set lank_hash = public.arende_hash(nyckel) where id = a.id;
  return nyckel;
end $$;

-- Efter att styrelsen skrivit eller avslutat: ett mejl, högst ett var tionde minut per ärende.
create function public.avisera_medlem() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.arenden; v_typ text;
begin
  if tg_table_name = 'arende_meddelanden' then
    if new.fran <> 'styrelsen' then return null; end if;
    select * into a from public.arenden where id = new.arende_id;
    v_typ := 'skrivit';
  else
    if not (new.status = 'klart' and old.status is distinct from 'klart') then return null; end if;
    a := new;
    v_typ := 'klart';
  end if;
  if a.avisera_epost is null or a.lank_hash is null then return null; end if;
  if v_typ = 'skrivit' and a.aviserad > now() - interval '10 minutes' then return null; end if;
  if public.abonnemang_lage(a.forening_id) in ('slut', 'last')
     and not coalesce(public.respit_till(a.forening_id) >= current_date, false) then
    return null;
  end if;
  begin
    if public.arende_mejl(a.id, public.arende_mejllank(a.id), v_typ) then
      update public.arenden set aviserad = now() where id = a.id;
    end if;
  exception when others then
    null;  -- ett mejl som inte gick iväg får aldrig stoppa styrelsens svar
  end;
  return null;
end $$;
create trigger arende_meddelanden_avisera after insert on public.arende_meddelanden
  for each row execute function public.avisera_medlem();
create trigger arenden_avisera_klart after update of status on public.arenden
  for each row execute function public.avisera_medlem();

-- ---------------------------------------------------------------- 8. Veckobrevet räknar medlemmar som väntar
create or replace function public.veckobrev_rader() returns table (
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
        where a.forening_id = l.forening_id and a.vantar_pa_svar and a.status <> 'klart')::int as arenden,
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

-- ---------------------------------------------------------------- 9. Rättigheter
revoke execute on function public.ny_arendenyckel(), public.arende_hash(text), public.arende_kod(uuid),
  public.arende_for_lank(text), public.formular_tak(uuid), public.arende_mejl(uuid, text, text),
  public.arende_mejllank(uuid), public.avisera_medlem() from public, anon, authenticated;
revoke execute on function public.skicka_arende(text, text, text, text, text, text, boolean), public.mitt_arende(text),
  public.skriv_till_styrelsen(text, text), public.andra_arendemejl(text, text) from public;
grant execute on function public.skicka_arende(text, text, text, text, text, text, boolean), public.mitt_arende(text),
  public.skriv_till_styrelsen(text, text), public.andra_arendemejl(text, text) to anon, authenticated;
revoke execute on function public.skriv_till_medlem(uuid, text), public.ny_medlemslank(uuid),
  public.arendemeddelanden(uuid[]) from public, anon;
grant execute on function public.skriv_till_medlem(uuid, text), public.ny_medlemslank(uuid),
  public.arendemeddelanden(uuid[]) to authenticated;
