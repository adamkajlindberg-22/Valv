import { useEffect, useState } from 'react'
import { DelaKnapp, Falt, Ikon, inmatning, Knapp, Kort, Markning, Mer, Sidhuvud, Skelett, useApp, UtkastRad } from '../ui'
import { lankrad, platsText } from './motesplats'
import { Motesknapp } from './Motesknapp'
import { hamtaUtkast, useUtkast } from '../utkast'
import {
  dagarFran, hamtaStammor, kallelsenSkickad, lokalIdag, planeraStamma, sparaMotion, sparaMotionsbeslut, sparaYttrande, taBortMotion, taBortStamma,
  type Motion, type NyMotion as MotionsData, type NyStamma, type Stamma,
} from './data'
import { dagarText, dagarTill, datumIhop as datumMedAr, felText, klockan } from './text'
import { andrarStadgar, dagordningFor, handlingarnaText, harEgenPunkt, kallelseText, kravsFyra, stammansFrister, stammansNamn, vanligaVeckor, veckorText, type Frist } from './stamma'
import { Dagordningsfalt } from './Dagordningsfalt'
import { FelRad } from './FelRad'
import { pappersark, skrivUtPapper } from './papper.ts'
import { useVersion } from './nat'

const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const POPUP = 'Webbläsaren stoppade fönstret med kallelsen. Tillåt fönster från Styrsam och försök igen.'
const BESLUT: Record<NonNullable<Motion['beslut']>, string> = { bifall: 'Motionen bifölls', avslag: 'Motionen avslogs', besvarad: 'Motionen ansågs besvarad' }
const stor = (t: string) => t.replace(/^./, (c) => c.toUpperCase())

const narText = (datum: string) => {
  const d = dagarTill(datum)
  if (d < 0) return `för ${dagarText(-d)} sedan`
  if (d === 0) return 'i dag'
  return `om ${dagarText(d)}`
}

/* Stämman: dagen, fristerna som följer av den, kallelsen och motionerna. Styrsam skickar inget och röstar inte:
   kallelsen skrivs ut eller mejlas av styrelsen, och stämman hålls som föreningen brukar. */
