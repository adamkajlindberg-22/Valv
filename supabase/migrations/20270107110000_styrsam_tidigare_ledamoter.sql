-- Den som har lämnat styrelsen ska stå kvar med namn på det som gjordes under uppdraget: attester, beslut, protokoll
-- och behörigheter som ännu inte är tillbaka. Regeln släppte bara igenom dem med pågående uppdrag, så revisorn såg
-- Okänd på förra årets attester. Den som själv har lämnat ser fortfarande ingenting, det avgör mina_foreningar().
-- E-post, telefon och inloggningssätt läser appen aldrig härifrån, så de går inte längre att hämta alls med en inloggning.
revoke select (epost, telefon, inloggningssatt) on public.personer from authenticated;
drop policy "läsa sig själv och sin styrelse" on public.personer;
create policy "läsa sig själv och sin styrelse" on public.personer for select to authenticated
  using (auth_user_id = (select auth.uid()) or exists (
    select 1 from public.roller r
    where r.person_id = personer.id
      and r.roll <> 'boende'
      and r.mandat_fran <= current_date
      and r.forening_id in (select public.mina_foreningar())));
