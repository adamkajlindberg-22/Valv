import { useEffect, useRef, useState } from 'react'
import { Falt, inmatning, Knapp, useApp } from '../ui'
import { begarNyEpost, bekraftaNyEpost, hamtaKontakter, sattMinTelefon, sattMittNamn, type Mig } from './data'
import { FelRad } from './FelRad'
import { arVisning, supabase } from './klient'
import { giltigtNummer } from './paminnelse'
import { felText } from './text'
import { useVersion } from './nat'

// Namn, adressen man loggar in med och telefonnummer. Var och en ändrar sitt eget, och ingen annan kan göra det.

// Var och en lägger in sitt eget nummer. Ingen annan kan göra det, och det går att ta bort när som helst.
export function MittNummer({ nummer, klar }: { nummer: string | null; klar: (text?: string) => void }) {
  const [t, setT] = useState(nummer ?? '')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (nytt: string) => {
    if (nytt.trim() && !giltigtNummer(nytt)) { setFel('Skriv telefonnumret med siffror, till exempel 070-123 45 67.'); return }
    if (!nytt.trim() && !nummer) { setFel('Skriv ditt telefonnummer.'); return }
    setFel(''); setSparar(true)
    try { await sattMinTelefon(nytt); klar(nytt.trim() ? 'Ditt nummer är sparat. Styrelsen och revisorn ser det.' : 'Ditt nummer är borttaget.') }
    catch (e) { setFel(`Numret sparades inte. ${felText(e)}`); setSparar(false) }
  }
  return (
    <form noValidate className="mt-3 w-full max-w-md space-y-4" data-test="mitt-nummer" onSubmit={(e) => { e.preventDefault(); void spara(t) }}>
      <Falt etikett="Ditt telefonnummer" hjalp="Syns bara för styrelsen och revisorn. Det tas bort när ditt uppdrag är slut.">
        <input type="tel" inputMode="tel" autoComplete="tel" autoFocus maxLength={20} value={t} onChange={(e) => setT(e.target.value)} className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp type="submit" variant="primar" disabled={sparar}>{sparar ? 'Sparar' : 'Spara numret'}</Knapp>
        {nummer && <Knapp variant="lank" disabled={sparar} onClick={() => spara('')}>Ta bort numret</Knapp>}
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}

function MittNamn({ namn, klar }: { namn: string; klar: (text?: string) => void }) {
  const [t, setT] = useState(namn)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (t.trim().length < 2) { setFel('Skriv ditt för- och efternamn.'); return }
    if (t.trim() === namn) { klar(); return }
    setFel(''); setSparar(true)
    try { const n = await sattMittNamn(t); klar(`Nu heter du ${n} i Styrsam.`) }
    catch (f) { setFel(`Namnet sparades inte. ${felText(f)}`); setSparar(false) }
  }
  return (
    <form noValidate className="mt-3 w-full max-w-md space-y-4" data-test="mitt-namn" onSubmit={spara}>
      <Falt etikett="Ditt namn" hjalp="Det nya namnet visas överallt i Styrsam, också på det du redan har attesterat och beslutat. Protokoll som är klara ändras inte. Bytet sparas i föreningens logg.">
        <input type="text" autoComplete="name" autoFocus maxLength={100} value={t} onChange={(e) => setT(e.target.value)} className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp type="submit" variant="primar" disabled={sparar}>{sparar ? 'Sparar' : 'Spara namnet'}</Knapp>
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}

// Den som hämtar koden i mejlappen kan komma tillbaka till en omstartad sida. Då fortsätter bytet där det var, så länge koderna gäller.
type Byte = { ny: string; gammal: string; steg: 'ny' | 'gammal'; nar: number }
const BYTE_NYCKEL = 'valv-byter-epost'
const sparaByte = (b: Byte | null) => { try { if (b) localStorage.setItem(BYTE_NYCKEL, JSON.stringify(b)); else localStorage.removeItem(BYTE_NYCKEL) } catch { /* utan lagring börjar man om */ } }
const hamtaByte = (gammal: string): Byte | null => {
  try {
    const b = JSON.parse(localStorage.getItem(BYTE_NYCKEL) ?? 'null') as Byte | null
    if (b && b.gammal === gammal && Date.now() - b.nar < 3600e3) return b
    if (b) sparaByte(null)
  } catch { /* oläsligt räknas som inget byte */ }
  return null
}

function MinEpost({ gammal, start, klar }: { gammal: string; start: Byte | null; klar: (text?: string) => void }) {
  const [byte, setByte] = useState<Byte | null>(start)
  const [epost, setEpost] = useState('')
  const [kod, setKod] = useState('')
  const [fel, setFel] = useState('')
  const [jobbar, setJobbar] = useState(false)
  const ruta = useRef<HTMLInputElement>(null)
  const satt = (b: Byte | null) => { setByte(b); sparaByte(b); setKod(''); if (b) setTimeout(() => ruta.current?.focus(), 60) }
  const begar = async (e: React.FormEvent) => {
    e.preventDefault()
    const ny = epost.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ny)) { setFel('Skriv en hel e-postadress, till exempel namn@exempel.se.'); return }
    if (ny === gammal) { setFel('Det är adressen du redan loggar in med.'); return }
    setFel(''); setJobbar(true)
    try { await begarNyEpost(ny); satt({ ny, gammal, steg: 'ny', nar: Date.now() }) } catch (f) { setFel(felText(f)) }
    setJobbar(false)
  }
  const bekrafta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!byte) return
    const siffror = kod.replace(/\s/g, '')
    if (!/^\d{6,8}$/.test(siffror)) { setFel('Skriv koden med sex siffror från mejlet.'); return }
    setFel(''); setJobbar(true)
    try {
      if (await bekraftaNyEpost(byte.steg === 'ny' ? byte.ny : byte.gammal, siffror)) { sparaByte(null); klar(`Klart. Nu loggar du in med ${byte.ny}.`); return }
      satt({ ...byte, steg: 'gammal' })
    } catch (f) { setFel(felText(f)) }
    setJobbar(false)
  }
  const avbryt = () => { sparaByte(null); klar() }
  if (!byte) {
    return (
      <form noValidate className="mt-3 w-full max-w-md space-y-4" data-test="min-epost" onSubmit={begar}>
        <Falt etikett="Din nya e-postadress" hjalp={`Du får en kod till den nya adressen och en till ${gammal}. Först när båda är inskrivna byts adressen.`}>
          <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoFocus maxLength={200} value={epost} onChange={(e) => setEpost(e.target.value)} className={inmatning} />
        </Falt>
        <FelRad text={fel} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Knapp type="submit" variant="primar" disabled={jobbar}>{jobbar ? 'Skickar' : 'Skicka koderna'}</Knapp>
          <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
        </div>
        <p className="text-help text-muted">Kommer du inte åt din gamla adress längre? Be ordföranden bjuda in dig igen med den nya.</p>
      </form>
    )
  }
  const adress = byte.steg === 'ny' ? byte.ny : byte.gammal
  return (
    <form key={byte.steg} noValidate className="mt-3 w-full max-w-md space-y-4" data-test="min-epost-kod" onSubmit={bekrafta}>
      <p role="status" className="[overflow-wrap:anywhere]">{byte.steg === 'ny'
        ? <>Ett mejl är på väg till <strong>{byte.ny}</strong>. Skriv koden från det.</>
        : <>Den nya adressen är bekräftad. Skriv nu koden som gick till <strong>{byte.gammal}</strong>, så att ingen annan kan byta adress åt dig.</>}</p>
      <Falt etikett={`Koden till ${adress}`} hjalp={arVisning ? 'I Prova utan konto skickas inga mejl. Skriv vilka sex siffror som helst.' : 'Sex siffror. Koden gäller i en timme. Står det en länk i mejlet i stället klickar du på den. Titta i skräpposten om inget kommer.'}>
        <input ref={ruta} type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={kod} onChange={(e) => setKod(e.target.value)} className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Knapp type="submit" variant="primar" disabled={jobbar}>{jobbar ? 'Kontrollerar' : byte.steg === 'ny' ? 'Bekräfta den nya adressen' : 'Byt adress'}</Knapp>
        <Knapp variant="lank" onClick={() => { setFel(''); satt(null) }}>Börja om</Knapp>
        <Knapp variant="lank" onClick={avbryt}>Avbryt bytet</Knapp>
      </div>
    </form>
  )
}

