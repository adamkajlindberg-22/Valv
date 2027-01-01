import { useEffect, useMemo, useState, type ReactNode, useLayoutEffect, useRef } from 'react'
import { Avsnitt, Falt, inmatning, Knapp, Kort, Mer, Sidhuvud, Skelett, Stampel, useApp } from '../ui'
import {
  antaBudget, hamtaBudgetar, hamtaBudgetgrund, hamtaLan, hamtaMoten, hamtaPlatser, hamtaNamn, hamtaUnderhall, laggTillHandling, lokalIdag, nyBudget, sparaBudget, sparaRakenskapsar, taBortBudget,
  type Budgetgrund, type Lan, type Mote, type Underhall,
} from './data'
import { arIn, arNu, arsnamn, delAvAret, folj, forslag, fragaOmForra, harSiffror, hogreRanta, hundralapp, IN, period, rackerMed, radnamn, rakna, saknarHelaAret, UT, type Budget, type Budgetrad, type Grund, type Uppfoljning } from './budget'
import type { Allt as Platser } from './platser'
import { Radform, Utfallsform } from './Budgetform'
import { FelRad } from './FelRad'
import { MANADER } from './bilder'
import { NYHET_FORSLAG } from './nyhetforslag'
import { pappersark, skrivUtPapper } from './papper'
import { datumIhop, datumMedAr, felText, gemen, kr, svDatum } from './text'
import { krTal as tal } from './belopp'
import { useVersion } from './nat'

/* Budget och årsavgift. Överst står svaret: går året ihop, och vad behöver avgiften vara om det inte gör det.
   Under svaret går det att prova en annan avgift och en annan ränta. Avgiften kan sparas, räntan är bara ett prov. */

