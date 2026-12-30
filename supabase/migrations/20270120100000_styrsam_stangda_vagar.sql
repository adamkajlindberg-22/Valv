-- Tre funktioner från prototypen låg öppna för anrop trots att appen aldrig har använt dem. Alla tre går över gränsen mellan
-- föreningen och omvärlden: en delningslänk till föreningens ekonomi, läsningen av en sådan länk utan inloggning, och en
-- jämförelse av avtalspriser mellan föreningar. Inget av det står i integritetspolicyn, så ingen ska kunna anropa dem.
-- De finns kvar i databasen med sina tester. Den dag något av dem byggs i appen öppnas det i en ny migrering.
revoke execute on function public.skapa_profillank(uuid, text), public.hamta_profil(text), public.jamfor_avtal(uuid, text) from public, anon, authenticated;