export function StammaSida({ foreningId, foreningNamn, samfallighet, farSkriva }: { foreningId: string; foreningNamn: string; samfallighet: boolean; farSkriva: boolean }) {
  const { meddela, ga } = useApp()
  const [stammor, setStammor] = useState<Stamma[] | null>(null)
  const [fel, setFel] = useState('')
  const [form, setForm] = useState<'ny' | Stamma | null>(null)
  const [vald, setVald] = useState<string | null>(null)
  const [version, setVersion] = useVersion()

  useEffect(() => {
    let borta = false
    hamtaStammor(foreningId).then((s) => { if (!borta) { setStammor(s); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  // De som kommer, och den som nyss var: fristerna för protokollet och anmälningarna löper fem veckor efter stämman.
  const idag = lokalIdag(), grans = dagarFran(-35)
  const kommande = (stammor ?? []).filter((s) => s.datum >= idag)
  const nyss = (stammor ?? []).filter((s) => s.datum < idag && s.datum >= grans)
  const aktuella = [...nyss, ...kommande]
  const tidigare = (stammor ?? []).filter((s) => s.datum < idag).reverse()
  const visad = aktuella.find((s) => s.id === vald) ?? kommande[0] ?? nyss[nyss.length - 1] ?? null

  if (form && farSkriva) {
    const s = form === 'ny' ? null : form
    return <Planera stamma={s} samfallighet={samfallighet} harOrdinarie={kommande.some((x) => !x.extra)} avbryt={() => setForm(null)} spara={async (d, frister) => {
      const id = await planeraStamma(foreningId, s?.id ?? null, d, frister)
      meddela(s ? `Stämman ${datumMedAr(d.datum)} är ändrad. Fristerna i Årets uppgifter har följt med.` : `Stämman ${datumMedAr(d.datum)} är sparad. Fristerna ligger i Årets uppgifter och syns på Idag en månad före.`)
      setVald(id); setForm(null); setVersion((v) => v + 1)
    }} />
  }
  return (
    <>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Stämman" ingress="Dagen, fristerna, kallelsen och motionerna."
        forklaring={samfallighet ? <>
          <p>När ni har bestämt dagen räknar Styrsam ut när handlingarna ska till revisorerna, när kallelsen ska ut och när protokollet ska vara klart efter stämman. Fristerna läggs i Årets uppgifter och syns på Idag.</p>
          <p className="mt-3">I en samfällighetsförening står kallelsetiden och sista dag för motioner i stadgarna, så jämför med dem. Styrsam skickar inget: ni skriver ut kallelsen eller mejlar den själva.</p>
        </> : <>
          <p>När ni har bestämt dagen räknar Styrsam ut när årsredovisningen ska till revisorn, när kallelsen ska ut och när protokollet och årsredovisningen ska vara klara efter stämman. Fristerna läggs i Årets uppgifter och syns på Idag.</p>
          <p className="mt-3">Kallelsen till en ordinarie stämma ska enligt lagen ut tidigast sex och senast fyra veckor före stämman. Stadgarna får tillåta kortare tid, men minst två veckor. Till en extra stämma räcker två veckor, utom när stadgarna ska ändras. Sista dag för motioner står i era stadgar, så jämför med dem. Styrsam skickar inget: ni skriver ut kallelsen eller mejlar den själva.</p>
        </>} />
      {fel && <Kort ton="varning"><p>Stämman gick inte att hämta. {fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!fel && !stammor && <Skelett />}
      {stammor && !visad && (
        <Kort>
          <h2 className="text-h3">Ingen stämma är planerad</h2>
          <p className="mt-2 text-muted">{farSkriva ? 'Skriv in dagen, så räknar Styrsam ut fristerna före och efter.' : 'Styrelsen har inte lagt in nästa stämma än.'}</p>
          {farSkriva && <div className="mt-5"><Knapp variant="primar" onClick={() => setForm('ny')}>Planera stämman</Knapp></div>}
        </Kort>
      )}
      {aktuella.length > 1 && (
        <div role="group" aria-label="Välj stämma" className="mb-6 flex flex-wrap gap-3">
          {aktuella.map((s) => (
            <button key={s.id} type="button" aria-pressed={s.id === visad?.id} onClick={() => setVald(s.id)} data-test="stamma-val"
              className={`min-h-12 rounded-full border px-5 ${s.id === visad?.id ? 'border-ink bg-card font-bold' : 'border-line'}`}>{s.extra ? 'Extra stämma' : 'Ordinarie stämma'} {datumMedAr(s.datum)}</button>
          ))}
        </div>
      )}
      {visad && (
        <Planerad key={visad.id} stamma={visad} foreningId={foreningId} foreningNamn={foreningNamn} samfallighet={samfallighet} farSkriva={farSkriva}
          andra={() => setForm(visad)} uppdatera={() => setVersion((v) => v + 1)} />
      )}
      {visad && farSkriva && (
        <div className="mt-8"><Knapp variant="lank" onClick={() => setForm('ny')}>{kommande.length ? 'Planera en stämma till' : 'Planera nästa stämma'}</Knapp></div>
      )}
      {tidigare.length > 0 && (
        <details className="mer mt-8" data-test="tidigare-stammor">
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Tidigare stämmor, {tidigare.length}</summary>
          <ul className="ark mt-3">{tidigare.map((s) => (
            <li key={s.id} className="py-4">
              <p className="font-bold">{s.extra ? 'Extra stämma' : 'Ordinarie stämma'} {datumMedAr(s.datum)}</p>
              {s.motioner.length === 0 ? <p className="text-help text-muted">Inga motioner.</p>
                : <ul className="mt-1">{s.motioner.map((m) => <li key={m.id}>{m.rubrik}. <span className="text-muted">{m.beslut ? `${BESLUT[m.beslut]}.` : 'Stämmans beslut är inte inlagt.'}</span></li>)}</ul>}
            </li>
          ))}</ul>
        </details>
      )}
    </>
  )
}

// Att planera eller ändra en stämma.
function Planera({ stamma, samfallighet, harOrdinarie, spara, avbryt }: {
  stamma: Stamma | null; samfallighet: boolean; harOrdinarie: boolean
  spara: (d: NyStamma, frister: { text: string; datum: string; typ: string }[]) => Promise<void>
  avbryt: () => void
}) {
  // Är nästa ordinarie stämma redan bestämd är det en extra stämma som ska planeras.
  const [extra, setExtra] = useState(stamma?.extra ?? harOrdinarie)
  const [datum, setDatum] = useState(stamma?.datum ?? '')
  const [tid, setTid] = useState(stamma?.tid ?? '18:30')
  const [plats, setPlats] = useState(stamma?.plats ?? '')
  const [punkter, setPunkter] = useState<string[]>(stamma?.dagordning.length ? stamma.dagordning : dagordningFor({ extra: stamma?.extra ?? harOrdinarie, samfallighet }))
  const [egnaPunkter, setEgnaPunkter] = useState(!!stamma?.dagordning.length)
  const slag = { extra, samfallighet, dagordning: punkter }
  // Tiden följer vad stämman gäller tills styrelsen har valt själv.
  const [egnaVeckor, setEgnaVeckor] = useState<number | null>(stamma?.kallelseVeckor ?? null)
  const veckor = egnaVeckor ?? vanligaVeckor(slag)
  const [motion, setMotion] = useState(stamma?.motionSistaDag ?? '')
  const [visaDagordning, setVisaDagordning] = useState(extra)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const frister = /^\d{4}-\d{2}-\d{2}$/.test(datum) ? stammansFrister(datum, veckor, extra ? null : motion || null, slag) : []
  const kallelse = frister.find((f) => f.id === 'kallelse')
  const val = [...new Set([...(samfallighet ? [1, 2, 3, 4] : [2, 3, 4, 6]), veckor])].sort((a, b) => a - b)

  const bytSlag = (e: boolean) => {
    setExtra(e); setVisaDagordning(e)
    if (!egnaPunkter) setPunkter(dagordningFor({ extra: e, samfallighet }))
  }
  const skicka = async (e: React.FormEvent) => {
    e.preventDefault()
    const rena = punkter.map((p) => p.trim()).filter(Boolean)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) { setFel('Skriv stämmans dag.'); return }
    if (datum < lokalIdag()) { setFel('Dagen har redan varit. Skriv dagen för nästa stämma.'); return }
    if (!/^\d{2}:\d{2}/.test(tid)) { setFel('Skriv när stämman börjar, till exempel 18.30.'); return }
    if (!extra && motion && motion >= datum) { setFel('Sista dag för motioner måste vara före stämman.'); return }
    if (rena.length === 0) { setVisaDagordning(true); setFel('Dagordningen behöver minst en punkt.'); return }
    if (extra && !harEgenPunkt(rena)) { setVisaDagordning(true); setFel('Skriv vad den extra stämman ska besluta om. Bara det som står i kallelsen får beslutas.'); return }
    setFel(''); setSparar(true)
    try {
      await spara({ extra, datum, tid: tid.slice(0, 5), plats, kallelseVeckor: veckor, motionSistaDag: extra ? null : motion || null, dagordning: rena },
        frister.filter((f) => f.id !== 'kallelse-tidigast').map((f) => ({ text: f.id === 'stamma' ? `${f.text} ${klockan(tid.slice(0, 5))}${plats.trim() ? `, ${platsText(plats)}` : ''}`.slice(0, 200) : f.text, datum: f.datum, typ: f.typ })))
    } catch (err) { setFel(`Stämman sparades inte. ${felText(err)}`); setSparar(false) }
  }

  return (
    <form onSubmit={skicka} noValidate data-test="stamma-form">
      <Sidhuvud tillbaka={avbryt} titel={stamma ? 'Ändra stämman' : 'Planera stämman'}
        ingress={stamma?.kallelseSkickad ? 'Kallelsen är redan skickad. Ändrar du dagen, tiden, platsen eller dagordningen behöver den skickas igen.' : 'Dag, tid, plats och dagordning. Fristerna räknas ut medan du skriver.'} />
      <div className="space-y-8">
        <Kort>
          <fieldset>
            <legend className="font-bold">Vilken stämma</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {([[false, 'Ordinarie stämma', 'Den som hålls varje år.'], [true, 'Extra stämma', 'När medlemmarna måste besluta om något före nästa ordinarie.']] as const).map(([v, namn, text]) => (
                <label key={namn} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-card border bg-card p-4 ${extra === v ? 'border-ink' : 'border-kontroll'}`}>
                  <input type="radio" name="stamma-slag" checked={extra === v} onChange={() => bytSlag(v)} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
                  <span><span className="block font-bold">{namn}</span><span className="block text-help text-muted">{text}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Falt etikett="Dag"><input type="date" required min={lokalIdag()} value={datum} onChange={(e) => setDatum(e.target.value)} className={inmatning} /></Falt>
            <Falt etikett="Klockan"><input type="time" required value={tid} onChange={(e) => setTid(e.target.value)} className={inmatning} /></Falt>
          </div>
          <div className="mt-5"><Falt etikett="Plats" hjalp="Till exempel föreningslokalen, en adress eller en länk till ett videomöte."><input value={plats} onChange={(e) => setPlats(e.target.value)} maxLength={1000} className={inmatning} /></Falt></div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Falt etikett="Kallelsen ska ut senast" hjalp={samfallighet ? 'Står i era stadgar. Många har två veckor.'
              : extra ? 'I lagen är det två veckor för en extra stämma, och fyra om stadgarna ska ändras.' : 'I lagen är det fyra veckor. Stadgarna får säga kortare tid, men minst två veckor.'}>
              <select value={veckor} onChange={(e) => setEgnaVeckor(Number(e.target.value))} className={inmatning}>
                {val.map((v) => <option key={v} value={v}>{stor(veckorText(v))} före</option>)}
              </select>
            </Falt>
            {!extra && <Falt etikett="Sista dag för motioner" hjalp="Står ofta i stadgarna. Lämna tomt om de inte säger något.">
              <input type="date" value={motion} onChange={(e) => setMotion(e.target.value)} className={inmatning} />
            </Falt>}
          </div>
          <div aria-live="polite">
            {kravsFyra(slag) && veckor < 4 && <p className="mt-4 flex max-w-prose items-start gap-2 font-bold" data-test="stamma-fyra"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{andrarStadgar(punkter) ? 'Stadgarna ska ändras.' : 'Stämman gäller föreningens framtid.'} Då är tiden fyra veckor, om inte era stadgar tillåter två.</p>}
            {kallelse && kallelse.datum < lokalIdag() && !stamma?.kallelseSkickad && <p className="mt-4 flex max-w-prose items-start gap-2 font-bold" data-test="stamma-sent"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />Kallelsen skulle ha skickats {datumMedAr(kallelse.datum)}. Välj en senare dag, eller se vad stadgarna säger om kallelsetiden.</p>}
          </div>
        </Kort>

        <section aria-labelledby="stamma-dagordning">
          <h2 id="stamma-dagordning" className="text-h3">Dagordning</h2>
          <p className="mt-1 max-w-prose text-muted">{extra ? 'På en extra stämma beslutas bara det som står i kallelsen. Skriv in frågan på den tomma raden.' : `${samfallighet ? 'Efter normalstadgarna för samfällighetsföreningar.' : 'Efter normalstadgarna.'} Jämför med era egna stadgar.`}</p>
          {visaDagordning
            ? <Dagordningsfalt punkter={punkter} andra={(p) => { setPunkter(p); setEgnaPunkter(true) }} fore={/avslutande/i} tips="Vad stämman ska besluta om" />
            : <div className="mt-3"><Knapp onClick={() => setVisaDagordning(true)}>Ändra dagordningen, {punkter.length} punkter</Knapp></div>}
        </section>

        {frister.length > 0 && (
          <section aria-live="polite">
            <h2 className="text-h3">Fristerna blir</h2>
            <FristLista frister={frister} />
          </section>
        )}
        <Kort>
          <FelRad text={fel} />
          <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${fel ? 'mt-4' : ''}`}>
            <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : stamma ? 'Spara ändringarna' : 'Spara stämman'}</Knapp>
            <Knapp variant="lank" onClick={avbryt}>Avbryt</Knapp>
          </div>
        </Kort>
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
            {klar && <span className="mt-1 block"><Markning ton="klar">Skickad {datumMedAr(skickad!)}</Markning></span>}
          </li>
        )
      })}
    </ol>
  )
}

function Planerad({ stamma, foreningId, foreningNamn, samfallighet, farSkriva, andra, uppdatera }: {
  stamma: Stamma; foreningId: string; foreningNamn: string; samfallighet: boolean; farSkriva: boolean; andra: () => void; uppdatera: () => void
}) {
  const { ga, meddela, meddelaFel } = useApp()
  const slag = { extra: stamma.extra, samfallighet, dagordning: stamma.dagordning }
  const dagordning = stamma.dagordning.length ? stamma.dagordning : dagordningFor(slag).filter(Boolean)
  const frister = stammansFrister(stamma.datum, stamma.kallelseVeckor, stamma.motionSistaDag, slag)
  const kallelse = frister.find((f) => f.id === 'kallelse')!
  const tidigast = frister.find((f) => f.id === 'kallelse-tidigast')
  const handlingar = handlingarnaText(slag, datumMedAr(frister.find((f) => f.id === 'handlingar')!.datum))
  const nar = `${datumMedAr(stamma.datum)} klockan ${klockan(stamma.tid)}`
  const forbi = dagarTill(stamma.datum) < 0, idagEllerForbi = dagarTill(stamma.datum) <= 0
  const [ny, setNy] = useState(false)
  const [tarBort, setTarBort] = useState(false)
  const [arbetar, setArbetar] = useState(false)
  const text = kallelseText({ ...slag, forening: foreningNamn, nar, plats: stamma.plats, dagordning, motioner: stamma.motioner, handlingar })

  const gor = async (vad: () => Promise<unknown>, klart: string, inte: string) => {
    setArbetar(true)
    try { await vad(); meddela(klart); uppdatera() } catch (e) { meddelaFel(`${inte} ${felText(e)}`) }
    setArbetar(false)
  }
  const skrivUt = () => {
    const flik = window.open('', '_blank')
    if (!flik) { meddela(POPUP); return }
    const motionsPunkt = dagordning.findIndex((p) => /motion/i.test(p))
    const punkter = dagordning.map((p, i) => `<li>${skydda(p)}${i === motionsPunkt && stamma.motioner.length
      ? `<ul>${stamma.motioner.map((m) => `<li>Motion: ${skydda(m.rubrik)}${m.inlamnadAv ? `, från ${skydda(m.inlamnadAv)}` : ''}</li>`).join('')}</ul>` : ''}</li>`).join('')
    skrivUtPapper(flik, pappersark({
      titel: 'Kallelse till föreningsstämma', forening: foreningNamn, hoger: 'Kallelse',
      extra: `.nar{border:.8pt solid #A8853F;border-radius:2mm;padding:5mm 6mm;margin:0 0 4mm}.nar b{display:block;font:300 18pt/1.25 "Jost Variable",Jost,sans-serif}.nar .lank{font-size:9pt;overflow-wrap:anywhere}ol{columns:1}ol>li::marker{color:#555}`,
      kropp: `<h1>Kallelse till ${stammansNamn(slag)}</h1>
<p>Medlemmarna i ${skydda(foreningNamn)} kallas till föreningsstämma.</p>
<p class="nar"><b>${skydda(nar)}</b>${stamma.plats ? skydda(platsText(stamma.plats)) : ''}${lankrad(stamma.plats) ? `<br><span class="lank">${skydda(lankrad(stamma.plats))}</span>` : ''}</p>
<h2>Dagordning</h2><ol>${punkter}</ol>
<div class="ihop"><p>${skydda(handlingar)}</p>
<p>Styrelsen i ${skydda(foreningNamn)}</p></div>`,
    }))
  }
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(text); meddela('Kallelsen är kopierad. Klistra in den i ett mejl.') } catch { meddelaFel('Det gick inte att kopiera. Skriv ut kallelsen i stället.') }
  }

  return (
    <div className="grid gap-10">
      <Kort>
        <p className="text-help text-muted">{forbi ? 'Senaste stämman' : stamma.extra ? 'Extra stämma' : 'Nästa stämma'}</p>
        <p className="mt-1 font-serif text-h3">{nar}</p>
        {stamma.plats && <p className="mt-1">{platsText(stamma.plats)}</p>}
        {!forbi && <Motesknapp plats={stamma.plats} />}
        <p className="mt-2 text-muted">Stämman {forbi ? 'var' : 'är'} {narText(stamma.datum)}.</p>
        {farSkriva && !forbi && !tarBort && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Knapp variant="lank" onClick={andra}>Ändra stämman</Knapp>
            <Knapp variant="lank" onClick={() => setTarBort(true)}>Ta bort</Knapp>
          </div>
        )}
        {tarBort && (
          <div className="mt-5 border-t border-line pt-5" role="alert">
            <p className="flex items-start gap-2 font-bold"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />Ta bort stämman {datumMedAr(stamma.datum)}?</p>
            <p className="mt-1 max-w-prose text-muted">Fristerna i Årets uppgifter tas bort{stamma.motioner.length ? `, och ${stamma.motioner.length === 1 ? 'motionen som är inlagd' : `de ${stamma.motioner.length} motionerna som är inlagda`}` : ''}. {stamma.kallelseSkickad ? 'Kallelsen är redan skickad, så säg till medlemmarna att stämman är inställd.' : 'Ska den bara flyttas är det bättre att ändra dagen.'}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Knapp disabled={arbetar} onClick={() => gor(() => taBortStamma(stamma.id), 'Stämman är borttagen.', 'Stämman togs inte bort.')}>Ja, ta bort stämman</Knapp>
              <Knapp variant="lank" onClick={() => setTarBort(false)}>Avbryt</Knapp>
            </div>
          </div>
        )}
      </Kort>

      <section>
        <h2 className="text-h3">Frister</h2>
        <FristLista frister={frister} skickad={stamma.kallelseSkickad} kort />
        {forbi && farSkriva && <p className="mt-3 max-w-prose text-muted">När stämmoprotokollet är underskrivet lägger ni in det under Dokument. <button className="min-h-12 font-bold text-ink underline decoration-brass decoration-2 underline-offset-4" onClick={() => ga('dokument')}>Gå till Dokument</button></p>}
      </section>

      <section>
        <h2 className="text-h3">Kallelsen</h2>
        {stamma.andratEfterKallelse && !forbi && <p className="mt-2 flex max-w-prose items-start gap-2 font-bold" data-test="stamma-andrad"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />Stämman är ändrad efter att kallelsen skickades. Skicka den igen, så att medlemmarna får rätt uppgifter.</p>}
        <p className="mt-1 max-w-prose text-muted">
          {stamma.kallelseSkickad
            ? `Kallelsen skickades ${datumMedAr(stamma.kallelseSkickad)}.`
            : `${forbi ? 'Skulle ut' : 'Ska ut'} senast ${datumMedAr(kallelse.datum)}${tidigast ? `, och tidigast ${datumMedAr(tidigast.datum)}` : ''}. Kallelsen har dagordningen och motionerna.`}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Knapp onClick={skrivUt}>Skriv ut kallelsen</Knapp>
          {!forbi && <DelaKnapp variant="lank" etikett="Dela kallelsen" titel={`Kallelse till ${stammansNamn(slag)}`} text={text} />}
          {!forbi && <Knapp variant="lank" onClick={kopiera}>Kopiera texten</Knapp>}
        </div>
        {farSkriva && (!stamma.kallelseSkickad || !forbi) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1">
            {(!stamma.kallelseSkickad || stamma.andratEfterKallelse) && (
              <Knapp variant="lank" disabled={arbetar} onClick={() => gor(() => kallelsenSkickad(stamma.id, true), 'Det är sparat att kallelsen är skickad i dag.', 'Det sparades inte.')}>{stamma.kallelseSkickad ? 'Den nya kallelsen är skickad' : 'Kallelsen är skickad'}</Knapp>
            )}
            {stamma.kallelseSkickad && !stamma.andratEfterKallelse && (
              <Knapp variant="lank" disabled={arbetar} onClick={() => gor(() => kallelsenSkickad(stamma.id, false), 'Ändrat. Kallelsen står nu som inte skickad.', 'Det sparades inte.')}>Ångra, den är inte skickad</Knapp>
            )}
          </div>
        )}
        <details className="mer mt-4">
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Dagordningen, {dagordning.length === 1 ? 'en punkt' : `${dagordning.length} punkter`}</summary>
          <ol className="mt-2 list-decimal pl-6">{dagordning.map((p, i) => <li key={i} className="py-1">{p}</li>)}</ol>
          {!stamma.extra && <p className="mt-2 text-help text-muted">Jämför med era egna stadgar.</p>}
        </details>
      </section>

      {(!stamma.extra || stamma.motioner.length > 0) && <section>
        <h2 className="text-h3">Motioner</h2>
        <p className="mt-1 text-muted">
          {stamma.motionSistaDag ? `Sista dag för motioner ${dagarTill(stamma.motionSistaDag) < 0 ? 'var' : 'är'} ${datumMedAr(stamma.motionSistaDag)}. ` : ''}
          {stamma.motioner.length === 0 ? 'Inga motioner är inlagda.' : `${stamma.motioner.length === 1 ? 'En motion' : `${stamma.motioner.length} motioner`}. ${forbi ? 'Lägg in vad stämman beslutade om varje.' : 'Styrelsen skriver ett yttrande till varje.'}`}
        </p>
        {stamma.motioner.length > 0 && (
          <ul className="ark mt-3">{stamma.motioner.map((m) => <MotionRad key={m.id} m={m} foreningId={foreningId} stammaId={stamma.id} farSkriva={farSkriva} forbi={forbi} idagEllerForbi={idagEllerForbi} uppdatera={uppdatera} />)}</ul>
        )}
        {farSkriva && !ny && !forbi && <div className="mt-4"><Knapp variant="lank" onClick={() => setNy(true)}>Lägg in en motion</Knapp></div>}
        {farSkriva && ny && (
          <MotionForm utkast={`motion:${stamma.id}`} avbryt={() => setNy(false)} spara={(m) => sparaMotion(foreningId, stamma.id, null, m)}
            klar={(m) => { meddela(`Motionen ”${m.rubrik.trim()}” är inlagd.`); setNy(false); uppdatera() }} />
        )}
      </section>}
    </div>
  )
}

