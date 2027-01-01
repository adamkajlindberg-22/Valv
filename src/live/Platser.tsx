import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Lgh, lgh } from './lgh'
import { DelaKnapp, Falt, Ikon, inmatning, Knapp, Kort, Mer, Sidhuvud, Skelett, useApp, useFler } from '../ui'
import {
  andraPlats, erbjudPlats, hamtaPlatser, laggInKorader, laggInPlatser, laggInPlatsrader, lamnaOverPlats, lokalIdag, platslank, sattKostatus, sattMomsklausul, sattSistaDag, sattSvarsdag, skrivInPlatssvar,
  sparaInnehav, sparaKo, sparaPlatsregler, taBortInnehav, taBortPlats, taTillbakaErbjudande, type Mig,
} from './data'
import {
  antalPlatser, avgiftText, erbjudandetext, gaForbi, gerErbjudas, har, iOrdning, kommandeInnehav, kon, krText, lage, lagenhetensPlatser, ledigFran, MAX_RADER, MOMSDAG, momslage, nummerserie, paTur, platsbrev, platsnamn, plusDagar, redanIKo, REGELFORSLAG,
  SLAG, SLAGORDNING, svarstidUte, tidigareInnehav, tolkaKo, tolkaPlatser, VID_NEJ, vantarPaStyrelsen, type Allt, type Innehav, type Kopost, type Lage, type Plats, type Regler, type Slag, type Vantar, type VidNej,
} from './platser'
import { platsAttVisa } from './nyhetforslag'
import { pappersark, skrivUtPapper, skydda } from './papper'
import { krTal as tal } from './belopp'
import { dagarTill, dagIhop, datumIhop, datumMedAr, felText, gemen } from './text'
import { useVersion } from './nat'

/* Platser och kö: p-platser, garage, förråd och annat som föreningen fördelar. Platserna ritas som de ligger, sedda uppifrån.
   Kön har en ordning som alla kan lita på: den som erbjuder platsen till någon annan än den som står på tur skriver varför,
   och ingen flyttar fram sig själv. */

