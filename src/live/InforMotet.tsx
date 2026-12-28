import { useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Markning, useApp } from '../ui'
import {
  laggTillHandling, sparaAnteckning, svaraMote, taBortHandling, STYRELSEROLLER,
  type Dok, type Handling, type InforMotet, type Ledamot, type Mig, type Mote,
} from './data'
import { beslutsforText, svarslage, type Sittande } from './infor'
import { moteRubrik } from './genvag'
import { oppnaFil } from './hjalp'
import { Paminn } from './Paminn'
import { felText } from './text'
import { Bordet, type Plats } from './Bilder'

// Inför mötet: vilka som kommer, handlingarna till punkterna och den egna anteckningen.
// Svaren och handlingarna ser hela styrelsen och revisorn. Anteckningen ser bara den som skrev den.

const uppraknat = (l: string[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} och ${l[l.length - 1]}`)
const medRoll = (l: Sittande) => (l.roll === 'suppleant' ? `${l.namn}, suppleant` : l.namn)

// Handlingarna som rader i kallelsen. Dokumenten ligger kvar i Styrsam: kallelsen säger bara vad som finns.
export function handlingarText(dagordning: string[], handlingar: Handling[]): string[] {
  const rader: string[] = []
  dagordning.forEach((p, i) => {
    for (const h of handlingar.filter((x) => x.punkt === p)) {
      rader.push(`Punkt ${i + 1}: ${[h.titel ? `${h.titel} (dokument i Styrsam)` : '', h.text ?? ''].filter(Boolean).join('. ')}`)
    }
  })
  return rader
}

export function Vilkakommer({ m, mig, farSkriva, infor, styrelsen, klar }: {
  m: Mote; mig: Mig; farSkriva: boolean; infor: InforMotet; styrelsen: Ledamot[]; klar: (text: string) => void
}) {
  const { meddelaFel } = useApp()
  const [kanInte, setKanInte] = useState(false)
  const [andrar, setAndrar] = useState(false)
  const [kommentar, setKommentar] = useState('')
  const [arbetar, setArbetar] = useState(false)
  const svar = infor.svar.filter((s) => s.moteId === m.id)
  const lage = svarslage(styrelsen, svar)
  const mitt = svar.find((s) => s.personId === mig.personId)
  const antalSvar = lage.kommer.length, vantar = lage.inteSvarat.length
  // Stolarna står i styrelsens ordning, så att ingen byter plats när svaren kommer in.
  const stolar: Plats[] = [
    ...lage.kommer.map((l): Plats => ({ id: l.personId, namn: l.namn, lage: 'ja' })),
    ...lage.kommerInte.map((l): Plats => ({ id: l.personId, namn: l.namn, lage: 'nej' })),
    ...lage.inteSvarat.map((l): Plats => ({ id: l.personId, namn: l.namn, lage: 'vantar' })),
  ].sort((a, b) => styrelsen.findIndex((l) => l.personId === a.id) - styrelsen.findIndex((l) => l.personId === b.id))
  const borjat = new Date(`${m.datum}T${m.tid}`).getTime() < Date.now()
  const farSvara = farSkriva && !!mig.roll && STYRELSEROLLER.includes(mig.roll) && !borjat

  const svara = async (s: 'kommer' | 'kommer_inte') => {
    setArbetar(true)
    try {
      await svaraMote(m.id, s, s === 'kommer_inte' ? kommentar : '')
      setKanInte(false); setAndrar(false); setKommentar('')
      klar(s === 'kommer' ? 'Du har svarat att du kommer. Hela styrelsen ser svaret.' : 'Du har svarat att du inte kan komma. Hela styrelsen ser svaret.')
    } catch (e) { meddelaFel(`Svaret sparades inte. ${felText(e)}`) }
    setArbetar(false)
  }

  return (
    <div className="mt-6 border-t border-line pt-5" data-test="mote-svar">
      <h3 className="font-bold">Vilka kommer</h3>
      {farSvara && (kanInte ? (
        <form className="mt-3 max-w-xl" onSubmit={(e) => { e.preventDefault(); svara('kommer_inte') }}>
          <Falt etikett="Hälsning till styrelsen" hjalp="Frivilligt. Till exempel att du är bortrest, eller vad du tycker i en fråga.">
            <input className={inmatning} maxLength={200} value={kommentar} onChange={(e) => setKommentar(e.target.value)} />
          </Falt>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Knapp type="submit" disabled={arbetar}>Svara att jag inte kan komma</Knapp>
            <Knapp variant="lank" onClick={() => setKanInte(false)}>Avbryt</Knapp>
          </div>
        </form>
      ) : mitt && !andrar ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1">
          <Markning ton={mitt.svar === 'kommer' ? 'klar' : 'neutral'}>{mitt.svar === 'kommer' ? <><Ikon namn="klar" className="size-4" />Du har svarat att du kommer</> : 'Du har svarat att du inte kan komma'}</Markning>
          <Knapp variant="lank" onClick={() => setAndrar(true)}>Ändra svaret</Knapp>
        </div>
      ) : (
        <div className="mt-2">
          <p>Kommer du på mötet?</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
            <Knapp disabled={arbetar} onClick={() => svara('kommer')}>Jag kommer</Knapp>
            <Knapp disabled={arbetar} onClick={() => { setKommentar(mitt?.kommentar ?? ''); setKanInte(true) }}>Jag kan inte komma</Knapp>
            {andrar && <Knapp variant="lank" onClick={() => setAndrar(false)}>Avbryt</Knapp>}
          </div>
        </div>
      ))}
      <div className="bordrad">
      <Bordet stolar={stolar} rubrik={antalSvar === 0 ? 'Ingen än' : antalSvar === 1 ? 'En kommer' : `${antalSvar} kommer`} under={vantar === 0 ? 'alla har svarat' : vantar === 1 ? 'en har inte svarat' : `${vantar} har inte svarat`} />
      <dl className="mt-4 space-y-1" data-test="mote-svarslista">
        {lage.kommer.length > 0 && <div><dt className="inline font-bold">Kommer: </dt><dd className="inline">{uppraknat(lage.kommer.map(medRoll))}.</dd></div>}
        {lage.kommerInte.length > 0 && <div><dt className="inline font-bold">Kan inte: </dt><dd className="inline">{uppraknat(lage.kommerInte.map((l) => (l.kommentar ? `${medRoll(l)} (${l.kommentar.replace(/[.!]+$/, '')})` : medRoll(l))))}.</dd></div>}
        {lage.inteSvarat.length > 0 && <div><dt className="inline font-bold">Har inte svarat: </dt><dd className="inline">{uppraknat(lage.inteSvarat.map(medRoll))}.</dd></div>}
      </dl>
      </div>
      {lage.ordinarie > 0 && (
        <p className={`mt-3 max-w-prose text-help ${lage.allaSvarat && !lage.beslutsfort ? 'flex items-start gap-2 font-bold text-ink' : 'text-muted'}`} data-test="mote-beslutsfort">
          {lage.allaSvarat && !lage.beslutsfort && <Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />}{beslutsforText(lage)}
        </p>
      )}
      {farSvara && m.kallelseSkickad && mig.forening && <Paminn foreningId={mig.forening.id} minNamn={mig.namn} etikett="Påminn dem som inte har svarat" om={{ typ: 'kallelse', mote: moteRubrik(m) }}
        vem={lage.inteSvarat.filter((l) => l.personId !== mig.personId)} />}
      {farSvara && <p className="mt-1 max-w-prose text-help text-muted">Flyttas mötet till en annan dag eller tid nollställs svaren.</p>}
    </div>
  )
}

type Oppen = { typ: 'handling' | 'anteckning'; punkt: string } | null

export function Dagordning({ m, farSkriva, infor, dokument, klar }: {
  m: Mote; farSkriva: boolean; infor: InforMotet; dokument: Dok[]; klar: (text: string) => void
}) {
  const { meddelaFel } = useApp()
  const [oppen, setOppen] = useState<Oppen>(null)
  const [dokId, setDokId] = useState('')
  const [text, setText] = useState('')
  const [arbetar, setArbetar] = useState(false)
  const [brist, setBrist] = useState('')
  const handlingar = infor.handlingar.filter((h) => h.moteId === m.id)
  const anteckningar = infor.anteckningar.filter((a) => a.moteId === m.id)
  const punkter = [...new Set(m.dagordning)]
  const losa = [...handlingar.filter((h) => !punkter.includes(h.punkt)).map((h) => h.punkt), ...anteckningar.filter((a) => !punkter.includes(a.punkt)).map((a) => a.punkt)]
  const valbara = dokument.filter((d) => !d.borttagen)

  const oppna = (typ: 'handling' | 'anteckning', punkt: string) => {
    setOppen({ typ, punkt }); setDokId(''); setBrist('')
    setText(typ === 'anteckning' ? anteckningar.find((a) => a.punkt === punkt)?.text ?? '' : '')
  }
  const bytPunkt = (punkt: string) => {
    if (!oppen) return
    if (oppen.typ === 'anteckning') setText(anteckningar.find((a) => a.punkt === punkt)?.text ?? '')
    setOppen({ ...oppen, punkt })
  }
  const gor = async (f: () => Promise<void>, klart: string, felet: string) => {
    setArbetar(true); setBrist('')
    try { await f(); setOppen(null); klar(klart) } catch (e) { meddelaFel(`${felet} ${felText(e)}`) }
    setArbetar(false)
  }
  const spara = (e: React.FormEvent) => {
    e.preventDefault()
    if (!oppen) return
    if (oppen.typ === 'handling') {
      if (!dokId && !text.trim()) { setBrist('Välj ett dokument eller skriv en kort text.'); return }
      void gor(() => laggTillHandling(m.id, oppen.punkt, dokId || null, text), 'Handlingen ligger vid punkten. Hela styrelsen ser den.', 'Handlingen sparades inte.')
    } else {
      const fanns = anteckningar.some((a) => a.punkt === oppen.punkt)
      if (!text.trim() && !fanns) { setBrist('Skriv anteckningen först.'); return }
      void gor(() => sparaAnteckning(m.id, oppen.punkt, text), text.trim() ? 'Anteckningen är sparad. Bara du ser den.' : 'Anteckningen är borttagen.', 'Anteckningen sparades inte.')
    }
  }
  const visaHandling = (h: Handling) => (
    <li key={h.id} className="rounded-card border border-line bg-bg px-4 py-3" data-test="handling">
      <p className="font-bold">Handling</p>
      {h.titel && (h.filvag
        ? <button type="button" className="flex min-h-11 items-center text-left font-bold underline decoration-line decoration-2 underline-offset-4" onClick={() => oppnaFil(h.filvag!, meddelaFel)}>{h.titel}<span className="sr-only">, öppna dokumentet</span></button>
        : <p>{h.titel} (dokumentet ligger i papperskorgen)</p>)}
      {h.text && <p className="whitespace-pre-line">{h.text}</p>}
      {farSkriva && <button type="button" disabled={arbetar} className="flex min-h-11 items-center text-muted underline decoration-line decoration-2 underline-offset-4"
        onClick={() => gor(() => taBortHandling(h.id), 'Handlingen är borttagen från punkten.', 'Handlingen togs inte bort.')}>Ta bort<span className="sr-only"> handlingen {h.titel ?? h.text}</span></button>}
    </li>
  )
  const visaAnteckning = (punkt: string) => {
    const a = anteckningar.find((x) => x.punkt === punkt)
    if (!a) return null
    return (
      <li className="rounded-card border border-dashed border-kontroll px-4 py-3" data-test="anteckning">
        <p className="font-bold">Din anteckning, som bara du ser</p>
        <p className="whitespace-pre-line">{a.text}</p>
        {farSkriva && <button type="button" className="flex min-h-11 items-center text-muted underline decoration-line decoration-2 underline-offset-4"
          onClick={() => oppna('anteckning', punkt)}>Ändra<span className="sr-only"> anteckningen till {punkt}</span></button>}
      </li>
    )
  }
  const under = (punkt: string) => {
    const hs = handlingar.filter((h) => h.punkt === punkt), a = visaAnteckning(punkt)
    return hs.length || a ? <ul className="mt-2 mb-3 space-y-2 text-help">{hs.map(visaHandling)}{a}</ul> : null
  }

  return (
    <>
      <h3 className="mt-6 font-bold">Dagordning</h3>
      <ol className="mt-2 list-decimal space-y-1 pl-6" data-test="dagordning">{m.dagordning.map((p, i) => <li key={i}>{p}{m.dagordning.indexOf(p) === i && under(p)}</li>)}</ol>
      {losa.length > 0 && (
        <div className="mt-4" data-test="handlingar-losa">
          <p className="font-bold">Hör till en punkt som har ändrats</p>
          {[...new Set(losa)].map((p) => <div key={p} className="mt-2"><p className="text-help text-muted">{p}</p>{under(p)}</div>)}
        </div>
      )}
      {farSkriva && (oppen ? (
        <form noValidate className="mt-5 max-w-xl rounded-card border border-line p-4 sm:p-5" onSubmit={spara} data-test={oppen.typ === 'handling' ? 'handling-form' : 'anteckning-form'}>
          <p className="font-bold">{oppen.typ === 'handling' ? 'Lägg en handling vid en punkt' : 'Egen anteckning inför mötet'}</p>
          <p className="mt-1 text-help text-muted">{oppen.typ === 'handling'
            ? 'Ett dokument som redan ligger under Dokument, en kort text eller båda. Hela styrelsen och revisorn ser handlingen.'
            : 'Bara du ser anteckningen. Den följer inte med i kallelsen eller protokollet, och den står inte i loggen.'}</p>
          <div className="mt-4 space-y-4">
            <Falt etikett="Punkt på dagordningen">
              <select className={inmatning} value={oppen.punkt} onChange={(e) => bytPunkt(e.target.value)}>
                {punkter.map((p, i) => <option key={p} value={p}>{i + 1}. {p.length > 70 ? `${p.slice(0, 67)}…` : p}</option>)}
              </select>
            </Falt>
            {oppen.typ === 'handling' && (
              <Falt etikett="Dokument" hjalp={valbara.length ? undefined : 'Det finns inga dokument än. Lägg in dokumentet under Dokument och avtal först, eller skriv en text här.'}>
                <select required={!text.trim()} className={inmatning} value={dokId} onChange={(e) => setDokId(e.target.value)}>
                  <option value="">Inget dokument</option>
                  {valbara.map((d) => <option key={d.id} value={d.id}>{d.titel}</option>)}
                </select>
              </Falt>
            )}
            <Falt etikett={oppen.typ === 'handling' ? 'Kort text' : 'Anteckning'} hjalp={oppen.typ === 'handling' ? 'Till exempel vad styrelsen ska ta ställning till.' : 'Töm rutan och spara för att ta bort anteckningen.'}>
              <textarea required={oppen.typ !== 'handling' && !anteckningar.some((a) => a.punkt === oppen.punkt)} className={`${inmatning} min-h-28`} maxLength={oppen.typ === 'handling' ? 1000 : 2000} value={text} onChange={(e) => setText(e.target.value)} />
            </Falt>
          </div>
          {brist && <p className="mt-4 font-bold text-err" role="alert">{brist}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Knapp type="submit" disabled={arbetar}>{oppen.typ === 'handling' ? 'Lägg till handlingen' : 'Spara anteckningen'}</Knapp>
            <Knapp variant="lank" onClick={() => setOppen(null)}>Avbryt</Knapp>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3" data-test="infor-knappar">
          <Knapp ikon="dokument" onClick={() => oppna('handling', punkter[0] ?? '')}>Lägg till en handling</Knapp>
          <Knapp variant="lank" onClick={() => oppna('anteckning', punkter[0] ?? '')}>Skriv en egen anteckning</Knapp>
        </div>
      ))}
    </>
  )
}