const hela = (n: number) => kr(Math.round(n))
export const pct = (n: number) => `${Math.abs(n).toLocaleString('sv-SE', { maximumFractionDigits: 2 })}\u00a0procent`
const medTecken = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('sv-SE', { maximumFractionDigits: 2 })}`
const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
// Månaden i räkenskapsåret som en riktig månad: 4 i ett kalenderår är april.
export const manadFor = (b: { ar: number; franManad: number }, start: number) => {
  const m = start - 1 + b.franManad - 1
  return { namn: MANADER[m % 12].toLowerCase(), ar: b.ar + Math.floor(m / 12), nr: (m % 12) + 1 }
}
const hojd = (n: number) => (n > 0 ? 'höjas' : 'sänkas')

type Allt = { platser: Platser | null; budgetar: Budget[]; grund: Budgetgrund; lan: Lan[]; underhall: Underhall[]; moten: Mote[]; namn: Record<string, string> }

export function BudgetSida({ foreningId, foreningNamn, farSkriva, ordinarie }: { foreningId: string; foreningNamn: string; farSkriva: boolean; ordinarie: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const idag = lokalIdag()
  const [allt, setAllt] = useState<Allt | null>(null)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [valt, setValt] = useState<number | null>(null)
  const [vy, setVy] = useState<'rader' | 'utfall' | null>(null)
  const [arbetar, setArbetar] = useState(false)
  useEffect(() => {
    let borta = false; setFel('')
    Promise.all([hamtaBudgetar(foreningId), hamtaBudgetgrund(foreningId), hamtaLan(foreningId), hamtaUnderhall(foreningId), hamtaMoten(foreningId).catch(() => []), hamtaPlatser(foreningId).catch(() => null)])
      .then(async ([budgetar, grund, lan, underhall, moten, platser]) => {
        const namn = await hamtaNamn(budgetar.map((b) => b.antagenAv).filter((x): x is string => !!x)).catch(() => ({}))
        if (!borta) setAllt({ budgetar, grund, lan, underhall, moten, namn, platser })
      }).catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])
  const igen = () => setVersion((v) => v + 1)

  const start = allt?.grund.start ?? 1, sam = !!allt?.grund.samfallighet
  const iAr = arNu(idag, start)
  // Det som man arbetar med just nu visas först: ett utkast, annars budgeten som gäller.
  const forst = allt ? allt.budgetar.find((b) => !b.antagen) ?? allt.budgetar.find((b) => b.ar === iAr) ?? allt.budgetar.at(-1) ?? null : null
  const b = allt?.budgetar.find((x) => x.ar === valt) ?? forst
  const forra = allt && b ? allt.budgetar.find((x) => x.ar === b.ar - 1) ?? null : null
  const grundFor = (ar: number): Grund => ({ forra: allt!.budgetar.find((x) => x.ar === ar - 1) ?? null, lan: allt!.lan, underhall: allt!.underhall, kostnader: allt!.grund.kostnader, firmor: allt!.grund.firmor, idag, start, platser: allt!.platser })
  // Nästa år går att börja på när som helst. Årets budget erbjuds bara om det inte finns någon.
  const kanBorja = allt ? [iAr, iAr + 1].filter((ar) => !allt.budgetar.some((x) => x.ar === ar) && (ar === iAr + 1 || allt.budgetar.length === 0)) : []

  const borja = async (ar: number) => {
    setArbetar(true)
    try {
      const rader = forslag(ar, grundFor(ar))
      await nyBudget(foreningId, ar, rader)
      setValt(ar); setVy(rader.some((r) => r.slag === 'arsavgifter' && r.belopp > 0) ? null : 'rader'); igen()
      meddela(`Budgeten för ${arsnamn(ar, start)} är påbörjad.`)
    } catch (e) { meddelaFel(`Budgeten skapades inte. ${felText(e)}`) }
    setArbetar(false)
  }
  const gor = async (vad: () => Promise<void>, text: string, felet = 'Det sparades inte.') => {
    setArbetar(true)
    if (b) setValt(b.ar)   // samma år visas efteråt, också när utkastet har blivit en antagen budget
    try { await vad(); meddela(text); igen(); return true } catch (e) { meddelaFel(`${felet} ${felText(e)}`); return false } finally { setArbetar(false) }
  }

  if (allt && b && vy === 'rader') return <Radform foreningId={foreningId} budget={b} grund={grundFor(b.ar)} sam={sam} klar={(t) => { setVy(null); if (t) { meddela(t); igen() } }} />
  if (allt && b && vy === 'utfall') return <Utfallsform foreningId={foreningId} budget={b} grund={grundFor(b.ar)} sam={sam} klar={(t) => { setVy(null); if (t) { meddela(t); igen() } }} />

  const borjaKnappar = farSkriva && kanBorja.length > 0
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Budget och årsavgift" ingress="Vad som kommer in, vad som går ut och vad avgiften behöver vara för att året ska gå ihop."
        forklaring={<>
          <p>Budgeten räknas i pengar som kommer in och pengar som betalas ut. Avskrivningar är inte med, eftersom de inte är betalningar. De finns i årsredovisningen, och därför kan siffrorna skilja sig åt.</p>
          <p>Raden Sparande till underhåll är genomsnittet av de närmaste tio åren i underhållsplanen. Då betalar alla år lika mycket, i stället för att avgiften höjs kraftigt det år taket läggs om.</p>
          <p>Räntor och amortering hämtas från Föreningens lån. Allt går att ändra innan styrelsen har antagit budgeten.</p>
          <p>Styrsam räknar på det ni har skrivit in. Hur stor avgiften ska vara bestämmer styrelsen, efter vad stadgarna säger.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={igen}>Försök igen</Knapp></div></Kort>}
      {!allt && !fel && <Skelett rader={5} />}
      {allt && !b && <Tomt kan={kanBorja} far={farSkriva} start={start} borja={borja} arbetar={arbetar} grund={kanBorja.length ? forslag(kanBorja[0], grundFor(kanBorja[0])) : []} />}
      {allt && b && (
        <>
          {(allt.budgetar.length > 1 || borjaKnappar) && (
            <div className="utskrift-dold mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <Arsflikar ar={allt.budgetar.map((x) => x.ar)} valt={b.ar} namn={(ar) => arsnamn(ar, start)} valj={setValt} />
              {borjaKnappar && kanBorja.map((ar) => <Knapp key={ar} variant="primar" disabled={arbetar} onClick={() => borja(ar)}>Börja på budgeten för {arsnamn(ar, start)}</Knapp>)}
            </div>
          )}
          <div id="budgetpanel" role={allt.budgetar.length > 1 ? 'tabpanel' : undefined} aria-label={allt.budgetar.length > 1 ? `Budget ${arsnamn(b.ar, start)}` : undefined}>
            <Ett key={`${b.id}-${b.andrad}`} b={b} forra={forra} allt={allt} start={start} sam={sam} idag={idag} foreningNamn={foreningNamn}
              far={farSkriva} ordinarie={ordinarie} arbetar={arbetar} gor={gor} andra={(v, ar) => { setValt(ar ?? b.ar); setVy(v) }} />
          </div>
        </>
      )}
      {allt && farSkriva && ordinarie && allt.budgetar.length === 0 && <Rakenskapsar start={start} spara={(m) => gor(() => sparaRakenskapsar(foreningId, m), `Räkenskapsåret börjar i ${MANADER[m - 1].toLowerCase()}.`)} />}
    </div>
  )
}

function Arsflikar({ ar, valt, namn, valj }: { ar: number[]; valt: number; namn: (ar: number) => string; valj: (ar: number) => void }) {
  if (ar.length < 2) return <h2 className="text-h2">{namn(valt)}</h2>
  return (
    <div role="tablist" aria-label="Budgetår" className="flikar" onKeyDown={(e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
      e.preventDefault()
      const n = ar[(ar.indexOf(valt) + (e.key === 'ArrowRight' ? 1 : ar.length - 1)) % ar.length]
      valj(n); document.getElementById(`budgetar-${n}`)?.focus()
    }}>
      {ar.map((a) => <button key={a} id={`budgetar-${a}`} role="tab" type="button" aria-selected={a === valt} aria-controls="budgetpanel" tabIndex={a === valt ? 0 : -1} onClick={() => valj(a)} className="flik min-w-12 tabular-nums">{namn(a)}</button>)}
    </div>
  )
}

function Tomt({ kan, far, start, borja, arbetar, grund }: { kan: number[]; far: boolean; start: number; borja: (ar: number) => void; arbetar: boolean; grund: Budgetrad[] }) {
  const klara = grund.filter((r) => r.belopp > 0)
  return (
    <Kort>
      <p className="font-serif text-h4 font-semibold">Ingen budget är inlagd</p>
      {far ? (
        <>
          <p className="mt-2 max-w-prose">Ta fram förra årets budget eller resultatrapporten från förvaltaren. Skriv in beloppen, så räknar Styrsam ut om avgiften räcker och hur mycket den annars behöver ändras.</p>
          {klara.length > 0 && <p className="mt-3 max-w-prose text-muted">Det här vet Styrsam redan och fyller i åt er: {klara.map((r) => `${gemen(radnamn(r))} ${hela(r.belopp)}`).join(', ')}.</p>}
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            {[...kan].reverse().map((ar, i) => <Knapp key={ar} variant={i === 0 ? 'primar' : 'sekundar'} disabled={arbetar} onClick={() => borja(ar)}>Börja på budgeten för {arsnamn(ar, start)}</Knapp>)}
          </div>
        </>
      ) : <p className="mt-2 max-w-prose text-muted">Här syns föreningens budget när styrelsen har börjat på den.</p>}
    </Kort>
  )
}

function Rakenskapsar({ start, spara }: { start: number; spara: (m: number) => Promise<boolean> }) {
  const [oppen, setOppen] = useState(false)
  if (!oppen) return <p className="utskrift-dold mt-6 text-muted">Räkenskapsåret börjar i {MANADER[start - 1].toLowerCase()}. <Knapp variant="lank" onClick={() => setOppen(true)}>Ändra månaden</Knapp></p>
  return (
    <div className="utskrift-dold mt-6 max-w-sm">
      <Falt etikett="Räkenskapsåret börjar i" hjalp="Det står i stadgarna. De flesta föreningar börjar i januari.">
        <select className={inmatning} value={start} onChange={async (e) => { if (await spara(Number(e.target.value))) setOppen(false) }}>{MANADER.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
      </Falt>
    </div>
  )
}

type Gor = (vad: () => Promise<void>, text: string, felet?: string) => Promise<boolean>
function Ett({ b, forra, allt, start, sam, idag, foreningNamn, far, ordinarie, arbetar, gor, andra }: {
  b: Budget; forra: Budget | null; allt: Allt; start: number; sam: boolean; idag: string; foreningNamn: string; far: boolean; ordinarie: boolean; arbetar: boolean; gor: Gor; andra: (v: 'rader' | 'utfall', ar?: number) => void
}) {
  const { ga, meddelaFel } = useApp()
  const [hojning, setHojning] = useState(b.hojning)
  const [franManad, setFranManad] = useState(b.franManad)
  const [ranta, setRanta] = useState(0)
  const [ruta, setRuta] = useState<'anta' | 'bort' | null>(null)
  // Texten ovanför reglagen byter längd när man provar. Sidan rullas lika mycket, så att knappen ligger kvar under fingret.
  const kort = useRef<HTMLElement>(null), fast = useRef<{ id: string; y: number } | null>(null)
  const lage = (id: string) => kort.current?.querySelector(`[data-test=spak-${id}]`)?.getBoundingClientRect().top
  const ror = (id: string, satt: (n: number) => void) => (n: number) => { const y = lage(id); fast.current = y == null ? null : { id, y }; satt(n) }
  useLayoutEffect(() => {
    if (!fast.current) return
    const { id, y } = fast.current, nu = lage(id)
    fast.current = null
    if (nu != null && Math.abs(nu - y) >= 1) window.scrollBy({ top: nu - y, behavior: 'instant' })
  }, [hojning, ranta])
  const p = period(b.ar, start), namn = arsnamn(b.ar, start)
  const utkast = !b.antagen, provar = hojning !== b.hojning || franManad !== b.franManad
  const r = rakna(b.rader, hojning, franManad)
  const extra = hogreRanta(allt.lan, ranta, p)
  const over = r.over - extra.kostnad
  const f = folj(b, start)
  const lapp = useMemo(() => hundralapp(b.rader, 2, sam), [b.rader, sam])
  const man = manadFor({ ar: b.ar, franManad }, start)
  const tom = b.rader.every((x) => x.belopp === 0)
  const mote = allt.moten.filter((m) => svDatum(m.datum) >= idag).sort((x, y) => x.datum.localeCompare(y.datum)).map((m) => ({ m, punkt: m.dagordning.find((d) => /budget|årsavgift/i.test(d)) })).find((x) => x.punkt)
  const skrivUt = (html: string) => { if (!skrivUtPapper(window.open('', '_blank'), html)) meddelaFel('Webbläsaren stoppade utskriften. Tillåt popupfönster för Styrsam och försök igen.') }
  const beratta = () => {
    try { sessionStorage.setItem(NYHET_FORSLAG, JSON.stringify(nyhetstext(b, start, sam))) } catch { /* utan lagring öppnas sidan utan förslag */ }
    ga('nyheter')
  }
  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {b.antagen ? <><Stampel>Antagen</Stampel><span className="text-muted">Styrelsen antog budgeten {datumIhop(b.antagen)}.{b.antagenAv && allt.namn[b.antagenAv] ? ` Inskrivet av ${allt.namn[b.antagenAv]}.` : ''}</span></>
            : <span className="text-muted">Ett utkast för {namn}. Det gäller först när styrelsen har antagit det.</span>}
        </p>
        {far && !utkast && saknarHelaAret(b, idag, start) && <HurGickDet namn={namn} fyll={() => andra('utfall')} />}
        {far && fragaOmForra(forra, b.ar, idag, start) && <HurGickDet namn={arsnamn(forra!.ar, start)} nasta={namn} fyll={() => andra('utfall', forra!.ar)} />}
        {f && !utkast && <Folj f={f} till={b.utfallTill!} sam={sam} far={far} andra={() => andra('utfall')} />}
        {!f && !utkast && far && idag <= p.till && harSiffror(b, idag, start) && (
          <Kort>
            <p className="font-bold">Hur går det?</p>
            <p className="mt-1 max-w-prose text-muted">Be förvaltaren om en resultatrapport och skriv in beloppen, så visar Styrsam vad som kostar mer än budgeten.</p>
            <div className="mt-4"><Knapp variant="primar" onClick={() => andra('utfall')}>Skriv in hur det har gått</Knapp></div>
          </Kort>
        )}
        {tom ? (
          <Kort>
            <p className="font-bold">Budgeten är tom</p>
            <p className="mt-1 max-w-prose text-muted">Skriv in beloppen, så räknar Styrsam ut om året går ihop.</p>
            {far && utkast && <div className="mt-4"><Knapp variant="primar" onClick={() => andra('rader')}>Skriv in beloppen</Knapp></div>}
          </Kort>
        ) : (
          <Kort>
            <section ref={kort} aria-labelledby="gar-ihop" data-test="gar-ihop" style={{ overflowAnchor: 'none' }}>
              <h2 id="gar-ihop" className="text-muted">{provar || ranta > 0 ? `Så här blir ${namn} om du ändrar` : `Går ${namn} ihop?`}</h2>
              <div aria-live="polite" aria-atomic="true">
                <p className="mt-1 font-serif text-[2.25rem] font-light leading-tight tabular-nums md:text-[3rem]" data-test="svar">{svar(over, r.in)}</p>
                <p className="mt-2 max-w-prose">{mening({ over, inn: r.in, ut: r.ut + extra.kostnad, hojning, extra: extra.kostnad, man, antagen: !utkast, sam })}</p>
              </div>
              <Balken inn={r.in} ut={r.ut + extra.kostnad} hojning={r.hojningKr} extra={extra.kostnad} />
              <Racker b={b} r={r} extra={extra.kostnad} hojning={hojning} franManad={franManad} start={start} far={far && utkast} prova={setHojning} sam={sam} />
              <div className="spakar utskrift-dold">
                {(provar || ranta > 0) && <p className="svarrad" aria-hidden="true">{svar(over, r.in)}</p>}
                {utkast && r.avgifter > 0 && (
                  <Spak id="avgift" namn={sam ? 'Medlemmarnas avgifter' : 'Årsavgiften'} varde={hojning} text={hojning === 0 ? 'Oförändrad' : `${medTecken(hojning)}\u00a0%`} uttalat={hojning === 0 ? 'oförändrad' : `${pct(hojning)} ${hojning > 0 ? 'högre' : 'lägre'}`}
                    min={-10} max={20} steg={0.5} satt={ror('avgift', setHojning)}>
                    <label className="flex flex-wrap items-center gap-x-3 gap-y-1">Gäller från
                      <select className={`${inmatning} !w-auto min-w-40`} value={franManad} onChange={(e) => setFranManad(Number(e.target.value))}>
                        {Array.from({ length: 12 }, (_, i) => { const m = manadFor({ ar: b.ar, franManad: i + 1 }, start); return <option key={i} value={i + 1}>{m.namn} {m.ar}</option> })}
                      </select>
                    </label>
                  </Spak>
                )}
                {allt.lan.length > 0 && (
                  <Spak id="ranta" namn="Räntan på lånen" varde={ranta} text={ranta === 0 ? 'Som i dag' : `${medTecken(ranta)}\u00a0%-enhet${ranta > 1 ? 'er' : ''}`} uttalat={ranta === 0 ? 'som i dag' : `${ranta.toLocaleString('sv-SE')} procentenheter högre`}
                    min={0} max={3} steg={0.25} satt={ror('ranta', setRanta)}>
                    <p className="text-muted">{extra.berorda.length === 0 ? `Alla lån har bunden ränta hela ${namn}, så en högre ränta märks inte det året.`
                      : `Påverkar ${extra.berorda.map((l) => l.namn).join(', ').replace(/, ([^,]*)$/, ' och $1')}, som är ${extra.berorda.length === 1 ? 'rörligt' : 'rörliga'} eller ska bindas om. Resten är bundet. Det här är bara ett prov och sparas inte.`}</p>
                  </Spak>
                )}
              </div>
              {provar && far && utkast && (
                <div className="utskrift-dold mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5" data-test="spara-avgift">
                  <Knapp variant="primar" disabled={arbetar} onClick={() => gor(() => sparaBudget(b, { hojning, franManad }), 'Avgiften är sparad i budgeten.')}>Spara avgiften i budgeten</Knapp>
                  <Knapp variant="lank" onClick={() => { setHojning(b.hojning); setFranManad(b.franManad) }}>Ta tillbaka</Knapp>
                </div>
              )}
              {r.avgifter > 0 && <Exempel hojning={hojning} man={man} perKvm={allt.grund.boarea ? r.avgifter / allt.grund.boarea : null} sam={sam} />}
            </section>
          </Kort>
        )}
      </div>

      {!tom && lapp.length > 2 && <Kvitto lapp={lapp} namn={namn} antagen={!utkast} skrivUt={() => skrivUt(kvittopapper(b, start, sam, foreningNamn))} />}

      <section aria-labelledby="bu-rader">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pb-3">
          <h2 id="bu-rader" className="text-h3">Alla rader</h2>
          {far && utkast && <Knapp onClick={() => andra('rader')}>Ändra beloppen</Knapp>}
        </div>
        <Rader id="bu-in" rubrik="Pengar in" rader={b.rader.filter((x) => arIn(x.slag))} forra={forra} start={start} sam={sam} summa={r.avgifter + r.ovrigtIn} />
        <Rader id="bu-ut" rubrik="Pengar ut" rader={b.rader.filter((x) => !arIn(x.slag)).sort((x, y) => y.belopp - x.belopp)} forra={forra} start={start} sam={sam} summa={r.ut} />
      </section>

      <section aria-labelledby="bu-sedan" className="utskrift-dold">
        <h2 id="bu-sedan" className="text-h3">{utkast ? 'När ni är klara' : 'Använd budgeten'}</h2>
        {ruta === 'anta' && <Anta b={b} idag={idag} arbetar={arbetar} stang={() => setRuta(null)} man={manadFor(b, start)} anta={(d) => gor(() => antaBudget(b, d), `Budgeten för ${namn} är antagen.`)} />}
        {ruta === 'bort' && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2"><span className="font-bold">Ta bort utkastet för {namn}?</span>
            <Knapp disabled={arbetar} onClick={() => gor(() => taBortBudget(b.id), 'Utkastet är borttaget.', 'Det togs inte bort.')}>Ja, ta bort</Knapp><Knapp variant="lank" onClick={() => setRuta(null)}>Avbryt</Knapp></div>
        )}
        {!ruta && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-4">
            {utkast && far && ordinarie && !tom && <Knapp variant={provar ? 'sekundar' : 'primar'} disabled={provar} onClick={() => setRuta('anta')}>Styrelsen har antagit budgeten</Knapp>}
            {!utkast && far && b.ar >= arNu(idag, start) && <Knapp onClick={beratta}>Berätta för {sam ? 'medlemmarna' : 'de boende'}</Knapp>}
            {!tom && <Knapp onClick={() => skrivUt(budgetpapper(b, forra, start, sam, foreningNamn))}>Skriv ut till mötet</Knapp>}
            {utkast && far && mote && !tom && <Knapp disabled={arbetar || provar} onClick={() => gor(() => laggTillHandling(mote.m.id, mote.punkt!, null, handlingstext(b, start, sam)), `Budgeten ligger som underlag till mötet ${datumMedAr(mote.m.datum)}.`)}>Lägg som underlag till mötet {datumIhop(mote.m.datum)}</Knapp>}
            {far && <Mer om={`budgeten ${namn}`}>
              {utkast ? <Knapp variant="lank" onClick={() => setRuta('bort')}>Ta bort utkastet</Knapp>
                : <>{!f && <Knapp variant="lank" onClick={() => andra('utfall')}>Skriv in hur det har gått</Knapp>}{ordinarie && <Knapp variant="lank" disabled={arbetar} onClick={() => gor(() => antaBudget(b, null), 'Budgeten är öppen och går att ändra.')}>Öppna budgeten igen</Knapp>}</>}
            </Mer>}
          </div>
        )}
        {provar && !ruta && utkast && <p className="mt-3 text-muted">Spara avgiften först, eller ta tillbaka ändringen.</p>}
      </section>
    </div>
  )
}

const jamnt = (over: number, inn: number) => Math.abs(over) < Math.max(1000, inn * 0.002)
const svar = (over: number, inn: number) => (jamnt(over, inn) ? 'Det går ihop' : over > 0 ? `${hela(over)} över` : `Det saknas ${hela(-over)}`)
function mening({ over, inn, ut, hojning, extra, man, antagen, sam }: { over: number; inn: number; ut: number; hojning: number; extra: number; man: { namn: string; ar: number }; antagen: boolean; sam: boolean }) {
  const vad = sam ? 'avgifterna' : 'avgiften'
  const borjan = antagen ? `Det kommer in ${hela(inn)}`
    : hojning === 0 ? `Med ${vad} som i dag kommer det in ${hela(inn)}`
    : `Med ${vad} ${pct(hojning)} ${hojning > 0 ? 'högre' : 'lägre'} från ${man.namn} ${man.ar} kommer det in ${hela(inn)}`
  const slut = extra > 0 ? `, varav ${hela(extra)} är den högre räntan` : ''
  return `${borjan} och ${hela(ut)} betalas ut${slut}.${jamnt(over, inn) && Math.round(over) !== 0 ? ` Det skiljer ${hela(Math.abs(over))}.` : ''}`
}

// Två staplar på samma skala. Det som saknas är en streckad ruta efter den korta, så att gapet syns.
function Balken({ inn, ut, hojning, extra }: { inn: number; ut: number; hojning: number; extra: number }) {
  const max = Math.max(inn, ut, 1), w = (n: number) => `${Math.max(0, n) / max * 100}%`
  return (
    <div className="balken" role="img" aria-label={`Pengar in ${hela(inn)}. Pengar ut ${hela(ut)}.`}>
      <p><span>Pengar in</span><b>{hela(inn)}</b></p>
      <div className="bana"><i className="in" style={{ width: w(inn - Math.max(0, hojning)) }} />{hojning > 0 && <i className="ny" style={{ width: w(hojning) }} />}{inn < ut && <i className="saknas" style={{ width: w(ut - inn) }} />}</div>
      <p><span>Pengar ut</span><b>{hela(ut)}</b></p>
      <div className="bana"><i className="ut" style={{ width: w(ut - extra) }} />{extra > 0 && <i className="mer" style={{ width: w(extra) }} />}</div>
    </div>
  )
}

// Säger vad som räcker, och låter en prova det med ett tryck.
function Racker({ b, r, extra, hojning, franManad, start, far, prova, sam }: { b: Budget; r: ReturnType<typeof rakna>; extra: number; hojning: number; franManad: number; start: number; far: boolean; prova: (n: number) => void; sam: boolean }) {
  if (r.behov == null || b.antagen) return null
  const behov = (r.ut + extra - r.avgifter - r.ovrigtIn) / (r.avgifter * delAvAret(franManad)) * 100
  const mal = rackerMed(behov)
  if (mal <= 0 && hojning <= 0) return null
  if (Math.abs(hojning - mal) < 0.01) return <p className="mt-4 max-w-prose font-bold">{mal > 0 ? `${pct(mal)} är den minsta höjningen som räcker, avrundat till närmaste halva procent.` : null}</p>
  const m = manadFor({ ar: b.ar, franManad }, start)
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3" data-test="racker">
      <p className="min-w-0 flex-1 basis-72 max-w-prose">{mal > 0 ? <><strong>{sam ? 'Avgifterna' : 'Avgiften'} behöver {hojd(mal)} med {pct(mal)}</strong> från {m.namn} {m.ar} för att året ska gå ihop.</> : <><strong>Året går ihop utan höjning.</strong></>}</p>
      {far && <Knapp onClick={() => prova(Math.max(0, mal))}>{mal > 0 ? `Prova ${pct(mal)}` : 'Prova utan höjning'}</Knapp>}
    </div>
  )
}

function Spak({ id, namn, varde, text, uttalat, min, max, steg, satt, children }: { id: string; namn: string; varde: number; text: string; uttalat: string; min: number; max: number; steg: number; satt: (n: number) => void; children: ReactNode }) {
  const till = (n: number) => satt(Math.round(Math.min(max, Math.max(min, n)) * 100) / 100)
  return (
    <div className="spak" data-test={`spak-${id}`}>
      <p id={`spak-${id}`} className="font-bold">{namn}</p>
      <div className="ratt">
        <button type="button" aria-label={`${namn}, lägre`} disabled={varde <= min} onClick={() => till(varde - steg)}>−</button>
        <output>{text}</output>
        <button type="button" aria-label={`${namn}, högre`} disabled={varde >= max} onClick={() => till(varde + steg)}>+</button>
      </div>
      <input type="range" aria-labelledby={`spak-${id}`} aria-valuetext={uttalat} min={min} max={max} step={steg} value={Math.min(max, Math.max(min, varde))} onChange={(e) => till(Number(e.target.value))} />
      <div className="mt-2">{children}</div>
    </div>
  )
}

// Vad ändringen betyder för en lägenhet. Beloppet är ett exempel som går att skriva över med det egna.
function Exempel({ hojning, man, perKvm, sam }: { hojning: number; man: { namn: string; ar: number }; perKvm: number | null; sam: boolean }) {
  const [text, setText] = useState(sam ? '1 000' : '4 000')
  const n = tal(text), ok = n != null && n > 0 && n < 1e6, ny = ok ? n * (1 + hojning / 100) : 0
  return (
    <div className="mt-6 border-t border-line pt-5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <label htmlFor="exempel">Den som betalar</label>
        <input id="exempel" className={`${inmatning} !w-28 text-right tabular-nums`} inputMode="numeric" maxLength={9} value={text} onChange={(e) => setText(e.target.value)} />
        <span>kr i månaden i dag {hojning === 0 ? 'betalar lika mycket.' : ok ? <>betalar <strong className="tabular-nums">{hela(ny)}</strong> från {man.namn} {man.ar}, {hela(Math.abs(ny - n))} {hojning > 0 ? 'mer' : 'mindre'}.</> : 'betalar'}</span>
      </p>
      {perKvm != null && !sam && <p className="mt-2 text-muted">Årsavgiften är i snitt {hela(perKvm)} per kvadratmeter och år{hojning === 0 ? '' : `, och blir ${hela(perKvm * (1 + hojning / 100))}`}.</p>}
    </div>
  )
}

/* Kvittot: vad en hundralapp av det som föreningen betalar ut går till. Hela kronor som alltid blir hundra. */
function Kvitto({ lapp, namn, antagen, skrivUt }: { lapp: ReturnType<typeof hundralapp>; namn: string; antagen: boolean; skrivUt: () => void }) {
  return (
    <section aria-labelledby="kvitto" className="kvittorad">
      <div>
        <h2 id="kvitto" className="text-h3">Så används 100 kronor</h2>
        <p className="mt-2 max-w-prose text-muted">Vad en hundralapp av det föreningen betalar ut {namn} går till. {antagen ? 'Häng kvittot' : 'När budgeten är antagen kan ni hänga kvittot'} i trapphuset, så slipper ni svara på vart avgiften tar vägen.</p>
        <div className="utskrift-dold mt-4"><Knapp onClick={skrivUt}>Skriv ut kvittot</Knapp></div>
      </div>
      <div className="kvitto" data-test="kvitto">
        <dl>{lapp.map((d) => <div key={d.id}><dt>{d.namn}</dt><dd>{d.kronor}</dd></div>)}<div className="summa"><dt>Tillsammans</dt><dd>100 kr</dd></div></dl>
      </div>
    </section>
  )
}

function Rader({ id, rubrik, rader, forra, start, sam, summa }: { id: string; rubrik: string; rader: Budgetrad[]; forra: Budget | null; start: number; sam: boolean; summa: number }) {
  const syns = rader.filter((r) => r.belopp > 0 || r.anteckning)
  const fjol = (r: Budgetrad) => forra?.rader.find((x) => x.id === r.id)?.belopp
  if (syns.length === 0) return null
  return (
    <Avsnitt id={id} rubrik={`${rubrik}, ${hela(summa)}`}>
      <ul className="ark">
        {syns.map((r) => {
          const f = fjol(r), d = f == null ? 0 : r.belopp - f
          return (
            <li key={r.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><p className="font-bold">{radnamn(r, sam)}</p><p className="font-serif text-h4 font-semibold tabular-nums">{hela(r.belopp)}</p></div>
              {f != null && f > 0 && <p className="mt-0.5 text-muted">{d === 0 ? `Lika mycket som ${arsnamn(forra!.ar, start)}.` : `${hela(Math.abs(d))} ${d > 0 ? 'mer' : 'mindre'} än i budgeten för ${arsnamn(forra!.ar, start)}.`}</p>}
              {r.anteckning && <p className="mt-1 max-w-prose">{r.anteckning}</p>}
            </li>
          )
        })}
      </ul>
    </Avsnitt>
  )
}

// Siffrorna för hela året kommer från förvaltaren en tid efter årsskiftet, när sidan redan visar det nya året.
function HurGickDet({ namn, nasta, fyll }: { namn: string; nasta?: string; fyll: () => void }) {
  return (
    <Kort>
      <div data-test="hur-gick-det">
        <p className="font-bold">Hur gick {namn}?</p>
        <p className="mt-1 max-w-prose text-muted">Året är slut. Be förvaltaren om resultatrapporten för hela året och skriv in beloppen, så ser ni vad som kostade mer än ni räknade med{nasta ? ` och om budgeten för ${nasta} håller` : ''}.</p>
        <div className="utskrift-dold mt-4"><Knapp variant={nasta ? undefined : 'primar'} onClick={fyll}>Skriv in hur {namn} gick</Knapp></div>
      </div>
    </Kort>
  )
}

function Folj({ f, till, sam, far, andra }: { f: NonNullable<ReturnType<typeof folj>>; till: string; sam: boolean; far: boolean; andra: () => void }) {
  const [alla, setAlla] = useState(false)
  // Högre kostnader och lägre intäkter är det styrelsen behöver veta. De står först.
  const daligt = (x: Uppfoljning) => (arIn(x.rad.slag) ? x.lage === 'mindre' : x.lage === 'mer')
  const sticker = f.rader.filter((x) => x.lage !== 'takt').sort((a, b) => Number(daligt(b)) - Number(daligt(a)) || Math.abs(b.skillnad) - Math.abs(a.skillnad))
  const dyra = sticker.filter(daligt), resten = f.rader.filter((x) => x.lage === 'takt')
  const slut = f.andel >= 0.999
  return (
    <Kort ton={dyra.length ? undefined : 'klar'}>
      <section aria-labelledby="folj" data-test="folj">
        <h2 id="folj" className="font-serif text-[1.75rem] font-light leading-tight md:text-[2.25rem]">{dyra.length === 0 ? (slut ? 'Året gick som ni räknade med' : 'Det går som ni räknade med') : dyra.length === 1 ? `${radnamn(dyra[0].rad, sam)} sticker ut` : `${dyra.length} rader sticker ut`}</h2>
        <p className="mt-2 max-w-prose text-muted">Till och med {datumIhop(till)}{slut ? ', hela året.' : `, när ${Math.round(f.andel * 100)} procent av året har gått. Strecket visar var raden borde ligga.`}</p>
        <ul className="mt-5 space-y-5">{[...sticker, ...(alla ? resten : [])].map((x) => <Foljrad key={x.rad.id} x={x} sam={sam} slut={slut} daligt={daligt(x)} />)}</ul>
        <div className="utskrift-dold mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          {far && <Knapp onClick={andra}>Uppdatera siffrorna</Knapp>}
          {resten.length > 0 && <Knapp variant="lank" onClick={() => setAlla(!alla)}>{alla ? 'Visa bara det som sticker ut' : `Visa också ${resten.length === 1 ? 'raden' : `de ${resten.length} rader`} som går som väntat`}</Knapp>}
        </div>
      </section>
    </Kort>
  )
}
function Foljrad({ x, sam, slut, daligt }: { x: Uppfoljning; sam: boolean; slut: boolean; daligt: boolean }) {
  const max = Math.max(x.budget, x.utfall, 1)
  return (
    <li className="foljrad" data-test="foljrad">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-bold">{radnamn(x.rad, sam)}</p>
        <p className="tabular-nums">{hela(x.utfall)} <span className="text-muted">av {hela(x.budget)}</span></p>
      </div>
      <div className="bana" aria-hidden="true"><i className={daligt ? 'daligt' : 'ut'} style={{ width: `${x.utfall / max * 100}%` }} />{!slut && x.vantat > 0 && <b style={{ left: `${x.vantat / max * 100}%` }} />}</div>
      {x.lage !== 'takt' && <p className={daligt ? 'font-bold text-err' : 'text-muted'}>{hela(Math.abs(x.skillnad))} {x.skillnad > 0 ? 'mer' : 'mindre'} än väntat</p>}
    </li>
  )
}

function Anta({ b, idag, arbetar, stang, anta, man }: { b: Budget; idag: string; arbetar: boolean; stang: () => void; anta: (dag: string) => Promise<boolean>; man: { namn: string; ar: number } }) {
  const [dag, setDag] = useState(idag), [fel, setFel] = useState('')
  return (
    <form noValidate className="mt-4 max-w-prose" data-test="anta" onSubmit={async (e) => { e.preventDefault(); if (!dag || dag > idag) { setFel('Välj dagen då styrelsen tog beslutet. Den kan inte ligga framåt i tiden.'); return } setFel(''); if (await anta(dag)) stang() }}>
      <p>Raderna går sedan inte att ändra förrän någon öppnar budgeten igen.{b.hojning !== 0 ? ` Styrsam ändrar inga avier. Be den som skickar dem att ändra avgiften från ${man.namn} ${man.ar}.` : ''}</p>
      <div className="mt-4 max-w-xs"><Falt etikett="Dagen styrelsen antog budgeten"><input type="date" className={inmatning} required max={idag} value={dag} onChange={(e) => setDag(e.target.value)} /></Falt></div>
      <FelRad text={fel} />
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp variant="primar" type="submit" disabled={arbetar}>Spara att den är antagen</Knapp><Knapp variant="lank" onClick={stang}>Avbryt</Knapp></div>
    </form>
  )
}

/* ---------------------------------------------------------------- texterna och pappren */
const andring = (b: Budget, start: number, sam: boolean) => {
  const m = manadFor(b, start), vad = sam ? 'Avgifterna' : 'Avgiften'
  return b.hojning === 0 ? `${vad} ändras inte.` : `${vad} ${b.hojning > 0 ? 'höjs' : 'sänks'} med ${pct(b.hojning).replace('\u00a0', ' ')} från ${m.namn} ${m.ar}.`
}
const rent = (t: string) => t.replace(/\u00a0/g, ' ')
export function handlingstext(b: Budget, start: number, sam: boolean): string {
  const r = rakna(b.rader, b.hojning, b.franManad)
  const stora = b.rader.filter((x) => !arIn(x.slag)).sort((x, y) => y.belopp - x.belopp).slice(0, 6)
  return rent([`Förslag till budget för ${arsnamn(b.ar, start)}. ${andring(b, start, sam)}`, `Pengar in: ${hela(r.in)}. Pengar ut: ${hela(r.ut)}. ${jamnt(r.over, r.in) ? 'Det går ihop.' : r.over > 0 ? `${hela(r.over)} över.` : `Det saknas ${hela(-r.over)}.`}`,
    `Störst är ${stora.map((x) => `${gemen(radnamn(x, sam))} ${hela(x.belopp)}`).join(', ')}.`, 'Alla rader finns under Meny, Budget och årsavgift.'].join('\n\n'))
}
export function nyhetstext(b: Budget, start: number, sam: boolean): { rubrik: string; text: string } {
  const m = manadFor(b, start), vad = sam ? 'Avgifterna' : 'Avgiften', ex = sam ? 1000 : 4000
  const lapp = hundralapp(b.rader, 4, sam)
  return {
    rubrik: b.hojning === 0 ? `${vad} är oförändrad${sam ? 'e' : ''} ${arsnamn(b.ar, start)}` : `${vad} ${b.hojning > 0 ? 'höjs' : 'sänks'} från ${m.namn} ${m.ar}`,
    text: rent([`Styrelsen har antagit budgeten för ${arsnamn(b.ar, start)}. ${andring(b, start, sam)}${b.hojning === 0 ? '' : ` Den som betalar ${hela(ex)} i månaden i dag betalar då ${hela(ex * (1 + b.hojning / 100))}.`}`,
      `Så används 100 kronor av det föreningen betalar ut:\n${lapp.map((d) => `${d.namn}: ${d.kronor} kr`).join('\n')}`, 'Hör av er till styrelsen om ni undrar över något.'].join('\n\n')),
  }
}
const PAPPER = 'h2{margin:4mm 0 0}table{width:100%;border-collapse:collapse;margin:0 0 3mm;font-size:10.5pt;table-layout:fixed}th:not(:first-child){width:28mm}td,th{padding:.5mm 0;border-bottom:.5pt solid #DDDCD5;text-align:right;font-variant-numeric:tabular-nums;vertical-align:baseline}td:first-child,th:first-child{text-align:left}th{font-weight:400;color:#444;font-size:10pt}tr{break-inside:avoid}.sum td{font-weight:620;border-bottom:1pt solid #161B24}td small{display:block;color:#444;font-size:9.5pt}'
export function budgetpapper(b: Budget, forra: Budget | null, start: number, sam: boolean, forening: string): string {
  const r = rakna(b.rader, b.hojning, b.franManad), n = (x: number) => Math.round(x).toLocaleString('sv-SE'), namn = arsnamn(b.ar, start)
  const f = (id: string) => forra?.rader.find((x) => x.id === id)?.belopp, harUtfall = forra?.utfallTill === period(b.ar - 1, start).till
  const rad = (x: Budgetrad) => `<tr><td>${skydda(radnamn(x, sam))}${x.anteckning ? `<small>${skydda(x.anteckning)}</small>` : ''}</td>${forra ? `<td>${f(x.id) == null ? '' : n(f(x.id)!)}</td>` : ''}${harUtfall ? `<td>${forra!.utfall[x.id] == null ? '' : n(forra!.utfall[x.id])}</td>` : ''}<td>${n(x.belopp)}</td></tr>`
  const tomma = `${forra ? '<td></td>' : ''}${harUtfall ? '<td></td>' : ''}`
  const huvud = `<tr><th></th>${forra ? `<th>Budget ${arsnamn(forra.ar, start)}</th>` : ''}${harUtfall ? `<th>Blev ${arsnamn(forra!.ar, start)}</th>` : ''}<th>Budget ${namn}</th></tr>`
  const l = (slag: typeof IN) => b.rader.filter((x) => slag.includes(x.slag) && x.belopp > 0).sort((x, y) => y.belopp - x.belopp).map(rad).join('')
  return pappersark({ titel: `Budget ${namn}`, forening, hoger: b.antagen ? `Antagen ${datumMedAr(b.antagen)}` : 'Förslag till styrelsen', extra: PAPPER, kropp: `<h1>Budget ${namn}</h1><p><strong>${skydda(andring(b, start, sam))}</strong> ${jamnt(r.over, r.in) ? 'Året går ihop.' : r.over > 0 ? `${hela(r.over)} blir över.` : `Det saknas ${hela(-r.over)}.`}</p>
