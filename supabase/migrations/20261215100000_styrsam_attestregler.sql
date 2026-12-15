-- Styrelsen ändrar själv sina attestregler, men aldrig en person ensam.
-- En ordinarie ledamot föreslår en ny beloppsgräns (och om suppleanter får attestera) och anger beslutet i protokollet.
-- En annan ordinarie ledamot godkänner. Först då gäller de nya reglerna. Varje ändring sparas i historiken.

alter table public.attestordning
  add column foreslagen_grans numeric(14, 0) check (foreslagen_grans is null or foreslagen_grans between 0 and 10000000),
  add column foreslaget_suppleanter boolean,
  add column foreslaget_beslut text check (foreslaget_beslut is null or length(foreslaget_beslut) between 1 and 200),
  add column foreslaget_av uuid references public.personer (id) on delete set null,
  add column foreslaget_nar timestamptz,
  add column beslut text check (beslut is null or length(beslut) <= 200),
  add column historik jsonb not null default '[]'::jsonb;

comment on column public.attestordning.foreslagen_grans is 'Ny beloppsgräns som en ledamot har föreslagit och som väntar på en annan ledamots godkännande.';
comment on column public.attestordning.beslut is 'Var styrelsens beslut om gällande regler står, till exempel styrelsemöte och paragraf.';
comment on column public.attestordning.historik is 'Tidigare regler: gräns, suppleanter, beslut, vem som föreslog och vem som godkände.';

-- Den som är ordinarie ledamot i dag. Suppleanter ändrar inte reglerna, även om de får attestera.
create function public.ar_ordinarie(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roller r join public.personer p on p.id = r.person_id
    where p.auth_user_id = auth.uid() and r.forening_id = f
      and r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
      and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date))
$$;
revoke execute on function public.ar_ordinarie(uuid) from public, anon;
grant execute on function public.ar_ordinarie(uuid) to authenticated;

create function public.foresla_attestregler(p_forening uuid, p_grans numeric, p_suppleanter boolean, p_beslut text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  jag uuid := public.min_person_id();
  v_beslut text := trim(coalesce(p_beslut, ''));
  a public.attestordning;
begin
  if jag is null or not public.ar_ordinarie(p_forening) then
    raise exception 'Bara en ordinarie ledamot kan föreslå nya attestregler' using errcode = '42501';
  end if;
  if not public.far_skriva(p_forening) then
    raise exception 'Styrsam är i läsläge. Attestreglerna kan inte ändras nu.' using errcode = '42501';
  end if;
  if p_grans is null or p_grans < 0 or p_grans > 10000000 or p_grans <> round(p_grans) then
    raise exception 'Skriv gränsen i hela kronor, högst 10 000 000' using errcode = '22023';
  end if;
  if v_beslut = '' or length(v_beslut) > 200 then
    raise exception 'Skriv var beslutet står, till exempel styrelsemöte och paragraf' using errcode = '22023';
  end if;
  insert into public.attestordning (forening_id) values (p_forening) on conflict (forening_id) do nothing;
  select * into a from public.attestordning where forening_id = p_forening for update;
  if a.grans = p_grans and a.suppleanter_attesterar = coalesce(p_suppleanter, false) then
    raise exception 'Reglerna är redan sådana' using errcode = '22023';
  end if;
  update public.attestordning
     set foreslagen_grans = p_grans, foreslaget_suppleanter = coalesce(p_suppleanter, false),
         foreslaget_beslut = v_beslut, foreslaget_av = jag, foreslaget_nar = now()
   where forening_id = p_forening;
end $$;

create function public.godkann_attestregler(p_forening uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare jag uuid := public.min_person_id(); a public.attestordning;
begin
  if jag is null or not public.ar_ordinarie(p_forening) then
    raise exception 'Bara en ordinarie ledamot kan godkänna nya attestregler' using errcode = '42501';
  end if;
  if not public.far_skriva(p_forening) then
    raise exception 'Styrsam är i läsläge. Attestreglerna kan inte ändras nu.' using errcode = '42501';
  end if;
  select * into a from public.attestordning where forening_id = p_forening for update;
  if a.foreslagen_grans is null then
    raise exception 'Det finns inga nya attestregler att godkänna' using errcode = '22023';
  end if;
  if a.foreslaget_av is null then
    raise exception 'Det går inte att se vem som föreslog reglerna. Föreslå dem igen.' using errcode = '42501';
  end if;
  if a.foreslaget_av = jag then
    raise exception 'Du föreslog reglerna själv. En annan ledamot godkänner dem.' using errcode = '42501';
  end if;
  if a.foreslaget_nar < now() - interval '30 days' then
    raise exception 'Förslaget är äldre än 30 dagar. Föreslå reglerna igen.' using errcode = '42501';
  end if;
  update public.attestordning x
     set historik = x.historik || jsonb_build_array(jsonb_build_object(
           'grans', x.grans, 'suppleanter', x.suppleanter_attesterar, 'beslut', x.beslut, 'beslutad', x.beslutad,
           'till', current_date, 'ny_grans', a.foreslagen_grans, 'nya_suppleanter', a.foreslaget_suppleanter,
           'foreslaget_av', a.foreslaget_av, 'godkant_av', jag)),
         grans = a.foreslagen_grans, suppleanter_attesterar = a.foreslaget_suppleanter,
         beslut = a.foreslaget_beslut, beslutad = current_date,
         foreslagen_grans = null, foreslaget_suppleanter = null, foreslaget_beslut = null, foreslaget_av = null, foreslaget_nar = null
   where x.forening_id = p_forening;
end $$;

-- Vem som helst i styrelsen kan ta bort ett förslag, också den som lade det.
create function public.avvisa_attestregler(p_forening uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_forening not in (select public.mina_styrelser()) then
    raise exception 'Föreningen finns inte' using errcode = '42501';
  end if;
  update public.attestordning
     set foreslagen_grans = null, foreslaget_suppleanter = null, foreslaget_beslut = null, foreslaget_av = null, foreslaget_nar = null
   where forening_id = p_forening and foreslagen_grans is not null;
  if not found then
    raise exception 'Det finns inget förslag att ta bort' using errcode = '22023';
  end if;
end $$;

revoke execute on function public.foresla_attestregler(uuid, numeric, boolean, text), public.godkann_attestregler(uuid), public.avvisa_attestregler(uuid) from public, anon;
grant execute on function public.foresla_attestregler(uuid, numeric, boolean, text), public.godkann_attestregler(uuid), public.avvisa_attestregler(uuid) to authenticated;
