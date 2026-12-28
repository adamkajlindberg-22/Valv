-- Styrsam: Platser och kö. P-platser, garage, förråd och annat som föreningen fördelar mellan de boende.
-- 1. Platserna, vem som har dem nu och vem som har haft dem.
-- 2. En kö för varje slags plats. Ködatumet avgör ordningen. Den boende ställer sig i kön på sidan för de boende och
--    följer sin plats med en egen länk. Styrelsen erbjuder platsen, och den boende tackar ja eller nej med länken.
-- 3. Den som erbjuder en plats till någon annan än den som står först skriver varför. Ingen i styrelsen går före i kön
--    eller ändrar sitt eget ködatum. Det syns i loggen, och revisorn kan läsa.

create table public.platser (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  slag text not null check (slag in ('pplats', 'garage', 'forrad', 'cykel', 'bat', 'odling')),
  beteckning text not null check (length(btrim(beteckning)) between 1 and 12),
  laddning boolean not null default false,
  avgift numeric(8, 0) check (avgift is null or avgift between 0 and 100000),
  avgift_per text not null default 'manad' check (avgift_per in ('manad', 'ar')),
  anteckning text check (anteckning is null or length(anteckning) <= 500),
  skapad timestamptz not null default now(),
  skapad_av uuid default public.min_person_id() references public.personer (id) on delete set null,
  unique (forening_id, id)
);
create unique index platser_beteckning on public.platser (forening_id, slag, lower(btrim(beteckning)));
create index platser_skapad_av on public.platser (skapad_av);
comment on table public.platser is 'P-platser, garage, förråd och andra platser som föreningen fördelar.';

create table public.platsinnehav (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  plats_id uuid not null,
  lagenhet text not null check (length(btrim(lagenhet)) between 1 and 20),
  namn text not null check (length(btrim(namn)) between 1 and 200),
  kontakt text check (kontakt is null or length(kontakt) <= 200),
  fran date,
  till date,
  -- Står det i avtalet att moms får läggas till avgiften? Tomt betyder att ingen har kollat.
  momsklausul boolean,
  skapad timestamptz not null default now(),
  skapad_av uuid default public.min_person_id() references public.personer (id) on delete set null,
  check (till is null or fran is null or till >= fran),
  foreign key (forening_id, plats_id) references public.platser (forening_id, id) on delete cascade
);
create unique index platsinnehav_en_utan_slut on public.platsinnehav (plats_id) where till is null;
create index platsinnehav_plats on public.platsinnehav (forening_id, plats_id);
create index platsinnehav_skapad_av on public.platsinnehav (skapad_av);
comment on table public.platsinnehav is 'Vem som har en plats och vem som har haft den. Raderas två år efter att platsen lämnades.';

create table public.platsko (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  slag text not null check (slag in ('pplats', 'garage', 'forrad', 'cykel', 'bat', 'odling')),
  lagenhet text not null check (length(btrim(lagenhet)) between 1 and 20),
  namn text not null check (length(btrim(namn)) between 1 and 200),
  kontakt text check (kontakt is null or length(kontakt) <= 200),
  avisera_epost text check (avisera_epost is null or length(avisera_epost) <= 200),
  laddning boolean not null default false,
  onskemal text check (onskemal is null or length(onskemal) <= 500),
  kodatum date not null default (now() at time zone 'Europe/Stockholm')::date,
  -- Skiljer dem som ställde sig i kön samma dag.
  ordning timestamptz not null default clock_timestamp(),
  kalla text not null default 'styrelsen' check (kalla in ('styrelsen', 'formular')),
  status text not null default 'star' check (status in ('star', 'erbjuden', 'ja', 'klar', 'ute')),
  plats_id uuid,
  erbjuden timestamptz,
  erbjuden_av uuid references public.personer (id) on delete set null,
  svara_senast date,
  -- Skälet när någon annan än den som stod först fick erbjudandet.
  skal text check (skal is null or length(skal) <= 500),
  svarade timestamptz,
  svar_via text check (svar_via is null or svar_via in ('lank', 'styrelsen')),
  antal_nej int not null default 0,
  nej_platser uuid[] not null default '{}',
  fran date,
  avslutad date,
  skapad timestamptz not null default now(),
  skapad_av uuid default public.min_person_id() references public.personer (id) on delete set null,
  andrad timestamptz not null default now(),
  check (status not in ('erbjuden', 'ja') or plats_id is not null),
  check (status <> 'erbjuden' or svara_senast is not null),
  foreign key (forening_id, plats_id) references public.platser (forening_id, id) on delete set null (plats_id)
);
create index platsko_forening on public.platsko (forening_id, slag, kodatum, ordning) where status in ('star', 'erbjuden', 'ja');
create index platsko_plats on public.platsko (forening_id, plats_id);
create unique index platsko_ett_erbjudande on public.platsko (plats_id) where status in ('erbjuden', 'ja');
create index platsko_epost on public.platsko (avisera_epost, skapad);
create index platsko_erbjuden_av on public.platsko (erbjuden_av);
create index platsko_skapad_av on public.platsko (skapad_av);
comment on table public.platsko is 'Kön till föreningens platser, med erbjudanden och svar. Raderas ett år efter att den boende lämnade kön.';

