import { useState } from 'react'
import { angraTid, Falt, inmatning, Knapp, Mer, useApp } from '../ui'
import { andraAvtal, avtalInteUppsagt, avtalUppsagt, taBortAvtal, type LiveAvtal } from './data'
import { avtalFel, LOPER, PERIODER, periodText, tillUppgifter, tillVal, type Avtalsval } from './avtal'
import { avtalsdag, uppsagningText } from './hjalp'
import { FelRad } from './FelRad'
import { dagarTill, felText } from './text'

// Det Styrsam behöver veta om ett avtal för att påminna rätt dag. Samma fält när avtalet läggs in och när det ändras.
export function Avtalsfalt({ v, satt }: { v: Avtalsval; satt: (nytt: Partial<Avtalsval>) => void }) {
  const perioder = v.period && !PERIODER.includes(Number(v.period)) ? [...PERIODER, Number(v.period)].sort((a, b) => a - b) : PERIODER
  return (
    <>
      <Falt etikett="Vem avtalet är med">
        <input required value={v.motpart} onChange={(e) => satt({ motpart: e.target.value })} maxLength={200} className={inmatning} />
      </Falt>
      <Falt etikett="Vad som händer när avtalstiden är slut" hjalp="Står ofta under avtalstid, förlängning eller uppsägning.">
        <select value={v.loper} onChange={(e) => satt({ loper: e.target.value as Avtalsval['loper'] })} className={inmatning} data-test="avtal-loper">
          {(Object.keys(LOPER) as Avtalsval['loper'][]).map((k) => <option key={k} value={k}>{LOPER[k]}</option>)}
        </select>
      </Falt>
      {v.loper !== 'tillsvidare' && (
        <Falt etikett="När avtalet löper ut" hjalp={v.loper === 'forlangs' ? 'Slutet på avtalstiden som står i avtalet. Styrsam räknar själv vidare från den dagen.' : 'Slutet på avtalstiden som står i avtalet.'}>
          <input type="date" required value={v.slut} onChange={(e) => satt({ slut: e.target.value })} className={inmatning} />
        </Falt>
      )}
      {v.loper === 'forlangs' && (
        <Falt etikett="Hur länge det förlängs varje gång">
          <select value={v.period} onChange={(e) => satt({ period: e.target.value })} className={inmatning} data-test="avtal-period">
            <option value="">Vet inte än</option>
            {perioder.map((m) => <option key={m} value={m}>{periodText(m).replace(/^./, (x) => x.toUpperCase())}</option>)}
          </select>
        </Falt>
      )}
      {v.loper !== 'upphor' && (
        <Falt etikett="Uppsägningstid i månader" hjalp={v.loper === 'forlangs' ? 'Styrsam räknar ut sista dagen att säga upp och visar den på Idag i god tid.' : undefined}>
          <input inputMode="numeric" value={v.tid} onChange={(e) => satt({ tid: e.target.value.replace(/\D/g, '').slice(0, 3) })} className={inmatning} />
        </Falt>
      )}
    </>
  )
}

