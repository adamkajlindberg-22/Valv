-- Vyn med sista dagen att säga upp gjordes innan avtalen fick slag, kostnad, förlängning och uppsägningsdag.
-- En vy med a.* får inte med kolumner som kommer senare, så appen kunde inte sortera bort uppsagda avtal
-- och sidan Dokument och avtal gick inte att öppna. Kolumnerna skrivs ut, så att det syns vad vyn har.
create or replace view public.avtal_uppsagning with (security_invoker = true) as
  select a.id, a.forening_id, a.motpart, a.dokument_id, a.start, a.slut, a.uppsagningstid_manader, a.forlangs_automatiskt,
         (a.slut - make_interval(months => coalesce(a.uppsagningstid_manader, 0)))::date as sag_upp_senast,
         a.kategori, a.kostnad_per_ar, a.forlangning_manader, a.uppsagd
  from public.avtal a;
