// Vad man gör först när något händer i huset. Allmänna steg som gäller i de flesta hus, utan siffror eller namn:
// numren och platserna skriver styrelsen in själv. Den som är i fara ringer alltid 112.
export type Handelsetyp = 'vatten' | 'hiss' | 'el' | 'varme' | 'las' | 'forsakring' | 'sanering' | 'skadedjur' | 'brand' | 'nycklar' | 'annat'
export const TYPNAMN: Record<Handelsetyp, string> = {
  vatten: 'Vatten och avlopp', hiss: 'Hiss', el: 'El', varme: 'Värme', las: 'Lås och dörrar', forsakring: 'Försäkring', sanering: 'Sanering efter skada',
  skadedjur: 'Skadedjur', brand: 'Brandskydd', nycklar: 'Nycklar', annat: 'Annat',
}
export type Lage = { id: string; ikon: string; rubrik: string; steg: string[]; typer: Handelsetyp[]; jour?: boolean; ring?: { namn: string; tel: string }; sida?: { till: string; knapp: string } }
export const LAGEN: Lage[] = [
  { id: 'vatten', ikon: 'verktyg', rubrik: 'Vattenläcka', jour: true, typer: ['vatten', 'sanering', 'forsakring'], steg: [
    'Stäng av vattnet. Räcker inte kranen i lägenheten stänger ni huvudkranen.',
    'Håll er borta från el där det är blött. Bryt strömmen bara om du når elcentralen torrskodd.',
    'Ring jouren.',
    'Berätta för dem som bor under och bredvid.',
    'Fotografera skadan innan något flyttas eller kastas.',
    'Anmäl skadan till försäkringsbolaget så snart det går.',
  ] },
  { id: 'brand', ikon: 'varning', rubrik: 'Brand eller rök', ring: { namn: 'Ring 112', tel: '112' }, typer: ['brand', 'forsakring', 'sanering'], steg: [
    'Rädda den som är i fara, om du kan göra det utan att själv bli skadad.',
    'Varna dem som hotas av branden.',
    'Ring 112.',
    'Stäng dörren till rummet eller lägenheten där det brinner.',
    'Är det rök i trapphuset stannar man i sin lägenhet med stängd dörr. Gå aldrig ut i röken.',
    'Möt räddningstjänsten vid porten och visa vägen.',
  ] },
  { id: 'hiss', ikon: 'besiktning', rubrik: 'Någon sitter fast i hissen', typer: ['hiss'], steg: [
    'Prata med den som sitter fast och tala om att hjälp är på väg.',
    'Ring hissjouren. Numret står också i hissen.',
    'Ring 112 om någon mår dåligt.',
    'Försök aldrig öppna dörrarna eller flytta hissen själva.',
    'Sätt upp en lapp om att hissen är ur bruk tills den är kontrollerad.',
  ] },
  { id: 'el', ikon: 'sol', rubrik: 'Strömmen är borta', typer: ['el'], jour: true, steg: [
    'Titta om grannhusen har ström. Har de inte det gäller det elnätsbolaget, som berättar om avbrottet på sin webbplats eller i telefon.',
    'Är bara ert hus mörkt, titta på huvudsäkringarna och jordfelsbrytaren.',
    'Kontrollera att ingen sitter fast i hissen.',
    'Ring en elektriker eller jouren om säkringen går igen. Laga aldrig fast el själva.',
  ] },
  { id: 'inbrott', ikon: 'nyckel', rubrik: 'Inbrott eller skadegörelse', ring: { namn: 'Pågår det nu, ring 112', tel: '112' }, typer: ['las', 'forsakring'], steg: [
    'Pågår det just nu ringer du 112. Gå inte emellan.',
    'Är det redan över polisanmäler ni på 114 14 eller på polisens webbplats.',
    'Rör inget innan ni har fotograferat.',
    'Kontakta låsfirman om en dörr, ett lås eller en nyckel är borta eller trasig.',
    'Anmäl till försäkringsbolaget och berätta för de boende vad som har hänt.',
  ] },
  { id: 'betalning', ikon: 'faktura', rubrik: 'Pengar har gått till fel konto', typer: [], sida: { till: 'leverantorer', knapp: 'Spärra leverantören' }, steg: [
    'Ring föreningens bank direkt, på numret som står på bankens webbplats eller i avtalet. Be dem försöka stoppa eller återkalla betalningen.',
    'Spärra leverantören i Styrsam, så att ingen mer betalning går dit.',
    'Polisanmäl på 114 14. Skriv upp numret på anmälan.',
    'Spara fakturan, mejlen och kuverten som de är.',
    'Berätta för resten av styrelsen och för revisorn.',
  ] },
]
