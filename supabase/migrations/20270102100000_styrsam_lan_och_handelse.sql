-- Styrsam: Föreningens lån och Om något händer.
-- 1. Lånen får amortering och en anteckning, och föreningens yta sparas så att skulden per kvadratmeter går att räkna ut.
-- 2. Om något händer: vem man ringer och var saker sitter i huset, till exempel huvudkranen för vattnet.
--    Styrelsen väljer rad för rad vad de boende också får se på sidan Från styrelsen.

-- ---------------------------------------------------------------- 1. Lånen
alter table public.lan
  add column amortering numeric(14, 0) check (amortering is null or amortering >= 0),
  add column anteckning text check (anteckning is null or length(anteckning) <= 500),
  add constraint lan_namn check (length(btrim(namn)) between 1 and 80),
  add constraint lan_kreditgivare check (kreditgivare is null or length(kreditgivare) <= 80),
  add constraint lan_bunden_till check (bunden_till is null or bunden_till between date '2000-01-01' and date '2100-01-01');
comment on column public.lan.amortering is 'Amortering i kronor per år. Null betyder att det inte är angivet.';

alter table public.foreningar add column boarea numeric(10, 1) check (boarea is null or boarea between 10 and 1000000);
comment on column public.foreningar.boarea is 'Yta upplåten med bostadsrätt, i kvadratmeter. Används för skulden per kvadratmeter.';

-- Samma radnivåskydd som för jourens nummer: bara ordinarie ledamöter ändrar uppgifter om föreningen.
grant update (boarea) on public.foreningar to authenticated;

-- ---------------------------------------------------------------- 2. Om något händer
create table public.handelseuppgifter (
  id uuid primary key default gen_random_uuid(),
  forening_id uuid not null references public.foreningar (id) on delete cascade,
  -- ring: någon man ringer. plats: var något sitter i huset.
  slag text not null check (slag in ('ring', 'plats')),
  typ text not null check (typ in ('vatten', 'hiss', 'el', 'varme', 'las', 'forsakring', 'sanering', 'skadedjur', 'brand', 'nycklar', 'annat')),
  rubrik text not null check (length(btrim(rubrik)) between 1 and 80),
  telefon text check (telefon is null or telefon ~ '^[0-9 +()-]{3,20}$'),
  text text check (text is null or length(text) <= 400),
  for_boende boolean not null default false,
  skapad timestamptz not null default now(),
  andrad timestamptz not null default now(),
  check (slag <> 'ring' or telefon is not null),
  check (slag <> 'plats' or length(btrim(coalesce(text, ''))) > 0),
  -- Var nycklarna finns visas aldrig för andra än dem som har en roll i föreningen.
  check (not for_boende or typ <> 'nycklar')
);
create index handelseuppgifter_forening on public.handelseuppgifter (forening_id);
alter table public.handelseuppgifter enable row level security;
create policy "läsa" on public.handelseuppgifter for select to authenticated using (forening_id in (select public.mina_foreningar()));
create policy "styrelsen skapar" on public.handelseuppgifter for insert to authenticated with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen ändrar" on public.handelseuppgifter for update to authenticated
  using (forening_id in (select public.mina_styrelser())) with check (forening_id in (select public.mina_styrelser()));
create policy "styrelsen tar bort" on public.handelseuppgifter for delete to authenticated using (forening_id in (select public.mina_styrelser()));
revoke all on public.handelseuppgifter from public, anon, authenticated;
grant select, delete on public.handelseuppgifter to authenticated;
grant insert (forening_id, slag, typ, rubrik, telefon, text, for_boende) on public.handelseuppgifter to authenticated;
grant update (slag, typ, rubrik, telefon, text, for_boende, andrad) on public.handelseuppgifter to authenticated;
create trigger handelseuppgifter_logg after insert or update or delete on public.handelseuppgifter
  for each row execute function public.logga();

-- Sextio rader räcker för en stor förening och hindrar att listan fylls av misstag.
create function public.hogst_sextio_handelseuppgifter() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.handelseuppgifter h where h.forening_id = new.forening_id) >= 60 then
    raise exception 'Det finns redan 60 rader. Ta bort någon först.' using errcode = '54000';
  end if;
  return new;
end $$;
revoke execute on function public.hogst_sextio_handelseuppgifter() from public, anon, authenticated;
create trigger handelseuppgifter_tak before insert on public.handelseuppgifter
  for each row execute function public.hogst_sextio_handelseuppgifter();

-- Sidan för de boende får med det som styrelsen har valt att visa.
create or replace function public.boendesidan(p_nyckel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare fo public.foreningar;
begin
  fo := public.boendeforening(p_nyckel);
  return jsonb_build_object(
    'forening', fo.namn,
    'samfallighet', fo.typ = 'samfallighet',
    'jour', fo.jour_telefon,
    'nyheter', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'rubrik', x.rubrik, 'text', x.text, 'publicerad', x.publicerad, 'andrad', x.andrad)
                                          order by x.publicerad desc)
                         from (select * from public.nyheter n
                               where n.forening_id = fo.id and (n.visas_till is null or n.visas_till >= (now() at time zone 'Europe/Stockholm')::date)
                               order by n.publicerad desc limit 30) x), '[]'::jsonb),
    'dokument', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'titel', x.titel, 'typ', x.typ, 'datum', x.datum, 'filvag', x.filvag)
                                           order by x.typ, coalesce(x.datum, x.uppladdad::date) desc)
                          from (select * from public.dokument d
                                where d.forening_id = fo.id and d.for_boende and d.borttagen is null
                                order by coalesce(d.datum, d.uppladdad::date) desc limit 60) x), '[]'::jsonb),
    'handelse', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'slag', h.slag, 'typ', h.typ, 'rubrik', h.rubrik, 'telefon', h.telefon, 'text', h.text)
                                           order by h.slag desc, h.skapad)
                          from public.handelseuppgifter h where h.forening_id = fo.id and h.for_boende), '[]'::jsonb)
  );
end $$;