function MotionRad({ m, foreningId, stammaId, farSkriva, forbi, idagEllerForbi, uppdatera }: { m: Motion; foreningId: string; stammaId: string; farSkriva: boolean; forbi: boolean; idagEllerForbi: boolean; uppdatera: () => void }) {
  const { meddela, meddelaFel } = useApp()
  const [andrar, setAndrar] = useState(false)
  const [tarBort, setTarBort] = useState(false)
  const [skriver, setSkriver] = useState(false)
  const [forra, setForra] = useState(() => hamtaUtkast<{ text: string }>(`yttrande:${m.id}`))
  const [text, setText] = useState(forra?.text ?? m.yttrande ?? '')
  const slang = useUtkast(`yttrande:${m.id}`, { text }, text.trim() !== '' && text !== (m.yttrande ?? ''))
  const [fel, setFel] = useState('')
  if (andrar) return (
    <li className="py-4">
      <MotionForm motion={m} avbryt={() => setAndrar(false)} spara={(d) => sparaMotion(foreningId, stammaId, m.id, d)}
        klar={() => { meddela('Motionen är ändrad.'); setAndrar(false); uppdatera() }} />
    </li>
  )
  return (
    <li className="py-4" data-test="motion">
      <p className="font-bold">{m.rubrik}</p>
      <p className="text-help text-muted">{m.inlamnadAv ? `Från ${m.inlamnadAv}, ` : ''}kom in {datumMedAr(m.inkom)}</p>
      <details className="mer mt-1">
        <summary className="inline-flex min-h-12 cursor-pointer items-center underline decoration-line decoration-2 underline-offset-4">Läs motionen</summary>
        <p className="whitespace-pre-line">{m.text}</p>
      </details>
      {!skriver && (m.yttrande
        ? <div className="mt-2"><p className="text-help text-muted">Styrelsens yttrande</p><p className="whitespace-pre-line">{m.yttrande}</p></div>
        : !forbi && <p className="mt-2"><Markning>Yttrande saknas</Markning></p>)}
      {m.beslut && !(farSkriva && idagEllerForbi) && <p className="mt-2 font-bold">{BESLUT[m.beslut]}.</p>}
      {farSkriva && idagEllerForbi && !skriver && (
        <div className="mt-3 max-w-sm">
          <Falt etikett="Stämmans beslut">
            <select className={inmatning} value={m.beslut ?? ''} onChange={async (e) => {
              const v = (e.target.value || null) as Motion['beslut']
              try { await sparaMotionsbeslut(m.id, v); meddela(v ? `Sparat: ${BESLUT[v].toLowerCase()}.` : 'Beslutet är borttaget.'); uppdatera() } catch (err) { meddelaFel(`Det sparades inte. ${felText(err)}`) }
            }}>
              <option value="">Inte inlagt</option>
              {(Object.keys(BESLUT) as NonNullable<Motion['beslut']>[]).map((k) => <option key={k} value={k}>{BESLUT[k]}</option>)}
            </select>
          </Falt>
        </div>
      )}
      {farSkriva && !skriver && !forbi && !tarBort && (
        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1">
          <Knapp variant="lank" onClick={() => setSkriver(true)}>{m.yttrande ? 'Ändra yttrandet' : 'Skriv styrelsens yttrande'}</Knapp>
          <Mer om={`motionen ${m.rubrik}`}>
            <Knapp variant="lank" onClick={() => setAndrar(true)}>Ändra motionen</Knapp>
            <Knapp variant="lank" onClick={() => setTarBort(true)}>Ta bort motionen</Knapp>
          </Mer>
        </div>
      )}
      {tarBort && (
        <div className="mt-3" role="alert">
          <p className="font-bold">Ta bort motionen ”{m.rubrik}”{m.yttrande ? ' och styrelsens yttrande' : ''}?</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Knapp onClick={async () => { try { await taBortMotion(m.id); meddela('Motionen är borttagen.'); uppdatera() } catch (err) { meddelaFel(`Motionen togs inte bort. ${felText(err)}`) } }}>Ja, ta bort motionen</Knapp>
            <Knapp variant="lank" onClick={() => setTarBort(false)}>Avbryt</Knapp>
          </div>
        </div>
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

// Att lägga in eller ändra en motion. Det man har skrivit finns kvar om sidan stängs.
function MotionForm({ motion, utkast, spara, klar, avbryt }: { motion?: Motion; utkast?: string; spara: (m: MotionsData) => Promise<void>; klar: (m: MotionsData) => void; avbryt: () => void }) {
  const nyckel = utkast ?? `motion:${motion!.id}`
  const fran: MotionsData = { rubrik: motion?.rubrik ?? '', text: motion?.text ?? '', inlamnadAv: motion?.inlamnadAv ?? '', inkom: motion?.inkom ?? lokalIdag() }
  const [forra, setForra] = useState(() => hamtaUtkast<MotionsData>(nyckel))
  const [d, setD] = useState<MotionsData>(forra ?? fran)
  const slang = useUtkast(nyckel, d, d.rubrik !== fran.rubrik || d.text !== fran.text || d.inlamnadAv !== fran.inlamnadAv)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const satt = (x: Partial<MotionsData>) => setD((v) => ({ ...v, ...x }))
  return (
    <form className="kort mt-4 rounded-card border border-line bg-card p-5 sm:p-6" noValidate onSubmit={async (e) => {
      e.preventDefault()
      if (d.rubrik.trim().length < 3) { setFel('Skriv vad motionen handlar om.'); return }
      if (d.text.trim().length < 3) { setFel('Skriv av motionen eller det viktigaste i den.'); return }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.inkom)) { setFel('Skriv dagen motionen kom in.'); return }
      setFel(''); setSparar(true)
      try { await spara(d); slang(); klar(d) } catch (err) { setFel(`Motionen sparades inte. ${felText(err)}`); setSparar(false) }
    }}>
      <h3 className="text-h4">{motion ? 'Ändra motionen' : 'Lägg in en motion'}</h3>
      {forra && <div className="mt-4"><UtkastRad borjaOm={() => { slang(); setD(fran); setForra(null) }} /></div>}
      <div className="mt-4 grid gap-5">
        <Falt etikett="Vad den handlar om"><input required minLength={3} value={d.rubrik} onChange={(e) => satt({ rubrik: e.target.value })} maxLength={200} className={inmatning} /></Falt>
        <Falt etikett="Motionen"><textarea required minLength={3} value={d.text} onChange={(e) => satt({ text: e.target.value })} rows={5} maxLength={10000} className={inmatning} /></Falt>
        <div className="grid gap-5 sm:grid-cols-2">
          <Falt etikett="Från" hjalp="Namn och lägenhet, om medlemmen har skrivit det."><input value={d.inlamnadAv} onChange={(e) => satt({ inlamnadAv: e.target.value })} maxLength={200} className={inmatning} /></Falt>
          <Falt etikett="Kom in"><input type="date" required value={d.inkom} onChange={(e) => satt({ inkom: e.target.value })} className={inmatning} /></Falt>
        </div>
      </div>
      <FelRad text={fel} />
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Knapp type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara motionen'}</Knapp>
        <Knapp variant="lank" onClick={() => { slang(); avbryt() }}>Avbryt</Knapp>
      </div>
    </form>
  )
}
