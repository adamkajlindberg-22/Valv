-- Valv: avtalskollen och anonyma jämförelser mellan föreningar.
-- Föreningar som vill kan dela vad deras avtal kostar. Ingen ser en enskild förening,
-- bara spridningen när minst fem andra föreningar finns med, och bara den som själv delar.

alter table public.avtal
  add column kategori text check (kategori in ('stadning', 'hiss', 'forsakring', 'el', 'fjarrvarme', 'sophamtning',
                                               'snorojning', 'forvaltning', 'bredband', 'ovrigt')),
  add column kostnad_per_ar numeric(14, 0) check (kostnad_per_ar >= 0),
  add column forlangning_manader integer check (forlangning_manader between 0 and 120),
  add column uppsagd date;                         -- dagen uppsägningen skickades
create index avtal_kategori on public.avtal (kategori) where kostnad_per_ar is not null and uppsagd is null;

-- Styrelsen väljer själv. Avstängt tills någon slår på det.
alter table public.foreningar add column delar_jamforelser boolean not null default false;
grant update (delar_jamforelser) on public.foreningar to authenticated;

-- Spridningen av kostnaden per kvadratmeter boarea för en sorts avtal.
-- Kvartiler i stället för lägsta och högsta, så att ingen enskild förenings pris visas.
create or replace function public.jamfor_avtal(p_forening uuid, p_kategori text)
returns table (andra_foreningar integer, kvartil_1 numeric, median numeric, kvartil_3 numeric, egen numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  delar boolean;
begin
  if not public.har_roll(p_forening) then
    raise exception 'Du har ingen roll i föreningen' using errcode = '42501';
  end if;
  select f.delar_jamforelser into delar from public.foreningar f where f.id = p_forening;
  if not delar then
    raise exception 'Föreningen delar inte sina priser. Slå på jämförelser för att se andras' using errcode = 'VA001';
  end if;

  return query
  with per_kvm as (
    select a.forening_id, sum(a.kostnad_per_ar) / max(b.boarea) as kr
    from public.avtal a
    join public.foreningar f on f.id = a.forening_id
    join lateral (
      select s.boarea_bostadsratt as boarea from public.arsbokslut s
      where s.forening_id = a.forening_id order by s.ar desc limit 1
    ) b on true
    where a.kategori = p_kategori
      and a.kostnad_per_ar is not null
      and a.uppsagd is null
      and (a.slut is null or a.slut >= current_date)
      and f.verifierad is not null
      and f.delar_jamforelser
    group by a.forening_id
  ),
  andra as (select kr from per_kvm where forening_id <> p_forening),
  n as (select count(*)::integer as antal from andra)
  select
    n.antal,
    case when n.antal >= 5 then round((select percentile_cont(0.25) within group (order by kr) from andra)::numeric, 0) end,
    case when n.antal >= 5 then round((select percentile_cont(0.5) within group (order by kr) from andra)::numeric, 0) end,
    case when n.antal >= 5 then round((select percentile_cont(0.75) within group (order by kr) from andra)::numeric, 0) end,
    (select round(kr, 0) from per_kvm where forening_id = p_forening)
  from n;
end $$;

revoke execute on function public.jamfor_avtal(uuid, text) from public, anon;
grant execute on function public.jamfor_avtal(uuid, text) to authenticated;
