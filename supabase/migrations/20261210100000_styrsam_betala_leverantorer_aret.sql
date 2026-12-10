-- Styrsam: det som saknades för föreningar som sköter sina fakturor själva.
--   1. Föreningen säger vem som betalar fakturorna: styrelsen själv eller förvaltaren.
--   2. Fakturan får OCR-nummer, och en attesterad faktura kan markeras som betald.
--   3. Styrelsen lägger in leverantörer den redan litar på. Bankgirot gäller först när en annan ledamot har godkänt det.
--   4. Årets uppgifter: återkommande saker som stämma och besiktningar, som bockas av och kommer tillbaka.

-- ---------------------------------------------------------------- 1. Vem betalar fakturorna
-- Tomt betyder att styrelsen inte har svarat än. Då frågar appen.
alter table public.foreningar add column betalar_sjalv boolean;
comment on column public.foreningar.betalar_sjalv is 'Sant om styrelsen betalar fakturorna i banken själv, falskt om förvaltaren gör det.';
grant update (betalar_sjalv) on public.foreningar to authenticated;

-- ---------------------------------------------------------------- 2. OCR-nummer och betalning
alter table public.fakturor
  add column ocr text check (ocr is null or (length(ocr) between 1 and 60 and ocr !~ '[[:cntrl:]]')),
  add column betald date,
  add column betald_av uuid references public.personer (id) on delete set null,
  add column betald_markerad timestamptz,
  add constraint fakturor_betald_efter_attest check (betald is null or status = 'attesterad');
create index fakturor_betald_av on public.fakturor (betald_av);
create index fakturor_obetalda on public.fakturor (forening_id, forfaller) where status = 'attesterad' and betald is null;

-- När någon har attesterat går inte heller OCR-numret att ändra.
create or replace function public.las_attesterad_faktura() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.attester a where a.faktura_id = old.id)
     and (new.forening_id, new.leverantor_id, new.fakturanummer, new.belopp, new.bankgiro, new.ocr)
         is distinct from (old.forening_id, old.leverantor_id, old.fakturanummer, old.belopp, old.bankgiro, old.ocr) then
    raise exception 'Fakturan är attesterad och kan inte ändras' using errcode = '42501';
  end if;
  return new;
end $$;

-- Samma funktion som förut, med OCR-numret sist. Den gamla appen anropar utan det och får då tomt.
drop function public.lagg_in_faktura(uuid, text, text, text, numeric, text, date, text);
create function public.lagg_in_faktura(p_forening uuid, p_leverantor text, p_orgnr text, p_fakturanummer text,
  p_belopp numeric, p_bankgiro text, p_forfaller date, p_underlag text, p_ocr text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_namn text := trim(coalesce(p_leverantor, ''));
  v_org text := nullif(trim(coalesce(p_orgnr, '')), '');
  v_nummer text := trim(coalesce(p_fakturanummer, ''));
  v_bg text := trim(coalesce(p_bankgiro, ''));
  v_ocr text := nullif(trim(coalesce(p_ocr, '')), '');
  lev uuid;
  ny uuid;
begin
  if p_forening is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen kan lägga in fakturor' using errcode = '42501';
  end if;
  if length(v_namn) < 2 or length(v_namn) > 200 then
    raise exception 'Skriv leverantörens namn' using errcode = '22023';
  end if;
  if v_org is not null and v_org !~ '^[0-9]{6}-[0-9]{4}$' then
    raise exception 'Skriv organisationsnumret med tio siffror, till exempel 556600-0001' using errcode = '22023';
  end if;
  if length(v_nummer) < 1 or length(v_nummer) > 60 then
    raise exception 'Skriv fakturanumret' using errcode = '22023';
  end if;
  if p_belopp is null or p_belopp <= 0 or p_belopp >= 100000000 then
    raise exception 'Skriv beloppet att betala' using errcode = '22023';
  end if;
  if v_bg !~ '^[0-9]{3,4}-[0-9]{4}$' then
    raise exception 'Skriv bankgirot med bindestreck, till exempel 5512-0937' using errcode = '22023';
  end if;
  if p_forfaller is null or p_forfaller < current_date - 365 or p_forfaller > current_date + 365 then
    raise exception 'Skriv dagen fakturan förfaller' using errcode = '22023';
  end if;
  if v_ocr is not null and (length(v_ocr) > 60 or v_ocr ~ '[[:cntrl:]]') then
    raise exception 'OCR-numret eller meddelandet får vara högst 60 tecken' using errcode = '22023';
  end if;
  if p_underlag is not null and (length(p_underlag) > 300 or p_underlag not like p_forening::text || '/%') then
    raise exception 'Bilden på fakturan hittades inte' using errcode = '22023';
  end if;

  -- Samma leverantör känns igen på organisationsnumret, annars på namnet.
  select l.id into lev from public.leverantorer l
   where l.forening_id = p_forening and v_org is not null and l.orgnr = v_org limit 1;
  if lev is null then
    select l.id into lev from public.leverantorer l
     where l.forening_id = p_forening and lower(l.namn) = lower(v_namn) and (v_org is null or l.orgnr is null)
     order by l.orgnr nulls last limit 1;
  end if;
  if lev is null then
    insert into public.leverantorer (forening_id, namn, orgnr) values (p_forening, v_namn, v_org) returning id into lev;
  end if;

  begin
    insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, underlag, inlagd_av, ocr)
    values (p_forening, lev, v_nummer, round(p_belopp, 2), v_bg, p_forfaller, p_underlag, public.min_person_id(), v_ocr)
    returning id into ny;
  exception when unique_violation then
    raise exception 'Fakturan % från % finns redan i Styrsam', v_nummer, v_namn using errcode = '23505';
  end;
  return ny;
