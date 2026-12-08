-- Valv: det Supabases egen säkerhets- och prestandagranskning hittade när databasen lades upp.

-- ---------------------------------------------------------------- 1. Ingen inloggad kan tömma en tabell
-- Supabase ger inloggade alla rättigheter på nya tabeller. TRUNCATE går förbi radnivåskyddet och
-- tömmer tabellen för alla föreningar, så den tas bort. REFERENCES och TRIGGER behövs inte heller.
do $$
declare t text;
begin
  for t in select c.relname from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'p') loop
    execute format('revoke truncate, references, trigger on public.%I from anon, authenticated', t);
  end loop;
end $$;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

-- Vyerna räknas fram ur andra tabeller och ska bara läsas.
revoke insert, update, delete on public.nyckeltal, public.avtal_uppsagning from authenticated;

-- ---------------------------------------------------------------- 2. Triggerfunktioner kan inte anropas direkt
revoke execute on function public.logga(), public.skydda_sista_ordforande(), public.las_justerat(),
  public.las_medlemsbeslut(), public.las_attesterad_faktura(), public.ta_emot_offert()
  from public, anon, authenticated;

-- ---------------------------------------------------------------- 3. Snabbare regler för den egna profilen
-- auth.uid() räknas fram en gång per fråga i stället för en gång per rad.
drop policy "skapa egen profil" on public.personer;
create policy "skapa egen profil" on public.personer for insert to authenticated
  with check (auth_user_id = (select auth.uid()));
drop policy "ändra egen profil" on public.personer;
create policy "ändra egen profil" on public.personer for update to authenticated
  using (auth_user_id = (select auth.uid())) with check (auth_user_id = (select auth.uid()));

-- ---------------------------------------------------------------- 4. Index för främmande nycklar
-- Gör att radering av en förening eller en person inte behöver läsa hela tabeller.
create index arenden_ansvarig on public.arenden (ansvarig_person_id);
create index arenden_medlem on public.arenden (forening_id, medlem_id);
create index arshjul_ansvarig on public.arshjul (ansvarig_person_id);
create index attester_faktura on public.attester (forening_id, faktura_id);
create index attester_person on public.attester (person_id);
create index avtal_dokument on public.avtal (forening_id, dokument_id);
create index beslut_ansvarig on public.beslut (ansvarig_person_id);
create index fakturor_bekraftat_av on public.fakturor (bankgiro_bekraftat_av);
create index fakturor_leverantor on public.fakturor (forening_id, leverantor_id);
create index foreningar_skapad_av on public.foreningar (skapad_av);
create index fullmakter_medlem on public.fullmakter (forening_id, medlem_id);
create index fullmakter_stamma on public.fullmakter (forening_id, stamma_id);
create index inbjudningar_forening on public.inbjudningar (forening_id);
create index inbjudningar_inbjuden_av on public.inbjudningar (inbjuden_av);
create index leverantorskontroller_forening_lev on public.leverantorskontroller (forening_id, leverantor_id);
create index motioner_medlem on public.motioner (forening_id, medlem_id);
create index motioner_forening_stamma on public.motioner (forening_id, stamma_id);
create index offerter_forening_forfragan on public.offerter (forening_id, forfragan_id);
create index omrostningar_stamma on public.omrostningar (forening_id, stamma_id);
create index overlatelser_saljare on public.overlatelser (forening_id, saljare_medlem_id);
create index pantsattningar_medlem on public.pantsattningar (forening_id, medlem_id);
create index profil_delningar_skapad_av on public.profil_delningar (skapad_av);
create index profil_visningar_delning on public.profil_visningar (delning_id);
create index roster_forening_omrostning on public.roster (forening_id, omrostning_id);
create index roster_medlem on public.roster (forening_id, medlem_id);
create index stammor_mote on public.stammor (forening_id, mote_id);
create index utskick_skickat_av on public.utskick (skickat_av);
