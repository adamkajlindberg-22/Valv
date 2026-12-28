import { useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Markning, Sidhuvud, Skelett, useApp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import { hamtaStamma, kallelsenSkickad, lokalIdag, planeraStamma, sparaMotion, sparaYttrande, type Motion, type Stamma } from './data'
import { dagarText, dagarTill, datumIhop as datumMedAr, felText, klockan } from './text'
import { DAGORDNING, stammansFrister, type Frist } from './stamma'
import { FelRad } from './FelRad'
import { pappersark, skrivUtPapper } from './papper.ts'

const VECKOR: [number, string][] = [[2, 'Två veckor före'], [3, 'Tre veckor före'], [4, 'Fyra veckor före'], [6, 'Sex veckor före']]
const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const POPUP = 'Webbläsaren stoppade fönstret med kallelsen. Tillåt fönster från Styrsam och försök igen.'

const narText = (datum: string) => {
  const d = dagarTill(datum)
  if (d < 0) return `för ${dagarText(-d)} sedan`
  if (d === 0) return 'i dag'
  return `om ${dagarText(d)}`
}

/* Stämman: dagen, fristerna som följer av den, kallelsen och motionerna. Styrsam skickar inget och röstar inte:
   kallelsen skrivs ut eller mejlas av styrelsen, och stämman hålls som föreningen brukar. */
export function StammaSida({ foreningId, foreningNamn, farSkriva }: { foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { meddela, ga } = useApp()
  const [stamma, setStamma] = useState<Stamma | null | undefined>(undefined)
  const [fel, setFel] = useState('')
  const [ny, setNy] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let borta = false
    hamtaStamma(foreningId).then((s) => { if (!borta) { setStamma(s); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const forbi = stamma ? dagarTill(stamma.datum) < 0 : false
  return (
    <>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Stämman" ingress="Dagen, fristerna, kallelsen och motionerna."
        forklaring={<>
          <p>När ni har bestämt dagen räknar Styrsam ut när årsredovisningen ska till revisorn, när kallelsen ska ut och när protokollet och årsredovisningen ska vara klara efter stämman. Fristerna läggs i Årets uppgifter och syns på Idag.</p>
          <p className="mt-3">Fristerna i lagen gäller alla bostadsrättsföreningar. Kallelsen till en ordinarie stämma ska enligt lagen ut tidigast sex och senast två veckor före stämman. Den exakta kallelsetiden och sista dag för motioner står i era stadgar, så jämför med dem. Styrsam skickar inget: ni skriver ut kallelsen eller mejlar den själva.</p>
        </>} />
      {fel && <Kort ton="varning"><p>Stämman gick inte att hämta. {fel}</p></Kort>}
      {!fel && stamma === undefined && <Skelett />}
      {stamma === null && !ny && (
        <Kort>
          <h2 className="text-h3">Ingen stämma är planerad</h2>
          <p className="mt-2 text-muted">{farSkriva ? 'Skriv in dagen, så räknar Styrsam ut fristerna före och efter.' : 'Styrelsen har inte lagt in nästa stämma än.'}</p>
          {farSkriva && <div className="mt-5"><Knapp variant="primar" onClick={() => setNy(true)}>Planera stämman</Knapp></div>}
        </Kort>
      )}
      {ny && farSkriva && (
        <Planera avbryt={() => setNy(false)} spara={async (d, frister) => {
          await planeraStamma(foreningId, d, frister)
          meddela(`Stämman ${datumMedAr(d.datum)} är sparad. Fristerna ligger i Årets uppgifter och syns på Idag en månad före.`)
          setNy(false); setVersion((v) => v + 1)
        }} />
      )}
      {stamma && !ny && (
        <Planerad stamma={stamma} foreningId={foreningId} foreningNamn={foreningNamn} farSkriva={farSkriva}
          uppdatera={() => setVersion((v) => v + 1)} />
      )}
      {stamma && forbi && farSkriva && !ny && (
        <div className="mt-8"><Knapp variant="lank" onClick={() => setNy(true)}>Planera nästa stämma</Knapp></div>
      )}
    </>
  )
}

function Planera({ spara, avbryt }: {
  spara: (d: { datum: string; tid: string; plats: string; kallelseVeckor: number; motionSistaDag: string | null; dagordning: string[] }, frister: { text: string; datum: string; typ: string }[]) => Promise<void>
  avbryt: () => void
}) {
  const [datum, setDatum] = useState('')
  const [tid, setTid] = useState('18:30')
  const [plats, setPlats] = useState('')
  const [veckor, setVeckor] = useState(2)
  const [motion, setMotion] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const frister = /^\d{4}-\d{2}-\d{2}$/.test(datum) ? stammansFrister(datum, veckor, motion || null) : []

  const skicka = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) { setFel('Skriv stämmans dag.'); return }
    if (datum < lokalIdag()) { setFel('Dagen har redan varit. Skriv dagen för nästa stämma.'); return }
    if (!/^\d{2}:\d{2}$/.test(tid)) { setFel('Skriv när stämman börjar, till exempel 18.30.'); return }
    if (motion && motion >= datum) { setFel('Sista dag för motioner måste vara före stämman.'); return }
    setFel(''); setSparar(true)
    try {
      await spara({ datum, tid, plats, kallelseVeckor: veckor, motionSistaDag: motion || null, dagordning: DAGORDNING },
        frister.filter((f) => f.id !== 'kallelse-tidigast').map((f) => ({ text: f.id === 'stamma' ? `Föreningsstämma ${klockan(tid)}${plats.trim() ? `, ${plats.trim()}` : ''}` : f.text, datum: f.datum, typ: f.typ })))
    } catch (err) { setFel(`Stämman sparades inte. ${felText(err)}`); setSparar(false) }
  }

  return (
    <form onSubmit={skicka} className="kort rounded-card border border-ink bg-card p-5 sm:p-6" noValidate>
      <h2 className="text-h3">Planera stämman</h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Falt etikett="Dag"><input type="date" required min={lokalIdag()} value={datum} onChange={(e) => setDatum(e.target.value)} className={inmatning} /></Falt>
        <Falt etikett="Klockan"><input type="time" required value={tid} onChange={(e) => setTid(e.target.value)} className={inmatning} /></Falt>
      </div>
      <div className="mt-5"><Falt etikett="Plats" hjalp="Till exempel föreningslokalen eller en adress."><input value={plats} onChange={(e) => setPlats(e.target.value)} maxLength={200} className={inmatning} /></Falt></div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Falt etikett="Kallelsen ska ut senast" hjalp="Står i stadgarna. Normalstadgarna säger två veckor.">
          <select value={veckor} onChange={(e) => setVeckor(Number(e.target.value))} className={inmatning}>
            {VECKOR.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </Falt>
        <Falt etikett="Sista dag för motioner" hjalp="Står ofta i stadgarna. Lämna tomt om de inte säger något.">
          <input type="date" value={motion} onChange={(e) => setMotion(e.target.value)} className={inmatning} />
        </Falt>
      </div>
      {frister.length > 0 && (
        <section className="mt-6" aria-live="polite">
          <h3 className="text-h4">Fristerna blir</h3>
          <FristLista frister={frister} />
        </section>
      )}
      <FelRad text={fel} />
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara stämman'}</Knapp>
        <Knapp variant="lank" onClick={avbryt}>Avbryt</Knapp>
      </div>
    </form>
  )
}

function FristLista({ frister, skickad, kort, resten }: { frister: Frist[]; skickad?: string | null; kort?: boolean; resten?: boolean }) {
  // När kallelsen är skickad behövs inte raden om när den tidigast fick skickas.
  const rader = skickad ? frister.filter((f) => f.id !== 'kallelse-tidigast') : frister
  // På sidan om stämman räcker det som kommer närmast. I formuläret syns alla, så att man ser vad dagen leder till.
  const nasta = rader.filter((f) => dagarTill(f.datum) >= 0 && !(f.id === 'kallelse' && skickad)).slice(0, 3)
  const forst = resten ? undefined : nasta[0]?.id
  if (kort && nasta.length > 0 && rader.length - nasta.length > 2) return (
    <>
      <FristLista frister={nasta} skickad={skickad} />
      <details className="mt-3" data-test="alla-frister">
        <summary className="min-h-12 cursor-pointer py-2 font-bold">{rader.length - nasta.length} frister till</summary>
        <FristLista frister={rader.filter((f) => !nasta.includes(f))} skickad={skickad} resten />
      </details>
    </>
  )
  return (
    <ol className="vagen mt-5">
      {rader.map((f) => {
        const d = dagarTill(f.datum)
        const klar = f.id === 'kallelse' && skickad
        return (
          <li key={f.id} className={klar ? 'klar' : f.id === 'stamma' ? 'malet' : d < 0 ? 'forbi' : f.id === forst ? 'nasta' : ''}>
            {klar && <Ikon namn="klar" className="vagmarke" />}
            <span className={`block text-help tabular-nums ${!klar && d >= 0 && d <= 7 ? 'font-bold text-ink' : 'text-muted'}`}>
              {datumMedAr(f.datum)}{klar ? '' : `, ${narText(f.datum)}`}
            </span>
            <span className={`block ${f.id === 'stamma' ? 'font-serif text-h4 font-semibold' : ''}`}>{f.text}</span>
            {f.grund && <span className="block text-help text-muted">{f.grund}</span>}
            {klar && <span className="mt-1 block"><Markning ton="klar">Skickad {datumMedAr(skickad!.slice(0, 10))}</Markning></span>}
          </li>
        )
      })}
    </ol>
  )
}

function Planerad({ stamma, foreningId, foreningNamn, farSkriva, uppdatera }: {
  stamma: Stamma; foreningId: string; foreningNamn: string; farSkriva: boolean; uppdatera: () => void
}) {
  const { meddela, meddelaFel } = useApp()
  const frister = stammansFrister(stamma.datum, stamma.kallelseVeckor, stamma.motionSistaDag)
  const kallelse = frister.find((f) => f.id === 'kallelse')!
  const handlingar = frister.find((f) => f.id === 'handlingar')!
  const [ny, setNy] = useState(false)
  const dagordning = stamma.dagordning.length ? stamma.dagordning : DAGORDNING

  const skrivUt = () => {
    const flik = window.open('', '_blank')
    if (!flik) { meddela(POPUP); return }
    const motionsPunkt = dagordning.findIndex((p) => /motion/i.test(p))
    const punkter = dagordning.map((p, i) => `<li>${skydda(p)}${i === motionsPunkt && stamma.motioner.length
      ? `<ul>${stamma.motioner.map((m) => `<li>Motion: ${skydda(m.rubrik)}${m.inlamnadAv ? `, från ${skydda(m.inlamnadAv)}` : ''}</li>`).join('')}</ul>` : ''}</li>`).join('')
    skrivUtPapper(flik, pappersark({
      titel: 'Kallelse till föreningsstämma', forening: foreningNamn, hoger: 'Kallelse',
      extra: `.nar{border:.8pt solid #A8853F;border-radius:2mm;padding:5mm 6mm;margin:0 0 4mm}.nar b{display:block;font:300 18pt/1.25 "Jost Variable",Jost,sans-serif}ol{columns:1}ol>li::marker{color:#555}`,
      kropp: `<h1>Kallelse till ordinarie föreningsstämma</h1>
<p>Medlemmarna i ${skydda(foreningNamn)} kallas till föreningsstämma.</p>
<p class="nar"><b>${skydda(datumMedAr(stamma.datum))} klockan ${skydda(klockan(stamma.tid))}</b>${stamma.plats ? skydda(stamma.plats) : ''}</p>
<h2>Dagordning</h2><ol>${punkter}</ol>
<div class="ihop"><p>Årsredovisningen och revisionsberättelsen finns hos styrelsen senast ${skydda(datumMedAr(handlingar.datum))}.</p>
<p>Styrelsen i ${skydda(foreningNamn)}</p></div>`,
    }))
  }

  return (
    <div className="grid gap-10">
      <Kort>
        <p className="text-help text-muted">Nästa stämma</p>
        <p className="mt-1 font-serif text-h3">{datumMedAr(stamma.datum)} klockan {klockan(stamma.tid)}</p>
        {stamma.plats && <p className="mt-1">{stamma.plats}</p>}
        <p className="mt-2 text-muted">{dagarTill(stamma.datum) < 0 ? `Stämman var ${narText(stamma.datum)}.` : `Stämman är ${narText(stamma.datum)}.`}</p>
      </Kort>

      <section>
        <h2 className="text-h3">Frister</h2>
        <FristLista frister={frister} skickad={stamma.kallelseSkickad} kort />
      </section>

      <section>
        <h2 className="text-h3">Kallelsen</h2>
        <p className="mt-1 text-muted">
          {stamma.kallelseSkickad
            ? `Kallelsen skickades ${datumMedAr(stamma.kallelseSkickad.slice(0, 10))}.`
            : `Ska ut senast ${datumMedAr(kallelse.datum)}, och tidigast ${datumMedAr(frister.find((f) => f.id === 'kallelse-tidigast')!.datum)}. Kallelsen har dagordningen och motionerna.`}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <Knapp onClick={skrivUt}>Skriv ut kallelsen</Knapp>
          {farSkriva && !stamma.kallelseSkickad && (
            <Knapp variant="lank" onClick={async () => {
              try { await kallelsenSkickad(stamma.id); meddela('Det är sparat att kallelsen är skickad i dag.'); uppdatera() } catch (e) { meddelaFel(`Det sparades inte. ${felText(e)}`) }
            }}>Kallelsen är skickad</Knapp>
          )}
        </div>
        <details className="mer mt-4">
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Dagordningen, {dagordning.length === 1 ? 'en punkt' : `${dagordning.length} punkter`}</summary>
          <ol className="mt-2 list-decimal pl-6">{dagordning.map((p) => <li key={p} className="py-1">{p}</li>)}</ol>
          <p className="mt-2 text-help text-muted">Efter normalstadgarna. Jämför med era egna stadgar.</p>
        </details>
      </section>

      <section>
        <h2 className="text-h3">Motioner</h2>
        <p className="mt-1 text-muted">
          {stamma.motionSistaDag ? `Sista dag för motioner ${dagarTill(stamma.motionSistaDag) < 0 ? 'var' : 'är'} ${datumMedAr(stamma.motionSistaDag)}. ` : ''}
          {stamma.motioner.length === 0 ? 'Inga motioner är inlagda.' : `${stamma.motioner.length === 1 ? 'En motion' : `${stamma.motioner.length} motioner`}. Styrelsen skriver ett yttrande till varje.`}
        </p>
        {stamma.motioner.length > 0 && (
          <ul className="ark mt-3">{stamma.motioner.map((m) => <MotionRad key={m.id} m={m} farSkriva={farSkriva} uppdatera={uppdatera} />)}</ul>
        )}
        {farSkriva && !ny && <div className="mt-4"><Knapp variant="lank" onClick={() => setNy(true)}>Lägg in en motion</Knapp></div>}
        {farSkriva && ny && (
          <NyMotion avbryt={() => setNy(false)} spara={async (m) => {
            await sparaMotion(foreningId, stamma.id, m); meddela(`Motionen ”${m.rubrik.trim()}” är inlagd.`); setNy(false); uppdatera()
          }} />
        )}
      </section>
    </div>
  )
}

function MotionRad({ m, farSkriva, uppdatera }: { m: Motion; farSkriva: boolean; uppdatera: () => void }) {
  const { meddela } = useApp()
  const [skriver, setSkriver] = useState(false)
  const [forra, setForra] = useState(() => hamtaUtkast<{ text: string }>(`yttrande:${m.id}`))
  const [text, setText] = useState(forra?.text ?? m.yttrande ?? '')
  const slang = useUtkast(`yttrande:${m.id}`, { text }, text.trim() !== '' && text !== (m.yttrande ?? ''))
  const [fel, setFel] = useState('')
  return (
    <li className="py-4">
      <p className="font-bold">{m.rubrik}</p>
      <p className="text-help text-muted">{m.inlamnadAv ? `Från ${m.inlamnadAv}, ` : ''}kom in {datumMedAr(m.inkom)}</p>
      <details className="mer mt-1">
        <summary className="inline-flex min-h-12 cursor-pointer items-center underline decoration-line decoration-2 underline-offset-4">Läs motionen</summary>
        <p className="whitespace-pre-line">{m.text}</p>
      </details>
      {!skriver && (m.yttrande
        ? <div className="mt-2"><p className="text-help text-muted">Styrelsens yttrande</p><p className="whitespace-pre-line">{m.yttrande}</p></div>
        : <p className="mt-2"><Markning>Yttrande saknas</Markning></p>)}
      {farSkriva && !skriver && (
        <div className="mt-2"><Knapp variant="lank" onClick={() => setSkriver(true)}>{m.yttrande ? 'Ändra yttrandet' : 'Skriv styrelsens yttrande'}</Knapp></div>
      )}
      {skriver && (
        <form noValidate className="mt-3" onSubmit={async (e) => {
          e.preventDefault()
          if (text.trim().length < 3) { setFel('Skriv yttrandet, till exempel att styrelsen föreslår att motionen bifalls eller avslås och varför.'); return }
          try { await sparaYttrande(m.id, text); slang(); setForra(null); meddela('Yttrandet är sparat.'); setSkriver(false); uppdatera() } catch (err) { setFel(`Yttrandet sparades inte. ${felText(err)}`) }
        }}>
          {forra && <div className="mb-4"><UtkastRad borjaOm={() => { slang(); setText(m.yttrande ?? ''); setForra(null) }} /></div>}
          <Falt etikett="Styrelsens yttrande"><textarea required minLength={3} value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={5000} className={inmatning} /></Falt>
          <FelRad text={fel} />
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <Knapp type="submit">Spara yttrandet</Knapp>
            <Knapp variant="lank" onClick={() => { slang(); setForra(null); setSkriver(false); setText(m.yttrande ?? ''); setFel('') }}>Avbryt</Knapp>
          </div>
        </form>
      )}
    </li>
  )
}

function NyMotion({ spara, avbryt }: { spara: (m: { rubrik: string; text: string; inlamnadAv: string; inkom: string }) => Promise<void>; avbryt: () => void }) {
  const [rubrik, setRubrik] = useState('')
  const [text, setText] = useState('')
  const [av, setAv] = useState('')
  const [inkom, setInkom] = useState(lokalIdag())
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  return (
    <form className="kort mt-4 rounded-card border border-line bg-card p-5 sm:p-6" noValidate onSubmit={async (e) => {
      e.preventDefault()
      if (rubrik.trim().length < 3) { setFel('Skriv vad motionen handlar om.'); return }
      if (text.trim().length < 3) { setFel('Skriv av motionen eller det viktigaste i den.'); return }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(inkom)) { setFel('Skriv dagen motionen kom in.'); return }
      setFel(''); setSparar(true)
      try { await spara({ rubrik, text, inlamnadAv: av, inkom }) } catch (err) { setFel(`Motionen sparades inte. ${felText(err)}`); setSparar(false) }
    }}>
      <h3 className="text-h4">Lägg in en motion</h3>
      <div className="mt-4 grid gap-5">
        <Falt etikett="Vad den handlar om"><input required minLength={3} value={rubrik} onChange={(e) => setRubrik(e.target.value)} maxLength={200} className={inmatning} /></Falt>
        <Falt etikett="Motionen"><textarea required minLength={3} value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={10000} className={inmatning} /></Falt>
        <div className="grid gap-5 sm:grid-cols-2">
          <Falt etikett="Från" hjalp="Namn och lägenhet, om medlemmen har skrivit det."><input value={av} onChange={(e) => setAv(e.target.value)} maxLength={200} className={inmatning} /></Falt>
          <Falt etikett="Kom in"><input type="date" required value={inkom} onChange={(e) => setInkom(e.target.value)} className={inmatning} /></Falt>
        </div>
      </div>
      <FelRad text={fel} />
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Knapp type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara motionen'}</Knapp>
        <Knapp variant="lank" onClick={avbryt}>Avbryt</Knapp>
      </div>
    </form>
  )
}
