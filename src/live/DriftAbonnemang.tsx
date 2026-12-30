import { useCallback, useEffect, useState } from 'react'
import { angraTid, avbrytUppskjutet, Falt, inmatning, Knapp, Kort, Markning, Mer, skjutUpp, useApp } from '../ui'
import { inklMoms } from '../pris'
import { adminBeskedLamnat, adminBetald, adminFakturerad, adminForlangProv, adminRadera, hamtaAbonnemangslista, hamtaRaderade, stadaFiler, type AdminAbonnemang, type Raderad } from './drift'
import { lokalIdag, type Lage } from './data'
import { FelRad } from './FelRad'
import { dag, dagarText, dagarTill, datumMedAr, felText, kr } from './text'

// Föreningarna och deras abonnemang, för den som driver Styrsam. Det som ska göras står överst.
// Fakturan skickas från ett vanligt fakturaprogram. Här markeras bara att den är skickad och när den är betald.

const LAGE: Record<Lage, string> = {
  prov: 'Provar', slut: 'Läsläge', bestalld: 'Beställt', aktiv: 'Betalt', fakturerad: 'Fakturan är skickad', obetald: 'Obetald faktura', last: 'Läsläge, obetald faktura',
}
const plus = (d: string, n: number) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE') }

function lagetext(a: AdminAbonnemang): string {
  const upp = a.uppsagd ? ` Uppsagt ${datumMedAr(a.uppsagd.slice(0, 10))}${a.uppsagdAv ? ` av ${a.uppsagdAv}` : ''}${a.slutar ? `, slutar ${datumMedAr(a.slutar)}` : ', slutar när det första året är slut'}.` : ''
  switch (a.lage) {
    case 'prov': return `Provar till ${datumMedAr(a.provTill)}, ${dagarText(Math.max(0, dagarTill(a.provTill)))} kvar.`
    case 'slut': return a.slutar ? `Abonnemanget tog slut ${datumMedAr(a.slutar)}.` : `Provperioden slutade ${datumMedAr(a.provTill)} utan beställning.`
    case 'bestalld': return `Beställde ${a.bestalld ? datumMedAr(a.bestalld.slice(0, 10)) : ''}${a.bestalldAv ? ` genom ${a.bestalldAv}` : ''}.${upp}`
    case 'aktiv': return `Betalt till ${datumMedAr(a.betaldTill ?? '')}.${upp}`
    default: { const n = dagarTill(a.fakturaForfaller ?? ''); return `Faktura ${a.fakturaNummer} på ${kr(a.fakturaBelopp ?? 0)} ${n < 0 ? `förföll ${dag(a.fakturaForfaller ?? '')}, ${dagarText(-n)} sedan` : `förfaller ${dag(a.fakturaForfaller ?? '')}`}.${upp}` }
  }
}

// Vad som ska göras med en obetald faktura, så som fakturarutinen säger.
const paminnText = (a: AdminAbonnemang) => {
  const n = -dagarTill(a.fakturaForfaller ?? lokalIdag())
  return n >= 60 ? 'Styrsam är i läsläge. Ring ordföranden.' : n >= 30 ? 'Mejla ordföranden: efter 60 dagar går Styrsam över till läsläge.' : n >= 10 ? 'Skicka en påminnelse från fakturaprogrammet, utan avgift.' : 'Vänta tio dagar från förfallodagen innan du påminner.'
}

function Fakturan({ a, klar }: { a: AdminAbonnemang; klar: (text?: string) => void }) {
  const ratta = a.lage === 'fakturerad' || a.lage === 'obetald' || a.lage === 'last'
  const [nr, setNr] = useState(ratta ? a.fakturaNummer ?? '' : '')
  const [skickad, setSkickad] = useState(ratta && a.fakturaSkickad ? a.fakturaSkickad : lokalIdag())
  // Förnyelsen förfaller den dag det nya året börjar. Annars trettio dagar.
  const [forfaller, setForfaller] = useState(ratta && a.fakturaForfaller ? a.fakturaForfaller : a.betaldTill && a.betaldTill > plus(lokalIdag(), 10) ? a.betaldTill : plus(lokalIdag(), 30))
  const [hushall, setHushall] = useState(String(a.hushall ?? ''))
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nr.trim()) { setFel('Skriv fakturans nummer.'); return }
    if (!skickad || !forfaller) { setFel('Skriv båda datumen.'); return }
    setFel(''); setSparar(true)
    try { const b = await adminFakturerad(a.foreningId, { nummer: nr.trim(), skickad, forfaller, hushall: Number(hushall) || null }); klar(`Fakturan på ${kr(b)} till ${a.namn} är markerad som skickad.`) }
    catch (f) { setFel(felText(f)); setSparar(false) }
  }
  return (
    <form noValidate onSubmit={spara} className="mt-4 max-w-md space-y-4" data-test="drift-fakturan">
      <Falt etikett={a.typ === 'samfallighet' ? 'Antal fastigheter' : 'Antal hushåll'} hjalp="Fråga föreningen vid varje nytt år. Priset räknas om efter antalet.">
        <input inputMode="numeric" value={hushall} onChange={(e) => setHushall(e.target.value.replace(/\D/g, ''))} className={inmatning} />
      </Falt>
      <Falt etikett="Fakturans nummer"><input value={nr} maxLength={40} onChange={(e) => setNr(e.target.value)} className={inmatning} /></Falt>
      <Falt etikett="Skickad"><input type="date" value={skickad} onChange={(e) => setSkickad(e.target.value)} className={inmatning} /></Falt>
      <Falt etikett="Förfaller"><input type="date" value={forfaller} onChange={(e) => setForfaller(e.target.value)} className={inmatning} /></Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp type="submit" variant="primar" disabled={sparar}>{sparar ? 'Sparar' : ratta ? 'Spara rättelsen' : 'Fakturan är skickad'}</Knapp>
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}

