-- Styrsam: svar på kallelsen, handlingar till dagordningens punkter, egna anteckningar inför mötet
-- och en händelselogg på ärenden. Samma regler som förut: radnivåskydd på allt, bara styrelsen skriver
-- och bara genom funktionerna här. De egna anteckningarna läser bara den som skrev dem, och de loggas inte.

-- ---------------------------------------------------------------- 1. Svar på kallelsen
create table public.motessvar (
  id uuid primary key default gen_random_uuid(),
  mote_id uuid not null,
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  svar text not null check (svar in ('kommer', 'kommer_inte')),
  kommentar text check (kommentar is null or length(kommentar) <= 200),
  svarat timestamptz not null default now(),
  unique (mote_id, person_id),
  foreign key (forening_id, mote_id) references public.moten (forening_id, id) on delete cascade
);
create index motessvar_forening on public.motessvar (forening_id, mote_id);
create index motessvar_person on public.motessvar (person_id);

create function public.svara_mote(p_mote uuid, p_svar text, p_kommentar text) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); m public.moten;
begin
  select * into m from public.moten where id = p_mote;
  if not found or jag is null or m.typ <> 'styrelsemote' or m.planerat_av is null
     or m.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen svarar på kallelsen' using errcode = '42501';
  end if;
  if m.datum < now() then
    raise exception 'Mötet har redan börjat' using errcode = '22023';
  end if;
  if p_svar is null or p_svar not in ('kommer', 'kommer_inte') then
    raise exception 'Välj om du kommer eller inte' using errcode = '22023';
  end if;
  if length(coalesce(p_kommentar, '')) > 200 then
    raise exception 'Kommentaren får vara högst 200 tecken' using errcode = '22023';
  end if;
  insert into public.motessvar (mote_id, forening_id, person_id, svar, kommentar)
  values (m.id, m.forening_id, jag, p_svar, nullif(btrim(coalesce(p_kommentar, '')), ''))
  on conflict (mote_id, person_id) do update
    set svar = excluded.svar, kommentar = excluded.kommentar, svarat = clock_timestamp();
end $$;

-- Flyttas mötet till en annan dag eller tid gäller svaren inte längre.
create function public.nollstall_motessvar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.motessvar s where s.mote_id = new.id;
  return null;
end $$;
create trigger moten_nollstall_svar after update of datum on public.moten
  for each row when (old.datum is distinct from new.datum) execute function public.nollstall_motessvar();

-- ---------------------------------------------------------------- 2. Handlingar till punkterna
create table public.moteshandlingar (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  mote_id uuid not null,
  punkt text not null check (length(btrim(punkt)) between 1 and 200),
  dokument_id uuid,
  text text check (text is null or length(text) <= 1000),
  skapad timestamptz not null default now(),
  skapad_av uuid references public.personer (id) on delete set null,
  check (dokument_id is not null or length(btrim(coalesce(text, ''))) > 0),
  foreign key (forening_id, mote_id) references public.moten (forening_id, id) on delete cascade,
  foreign key (forening_id, dokument_id) references public.dokument (forening_id, id) on delete cascade
);
create index moteshandlingar_mote on public.moteshandlingar (forening_id, mote_id);
create index moteshandlingar_dokument on public.moteshandlingar (forening_id, dokument_id);
create index moteshandlingar_skapad_av on public.moteshandlingar (skapad_av);