<h2>Pengar in</h2><table>${huvud}${l(IN)}${r.hojningKr !== 0 ? `<tr><td>${b.hojning > 0 ? 'Höjningen' : 'Sänkningen'} med ${pct(b.hojning)}</td>${tomma}<td>${n(r.hojningKr)}</td></tr>` : ''}<tr class="sum"><td>Tillsammans</td>${tomma}<td>${n(r.in)}</td></tr></table>
<h2>Pengar ut</h2><table>${huvud}${l(UT)}<tr class="sum"><td>Tillsammans</td>${tomma}<td>${n(r.ut)}</td></tr></table>
<p class="liten">Budgeten räknas i pengar in och pengar ut, i kronor. Avskrivningar är inte med.</p>` })
}
export function kvittopapper(b: Budget, start: number, sam: boolean, forening: string): string {
  const lapp = hundralapp(b.rader, 2, sam), namn = arsnamn(b.ar, start)
  return pappersark({ titel: `Så används 100 kronor ${namn}`, forening, hoger: namn,
    extra: 'h1{font-size:34pt}.k{margin:6mm 0 8mm;max-width:120mm}.k div{display:flex;align-items:baseline;gap:3mm;padding:1.6mm 0;font-size:15pt;break-inside:avoid}.k i{flex:1;border-bottom:1pt dotted #888}.k b{font:500 15pt "Jost Variable",Jost,sans-serif}.k .s{border-top:1.2pt solid #161B24;margin-top:2mm;padding-top:3mm}',
    kropp: `<h1>Så används 100 kronor</h1><p>Vad en hundralapp av det föreningen betalar ut ${namn} går till.${b.antagen ? ` ${skydda(andring(b, start, sam))}` : ''}</p>
<div class="k">${lapp.map((d) => `<div><span>${skydda(d.namn)}</span><i></i><b>${d.kronor} kr</b></div>`).join('')}<div class="s"><span>Tillsammans</span><i></i><b>100 kr</b></div></div><p>Hör av er till styrelsen om ni undrar över något.</p>` })
}
