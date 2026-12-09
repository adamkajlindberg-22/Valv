-- Valv: rättelser efter granskningen av dokument, fakturor för hand och svar till medlemmar.
--   1. Den som lade in en faktura kan inte heller häva spärren på ett nytt bankgiro.
--   2. Vem som laddade upp ett dokument, och när, sätts av databasen och kan inte skrivas över.
--   3. Ett svar till en medlem skrivs inte över. Det som står är det som gick ut.
--   4. Sökvägar till filer får inte innehålla "..", så att ingen kan peka ut en annan förenings mapp.
--   5. Bilden av en faktura kan inte tas bort så länge fakturan finns.
--   6. Ett dokument och dess avtal sparas tillsammans eller inte alls.

-- ---------------------------------------------------------------- 1. spärren hävs av någon annan
create or replace function public.bekrafta_bankgiro(p_faktura uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; jag uuid := public.min_person_id();
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or f.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status <> 'sparrad' then
    raise exception 'Fakturan är inte spärrad' using errcode = '22023';
  end if;
  if f.inlagd_av is not null and f.inlagd_av = jag then
    raise exception 'Du lade in fakturan själv. En annan ledamot ringer och bekräftar bankgirot.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.leverantorskontroller k
                 where k.forening_id = f.forening_id and k.leverantor_id = f.leverantor_id
                   and k.typ = 'ringd_pa_avtalets_nummer' and k.resultat = 'stammer' and k.kontrollerad >= f.inkom and k.kontrollerad <= now()) then
    raise exception 'Ring leverantören på avtalets nummer och spara samtalet innan bankgirot bekräftas' using errcode = '42501';
  end if;
  update public.leverantorer l
     set bankgiro = f.bankgiro,
         bankgiro_historik = l.bankgiro_historik || jsonb_build_array(jsonb_build_object(
           'bankgiro', f.bankgiro, 'fran', current_date, 'tidigare', l.bankgiro, 'kontrollerad_av', jag))
   where l.forening_id = f.forening_id and l.id = f.leverantor_id;
  update public.fakturor set status = 'att_attestera', sparr_skal = null, bankgiro_bekraftat_av = jag where id = p_faktura;
end $$;

-- ---------------------------------------------------------------- 2. dokumentens kolumner
revoke insert, update on public.dokument from authenticated;
grant insert (forening_id, filvag, typ, titel, datum, utdrag) on public.dokument to authenticated;
grant update (typ, titel, datum, utdrag) on public.dokument to authenticated;

-- ---------------------------------------------------------------- 3. svaret står kvar
create or replace function public.svara_arende(p_arende uuid, p_svar text, p_via text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.arenden;
begin
  select * into a from public.arenden where id = p_arende for update;
  if not found or a.forening_id not in (select public.mina_styrelser()) then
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
         status = case when status = 'nytt' then 'pagar' else status end
   where id = p_arende;
end $$;
revoke execute on function public.svara_arende(uuid, text, text) from public, anon;
grant execute on function public.svara_arende(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------- 4. inga ".." i sökvägar
alter table public.dokument
  add constraint dokument_rak_vag check (filvag !~ '(^|/)\.\.(/|$)' and filvag !~ '\\');
alter table public.fakturor
  add constraint fakturor_underlag_rak_vag check (underlag is null or (underlag !~ '(^|/)\.\.(/|$)' and underlag !~ '\\'));

-- ---------------------------------------------------------------- 4 och 5. lagringens regler
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists "valv ladda upp" on storage.objects';
    execute 'drop policy if exists "valv ta bort" on storage.objects';
    execute $p$create policy "valv ladda upp" on storage.objects for insert to authenticated
      with check (bucket_id = 'dokument' and name !~ '(^|/)\.\.(/|$)' and name !~ '\\'
                  and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser()))$p$;
    execute $p$create policy "valv ta bort" on storage.objects for delete to authenticated
      using (bucket_id = 'dokument' and (storage.foldername(name))[1]::uuid in (select public.mina_styrelser())
             and not exists (select 1 from public.fakturor f where f.underlag = name))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- 6. dokument och avtal i ett steg
-- Körs med den inloggades rättigheter, så radnivåskyddet och läsläget gäller som vanligt.
create or replace function public.spara_dokument(
  p_forening uuid, p_filvag text, p_typ text, p_titel text, p_datum date,
  p_motpart text default null, p_slut date default null, p_uppsagningstid int default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare d uuid;
begin
  insert into public.dokument (forening_id, filvag, typ, titel, datum)
  values (p_forening, p_filvag, p_typ, trim(p_titel), p_datum)
  returning id into d;
  if p_motpart is not null then
    insert into public.avtal (forening_id, motpart, dokument_id, slut, uppsagningstid_manader)
    values (p_forening, trim(p_motpart), d, p_slut, p_uppsagningstid);
  end if;
  return d;
end $$;
revoke execute on function public.spara_dokument(uuid, text, text, text, date, text, date, int) from public, anon;
grant execute on function public.spara_dokument(uuid, text, text, text, date, text, date, int) to authenticated;