const GOR: Record<NonNullable<AdminAbonnemang['gor']>, string> = { fakturera: 'Skicka fakturan', paminn: 'Obetald', besked: 'Lämna besked', radera: 'Ska raderas' }

// Raderar allt om en förening som har slutat. Databasen säger nej om föreningen använder Styrsam eller inte har fått sitt besked.
function Radera({ a, klar }: { a: AdminAbonnemang; klar: (text?: string) => void }) {
  const [namn, setNamn] = useState('')
  const [fel, setFel] = useState('')
  const [jobbar, setJobbar] = useState(false)
  const radera = async (e: React.FormEvent) => {
    e.preventDefault()
    if (namn.trim().toLowerCase() !== a.namn.toLowerCase()) { setFel('Skriv föreningens namn precis som det står.'); return }
    setFel(''); setJobbar(true)
    try { await adminRadera(a.foreningId, namn.trim()) } catch (f) { setFel(felText(f)); setJobbar(false); return }
    try { const n = await stadaFiler(a.foreningId); klar(`${a.namn} är raderad, med ${n === 1 ? 'en fil' : `${n} filer`}.`) }
    catch { klar(`${a.namn} är raderad, men några filer är kvar. Ta bort dem under Raderade föreningar.`) }
  }
  return (
    <form noValidate onSubmit={radera} className="mt-4 max-w-md space-y-4" data-test="drift-radera">
      <p>Fakturor, protokoll, ärenden, dokument och filer försvinner. Personer som inte har något uppdrag i en annan förening tas också bort, med sina konton. Det går inte att ångra.</p>
      <Falt etikett={`Skriv ${a.namn} för att bekräfta`}><input value={namn} autoComplete="off" onChange={(e) => setNamn(e.target.value)} className={inmatning} /></Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp type="submit" variant="fara" disabled={jobbar}>{jobbar ? 'Raderar' : 'Radera allt för gott'}</Knapp>
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}

function Rad({ a, uppdatera }: { a: AdminAbonnemang; uppdatera: () => void }) {
  const { meddela, meddelaFel } = useApp()
  const [oppen, setOppen] = useState<'' | 'faktura' | 'prov' | 'radera'>('')
  const [till, setTill] = useState(a.provTill)
  const [vantar, setVantar] = useState(false)
  const obetald = a.lage === 'fakturerad' || a.lage === 'obetald' || a.lage === 'last'
  const klar = (text?: string) => { setOppen(''); if (text) { meddela(text); uppdatera() } }
  // Att fakturan är betald går inte att ta tillbaka efteråt, så det sparas först när ångra-tiden har gått.
  const betald = () => {
    setVantar(true)
    let kvar: number | null = skjutUpp(async () => {
      kvar = null
      try { const d = await adminBetald(a.foreningId); meddela(`${a.namn} är betald till ${datumMedAr(d)}.`) } catch (e) { meddelaFel(`Betalningen sparades inte. ${felText(e)}`) }
      setVantar(false); uppdatera()
    })
    meddela(`Fakturan till ${a.namn} markeras som betald om ${angraTid()}.`, () => { if (kvar === null) { meddela('Betalningen är redan sparad.'); return false } avbrytUppskjutet(kvar); kvar = null; setVantar(false) })
  }
  const lamnat = async () => {
    setVantar(true)
    try { const d = await adminBeskedLamnat(a.foreningId); meddela(`Beskedet till ${a.namn} är markerat. Raderas tidigast ${datumMedAr(d)}.`); uppdatera() } catch (e) { meddelaFel(felText(e)) }
    setVantar(false)
  }
  const forlang = async () => {
    try { await adminForlangProv(a.foreningId, till); klar(`${a.namn} provar till ${datumMedAr(till)}.`) } catch (e) { meddelaFel(felText(e)) }
  }
  return (
    <li data-test="drift-forening">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="min-w-0 font-bold">{a.namn}</span>
        {a.gor ? <Markning ton="varning">{GOR[a.gor]}</Markning> : <span className="text-help text-muted">{LAGE[a.lage]}</span>}
      </div>
      <p className="mt-1 max-w-prose">{lagetext(a)}</p>
      {a.gor === 'fakturera' && <p className="mt-1 max-w-prose">Skicka {kr(inklMoms(a.prisPerAr ?? 0))} med moms ({kr(a.prisPerAr ?? 0)} utan) {a.leverans === 'peppol' ? 'som e-faktura till' : 'som PDF till'} <strong className="[overflow-wrap:anywhere]">{a.mottagare}</strong> från fakturaprogrammet, och markera den sedan här.</p>}
      {a.gor === 'paminn' && <p className="mt-1 max-w-prose">{paminnText(a)}</p>}
      {a.raderas && <p className="mt-1 max-w-prose">{a.raderingBegard ? `${a.raderingBegardAv ?? 'Någon i styrelsen'} begärde ${datumMedAr(a.raderingBegard.slice(0, 10))} att allt raderas. ` : ''}
        {a.raderingBesked ? `Styrelsen fick besked ${datumMedAr(a.raderingBesked.slice(0, 10))}. ` : ''}Raderas tidigast {datumMedAr(a.raderas)}.</p>}
      {a.gor === 'besked' && <p className="mt-1 max-w-prose">Mejlet till styrelsen har inte gått iväg. Styrsam försöker igen varje natt. Du kan också mejla eller ringa själv och markera det här. Raderingen sker tidigast 30 dagar efter beskedet.</p>}
      {a.kontakt && a.gor !== 'fakturera' && <p className="mt-1 max-w-prose whitespace-pre-line [overflow-wrap:anywhere]"><span className="text-muted">Ordförande: </span>{a.kontakt}</p>}
      {a.gor === 'besked' && <div className="mt-3"><Knapp disabled={vantar} onClick={lamnat}>{vantar ? 'Sparar' : 'Jag har lämnat besked'}</Knapp></div>}
      {a.gor === 'radera' && (oppen === 'radera' ? <Radera a={a} klar={klar} /> : <div className="mt-3"><Knapp onClick={() => setOppen('radera')}>Radera föreningen</Knapp></div>)}
      {(a.gor === 'fakturera' || obetald) && oppen === '' && (
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          {obetald ? <><Knapp disabled={vantar} onClick={betald}>{vantar ? 'Markeras som betald' : 'Betalningen har kommit'}</Knapp><Knapp variant="lank" onClick={() => setOppen('faktura')}>Rätta fakturan</Knapp></>
            : <Knapp onClick={() => setOppen('faktura')}>Fakturan är skickad</Knapp>}
        </div>
      )}
      {oppen === 'faktura' && <Fakturan a={a} klar={klar} />}
      <div className="mt-2">
        <Mer om={a.namn}>
          <dl className="grid gap-x-6 gap-y-0 [&>dd+dt]:mt-3 sm:grid-cols-[auto_1fr] sm:gap-y-2 sm:[&>dd+dt]:mt-0">
            <dt className="text-muted">Organisationsnummer</dt><dd>{a.orgnr}</dd>
            {a.bestalld && <><dt className="text-muted">Fakturaadress</dt><dd className="whitespace-pre-line">{a.fakturaadress}</dd>
              <dt className="text-muted">Fakturan skickas</dt><dd className="[overflow-wrap:anywhere]">{a.leverans === 'peppol' ? 'E-faktura till ' : 'PDF till '}{a.mottagare}</dd>
              {a.referens && <><dt className="text-muted">Referens</dt><dd>{a.referens}</dd></>}
              <dt className="text-muted">Pris per år</dt><dd>{kr(a.prisPerAr ?? 0)} utan moms, {a.hushall} {a.typ === 'samfallighet' ? 'fastigheter' : 'hushåll'}</dd>
              {a.bestalltEnligt && <><dt className="text-muted">Enligt beslut</dt><dd>{a.bestalltEnligt}</dd></>}
              <dt className="text-muted">Godkända villkor</dt><dd>{a.villkor}</dd></>}
            <dt className="text-muted">Senast i appen</dt><dd>{a.senasteBesok ? datumMedAr(a.senasteBesok) : 'Ingen har varit inne än'}</dd>
          </dl>
          {!a.bestalld && (oppen === 'prov'
            ? <div className="mt-4 max-w-md space-y-4"><Falt etikett="Provar till och med" hjalp="Högst 90 dagar från i dag."><input type="date" min={lokalIdag()} max={plus(lokalIdag(), 90)} value={till} onChange={(e) => setTill(e.target.value)} className={inmatning} /></Falt>
                <div className="flex flex-wrap gap-x-6 gap-y-2"><Knapp variant="primar" onClick={forlang}>Spara</Knapp><Knapp variant="lank" onClick={() => setOppen('')}>Avbryt</Knapp></div></div>
            : <div className="mt-3"><Knapp variant="lank" onClick={() => setOppen('prov')}>Ändra provperioden</Knapp></div>)}
        </Mer>
      </div>
    </li>
  )
}

// Kvittona på det som är raderat. Är filer kvar går det att försöka igen här.
function Raderade({ lista, uppdatera }: { lista: Raderad[]; uppdatera: () => void }) {
  const { meddela, meddelaFel } = useApp()
  const [jobbar, setJobbar] = useState('')
  const stada = async (r: Raderad) => {
    setJobbar(r.id)
    try { const n = await stadaFiler(r.id); meddela(n === 0 ? 'Det fanns inga filer kvar.' : `${n === 1 ? 'En fil' : `${n} filer`} är borttagna.`); uppdatera() } catch { meddelaFel('Filerna gick inte att ta bort. Försök igen om en stund.') }
    setJobbar('')
  }
  if (lista.length === 0) return null
  const kvar = lista.filter((r) => !r.filerBorta)
  return (
    <div className="mt-6" data-test="drift-raderade">
      {kvar.map((r) => (
        <Kort key={r.id} ton="varning" className="mb-4">
          <p className="font-bold">Filer kan vara kvar efter en raderad förening</p>
          <p className="mt-1">Föreningen raderades {datumMedAr(r.raderad.slice(0, 10))}.</p>
          <div className="mt-4"><Knapp disabled={jobbar !== ''} onClick={() => stada(r)}>{jobbar === r.id ? 'Tar bort' : 'Ta bort filerna'}</Knapp></div>
        </Kort>
      ))}
      <Mer om="raderade föreningar">
        <p className="text-muted">Bara dagen sparas, inte vilken förening det var.</p>
        <ul className="ark mt-3">{lista.map((r) => <li key={r.id}>{datumMedAr(r.raderad.slice(0, 10))}, {r.begard ? 'på begäran' : 'tolv månader efter avslut'}. {r.konton === 1 ? 'Ett konto' : `${r.konton} konton`} togs bort. {r.filerBorta ? 'Filerna är borta.' : 'Filer kan vara kvar.'}</li>)}</ul>
      </Mer>
    </div>
  )
}

export function DriftAbonnemang() {
  const [lista, setLista] = useState<AdminAbonnemang[] | null>(null)
  const [raderade, setRaderade] = useState<Raderad[]>([])
  const [fel, setFel] = useState('')
  const lasIn = useCallback(() => {
    Promise.all([hamtaAbonnemangslista(), hamtaRaderade()]).then(([l, r]) => { setLista(l); setRaderade(r); setFel('') }, (e) => setFel(felText(e)))
  }, [])
  useEffect(() => { lasIn() }, [lasIn])
  // Det som ska göras först, sedan det som snart tar slut.
  const ordnad = lista && [...lista].sort((a, b) => Number(!!b.gor) - Number(!!a.gor) || (a.lage === 'prov' && b.lage === 'prov' ? a.provTill.localeCompare(b.provTill) : 0) || a.namn.localeCompare(b.namn, 'sv'))
  const attGora = lista?.filter((a) => a.gor).length ?? 0
  return (
    <section aria-labelledby="drift-ab" className="mb-10" data-test="drift-abonnemang">
      <h2 id="drift-ab" className="mb-1 font-serif text-h3">Föreningar och abonnemang</h2>
      <p className="mb-4 max-w-prose text-muted">Fakturan skickar du från fakturaprogrammet. Här markerar du att den är skickad och när den är betald, så sköter Styrsam läsläget och påminnelserna på Idag.</p>
      {fel ? <Kort ton="varning"><p className="font-bold">Listan kunde inte hämtas</p><p className="mt-1">{fel}</p><div className="mt-4"><Knapp onClick={lasIn}>Försök igen</Knapp></div></Kort>
        : !ordnad ? null
        : ordnad.length === 0 ? <p>Inga föreningar ännu.</p>
        : <>{attGora > 0 && <p className="mb-3 font-bold">{attGora === 1 ? 'En förening väntar på att du gör något.' : `${attGora} föreningar väntar på att du gör något.`}</p>}
          <ul className="ark">{ordnad.map((a) => <Rad key={`${a.foreningId}-${a.lage}-${a.provTill}-${a.gor ?? ''}`} a={a} uppdatera={lasIn} />)}</ul></>}
      {!fel && <Raderade lista={raderade} uppdatera={lasIn} />}
    </section>
  )
}