create function public.lagg_till_handling(p_mote uuid, p_punkt text, p_dokument uuid, p_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); m public.moten; ny uuid; t text := nullif(btrim(coalesce(p_text, '')), '');
begin
  select * into m from public.moten where id = p_mote;
  if not found or jag is null or m.typ <> 'styrelsemote' or m.planerat_av is null
     or m.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen lägger till handlingar' using errcode = '42501';
  end if;
  if p_punkt is null or not exists (select 1 from jsonb_array_elements_text(m.dagordning) r (rubrik) where r.rubrik = p_punkt) then
    raise exception 'Punkten finns inte i dagordningen' using errcode = '22023';
  end if;
  if p_dokument is null and t is null then
    raise exception 'Välj ett dokument eller skriv en kort text' using errcode = '22023';
  end if;
  if length(coalesce(t, '')) > 1000 then
    raise exception 'Texten får vara högst 1 000 tecken' using errcode = '22023';
  end if;
  if p_dokument is not null and not exists (select 1 from public.dokument d
        where d.id = p_dokument and d.forening_id = m.forening_id and d.borttagen is null) then
    raise exception 'Dokumentet finns inte bland föreningens dokument' using errcode = '22023';
  end if;
  if (select count(*) from public.moteshandlingar h where h.mote_id = m.id) >= 40 then
    raise exception 'Mötet har redan 40 handlingar. Ta bort någon först.' using errcode = '54000';
  end if;
  insert into public.moteshandlingar (forening_id, mote_id, punkt, dokument_id, text, skapad_av)
  values (m.forening_id, m.id, p_punkt, p_dokument, t, jag) returning moteshandlingar.id into ny;
  return ny;
end $$;

create function public.ta_bort_handling(p_handling uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.moteshandlingar h
   where h.id = p_handling and h.forening_id in (select public.mina_styrelser());
  if not found then
    raise exception 'Handlingen finns inte' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------- 3. Egna anteckningar inför mötet
create table public.motesanteckningar (
  mote_id uuid not null,
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  person_id uuid not null references public.personer (id) on delete cascade,
  punkt text not null check (length(btrim(punkt)) between 1 and 200),
  text text not null check (length(btrim(text)) between 1 and 2000),
  andrad timestamptz not null default now(),
  primary key (mote_id, person_id, punkt),
  foreign key (forening_id, mote_id) references public.moten (forening_id, id) on delete cascade
);
create index motesanteckningar_forening on public.motesanteckningar (forening_id, mote_id);
create index motesanteckningar_person on public.motesanteckningar (person_id);

-- Tom text tar bort anteckningen.
create function public.spara_anteckning(p_mote uuid, p_punkt text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); m public.moten; t text := btrim(coalesce(p_text, ''));
begin
  select * into m from public.moten where id = p_mote;
  if not found or jag is null or m.typ <> 'styrelsemote' or m.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen antecknar inför mötet' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_punkt, ''))) not between 1 and 200 then
    raise exception 'Punkten kunde inte läsas' using errcode = '22023';
  end if;
  if t = '' then
    delete from public.motesanteckningar a where a.mote_id = m.id and a.person_id = jag and a.punkt = p_punkt;
    return;
  end if;
  if length(t) > 2000 then
    raise exception 'Anteckningen får vara högst 2 000 tecken' using errcode = '22023';
  end if;
  if (select count(*) from public.motesanteckningar a where a.mote_id = m.id and a.person_id = jag and a.punkt <> p_punkt) >= 60 then
    raise exception 'Du har redan 60 anteckningar till det här mötet' using errcode = '54000';
  end if;
  insert into public.motesanteckningar (mote_id, forening_id, person_id, punkt, text)
  values (m.id, m.forening_id, jag, p_punkt, t)
  on conflict (mote_id, person_id, punkt) do update set text = excluded.text, andrad = clock_timestamp();
end $$;

-- ---------------------------------------------------------------- 4. Händelselogg på ärenden
alter table public.arenden add constraint arenden_forening_id_id unique (forening_id, id);

-- En rad går inte att ändra eller ta bort. En rättelse skrivs som en ny rad. Raderna följer ärendet när det gallras.
create table public.arendehandelser (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  arende_id uuid not null,
  datum date not null,
  typ text not null check (typ in ('samtal', 'brev', 'mejl', 'besok', 'iakttagelse', 'beslut', 'annat')),
  text text not null check (length(btrim(text)) between 3 and 1000),
  dokument_id uuid,
  skapad timestamptz not null default now(),
  skapad_av uuid references public.personer (id) on delete set null,
  foreign key (forening_id, arende_id) references public.arenden (forening_id, id) on delete cascade,
  foreign key (forening_id, dokument_id) references public.dokument (forening_id, id) on delete set null (dokument_id)
);
create index arendehandelser_arende on public.arendehandelser (forening_id, arende_id, datum);
create index arendehandelser_dokument on public.arendehandelser (forening_id, dokument_id);
create index arendehandelser_skapad_av on public.arendehandelser (skapad_av);

create function public.logga_handelse(p_arende uuid, p_datum date, p_typ text, p_text text, p_dokument uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); idag date := (now() at time zone 'Europe/Stockholm')::date; a public.arenden; ny uuid;
begin
  select * into a from public.arenden where id = p_arende;
  if not found or jag is null or a.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen skriver i händelseloggen' using errcode = '42501';
  end if;
  if p_datum is null or p_datum > idag or p_datum < idag - 1830 then
    raise exception 'Välj dagen då det hände. Den kan inte ligga i framtiden.' using errcode = '22023';
  end if;
  if p_typ is null or p_typ not in ('samtal', 'brev', 'mejl', 'besok', 'iakttagelse', 'beslut', 'annat') then
    raise exception 'Välj vad som hände' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_text, ''))) not between 3 and 1000 then
    raise exception 'Skriv vad som hände, med mellan tre och 1 000 tecken' using errcode = '22023';
  end if;
  if p_dokument is not null and not exists (select 1 from public.dokument d
        where d.id = p_dokument and d.forening_id = a.forening_id and d.borttagen is null) then
    raise exception 'Dokumentet finns inte bland föreningens dokument' using errcode = '22023';
  end if;
  if (select count(*) from public.arendehandelser h where h.arende_id = a.id) >= 200 then
    raise exception 'Ärendet har redan 200 händelser' using errcode = '54000';
  end if;
  insert into public.arendehandelser (forening_id, arende_id, datum, typ, text, dokument_id, skapad_av)
  values (a.forening_id, a.id, p_datum, p_typ, btrim(p_text), p_dokument, jag) returning arendehandelser.id into ny;
  return ny;
