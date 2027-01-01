import { useEffect, useMemo, useState } from 'react'
import { DelaKnapp, Falt, Ikon, inmatning, Knapp, Kort, Markning, Mer, Sidhuvud, Skelett, Stampel, useApp, UtkastRad } from '../ui'
import { hamtaUtkast, sparaUtkast, useUtkast } from '../utkast'
import {
  hamtaArbeten, hamtaBudgetgrund, hamtaDokument, hamtaJav, hamtaLeverantorer, hamtaNamn, hamtaUnderhall, kryssaOffert, laddaUpp, lokalIdag, sparaArbete, sparaDokument, sparaOffert, sparaUnderhall, taBortArbete, taBortFil, taBortOffert, valjOffert,
  type Dok, type Mig, type Underhall,
} from './data'
import { anmarkningar, bakgrund, beslutstext, forfraganText, jamfor, kontrollerat, medMoms, nejTackText, PRISFORM, prisText, rubrikFranPlan, type Arbete, type Jamford, type Kanner, type Koppling, type NyOffert, type NyttArbete, type Offert } from './offert'
import { Filval, harVal, tomtVal, valFel, valTillFil } from './Filval'
import { oppnaFil } from './hjalp'
import { FRAGA_FORSLAG, OFFERT_FRAN } from './nyhetforslag'
import { FelRad } from './FelRad'
import { krTal as tal } from './belopp'
import { dagarText, dagarTill, datumIhop, felText, gemen, kr } from './text'
import { useVersion } from './nat'

/* Jämför offerter: en förfrågan som går att skicka som den är, offerterna sida vid sida med priset räknat på samma sätt,
   och valet med skälet sparat. Styrsam pekar på det som skiljer. Styrelsen väljer. */

type Allt = { arbeten: Arbete[]; firmor: Kanner[]; jav: Koppling[]; dok: Dok[]; underhall: Underhall[]; antal: Map<string, number>; namn: Record<string, string> }
type Vy = { slag: 'arbete'; id: string | null; fran?: Underhall } | { slag: 'offert'; arbete: string; id: string | null } | null

