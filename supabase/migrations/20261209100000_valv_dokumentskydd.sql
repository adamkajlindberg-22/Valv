-- Valv: skydd för föreningens dokument.
--   1. Inget dokument raderas direkt. Det läggs i papperskorgen och kan läggas tillbaka.
--   2. Protokoll, stadgar och årsredovisningar sparas för gott. Ett som lades in av misstag
--      kan läggas i papperskorgen det första dygnet, men inte senare.
--   3. Att radera för gott ur papperskorgen kräver två olika personer i styrelsen.
--   4. Filen kan bara tas bort ur lagringen när dokumentet är raderat för gott.
--   5. Ett beslut kan peka på protokollet där det står.

-- ---------------------------------------------------------------- 1. papperskorgen
alter table public.dokument
  add column borttagen timestamptz,
  add column borttagen_av uuid references public.personer (id) on delete set null,
  add column radering_begard timestamptz,
  add column radering_begard_av uuid references public.personer (id) on delete set null;
create index dokument_borttagen_av on public.dokument (borttagen_av);
create index dokument_radering_begard_av on public.dokument (radering_begard_av);

create or replace function public.skyddad_typ(t text) returns boolean
language sql immutable set search_path = '' as $$
  select lower(coalesce(t, '')) in ('protokoll', 'stadgar', 'arsredovisning')
$$;

-- Det som sparas för gott kan bara läggas undan det första dygnet.
create or replace function public.far_kastas(t text, uppladdad timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select not public.skyddad_typ(t) or uppladdad > now() - interval '24 hours'
$$;

-- Rader tas bara bort genom funktionerna nedan, aldrig direkt.
revoke delete on public.dokument from authenticated;
drop policy if exists "styrelsen tar bort" on public.dokument;

-- Ett protokoll kan inte göras om till ett vanligt dokument och sedan kastas.
create or replace function public.dokument_skydd() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.skyddad_typ(old.typ) and not public.skyddad_typ(new.typ) and not public.far_kastas(old.typ, old.uppladdad) then
    raise exception 'Protokoll, stadgar och årsredovisningar kan inte byta typ efter det första dygnet' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.dokument_skydd() from public, anon, authenticated;
create trigger dokument_skydd before update on public.dokument for each row execute function public.dokument_skydd();

create or replace function public.kasta_dokument(p_dokument uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.dokument;
begin
  select * into d from public.dokument where id = p_dokument for update;
  if not found or d.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Dokumentet finns inte' using errcode = '42501';
  end if;
  if d.borttagen is not null then
    raise exception 'Dokumentet ligger redan i papperskorgen' using errcode = '23505';
  end if;
  if not public.far_kastas(d.typ, d.uppladdad) then
    raise exception 'Protokoll, stadgar och årsredovisningar sparas för gott. Bara ett som lades in av misstag kan läggas i papperskorgen, och bara det första dygnet.' using errcode = '42501';
  end if;
  update public.dokument
     set borttagen = now(), borttagen_av = public.min_person_id(), radering_begard = null, radering_begard_av = null
   where id = p_dokument;
end $$;

create or replace function public.aterstall_dokument(p_dokument uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.dokument;
begin
  select * into d from public.dokument where id = p_dokument for update;
  if not found or d.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Dokumentet finns inte' using errcode = '42501';
  end if;
  update public.dokument
     set borttagen = null, borttagen_av = null, radering_begard = null, radering_begard_av = null
   where id = p_dokument;
end $$;

-- Första personen ber om att radera, och svaret är 'begard'. En annan person säger ja, och svaret är
-- filens sökväg, som appen sedan tar bort ur lagringen. En begäran som är äldre än 30 dagar gäller inte längre.
create or replace function public.radera_dokument(p_dokument uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.dokument; jag uuid := public.min_person_id();
begin
  select * into d from public.dokument where id = p_dokument for update;
  if not found or d.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Dokumentet finns inte' using errcode = '42501';
  end if;
  if d.borttagen is null then
    raise exception 'Lägg dokumentet i papperskorgen först' using errcode = '22023';
  end if;
  if jag is null then
    raise exception 'Logga in igen' using errcode = '42501';
  end if;
  if d.radering_begard_av is null or d.radering_begard < now() - interval '30 days' then
    update public.dokument set radering_begard = now(), radering_begard_av = jag where id = p_dokument;
    return 'begard';
  end if;
  if d.radering_begard_av = jag then
    raise exception 'Du har redan bett om att radera dokumentet. En annan i styrelsen måste också säga ja.' using errcode = '42501';
  end if;
  delete from public.avtal where forening_id = d.forening_id and dokument_id = d.id;
  delete from public.dokument where id = d.id;
  return d.filvag;
end $$;

revoke execute on function public.kasta_dokument(uuid), public.aterstall_dokument(uuid), public.radera_dokument(uuid) from public, anon;
grant execute on function public.kasta_dokument(uuid), public.aterstall_dokument(uuid), public.radera_dokument(uuid) to authenticated;

-- ---------------------------------------------------------------- 4. filen följer raden
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists "valv ta bort" on storage.objects';
    execute $p$create policy "valv ta bort" on storage.objects for delete to authenticated
      using (bucket_id = 'dokument' and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser())
             and not exists (select 1 from public.fakturor f where f.underlag = name)
             and not exists (select 1 from public.dokument d where d.filvag = name))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- 5. beslutet och protokollet
alter table public.beslut
  add column dokument_id uuid,
  add constraint beslut_dokument foreign key (forening_id, dokument_id) references public.dokument (forening_id, id) on delete set null (dokument_id),
  add constraint beslut_paragraf_langd check (paragraf is null or length(paragraf) <= 20);
create index beslut_dokument on public.beslut (forening_id, dokument_id);