end $$;

-- Styrelsen kan lägga upp ett ärende själv, till exempel efter ett samtal, och då skriva vem det kom från.
grant insert (avsandare_namn, avsandare_kontakt) on public.arenden to authenticated;

-- ---------------------------------------------------------------- 5. Skydd, logg och rättigheter
alter table public.motessvar enable row level security;
alter table public.moteshandlingar enable row level security;
alter table public.motesanteckningar enable row level security;
alter table public.arendehandelser enable row level security;
create policy motessvar_las on public.motessvar for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy moteshandlingar_las on public.moteshandlingar for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy arendehandelser_las on public.arendehandelser for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy motesanteckningar_las on public.motesanteckningar for select to authenticated
  using (person_id = (select public.min_person_id()) and forening_id in (select public.mina_foreningar()));
revoke insert, update, delete on public.motessvar, public.moteshandlingar, public.motesanteckningar, public.arendehandelser from anon, authenticated;
revoke select on public.motessvar, public.moteshandlingar, public.motesanteckningar, public.arendehandelser from anon;

create trigger motessvar_logg after insert or update or delete on public.motessvar
  for each row execute function public.logga();
create trigger moteshandlingar_logg after insert or update or delete on public.moteshandlingar
  for each row execute function public.logga();
create trigger arendehandelser_logg after insert or update or delete on public.arendehandelser
  for each row execute function public.logga();

revoke execute on function public.nollstall_motessvar() from public, anon, authenticated;
revoke execute on function public.svara_mote(uuid, text, text), public.lagg_till_handling(uuid, text, uuid, text),
  public.ta_bort_handling(uuid), public.spara_anteckning(uuid, text, text),
  public.logga_handelse(uuid, date, text, text, uuid) from public, anon;
