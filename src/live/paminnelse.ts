// Påminnelsen till en kollega i styrelsen: vem som kan få den och vad som står i den.
// Texten innehåller aldrig någon länk. Ett sms med en länk om en faktura är precis så ett bedrägeri ser ut,
// och ingen i styrelsen ska vänja sig vid att trycka på en sådan. Belopp och dagar kommer färdigskrivna hit.

export type Paminnelse =
  | { typ: 'faktura'; leverantor: string; belopp: string; forfaller: string; forfallen: boolean }
  | { typ: 'fraga'; fraga: string; senast: string }
  | { typ: 'kallelse'; mote: string }
  | { typ: 'beslut'; beslut: string; dag: string | null; passerad: boolean }
  | { typ: 'uppgift'; uppgift: string; dag: string; passerad: boolean }
  | { typ: 'bankgiro'; leverantor: string }
  | { typ: 'jav'; ar: number }
  | { typ: 'rutin' }

const hitta = (sida: string, vad = 'den') => `Öppna Styrsam som vanligt, så ligger ${vad} under ${sida}.`
const kort = (t: string, n = 90) => { const r = t.trim().replace(/\s+/g, ' ').replace(/[.\s]+$/, ''); return r.length > n ? `${r.slice(0, n).replace(/\s+\S*$/, '')} …` : r }

// Ämnesraden och själva saken. Till flera på en gång står det "er" i stället för "dig".
function innehall(p: Paminnelse, flera: boolean): { amne: string; rader: string[] } {
  switch (p.typ) {
    case 'faktura': return {
      amne: `Faktura från ${p.leverantor} väntar på attest`,
      rader: [`Fakturan från ${p.leverantor} på ${p.belopp} väntar på ${flera ? 'att en av er attesterar den' : 'din attest'}. Den ${p.forfallen ? 'förföll' : 'förfaller'} ${p.forfaller}.`, hitta('Fakturor')],
    }
    case 'fraga': return {
      amne: 'En fråga till styrelsen väntar på svar',
      rader: [`Frågan ”${kort(p.fraga)}” väntar på ${flera ? 'era svar' : 'ditt svar'}. Svara senast ${p.senast}.`, hitta('Beslut mellan möten')],
    }
    case 'kallelse': return {
      amne: 'Kommer du på styrelsemötet?',
      rader: [`${p.mote} har vi styrelsemöte. Kan ${flera ? 'ni' : 'du'} svara om ${flera ? 'ni' : 'du'} kommer?`, hitta('Styrelsemöten', 'det')],
    }
    case 'beslut': return {
      amne: 'Hur går det med beslutet?',
      rader: [`Du står som ansvarig för beslutet ”${kort(p.beslut)}”.${p.dag ? ` Det ${p.passerad ? 'skulle följas upp' : 'ska följas upp'} ${p.dag}.` : ''} Hur går det?`, 'Är det klart markerar du det i Styrsam, under Beslut att följa upp.'],
    }
    case 'uppgift': return {
      amne: `Hur går det med ${kort(p.uppgift, 50)}?`,
      rader: [`Du står som ansvarig för ”${kort(p.uppgift)}”, som ${p.passerad ? 'skulle ha varit' : 'ska vara'} klart ${p.dag}. Hur går det?`, 'Är det klart markerar du det i Styrsam, under Årets uppgifter.'],
    }
    case 'bankgiro': return {
      amne: `Bankgirot till ${p.leverantor} väntar på en till`,
      rader: [`Bankgirot till ${p.leverantor} väntar på att ${flera ? 'en av er' : 'du'} jämför det med avtalet och godkänner det. Innan dess spärras deras fakturor.`, hitta('Leverantörer', 'det')],
    }
    case 'jav': return {
      amne: `Jävsdeklarationen för ${p.ar}`,
      rader: [`${flera ? 'Era jävsdeklarationer' : 'Din jävsdeklaration'} för ${p.ar} är inte ${flera ? 'lämnade' : 'lämnad'} än. Har ${flera ? 'ni' : 'du'} ingen koppling till någon av våra leverantörer lämnar ${flera ? 'ni' : 'du'} den utan kryss.`, hitta('Jävsdeklaration')],
    }
    case 'rutin': return {
      amne: 'Vår rutin mot bedrägerier',
      rader: [`Kan ${flera ? 'ni' : 'du'} läsa vår rutin mot bedrägerier och trycka på att ${flera ? 'ni' : 'du'} har läst den?`, hitta('Rutin mot bedrägerier')],
    }
  }
}

export function paminnelsetext(p: Paminnelse, till: string | null, fran: string): { amne: string; text: string } {
  const { amne, rader } = innehall(p, till === null)
  return { amne, text: [`Hej${till ? ` ${fornamn(till)}` : ''}`, ...rader, fornamn(fran)].join('\n\n') }
}

// Någon har skrivit en egen text och väljer sedan en annan mottagare: bara namnet i hälsningen byts, resten är orört.
export const bytHalsning = (text: string, till: string | null) => text.replace(/^Hej(?: [^\n]{1,60})?(?=\n|$)/, `Hej${till ? ` ${fornamn(till)}` : ''}`)

export const fornamn = (namn: string) => namn.trim().split(/\s+/)[0] ?? ''

/* ---------------------------------------------------------------- telefonnumret */
export const giltigtNummer = (t: string) => /^[0-9+][0-9 ()-]{5,19}$/.test(t.trim()) && t.replace(/\D/g, '').length >= 6
export const tellank = (t: string) => `tel:${t.replace(/(?!^\+)[^0-9]/g, '')}`
// Frågetecken och och-tecken efter varandra: det är så både iPhone och Android tar med texten.
export const smslank = (t: string, text: string) => `sms:${t.replace(/(?!^\+)[^0-9]/g, '')}?&body=${encodeURIComponent(text)}`
export const mejllank = (till: string[], amne: string, text: string) => `mailto:${till.map((x) => encodeURIComponent(x).replace(/%40/g, '@')).join(',')}?subject=${encodeURIComponent(amne)}&body=${encodeURIComponent(text)}`

/* ---------------------------------------------------------------- vem som kan attestera */
type Person = { personId: string; namn: string; roll: string }
type Faktura = { inlagdAv: string | null; attesterare: string[]; leverantorId: string }
const ORDINARIE = ['ordforande', 'sekreterare', 'kassor', 'ledamot']

// Samma regler som databasen: inte den som lade in fakturan, inte den som redan har attesterat, inte den som har anmält
// jäv mot leverantören, och suppleanter bara om styrelsen har beslutat det.
export function kanAttestera(f: Faktura, styrelsen: Person[], jav: { personId: string; leverantorId: string; upphort: string | null }[], suppleanter: boolean, jag: string): Person[] {
  const sedd = new Set<string>()
  return styrelsen.filter((p) => {
    if (sedd.has(p.personId) || !(ORDINARIE.includes(p.roll) || (suppleanter && p.roll === 'suppleant'))) return false
    if (p.personId === jag || p.personId === f.inlagdAv || f.attesterare.includes(p.personId)) return false
    if (jav.some((j) => j.personId === p.personId && j.leverantorId === f.leverantorId && !j.upphort)) return false
    sedd.add(p.personId)
    return true
  })
}
