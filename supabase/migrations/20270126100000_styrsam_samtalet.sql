-- Samtalet till leverantören och bekräftelsen av bankgirot är ett enda steg.
-- Förut sparades samtalet först och bankgirot bekräftades sedan. Sa databasen nej till det andra steget stod det ändå i
-- loggen, och i kontrollrapporten, att bankgirot var bekräftat i telefon.
-- Körs med den inloggades egna rättigheter, precis som när stegen var två.
create function public.bekrafta_bankgiro(p_faktura uuid, p_nummer text, p_person text) returns void
language plpgsql set search_path = '' as $$
declare f public.fakturor; nummer text := btrim(coalesce(p_nummer, '')); person text := btrim(coalesce(p_person, ''));
begin
  if nummer = '' or person = '' then
    raise exception 'Skriv numret du ringde och vem du talade med' using errcode = '22023';
  end if;
  if length(nummer) > 100 or length(person) > 200 then
    raise exception 'Korta numret eller namnet' using errcode = '22023';
  end if;
  select * into f from public.fakturor where id = p_faktura;
  if not found then
    raise exception 'Fakturan finns inte' using errcode = '42501';
  end if;
  insert into public.leverantorskontroller (forening_id, leverantor_id, typ, resultat, detalj, kalla)
  values (f.forening_id, f.leverantor_id, 'ringd_pa_avtalets_nummer', 'stammer',
          format('Bankgiro %s bekräftat i telefon. Ringde %s och talade med %s.', f.bankgiro, nummer, person), 'ledamot');
  perform public.bekrafta_bankgiro(p_faktura);
end $$;
revoke all on function public.bekrafta_bankgiro(uuid, text, text) from public, anon;
grant execute on function public.bekrafta_bankgiro(uuid, text, text) to authenticated;
notify pgrst, 'reload schema';
