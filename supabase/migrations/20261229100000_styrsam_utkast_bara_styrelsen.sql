-- Ett protokoll som är ett utkast kan innehålla AI:ns förslag från ett inspelat möte.
-- Bara styrelsen läser utkastet. Revisorn, förvaltaren och valberedningen läser protokollet
-- först när sekreteraren har gjort det klart för justering.
drop policy "läsa" on public.protokoll;
create policy "läsa" on public.protokoll for select to authenticated using (
  forening_id in (select public.mina_styrelser())
  or (status <> 'utkast' and forening_id in (select public.mina_foreningar()))
);
