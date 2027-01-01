-- Platsen för ett möte får vara en länk till ett videomöte. En sådan är ofta längre än 200 tecken, och klipptes då av.
-- Nu får platsen vara tusen tecken, i mötet, stämman och protokollet.
do $$
declare f regprocedure; gammal text; ny text; n int := 0;
begin
  foreach f in array array[
    'public.planera_mote(uuid, uuid, date, time, text, jsonb, boolean)'::regprocedure,
    'public.planera_stamma(uuid, uuid, text, date, time, text, jsonb, integer, date, jsonb)'::regprocedure,
    'public.spara_protokoll(uuid, uuid, date, text, jsonb)'::regprocedure] loop
    gammal := pg_get_functiondef(f);
    ny := replace(replace(gammal, 'length(coalesce(p_plats, '''')) > 200', 'length(coalesce(p_plats, '''')) > 1000'),
                  'Platsen får vara högst 200 tecken', 'Platsen får vara högst 1000 tecken');
    if ny = gammal then raise exception 'Gränsen för platsen hittades inte i %', f; end if;
    execute ny;
    n := n + 1;
  end loop;
  raise notice '% funktioner tar emot en länk som plats', n;
end $$;
notify pgrst, 'reload schema';
