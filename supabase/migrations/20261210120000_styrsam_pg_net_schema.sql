-- Tillägget pg_net, som lämnar påminnelsemejlen till Brevo, hamnade i schemat public.
-- Supabase vill ha tillägg i schemat extensions. Tillägget går inte att flytta, så det tas bort
-- och läggs tillbaka på rätt plats. Det är nyss påslaget och har inget i kön.
-- Funktionerna ligger kvar i schemat net, så brev_skicka anropar dem som förut.
do $$
begin
  if exists (
    select 1
      from pg_extension e
      join pg_namespace n on n.oid = e.extnamespace
     where e.extname = 'pg_net' and n.nspname = 'public'
  ) and exists (select 1 from pg_namespace where nspname = 'extensions') then
    drop extension pg_net;
    create extension pg_net with schema extensions;
  end if;
end $$;