end $$;
revoke execute on function public.lagg_in_faktura(uuid, text, text, text, numeric, text, date, text, text) from public, anon;
grant execute on function public.lagg_in_faktura(uuid, text, text, text, numeric, text, date, text, text) to authenticated;

-- Styrsam flyttar aldrig pengar. Den som har betalat i banken säger till här, så att alla ser att det är gjort.
-- Det fungerar också under respiten i läsläget, precis som attesten.
create function public.faktura_betald(p_faktura uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; jag uuid := public.min_person_id();
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or jag is null or f.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.status <> 'attesterad' then
    raise exception 'Fakturan är inte attesterad och ska inte betalas än' using errcode = '22023';
  end if;
  if f.betald is not null then
    raise exception 'Fakturan är redan markerad som betald' using errcode = '22023';
  end if;
  update public.fakturor
     set betald = (now() at time zone 'Europe/Stockholm')::date, betald_av = jag, betald_markerad = now()
   where id = p_faktura;
end $$;

-- Blev det fel kan samma person ta tillbaka det inom sju dagar. Båda stegen står i loggen.
create function public.faktura_inte_betald(p_faktura uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fakturor; jag uuid := public.min_person_id();
begin
  select * into f from public.fakturor where id = p_faktura for update;
  if not found or jag is null or f.forening_id not in (select public.mina_styrelser_med_respit()) then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  if f.betald is null then
    raise exception 'Fakturan är inte markerad som betald' using errcode = '22023';
  end if;
  if f.betald_av is distinct from jag or f.betald_markerad < now() - interval '7 days' then
    raise exception 'Bara den som markerade fakturan som betald kan ta tillbaka det, inom sju dagar' using errcode = '42501';
  end if;
  update public.fakturor set betald = null, betald_av = null, betald_markerad = null where id = p_faktura;
end $$;
revoke execute on function public.faktura_betald(uuid), public.faktura_inte_betald(uuid) from public, anon;
grant execute on function public.faktura_betald(uuid), public.faktura_inte_betald(uuid) to authenticated;

-- ---------------------------------------------------------------- 3. Leverantörer som styrelsen redan litar på
-- En ny förening har inga kända bankgiron, så varje första faktura spärras. Här lägger styrelsen in sina
-- vanliga leverantörer i förväg. Bankgirot gäller först när en annan ledamot har godkänt det, så att ingen
-- ensam kan lägga in ett eget konto som känt. Ett bankgiro som redan gäller ändras aldrig här, bara genom
-- en faktura och ett samtal till leverantören.
alter table public.leverantorer
  add column foreslaget_bankgiro text check (foreslaget_bankgiro is null or foreslaget_bankgiro ~ '^[0-9]{3,4}-[0-9]{4}$'),
  add column foreslaget_av uuid references public.personer (id) on delete set null,
  add column foreslaget_nar timestamptz;
create index leverantorer_foreslaget_av on public.leverantorer (foreslaget_av);

-- Den som får attestera får också godkänna ett bankgiro: ordinarie ledamöter, och suppleanter om styrelsen beslutat det.
create function public.far_attestera(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roller r join public.personer p on p.id = r.person_id
    where p.auth_user_id = auth.uid() and r.forening_id = f
      and (r.roll in ('ordforande', 'sekreterare', 'kassor', 'ledamot')
           or (r.roll = 'suppleant' and coalesce((select a.suppleanter_attesterar from public.attestordning a where a.forening_id = f), false)))
      and r.mandat_fran <= current_date and (r.mandat_till is null or r.mandat_till >= current_date))
$$;
revoke execute on function public.far_attestera(uuid) from public, anon;
grant execute on function public.far_attestera(uuid) to authenticated;

create function public.foresla_leverantor(p_forening uuid, p_namn text, p_orgnr text, p_bankgiro text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_namn text := trim(coalesce(p_namn, ''));
  v_org text := nullif(trim(coalesce(p_orgnr, '')), '');
  v_bg text := trim(coalesce(p_bankgiro, ''));
  jag uuid := public.min_person_id();
  l public.leverantorer;
begin
  if p_forening is null or jag is null or p_forening not in (select public.mina_styrelser()) then
    raise exception 'Bara styrelsen kan lägga in leverantörer' using errcode = '42501';
  end if;
  if length(v_namn) < 2 or length(v_namn) > 200 then
    raise exception 'Skriv leverantörens namn' using errcode = '22023';
  end if;
  if v_org is not null and v_org !~ '^[0-9]{6}-[0-9]{4}$' then
    raise exception 'Skriv organisationsnumret med tio siffror, till exempel 556600-0001' using errcode = '22023';
  end if;
  if v_bg !~ '^[0-9]{3,4}-[0-9]{4}$' then
    raise exception 'Skriv bankgirot med bindestreck, till exempel 5512-0937' using errcode = '22023';
  end if;

  select * into l from public.leverantorer x
   where x.forening_id = p_forening and v_org is not null and x.orgnr = v_org limit 1 for update;
  if l.id is null then
    select * into l from public.leverantorer x
     where x.forening_id = p_forening and lower(x.namn) = lower(v_namn) and (v_org is null or x.orgnr is null)
     order by x.orgnr nulls last limit 1 for update;
  end if;
  if l.id is null then
    insert into public.leverantorer (forening_id, namn, orgnr) values (p_forening, v_namn, v_org) returning * into l;
  elsif l.bankgiro = v_bg then
    raise exception '% finns redan med bankgiro %', l.namn, v_bg using errcode = '23505';
  elsif l.bankgiro is not null then
    raise exception '% har redan bankgiro %. Ett nytt bankgiro bekräftas när en faktura med det kommer in, efter ett samtal till leverantören.', l.namn, l.bankgiro using errcode = '42501';
  end if;
  update public.leverantorer
     set foreslaget_bankgiro = v_bg, foreslaget_av = jag, foreslaget_nar = now(), orgnr = coalesce(orgnr, v_org)
   where id = l.id;
  return l.id;
end $$;

create function public.godkann_leverantor(p_leverantor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer; jag uuid := public.min_person_id();
begin
  select * into l from public.leverantorer where id = p_leverantor for update;
  if not found or jag is null or l.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Leverantören finns inte' using errcode = '42501';
  end if;
  if l.foreslaget_bankgiro is null then
    raise exception 'Det finns inget bankgiro att godkänna' using errcode = '22023';
  end if;
  if l.bankgiro is not null then
    raise exception 'Leverantören har redan ett bankgiro' using errcode = '42501';
  end if;
  if not public.far_attestera(l.forening_id) then
    raise exception 'Bara ledamöter som får attestera kan godkänna ett bankgiro' using errcode = '42501';
  end if;
  if l.foreslaget_av is null then
    raise exception 'Det går inte att se vem som lade in bankgirot. Lägg in leverantören igen.' using errcode = '42501';
  end if;
  if l.foreslaget_av = jag then
    raise exception 'Du lade in leverantören själv. En annan ledamot godkänner bankgirot.' using errcode = '42501';
  end if;
  update public.leverantorer x
     set bankgiro = l.foreslaget_bankgiro,
         bankgiro_historik = x.bankgiro_historik || jsonb_build_array(jsonb_build_object(
           'bankgiro', l.foreslaget_bankgiro, 'fran', current_date, 'tidigare', null,
           'inlagt_av', l.foreslaget_av, 'kontrollerad_av', jag, 'satt', 'godkant_av_tva')),
         foreslaget_bankgiro = null, foreslaget_av = null, foreslaget_nar = null
   where x.id = l.id;
  -- Fakturor som spärrades för att leverantören var ny släpps om bankgirot är det godkända. De kräver två attester.
  update public.fakturor
     set status = 'att_attestera', sparr_skal = null, bankgiro_bekraftat_av = jag
   where forening_id = l.forening_id and leverantor_id = l.id and status = 'sparrad' and bankgiro = l.foreslaget_bankgiro;
  update public.fakturor
     set sparr_skal = format('Bankgirot %s skiljer sig från det kända %s. Ring numret i avtalet, inte numret på fakturan.', bankgiro, l.foreslaget_bankgiro)
   where forening_id = l.forening_id and leverantor_id = l.id and status = 'sparrad';
end $$;

-- Vem som helst i styrelsen kan ta bort ett förslag, också den som lade in det.
create function public.avvisa_leverantor(p_leverantor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leverantorer;
begin
  select * into l from public.leverantorer where id = p_leverantor for update;
  if not found or l.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Leverantören finns inte' using errcode = '42501';
  end if;
  if l.foreslaget_bankgiro is null then
    raise exception 'Det finns inget bankgiro att ta bort' using errcode = '22023';
  end if;
  update public.leverantorer set foreslaget_bankgiro = null, foreslaget_av = null, foreslaget_nar = null where id = l.id;
  -- En leverantör utan bankgiro och utan fakturor behövs inte i listan.
  if l.bankgiro is null and not exists (select 1 from public.fakturor f where f.leverantor_id = l.id) then
    begin
      delete from public.leverantorer where id = l.id;
    exception when foreign_key_violation then null;
    end;
  end if;
end $$;
revoke execute on function public.foresla_leverantor(uuid, text, text, text), public.godkann_leverantor(uuid), public.avvisa_leverantor(uuid) from public, anon;
grant execute on function public.foresla_leverantor(uuid, text, text, text), public.godkann_leverantor(uuid), public.avvisa_leverantor(uuid) to authenticated;

-- ---------------------------------------------------------------- 4. Årets uppgifter
-- Det som kommer tillbaka varje år, eller med några års mellanrum. När det är gjort flyttas dagen fram.
alter table public.arshjul
  drop constraint arshjul_typ_check,
  add constraint arshjul_typ_check check (typ in ('lag', 'mote', 'avtal', 'hus', 'ekonomi', 'ovrigt')),
  alter column typ set default 'ovrigt',
  add column senast_klar date,
  add column klar_av uuid references public.personer (id) on delete set null,
  add column avslutad boolean not null default false,
  add constraint arshjul_handelse_langd check (length(handelse) between 1 and 200);
-- Styrelsen skriver text, dag, hur ofta och vem som ansvarar. Avbockningen sätts bara av arshjul_klart.
revoke insert, update on public.arshjul from authenticated;
grant insert (forening_id, handelse, datum, upprepning, typ, ansvarig_person_id) on public.arshjul to authenticated;
grant update (handelse, datum, upprepning, typ, ansvarig_person_id) on public.arshjul to authenticated;
create index arshjul_klar_av on public.arshjul (klar_av);
create index arshjul_kommande on public.arshjul (forening_id, datum) where not avslutad;

-- Den som är ansvarig ska ha ett uppdrag i samma förening.
create function public.arshjul_prova() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.ansvarig_person_id is not null and not exists (
       select 1 from public.roller r where r.forening_id = new.forening_id and r.person_id = new.ansvarig_person_id) then
    raise exception 'Den ansvariga ska ha ett uppdrag i föreningen' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.arshjul_prova() from public, anon, authenticated;
create trigger arshjul_prova before insert or update of ansvarig_person_id, forening_id on public.arshjul
  for each row execute function public.arshjul_prova();

-- Klart: en uppgift som inte kommer tillbaka avslutas. En som kommer tillbaka får nästa dag och svaret är den dagen.
create function public.arshjul_klart(p_uppgift uuid) returns date
language plpgsql security definer set search_path = '' as $$
declare
  u public.arshjul; jag uuid := public.min_person_id();
  idag date := (now() at time zone 'Europe/Stockholm')::date;
  ar int; nasta date;
begin
  select * into u from public.arshjul where id = p_uppgift for update;
  if not found or jag is null or u.forening_id not in (select public.mina_styrelser()) then
    raise exception 'Uppgiften finns inte' using errcode = '42501';
  end if;
  if u.avslutad then
    raise exception 'Uppgiften är redan klar' using errcode = '22023';
  end if;
  ar := case u.upprepning when 'arligen' then 1 when 'vart_tredje_ar' then 3 when 'vart_sjatte_ar' then 6 when 'vart_tionde_ar' then 10 end;
  if ar is null then
    update public.arshjul set avslutad = true, senast_klar = idag, klar_av = jag where id = u.id;
    return null;
  end if;
  nasta := (u.datum + make_interval(years => ar))::date;
  while nasta <= idag loop
    nasta := (nasta + make_interval(years => ar))::date;
  end loop;
  update public.arshjul set datum = nasta, senast_klar = idag, klar_av = jag where id = u.id;
  return nasta;
end $$;
revoke execute on function public.arshjul_klart(uuid) from public, anon;
grant execute on function public.arshjul_klart(uuid) to authenticated;

-- Får leverantören sitt bankgiro på annat sätt, genom en faktura och ett samtal, faller förslaget bort.
create function public.leverantor_rensa_forslag() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.bankgiro is distinct from old.bankgiro then
    new.foreslaget_bankgiro := null; new.foreslaget_av := null; new.foreslaget_nar := null;
  end if;
  return new;
end $$;
revoke execute on function public.leverantor_rensa_forslag() from public, anon, authenticated;
create trigger leverantor_rensa_forslag before update of bankgiro on public.leverantorer
  for each row execute function public.leverantor_rensa_forslag();