export function OfferterSida({ mig, foreningId, foreningNamn, farSkriva, ordinarie }: { mig: Mig; foreningId: string; foreningNamn: string; farSkriva: boolean; ordinarie: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [allt, setAllt] = useState<Allt | null>(null)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [valt, setValt] = useState<string | null>(null)
  const [vy, setVy] = useState<Vy>(null)
  useEffect(() => {
    let borta = false; setFel('')
    Promise.all([hamtaArbeten(foreningId), hamtaLeverantorer(foreningId), hamtaJav(foreningId), hamtaDokument(foreningId), hamtaUnderhall(foreningId), hamtaBudgetgrund(foreningId)])
      .then(async ([arbeten, firmor, jav, dok, underhall, grund]) => {
        const galler = jav.jav.filter((j) => !j.upphort)
        const namn = await hamtaNamn([...new Set([...galler.map((j) => j.personId), ...arbeten.map((a) => a.valdAv).filter((x): x is string => !!x)])]).catch((): Record<string, string> => ({}))
        const antal = new Map<string, number>()
        for (const k of grund.kostnader) antal.set(k.leverantorId, (antal.get(k.leverantorId) ?? 0) + 1)
        if (borta) return
        // Från underhållsplanen: finns arbetet redan öppnas det, annars en ny förfrågan med raden ifylld.
        try {
          const id = sessionStorage.getItem(OFFERT_FRAN), u = underhall.find((x) => x.id === id), finns = arbeten.find((x) => x.underhallId === id)
          sessionStorage.removeItem(OFFERT_FRAN)
          if (id && finns) setValt(finns.id)
          else if (u && farSkriva) setVy({ slag: 'arbete', id: null, fran: u })
        } catch { /* utan lagring väljer man arbetet på sidan */ }
        setAllt({ arbeten, firmor, dok: dok.filter((d) => !d.borttagen), underhall, antal, namn, jav: galler.map((j) => ({ leverantorId: j.leverantorId, namn: j.personId === mig.personId ? 'Du' : namn[j.personId] ?? 'En ledamot', beskrivning: j.beskrivning })) })
      }).catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version, mig.personId, farSkriva])
  const igen = () => setVersion((v) => v + 1)
  const gor = async (vad: () => Promise<unknown>, text: string, felet = 'Det sparades inte.', angra?: () => void) => {
    try { await vad(); meddela(text, angra && (() => { angra(); return false })); igen(); return true } catch (e) { meddelaFel(`${felet} ${felText(e)}`); return false }
  }
  const klar = (text?: string, id?: string) => { setVy(null); if (id) setValt(id); if (text) { meddela(text); igen() } }

  const a = allt?.arbeten.find((x) => x.id === valt) ?? null
  if (allt && vy?.slag === 'arbete') return <Arbetsform foreningId={foreningId} arbete={vy.id ? allt.arbeten.find((x) => x.id === vy.id) ?? null : null} fran={vy.fran} underhall={allt.underhall} klar={klar} />
  if (allt && vy?.slag === 'offert') {
    const w = allt.arbeten.find((x) => x.id === vy.arbete)
    if (w) return <Offertform foreningId={foreningId} arbete={w} offert={w.offerter.find((o) => o.id === vy.id) ?? null} dok={allt.dok} firmor={allt.firmor} klar={klar} />
  }
  if (allt && a) {
    return <Ett a={a} allt={allt} mig={mig} foreningNamn={foreningNamn} foreningId={foreningId} far={farSkriva} valjer={farSkriva && ordinarie} gor={gor} tillbaka={() => setValt(null)} oppna={setVy} />
  }

  const oppna = allt?.arbeten.filter((x) => !x.valdId) ?? [], valda = allt?.arbeten.filter((x) => x.valdId) ?? []
  const ar = Number(lokalIdag().slice(0, 4))
  const med = new Set(allt?.arbeten.map((x) => x.underhallId))
  const kommer = (allt?.underhall ?? []).filter((u) => !u.klar && u.ar != null && u.ar <= ar + 3 && !med.has(u.id)).sort((x, y) => x.ar! - y.ar!).slice(0, 4)
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Jämför offerter" ingress="Skicka samma förfrågan till flera firmor, och se priserna sida vid sida räknade på samma sätt."
        forklaring={<>
          <p>Skriv vad ni vill ha gjort. Styrsam gör en förfrågan som ni skickar själva till firmorna, så att alla svarar på samma sak.</p>
          <p>När offerterna kommer lägger ni in dem här. Priser utan moms räknas om, eftersom föreningen betalar momsen själv.</p>
          <p>Styrsam säger till om en offert är på väg att gå ut, om priset inte är fast, om firman är spärrad och om någon i styrelsen har en koppling till den.</p>
          <p>När styrelsen har valt sparas vem som valde och varför. Offerterna ligger sedan fast, så att revisorn kan se samma jämförelse.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={igen}>Försök igen</Knapp></div></Kort>}
      {!allt && !fel && <Skelett rader={4} />}
      {allt && (
        <div className="space-y-10">
          {farSkriva && <Knapp variant="primar" onClick={() => setVy({ slag: 'arbete', id: null })}>Ta in offerter på ett arbete</Knapp>}
          {allt.arbeten.length === 0 && <Kort><p className="font-bold">Inga arbeten är inlagda</p><p className="mt-1 max-w-prose text-muted">{farSkriva ? 'Börja med det ni behöver ha gjort härnäst, eller med ett avtal som snart löper ut. Styrsam skriver förfrågan åt er.' : 'Här syns offerterna när styrelsen har börjat ta in dem.'}</p></Kort>}
          {oppna.length > 0 && <section aria-labelledby="of-oppna"><h2 id="of-oppna" className="text-h3">Att välja mellan</h2><ul className="ark mt-3">{oppna.map((w) => <Arbetsrad key={w.id} a={w} oppna={() => setValt(w.id)} />)}</ul></section>}
          {farSkriva && kommer.length > 0 && (
            <section aria-labelledby="of-plan">
              <h2 id="of-plan" className="text-h3">Snart dags enligt underhållsplanen</h2>
              <ul className="ark mt-3" data-test="fran-planen">
                {kommer.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                    <p className="min-w-0 flex-1 basis-64"><span className="font-bold">{u.del}.</span> {u.atgard}<span className="block text-muted">{u.ar! < ar ? `Var planerat till ${u.ar}` : `Planerat till ${u.ar}`}{u.kostnad != null ? `, uppskattat till ${kr(u.kostnad)}` : ''}.</span></p>
                    <Knapp onClick={() => setVy({ slag: 'arbete', id: null, fran: u })}>Ta in offerter<span className="sr-only"> på {gemen(u.atgard)}</span></Knapp>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {valda.length > 0 && <section aria-labelledby="of-valda"><h2 id="of-valda" className="text-h3">Valda</h2><ul className="ark mt-3">{valda.map((w) => <Arbetsrad key={w.id} a={w} oppna={() => setValt(w.id)} />)}</ul></section>}
        </div>
      )}
    </div>
  )
}

const antalText = (n: number) => (n === 0 ? 'Inga offerter än' : n === 1 ? 'En offert' : `${n} offerter`)
function Arbetsrad({ a, oppna }: { a: Arbete; oppna: () => void }) {
  const j = jamfor(a.offerter), vald = a.offerter.find((o) => o.id === a.valdId), d = a.svarSenast ? dagarTill(a.svarSenast) : null
  return (
    <li className="!p-0" data-traff={a.id}>
      <button type="button" onClick={oppna} data-test="arbete" className="flex min-h-20 w-full items-center gap-4 px-4 py-4 text-left hover:bg-bg sm:px-6">
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-h4 font-semibold">{a.rubrik}</span>
          <span className="block text-muted">{vald ? `${vald.firma}, ${prisText(vald, a)}.` : <>{antalText(a.offerter.length)}{j[0]?.pris != null ? `, ${j.length > 1 ? 'lägst ' : ''}${prisText(j[0].offert, a)}` : ''}.{d != null && (d >= 0 ? ` Svar senast ${datumIhop(a.svarSenast!)}.` : ' Sista svarsdagen har varit.')}</>}</span>
        </span>
        <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
      </button>
    </li>
  )
}

type Gor = (vad: () => Promise<unknown>, text: string, felet?: string, angra?: () => void) => Promise<boolean>
function Ett({ a, allt, mig, foreningNamn, foreningId, far, valjer, gor, tillbaka, oppna }: {
  a: Arbete; allt: Allt; mig: Mig; foreningNamn: string; foreningId: string; far: boolean; valjer: boolean; gor: Gor; tillbaka: () => void; oppna: (v: Vy) => void
}) {
  const { ga, meddela, meddelaFel } = useApp()
  const [valjs, setValjs] = useState<string | null>(null)
  const [tarBort, setTarBort] = useState<string | null>(null)
  const idag = lokalIdag(), j = jamfor(a.offerter), vald = a.offerter.find((o) => o.id === a.valdId) ?? null
  const plan = allt.underhall.find((u) => u.id === a.underhallId) ?? null
  const noter = useMemo(() => new Map(a.offerter.map((o) => [o.id, anmarkningar(o, a.offerter, { idag: a.valdNar ?? idag, firmor: allt.firmor, jav: allt.jav, antalFakturor: (id) => allt.antal.get(id) ?? 0 })])), [a, allt, idag])
  const kopiera = async (t: string) => { try { await navigator.clipboard.writeText(t); meddela('Texten är kopierad. Klistra in den i ett mejl.') } catch { meddelaFel('Det gick inte att kopiera. Markera texten och kopiera den för hand.') } }
  const fraga = (o: Offert) => {
    sparaUtkast(`forslag-offert:${foreningId}`, { text: beslutstext(a, o), bakgrund: bakgrund(a, a.valdId === o.id ? o : null) })
    try { sessionStorage.setItem(FRAGA_FORSLAG, 'offert') } catch { /* utan lagring öppnas sidan utan formuläret */ }
    ga('forslag')
  }
  const text = forfraganText(a, foreningNamn, mig.namn)
  const mejl = `mailto:?subject=${encodeURIComponent(`Förfrågan om offert: ${a.rubrik}`)}&body=${encodeURIComponent(text)}`
  const priser = j.filter((x) => x.pris != null)
  return (
    <div>
      <Sidhuvud tillbaka={tillbaka} titel={a.rubrik} ingress={a.underlag ?? undefined} />
      <div className="space-y-10">
        {vald && <Vald a={a} vald={vald} vem={a.valdAv ? allt.namn[a.valdAv] ?? null : null} plan={plan} far={far} valjer={valjer} gor={gor} foreningId={foreningId} fraga={() => fraga(vald)} kopiera={() => kopiera(nejTackText(a, foreningNamn, mig.namn))} />}
        {!vald && a.offerter.length === 0 && (
          <Kort>
            <section aria-labelledby="of-text">
              <h2 id="of-text" className="text-h3">Skicka förfrågan</h2>
              <p className="mt-2 max-w-prose text-muted">Skicka samma text till två eller tre firmor. Styrsam skickar inget själv.{a.svarSenast && ` Ni har bett om svar senast ${datumIhop(a.svarSenast)}.`}</p>
              <Forfragan text={text} mejl={mejl} kopiera={() => kopiera(text)} />
            </section>
          </Kort>
        )}
        {a.offerter.length > 0 && (
          <section aria-labelledby="of-jamfor">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h2 id="of-jamfor" className="text-h3">{a.offerter.length === 1 ? 'En offert' : `${a.offerter.length} offerter`}</h2>
              {far && !vald && <Knapp variant={priser.length < 2 ? 'primar' : 'sekundar'} onClick={() => oppna({ slag: 'offert', arbete: a.id, id: null })}>Lägg in en offert</Knapp>}
            </div>
            {!vald && priser.length < 2 && <p className="mt-2 max-w-prose text-muted">Ta in minst en offert till, så att ni har något att jämföra med. Tre brukar räcka.</p>}
            {priser.length > 1 && <p className="mt-2 max-w-prose text-muted" data-test="skillnad">Det skiljer {kr(priser.at(-1)!.pris! - priser[0].pris!)}{a.prisPer === 'ar' ? ' om året' : ''} mellan den lägsta och den högsta. Alla priser är med moms.</p>}
            <ul className="offerter" data-test="offerter" style={{ '--rader': a.prisPer === 'totalt' ? 6 : 5 } as React.CSSProperties}>
              {j.map((x) => (
                <Offertkort key={x.offert.id} x={x} a={a} vald={a.valdId === x.offert.id} noter={noter.get(x.offert.id) ?? []} dok={allt.dok.find((d) => d.id === x.offert.dokumentId) ?? null} far={far && !vald}
                  kryssa={(falt, pa) => { void gor(() => kryssaOffert(x.offert.id, falt, pa), 'Sparat.') }}>
                  {far && !vald && (tarBort === x.offert.id
                    ? <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><span className="font-bold">Ta bort offerten?</span><Knapp onClick={() => gor(() => taBortOffert(x.offert.id), `Offerten från ${x.offert.firma} är borttagen.`, 'Den togs inte bort.')}>Ja, ta bort</Knapp><Knapp variant="lank" onClick={() => setTarBort(null)}>Avbryt</Knapp></div>
                    : valjs === x.offert.id
                      ? <Valj x={x} stang={() => setValjs(null)} valj={(motivering) => gor(() => valjOffert(a.id, x.offert.id, motivering), `${x.offert.firma} är vald.`, 'Valet sparades inte.')} />
                      : <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        {valjer && x.pris != null && <Knapp disabled={(noter.get(x.offert.id) ?? []).some((n) => n.text.startsWith('Du har') || n.text.startsWith('Styrelsen har spärrat'))} onClick={() => setValjs(x.offert.id)}>Välj<span className="sr-only"> {x.offert.firma}</span></Knapp>}
                        <Mer om={x.offert.firma}>
                          {x.pris != null && <Knapp variant="lank" onClick={() => fraga(x.offert)}>Fråga styrelsen först</Knapp>}
                          <Knapp variant="lank" onClick={() => oppna({ slag: 'offert', arbete: a.id, id: x.offert.id })}>Ändra</Knapp>
                          <Knapp variant="lank" onClick={() => setTarBort(x.offert.id)}>Ta bort</Knapp>
                        </Mer>
                      </div>)}
                </Offertkort>
              ))}
            </ul>
          </section>
        )}
        {far && !vald && a.offerter.length === 0 && <div><Knapp variant="primar" onClick={() => oppna({ slag: 'offert', arbete: a.id, id: null })}>Lägg in en offert</Knapp></div>}
        {!vald && a.offerter.length > 0 && far && (
          <details className="rounded-card border border-line bg-card px-5" data-test="forfragan"><summary className="min-h-14 cursor-pointer py-3 font-bold">Förfrågan till en firma till</summary><div className="pb-5"><Forfragan text={text} mejl={mejl} kopiera={() => kopiera(text)} /></div></details>
        )}
        {far && !vald && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Knapp variant="lank" onClick={() => oppna({ slag: 'arbete', id: a.id })}>Ändra arbetet</Knapp>
            {tarBort === 'arbete' ? <><span className="font-bold">Ta bort arbetet{a.offerter.length ? ' och offerterna' : ''}?</span><Knapp onClick={async () => { if (await gor(() => taBortArbete(a.id), `”${a.rubrik}” är borttaget.`, 'Det togs inte bort.')) tillbaka() }}>Ja, ta bort</Knapp><Knapp variant="lank" onClick={() => setTarBort(null)}>Avbryt</Knapp></>
              : <Knapp variant="lank" onClick={() => setTarBort('arbete')}>Ta bort arbetet</Knapp>}
          </div>
        )}
      </div>
    </div>
  )
}

const Forfragan = ({ text, mejl, kopiera }: { text: string; mejl: string; kopiera: () => void }) => (
  <>
    <div className="mt-4 max-h-80 overflow-y-auto whitespace-pre-line rounded-card border border-line bg-bg p-4" tabIndex={0} role="group" aria-label="Texten i förfrågan" data-test="forfragan-text">{text}</div>
    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
      <Knapp onClick={kopiera}>Kopiera texten</Knapp>
      <DelaKnapp etikett="Dela" om="förfrågan" text={text} />
      <a href={mejl} className="inline-flex min-h-12 items-center font-bold underline decoration-line decoration-2 underline-offset-4">Öppna i ett mejl</a>
    </div>
  </>
)

function Offertkort({ x, a, vald, noter, dok, far, kryssa, children }: { x: Jamford; a: Arbete; vald: boolean; noter: ReturnType<typeof anmarkningar>; dok: Dok | null; far: boolean; kryssa: (falt: 'fskatt' | 'forsakring' | 'referenser', pa: boolean) => void; children: React.ReactNode }) {
  const { meddelaFel } = useApp()
  const o = x.offert
  const rad = (namn: string, varde: string | null) => <div><dt>{namn}</dt><dd className={varde ? '' : 'text-muted'}>{varde ?? 'Inte angivet'}</dd></div>
  return (
    <li className={`offert ${vald ? 'vald' : ''}`} data-test="offert">
      <div>
        <h3 className="font-serif text-h4 font-semibold">{o.firma}</h3>
        <p className="mt-1 font-serif text-[2rem] font-light leading-tight tabular-nums">{x.pris == null ? <span className="text-muted">Inget pris än</span> : kr(x.pris)}</p>
        <div className="bana" aria-hidden="true"><i className="ut" style={{ width: `${x.andel * 100}%` }} /></div>
        <p>{x.lagst ? <Markning ton="klar">Lägst pris</Markning> : x.mer > 0 ? `${kr(x.mer)} mer än den lägsta` : x.pris == null ? 'Skriv in priset när det kommer.' : a.prisPer === 'ar' ? 'Per år, med moms' : 'Med moms'}</p>
        {o.moms === 'exkl' && o.pris != null && <p className="mt-1 text-muted">Offerten säger {kr(o.pris)} utan moms. Här är 25 procent moms med.</p>}
      </div>
      <dl>
        {rad('Pris', PRISFORM[o.prisform])}
        {rad('Ingår', o.ingar)}
        {rad('Ingår inte', o.ingarInte)}
        {rad('Kan börja', o.kanBorja)}
        {a.prisPer === 'totalt' && rad('Garanti', o.garanti)}
        {rad('Gäller till', o.giltigTill ? `${datumIhop(o.giltigTill)}${dagarTill(o.giltigTill) >= 0 && dagarTill(o.giltigTill) <= 14 && !a.valdId ? `, om ${dagarText(dagarTill(o.giltigTill))}` : ''}` : null)}
      </dl>
      <fieldset>
        <legend className="font-bold">Har ni kontrollerat?</legend>
        {kontrollerat(o).map((k) => far
          ? <label key={k.id} className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" checked={k.klar} onChange={(e) => kryssa(k.id, e.target.checked)} className="size-6 shrink-0 accent-[var(--c-ink)]" />{k.namn}</label>
          : <p key={k.id} className="flex min-h-9 items-center gap-2">{k.klar ? <Ikon namn="klar" className="size-5 shrink-0 text-ok" /> : <span className="grid size-5 shrink-0 place-items-center" aria-hidden="true">–</span>}{k.namn}{k.klar ? '' : ', inte kontrollerat'}</p>)}
      </fieldset>
      <ul className="space-y-2">{noter.filter((n) => n.slag !== 'info' || !n.text.startsWith('Ingår inte')).map((n) => (
        <li key={n.text} className={`flex items-start gap-2 ${n.slag === 'info' || a.valdId ? 'text-muted' : n.slag === 'stopp' ? 'font-bold text-err' : 'font-bold'}`}>{n.slag !== 'info' && !a.valdId && <Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />}<span>{n.text}</span></li>
      ))}{dok && <li><Knapp variant="lank" onClick={() => oppnaFil(dok.filvag, meddelaFel)}>Öppna offerten<span className="sr-only"> från {o.firma}</span></Knapp></li>}</ul>
      <div>{vald ? <Stampel>Vald</Stampel> : children}</div>
    </li>
  )
}

function Valj({ x, stang, valj }: { x: Jamford; stang: () => void; valj: (motivering: string) => Promise<boolean> }) {
  const [text, setText] = useState(''), [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const kravs = !x.lagst && x.mer > 0
  return (
    <form noValidate data-test="valj-form" onSubmit={async (e) => {
      e.preventDefault()
      if (kravs && text.trim().length < 5) { setFel('Skriv varför ni väljer den här, när den inte har lägst pris.'); return }
      setFel(''); setSparar(true); if (await valj(text)) stang(); setSparar(false)
    }}>
      <Falt etikett={kravs ? 'Varför väljer ni den?' : 'Varför väljer ni den? Om du vill'} hjalp={kravs ? `Den kostar ${kr(x.mer)} mer än den lägsta. Skälet sparas till revisorn.` : 'Skälet sparas till revisorn och nästa styrelse.'}>
        <textarea rows={3} maxLength={1000} className={inmatning} value={text} onChange={(e) => setText(e.target.value)} />
      </Falt>
      <FelRad text={fel} />
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2"><Knapp variant="primar" type="submit" disabled={sparar}>Spara valet</Knapp><Knapp variant="lank" onClick={stang}>Avbryt</Knapp></div>
    </form>
  )
}

// Efter valet: beslutet, beställningen, de andra firmorna och planen.
function Vald({ a, vald, vem, plan, far, valjer, gor, foreningId, fraga, kopiera }: { a: Arbete; vald: Offert; vem: string | null; plan: Underhall | null; far: boolean; valjer: boolean; gor: Gor; foreningId: string; fraga: () => void; kopiera: () => void }) {
  const pris = medMoms(vald), andra = a.offerter.length - 1
  return (
    <Kort ton="klar">
      <section aria-labelledby="of-vald" data-test="vald">
        <h2 id="of-vald" className="font-serif text-[1.75rem] font-light leading-tight md:text-[2.25rem]">{vald.firma}, {prisText(vald, a)}</h2>
        <p className="mt-2 max-w-prose text-muted">Vald{vem ? ` av ${vem}` : ''}{a.valdNar ? ` den ${datumIhop(a.valdNar)}` : ''}.</p>
        {a.motivering && <p className="mt-2 max-w-prose">{a.motivering}</p>}
        {far && (
          <ul className="mt-5 space-y-4 border-t border-line pt-5">
            <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><span className="min-w-0 flex-1 basis-64">Har styrelsen inte fattat beslutet än? Ställ frågan, så finns svaren sparade.</span><Knapp onClick={fraga}>Fråga styrelsen</Knapp></li>
            {andra > 0 && <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><span className="min-w-0 flex-1 basis-64">Tacka nej till {andra === 1 ? 'den andra firman' : `de andra ${andra} firmorna`}, så svarar de gärna nästa gång.</span><Knapp onClick={kopiera}>Kopiera ett svar</Knapp></li>}
            {plan && pris != null && a.prisPer === 'totalt' && !plan.klar && (plan.kostnad == null || Math.abs(plan.kostnad - pris) > plan.kostnad * 0.05) && (
              <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><span className="min-w-0 flex-1 basis-64">Underhållsplanen säger {plan.kostnad == null ? 'ingen kostnad' : kr(plan.kostnad)}. Skriv in priset ni fick, så stämmer planen och budgeten.</span>
                <Knapp onClick={() => gor(() => sparaUnderhall(foreningId, plan.id, { del: plan.del, atgard: plan.atgard, ar: plan.ar, kostnad: pris }), 'Kostnaden i underhållsplanen är ändrad.')}>Ändra till {kr(pris)}</Knapp></li>
            )}
          </ul>
        )}
        {valjer && <div className="mt-4"><Mer om="valet"><Knapp variant="lank" onClick={() => gor(() => valjOffert(a.id, null, null), 'Valet är ångrat. Offerterna går att ändra igen.')}>Ångra valet</Knapp></Mer></div>}
      </section>
    </Kort>
  )
}

function Arbetsform({ foreningId, arbete, fran, underhall, klar }: { foreningId: string; arbete: Arbete | null; fran?: Underhall; underhall: Underhall[]; klar: (text?: string, id?: string) => void }) {
  const borjan: NyttArbete = arbete ? { rubrik: arbete.rubrik, underlag: arbete.underlag, svarSenast: arbete.svarSenast, prisPer: arbete.prisPer, underhallId: arbete.underhallId }
    : { rubrik: fran ? rubrikFranPlan(fran.del, fran.atgard) : '', underlag: null, svarSenast: null, prisPer: 'totalt', underhallId: fran?.id ?? null }
  const nyckel = `arbete:${foreningId}:${arbete?.id ?? fran?.id ?? 'nytt'}`
  const [utkast, setUtkast] = useState(() => hamtaUtkast<NyttArbete>(nyckel))
  const [d, setD] = useState<NyttArbete>(utkast ?? borjan)
  const [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const slang = useUtkast(nyckel, d, JSON.stringify(d) !== JSON.stringify(borjan))
  const satt = (x: Partial<NyttArbete>) => setD((v) => ({ ...v, ...x }))
  const plan = underhall.find((u) => u.id === d.underhallId)
  return (
    <form noValidate data-test="arbete-form" onSubmit={async (e) => {
      e.preventDefault()
      if (d.rubrik.trim().length < 3) { setFel('Skriv vad ni vill ha gjort.'); return }
      if (!arbete && d.svarSenast && d.svarSenast < lokalIdag()) { setFel('Välj en sista svarsdag som inte redan har varit.'); return }
      setFel(''); setSparar(true)
      try { const id = await sparaArbete(foreningId, arbete?.id ?? null, d); slang(); klar(arbete ? 'Arbetet är ändrat.' : 'Förfrågan är klar att skicka.', id) }
      catch (err) { setFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
    }}>
      <Sidhuvud tillbaka={() => klar()} titel={arbete ? 'Ändra arbetet' : 'Vad vill ni ha gjort?'} ingress="Det ni skriver hamnar i förfrågan till firmorna. Ju tydligare det är, desto lättare blir offerterna att jämföra." />
      <Kort>
        <div className="space-y-5">
          {utkast && <UtkastRad borjaOm={() => { slang(); setUtkast(null); setD(borjan) }} />}
          <Falt etikett="Arbetet, kort" hjalp="Till exempel Takomläggning, eller Städning av trapphusen."><input className={inmatning} required maxLength={200} value={d.rubrik} onChange={(e) => satt({ rubrik: e.target.value })} /></Falt>
          <Falt etikett="Vad som ska ingå" hjalp="Mängder och mått, hur ofta, och vad firman ska ta hand om. Till exempel: fyra trapphus med fyra våningar, varje vecka."><textarea rows={5} maxLength={4000} className={inmatning} value={d.underlag ?? ''} onChange={(e) => satt({ underlag: e.target.value || null })} /></Falt>
          <fieldset>
            <legend className="font-bold">Hur betalar ni?</legend>
            {([['totalt', 'Ett pris för hela arbetet'], ['ar', 'Ett avtal som löper, med pris per år']] as const).map(([id, t]) => (
              <label key={id} className="flex min-h-12 cursor-pointer items-center gap-3"><input type="radio" name="prisper" checked={d.prisPer === id} onChange={() => satt({ prisPer: id })} className="size-6 shrink-0 accent-[var(--c-ink)]" />{t}</label>
            ))}
          </fieldset>
          <div className="max-w-xs"><Falt etikett="Svar senast, om du vill" hjalp="Två till tre veckor brukar räcka."><input type="date" className={inmatning} value={d.svarSenast ?? ''} onChange={(e) => satt({ svarSenast: e.target.value || null })} /></Falt></div>
          {plan && <p className="text-muted">Hör till underhållsplanen: {plan.del}, {gemen(plan.atgard)}{plan.ar ? `, ${plan.ar}` : ''}. <Knapp variant="lank" onClick={() => satt({ underhallId: null })}>Ta bort kopplingen</Knapp></p>}
        </div>
        <FelRad text={fel} />
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : arbete ? 'Spara ändringarna' : 'Skriv förfrågan'}</Knapp><Knapp variant="lank" onClick={() => { slang(); klar() }}>Avbryt</Knapp></div>
      </Kort>
    </form>
  )
}

const TOM: NyOffert = { firma: '', orgnr: null, pris: null, moms: 'inkl', prisform: 'fast', ingar: null, ingarInte: null, giltigTill: null, kanBorja: null, garanti: null, fskatt: false, forsakring: false, referenser: false, dokumentId: null }
function Offertform({ foreningId, arbete: a, offert, dok, firmor, klar }: { foreningId: string; arbete: Arbete; offert: Offert | null; dok: Dok[]; firmor: Kanner[]; klar: (text?: string) => void }) {
  const borjan: NyOffert = offert ? { firma: offert.firma, orgnr: offert.orgnr, pris: offert.pris, moms: offert.moms, prisform: offert.prisform, ingar: offert.ingar, ingarInte: offert.ingarInte, giltigTill: offert.giltigTill, kanBorja: offert.kanBorja, garanti: offert.garanti, fskatt: offert.fskatt, forsakring: offert.forsakring, referenser: offert.referenser, dokumentId: offert.dokumentId } : TOM
  const nyckel = `offert:${a.id}:${offert?.id ?? 'ny'}`
  const forst = { d: borjan, pris: borjan.pris == null ? '' : borjan.pris.toLocaleString('sv-SE') }
  const [utkast, setUtkast] = useState(() => hamtaUtkast<typeof forst>(nyckel))
  const [d, setD] = useState<NyOffert>(utkast?.d ?? forst.d)
  const [pris, setPris] = useState(utkast?.pris ?? forst.pris)
  const [val, setVal] = useState(tomtVal)
  const [fel, setFel] = useState(''), [sparar, setSparar] = useState('')
  const slang = useUtkast(nyckel, { d, pris }, JSON.stringify({ d, pris }) !== JSON.stringify(forst))
  const satt = (x: Partial<NyOffert>) => setD((v) => ({ ...v, ...x }))
  const n = tal(pris)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (d.firma.trim().length < 2) { setFel('Skriv vilken firma offerten kommer från.'); return }
    if (n != null && !(n > 0 && n <= 1e9)) { setFel('Skriv priset med siffror, till exempel 48 000.'); return }
    if (d.orgnr && d.orgnr.replace(/\D/g, '').length !== 10) { setFel('Ett organisationsnummer har tio siffror. Lämna tomt om det inte står i offerten.'); return }
    if (valFel(val)) { setFel(valFel(val)); return }
    setFel(''); setSparar(val.sidor.length > 0 ? 'Gör om fotona till en pdf' : 'Sparar')
    let vag = ''
    try {
      let dokumentId = d.dokumentId
      if (harVal(val)) {
        vag = await laddaUpp(foreningId, 'dokument', await valTillFil(val))
        dokumentId = await sparaDokument(foreningId, { filvag: vag, typ: 'ovrigt', titel: `Offert från ${d.firma.trim()}: ${a.rubrik}`.slice(0, 200), datum: lokalIdag() })
        vag = ''
        satt({ dokumentId }); setVal(tomtVal)
      }
      await sparaOffert(foreningId, a.id, offert?.id ?? null, { ...d, orgnr: d.orgnr ? d.orgnr.replace(/\D/g, '').replace(/^(\d{6})(\d{4})$/, '$1-$2') : null, pris: n == null ? null : Math.round(n), dokumentId })
      slang(); klar(offert ? `Offerten från ${d.firma.trim()} är ändrad.` : `Offerten från ${d.firma.trim()} är inlagd.`)
    } catch (err) {
      if (vag) await taBortFil(vag, err)
      setFel(`Offerten sparades inte. ${felText(err)}`); setSparar('')
    }
  }
  const lank = dok.find((x) => x.id === d.dokumentId)
  return (
    <form onSubmit={spara} noValidate data-test="offert-form">
      <Sidhuvud tillbaka={() => klar()} titel={offert ? 'Ändra offerten' : 'Lägg in en offert'} ingress={a.rubrik} />
      <Kort>
        <div className="space-y-6">
          {utkast && <UtkastRad borjaOm={() => { slang(); setUtkast(null); setD(forst.d); setPris(forst.pris) }} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="Firma"><input className={inmatning} list="offert-firmor" required maxLength={200} value={d.firma} onChange={(e) => { const f = firmor.find((x) => x.namn === e.target.value); satt({ firma: e.target.value, ...(f?.orgnr && !d.orgnr ? { orgnr: f.orgnr } : {}) }) }} /></Falt>
            <datalist id="offert-firmor">{firmor.map((f) => <option key={f.id} value={f.namn} />)}</datalist>
            <Falt etikett="Organisationsnummer, om det står"><input className={inmatning} inputMode="numeric" maxLength={13} value={d.orgnr ?? ''} onChange={(e) => satt({ orgnr: e.target.value || null })} /></Falt>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett={a.prisPer === 'ar' ? 'Pris per år i kronor' : 'Pris i kronor'} hjalp="Lämna tomt om det inte har kommit."><input className={inmatning} inputMode="numeric" maxLength={14} value={pris} onChange={(e) => setPris(e.target.value)} onBlur={() => { if (n != null && !Number.isNaN(n)) setPris(Math.round(n).toLocaleString('sv-SE')) }} /></Falt>
            <fieldset>
              <legend className="font-bold">Är momsen med i priset?</legend>
              <div className="flex flex-wrap gap-x-8">{([['inkl', 'Ja, med moms'], ['exkl', 'Nej, utan moms']] as const).map(([id, t]) => <label key={id} className="flex min-h-12 cursor-pointer items-center gap-3"><input type="radio" name="moms" checked={d.moms === id} onChange={() => satt({ moms: id })} className="size-6 shrink-0 accent-[var(--c-ink)]" />{t}</label>)}</div>
              {d.moms === 'exkl' && n != null && n > 0 && <p className="text-muted">Med moms blir det {kr(Math.round(n * 1.25))}.</p>}
            </fieldset>
          </div>
          <Falt etikett="Hur priset är satt"><select className={inmatning} value={d.prisform} onChange={(e) => satt({ prisform: e.target.value as NyOffert['prisform'] })}>{Object.entries(PRISFORM).map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></Falt>
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="Vad som ingår"><textarea rows={3} maxLength={2000} className={inmatning} value={d.ingar ?? ''} onChange={(e) => satt({ ingar: e.target.value || null })} /></Falt>
            <Falt etikett="Vad som inte ingår"><textarea rows={3} maxLength={2000} className={inmatning} value={d.ingarInte ?? ''} onChange={(e) => satt({ ingarInte: e.target.value || null })} /></Falt>
            <Falt etikett="När de kan börja"><input className={inmatning} maxLength={120} value={d.kanBorja ?? ''} onChange={(e) => satt({ kanBorja: e.target.value || null })} /></Falt>
            {a.prisPer === 'totalt' && <Falt etikett="Garanti"><input className={inmatning} maxLength={120} value={d.garanti ?? ''} onChange={(e) => satt({ garanti: e.target.value || null })} /></Falt>}
            <Falt etikett="Offerten gäller till"><input type="date" className={inmatning} value={d.giltigTill ?? ''} onChange={(e) => satt({ giltigTill: e.target.value || null })} /></Falt>
          </div>
          {lank ? <p>Offerten finns som dokument: {lank.titel}. <Knapp variant="lank" onClick={() => satt({ dokumentId: null })}>Ta bort kopplingen</Knapp></p>
            : <Filval etikett="Offerten som fil, om du vill" hjalp="En pdf eller foton. Den läggs också bland föreningens dokument." val={val} satt={setVal} />}
        </div>
        <FelRad text={fel} />
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp variant="primar" type="submit" disabled={!!sparar}>{sparar || (offert ? 'Spara ändringarna' : 'Spara offerten')}</Knapp><Knapp variant="lank" onClick={() => { slang(); klar() }}>Avbryt</Knapp></div>
      </Kort>
    </form>
  )
}
