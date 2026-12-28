import { OMRADEN } from './omraden'

// Alla sidor i menyn, och vilka roller som brukar använda dem. Ligger för sig, så att sidomenyn på en dator kan visas
// innan sidorna är hämtade.
export const ALLA = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant', 'revisor']
export type Rad = { till: string; ikon: string; titel: string; text: string; roller: string[]; baraBrf?: boolean }
export const MENY: { id: string; rubrik: string; rader: Rad[] }[] = [
  { id: 'm-moten', rubrik: OMRADEN.moten.namn, rader: [
    { till: 'moten', ikon: 'moten', titel: 'Styrelsemöten', text: 'Nästa möte, kallelsen, underlaget och inspelningen.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'] },
    { till: 'protokoll', ikon: 'dokument', titel: 'Protokoll', text: 'Skriv protokollet själv, eller utgå från förslaget från ett inspelat möte.', roller: ALLA },
    { till: 'beslut', ikon: 'klocka', titel: 'Beslut att följa upp', text: 'Vem som gör vad, och när.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'] },
    { till: 'forslag', ikon: 'rost', titel: 'Beslut mellan möten', text: 'En fråga som inte kan vänta till nästa möte.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot'] },
    { till: 'stamma', ikon: 'rostkort', titel: 'Stämman', text: 'Dagen, fristerna, kallelsen och motionerna.', roller: ALLA },
  ] },
  { id: 'm-pengar', rubrik: OMRADEN.pengar.namn, rader: [
    { till: 'budget', ikon: 'budget', titel: 'Budget och årsavgift', text: 'Räcker avgiften? Prova en annan, och följ hur året går.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'lan', ikon: 'lan', titel: 'Föreningens lån', text: 'Vad ni är skyldiga, räntan och när den ska bindas om.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'offerter', ikon: 'offerter', titel: 'Jämför offerter', text: 'Från förfrågan till valet, med priserna sida vid sida.', roller: ['ordforande', 'kassor', 'ledamot', 'revisor'] },
    { till: 'leverantorer', ikon: 'telefon', titel: 'Leverantörer', text: 'De styrelsen litar på, och deras bankgiron.', roller: ['ordforande', 'kassor', 'ledamot', 'revisor'] },
  ] },
  { id: 'm-huset', rubrik: OMRADEN.huset.namn, rader: [
    { till: 'kommande', ikon: 'kalender', titel: 'Kommande', text: 'Allt som har ett datum, på ett ställe och i din kalender.', roller: ALLA },
    { till: 'handelse', ikon: 'varning', titel: 'Om något händer', text: 'Vattenläcka, brand eller hisstopp: vem man ringer och var kranen sitter.', roller: ALLA },
    { till: 'dokument', ikon: 'mapp', titel: 'Dokument och avtal', text: 'Stadgar, försäkring, avtal och uppsägningstider.', roller: ALLA },
    { till: 'aret', ikon: 'hjul', titel: 'Årets uppgifter', text: 'Det som kommer tillbaka varje år.', roller: ['ordforande', 'sekreterare', 'kassor'] },
    { till: 'underhall', ikon: 'verktyg', titel: 'Underhållsplan', text: 'Större arbeten i huset, år för år.', roller: ['ordforande', 'kassor', 'ledamot'] },
    { till: 'besiktningar', ikon: 'besiktning', titel: 'Besiktningar', text: 'Ventilation, hiss, brandskydd och annat.', roller: ['ordforande', 'ledamot'] },
  ] },
  { id: 'm-kontroll', rubrik: OMRADEN.kontroll.namn, rader: [
    { till: 'avstamning', ikon: 'ekonomi', titel: 'Stäm av mot banken', text: 'Jämför kontoutdraget med attesterna.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'kontroll', ikon: 'sigill', titel: 'Kontrollrapport', text: 'Till revisorn och stämman.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'revisorsfragor', ikon: 'undran', titel: 'Revisorns frågor', text: 'Frågor om en faktura eller ett beslut, och svaren.', roller: ['ordforande', 'kassor', 'revisor'] },
    { till: 'forvaltning', ikon: 'bok', titel: 'Underlag till förvaltningsberättelsen', text: 'Året sammanställt till årsredovisningen.', roller: ['kassor', 'revisor'] },
    { till: 'rutin', ikon: 'varning', titel: 'Rutin mot bedrägerier', text: 'Så hanterar styrelsen fakturor och bankgiron.', roller: ['revisor'] },
    { till: 'jav', ikon: 'koppling', titel: 'Jävsdeklaration', text: 'Kopplingar till leverantörer, en gång om året.', roller: [] },
    { till: 'behorigheter', ikon: 'nyckel', titel: 'Behörigheter', text: 'Bank, kort, nycklar och firmateckning.', roller: ['ordforande', 'kassor', 'revisor'] },
  ] },
  { id: 'm-du', rubrik: OMRADEN.du.namn, rader: [
    { till: 'styrelsen', ikon: 'medlemmar', titel: 'Styrelsen', text: 'Vilka som sitter, och att bjuda in nya.', roller: ['ordforande', 'sekreterare', 'revisor'] },
    { till: 'ansokningar', ikon: 'dorr', titel: 'Ansökningar', text: 'Andrahand, ombyggnad och nya medlemmar, från ansökan till besked.', roller: ['ordforande', 'sekreterare', 'ledamot', 'suppleant'], baraBrf: true },
    { till: 'platser', ikon: 'parkering', titel: 'Platser och kö', text: 'P-platser, garage och förråd: vem som har vad, och vem som står på tur.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'] },
    { till: 'nyheter', ikon: 'anslag', titel: 'Från styrelsen', text: 'Nyheter och dokument till de boende.', roller: ['ordforande', 'sekreterare', 'ledamot', 'suppleant'] },
    { till: 'styrelsear', ikon: 'sigill', titel: 'Styrelsens år', text: 'Det ni har fått gjort, till stämman och de boende.', roller: ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'] },
    { till: 'ny', ikon: 'idag', titel: 'Ny i styrelsen', text: 'Din roll och det du gör först.', roller: ['ledamot', 'suppleant'] },
    { till: 'foreningen', ikon: 'huset', titel: 'Föreningen', text: 'Abonnemang, överlämning och att ta ut uppgifterna.', roller: ['ordforande', 'kassor'] },
    { till: 'installningar', ikon: 'profil', titel: 'Inställningar', text: '', roller: ALLA },
    { till: 'tycktill', ikon: 'prat', titel: 'Tyck till om Styrsam', text: 'Skriv vad som är krångligt eller saknas.', roller: ALLA },
  ] },
]
// En samfällighet har fastigheter, inte lägenheter, så det som bara rör bostadsrätter visas inte där.
export const menyFor = (samfallighet: boolean) => (samfallighet ? MENY.map((g) => ({ ...g, rader: g.rader.filter((r) => !r.baraBrf) })) : MENY)
