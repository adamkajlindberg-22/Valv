import { useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Sidhuvud, useApp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import { lamnaSynpunkt } from './data'
import { arVisning } from './klient'
import { Kontakt } from './Kontakt'
import { FelRad } from './FelRad'
import { felText } from './text'

// Synpunkter om Styrsam går till oss som bygger tjänsten, inte till styrelsen. Ingen i föreningen läser dem i appen.

const DELAR: [string, string][] = [
  ['', 'Hela Styrsam'], ['idag', 'Idag'], ['fakturor', 'Fakturor och attest'], ['arenden', 'Ärenden från medlemmar'], ['moten', 'Möten, protokoll och beslut'],
  ['dokument', 'Dokument och avtal'], ['kontroll', 'Kontroll och rapporter'], ['inloggning', 'Inloggning och inställningar'], ['annat', 'Något annat'],
]

export function TyckTillSida({ foreningId }: { foreningId: string }) {
  const { ga } = useApp()
  const [sida, setSida] = useState('')
  const [forra, setForra] = useState(() => hamtaUtkast<{ text: string }>('tycktill'))
  const [text, setText] = useState(forra?.text ?? '')
  const slang = useUtkast('tycktill', { text }, text.trim() !== '')
  const [svar, setSvar] = useState(false)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const [skickat, setSkickat] = useState<null | { svar: boolean }>(null)
  const skicka = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 3) { setFel('Skriv vad du tycker.'); return }
    setFel(''); setSparar(true)
    try {
      await lamnaSynpunkt(foreningId, { sida, text, villHaSvar: svar })
      slang(); setForra(null)
      setSkickat({ svar }); setText(''); setSida(''); setSvar(false)
    } catch (x) { setFel(felText(x)) }
    setSparar(false)
  }
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Tyck till om Styrsam"
        ingress="Skriv vad som är krångligt, vad som saknas eller vad som inte fungerar. Det går till oss som bygger Styrsam, inte till styrelsen." />
      {skickat ? (
        <Kort ton="klar">
          <p className="flex items-start gap-2 font-bold" data-test="synpunkt-tack"><Ikon namn="klar" className="mt-1 size-5 shrink-0" />
            {arVisning ? 'I Prova utan konto skickas ingenting. I den riktiga appen går synpunkten till oss som bygger Styrsam.' : 'Tack. Synpunkten har kommit fram till oss som bygger Styrsam.'}</p>
          {!arVisning && skickat.svar && <p className="mt-2 max-w-prose">Vi svarar till e-postadressen du loggar in med.</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Knapp onClick={() => setSkickat(null)}>Skriv en till</Knapp>
            <Knapp variant="lank" onClick={() => ga('idag')}>Gå till Idag</Knapp>
          </div>
        </Kort>
      ) : (
        <form onSubmit={skicka} noValidate className="max-w-xl space-y-6" data-test="tyck-till">
          {forra && <UtkastRad borjaOm={() => { slang(); setText(''); setForra(null) }} />}
          <Falt etikett="Vad gäller det?">
            <select className={inmatning} value={sida} onChange={(e) => setSida(e.target.value)}>
              {DELAR.map(([id, namn]) => <option key={id} value={id}>{namn}</option>)}
            </select>
          </Falt>
          <Falt etikett="Din synpunkt" hjalp="Skriv som du skulle säga det. Skriv inte personnummer eller uppgifter om enskilda medlemmar.">
            <textarea rows={6} className={inmatning} required minLength={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          </Falt>
          <label className="flex min-h-12 items-start gap-3">
            <input type="checkbox" checked={svar} onChange={(e) => setSvar(e.target.checked)} className="mt-1 size-6 shrink-0 accent-[var(--c-ink)]" />
            <span><span className="font-bold">Jag vill ha svar</span><span className="block text-muted">Vi svarar till e-postadressen du loggar in med.</span></span>
          </label>
          <FelRad text={fel} />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Knapp type="submit" variant="primar" disabled={sparar}>Skicka synpunkten</Knapp>
            <Knapp variant="lank" onClick={() => ga('meny')}>Avbryt</Knapp>
          </div>
        </form>
      )}
      <p className="mt-8 max-w-prose text-muted">Med synpunkten sparas ditt namn, din roll och föreningens namn, så att vi förstår vad den gäller. Den tas bort efter två år.</p>
      <Kontakt rubrik="Behöver ni hjälp nu?" />
    </div>
  )
}