type Vy = { typ: 'plats' | 'ko'; id: string } | { typ: 'nya' | 'nyIKo'; slag: Slag } | { typ: 'regler' } | null
// Det som görs svarar med texten som ska visas, om den beror på hur det gick.
type Gor = (vad: () => Promise<string | void>, text: string, felet?: string, angra?: () => void) => Promise<boolean>
const fornamn = (namn: string) => namn.trim().split(/\s+/)[0]
const epost = (k: string | null) => (k && /^[^\s@?&,;:<>"'/]+@[^\s@?&,;:<>"'/]+\.[^\s@?&,;:<>"'/]+$/.test(k.trim()) ? k.trim() : null)
const antalOrd = (n: number, en: string, flera: string) => (n === 1 ? en : `${n} ${flera}`)
const antalEller = (n: number, en: string) => (n === 1 ? en : String(n))
const Felrad = ({ fel }: { fel: string }) => (fel ? <p role="alert" className="flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p> : null)
const Val = ({ namn, vald, valj, children }: { namn: string; vald: boolean; valj: () => void; children: ReactNode }) => (
  <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-card border px-4 py-3 ${vald ? 'border-ink font-bold' : 'border-kontroll'}`}><input type="radio" name={namn} checked={vald} onChange={valj} className="size-5 shrink-0 accent-[var(--c-ink)]" />{children}</label>
)

export function PlatserSida({ mig, foreningId, foreningNamn, farSkriva }: { mig: Mig; foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const samf = !!mig.forening?.samfallighet
  const [allt, setAllt] = useState<Allt | null>(null)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [vy, setVy] = useState<Vy>(null)
  const [valt, setValt] = useState<Slag | null>(null)
  const [sok, setSok] = useState('')
  useEffect(() => {
    let borta = false; setFel('')
    hamtaPlatser(foreningId).then((x) => {
      if (borta) return
      const visa = platsAttVisa(), p = x.platser.find((y) => y.id === visa), k = x.ko.find((y) => y.id === visa)
      if (p) { setValt(p.slag); setVy({ typ: 'plats', id: p.id }) } else if (k) { setValt(k.slag); setVy({ typ: 'ko', id: k.id }) }
      setAllt(x)
    }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])
  const igen = () => setVersion((v) => v + 1)
  const gor: Gor = async (vad, text, felet = 'Det sparades inte.', angra) => {
    try { const svar = await vad(); meddela(svar || text, angra && (() => { angra(); return false })); igen(); return true } catch (e) { meddelaFel(`${felet} ${felText(e)}`); return false }
  }
  const idag = lokalIdag(), tillbaka = () => setVy(null)

  if (allt && vy) {
    const p = vy.typ === 'plats' ? allt.platser.find((x) => x.id === vy.id) : null, k = vy.typ === 'ko' ? allt.ko.find((x) => x.id === vy.id) : null
    const gemensamt = { allt, idag, foreningId, foreningNamn, mig, far: farSkriva, samf, gor, tillbaka }
    if (p) return <EnPlats key={p.id} p={p} {...gemensamt} />
    if (k) return <EttKonummer key={k.id} k={k} {...gemensamt} visaPlats={(id) => setVy({ typ: 'plats', id })} />
    if (vy.typ === 'nya') return <NyaPlatser slag={vy.slag} {...gemensamt} klar={(s) => { setValt(s); setVy(null) }} />
    if (vy.typ === 'nyIKo') return <NyIKo slag={vy.slag} {...gemensamt} />
    if (vy.typ === 'regler') return <Regelform {...gemensamt} />
  }

  const slagen = allt ? SLAGORDNING.filter((s) => allt.platser.some((p) => p.slag === s) || kon(s, allt.ko).length > 0) : []
  const nu = valt && slagen.includes(valt) ? valt : slagen[0] ?? null
  const vantar = allt ? vantarPaStyrelsen(allt, idag) : []
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Platser och kö" ingress={samf ? 'P-platser, garage och annat ni fördelar: vem som har vad, och vem som står på tur.' : 'P-platser, garage och förråd: vem som har vad, och vem som står på tur.'}
        forklaring={<>
          <p>Lägg in platserna och vem som har dem. En lista i Excel går att klistra in, både för platserna och för kön.</p>
          <p>De boende ställer sig i kön på sin sida och får en egen länk, där de ser vilket nummer de har. Blir en plats ledig visar Styrsam vem som står på tur. Ni skickar erbjudandet och den boende svarar med länken.</p>
          <p>Ködatumet avgör ordningen. Ska någon gå före skriver ni varför, och det sparas. Ingen i styrelsen kan erbjuda sig själv en plats före andra eller ändra sitt eget ködatum.</p>
          <p>Avtalet om platsen skriver ni själva. Styrsam ger inga juridiska råd och inga skatteråd.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={igen}>Försök igen</Knapp></div></Kort>}
      {!allt && !fel && <Skelett rader={4} />}
      {allt && !nu && <Tomt far={farSkriva} valj={(slag) => setVy({ typ: 'nya', slag })} />}
      {allt && nu && (
        <div className="space-y-10">
          {vantar.length > 0 && <VantarLista rader={vantar} far={farSkriva} oppna={(p) => { setValt(p.slag); setVy({ typ: 'plats', id: p.id }) }} />}
          <div>
            {slagen.length > 1 && (
              <div role="tablist" aria-label="Sorts plats" className="flikar mb-6" onKeyDown={(e) => {
                const steg = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
                if (!steg) return
                const n = slagen[(slagen.indexOf(nu) + steg + slagen.length) % slagen.length]
                setValt(n); e.preventDefault(); requestAnimationFrame(() => document.getElementById(`slag-${n}`)?.focus())
              }}>
                {slagen.map((s) => <button key={s} id={`slag-${s}`} role="tab" type="button" aria-selected={s === nu} aria-controls="platspanel" tabIndex={s === nu ? 0 : -1} onClick={() => { setValt(s); setSok('') }} className="flik">{SLAG[s].namn}</button>)}
              </div>
            )}
            <div {...(slagen.length > 1 ? { role: 'tabpanel', id: 'platspanel', 'aria-labelledby': `slag-${nu}` } : {})}>
              <Slagpanel key={nu} slag={nu} allt={allt} idag={idag} far={farSkriva} sok={sok} setSok={setSok} oppna={setVy} rubrik={slagen.length === 1} />
            </div>
          </div>
          <Reglerna r={allt.regler} far={farSkriva} andra={() => setVy({ typ: 'regler' })} />
          {!samf && <Moms allt={allt} idag={idag} far={farSkriva} gor={gor} />}
          <div className="flex flex-wrap gap-3">
            {farSkriva && <Knapp onClick={() => setVy({ typ: 'nya', slag: nu })}>Lägg in fler platser</Knapp>}
            <Knapp onClick={() => { if (!skrivUtPapper(window.open('', '_blank'), listan(allt, idag, foreningNamn))) meddelaFel('Webbläsaren stoppade den nya fliken. Tillåt popup-fönster för Styrsam och försök igen.') }}>Skriv ut listan</Knapp>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- innan något är inlagt */
function Tomt({ far, valj }: { far: boolean; valj: (s: Slag) => void }) {
  if (!far) return <Kort><p className="font-bold">Styrelsen har inte lagt in några platser än</p></Kort>
  return (
    <section aria-labelledby="pl-borja" data-test="platser-tomt">
      <h2 id="pl-borja" className="text-h3">Vad fördelar ni?</h2>
      <p className="mt-1 max-w-prose text-muted">Välj en sort att börja med. Fler går att lägga till sedan.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SLAGORDNING.map((s) => <li key={s}><button type="button" onClick={() => valj(s)} className="flex min-h-16 w-full items-center justify-between gap-4 rounded-card border border-line bg-card px-5 py-4 text-left font-serif text-h4 font-semibold hover:border-ink">{SLAG[s].namn}<Ikon namn="pil" className="size-5 shrink-0 text-muted" /></button></li>)}
      </ul>
    </section>
  )
}

/* ---------------------------------------------------------------- det som väntar på styrelsen */
function VantarLista({ rader, far, oppna }: { rader: Vantar[]; far: boolean; oppna: (p: Plats) => void }) {
  const fler = useFler(rader.length, 5)
  return (
    <section aria-labelledby="pl-vantar" data-test="platser-vantar">
      <h2 id="pl-vantar" className="text-h3">Väntar på styrelsen</h2>
      <ul className="ark mt-3">
        {rader.slice(0, fler.visas).map(({ typ, plats, ko }) => (
          <li key={plats.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="min-w-0 flex-1 basis-64"><strong>{platsnamn(plats)}.</strong> {typ === 'ja' ? `${ko.namn} har tackat ja och väntar på platsen.` : typ === 'sent' ? `${ko.namn} skulle ha svarat ${dagIhop(ko.svaraSenast!)}.` : `Ingen har platsen. ${ko.namn} står på tur.`}</p>
            <Knapp onClick={() => oppna(plats)}>{!far ? 'Öppna' : typ === 'ja' ? 'Lämna över platsen' : typ === 'sent' ? 'Följ upp' : 'Erbjud platsen'}<span className="sr-only">, {gemen(platsnamn(plats))}</span></Knapp>
          </li>
        ))}
      </ul>
      {fler.knapp}
    </section>
  )
}

/* ---------------------------------------------------------------- platserna, sedda uppifrån */
// En adress får inte plats på taket. Då visas numret i slutet, och hela adressen läses upp och står när man öppnar platsen.
const kortNr = (l: string) => { const t = l.trim(); return t.length <= 5 ? t : /(\d+\s?[a-zåäö]?)$/i.exec(t)?.[1].replace(/\s/g, '') ?? t.slice(0, 4) }
const kortDag = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`
export function lagetext(l: Lage): string {
  if (l.typ === 'ledig') return 'ledig'
  if (l.typ === 'har') return `${lgh(l.vem.lagenhet)}, ${l.vem.namn}`
  if (l.typ === 'slutar') return `${lgh(l.vem.lagenhet)}, ${l.vem.namn}, till och med ${datumMedAr(l.till)}`
  if (l.typ === 'kommer') return `${lgh(l.vem.lagenhet)}, ${l.vem.namn}, från och med ${datumMedAr(l.vem.fran!)}`
  return `${l.typ === 'ja' ? `${l.ko.namn} har tackat ja` : `erbjuden till ${l.ko.namn}`}${l.vem ? `, har den nu: ${l.vem.namn}` : ''}`
}
function Bas({ p, l, onClick }: { p: Plats; l: Lage; onClick?: () => void }) {
  const vem = 'vem' in l && l.typ !== 'kommer' ? l.vem : null
  const skylt = l.typ === 'erbjuden' ? 'Erbjuden' : l.typ === 'ja' ? 'Tackat ja' : l.typ === 'slutar' ? `till ${kortDag(l.till)}` : l.typ === 'kommer' ? `från ${kortDag(l.vem.fran!)}` : ''
  // Bilden är för ögat. Skärmläsaren och röststyrningen får samma sak i ord, med platsens och lägenhetens nummer.
  const inre = <span className="contents" aria-hidden="true">
    <span className="bas-skylt">{skylt}</span>
    {vem ? <span className="bas-bil"><b>{kortNr(vem.lagenhet)}</b></span> : <span className="bas-tom">{l.typ === 'ledig' ? 'Ledig' : ''}</span>}
    <span className="bas-nr">{p.beteckning}{p.laddning && <svg viewBox="0 0 12 18" aria-hidden="true"><path d="M7.2 0 .5 10.2h4.3L4 18l7.5-11H7Z" fill="currentColor" /></svg>}</span>
  </span>
  const klass = `bas bas-${p.slag} ${vem ? 'upptagen' : l.typ === 'ledig' ? 'ledig' : 'lovad'}`
  return onClick ? <button type="button" onClick={onClick} className={klass}>{inre}<span className="sr-only">{`${platsnamn(p)}, ${lagetext(l)}${p.laddning ? ', har laddare' : ''}`}</span></button> : <span className={klass} aria-hidden="true">{inre}</span>
}

function Slagpanel({ slag, allt, idag, far, sok, setSok, oppna, rubrik }: { slag: Slag; allt: Allt; idag: string; far: boolean; sok: string; setSok: (s: string) => void; oppna: (v: Vy) => void; rubrik: boolean }) {
  const s = SLAG[slag], platser = iOrdning(allt.platser.filter((p) => p.slag === slag)), ko = kon(slag, allt.ko)
  const lagen = new Map(platser.map((p) => [p.id, lage(p, allt, idag)]))
  const n = (t: Lage['typ']) => [...lagen.values()].filter((l) => l.typ === t).length
  const letar = sok.trim().toLowerCase(), traffar = (...x: (string | null | undefined)[]) => !letar || x.some((y) => y?.toLowerCase().includes(letar))
  const syns = platser.filter((p) => { const l = lagen.get(p.id)!; return traffar(p.beteckning, 'vem' in l ? l.vem?.lagenhet : '', 'vem' in l ? l.vem?.namn : '', 'ko' in l ? l.ko.namn : '') })
  const koSyns = ko.map((k, i) => ({ k, nr: i + 1 })).filter(({ k }) => traffar(k.lagenhet, k.namn))
  const fler = useFler(koSyns.length)
  const delar = [antalPlatser(slag, platser.length), n('ledig') > 0 && antalOrd(n('ledig'), 'en ledig', 'lediga'), n('slutar') > 0 && antalOrd(n('slutar'), 'en blir ledig', 'blir lediga'), n('erbjuden') + n('ja') > 0 && antalOrd(n('erbjuden') + n('ja'), 'en är erbjuden', 'är erbjudna')].filter(Boolean)
  return (
    <div className="space-y-10" data-test={`slag-${slag}`}>
      <section aria-labelledby="pl-platser">
        <h2 id="pl-platser" className={rubrik ? 'text-h3' : 'sr-only'}>{s.namn}</h2>
        <p className={rubrik ? 'mt-1' : ''} data-test="platsantal">{delar.join(', ')}.</p>
        {(platser.length > 30 || ko.length > 30 || sok) && <div className="mt-4 max-w-md"><Falt etikett="Sök på plats, lägenhet eller namn"><input type="search" className={inmatning} value={sok} maxLength={60} autoComplete="off" onChange={(e) => setSok(e.target.value)} /></Falt></div>}
        {syns.length > 0 ? <ul className={`gard gard-${slag} mt-4`}>{syns.map((p) => <li key={p.id}><Bas p={p} l={lagen.get(p.id)!} onClick={() => oppna({ typ: 'plats', id: p.id })} /></li>)}</ul>
          : platser.length > 0 && <p className="mt-4 text-muted">Ingen plats stämmer med sökningen.</p>}
      </section>
      <section aria-labelledby="pl-kon" data-test="platsko">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 id="pl-kon" className="text-h3">{ko.length === 0 ? 'Ingen står i kö' : ko.length === 1 ? 'En står i kö' : `${ko.length} står i kö`}</h2>
          {far && <Knapp variant="lank" onClick={() => oppna({ typ: 'nyIKo', slag })}>Lägg till i kön</Knapp>}
        </div>
        {ko.length === 0 && <p className="mt-1 max-w-prose text-muted">{allt.regler.oppen ? 'De boende ställer sig i kön på samma sida som de läser nyheter från styrelsen. Har ni en lista i dag går den att klistra in.' : 'De boende kan inte ställa sig i kön själva. Det ändrar ni under Så fördelar ni platserna.'}</p>}
        {koSyns.length > 0 && (
          <ol className="ark mt-3">
            {koSyns.slice(0, fler.visas).map(({ k, nr }) => (
              <li key={k.id} className="!p-0">
                <button type="button" onClick={() => oppna({ typ: 'ko', id: k.id })} data-test="korad" className="flex min-h-20 w-full items-center gap-4 px-4 py-4 text-left hover:bg-bg sm:gap-6 sm:px-6">
                  <span className="konr" aria-hidden="true">{nr}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif text-h4 font-semibold"><span className="sr-only">Nummer {nr}, </span>{k.namn}</span>
                    <span className="block text-muted">{Lgh(k.lagenhet)}. I kön sedan {datumIhop(k.kodatum)}.{k.laddning ? ' Vill kunna ladda.' : ''}</span>
                    {k.status !== 'star' && <span className="block font-bold">{k.status === 'ja' ? 'Har tackat ja' : svarstidUte(k, idag) ? `Skulle ha svarat ${dagIhop(k.svaraSenast!)}` : `Har ett erbjudande, svarar senast ${dagIhop(k.svaraSenast!)}`}</span>}
                  </span>
                  <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ol>
        )}
        {ko.length > 0 && koSyns.length === 0 && <p className="mt-3 text-muted">Ingen i kön stämmer med sökningen.</p>}
        {fler.knapp}
      </section>
    </div>
  )
}

/* ---------------------------------------------------------------- en plats */
type Gemensamt = { allt: Allt; idag: string; foreningId: string; foreningNamn: string; mig: Mig; far: boolean; samf: boolean; gor: Gor; tillbaka: () => void }

function EnPlats({ p, ...g }: { p: Plats } & Gemensamt) {
  const { allt, idag, far, gor, tillbaka } = g
  const l = lage(p, allt, idag), vem = 'vem' in l ? l.vem : null, forr = tidigareInnehav(p.id, allt.innehav, idag), sedan = kommandeInnehav(p.id, allt.innehav, idag).filter((x) => x.id !== vem?.id)
  const [steg, setSteg] = useState<'andra' | 'innehav' | 'taBort' | null>(null)
  // Efter ett svar eller en överlämning visas platsens nya läge, inte ett formulär som hörde till det förra.
  useEffect(() => { setSteg(null) }, [l.typ])
  const koar = kon(p.slag, allt.ko).length
  return (
    <div data-test="en-plats">
      <Sidhuvud tillbaka={tillbaka} titel={platsnamn(p)} ingress={[avgiftText(p), p.laddning && 'Har laddare'].filter(Boolean).join('. ').replace(/([^.])$/, '$1.')} />
      <div className="space-y-10">
        <Kort>
          <div className="flex items-start gap-5 sm:gap-7">
            <div className={`gard gard-${p.slag} gard-en`}><Bas p={p} l={l} /></div>
            <div className="min-w-0 flex-1">
              {l.typ === 'ledig' && <><h2 className="text-h3">Ledig</h2><p className="mt-1 text-muted">{koar ? `${antalEller(koar, 'En')} står i kö.` : 'Ingen står i kö.'}</p></>}
              {l.typ === 'erbjuden' && <><h2 className="text-h3">Erbjuden till {l.ko.namn}</h2><p className="mt-1">{Lgh(l.ko.lagenhet)}. {svarstidUte(l.ko, idag) ? `Svaret skulle ha kommit ${dagIhop(l.ko.svaraSenast!)}.` : `Svarar senast ${dagIhop(l.ko.svaraSenast!)}.`}</p></>}
              {l.typ === 'ja' && <><h2 className="text-h3">{l.ko.namn} har tackat ja</h2><p className="mt-1">{Lgh(l.ko.lagenhet)}.{l.ko.svarade ? ` Svarade ${dagIhop(l.ko.svarade)}.` : ''}</p></>}
              {(l.typ === 'erbjuden' || l.typ === 'ja') && l.ko.skal && <p className="mt-2 max-w-prose text-muted">Går före i kön: {gemen(l.ko.skal)}</p>}
              {vem && <Vem v={vem} rubrik={l.typ === 'har' || l.typ === 'slutar' || l.typ === 'kommer'} />}
              {p.anteckning && <p className="mt-3 max-w-prose border-t border-line pt-3">{p.anteckning}</p>}
            </div>
          </div>
        </Kort>

        {far && l.typ === 'ja' && <Overlamning p={p} l={l} {...g} />}
        {far && l.typ === 'erbjuden' && <Erbjudandet key={l.ko.id} p={p} k={l.ko} vem={l.vem} {...g} />}
        {far && gerErbjudas(l) && <Erbjud p={p} l={l} {...g} />}
        {far && vem && l.typ !== 'erbjuden' && l.typ !== 'ja' && <Innehavaren p={p} v={vem} {...g} />}

        {far && steg === 'innehav' && <Innehavform p={p} v={null} fran={ledigFran(l)} {...g} stang={() => setSteg(null)} />}
        {far && steg === 'andra' && <Platsform p={p} {...g} stang={() => setSteg(null)} />}
        {far && steg === null && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {l.typ === 'ledig' && <Knapp variant={koar ? 'lank' : 'primar'} onClick={() => setSteg('innehav')}>Skriv in vem som har platsen</Knapp>}
            {l.typ === 'slutar' && <Knapp variant="lank" onClick={() => setSteg('innehav')}>Skriv in nästa som får platsen</Knapp>}
            <Knapp variant="lank" onClick={() => setSteg('andra')}>Ändra platsen</Knapp>
            {!vem && l.typ === 'ledig' && <Knapp variant="lank" onClick={() => setSteg('taBort')}>Ta bort platsen</Knapp>}
          </div>
        )}
        {steg === 'taBort' && <p className="flex flex-wrap items-center gap-x-4 gap-y-2" role="alert"><span className="font-bold">Ta bort {gemen(platsnamn(p))}?{forr.length ? ' Uppgifterna om vem som har haft den försvinner också.' : ''}</span>
          <Knapp onClick={async () => { if (await gor(() => taBortPlats(p.id), 'Platsen är borttagen.', 'Den togs inte bort.')) tillbaka() }}>Ta bort</Knapp><Knapp variant="lank" onClick={() => setSteg(null)}>Behåll</Knapp></p>}

        {sedan.length > 0 && (
          <section aria-labelledby="pl-sedan" data-test="far-sedan">
            <h2 id="pl-sedan" className="text-h3">Får platsen sedan</h2>
            <ul className="ark mt-3">{sedan.map((v) => <Innehavsrad key={v.id} p={p} v={v} tid={`Från ${datumIhop(v.fran!)}${v.till ? ` till ${datumIhop(v.till)}` : ''}`} {...g} />)}</ul>
          </section>
        )}

        {forr.length > 0 && (
          <section aria-labelledby="pl-forr" data-test="har-haft">
            <h2 id="pl-forr" className="text-h3">Har haft platsen</h2>
            <ul className="ark mt-3">{forr.map((v) => <Innehavsrad key={v.id} p={p} v={v} tid={`${v.fran ? `${datumIhop(v.fran)} till ` : 'Till '}${datumIhop(v.till!)}`} {...g} />)}</ul>
            <p className="mt-3 text-help text-muted">Uppgifterna raderas två år efter att platsen lämnades.</p>
          </section>
        )}
      </div>
    </div>
  )
}

// En som har haft platsen eller som får den sedan. Det som blev fel inskrivet går att rätta och ta bort här också.
function Innehavsrad({ p, v, tid, ...g }: { p: Plats; v: Innehav; tid: string } & Gemensamt) {
  const [andrar, setAndrar] = useState(false)
  if (andrar) return <li><Innehavform p={p} v={v} {...g} stang={() => setAndrar(false)} /></li>
  const taBort = () => g.gor(() => taBortInnehav(v.id), `${v.namn} är borttagen från platsen.`, 'Den togs inte bort.', () => void g.gor(() => sparaInnehav(g.foreningId, p.id, null, v), `${v.namn} är tillbaka.`))
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <p className="min-w-0 flex-1 basis-56"><span className="font-bold">{v.namn}, {lgh(v.lagenhet)}</span><span className="block text-muted">{tid}</span></p>
      {g.far && <Mer om={v.namn}><Knapp variant="lank" onClick={() => setAndrar(true)}>Rätta uppgifterna</Knapp><Knapp variant="lank" onClick={taBort}>Ta bort</Knapp></Mer>}
    </li>
  )
}

const Kontakt = ({ k }: { k: string }) => (epost(k) ? <a className="-my-2 inline-block break-all py-2 font-bold underline underline-offset-4" href={`mailto:${epost(k)}`}>{k}</a> : <span className="break-words">{k}</span>)
function Vem({ v, rubrik }: { v: Innehav; rubrik: boolean }) {
  const tid = v.till ? `Har platsen till och med ${datumIhop(v.till)}.` : v.fran ? (v.fran > lokalIdag() ? `Får platsen ${datumIhop(v.fran)}.` : `Har haft platsen sedan ${datumIhop(v.fran)}.`) : ''
  return rubrik
    ? <><h2 className="text-h3">{v.namn}</h2><p className="mt-1">{Lgh(v.lagenhet)}. {tid}</p>{v.kontakt && <p className="mt-1"><Kontakt k={v.kontakt} /></p>}</>
    : <p className="mt-3 border-t border-line pt-3 text-muted">Nu: {v.namn}, {lgh(v.lagenhet)}. {tid}</p>
}

// Den som har platsen: när den lämnas, rätta uppgifterna och beskedet om vad som gäller.
function Innehavaren({ p, v, idag, allt, foreningNamn, mig, gor, ...rest }: { p: Plats; v: Innehav } & Gemensamt) {
  const [steg, setSteg] = useState<'slutar' | 'andra' | 'brev' | 'fel' | null>(null)
  const [dag, setDag] = useState(() => { const d = new Date(`${idag.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return plusDagar(d.toISOString().slice(0, 10), -1) })
  if (steg === 'andra') return <Innehavform p={p} v={v} {...{ idag, allt, foreningNamn, mig, gor, ...rest }} stang={() => setSteg(null)} />
  if (steg === 'brev') return <Brev rubrik="Besked om platsen" till={v} text={platsbrev(v, p, { forening: foreningNamn, vem: mig.namn, regler: allt.regler.regler })} titel={`${platsnamn(p)}, ${lgh(v.lagenhet)}`} foreningNamn={foreningNamn} stang={() => setSteg(null)} />
  return (
    <section aria-labelledby="pl-inne" data-test="innehavaren">
      <h2 id="pl-inne" className="sr-only">Den som har platsen</h2>
      {steg === 'slutar' ? (
        <Kort><form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (dag) void gor(() => sattSistaDag(v.id, dag), `${platsnamn(p)} blir ledig ${datumMedAr(plusDagar(dag, 1))}.`).then((ok) => { if (ok) setSteg(null) }) }}>
          <Falt etikett={`Sista dagen ${fornamn(v.namn)} har platsen`} hjalp="Vad som gäller för uppsägning står i avtalet."><input type="date" className={inmatning} value={dag} min={v.fran ?? undefined} onChange={(e) => setDag(e.target.value)} /></Falt>
          <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar">Spara</Knapp><Knapp onClick={() => setSteg(null)}>Avbryt</Knapp></div>
        </form></Kort>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {v.till ? <Knapp onClick={() => gor(() => sattSistaDag(v.id, null), `${fornamn(v.namn)} behåller platsen.`)}>{fornamn(v.namn)} behåller platsen</Knapp> : <Knapp onClick={() => setSteg('slutar')}>Platsen ska lämnas</Knapp>}
          <Knapp variant="lank" onClick={() => setSteg('brev')}>Skriv ett besked till {fornamn(v.namn)}</Knapp>
          <Mer om={v.namn}><Knapp variant="lank" onClick={() => setSteg('andra')}>Rätta uppgifterna</Knapp><Knapp variant="lank" onClick={() => setSteg('fel')}>Fel inskrivet, ta bort</Knapp></Mer>
        </div>
      )}
      {steg === 'fel' && <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2" role="alert"><span className="font-bold">Ta bort {v.namn} från platsen? Det syns inte i historiken.</span><Knapp onClick={() => gor(() => taBortInnehav(v.id), 'Uppgiften är borttagen.', 'Den togs inte bort.')}>Ta bort</Knapp><Knapp variant="lank" onClick={() => setSteg(null)}>Behåll</Knapp></p>}
    </section>
  )
}

/* ---------------------------------------------------------------- erbjud, svar och överlämning */
function Erbjud({ p, l, allt, idag, mig, gor }: { p: Plats; l: Lage } & Gemensamt) {
  const ko = kon(p.slag, allt.ko), star = ko.filter((k) => k.status === 'star'), forst = paTur(p, allt.ko)
  const [vemId, setVemId] = useState(forst?.id ?? ''), [senast, setSenast] = useState(plusDagar(idag, allt.regler.svarsdagar)), [skal, setSkal] = useState(''), [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  if (!star.length) return ko.length ? <p className="text-muted">Alla i kön har redan ett erbjudande.</p> : null
  const k = star.find((x) => x.id === vemId) ?? null, forbi = !!k && gaForbi(p, k, allt.ko), jag = !!k && k.namn.trim().toLowerCase() === mig.namn.trim().toLowerCase()
  const redan = k ? lagenhetensPlatser(k.lagenhet, allt, idag).filter((x) => x.slag === p.slag) : [], fran = ledigFran(l)
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (!k) { setFel('Välj vem som ska få erbjudandet.'); return }
    if (forbi && jag) { setFel('Du står inte på tur och kan inte erbjuda dig själv platsen.'); return }
    if (forbi && skal.trim().length < 5) { setFel(`Skriv varför platsen inte går till ${forst!.namn}, som står på tur.`); return }
    if (!senast || senast < idag || senast > plusDagar(idag, 90)) { setFel('Välj en svarsdag från i dag och högst 90 dagar framåt.'); return }
    setFel(''); setSparar(true)
    if (!(await gor(async () => ((await erbjudPlats(k.id, p.id, senast, forbi ? skal : '')) ? `${fornamn(k.namn)} har fått ett mejl med erbjudandet.` : `Erbjudandet är sparat. Skicka det till ${fornamn(k.namn)}.`), ''))) setSparar(false)
  }
  return (
    <section aria-labelledby="pl-erbjud" data-test="erbjud">
      <h2 id="pl-erbjud" className="text-h3">Erbjud platsen</h2>
      {fran && <p className="mt-1 text-muted">Den blir ledig {datumIhop(fran)}, men går att erbjuda redan nu.</p>}
      <form onSubmit={spara} noValidate className="mt-3"><Kort><div className="space-y-6">
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_13rem]">
          <Falt etikett="Till"><select className={inmatning} value={vemId} onChange={(e) => { setVemId(e.target.value); setFel('') }}>{!forst && <option value="">Välj</option>}{star.map((x) => <option key={x.id} value={x.id}>{ko.indexOf(x) + 1}. {x.namn}, {lgh(x.lagenhet)}{x.id === forst?.id ? ', står på tur' : x.nejPlatser.includes(p.id) ? ', har sagt nej till platsen' : ''}</option>)}</select></Falt>
          <Falt etikett="Svara senast"><input type="date" className={inmatning} value={senast} min={idag} max={plusDagar(idag, 90)} onChange={(e) => setSenast(e.target.value)} /></Falt>
        </div>
        {k && (redan.length > 0 || k.onskemal || (k.laddning && !p.laddning)) && (
          <ul className="space-y-1" data-test="attveta">
            {redan.length > 0 && <li>{Lgh(k.lagenhet)} har redan {redan.map((x) => gemen(platsnamn(x))).join(' och ')}.</li>}
            {k.laddning && !p.laddning && <li>{fornamn(k.namn)} vill kunna ladda, men platsen har ingen laddare.</li>}
            {k.onskemal && <li>Önskemål: {k.onskemal}</li>}
          </ul>
        )}
        {forbi && !jag && <Falt etikett={`Varför går platsen inte till ${forst!.namn}?`} hjalp="Skälet sparas. Styrelsen och revisorn kan läsa det, men inte de boende."><textarea rows={2} className={inmatning} maxLength={500} value={skal} onChange={(e) => setSkal(e.target.value)} /></Falt>}
        {forbi && jag && <p className="font-bold">Du står inte på tur och kan inte erbjuda dig själv platsen.</p>}
        <Felrad fel={fel} />
        <Knapp type="submit" variant="primar" upptagen={sparar} disabled={forbi && jag}>{sparar ? 'Sparar' : k ? `Erbjud ${fornamn(k.namn)} platsen` : 'Erbjud platsen'}</Knapp>
      </div></Kort></form>
    </section>
  )
}

function Erbjudandet({ p, k, vem, allt, idag, foreningNamn, mig, gor }: { p: Plats; k: Kopost; vem: Innehav | null } & Gemensamt) {
  const { meddelaFel } = useApp()
  const [steg, setSteg] = useState<'nej' | 'tid' | null>(null), [dag, setDag] = useState(plusDagar(idag, allt.regler.svarsdagar)), [lank, setLank] = useState(''), [visa, setVisa] = useState(!k.harMejl)
  useEffect(() => { if (visa && !lank) platslank(k.id).then((n) => setLank(`${location.origin}${location.pathname}?plats=${n}`), (e) => meddelaFel(felText(e))) }, [visa, lank, k.id, meddelaFel])
  const f = fornamn(k.namn)
  return (
    <section aria-labelledby="pl-svar" data-test="erbjudandet" className="space-y-6">
      <div>
        <h2 id="pl-svar" className="text-h3">Svaret</h2>
        <p className="mt-1 max-w-prose text-muted">{f} svarar med sin länk. Svarar {f} på annat sätt skriver ni in det här.</p>
        {steg === null && <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <Knapp onClick={() => gor(() => skrivInPlatssvar(k.id, true), `${f} har tackat ja. Nu är det bara att lämna över platsen.`)}>{f} har tackat ja</Knapp>
          <Knapp onClick={() => setSteg('nej')}>{f} har tackat nej</Knapp>
          <Mer om="erbjudandet"><Knapp variant="lank" onClick={() => setSteg('tid')}>Ge längre tid</Knapp><Knapp variant="lank" onClick={() => gor(async () => ((await taTillbakaErbjudande(k.id)) ? `Erbjudandet är borttaget, och ${f} har fått ett mejl.` : `Erbjudandet är borttaget. ${f} står kvar i kön.`), '')}>Ta tillbaka erbjudandet</Knapp></Mer>
        </div>}
        {steg === 'nej' && <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2" role="alert"><span><strong>Skriva in ett nej från {k.namn}?</strong> {VID_NEJ[allt.regler.vidNej].text}</span><Knapp onClick={() => gor(() => skrivInPlatssvar(k.id, false), 'Svaret är inskrivet. Platsen går att erbjuda nästa.')}>Skriv in nejet</Knapp><Knapp variant="lank" onClick={() => setSteg(null)}>Avbryt</Knapp></p>}
        {steg === 'tid' && <form className="mt-4 flex max-w-md flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (dag) void gor(() => sattSvarsdag(k.id, dag), `${f} har till och med ${datumMedAr(dag)} på sig.`).then((ok) => { if (ok) setSteg(null) }) }}><Falt etikett="Svara senast"><input type="date" className={inmatning} value={dag} min={idag} onChange={(e) => setDag(e.target.value)} /></Falt><Knapp type="submit">Spara</Knapp><Knapp variant="lank" onClick={() => setSteg(null)}>Avbryt</Knapp></form>}
      </div>
      {!visa ? <Knapp variant="lank" onClick={() => setVisa(true)}>Visa texten och länken till {f}</Knapp>
        : lank && <Brev rubrik="Skicka erbjudandet" till={k} text={erbjudandetext(k, p, { fran: vem?.till ? plusDagar(vem.till, 1) : null, lank, forening: foreningNamn, vem: mig.namn, vidNej: allt.regler.vidNej })} titel={`Erbjudande om ${gemen(platsnamn(p))}`} foreningNamn={foreningNamn} stang={k.harMejl ? () => setVisa(false) : undefined} />}
    </section>
  )
}

const MOMSVAL: { varde: boolean | null; text: string }[] = [{ varde: true, text: 'Ja' }, { varde: false, text: 'Nej' }, { varde: null, text: 'Inte kollat' }]
const Momsfraga = ({ v, satt }: { v: boolean | null; satt: (x: boolean | null) => void }) => (
  <fieldset><legend className="mb-2 font-bold">Står det i avtalet att moms får läggas till avgiften?</legend><div className="grid gap-2 sm:grid-cols-3">{MOMSVAL.map((x) => <Val key={x.text} namn="momsklausul" vald={v === x.varde} valj={() => satt(x.varde)}>{x.text}</Val>)}</div></fieldset>
)
const momsRor = (p: Plats, samf: boolean) => !samf && SLAG[p.slag].laddas && (p.avgift ?? 0) > 0

function Overlamning({ p, l, idag, samf, gor }: { p: Plats; l: Extract<Lage, { typ: 'erbjuden' | 'ja' }> } & Gemensamt) {
  const k = l.ko, f = fornamn(k.namn), tidigast = l.vem?.till ? plusDagar(l.vem.till, 1) : null
  const [fran, setFran] = useState(tidigast && tidigast > idag ? tidigast : idag), [moms, setMoms] = useState<boolean | null>(null), [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (!fran) { setFel('Välj från vilken dag platsen gäller.'); return }
    if (Math.abs(dagarTill(fran)) > 366) { setFel('Dagen ska vara högst ett år bort. Kontrollera årtalet.'); return }
    if (tidigast && fran < tidigast) { setFel(`${l.vem!.namn} har platsen till och med ${datumMedAr(l.vem!.till!)}.`); return }
    setFel(''); setSparar(true)
    if (!(await gor(async () => ((await lamnaOverPlats(k.id, fran, moms)) ? `Platsen är ${f}s, och ${f} har fått ett mejl.` : `Platsen är ${f}s från och med ${datumMedAr(fran)}.`), ''))) setSparar(false)
  }
  return (
    <section aria-labelledby="pl-over" data-test="overlamning">
      <h2 id="pl-over" className="text-h3">Lämna över platsen</h2>
      <p className="mt-1 max-w-prose text-muted">Skriv avtalet och lämna nycklarna först. Sedan får {f} platsen här, och kön flyttas ett steg.</p>
      <form onSubmit={spara} noValidate className="mt-3"><Kort><div className="space-y-6">
        <div className="max-w-xs"><Falt etikett="Från och med"><input type="date" className={inmatning} value={fran} min={tidigast ?? undefined} onChange={(e) => setFran(e.target.value)} /></Falt></div>
        {momsRor(p, samf) && <Momsfraga v={moms} satt={setMoms} />}
        <Felrad fel={fel} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : `Ge ${f} platsen`}</Knapp>
          <Mer om="svaret"><Knapp variant="lank" onClick={() => gor(async () => { await taTillbakaErbjudande(k.id) }, `Platsen är ledig igen, och ${f} står kvar i kön.`)}>{f} har ändrat sig</Knapp></Mer></div>
      </div></Kort></form>
    </section>
  )
}

// Texten till den boende, att mejla, kopiera, dela eller skriva ut. Styrsam skriver förslaget och styrelsen skickar.
function Brev({ rubrik, till, text: forslag, titel, foreningNamn, stang }: { rubrik: string; till: { namn: string; lagenhet: string; kontakt: string | null }; text: string; titel: string; foreningNamn: string; stang?: () => void }) {
  const { meddela, meddelaFel } = useApp()
  const [text, setText] = useState(forslag), post = epost(till.kontakt)
  useEffect(() => { setText(forslag) }, [forslag])
  const kopiera = async () => { try { await navigator.clipboard.writeText(text); meddela('Texten är kopierad.') } catch { meddelaFel('Det gick inte att kopiera. Skriv ut den i stället.') } }
  const skrivUt = () => { if (!skrivUtPapper(window.open('', '_blank'), pappersark({ titel, forening: foreningNamn, hoger: datumMedAr(lokalIdag()), extra: 'body{font-size:12.5pt}.till{margin-bottom:8mm}.rader{overflow-wrap:anywhere}', kropp: `<p class="till"><strong>Till ${skydda(till.namn)}</strong><br>${skydda(Lgh(till.lagenhet))}</p><h1>${skydda(titel)}</h1><p class="rader">${skydda(text)}</p>` }))) meddelaFel('Webbläsaren stoppade den nya fliken. Tillåt popup-fönster för Styrsam och försök igen.') }
  return (
    <section aria-labelledby="pl-brev" data-test="platsbrev">
      <h2 id="pl-brev" className="text-h3">{rubrik}</h2>
      <Kort className="mt-3"><div className="space-y-5">
        <label className="block"><span className="mb-2 block font-bold">Till {till.namn}</span><textarea rows={12} className={`${inmatning} [field-sizing:content] min-h-[18rem]`} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <div className="flex flex-wrap gap-3">
          {post && <a className="knapp inline-flex min-h-[3.25rem] items-center justify-center rounded-knapp border border-kontroll bg-card px-6 py-2 font-serif text-[1.1875rem] font-semibold text-ink no-underline hover:border-ink" href={`mailto:${post}?subject=${encodeURIComponent(titel)}&body=${encodeURIComponent(text)}`}>Mejla</a>}
          <Knapp onClick={kopiera}>Kopiera</Knapp><Knapp onClick={skrivUt}>Skriv ut</Knapp><DelaKnapp titel={titel} text={text} om="texten" />
          {stang && <Knapp variant="lank" onClick={stang}>Stäng</Knapp>}
        </div>
      </div></Kort>
    </section>
  )
}

/* ---------------------------------------------------------------- formulären */
function Innehavform({ p, v, fran, foreningId, idag, samf, gor, stang }: { p: Plats; v: Innehav | null; fran?: string | null; stang: () => void } & Gemensamt) {
  const [d, setD] = useState({ lagenhet: v?.lagenhet ?? '', namn: v?.namn ?? '', kontakt: v?.kontakt ?? '', fran: v?.fran ?? (v ? '' : fran ?? idag), till: v?.till ?? '', momsklausul: v?.momsklausul ?? null as boolean | null })
  const [fel, setFel] = useState(''), [sparar, setSparar] = useState(false), satt = (x: Partial<typeof d>) => setD((y) => ({ ...y, ...x }))
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (!d.lagenhet.trim() || d.namn.trim().length < 2) { setFel('Skriv lägenheten och namnet på den som har platsen.'); return }
    if (d.fran && d.till && d.till < d.fran) { setFel('Sista dagen kan inte ligga före den första.'); return }
    if (fran && (!d.fran || d.fran < fran)) { setFel(`Platsen blir ledig ${datumMedAr(fran)}. Välj den dagen eller senare.`); return }
    setFel(''); setSparar(true)
    if (await gor(() => sparaInnehav(foreningId, p.id, v?.id ?? null, d), v ? 'Uppgifterna är ändrade.' : d.fran > idag ? `${d.namn.trim()} får platsen ${datumMedAr(d.fran)}.` : `${d.namn.trim()} har platsen.`)) stang(); else setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate data-test="innehavform"><h2 className="text-h3">{v ? 'Rätta uppgifterna' : fran ? 'Vem får platsen sedan?' : 'Vem har platsen?'}</h2><Kort className="mt-3"><div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-[11rem_minmax(0,1fr)]"><Falt etikett={samf ? 'Adress eller fastighet' : 'Lägenhet'}><input className={inmatning} maxLength={60} autoComplete="off" value={d.lagenhet} onChange={(e) => satt({ lagenhet: e.target.value })} /></Falt><Falt etikett="Namn"><input className={inmatning} maxLength={200} autoComplete="off" value={d.namn} onChange={(e) => satt({ namn: e.target.value })} /></Falt></div>
      <Falt etikett="E-post eller telefon"><input className={inmatning} maxLength={200} autoComplete="off" value={d.kontakt} onChange={(e) => satt({ kontakt: e.target.value })} /></Falt>
      <div className="grid gap-5 sm:grid-cols-2"><Falt etikett="Från och med" hjalp={fran ? undefined : 'Lämna tomt om ni inte vet.'}><input type="date" className={inmatning} value={d.fran} onChange={(e) => satt({ fran: e.target.value })} /></Falt>{v?.till && <Falt etikett="Till och med" hjalp="Lämna tomt om platsen inte har lämnats."><input type="date" className={inmatning} value={d.till} onChange={(e) => satt({ till: e.target.value })} /></Falt>}</div>
      {momsRor(p, samf) && <Momsfraga v={d.momsklausul} satt={(momsklausul) => satt({ momsklausul })} />}
      <Felrad fel={fel} />
      <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : 'Spara'}</Knapp><Knapp onClick={stang}>Avbryt</Knapp></div>
    </div></Kort></form>
  )
}

const Avgiftsfalt = ({ slag, d, satt }: { slag: Slag; d: { avgift: string; avgiftPer: Plats['avgiftPer']; laddning: boolean }; satt: (x: Partial<{ avgift: string; avgiftPer: Plats['avgiftPer']; laddning: boolean }>) => void }) => (
  <>
    <div className="grid gap-5 sm:grid-cols-2">
      <Falt etikett="Avgift i kronor"><input className={inmatning} inputMode="numeric" maxLength={8} autoComplete="off" value={d.avgift} onChange={(e) => satt({ avgift: e.target.value })} /></Falt>
      <Falt etikett="Betalas"><select className={inmatning} value={d.avgiftPer} onChange={(e) => satt({ avgiftPer: e.target.value as Plats['avgiftPer'] })}><option value="manad">Varje månad</option><option value="ar">En gång om året</option></select></Falt>
    </div>
    {SLAG[slag].laddas && <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" checked={d.laddning} onChange={(e) => satt({ laddning: e.target.checked })} className="size-6 shrink-0 accent-[var(--c-ink)]" /><span>Har laddare för elbil</span></label>}
  </>
)
const avgiftFel = (n: number | null) => (n != null && !(n >= 0 && n <= 100000) ? 'Skriv avgiften med siffror, till exempel 650.' : '')

function Platsform({ p, gor, stang }: { p: Plats; stang: () => void } & Gemensamt) {
  const [d, setD] = useState({ beteckning: p.beteckning, avgift: p.avgift == null ? '' : String(p.avgift), avgiftPer: p.avgiftPer, laddning: p.laddning, anteckning: p.anteckning ?? '' }), [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    const n = tal(d.avgift)
    if (!d.beteckning.trim()) { setFel('Skriv platsens nummer eller beteckning.'); return }
    if (avgiftFel(n)) { setFel(avgiftFel(n)); return }
    setFel(''); setSparar(true)
    if (await gor(() => andraPlats(p.id, d.beteckning, { laddning: d.laddning, avgift: n == null ? null : Math.round(n), avgiftPer: d.avgiftPer, anteckning: d.anteckning }), 'Platsen är ändrad.')) stang(); else setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate data-test="platsform"><h2 className="text-h3">Ändra platsen</h2><Kort className="mt-3"><div className="space-y-6">
      <div className="max-w-xs"><Falt etikett="Nummer eller beteckning"><input className={inmatning} maxLength={12} autoComplete="off" value={d.beteckning} onChange={(e) => setD({ ...d, beteckning: e.target.value })} /></Falt></div>
      <Avgiftsfalt slag={p.slag} d={d} satt={(x) => setD({ ...d, ...x })} />
      <Falt etikett="Anteckning" hjalp="Till exempel att platsen är smal eller lägre i tak."><textarea rows={2} className={inmatning} maxLength={500} value={d.anteckning} onChange={(e) => setD({ ...d, anteckning: e.target.value })} /></Falt>
      <Felrad fel={fel} />
      <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : 'Spara'}</Knapp><Knapp onClick={stang}>Avbryt</Knapp></div>
    </div></Kort></form>
  )
}

const Sattval = ({ valt, valj, val }: { valt: string; valj: (v: string) => void; val: [string, string][] }) => <fieldset><legend className="sr-only">Hur vill du lägga in?</legend><div className="grid gap-2 sm:grid-cols-2">{val.map(([id, text]) => <Val key={id} namn="satt" vald={valt === id} valj={() => valj(id)}>{text}</Val>)}</div></fieldset>

function NyaPlatser({ slag: borjan, allt, foreningId, gor, tillbaka, klar }: { slag: Slag; klar: (s: Slag) => void } & Gemensamt) {
  const [slag, setSlag] = useState(borjan), [satt, setSatt] = useState('nummer'), [n, setN] = useState({ framfor: '', fran: '1', till: '' }), [d, setD] = useState({ avgift: '', avgiftPer: 'manad' as Plats['avgiftPer'], laddning: false })
  const [text, setText] = useState(''), [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const s = SLAG[slag], finns = allt.platser.filter((p) => p.slag === slag).map((p) => p.beteckning), rader = text.trim() ? tolkaPlatser(text, finns) : [], bra = rader.filter((r) => !r.fel), formanga = rader.length > MAX_RADER
  const serie = nummerserie(n.framfor, n.fran, n.till || n.fran)
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (satt === 'excel') {
      if (formanga) { setFel(FOR_MANGA); return }
      if (!bra.length) { setFel('Klistra in minst en rad som går att läsa.'); return }
      setFel(''); setSparar(true)
      if (await gor(() => laggInPlatsrader(foreningId, slag, bra), `${antalPlatser(slag, bra.length)} är inlagda.`)) klar(slag); else setSparar(false)
      return
    }
    const kr = tal(d.avgift)
    if (typeof serie === 'string') { setFel(serie); return }
    const dubbel = serie.find((x) => finns.some((y) => y.toLowerCase() === x.toLowerCase()))
    if (dubbel) { setFel(`${s.nr} ${dubbel} finns redan. Välj andra nummer.`); return }
    if (avgiftFel(kr)) { setFel(avgiftFel(kr)); return }
    setFel(''); setSparar(true)
    if (await gor(() => laggInPlatser(foreningId, slag, serie, { ...d, avgift: kr == null ? null : Math.round(kr), anteckning: null }), serie.length === 1 ? `${s.nr} ${serie[0]} är inlagd.` : `${antalPlatser(slag, serie.length)} är inlagda. Tryck på en plats och skriv in vem som har den.`)) klar(slag); else setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate data-test="nya-platser">
      <Sidhuvud tillbaka={tillbaka} titel="Lägg in platser" ingress="Många på en gång med nummer, eller hela listan från Excel." />
      <Kort><div className="space-y-6">
        <div className="max-w-sm"><Falt etikett="Sorts plats"><select className={inmatning} value={slag} onChange={(e) => setSlag(e.target.value as Slag)}>{SLAGORDNING.map((x) => <option key={x} value={x}>{SLAG[x].namn}</option>)}</select></Falt></div>
        <Sattval valt={satt} valj={(v) => { setSatt(v); setFel('') }} val={[['nummer', 'Skriv numren'], ['excel', 'Klistra in från Excel']]} />
        {satt === 'nummer' ? <>
          <div className="grid gap-5 sm:grid-cols-3">
            <Falt etikett="Från nummer"><input className={inmatning} inputMode="numeric" maxLength={5} autoComplete="off" value={n.fran} onChange={(e) => setN({ ...n, fran: e.target.value })} /></Falt>
            <Falt etikett="Till nummer"><input className={inmatning} inputMode="numeric" maxLength={5} autoComplete="off" value={n.till} onChange={(e) => setN({ ...n, till: e.target.value })} /></Falt>
            <Falt etikett="Bokstav framför"><input className={inmatning} maxLength={6} autoComplete="off" value={n.framfor} onChange={(e) => setN({ ...n, framfor: e.target.value })} /></Falt>
          </div>
          {typeof serie !== 'string' && n.till && <p className="text-muted" data-test="serie">Blir {serie.length > 3 ? `${serie[0]}, ${serie[1]} och vidare till ${serie[serie.length - 1]}` : serie.join(', ')}: {antalPlatser(slag, serie.length)}.</p>}
          <Avgiftsfalt slag={slag} d={d} satt={(x) => setD({ ...d, ...x })} />
        </> : <>
          <Falt etikett="Raderna från Excel" hjalp="Plats, lägenhet, namn, kontakt, från vilken dag och avgift i månaden. Kopiera gärna rubrikraden också, så spelar ordningen ingen roll. Lediga platser har bara numret."><textarea rows={7} className={`${inmatning} font-mono`} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} /></Falt>
          {rader.length > 0 && <Forhand antal={bra.length} fel={rader.length - bra.length} rubriker={['Plats', 'Lägenhet', 'Namn', 'Avgift']} rader={rader.map((r) => ({ celler: [r.beteckning, r.lagenhet || 'Ledig', r.namn, r.avgift == null ? '' : krText(r.avgift)], fel: r.fel }))} />}
        </>}
        <Felrad fel={fel} />
        <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : satt === 'excel' && bra.length ? `Lägg in ${antalPlatser(slag, bra.length)}` : 'Lägg in'}</Knapp><Knapp onClick={tillbaka}>Avbryt</Knapp></div>
      </div></Kort>
    </form>
  )
}

const FOR_MANGA = 'Klistra in högst 2 000 rader åt gången. Dela upp listan och ta resten efteråt.'
// Det som blev av raderna från Excel, innan något sparas. Rader som inte går att läsa säger varför och hoppas över.
function Forhand({ antal, fel, rubriker, rader }: { antal: number; fel: number; rubriker: string[]; rader: { celler: string[]; fel: string }[] }) {
  const visas = [...rader.filter((r) => r.fel), ...rader.filter((r) => !r.fel)].slice(0, 12)
  return (
    <div data-test="forhand">
      <p className="font-bold" role="status">{antalOrd(antal, 'En rad går', 'rader går')} att lägga in{fel ? `, ${antalEller(fel, 'en')} hoppas över` : ''}.</p>
      <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[26rem] text-left"><thead><tr>{rubriker.map((r) => <th key={r} scope="col" className="border-b border-line py-2 pr-4 font-normal text-muted">{r}</th>)}</tr></thead>
        <tbody>{visas.map((r, i) => <tr key={i} className="border-b border-line align-top">{r.celler.map((c, j) => <td key={j} className="py-2 pr-4">{c}{j === r.celler.length - 1 && r.fel && <span className="block font-bold text-err">{r.fel}</span>}</td>)}</tr>)}</tbody></table></div>
      {rader.length > visas.length && <p className="mt-2 text-muted">Och {rader.length - visas.length} till.</p>}
    </div>
  )
}

function NyIKo({ slag, allt, idag, foreningId, samf, gor, tillbaka }: { slag: Slag } & Gemensamt) {
  const [satt, setSatt] = useState('en'), [text, setText] = useState(''), [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const [d, setD] = useState<Kofalt>({ lagenhet: '', namn: '', kontakt: '', laddning: false, onskemal: '', kodatum: idag })
  const rader = text.trim() ? tolkaKo(text, idag, kon(slag, allt.ko)) : [], bra = rader.filter((r) => !r.fel), formanga = rader.length > MAX_RADER, redan = redanIKo(slag, d, allt.ko)
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    const f = satt === 'en' ? koFel(d, idag) || (redan ? `${redan.namn} står redan i kön, som nummer ${kon(slag, allt.ko).indexOf(redan) + 1}.` : '') : formanga ? FOR_MANGA : bra.length ? '' : 'Klistra in minst en rad som går att läsa.'
    if (f) { setFel(f); return }
    setFel(''); setSparar(true)
    if (await gor(() => (satt === 'en' ? sparaKo(foreningId, slag, null, d) : laggInKorader(foreningId, slag, bra)), satt === 'en' ? `${d.namn.trim()} står i kön.` : `${antalOrd(bra.length, 'En person', 'personer')} är inlagda i kön.`)) tillbaka(); else setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate data-test="ny-i-ko">
      <Sidhuvud tillbaka={tillbaka} titel="Lägg till i kön" ingress={`Kön till ${SLAG[slag].flera}.`} />
      <Kort><div className="space-y-6">
        <Sattval valt={satt} valj={(v) => { setSatt(v); setFel('') }} val={[['en', 'En person'], ['excel', 'Klistra in från Excel']]} />
        {satt === 'en' ? <Kofalten slag={slag} samf={samf} idag={idag} d={d} satt={(x) => setD({ ...d, ...x })} /> : <>
          <Falt etikett="Raderna från Excel" hjalp="Lägenhet, namn, kontakt och ködatum. Kopiera gärna rubrikraden också. Saknas datumen får alla dagens, i samma ordning som i listan."><textarea rows={7} className={`${inmatning} font-mono`} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} /></Falt>
          {rader.length > 0 && <Forhand antal={bra.length} fel={rader.length - bra.length} rubriker={['Lägenhet', 'Namn', 'Ködatum']} rader={rader.map((r) => ({ celler: [r.lagenhet, r.namn, r.kodatum ?? (r.fel ? '' : 'I dag')], fel: r.fel }))} />}
        </>}
        <Felrad fel={fel} />
        <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : 'Lägg till'}</Knapp><Knapp onClick={tillbaka}>Avbryt</Knapp></div>
      </div></Kort>
    </form>
  )
}
type Kofalt = { lagenhet: string; namn: string; kontakt: string; laddning: boolean; onskemal: string; kodatum: string }
const koFel = (d: Kofalt, idag: string) => (!d.lagenhet.trim() || d.namn.trim().length < 2 ? 'Skriv lägenheten och namnet.' : !d.kodatum || d.kodatum > idag ? 'Välj ett ködatum som inte ligger framåt i tiden.' : '')
const Kofalten = ({ slag, samf, idag, d, satt, last }: { slag: Slag; samf: boolean; idag: string; d: Kofalt; satt: (x: Partial<Kofalt>) => void; last?: boolean }) => (
  <>
    <div className="grid gap-5 sm:grid-cols-[11rem_minmax(0,1fr)]"><Falt etikett={samf ? 'Adress eller fastighet' : 'Lägenhet'}><input className={inmatning} maxLength={60} autoComplete="off" value={d.lagenhet} onChange={(e) => satt({ lagenhet: e.target.value })} /></Falt><Falt etikett="Namn"><input className={inmatning} maxLength={200} autoComplete="off" value={d.namn} onChange={(e) => satt({ namn: e.target.value })} /></Falt></div>
    <div className="grid gap-5 sm:grid-cols-2"><Falt etikett="E-post eller telefon"><input className={inmatning} maxLength={200} autoComplete="off" value={d.kontakt} onChange={(e) => satt({ kontakt: e.target.value })} /></Falt>
      <Falt etikett="I kön sedan" hjalp={last ? 'Ditt eget ködatum ändrar en annan i styrelsen.' : undefined}><input type="date" className={inmatning} max={idag} value={d.kodatum} disabled={last} onChange={(e) => satt({ kodatum: e.target.value })} /></Falt></div>
    {SLAG[slag].laddas && <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" checked={d.laddning} onChange={(e) => satt({ laddning: e.target.checked })} className="size-6 shrink-0 accent-[var(--c-ink)]" /><span>Vill kunna ladda elbil</span></label>}
    <Falt etikett="Önskemål"><textarea rows={2} className={inmatning} maxLength={500} value={d.onskemal} onChange={(e) => satt({ onskemal: e.target.value })} /></Falt>
  </>
)

/* ---------------------------------------------------------------- någon i kön */
function EttKonummer({ k, allt, idag, far, samf, mig, foreningId, gor, tillbaka, visaPlats }: { k: Kopost; visaPlats: (id: string) => void } & Gemensamt) {
  const { meddela, meddelaFel } = useApp()
  const [andrar, setAndrar] = useState(false), [d, setD] = useState<Kofalt>({ lagenhet: k.lagenhet, namn: k.namn, kontakt: k.kontakt ?? '', laddning: k.laddning, onskemal: k.onskemal ?? '', kodatum: k.kodatum }), [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const l = kon(k.slag, allt.ko), nr = l.findIndex((x) => x.id === k.id) + 1, redan = lagenhetensPlatser(k.lagenhet, allt, idag), plats = allt.platser.find((p) => p.id === k.platsId), jag = k.namn.trim().toLowerCase() === mig.namn.trim().toLowerCase()
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    const f = koFel(d, idag)
    if (f) { setFel(f); return }
    setFel(''); setSparar(true)
    if (await gor(() => sparaKo(foreningId, k.slag, k.id, d), 'Uppgifterna är ändrade.')) setAndrar(false)
    setSparar(false)
  }
  const kopiera = async () => { try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}?plats=${await platslank(k.id)}`); meddela('Länken är kopierad. Den som har den kan svara på ett erbjudande, så ge den bara till rätt person.') } catch (e) { meddelaFel(e instanceof DOMException ? 'Det gick inte att kopiera länken.' : felText(e)) } }
  const rader: [string, ReactNode][] = [['Lägenhet', k.lagenhet], ...(k.kontakt ? [['Kontakt', <Kontakt key="k" k={k.kontakt} />] as [string, ReactNode]] : []), ...(k.mejltill ? [['Får mejl på', <span key="m" className="break-words">{k.mejltill}</span>] as [string, ReactNode]] : []), ['I kön sedan', datumIhop(k.kodatum)], ...(k.laddning ? [['Laddning', 'Vill kunna ladda elbil'] as [string, ReactNode]] : []), ...(k.onskemal ? [['Önskemål', k.onskemal] as [string, ReactNode]] : []),
    ...(redan.length ? [['Har redan', redan.map(platsnamn).join(', ')] as [string, ReactNode]] : []), ...(k.antalNej ? [['Har tackat nej', antalOrd(k.antalNej, 'En gång', 'gånger')] as [string, ReactNode]] : [])]
  return (
    <div data-test="ett-konummer">
      <Sidhuvud tillbaka={tillbaka} titel={k.namn} ingress={nr ? `Nummer ${nr} av ${l.length} i kön till ${SLAG[k.slag].flera}.` : 'Står inte kvar i kön.'} />
      <div className="space-y-8">
        {plats && (k.status === 'erbjuden' || k.status === 'ja') && <Kort ton="klar"><p className="font-bold">{k.status === 'ja' ? `Har tackat ja till ${gemen(platsnamn(plats))}` : `Har ett erbjudande om ${gemen(platsnamn(plats))}`}</p><div className="mt-3"><Knapp onClick={() => visaPlats(plats.id)}>Till platsen</Knapp></div></Kort>}
        {!andrar && <Kort><dl className="grid gap-x-8 gap-y-3 sm:grid-cols-[minmax(9rem,auto)_minmax(0,1fr)]">{rader.map(([a, b]) => <div key={a} className="contents"><dt className="text-muted">{a}</dt><dd className="-mt-2 min-w-0 sm:mt-0">{b}</dd></div>)}</dl></Kort>}
        {andrar && <form onSubmit={spara} noValidate><Kort><div className="space-y-6"><Kofalten slag={k.slag} samf={samf} idag={idag} d={d} satt={(x) => setD({ ...d, ...x })} last={jag} /><Felrad fel={fel} /><div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : 'Spara'}</Knapp><Knapp onClick={() => setAndrar(false)}>Avbryt</Knapp></div></div></Kort></form>}
        {far && !andrar && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {k.status !== 'ute' && k.status !== 'klar' && <Knapp onClick={() => setAndrar(true)}>Ändra uppgifterna</Knapp>}
            {nr > 0 && <Knapp variant="lank" onClick={kopiera}>Kopiera {fornamn(k.namn)}s länk</Knapp>}
            {k.status === 'star' && <Knapp variant="lank" onClick={async () => { if (await gor(() => sattKostatus(k.id, 'ute'), `${k.namn} har lämnat kön.`, undefined, () => void gor(() => sattKostatus(k.id, 'star'), `${k.namn} står kvar i kön.`))) tillbaka() }}>Ta bort ur kön</Knapp>}
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- reglerna */
function Reglerna({ r, far, andra }: { r: Regler; far: boolean; andra: () => void }) {
  const rader = (r.regler ?? '').split('\n').filter((x) => x.trim())
  return (
    <section aria-labelledby="pl-regler" data-test="platsregler">
      <h2 id="pl-regler" className="text-h3">Så fördelar ni platserna</h2>
      <Kort className="mt-3">
        {rader.length > 0 ? <ul className="max-w-prose list-disc space-y-1 pl-5">{rader.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="max-w-prose">Ni har inte skrivit några regler än. Med regler som alla kan läsa blir det tydligt varför någon får en plats och någon annan väntar.</p>}
        <p className="mt-4 max-w-prose text-muted">{VID_NEJ[r.vidNej].text} Ett erbjudande gäller i {antalOrd(r.svarsdagar, 'en dag', 'dagar')}. {r.oppen ? 'De boende ställer sig i kön och läser reglerna på sin sida.' : 'De boende kan inte ställa sig i kön själva.'}</p>
        {far && <div className="mt-4"><Knapp variant={rader.length ? 'lank' : 'sekundar'} onClick={andra}>{rader.length ? 'Ändra reglerna' : 'Skriv regler'}</Knapp></div>}
      </Kort>
    </section>
  )
}
function Regelform({ allt, foreningId, gor, tillbaka }: Gemensamt) {
  const r = allt.regler, [d, setD] = useState({ ...r, regler: r.regler ?? '', dagar: String(r.svarsdagar) }), [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    const n = Number(d.dagar)
    if (!Number.isInteger(n) || n < 1 || n > 60) { setFel('Skriv hur många dagar ett erbjudande gäller, mellan 1 och 60.'); return }
    setFel(''); setSparar(true)
    if (await gor(() => sparaPlatsregler(foreningId, { regler: d.regler, vidNej: d.vidNej, svarsdagar: n, oppen: d.oppen }), 'Reglerna är sparade.')) tillbaka(); else setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate data-test="regelform">
      <Sidhuvud tillbaka={tillbaka} titel="Så fördelar ni platserna" ingress="Reglerna gäller alla sorters platser. De boende läser dem innan de ställer sig i kön." />
      <Kort><div className="space-y-6">
        <div><Falt etikett="Reglerna, en på varje rad"><textarea rows={7} className={`${inmatning} [field-sizing:content] min-h-[12rem]`} maxLength={3000} value={d.regler} onChange={(e) => setD({ ...d, regler: e.target.value })} /></Falt>
          {!d.regler.trim() && <div className="mt-1"><Knapp variant="lank" onClick={() => setD({ ...d, regler: REGELFORSLAG })}>Börja med ett förslag</Knapp></div>}</div>
        <fieldset><legend className="mb-2 font-bold">Den som tackar nej till en plats</legend><div className="grid gap-2 sm:grid-cols-3">{(Object.keys(VID_NEJ) as VidNej[]).map((v) => <Val key={v} namn="vidnej" vald={d.vidNej === v} valj={() => setD({ ...d, vidNej: v })}>{VID_NEJ[v].val}</Val>)}</div></fieldset>
        <div className="max-w-xs"><Falt etikett="Dagar att svara på ett erbjudande"><input className={inmatning} inputMode="numeric" maxLength={2} value={d.dagar} onChange={(e) => setD({ ...d, dagar: e.target.value })} /></Falt></div>
        <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" checked={d.oppen} onChange={(e) => setD({ ...d, oppen: e.target.checked })} className="size-6 shrink-0 accent-[var(--c-ink)]" /><span>De boende kan ställa sig i kön på sin sida</span></label>
        <Felrad fel={fel} />
        <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : 'Spara'}</Knapp><Knapp onClick={tillbaka}>Avbryt</Knapp></div>
      </div></Kort>
    </form>
  )
}

/* ---------------------------------------------------------------- momsen */
const SKATTEVERKET = 'https://www.skatteverket.se/foreningar/driva/ekonomiskforeningellerbostadsrattsforening/momsienbostadsrattsforeningellerekonomiskforening.4.6e8a1495181dad5408496b.html'
function Moms({ allt, idag, far, gor }: { allt: Allt; idag: string; far: boolean; gor: Gor }) {
  const m = momslage(allt, idag), [oppen, setOppen] = useState(false)
  if (!m) return null
  const alla = iOrdning([...m.med, ...m.utan, ...m.okollade]), innan = idag < MOMSDAG
  return (
    <section aria-labelledby="pl-moms" data-test="platsmoms">
      <h2 id="pl-moms" className="text-h3">Moms på p-platser och garage</h2>
      <Kort className="mt-3">
        <p className="max-w-prose">Skatteverket räknar uthyrning av p-platser och garage som momspliktig i de flesta fall, med 25 procent. {innan ? `Det gäller från och med ${datumIhop(MOMSDAG)}.` : `Det gäller sedan ${datumIhop(MOMSDAG)}.`} Frågan är inte slutligt avgjord.</p>
        <dl className="mt-5 grid gap-x-10 gap-y-4 sm:grid-cols-3">
          <div><dt className="text-muted">Avgifter om året</dt><dd className="font-serif text-h3 font-light tabular-nums">{krText(m.ar)}</dd></div>
          <div><dt className="text-muted">Moms, om den läggs till</dt><dd className="font-serif text-h3 font-light tabular-nums">{krText(m.laggsPa)}</dd></div>
          <div><dt className="text-muted">Moms, med dagens avgifter</dt><dd className="font-serif text-h3 font-light tabular-nums">{krText(m.urAvgiften)}</dd></div>
        </dl>
        <p className="mt-5 max-w-prose">Momsen går bara att lägga till om det står i avtalet. {m.med.length ? `Det står i ${antalOrd(m.med.length, 'ett avtal', 'avtal')}` : 'Det står inte i något avtal ni har kollat'}{m.utan.length ? `, saknas i ${antalEller(m.utan.length, 'ett')}` : ''}{m.okollade.length ? ` och ${antalEller(m.okollade.length, 'ett')} är inte ${m.okollade.length === 1 ? 'kollat' : 'kollade'}` : ''}.</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1">
          <Knapp variant="lank" onClick={() => setOppen(!oppen)}>{oppen ? 'Dölj avtalen' : 'Gå igenom avtalen'}</Knapp>
          <a href={SKATTEVERKET} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center font-bold underline decoration-brass decoration-1 underline-offset-[5px]">Läs hos Skatteverket<span className="sr-only">, öppnas i en ny flik</span></a>
        </div>
        {oppen && <ul className="mt-3 divide-y divide-line border-y border-line" data-test="momsavtal">{alla.map((p) => { const v = har(p.id, allt.innehav, idag)!; return (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
            <span className="min-w-0 flex-1 basis-56"><span className="font-bold">{platsnamn(p)}</span>, {v.namn}</span>
            <select aria-label={`Moms i avtalet för ${gemen(platsnamn(p))}`} disabled={!far} className={`${inmatning} !w-auto`} value={v.momsklausul == null ? '' : v.momsklausul ? 'ja' : 'nej'} onChange={(e) => gor(() => sattMomsklausul([v.id], e.target.value === '' ? null : e.target.value === 'ja'), 'Sparat.')}><option value="">Inte kollat</option><option value="ja">Står i avtalet</option><option value="nej">Saknas</option></select>
          </li>) })}</ul>}
        <p className="mt-4 max-w-prose text-help text-muted">En förening som omsätter högst 120{'\u00a0'}000 kronor om året, med årsavgifterna inräknade, kan slippa momsen. Styrsam ger inga skatteråd. Ta upp frågan med den som sköter ekonomin.</p>
      </Kort>
    </section>
  )
}

/* ---------------------------------------------------------------- listan på papper */
function listan(a: Allt, idag: string, forening: string): string {
  const slagen = SLAGORDNING.filter((s) => a.platser.some((p) => p.slag === s) || kon(s, a.ko).length > 0)
  const rad = (c: string[]) => `<tr>${c.map((x) => `<td>${skydda(x)}</td>`).join('')}</tr>`, huvud = (c: string[]) => `<thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead>`
  const kropp = slagen.map((s) => {
    const platser = iOrdning(a.platser.filter((p) => p.slag === s)), ko = kon(s, a.ko)
    return `<h2>${SLAG[s].namn}</h2>${platser.length ? `<table>${huvud(['Plats', 'Lägenhet', 'Namn', 'Sedan', 'Avgift'])}<tbody>${platser.map((p) => { const v = har(p.id, a.innehav, idag); return rad([p.beteckning, v?.lagenhet ?? 'Ledig', v ? `${v.namn}${v.till ? `, till och med ${v.till}` : ''}` : '', v?.fran ?? '', avgiftText(p)]) }).join('')}</tbody></table>` : ''}
${ko.length ? `<h3>Kön</h3><table>${huvud(['Nummer', 'Lägenhet', 'Namn', 'I kön sedan', 'Önskemål'])}<tbody>${ko.map((k, i) => rad([String(i + 1), k.lagenhet, k.namn, k.kodatum, [k.laddning && 'Vill ladda.', k.onskemal].filter(Boolean).join(' ')])).join('')}</tbody></table>` : ''}`
  }).join('')
  return pappersark({ titel: 'Platser och kö', forening, hoger: datumMedAr(idag), extra: 'table{width:100%;border-collapse:collapse;margin-bottom:5mm;font-size:10.5pt}th{text-align:left;font-weight:400;color:#444;border-bottom:.8pt solid #161B24;padding:1.2mm 3mm 1.2mm 0}td{border-bottom:.4pt solid #ccc;padding:1.3mm 3mm 1.3mm 0;vertical-align:top}h3{font-size:11.5pt;margin:0 0 1mm;font-weight:620}tr{break-inside:avoid}', kropp: `<h1>Platser och kö</h1>${kropp}<p class="liten">Listan har namn. Dela den inte utanför styrelsen.</p>` })
}
