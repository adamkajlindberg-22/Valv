import { useState, type ReactNode } from 'react'
import { DelaKnapp, inmatning, Knapp, LANK_SOM_KNAPP, Logo } from '../ui'
import trapphus from './rum/trapphus.webp'
import { felText, INGET_SVAR } from './text'

// Överst på sidorna som boende når utan konto: trapphuset ur Styrsams hus, föreningens namn och rubriken.
// Samma rum som på hemsidan och över styrelsens sida Ärenden.
export function Boendeband({ forening, under, children }: { forening: string; under?: ReactNode; children?: ReactNode }) {
  return (
    <header className="rumsband boendeband" style={{ backgroundColor: '#18291F' }}>
      <img src={trapphus} alt="" className="rumsbild" style={{ objectPosition: '50% 45%' }} />
      <div className="mx-auto flex min-h-[14rem] max-w-xl flex-col px-5 pb-6 pt-6 md:min-h-[18rem] md:pb-9 md:pt-8">
        <Logo />
        <div className="mt-auto pt-6">
          {forening && <p className="font-bold">{forening}</p>}
          {children}
          {under && <p className="mt-1">{under}</p>}
        </div>
      </div>
    </header>
  )
}
export const BOENDERUBRIK = 'text-[2.25rem] font-light leading-[1.1] focus:outline-none md:text-[2.875rem]'

// Hela sidan för en boende: bandet med rummet och under det en smal spalt.
export function Boenderam({ forening, titel, under, children }: { forening: string; titel?: string; under?: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <main>
        <Boendeband forening={forening} under={under}>{titel && <h1 className={BOENDERUBRIK}>{titel}</h1>}</Boendeband>
        <div className="mx-auto max-w-xl px-5 pb-14 pt-6 md:pt-8">{children}</div>
      </main>
    </div>
  )
}

// När föreningen har bytt länken till formuläret får den som har en gammal länk inte den nya här.
export const NY_LANK = 'Skanna QR-koden på anslaget där du bor, eller fråga styrelsen efter den nya länken.'

export const boendeFel = felText

// En länk som inte finns och ett nät som brast är två olika saker. Den som bara tappat nätet ska inte leta efter en ny länk.
export function Laddfel({ fel, titel, igen, children }: { fel: string; titel: string; igen: () => void; children: ReactNode }) {
  // felText kan lägga till en mening om att trycka igen. Den hör till knappar som sparar, inte till en sida som hämtas.
  const nat = fel.startsWith(INGET_SVAR)
  return (
    <Boenderam forening="" titel={nat ? 'Sidan gick inte att hämta' : titel}>
      <p>{nat ? INGET_SVAR : fel}</p>
      {nat ? <div className="mt-5" data-test="laddfel-igen"><Knapp variant="primar" onClick={igen}>Försök igen</Knapp></div> : <p className="mt-4">{children}</p>}
    </Boenderam>
  )
}

// Den boendes egen länk. Visas en gång, här, och går att spara innan sidan stängs.
export function EgenLank({ over, rubrik, text, lank, knapp, titel, mejladTill, tappad = 'styrelsen kan inte se den', slut, oppna }: { over?: string; rubrik: string; text: string; lank: string; knapp: string; titel: string; mejladTill: string; tappad?: string; slut: string; oppna?: (lank: string) => void }) {
  const [kopierad, setKopierad] = useState('')
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(lank); setKopierad('Länken är kopierad. Spara den, till exempel i ett mejl till dig själv.') }
    catch { setKopierad('Det gick inte att kopiera. Spara sidan som bokmärke i stället.') }
  }
  return (
    <div className="mt-6 rounded-card border border-ink bg-card p-5 sm:p-6">
      {over && <p className="text-help text-muted">{over}</p>}
      <h2 className="mt-1 text-h3">{rubrik}</h2>
      <p className="mt-2">{text}</p>
      <p className="mt-3 break-all rounded-card bg-bg p-3 text-help">{lank}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href={lank} className={LANK_SOM_KNAPP} onClick={oppna ? (e) => { e.preventDefault(); oppna(lank) } : undefined}>{knapp}</a>
        <DelaKnapp etikett="Spara eller skicka länken" titel={titel} url={lank} />
        <Knapp onClick={kopiera}>Kopiera länken</Knapp>
      </div>
      <p aria-live="polite" className="mt-2 text-help">{kopierad}</p>
      <p className="mt-3 text-help text-muted">{mejladTill
        ? `Vi har skickat länken till ${mejladTill}. Hittar du inget mejl, titta bland skräpposten.`
        : `Spara länken nu. Den visas bara här, och ${tappad}.`} {slut}</p>
    </div>
  )
}

// Mejl om ärendet eller köplatsen: byt adress, sluta eller börja.
export function Mejlval({ rubrik, epost, med, utan, sparad, stoppad, spara }: { rubrik: string; epost: string | null; med: (e: string) => string; utan: string; sparad: (e: string) => string; stoppad: string; spara: (adress: string) => Promise<string | null> }) {
  const [andrar, setAndrar] = useState(false)
  const [ny, setNy] = useState('')
  const [fel, setFel] = useState('')
  const [status, setStatus] = useState('')
  const satt = async (adress: string) => {
    setFel('')
    try { const e = await spara(adress); setAndrar(false); setNy(''); setStatus(e ? sparad(e) : stoppad) } catch (err) { setFel(boendeFel(err)) }
  }
  return (
    <section aria-labelledby="mejl" className="mt-10 rounded-card border border-line bg-card p-5">
      <h2 id="mejl" className="font-bold">{rubrik}</h2>
      <p className="mt-1">{epost ? med(epost) : utan}</p>
      {andrar || !epost ? (
        <form onSubmit={(e) => { e.preventDefault(); satt(ny) }} noValidate className="mt-4">
          <label htmlFor="mejl-adress" className="mb-2 block font-bold">E-post</label>
          <input id="mejl-adress" type="email" autoComplete="email" value={ny} onChange={(e) => setNy(e.target.value)} maxLength={200}
            aria-invalid={!!fel || undefined} aria-describedby={fel ? 'mejl-fel' : undefined} className={inmatning} />
          {fel && <p id="mejl-fel" className="mt-2 font-bold text-err">{fel}</p>}
          <div className="mt-3 flex flex-wrap gap-3">
            <Knapp type="submit">Mejla mig</Knapp>
            {andrar && <Knapp variant="lank" onClick={() => { setAndrar(false); setFel('') }}>Avbryt</Knapp>}
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-x-6">
          <Knapp variant="lank" onClick={() => setAndrar(true)}>Byt adress</Knapp>
          <Knapp variant="lank" onClick={() => satt('')}>Sluta mejla mig</Knapp>
        </div>
      )}
      <p aria-live="polite" className="mt-2 text-help">{status}</p>
    </section>
  )
}