function AndraAvtal({ a, klar }: { a: LiveAvtal; klar: (text?: string) => void }) {
  const [v, setV] = useState(() => tillVal(a))
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const f = avtalFel(v)
    if (f) { setFel(f); return }
    setFel(''); setSparar(true)
    try { await andraAvtal(a.id, tillUppgifter(v)); klar(`Avtalet med ${v.motpart.trim()} är ändrat.`) }
    catch (err) { setFel(`Avtalet ändrades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form onSubmit={spara} noValidate className="space-y-5" data-test="andra-avtal">
      <h3 className="font-bold">Ändra avtalet med {a.motpart}</h3>
      <Avtalsfalt v={v} satt={(nytt) => setV((x) => ({ ...x, ...nytt }))} />
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara ändringarna'}</Knapp>
        <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
      </div>
    </form>
  )
}

// Avtalen och dagen de ska sägas upp. Uppsagda och utgångna avtal ligger sist, hopfällda.
export function Avtalslista({ avtal, farSkriva, senare, andrat }: {
  avtal: LiveAvtal[]; farSkriva: boolean; andrat: () => void
  senare: (id: string, text: string, gor: () => Promise<void>, angrat: string) => void
}) {
  const { meddela, meddelaFel } = useApp()
  const [andrar, setAndrar] = useState('')
  const [tarBort, setTarBort] = useState('')
  const [arbetar, setArbetar] = useState('')
  const avslutat = (a: LiveAvtal) => !!a.uppsagd || (!a.forlangs && !!a.loperTill && dagarTill(a.loperTill) < -30)
  const lopande = avtal.filter((a) => !avslutat(a)).sort((x, y) => (avtalsdag(x) ?? '9999').localeCompare(avtalsdag(y) ?? '9999'))
  const avslutade = avtal.filter(avslutat)
  const gor = async (a: LiveAvtal, f: () => Promise<void>, text: string) => {
    setArbetar(a.id)
    try { await f(); meddela(text); setTarBort(''); andrat() } catch (e) { meddelaFel(`Det gick inte att spara. ${felText(e)}`) }
    setArbetar('')
  }
  const mer = (a: LiveAvtal) => (
    <Mer om={`avtalet med ${a.motpart}`}>
      <Knapp variant="lank" onClick={() => { setAndrar(a.id); setTarBort('') }}>Ändra avtalet<span className="sr-only"> med {a.motpart}</span></Knapp>
      <Knapp variant="lank" onClick={() => setTarBort(a.id)}>Ta bort<span className="sr-only"> avtalet med {a.motpart}</span></Knapp>
    </Mer>
  )
  const rad = (a: LiveAvtal) => {
    const nar = avtalsdag(a), d = nar ? dagarTill(nar) : null
    if (andrar === a.id) return <li key={a.id} data-traff={a.id}><AndraAvtal a={a} klar={(text) => { setAndrar(''); if (text) { meddela(text); andrat() } }} /></li>
    return (
      <li key={a.id} data-traff={a.id} data-test="avtal-rad">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <span className="min-w-48 flex-1">
            <span className="block font-bold">{a.motpart}</span>
            <span className={`text-help ${d !== null && d <= 30 ? 'font-bold text-err' : 'text-muted'}`}>{uppsagningText(a)}</span>
          </span>
          {farSkriva && (a.uppsagd
            ? <Knapp variant="lank" disabled={arbetar === a.id} onClick={() => gor(a, () => avtalInteUppsagt(a.id), `Avtalet med ${a.motpart} är tillbaka bland dem som löper.`)}>Det är inte uppsagt<span className="sr-only">: {a.motpart}</span></Knapp>
            : a.forlangs && <Knapp onClick={() => senare(a.id, `Avtalet med ${a.motpart} markeras som uppsagt om ${angraTid()}. Spara bekräftelsen på uppsägningen som ett dokument.`,
                () => avtalUppsagt(a.id), 'Det är redan sparat som uppsagt.')}>Det är uppsagt<span className="sr-only">: {a.motpart}</span></Knapp>)}
        </div>
        {farSkriva && (tarBort === a.id ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="font-bold">Ta bort avtalet ur listan? Dokumentet ligger kvar.</span>
            <Knapp disabled={arbetar === a.id} onClick={() => gor(a, () => taBortAvtal(a.id), `Avtalet med ${a.motpart} är borttaget. Dokumentet ligger kvar.`)}>Ja, ta bort</Knapp>
            <Knapp variant="lank" onClick={() => setTarBort('')}>Avbryt</Knapp>
          </div>
        ) : mer(a))}
      </li>
    )
  }
  return (
    <section aria-labelledby="avtal-rubrik" className="mb-10">
      <h2 id="avtal-rubrik" className="text-h3">Avtal och när de ska sägas upp</h2>
      {lopande.length > 0 ? <ul className="mt-3 ark">{lopande.map(rad)}</ul> : <p className="mt-2 text-muted">Inget avtal löper just nu.</p>}
      {avslutade.length > 0 && (
        <details className="mt-4" data-test="avslutade-avtal" open={avslutade.some((a) => a.id === andrar || a.id === tarBort) || undefined}>
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Uppsagda och utgångna avtal: {avslutade.length}</summary>
          <ul className="mt-3 ark">{avslutade.map(rad)}</ul>
        </details>
      )}
    </section>
  )
}