-- Föreningens egna regler för hur platserna fördelas. De boende läser dem innan de ställer sig i kön.
create table public.platsregler (
  forening_id uuid primary key references public.foreningar (id) on delete cascade,
  regler text check (regler is null or length(regler) <= 3000),
  vid_nej text not null default 'behall' check (vid_nej in ('behall', 'sist', 'ute')),
  svarsdagar int not null default 7 check (svarsdagar between 1 and 60),
  oppen boolean not null default true,
  andrad timestamptz not null default now()
);
comment on table public.platsregler is 'Hur föreningen fördelar sina platser: reglerna i text, vad ett nej betyder och hur länge ett erbjudande gäller.';

do $$
declare t text;
begin
  foreach t in array array['platser', 'platsinnehav', 'platsko', 'platsregler'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "läsa" on public.%I for select to authenticated using (forening_id in (select public.mina_foreningar()))', t);
    execute format('create policy "styrelsen lägger in" on public.%I for insert to authenticated with check (forening_id in (select public.mina_styrelser()))', t);
    execute format('create policy "styrelsen ändrar" on public.%I for update to authenticated using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()))', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.logga()', t || '_logg', t);
  end loop;
end $$;
create policy "styrelsen tar bort" on public.platser for delete to authenticated using (forening_id in (select public.mina_styrelser()));
create policy "styrelsen tar bort" on public.platsinnehav for delete to authenticated using (forening_id in (select public.mina_styrelser()));
grant delete on public.platser, public.platsinnehav to authenticated;
grant insert (forening_id, slag, beteckning, laddning, avgift, avgift_per, anteckning) on public.platser to authenticated;
grant update (beteckning, laddning, avgift, avgift_per, anteckning) on public.platser to authenticated;
grant insert (forening_id, plats_id, lagenhet, namn, kontakt, fran, till, momsklausul) on public.platsinnehav to authenticated;
grant update (lagenhet, namn, kontakt, fran, till, momsklausul) on public.platsinnehav to authenticated;
-- Erbjudanden och svar skrivs bara av funktionerna nedan, så att ordningen och skälet alltid finns med.
grant insert (forening_id, slag, lagenhet, namn, kontakt, laddning, onskemal, kodatum) on public.platsko to authenticated;
grant update (lagenhet, namn, kontakt, laddning, onskemal, kodatum, svara_senast, status) on public.platsko to authenticated;
grant insert (forening_id, regler, vid_nej, svarsdagar, oppen), update (forening_id, regler, vid_nej, svarsdagar, oppen) on public.platsregler to authenticated;

-- ---------------------------------------------------------------- 1. Regler
create function public.ar_jag(p_namn text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.personer p where p.id = public.min_person_id() and lower(btrim(p.namn)) = lower(btrim(p_namn)))
$$;
revoke execute on function public.ar_jag(text) from public, anon;
grant execute on function public.ar_jag(text) to authenticated;

create function public.plats_regler() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'platser' then
    if tg_op = 'INSERT' and (select count(*) from public.platser p where p.forening_id = new.forening_id) >= 2000 then
      raise exception 'Det finns redan 2 000 platser' using errcode = '54000';
    end if;
    new.beteckning := btrim(new.beteckning);
    return new;
  end if;
  -- Två kan inte ha samma plats samtidigt.
  if exists (select 1 from public.platsinnehav x where x.plats_id = new.plats_id and x.id <> new.id
             and (x.till is null or new.fran is null or x.till >= new.fran) and (new.till is null or x.fran is null or x.fran <= new.till)) then
    raise exception 'Någon annan har platsen under den tiden. Skriv först in när den lämnas' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function public.plats_regler() from public, anon, authenticated;
create trigger platser_regler before insert or update on public.platser for each row execute function public.plats_regler();
create trigger platsinnehav_regler before insert or update on public.platsinnehav for each row execute function public.plats_regler();

-- Körs som den som ändrar, så att den skiljer på en ändring direkt i kön och en som går genom funktionerna.
create function public.platsko_regler() returns trigger
language plpgsql set search_path = '' as $$
declare idag date := (now() at time zone 'Europe/Stockholm')::date; direkt boolean := current_user = 'authenticated';
begin
  if new.kodatum > idag then raise exception 'Ködatumet kan inte ligga framåt i tiden' using errcode = '22023'; end if;
  if tg_op = 'INSERT' then
    if direkt and new.kodatum < idag and public.ar_jag(new.namn) then
      raise exception 'Du kan inte ge dig själv ett tidigare ködatum. Be en annan i styrelsen' using errcode = '42501';
    end if;
    return new;
  end if;
  new.andrad := clock_timestamp();
  if not direkt then return new; end if;
  if new.status is distinct from old.status then
    if not ((old.status = 'star' and new.status = 'ute') or (old.status = 'ute' and new.status = 'star')) then
      raise exception 'Det går inte att ändra så. Ta tillbaka erbjudandet först' using errcode = '42501';
    end if;
    new.avslutad := case when new.status = 'ute' then idag end;
  elsif old.status in ('klar', 'ute') then
    raise exception 'Den här raden är avslutad' using errcode = '42501';
  end if;
  if new.kodatum is distinct from old.kodatum and (public.ar_jag(old.namn) or public.ar_jag(new.namn)) then
    raise exception 'Du kan inte ändra ditt eget ködatum. Be en annan i styrelsen' using errcode = '42501';
  end if;
  if new.svara_senast is distinct from old.svara_senast and (old.status <> 'erbjuden' or new.svara_senast is null or new.svara_senast < idag) then
    raise exception 'Välj en dag från och med i dag' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function public.platsko_regler() from public, anon, authenticated;
create trigger platsko_regler before insert or update on public.platsko for each row execute function public.platsko_regler();

create function public.plats_ord(p_slag text) returns text
language sql immutable set search_path = '' as $$
  select case p_slag when 'pplats' then 'p-plats' when 'garage' then 'garageplats' when 'forrad' then 'förråd'
                     when 'cykel' then 'plats för mc eller cykel' when 'bat' then 'båtplats' else 'odlingslott' end
$$;

-- Nyckeln till den egna sidan räknas fram ur databasens hemlighet, så att samma länk står i alla mejl utan att sparas.
create function public.platsnyckel(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to((select h.varde from public.lank_hemlighet h where h.id = 1) || ':platsko:' || p_id::text, 'UTF8')), 'hex')
$$;

-- Länkens sha256, så att raden bakom en länk hittas direkt. Bara databasen läser.
create table public.platslankar (
  ko_id uuid primary key references public.platsko (id) on delete cascade,
  lank_hash bytea not null unique
);
alter table public.platslankar enable row level security;
revoke all on public.platslankar from public, anon, authenticated;
comment on table public.platslankar is 'Länken till den egna sidan för den som står i kön, som sha256. Bara servern läser.';
create function public.platsko_lank() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.platslankar (ko_id, lank_hash) values (new.id, sha256(convert_to(public.platsnyckel(new.id), 'UTF8')));
  return null;
end $$;
revoke execute on function public.platsko_lank() from public, anon, authenticated;
create trigger platsko_lank after insert on public.platsko for each row execute function public.platsko_lank();

create function public.platsnummer(p_id uuid) returns int
language sql stable security definer set search_path = '' as $$
  select 1 + count(x.id)::int from public.platsko k
    left join public.platsko x on x.forening_id = k.forening_id and x.slag = k.slag and x.status in ('star', 'erbjuden', 'ja')
     and (x.kodatum, x.ordning, x.id) < (k.kodatum, k.ordning, k.id)
   where k.id = p_id
$$;

-- ---------------------------------------------------------------- 2. Mejl till den som står i kön
create function public.plats_mejl(p_ko uuid, p_typ text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare k public.platsko; v_forening text; v_adress text; v_amne text; v_text text; v_ord text;
begin
  select * into k from public.platsko where id = p_ko;
  if not found or k.avisera_epost is null then return false; end if;
  select namn into v_forening from public.foreningar where id = k.forening_id;
  select varde into v_adress from public.brev_installningar where nyckel = 'app_adress';
  if v_adress is null then return false; end if;
  v_ord := public.plats_ord(k.slag);
  v_amne := case p_typ when 'mottaget' then 'Du står i kön till ' || v_ord
                       when 'erbjudande' then 'Du får ett erbjudande om ' || v_ord
                       when 'taget' then 'Erbjudandet om ' || v_ord || ' gäller inte längre'
                       else 'Platsen är din' end;
  v_text := case p_typ
    when 'mottaget' then 'Du står nu i kön till ' || v_ord || ' i ' || public.brev_ren(v_forening) || '. Med länken nedan ser du vilket nummer du har, och där svarar du när du får ett erbjudande. Spara mejlet.'
    when 'erbjudande' then 'Styrelsen i ' || public.brev_ren(v_forening) || ' erbjuder dig ' || v_ord || '. Läs erbjudandet och svara med länken nedan, senast ' || public.svensk_dag(k.svara_senast) || '.'
    when 'taget' then 'Styrelsen i ' || public.brev_ren(v_forening) || ' har tagit tillbaka erbjudandet. Du står kvar i kön. Med länken nedan ser du vilket nummer du har.'
    else 'Styrelsen i ' || public.brev_ren(v_forening) || ' har gett dig platsen. Med länken nedan ser du vilken det är och från när den är din.' end;
  return public.brev_skicka(k.avisera_epost, k.namn, v_amne,
    '<div style="font-family:Avenir Next,Segoe UI,Helvetica Neue,Arial,sans-serif;font-size:18px;line-height:1.5;color:#161B24;max-width:560px">'
    || '<p>Hej ' || public.brev_ren(split_part(btrim(k.namn), ' ', 1)) || ',</p><p>' || v_text || '</p>'
    || '<p style="margin:28px 0"><a href="' || public.brev_ren(v_adress || '?plats=' || public.platsnyckel(k.id))
    || '" style="background:#1F2A2E;color:#ffffff;padding:14px 22px;border-radius:8px;text-decoration:none;font-size:18px">Öppna din sida</a></p>'
    || '<p style="font-size:16px;color:#525A66">Den som har länken kan svara åt dig. Dela den inte med någon annan.</p>'
    || '<p style="font-size:16px;color:#525A66">Styrelsen och Styrsam ber aldrig om koder, lösenord eller betalningar i ett mejl. '
    || 'Vill du inte ha fler mejl stänger du av dem på din sida.</p></div>');
exception when others then
  return false;  -- ett mejl som inte gick iväg får aldrig stoppa det styrelsen gör
end $$;

-- ---------------------------------------------------------------- 3. Styrelsen erbjuder, tar tillbaka och lämnar över
create function public.platsko_for_styrelsen(p_ko uuid) returns public.platsko
language plpgsql security definer set search_path = '' as $$
declare k public.platsko;
begin
  select * into k from public.platsko where id = p_ko for update;
  if not found or public.min_person_id() is null or k.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Raden i kön finns inte' using errcode = '42501';
  end if;
  return k;
end $$;

create function public.erbjud_plats(p_ko uuid, p_plats uuid, p_senast date, p_skal text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare k public.platsko; pl public.platser; forst uuid; v_skal text := nullif(btrim(coalesce(p_skal, '')), ''); idag date := (now() at time zone 'Europe/Stockholm')::date;
begin
  k := public.platsko_for_styrelsen(p_ko);
  select * into pl from public.platser where id = p_plats and forening_id = k.forening_id for update;
  if not found or pl.slag <> k.slag then raise exception 'Platsen hör inte till den här kön' using errcode = '22023'; end if;
  if k.status <> 'star' then raise exception 'Den boende har redan ett erbjudande eller står inte kvar i kön' using errcode = '22023'; end if;
  if p_senast is null or p_senast < idag or p_senast > idag + 90 then
    raise exception 'Välj en svarsdag från i dag och högst 90 dagar framåt' using errcode = '22023';
  end if;
  if exists (select 1 from public.platsinnehav x where x.plats_id = pl.id and x.till is null) then
    raise exception 'Platsen är upptagen. Skriv först in när den lämnas' using errcode = '22023';
  end if;
  if exists (select 1 from public.platsko x where x.plats_id = pl.id and x.status in ('erbjuden', 'ja')) then
    raise exception 'Platsen är redan erbjuden till någon annan' using errcode = '22023';
  end if;
  -- Den som redan har sagt nej till just den här platsen hoppas över.
  select x.id into forst from public.platsko x
   where x.forening_id = k.forening_id and x.slag = k.slag and x.status = 'star' and not pl.id = any (x.nej_platser)
   order by x.kodatum, x.ordning, x.id limit 1;
  if forst is distinct from k.id and not (pl.id = any (k.nej_platser) and forst is null) then
    if public.ar_jag(k.namn) then
      raise exception 'Du står inte först i kön och kan inte erbjuda dig själv platsen' using errcode = '42501';
    end if;
    if v_skal is null or length(v_skal) < 5 then
      raise exception 'Skriv varför platsen inte går till den som står först i kön' using errcode = '22023';
    end if;
  else
    v_skal := null;
  end if;
  update public.platsko set status = 'erbjuden', plats_id = pl.id, erbjuden = now(), erbjuden_av = public.min_person_id(), svara_senast = p_senast,
         skal = left(v_skal, 500), svarade = null, svar_via = null where id = k.id;
  return public.plats_mejl(k.id, 'erbjudande');
end $$;

create function public.ta_tillbaka_erbjudande(p_ko uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare k public.platsko;
begin
  k := public.platsko_for_styrelsen(p_ko);
  if k.status not in ('erbjuden', 'ja') then raise exception 'Det finns inget erbjudande att ta tillbaka' using errcode = '22023'; end if;
  update public.platsko set status = 'star', plats_id = null, erbjuden = null, erbjuden_av = null, svara_senast = null, skal = null, svarade = null, svar_via = null where id = k.id;
  return public.plats_mejl(k.id, 'taget');
end $$;

-- Svaret, från den boendes länk eller inskrivet av styrelsen. Vad ett nej betyder bestämmer föreningen.
create function public.platssvar(k public.platsko, p_ja boolean, p_via text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_nej text := coalesce((select r.vid_nej from public.platsregler r where r.forening_id = k.forening_id), 'behall'); idag date := (now() at time zone 'Europe/Stockholm')::date;
begin
  if k.status <> 'erbjuden' then raise exception 'Det finns inget erbjudande att svara på' using errcode = '22023'; end if;
  if p_ja is null then raise exception 'Svara ja eller nej' using errcode = '22023'; end if;
  if p_ja then
    update public.platsko set status = 'ja', svarade = now(), svar_via = p_via where id = k.id;
    return;
  end if;
  update public.platsko set status = case when v_nej = 'ute' then 'ute' else 'star' end, avslutad = case when v_nej = 'ute' then idag end,
         kodatum = case when v_nej = 'sist' then idag else kodatum end, ordning = case when v_nej = 'sist' then clock_timestamp() else ordning end,
         antal_nej = antal_nej + 1, nej_platser = (array_append(nej_platser, plats_id))[greatest(1, cardinality(nej_platser) - 48):],
         plats_id = null, erbjuden = null, erbjuden_av = null, svara_senast = null, skal = null, svarade = now(), svar_via = p_via
   where id = k.id;
end $$;

create function public.skriv_in_platssvar(p_ko uuid, p_ja boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.platssvar(public.platsko_for_styrelsen(p_ko), p_ja, 'styrelsen');
end $$;

create function public.lamna_over_plats(p_ko uuid, p_fran date, p_momsklausul boolean default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare k public.platsko; idag date := (now() at time zone 'Europe/Stockholm')::date;
begin
  k := public.platsko_for_styrelsen(p_ko);
  if k.status <> 'ja' then raise exception 'Den boende har inte tackat ja än' using errcode = '22023'; end if;
  if p_fran is null or p_fran < idag - 366 or p_fran > idag + 366 then raise exception 'Skriv från vilken dag platsen gäller' using errcode = '22023'; end if;
  insert into public.platsinnehav (forening_id, plats_id, lagenhet, namn, kontakt, fran, momsklausul)
    values (k.forening_id, k.plats_id, k.lagenhet, k.namn, k.kontakt, p_fran, p_momsklausul);
  update public.platsko set status = 'klar', fran = p_fran, avslutad = idag where id = k.id;
  return public.plats_mejl(k.id, 'plats');
end $$;

-- Länken till den boendes sida, så att styrelsen kan ge den till någon som lades in ur den gamla listan.
create function public.platslank(p_ko uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.platsko k where k.id = p_ko and k.forening_id in (select public.mina_styrelser())) then
    raise exception 'Raden i kön finns inte' using errcode = '42501';
  end if;
  return public.platsnyckel(p_ko);
end $$;

-- ---------------------------------------------------------------- 4. Den boende
create function public.platskoer(p_nyckel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare fo public.foreningar; r public.platsregler;
begin
  fo := public.boendeforening(p_nyckel);
  select * into r from public.platsregler where forening_id = fo.id;
  if r.oppen is false then return jsonb_build_object('koer', '[]'::jsonb); end if;
  return jsonb_build_object('regler', r.regler, 'vid_nej', coalesce(r.vid_nej, 'behall'),
    'koer', coalesce((select jsonb_agg(jsonb_build_object('slag', x.slag, 'platser', x.n, 'laddning', x.ladd,
                                'ko', (select count(*) from public.platsko k where k.forening_id = fo.id and k.slag = x.slag and k.status in ('star', 'erbjuden', 'ja')))
                              order by array_position(array['pplats', 'garage', 'forrad', 'cykel', 'bat', 'odling'], x.slag))
                      from (select p.slag, count(*) n, bool_or(p.laddning) ladd from public.platser p where p.forening_id = fo.id group by p.slag) x), '[]'::jsonb));
end $$;

create function public.stall_i_ko(
  p_nyckel text, p_slag text, p_lagenhet text, p_namn text, p_laddning boolean default false, p_onskemal text default null,
  p_kontakt text default null, p_avisera boolean default false
) returns table (lank text, nummer int, mejlad boolean)
language plpgsql security definer set search_path = '' as $$
declare fo public.foreningar; ny uuid; v_kontakt text := nullif(btrim(coalesce(p_kontakt, '')), ''); v_epost text; v_mejlad boolean := false;
begin
  fo := public.boendeforening(p_nyckel);
  if coalesce((select r.oppen from public.platsregler r where r.forening_id = fo.id), true) is false
     or not exists (select 1 from public.platser p where p.forening_id = fo.id and p.slag = p_slag) then
    raise exception 'Det går inte att ställa sig i den kön här. Fråga styrelsen' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_lagenhet, ''))) not between 1 and 20 or length(btrim(coalesce(p_namn, ''))) not between 1 and 100
     or length(v_kontakt) > 200 or length(p_onskemal) > 500 then
    raise exception 'Fyll i lägenhet och namn. Önskemålet får vara högst 500 tecken' using errcode = '22023';
  end if;
  if (select count(*) from public.platsko k where k.forening_id = fo.id and k.kalla = 'formular' and k.skapad > now() - interval '1 hour') >= public.formular_tak(fo.id) then
    raise exception 'Formuläret tar emot många just nu. Försök igen om en stund' using errcode = '54000';
  end if;
  if v_kontakt ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then v_epost := lower(v_kontakt); end if;
  insert into public.platsko (forening_id, slag, lagenhet, namn, kontakt, avisera_epost, laddning, onskemal, kalla, skapad_av)
    values (fo.id, p_slag, btrim(p_lagenhet), btrim(p_namn), v_kontakt, case when coalesce(p_avisera, false) then v_epost end,
            coalesce(p_laddning, false) and p_slag in ('pplats', 'garage'), nullif(btrim(coalesce(p_onskemal, '')), ''), 'formular', null)
    returning id into ny;
  -- Högst tre kvitton om dagen till samma adress, så att formuläret inte kan användas för att skicka skräppost.
  if coalesce(p_avisera, false) and v_epost is not null
     and (select count(*) from public.platsko x where x.avisera_epost = v_epost and x.skapad > now() - interval '1 day') <= 3 then
    v_mejlad := public.plats_mejl(ny, 'mottaget');
  end if;
  return query select public.platsnyckel(ny), public.platsnummer(ny), v_mejlad;
end $$;

create function public.platsko_for_lank(p_nyckel text) returns public.platsko
language plpgsql stable security definer set search_path = '' as $$
declare k public.platsko;
begin
  if p_nyckel ~ '^[0-9a-f]{64}$' then
    select x.* into k from public.platslankar l join public.platsko x on x.id = l.ko_id join public.foreningar f on f.id = x.forening_id
     where l.lank_hash = sha256(convert_to(p_nyckel, 'UTF8')) and f.verifierad is not null;
  end if;
  if k.id is null then
    raise exception 'Länken fungerar inte. Den kan vara felskriven, eller så har raden i kön tagits bort.' using errcode = '22023';
  end if;
  return k;
end $$;

create function public.min_koplats(p_nyckel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare k public.platsko; fo public.foreningar; r public.platsregler; pl public.platser;
begin
  k := public.platsko_for_lank(p_nyckel);
  select * into fo from public.foreningar where id = k.forening_id;
  select * into r from public.platsregler where forening_id = k.forening_id;
  if k.plats_id is not null then select * into pl from public.platser where id = k.plats_id; end if;
  return jsonb_build_object(
    'forening', fo.namn, 'samfallighet', fo.typ = 'samfallighet', 'formular', fo.formular_nyckel,
    'slag', k.slag, 'namn', k.namn, 'lagenhet', k.lagenhet, 'status', k.status, 'kodatum', k.kodatum, 'laddning', k.laddning, 'onskemal', k.onskemal,
    'nummer', case when k.status = 'star' then public.platsnummer(k.id) end,
    'antal', (select count(*) from public.platsko x where x.forening_id = k.forening_id and x.slag = k.slag and x.status in ('star', 'erbjuden', 'ja')),
    'svara_senast', k.svara_senast, 'fran', k.fran, 'avslutad', k.avslutad, 'epost', k.avisera_epost,
    'plats', case when pl.id is not null then jsonb_build_object('beteckning', pl.beteckning, 'laddning', pl.laddning, 'avgift', pl.avgift, 'avgift_per', pl.avgift_per,
               'ledig_fran', (select max(x.till) + 1 from public.platsinnehav x where x.plats_id = pl.id and x.till >= (now() at time zone 'Europe/Stockholm')::date)) end,
    'regler', r.regler, 'vid_nej', coalesce(r.vid_nej, 'behall'));
end $$;

create function public.svara_om_plats(p_nyckel text, p_ja boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.platsko;
begin
  k := public.platsko_for_lank(p_nyckel);
  select * into k from public.platsko where id = k.id for update;
  if k.status = 'erbjuden' and k.svara_senast < (now() at time zone 'Europe/Stockholm')::date then
    raise exception 'Svarstiden har gått ut. Hör av dig till styrelsen om du vill ha platsen' using errcode = '22023';
  end if;
  perform public.platssvar(k, p_ja, 'lank');
end $$;

create function public.lamna_platsko(p_nyckel text) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.platsko;
begin
  k := public.platsko_for_lank(p_nyckel);
  if k.status not in ('star', 'erbjuden') then raise exception 'Du står inte i kön just nu' using errcode = '22023'; end if;
  update public.platsko set status = 'ute', avslutad = (now() at time zone 'Europe/Stockholm')::date, plats_id = null, erbjuden = null, erbjuden_av = null, svara_senast = null, skal = null where id = k.id;
end $$;

create function public.andra_platsmejl(p_nyckel text, p_epost text) returns text
language plpgsql security definer set search_path = '' as $$
declare k public.platsko; e text := lower(nullif(btrim(coalesce(p_epost, '')), ''));
begin
  k := public.platsko_for_lank(p_nyckel);
  if e is not null and (length(e) > 200 or e !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$') then
    raise exception 'Skriv hela e-postadressen, till exempel namn@exempel.se' using errcode = '22023';
  end if;
  update public.platsko set avisera_epost = e where id = k.id;
  return e;
end $$;

-- ---------------------------------------------------------------- 5. Hur länge uppgifterna sparas
create function public.rensa_platser() returns integer
language sql security definer set search_path = '' as $$
  with a as (delete from public.platsinnehav x where x.till < current_date - interval '2 years' returning 1),
       b as (delete from public.platsko k where k.status in ('klar', 'ute') and k.avslutad < current_date - interval '1 year' returning 1)
  select (select count(*) from a)::int + (select count(*) from b)::int
$$;

revoke execute on function public.plats_ord(text), public.platsnyckel(uuid), public.platsnummer(uuid), public.plats_mejl(uuid, text), public.platsko_for_styrelsen(uuid),
  public.platssvar(public.platsko, boolean, text), public.platsko_for_lank(text), public.rensa_platser() from public, anon, authenticated;
grant execute on function public.rensa_platser() to service_role;
revoke execute on function public.erbjud_plats(uuid, uuid, date, text), public.ta_tillbaka_erbjudande(uuid), public.skriv_in_platssvar(uuid, boolean),
  public.lamna_over_plats(uuid, date, boolean), public.platslank(uuid) from public, anon;
grant execute on function public.erbjud_plats(uuid, uuid, date, text), public.ta_tillbaka_erbjudande(uuid), public.skriv_in_platssvar(uuid, boolean),
  public.lamna_over_plats(uuid, date, boolean), public.platslank(uuid) to authenticated;
revoke execute on function public.platskoer(text), public.stall_i_ko(text, text, text, text, boolean, text, text, boolean), public.min_koplats(text),
  public.svara_om_plats(text, boolean), public.lamna_platsko(text), public.andra_platsmejl(text, text) from public;
grant execute on function public.platskoer(text), public.stall_i_ko(text, text, text, text, boolean, text, text, boolean), public.min_koplats(text),
  public.svara_om_plats(text, boolean), public.lamna_platsko(text), public.andra_platsmejl(text, text) to anon, authenticated;

do $outer$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('styrsam-rensa-platser', '57 2 * * *', 'select public.rensa_platser()');
    exception when others then
      raise notice 'Gallringen av platser schemalades inte: %', sqlerrm;
    end;
  end if;
end $outer$;