export function MinaUppgifter({ mig, bytte }: { mig: Mig; bytte: () => void }) {
  const { meddela } = useApp()
  const [epost, setEpost] = useState<string | null>(null)
  // undefined är inte hämtat än, null är inget nummer.
  const [telefon, setTelefon] = useState<string | null | undefined>(undefined)
  const [andrar, setAndrar] = useState<'' | 'namn' | 'epost' | 'telefon'>('')
  const [version, setVersion] = useVersion()
  const foreningId = mig.forening?.id
  useEffect(() => {
    let borta = false
    supabase.auth.getSession().then(({ data }) => {
      if (borta) return
      const e = data.session?.user.email?.toLowerCase() ?? null
      setEpost(e)
      if (e && hamtaByte(e)) setAndrar('epost')
    })
    if (foreningId) hamtaKontakter(foreningId).then((k) => { if (!borta) setTelefon(k.find((x) => x.personId === mig.personId)?.telefon ?? null) }, () => {})
    return () => { borta = true }
  }, [foreningId, mig.personId, version])
  const klar = (text?: string) => { setAndrar(''); if (text) { meddela(text); setVersion((v) => v + 1); bytte() } }
  const rad = 'flex flex-wrap items-center gap-x-6 gap-y-1'
  return (
    <section aria-labelledby="dina-uppgifter" className="mb-12 max-w-xl" data-test="mina-uppgifter">
      <h2 id="dina-uppgifter" className="text-h3">Dina uppgifter</h2>
      <ul className="mt-4 ark">
        <li className={rad}>
          <span className="min-w-0 flex-1 basis-52"><span className="block text-help text-muted">Namn</span><span className="font-bold [overflow-wrap:anywhere]">{mig.namn}</span></span>
          {andrar !== 'namn' && <Knapp variant="lank" onClick={() => setAndrar('namn')}>Ändra namnet</Knapp>}
          {andrar === 'namn' && <MittNamn namn={mig.namn} klar={klar} />}
        </li>
        {epost && (
          <li className={rad}>
            <span className="min-w-0 flex-1 basis-52"><span className="block text-help text-muted">E-post som du loggar in med</span><span className="font-bold [overflow-wrap:anywhere]">{epost}</span></span>
            {andrar !== 'epost' && <Knapp variant="lank" onClick={() => setAndrar('epost')}>Byt adress</Knapp>}
            {andrar === 'epost' && <MinEpost gammal={epost} start={hamtaByte(epost)} klar={klar} />}
          </li>
        )}
        {telefon !== undefined && (
          <li className={rad}>
            <span className="min-w-0 flex-1 basis-52"><span className="block text-help text-muted">Telefon, syns för styrelsen och revisorn</span><span className={telefon ? 'whitespace-nowrap font-bold' : 'text-muted'}>{telefon ?? 'Inget nummer'}</span></span>
            {andrar !== 'telefon' && <Knapp variant="lank" onClick={() => setAndrar('telefon')}>{telefon ? 'Ändra numret' : 'Lägg in ditt nummer'}</Knapp>}
            {andrar === 'telefon' && <MittNummer nummer={telefon} klar={klar} />}
          </li>
        )}
      </ul>
    </section>
  )
}
