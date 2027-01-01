-- Två som arbetar samtidigt: den ena tar bort mötet och den andra trycker på en gammal bild av sidan. Då sa databasen
-- "Bara styrelsen skickar kallelsen" till någon som sitter i styrelsen. Nu frågar funktionerna först om raden finns kvar.
-- Rättigheterna är oförändrade: en rad som finns men hör till en annan förening får samma nej som förut.
do $mig$
declare
  x record; d text; ny text; vad text; n int := 0;
  mote constant text := 'Mötet finns inte kvar. Någon annan i styrelsen kan ha tagit bort det.';
  insp constant text := 'Inspelningen finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.';
  prot constant text := 'Protokollet finns inte kvar. Någon annan i styrelsen kan ha tagit bort utkastet.';
  fraga constant text := 'Frågan finns inte kvar. Någon annan i styrelsen kan ha avslutat den.';
  uppdr constant text := 'Uppdraget finns inte kvar. Någon annan kan ha ändrat det.';
begin
  for x in select * from (values
    ('protokoll_for_mote', mote), ('spara_anteckning', mote), ('starta_inspelning', mote), ('svara_mote', mote), ('lagg_till_handling', mote),
    ('anvand_protokollforslag', insp), ('avsluta_inspelning', insp), ('inspelningsdel_fel', insp), ('lagg_till_inspelningsdel', insp),
    ('spara_inspelningstext', insp), ('spara_motesdokument', insp), ('spara_protokollforslag', insp), ('ta_bort_inspelning', insp),
    ('koppla_underskrivet', prot), ('protokoll_klart', prot), ('ta_bort_protokollutkast', prot),
    ('avsluta_forslag', fraga), ('svara_forslag', fraga),
    ('avsluta_uppdrag', uppdr), ('byt_uppdrag', uppdr),
    ('forny_inbjudan', 'Inbjudan finns inte kvar. Den kan ha använts eller tagits bort.'),
    ('logga_handelse', 'Ärendet finns inte kvar.'),
    ('ny_anmarkning', 'Besiktningen finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.'),
    ('svara_revisorsfraga', 'Frågan finns inte kvar. Revisorn kan ha tagit tillbaka den.'),
    ('ta_tillbaka_revisorsfraga', 'Frågan finns inte kvar.'),
    ('ta_bort_avstamning', 'Kontoutdraget är redan borttaget.'),
    ('ta_bort_stamma', 'Stämman är redan borttagen.')) v(namn, text)
  loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.namn;
    if (length(d) - length(replace(d, 'if not found or ', ''))) / length('if not found or ') <> 1 then raise exception 'Regeln hittades inte en gång i %', x.namn; end if;
    execute replace(d, 'if not found or ', format('if not found then raise exception %L using errcode = ''PT409''; end if;%s  if ', x.text, E'\n'));
    n := n + 1;
  end loop;

  -- De här hämtar raden och rättigheten i samma fråga. Finns raden inte alls sägs det först.
  for x in select * from (values
    ('markera_kallelse', 'moten', 'p_mote', mote),
    ('stammans_kallelse', 'stammor', 'p_stamma', 'Stämman finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.'),
    ('ta_bort_besiktning', 'besiktningar', 'p_besiktning', 'Besiktningen är redan borttagen.'),
    ('anmarkning_atgardad', 'besiktningsanmarkningar', 'p_anmarkning', 'Anmärkningen finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.')) v(namn, tabell, arg, text)
  loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.namn;
    if d !~ x.arg then raise exception 'Argumentet % finns inte i %', x.arg, x.namn; end if;
    ny := regexp_replace(d, E'\\mbegin\\M', format(E'begin\n  if not exists (select 1 from public.%I r where r.id = %s) then raise exception %L using errcode = ''PT409''; end if;', x.tabell, x.arg, x.text));
    if ny = d then raise exception 'Början hittades inte i %', x.namn; end if;
    execute ny; n := n + 1;
  end loop;
  if n <> 31 then raise exception 'Fel antal: %', n; end if;

  -- Två som attesterar samtidigt: den som kommer sist får veta vad som har hänt med fakturan.
  select pg_get_functiondef('public.prova_attest'::regproc) into d;
  ny := replace(d, E'    raise exception ''Fakturan kan inte attesteras nu'' using errcode = ''42501'';', E'    raise exception ''%'', case f.status when ''attesterad'' then ''Fakturan är redan färdigattesterad.'' when ''avvisad'' then ''Fakturan har avvisats och ska inte betalas.''
      when ''sparrad'' then ''Fakturan är spärrad. Läs varför innan någon attesterar den.'' else ''Fakturan finns inte kvar.'' end using errcode = ''42501'';');
  if ny = d then raise exception 'Regeln hittades inte i prova_attest'; end if;
  execute ny;
end $mig$;
