-- Valv: priset anges exklusive moms, eftersom Valv säljs till föreningar och inte till privatpersoner.
-- Moms (25 procent) läggs till på fakturan. Samma tabell finns i src/pris.ts, och testet i rls_test.sql jämför dem.
create or replace function public.pris_per_ar(p_typ text, p_hushall int) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when p_typ = 'samfallighet' or p_hushall <= 15 then 1500
    when p_hushall <= 40 then 3500
    when p_hushall <= 120 then 7000
    else 12000
  end::numeric
$$;

comment on column public.abonnemang.pris_per_ar is 'Pris per år exklusive moms, så som det gällde vid beställningen.';
comment on column public.abonnemang.faktura_belopp is 'Fakturans belopp att betala, inklusive moms.';

-- Beställningar som redan gjorts med det gamla priset inklusive moms räknas om till samma belopp utan moms.
update public.abonnemang set pris_per_ar = round(pris_per_ar / 1.25) where pris_per_ar in (1900, 4400, 8800, 15000);