grant execute on function public.svara_mote(uuid, text, text), public.lagg_till_handling(uuid, text, uuid, text),
  public.ta_bort_handling(uuid), public.spara_anteckning(uuid, text, text),
  public.logga_handelse(uuid, date, text, text, uuid) to authenticated;

-- ---------------------------------------------------------------- 6. Protokollet föreslår närvaro efter svaren
-- De som har svarat att de kommer står som närvarande, också en suppleant. Den som har svarat nej står inte med.
-- En ordinarie ledamot som inte har svarat står med, som förut. Sekreteraren rättar listan i protokollet.
create or replace function public.protokoll_for_mote(p_mote uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id(); m public.moten; pr uuid; punkter jsonb; narvarande jsonb; ordf uuid;
  anm jsonb := '[]'; anmtext text;
begin
  select * into m from public.moten where id = p_mote for update;
  if not found or m.typ <> 'styrelsemote' or jag is null or m.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen skriver protokoll' using errcode = '42501';
  end if;
  select x.id into pr from public.protokoll x where x.mote_id = m.id order by x.skapad limit 1;
  if pr is not null then return pr; end if;
  if m.datum > now() + interval '1 day' then
    raise exception 'Protokollet skrivs tidigast dagen för mötet' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements_text(m.dagordning) r (rubrik) where r.rubrik ilike 'anmälan av beslut mellan möten%') then
    select coalesce(jsonb_agg(fo.id order by fo.avgjort), '[]'),
           string_agg('– ' || fo.text || ' (' || to_char(fo.avgjort at time zone 'Europe/Stockholm', 'YYYY-MM-DD') || ')'
             || coalesce((select '. Deltog inte på grund av jäv: ' || string_agg(pe.namn, ', ' order by pe.namn)
                            from public.forslag_svar sv join public.personer pe on pe.id = sv.person_id
                           where sv.forslag_id = fo.id and sv.svar = 'jav'), ''), E'\n' order by fo.avgjort)
      into anm, anmtext
      from public.forslag fo where fo.forening_id = m.forening_id and fo.status = 'beslutat' and fo.anmalt_i is null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('rubrik', r.rubrik, 'beslut', '[]'::jsonb, 'text', case
           when r.rubrik ilike 'mötets öppnande%' then 'Ordföranden öppnade mötet.'
           when r.rubrik ilike 'godkännande av dagordningen%' then 'Dagordningen godkändes.'
           when r.rubrik ilike 'föregående protokoll%' then 'Föregående protokoll lades till handlingarna.'
           when r.rubrik ilike 'anmälan av beslut mellan möten%' and anmtext is not null then
             'Följande beslut har fattats mellan mötena. Alla ordinarie ledamöter har svarat, och ingen har sagt nej. Besluten anmäls här.' || E'\n' || anmtext
           when r.rubrik ilike 'mötets avslutande%' then 'Ordföranden avslutade mötet.'
           else '' end) order by r.n), '[]')
    into punkter
    from jsonb_array_elements_text(m.dagordning) with ordinality as r (rubrik, n);
  select coalesce(jsonb_agg(distinct r.person_id), '[]') into narvarande
    from public.roller r
    left join public.motessvar s on s.mote_id = m.id and s.person_id = r.person_id
   where r.forening_id = m.forening_id
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date)
     and ((r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot') and coalesce(s.svar, 'kommer') = 'kommer')
          or (r.roll = 'suppleant' and s.svar = 'kommer'));
  select r.person_id into ordf from public.roller r
   where r.forening_id = m.forening_id and r.roll = 'ordforande'
     and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date) limit 1;
  insert into public.protokoll (forening_id, mote_id, innehall, skapad_av)
  values (m.forening_id, m.id, public.rensa_protokoll(m.forening_id, jsonb_strip_nulls(jsonb_build_object(
            'narvarande', narvarande, 'ordforande', ordf, 'sekreterare', jag, 'punkter', punkter, 'anmalda', anm))), jag)
  returning protokoll.id into pr;
  return pr;
end $$;
