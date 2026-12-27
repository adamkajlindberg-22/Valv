import { useState } from 'react'
import { Falt, inmatning, Knapp, useApp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import { HANDELSETYPER, lokalIdag, loggaHandelse, nyttArende, type Dok, type Handelse, type LiveArende } from './data'
import { oppnaFil, skydda } from './hjalp'
import { datumIhop as datumMedAr, felText } from './text'
import { pappersark, skrivUtPapper } from './papper.ts'

// Händelseloggen på ett ärende: vad som hände, när, och vem som skrev det. En rad går inte att ändra.
// Den är till för ärenden som drar ut på tiden, som en störning, där styrelsen behöver kunna visa vad den har gjort.

const POPUP = 'Webbläsaren stoppade fönstret med händelseloggen. Tillåt fönster från Styrsam och försök igen.'

function skrivUt(flik: Window | null, foreningNamn: string, a: LiveArende, nr: string, rader: Handelse[], namn: (id: string | null) => string) {
  const lista = rader.map((h) => `<tr><td>${skydda(datumMedAr(h.datum))}</td><td>${skydda(HANDELSETYPER[h.typ] ?? 'Annat')}</td><td>${skydda(h.text)}${h.titel ? `<br><span class="liten">Dokument: ${skydda(h.titel)}</span>` : ''}<br><span class="liten">Skrivet ${skydda(datumMedAr(h.skapad.slice(0, 10)))} av ${skydda(namn(h.av))}</span></td></tr>`).join('')
  return skrivUtPapper(flik, pappersark({
    titel: `Händelselogg, ärende ${nr}`, forening: foreningNamn, hoger: `Utskrivet ${datumMedAr(lokalIdag())}`,
    extra: 'table{width:100%;border-collapse:collapse;margin:5mm 0}tr{break-inside:avoid}td{vertical-align:top;padding:2.5mm 3mm 2.5mm 0;border-top:.6pt solid #999}td:first-child{white-space:nowrap}',
    kropp: `<h1>Händelselogg</h1>
<p>Ärende ${skydda(nr)}: ${skydda(a.rubrik)}<br>Kom in ${skydda(datumMedAr(a.skapad.slice(0, 10)))}${a.avsandare ? ` från ${skydda(a.avsandare)}` : ''}</p>
${a.meddelande ? `<p>${skydda(a.meddelande)}</p>` : ''}
<table>${lista}</table>
<p class="liten">Raderna är skrivna av styrelsen i Styrsam. En rad går inte att ändra eller ta bort i efterhand.</p>`,
  }))
}

export function Handelselogg({ a, nr, rader, dokument, namn, foreningNamn, farSkriva, klar, skriver = false, setSkriver = () => {} }: {
  a: LiveArende; nr: string; rader: Handelse[]; dokument: Dok[]; namn: (id: string | null) => string; foreningNamn: string; farSkriva: boolean; klar: (text: string) => void
  // Formuläret öppnas från ärendets Mer när loggen är tom, och annars här under loggen.
  skriver?: boolean; setSkriver?: (v: boolean) => void
}) {
  const { meddela, meddelaFel } = useApp()
  const idag = lokalIdag()
  const [datum, setDatum] = useState(idag)
  const [typ, setTyp] = useState('samtal')
  const [forra, setForra] = useState(() => hamtaUtkast<{ text: string }>(`handelse:${a.id}`))
  const [text, setText] = useState(forra?.text ?? '')
  const slang = useUtkast(`handelse:${a.id}`, { text }, text.trim() !== '')
  const [dokId, setDokId] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const valbara = dokument.filter((d) => !d.borttagen)

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!datum || datum > idag) { setFel('Välj dagen då det hände. Den kan inte ligga i framtiden.'); return }
    if (text.trim().length < 3) { setFel('Skriv vad som hände.'); return }
    setFel(''); setSparar(true)
    try {
      await loggaHandelse(a.id, { datum, typ, text, dokumentId: dokId || null })
      slang(); setForra(null)
      setSkriver(false); setText(''); setDokId(''); setDatum(idag)
      klar('Händelsen står i loggen. Den går inte att ändra i efterhand.')
    } catch (err) { setFel(`Händelsen sparades inte. ${felText(err)}`) }
    setSparar(false)
  }

  if (rader.length === 0 && !(farSkriva && skriver)) return null
  return (
    <div className="mt-4" data-test="handelselogg">
      {rader.length > 0 && (
        <>
          <p className="font-bold">Händelselogg</p>
          <ol className="mt-2 max-w-prose space-y-3 border-l-2 border-line pl-4">
            {rader.map((h) => (
              <li key={h.id} data-test="handelse">
                <p className="text-help text-muted">{datumMedAr(h.datum)}. {HANDELSETYPER[h.typ] ?? 'Annat'}. Skrivet av {namn(h.av)}.</p>
                <p className="whitespace-pre-line">{h.text}</p>
                {h.titel && (h.filvag
                  ? <button type="button" className="inline-flex min-h-11 items-center font-bold underline decoration-line decoration-2 underline-offset-4" onClick={() => oppnaFil(h.filvag!, meddelaFel)}>{h.titel}<span className="sr-only">, öppna dokumentet</span></button>
                  : <p className="text-help text-muted">{h.titel} (dokumentet ligger i papperskorgen)</p>)}
              </li>
            ))}
          </ol>
        </>
      )}
      {skriver ? (
        <form className="mt-4 max-w-xl rounded-card border border-line p-4 sm:p-5" onSubmit={spara} noValidate data-test="handelse-form">
          <p className="font-bold">Skriv i händelseloggen</p>
          <p className="mt-1 text-help text-muted">Skriv vad som hände, inte vad du tror. En rad går inte att ändra eller ta bort i efterhand. Blir något fel skriver du en ny rad som rättar.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Falt etikett="Dag då det hände"><input type="date" required max={idag} className={inmatning} value={datum} onChange={(e) => setDatum(e.target.value)} /></Falt>
            <Falt etikett="Vad som hände">
              <select className={inmatning} value={typ} onChange={(e) => setTyp(e.target.value)}>
                {Object.entries(HANDELSETYPER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Falt>
          </div>
          <div className="mt-4 space-y-4">
            {forra && <UtkastRad borjaOm={() => { slang(); setText(''); setForra(null) }} />}
            <Falt etikett="Vad som sades eller gjordes" hjalp="Till exempel vem du talade med, vad ni kom överens om och vad som ska hända sedan.">
              <textarea className={`${inmatning} min-h-28`} required minLength={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
            </Falt>
            {valbara.length > 0 && (
              <Falt etikett="Dokument" hjalp="Frivilligt. Till exempel ett brev som styrelsen har skickat. Det ska först ligga under Dokument.">
                <select className={inmatning} value={dokId} onChange={(e) => setDokId(e.target.value)}>
                  <option value="">Inget dokument</option>
                  {valbara.map((d) => <option key={d.id} value={d.id}>{d.titel}</option>)}
                </select>
              </Falt>
            )}
          </div>
          {fel && <p className="mt-3 font-bold text-err" role="alert">{fel}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Knapp type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara händelsen'}</Knapp>
            <Knapp variant="lank" onClick={() => { setSkriver(false); setFel('') }}>Avbryt</Knapp>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-0">
          {farSkriva && <Knapp variant="lank" onClick={() => setSkriver(true)}>Skriv i händelseloggen<span className="sr-only"> för ärende {nr}</span></Knapp>}
          {rader.length > 0 && <Knapp variant="lank" onClick={() => { if (!skrivUt(window.open('', '_blank'), foreningNamn, a, nr, rader, namn)) meddela(POPUP) }}>Skriv ut händelseloggen<span className="sr-only"> för ärende {nr}</span></Knapp>}
        </div>
      )}
    </div>
  )
}

const KATEGORIER: [string, string][] = [['storning', 'Störning'], ['felanmalan', 'Felanmälan'], ['fraga', 'Fråga'], ['andrahand', 'Andrahand'], ['renovering', 'Ombyggnad'], ['overlatelse', 'Överlåtelse'], ['ovrigt', 'Annat']]

// Styrelsen lägger upp ett ärende själv, när någon har ringt eller sagt något i trappan.
export function NyttArende({ foreningId, klar }: { foreningId: string; klar: (text?: string) => void }) {
  const nyckel = `nytt-arende:${foreningId}`
  const [forra, setForra] = useState(() => hamtaUtkast<{ rubrik: string; kategori: string; text: string; fran: string; kontakt: string }>(nyckel))
  const [rubrik, setRubrik] = useState(forra?.rubrik ?? '')
  const [kategori, setKategori] = useState(forra?.kategori ?? 'storning')
  const [text, setText] = useState(forra?.text ?? '')
  const [fran, setFran] = useState(forra?.fran ?? '')
  const [kontakt, setKontakt] = useState(forra?.kontakt ?? '')
  const slang = useUtkast(nyckel, { rubrik, kategori, text, fran, kontakt }, [rubrik, text, fran, kontakt].some((x) => x.trim() !== ''))
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (rubrik.trim().length < 3) { setFel('Skriv kort vad ärendet gäller.'); return }
    setFel(''); setSparar(true)
    try {
      await nyttArende(foreningId, { rubrik, kategori, text, fran, kontakt })
      slang()
      klar(`Ärendet ”${rubrik.trim()}” är upplagt. Skriv i händelseloggen vad som händer sedan.`)
    } catch (err) { setFel(`Ärendet sparades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form className="mb-8 kort max-w-2xl rounded-card border border-line bg-card p-5 sm:p-6" onSubmit={spara} noValidate data-test="nytt-arende">
      <p className="font-bold">Lägg upp ett ärende själv</p>
      <p className="mt-1 text-help text-muted">När någon har ringt eller sagt något i trappan. Ärendet får en händelselogg, där styrelsen skriver vad som sägs och görs.</p>
      <div className="mt-4 space-y-4">
        {forra && <UtkastRad borjaOm={() => { slang(); setRubrik(''); setKategori('storning'); setText(''); setFran(''); setKontakt(''); setForra(null) }} />}
        <Falt etikett="Vad ärendet gäller" hjalp="Till exempel Hög musik på nätterna i trapphus B."><input className={inmatning} required minLength={3} maxLength={120} value={rubrik} onChange={(e) => setRubrik(e.target.value)} /></Falt>
        <Falt etikett="Slag av ärende">
          <select className={inmatning} value={kategori} onChange={(e) => setKategori(e.target.value)}>{KATEGORIER.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Falt>
        <Falt etikett="Vad som sades" hjalp="Frivilligt."><textarea className={`${inmatning} min-h-24`} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></Falt>
        <div className="grid gap-4 sm:grid-cols-2">
          <Falt etikett="Vem det kom från" hjalp="Frivilligt."><input className={inmatning} maxLength={100} value={fran} onChange={(e) => setFran(e.target.value)} /></Falt>
          <Falt etikett="Telefon eller e-post" hjalp="Frivilligt."><input className={inmatning} maxLength={200} value={kontakt} onChange={(e) => setKontakt(e.target.value)} /></Falt>
        </div>
      </div>
      {fel && <p className="mt-3 font-bold text-err" role="alert">{fel}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Knapp type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Lägg upp ärendet'}</Knapp>
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}
