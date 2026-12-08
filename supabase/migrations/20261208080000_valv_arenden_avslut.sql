-- Valv: styrelsen avslutar medlemmarnas ärenden i den riktiga appen.
-- Databasen sätter själv när ett ärende avslutades och vem som gjorde det, så att tiden inte kan hittas på
-- och rensningen efter två år räknas från rätt dag. Det medlemmen skrev går inte att ändra i efterhand.

-- ---------------------------------------------------------------- 1. Avslut sätts av databasen
create or replace function public.stang_arende() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'klart' and old.status is distinct from 'klart' then
    new.avslutad := now();
    new.ansvarig_person_id := coalesce(new.ansvarig_person_id, public.min_person_id());
  elsif new.status <> 'klart' then
    new.avslutad := null;            -- öppnas ärendet igen räknas tiden om från nästa avslut
  else
    new.avslutad := old.avslutad;    -- ett avslutat ärende behåller sin dag
  end if;
  return new;
end $$;

create trigger arenden_stang before update on public.arenden
  for each row execute function public.stang_arende();
revoke execute on function public.stang_arende() from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. Medlemmens egna ord står kvar
-- Styrelsen kan ändra rubrik, ansvarig, kategori och status. Meddelandet, avsändaren, kanalen,
-- AI-förslaget och avslutsdagen skrivs bara när ärendet kommer in eller av servern.
revoke update on public.arenden from authenticated;
grant update (rubrik, beskrivning, ansvarig_person_id, status, kategori) on public.arenden to authenticated;
revoke insert on public.arenden from authenticated;
grant insert (forening_id, rubrik, beskrivning, ansvarig_person_id, status, kategori, kanal, medlem_id, meddelande, kalla)
  on public.arenden to authenticated;

-- ---------------------------------------------------------------- 3. Formuläret visar föreningens namn
-- Medlemmen ska se att meddelandet går till rätt förening. Namnet finns redan hos Bolagsverket,
-- och bara en verifierad förening med rätt nyckel svarar. Inget annat om föreningen lämnas ut.
create or replace function public.formular_forening(p_nyckel text) returns text
language sql stable security definer set search_path = '' as $$
  select namn from public.foreningar
  where p_nyckel is not null and length(p_nyckel) = 32 and formular_nyckel = p_nyckel and verifierad is not null
$$;
revoke execute on function public.formular_forening(text) from public;
grant execute on function public.formular_forening(text) to anon, authenticated;
