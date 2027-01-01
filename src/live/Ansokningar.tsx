import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Lgh, lgh } from './lgh'
import { DelaKnapp, Falt, Ikon, inmatning, Knapp, Kort, Mer, Sidhuvud, Skelett, Stampel, useApp, useFler, UtkastRad } from '../ui'
import { hamtaUtkast, sparaUtkast, useUtkast } from '../utkast'
import {
  andraAnsokan, avslutaAnsokan, avslutaArende, bevilja, hamtaAnsokansarenden, hamtaAnsokningar, hamtaArenden, hamtaDokument, hamtaNamn, hamtaPlatser, kastaDokument, laddaUpp, lamnaBesked, lokalIdag, nekaAnsokan, oppnaAnsokan,
  sattKollat, skrivTillMedlem, sparaAnsokan, sparaDokument, taBortAnsokan, taBortFil, type Ansokansarende, type Dok, type LiveArende, type Mig,
} from './data'
import {
  beskedstext, beslutad, DELAR, delarText, delGatt, hogstaAvgift, kolla, kompletteringstext, manader, manaderText, overTiden, pagar, periodText, SKAL, SLAG, statusText, tidigare, utanBesked, uthyrdNu, vadText, vantar,
  villkorsforslag, type Ansokan, type Del, type NyAnsokan, type Skal, type Slag,
} from './ansokan'
import { Filval, harVal, tomtVal, valFel, valTillFil } from './Filval'
import { oppnaFil } from './hjalp'
import { ANSOKAN_FRAN, FRAGA_FORSLAG, useHitta, visaPlats } from './nyhetforslag'
import { lagenhetensPlatser, platsnamn, type Allt as Platser } from './platser'
import { pappersark, skrivUtPapper, skydda } from './papper'
import { krTal as tal } from './belopp'
import { dagarTill, dagIhop, datumIhop, datumMedAr, felText, gemen, kr } from './text'
import { useVersion } from './nat'

/* Ansökningar om andrahand, ombyggnad och medlemskap, från att de kommer in till att uthyrningen är slut eller intyget är
   inlagt. Styrsam visar vad som brukar behöva kollas, minns vad som har beviljats förut och skriver beskedet. Styrelsen
   beslutar, och ingen skriver in beslutet om sin egen ansökan. */

type Allt = { l: Ansokan[]; platser: Platser | null; arenden: Map<string, Ansokansarende>; dok: Dok[]; namn: Record<string, string> }
type Form = { id: string | null; fran?: LiveArende } | null
const epost = (k: string | null) => (k && /^[^\s@?&,;:<>"'/]+@[^\s@?&,;:<>"'/]+\.[^\s@?&,;:<>"'/]+$/.test(k.trim()) ? k.trim() : null)
const samma = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const antalOrd = (n: number, en: string, flera: string) => (n === 1 ? en : `${n} ${flera}`)

export function AnsokningarSida({ mig, foreningId, foreningNamn, farSkriva, ordinarie }: { mig: Mig; foreningId: string; foreningNamn: string; farSkriva: boolean; ordinarie: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [allt, setAllt] = useState<Allt | null>(null)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [vald, setVald] = useState<string | null>(null)
  const [form, setForm] = useState<Form>(null)
  useEffect(() => {
    let borta = false; setFel('')
    Promise.all([hamtaAnsokningar(foreningId), hamtaDokument(foreningId), hamtaPlatser(foreningId).catch(() => null)]).then(async ([l, dok, platser]) => {
      const oppna = l.filter((a) => a.arendeId && (!a.beskedLamnat || pagar(a)))
      let franArende: string | null = null
      try { franArende = sessionStorage.getItem(ANSOKAN_FRAN); sessionStorage.removeItem(ANSOKAN_FRAN) } catch { /* utan lagring väljer man på sidan */ }
      const finns = franArende ? l.find((a) => a.arendeId === franArende || a.id === franArende) : null
      const [arenden, namn, fran] = await Promise.all([
        hamtaAnsokansarenden(oppna.map((a) => a.arendeId!)).catch(() => [] as Ansokansarende[]),
        hamtaNamn([...new Set(l.map((a) => a.beslutAv).filter((x): x is string => !!x))]).catch((): Record<string, string> => ({})),
        franArende && !finns && farSkriva ? hamtaArenden(foreningId).then((x) => x.find((a) => a.id === franArende)).catch(() => undefined) : undefined,
      ])
      if (borta) return
      if (finns) setVald(finns.id)
      else if (fran) setForm({ id: null, fran })
      setAllt({ l, platser, dok: dok.filter((d) => !d.borttagen), namn, arenden: new Map(arenden.map((a) => [a.id, a])) })
    }).catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version, farSkriva])
  const igen = () => setVersion((v) => v + 1)
  const gor = async (vad: () => Promise<unknown>, text: string, felet = 'Det sparades inte.', angra?: () => void) => {
    try { await vad(); meddela(text, angra && (() => { angra(); return false })); igen(); return true } catch (e) { meddelaFel(`${felet} ${felText(e)}`); return false }
  }
  const [sok, setSok] = useState(useHitta('ansokningar', 'an-klara', !!allt))
  const idag = lokalIdag()
  const klara = (allt?.l ?? []).filter((a) => !vantar(a) && !utanBesked(a) && !pagar(a)).sort((x, y) => (y.beslutDatum ?? y.skapad).localeCompare(x.beslutDatum ?? x.skapad))
  const syns = klara.filter((a) => !sok.trim() || `${a.lagenhet} ${a.sokande} ${SLAG[a.slag].namn}`.toLowerCase().includes(sok.trim().toLowerCase()))
  const fler = useFler(syns.length)

  const a = allt?.l.find((x) => x.id === vald) ?? null
  if (allt && form) {
    return <Ansokansform foreningId={foreningId} ansokan={form.id ? allt.l.find((x) => x.id === form.id) ?? null : null} fran={form.fran} dok={allt.dok}
      klar={(text, id) => { setForm(null); if (id) setVald(id); if (text) { meddela(text); igen() } }} />
  }
  if (allt && a) {
    return <Ett key={a.id} a={a} allt={allt} mig={mig} foreningId={foreningId} foreningNamn={foreningNamn} far={farSkriva} beslutar={farSkriva && ordinarie} gor={gor} tillbaka={() => setVald(null)} andra={() => setForm({ id: a.id })} />
  }

  const vantande = (allt?.l ?? []).filter((x) => vantar(x) || utanBesked(x))
  const nu = (allt?.l ?? []).filter((x) => pagar(x) && !utanBesked(x)).sort((x, y) => (x.till ?? '9').localeCompare(y.till ?? '9'))
  const uthyrda = nu.filter((x) => x.slag === 'andrahand'), byggs = nu.filter((x) => x.slag === 'ombyggnad')
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Ansökningar" ingress="Andrahand, ombyggnad och nya medlemmar: från ansökan till besked, och tills det är klart."
        forklaring={<>
          <p>De boende ansöker om andrahand och ombyggnad på sin sida. Formuläret frågar efter det ni behöver veta, och den som söker följer ansökan med sin egen länk. En ny medlem lägger ni in själva när avtalet har kommit.</p>
          <p>Här ser ni vad som brukar behöva kollas och om lägenheten har varit uthyrd förut. Saknas något skriver Styrsam frågorna till medlemmen.</p>
          <p>När styrelsen har beslutat skriver en ordinarie ledamot in det. Beskedet blir klart att läsa igenom och skicka. Den som ansökan gäller skriver aldrig in beslutet själv.</p>
          <p>Efteråt påminner Styrsam när en uthyrning tar slut och när ett bygge skulle vara klart. Vad som gäller hos er står i stadgarna. Styrsam ger inga juridiska råd.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={igen}>Försök igen</Knapp></div></Kort>}
      {!allt && !fel && <Skelett rader={4} />}
      {allt && (
        <div className="space-y-10">
          {farSkriva && <Knapp variant={vantande.length ? 'sekundar' : 'primar'} onClick={() => setForm({ id: null })}>Lägg in en ansökan</Knapp>}
          <section aria-labelledby="an-vantar">
            <h2 id="an-vantar" className="text-h3">Väntar på styrelsen</h2>
            {vantande.length === 0
              ? <Kort className="mt-3"><p className="font-bold">Inga ansökningar väntar</p><p className="mt-1 max-w-prose text-muted">De boende ansöker på samma sida som de skriver till styrelsen. Länken och anslaget med QR-koden finns under <button type="button" onClick={() => ga('arenden')} className="-my-3 py-3 font-bold text-ink underline decoration-brass decoration-1 underline-offset-[5px]">Ärenden</button>.</p></Kort>
              : <ul className="ark mt-3">{vantande.map((x) => <Rad key={x.id} a={x} idag={idag} arende={x.arendeId ? allt.arenden.get(x.arendeId) : undefined} oppna={() => setVald(x.id)} />)}</ul>}
          </section>
          {uthyrda.length > 0 && (
            <section aria-labelledby="an-uthyrda" data-test="uthyrda">
              <h2 id="an-uthyrda" className="text-h3">Uthyrda i andra hand</h2>
              <p className="mt-1 text-muted">{(() => { const n = uthyrda.filter((x) => uthyrdNu(x, idag)).length, s = uthyrda.filter((x) => x.fran! > idag).length; return `${n === 0 ? 'Ingen lägenhet är uthyrd' : antalOrd(n, 'En lägenhet är uthyrd', 'lägenheter är uthyrda')} just nu${s ? `, och ${s === 1 ? 'en' : s} blir det snart` : ''}.` })()}</p>
              <ul className="ark mt-3">{uthyrda.map((x) => <Rad key={x.id} a={x} idag={idag} arende={x.arendeId ? allt.arenden.get(x.arendeId) : undefined} oppna={() => setVald(x.id)} />)}</ul>
            </section>
          )}
          {byggs.length > 0 && <section aria-labelledby="an-byggs" data-test="byggs"><h2 id="an-byggs" className="text-h3">Byggs om</h2><ul className="ark mt-3">{byggs.map((x) => <Rad key={x.id} a={x} idag={idag} arende={x.arendeId ? allt.arenden.get(x.arendeId) : undefined} oppna={() => setVald(x.id)} />)}</ul></section>}
          {klara.length > 0 && (
            <section aria-labelledby="an-klara">
              <h2 id="an-klara" className="scroll-mt-24 text-h3">Avgjorda tidigare</h2>
              {(klara.length > 6 || sok) && <div className="mt-3 max-w-md"><Falt etikett="Sök på lägenhet eller namn"><input type="search" className={inmatning} value={sok} maxLength={60} autoComplete="off" onChange={(e) => setSok(e.target.value)} /></Falt></div>}
              {syns.length ? <ul className="ark mt-3">{syns.slice(0, fler.visas).map((x) => <Rad key={x.id} a={x} idag={idag} oppna={() => setVald(x.id)} />)}</ul> : <p className="mt-3 text-muted">Ingen avgjord ansökan stämmer med sökningen.</p>}
              {fler.knapp}
              <p className="mt-3 text-help text-muted">Uthyrningar, medlemskap och nej raderas två år efteråt, och det som var bifogat läggs i papperskorgen. En beviljad ombyggnad sparas, så att nästa styrelse vet vad som är ändrat i huset.</p>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- en rad i listan */
// Lägenhetens nummer som skylten på dörren.
const Dorr = ({ nr, stor }: { nr: string; stor?: boolean }) => <span aria-hidden className={`dorrskylt ${stor ? 'stor' : ''}`} style={{ '--tecken': Math.max(4, nr.trim().length) } as React.CSSProperties}>{nr.trim()}</span>

function lage(a: Ansokan, idag: string, arende?: Ansokansarende): { text: string; bradskar?: boolean } {
  if (utanBesked(a)) return { text: `${statusText(a)} ${dagIhop(a.beslutDatum!)}. Beskedet är inte lämnat.`, bradskar: true }
  if (a.status === 'kompletteras') return arende?.vantar ? { text: 'Medlemmen har svarat.', bradskar: true } : { text: 'Väntar på svar från medlemmen.' }
  if (a.status === 'ny') {
    if (a.svarSenast) { const d = dagarTill(a.svarSenast); return d < 0 ? { text: `Svaret skulle ha kommit ${dagIhop(a.svarSenast)}.`, bradskar: true } : { text: `Svara senast ${dagIhop(a.svarSenast)}.`, bradskar: d <= 7 } }
    return { text: `Kom in ${dagIhop(a.skapad)}.` }
  }
  if (pagar(a) && arende?.vantar) return { text: 'Medlemmen har skrivit i ärendet.', bradskar: true }
  if (overTiden(a, idag)) return { text: a.slag === 'andrahand' ? `${periodText(a, idag)} Har medlemmen flyttat hem?` : `${periodText(a, idag)} Är intygen lämnade?`, bradskar: true }
  if (pagar(a)) return { text: periodText(a, idag) }
  return { text: `${statusText(a)}${a.beslutDatum ? ` ${datumIhop(a.beslutDatum)}` : ''}. ${a.status === 'beviljad' ? periodText(a, idag) : ''}`.trim() }
}

function Rad({ a, idag, arende, oppna }: { a: Ansokan; idag: string; arende?: Ansokansarende; oppna: () => void }) {
  const l = lage(a, idag, arende)
  return (
    <li className="!p-0">
      <button type="button" onClick={oppna} data-test="ansokan" className="flex min-h-20 w-full items-center gap-4 px-4 py-4 text-left hover:bg-bg sm:gap-6 sm:px-6">
        <Dorr nr={a.lagenhet} />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-h4 font-semibold"><span className="sr-only">{Lgh(a.lagenhet)}, </span>{SLAG[a.slag].namn}</span>
          <span className="block text-muted">{a.sokande}</span>
          <span className={`block ${l.bradskar ? 'font-bold' : 'text-muted'}`}>{l.text}</span>
          {uthyrdNu(a, idag) && <Period a={a} idag={idag} liten />}
        </span>
        <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
      </button>
    </li>
  )
}

// Hur långt uthyrningen har kommit. Datumen står i text bredvid, så strecket behöver ingen egen förklaring.
function Period({ a, idag, liten }: { a: Ansokan; idag: string; liten?: boolean }) {
  const n = dagarTill(a.till!), kvar = n <= 0 ? 'Slutar i dag' : n < 45 ? `${antalOrd(n, 'En dag', 'dagar')} kvar` : `${manaderText(Math.round(n / 30.4375)).replace(/^./, (x) => x.toUpperCase())} kvar`
  return (
    <span className={`period ${liten ? 'liten' : ''}`} style={{ '--gatt': `${Math.round(delGatt(a, idag) * 100)}%` } as React.CSSProperties}>
      <span aria-hidden className="bana"><i /></span>
      {!liten && <span className="ytter"><span>{datumIhop(a.fran!)}</span><span>{datumIhop(a.till!)}</span></span>}
      <span className={liten ? 'text-help text-muted' : 'sr-only'}>{kvar}</span>
    </span>
  )
}

/* ---------------------------------------------------------------- en ansökan */
type Gor = (vad: () => Promise<unknown>, text: string, felet?: string, angra?: () => void) => Promise<boolean>
type Steg = 'ja' | 'nej' | 'mer' | null

function Ett({ a, allt, mig, foreningId, foreningNamn, far, beslutar, gor, tillbaka, andra }: {
  a: Ansokan; allt: Allt; mig: Mig; foreningId: string; foreningNamn: string; far: boolean; beslutar: boolean; gor: Gor; tillbaka: () => void; andra: () => void
}) {
  const { ga } = useApp()
  const idag = lokalIdag(), arende = a.arendeId ? allt.arenden.get(a.arendeId) : undefined
  const [steg, setSteg] = useState<Steg>(null)
  const [tarBort, setTarBort] = useState(false)
  const [kollat, setKollat] = useState(a.kollat)
  useEffect(() => { setKollat(a.kollat) }, [a.kollat])
  // Öppnas beslutet igen börjar valen om från början.
  useEffect(() => { setSteg(null) }, [a.status])
  const forr = tidigare(a, allt.l, idag), ute = allt.l.filter((x) => x.id !== a.id && uthyrdNu(x, idag)).length
  const egen = samma(a.sokande, mig.namn), punkter = kolla(a), kvar = punkter.filter((p) => !kollat.includes(p.id)).length
  const underlag = allt.dok.find((d) => d.id === a.underlagId), intyg = allt.dok.find((d) => d.id === a.intygId)
  const kryssa = (id: string, ja: boolean) => {
    const ny = ja ? [...kollat, id] : kollat.filter((x) => x !== id)
    setKollat(ny)
    sattKollat(a.id, ny).catch((e) => { setKollat(kollat); void gor(() => Promise.reject(e), '') })
  }
  const fraga = () => {
    sparaUtkast(`forslag-ansokan:${foreningId}`, {
      text: `Bevilja ansökan från ${a.sokande} om ${vadText(a).replace(/^om /, '')}${a.slag === 'andrahand' && a.fran && a.till ? `, från ${datumMedAr(a.fran)} till ${datumMedAr(a.till)}` : ''}.`.slice(0, 500),
      bakgrund: [a.skal && `Skäl: ${SKAL[a.skal]}.`, a.delar.length > 0 && `Berör: ${delarText(a.delar)}.`, a.motpart && `${SLAG[a.slag].motpart}: ${a.motpart}.`, a.beskrivning, forr && `Lägenheten har varit uthyrd ${manaderText(forr.manader)} sedan ${datumMedAr(forr.sedan)}.`].filter(Boolean).join('\n').slice(0, 2000),
    })
    try { sessionStorage.setItem(FRAGA_FORSLAG, 'ansokan') } catch { /* utan lagring öppnas sidan utan formuläret */ }
    ga('forslag')
  }
  const platser = allt.platser ? lagenhetensPlatser(a.lagenhet, allt.platser, idag) : []
  const rader: [string, React.ReactNode][] = [
    ['Söker', <>{a.sokande}{a.kontakt && <span className="block break-words">{epost(a.kontakt) ? <a className="-my-2 inline-block py-2 font-bold underline underline-offset-4" href={`mailto:${epost(a.kontakt)}`}>{a.kontakt}</a> : a.kontakt}</span>}</>],
    ...(a.skal ? [['Skäl', SKAL[a.skal]] as [string, React.ReactNode]] : []),
    ...(a.delar.length ? [['Berör', <span className="block">{(Object.keys(DELAR) as Del[]).filter((d) => a.delar.includes(d)).map((d) => <span key={d} className="block">{DELAR[d].namn}</span>)}</span>] as [string, React.ReactNode]] : []),
    [SLAG[a.slag].motpart, a.motpart ?? <span className="text-muted">Inte angivet</span>],
    ...(a.slag === 'andrahand' && a.fran && a.till ? [['Tid', <>{datumIhop(a.fran)} till {datumIhop(a.till)}, {manaderText(manader(a.fran, a.till))}</>] as [string, React.ReactNode]]
      : [...(a.fran ? [[SLAG[a.slag].fran, datumIhop(a.fran)] as [string, React.ReactNode]] : []), ...(a.till && a.slag === 'ombyggnad' ? [[SLAG[a.slag].till, datumIhop(a.till)] as [string, React.ReactNode]] : [])]),
    // Vid ett köp eller en uthyrning behöver styrelsen veta om en p-plats eller ett förråd hör till.
    ...(platser.length ? [['Lägenheten har', <>{platser.map((p, i) => <span key={p.id}>{i > 0 && ', '}<button type="button" onClick={() => { visaPlats(p.id); ga('platser') }} className="-my-2 py-2 font-bold underline decoration-brass decoration-1 underline-offset-[5px]">{gemen(platsnamn(p))}</button></span>)}{a.slag !== 'ombyggnad' && <span className="block text-help text-muted">{a.slag === 'medlem' ? 'Bestäm om platsen lämnas när lägenheten byter ägare.' : 'Bestäm om platsen får användas av den som hyr.'}</span>}</>] as [string, React.ReactNode]] : []),
    ...(underlag ? [['Bifogat', <DokLank key="u" d={underlag} />] as [string, React.ReactNode]] : []),
  ]
  return (
    <div data-test="en-ansokan">
      <Sidhuvud tillbaka={tillbaka} titel={`${SLAG[a.slag].namn}, ${lgh(a.lagenhet)}`} ingress={`${a.sokande}, ${datumIhop(a.skapad)}.`} />
      <div className="space-y-10">
        {beslutad(a) && <Beslut a={a} vem={a.beslutAv ? (a.beslutAv === mig.personId ? 'dig' : allt.namn[a.beslutAv] ?? null) : null} idag={idag} beslutar={beslutar} gor={gor} />}
        {utanBesked(a) && far && <Besked a={a} arende={arende} mig={mig} foreningNamn={foreningNamn} gor={gor} />}
        {a.beskedLamnat && pagar(a) && <Folj a={a} arende={arende} far={far} idag={idag} foreningId={foreningId} gor={gor} />}

        <Kort>
          <section aria-labelledby="an-om">
            <h2 id="an-om" className="text-h3">{a.beskedLamnat || beslutad(a) ? 'Ansökan' : 'Det här gäller det'}</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-[minmax(9rem,auto)_minmax(0,1fr)]">
              {rader.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="-mt-2 min-w-0 sm:mt-0">{v}</dd></div>)}
            </dl>
            {a.beskrivning && <p className="mt-5 max-w-prose whitespace-pre-line border-t border-line pt-5">{a.beskrivning}</p>}
            {intyg && <p className="mt-5 border-t border-line pt-5"><DokLank d={intyg} /></p>}
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
              {far && vantar(a) && <Knapp variant="lank" onClick={andra}>Ändra uppgifterna</Knapp>}
              {arende?.oppet && <Knapp variant="lank" onClick={() => ga('arenden')}>Till ärendet</Knapp>}
            </div>
          </section>
        </Kort>

        {vantar(a) && (
          <section aria-labelledby="an-kolla" data-test="kolla">
            <h2 id="an-kolla" className="text-h3">Innan ni beslutar</h2>
            <p className="mt-1 text-muted">{kvar === 0 ? 'Allt är avbockat.' : kvar === punkter.length ? 'Det här brukar behöva vara klart. Bocka av det ni har kollat.' : `${antalOrd(kvar, 'En sak', 'saker')} kvar.`}</p>
            <ul className="ark mt-3">
              {punkter.map((p) => (
                <li key={p.id} className="!py-0">
                  <label className={`flex min-h-16 items-center gap-4 py-3 ${far ? 'cursor-pointer' : ''}`}>
                    <input type="checkbox" disabled={!far} checked={kollat.includes(p.id)} onChange={(e) => kryssa(p.id, e.target.checked)} className="size-6 shrink-0 accent-[var(--c-ink)]" />
                    <span>{p.text}{p.hjalp && <span className="block text-help text-muted">{p.hjalp}</span>}</span>
                  </label>
                </li>
              ))}
            </ul>
            {a.slag === 'andrahand' && <p className="mt-4 max-w-prose" data-test="forr">{forr ? <><strong>Lägenheten har varit uthyrd förut:</strong> {manaderText(forr.manader)}{forr.antal > 1 ? `, i ${forr.antal} omgångar,` : ''} sedan {datumIhop(forr.sedan)}.</> : 'Styrsam har ingen tidigare uthyrning av lägenheten.'}{ute > 0 && ` I huset är ${antalOrd(ute, 'en annan lägenhet uthyrd', 'andra lägenheter uthyrda')} just nu.`}</p>}
          </section>
        )}

        {vantar(a) && far && (
          <section aria-labelledby="an-beslut" data-test="beslutet">
            <h2 id="an-beslut" className="text-h3">{steg === 'ja' ? 'Bevilja' : steg === 'nej' ? 'Säg nej' : steg === 'mer' ? 'Fråga medlemmen' : 'Styrelsens beslut'}</h2>
            {steg === null && (egen
              ? <p className="mt-2 max-w-prose">Ansökan är din egen. En annan ordinarie ledamot skriver in beslutet, och du är inte med och beslutar.</p>
              : <>
                <p className="mt-1 max-w-prose text-muted">{beslutar ? 'Skriv in det när styrelsen har beslutat. Ansökan står med i underlaget till nästa möte.' : 'En ordinarie ledamot skriver in beslutet. Ansökan står med i underlaget till nästa möte.'}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {beslutar && <Knapp variant="primar" onClick={() => setSteg('ja')}>Bevilja</Knapp>}
                  {beslutar && <Knapp onClick={() => setSteg('nej')}>Säg nej</Knapp>}
                  {kvar > 0 && a.slag !== 'medlem' && <Knapp variant={beslutar ? 'sekundar' : 'primar'} onClick={() => setSteg('mer')}>Be om mer uppgifter</Knapp>}
                </div>
                <div className="mt-4"><Mer om="ansökan">
                  {beslutar && <Knapp variant="lank" onClick={fraga}>Fråga styrelsen utan att vänta på mötet</Knapp>}
                  <Knapp variant="lank" onClick={() => gor(() => andraAnsokan(a.id, { status: 'aterkallad' }), 'Ansökan är markerad som återkallad.', undefined, () => void gor(() => oppnaAnsokan(a.id), 'Ansökan väntar igen.'))}>Medlemmen har tagit tillbaka ansökan</Knapp>
                  <Knapp variant="lank" onClick={() => setTarBort(true)}>Ta bort ansökan</Knapp>
                </Mer></div>
                {tarBort && <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2" role="alert"><span className="font-bold">Ta bort ansökan?{a.arendeId ? ' Ärendet ligger kvar.' : ''}</span><Knapp onClick={async () => { if (await gor(() => taBortAnsokan(a.id), 'Ansökan är borttagen.', 'Den togs inte bort.')) tillbaka() }}>Ja, ta bort</Knapp><Knapp variant="lank" onClick={() => setTarBort(false)}>Avbryt</Knapp></p>}
              </>)}
            {steg === 'ja' && <Ja a={a} idag={idag} gor={gor} stang={() => setSteg(null)} />}
            {steg === 'nej' && <Nej a={a} idag={idag} gor={gor} stang={() => setSteg(null)} />}
            {steg === 'mer' && <MerUppgifter a={{ ...a, kollat }} arende={arende} gor={gor} stang={() => setSteg(null)} />}
          </section>
        )}
        {a.status === 'aterkallad' && far && <Kort><p className="font-bold">Medlemmen tog tillbaka ansökan</p><div className="mt-3"><Knapp onClick={() => gor(() => oppnaAnsokan(a.id), 'Ansökan väntar igen.')}>Öppna den igen</Knapp></div></Kort>}
      </div>
    </div>
  )
}

const DokLank = ({ d }: { d: Dok }) => {
  const { meddelaFel } = useApp()
  return <button type="button" onClick={() => oppnaFil(d.filvag, meddelaFel)} className="-my-2 py-2 text-left font-bold underline decoration-brass decoration-1 underline-offset-[5px]">{d.titel}</button>
}

/* ---------------------------------------------------------------- beslutet */
function Beslut({ a, vem, idag, beslutar, gor }: { a: Ansokan; vem: string | null; idag: string; beslutar: boolean; gor: Gor }) {
  const ja = a.status === 'beviljad'
  return (
    <Kort ton={ja ? 'klar' : undefined}>
      <section aria-labelledby="an-avgjord" data-test="avgjord">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="flex min-w-0 items-center gap-5">
            <Dorr nr={a.lagenhet} stor />
            <div>
              <h2 id="an-avgjord" className="font-serif text-[1.75rem] font-light leading-tight md:text-[2.25rem]">{ja ? 'Beviljad' : 'Nekad'} {datumIhop(a.beslutDatum!)}</h2>
              <p className="mt-1 text-muted">{a.beslutsform === 'mellan' ? 'Beslutat mellan två möten.' : a.beslutsform === 'mote' ? 'Beslutat på ett möte.' : ''}{vem ? ` Inskrivet av ${vem}.` : ''}</p>
            </div>
          </div>
          <div className="hidden md:block" aria-hidden="true"><Stampel ton={ja ? undefined : 'varning'}>{ja ? 'Beviljad' : 'Nekad'}</Stampel></div>
        </div>
        {!ja && <p className="mt-4 max-w-prose">{a.skalNej}</p>}
        {ja && a.slag === 'andrahand' && <div className="mt-5"><Period a={a} idag={idag} />{a.avslutad && <p className="mt-2">Uthyrningen upphörde {datumIhop(a.avslutad)}.</p>}</div>}
        {ja && a.slag === 'ombyggnad' && a.avslutad && <p className="mt-4">Arbetet blev klart {datumIhop(a.avslutad)}.</p>}
        {ja && (a.villkor || a.avgift) && (
          <div className="mt-5 max-w-prose border-t border-line pt-4">
            {a.villkor && <ul className="list-disc space-y-1 pl-5">{a.villkor.split(/\n+/).filter((x) => x.trim()).map((x) => <li key={x}>{x}</li>)}</ul>}
            {!!a.avgift && <p className="mt-3">Avgift för hela tiden: {kr(a.avgift)}.</p>}
          </div>
        )}
        {a.beskedLamnat && (
          <details className="mt-5 border-t border-line pt-2">
            <summary className="min-h-12 cursor-pointer py-3 font-bold">Beskedet lämnades {dagIhop(a.beskedLamnat)}, {a.beskedVia === 'styrsam' ? 'på medlemmens sida' : a.beskedVia === 'epost' ? 'med e-post' : 'med brev'}</summary>
            <p className="max-w-prose whitespace-pre-line pb-2">{a.besked}</p>
          </details>
        )}
        {!a.beskedLamnat && beslutar && <div className="mt-4"><Mer om="beslutet"><Knapp variant="lank" onClick={() => gor(() => oppnaAnsokan(a.id), 'Beslutet är öppnat igen. Ansökan väntar på styrelsen.')}>Beslutet blev fel inskrivet</Knapp></Mer></div>}
      </section>
    </Kort>
  )
}

function NarHur({ datum, setDatum, form, setForm, idag }: { datum: string; setDatum: (d: string) => void; form: 'mote' | 'mellan'; setForm: (f: 'mote' | 'mellan') => void; idag: string }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Falt etikett="Dagen styrelsen beslutade"><input type="date" className={inmatning} max={idag} value={datum} onChange={(e) => setDatum(e.target.value)} /></Falt>
      <Falt etikett="Hur"><select className={inmatning} value={form} onChange={(e) => setForm(e.target.value as 'mote' | 'mellan')}><option value="mote">På ett styrelsemöte</option><option value="mellan">Mellan två möten</option></select></Falt>
    </div>
  )
}
const Felrad = ({ fel }: { fel: string }) => (fel ? <p role="alert" className="flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p> : null)

function Ja({ a, idag, gor, stang }: { a: Ansokan; idag: string; gor: Gor; stang: () => void }) {
  const andrahand = a.slag === 'andrahand'
  const [datum, setDatum] = useState(idag), [form, setForm] = useState<'mote' | 'mellan'>('mote')
  const [fran, setFran] = useState(a.fran ?? ''), [till, setTill] = useState(a.till ?? '')
  const [villkor, setVillkor] = useState(a.villkor ?? villkorsforslag(a)), [avgift, setAvgift] = useState(a.avgift == null ? '' : a.avgift.toLocaleString('sv-SE'))
  const [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const n = tal(avgift), max = andrahand && fran && till && till >= fran ? hogstaAvgift(fran, till) : null
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (!datum || datum > idag) { setFel('Välj dagen då styrelsen beslutade. Den kan inte ligga framåt i tiden.'); return }
    if (andrahand && (!fran || !till || till < fran)) { setFel('Skriv från och till vilken dag tillståndet gäller.'); return }
    if (n != null && !(n >= 0 && n <= 100000)) { setFel('Skriv avgiften med siffror, till exempel 5 960.'); return }
    setFel(''); setSparar(true)
    if (!(await gor(() => bevilja(a.id, { datum, form, fran, till, villkor, avgift: n == null ? null : Math.round(n) }), 'Beslutet är inskrivet. Nu är det bara beskedet kvar.'))) setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate className="mt-3" data-test="ja-form">
      <Kort>
        <div className="space-y-6">
          <NarHur {...{ datum, setDatum, form, setForm, idag }} />
          {andrahand && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Falt etikett="Tillståndet gäller från"><input type="date" className={inmatning} value={fran} onChange={(e) => setFran(e.target.value)} /></Falt>
              <Falt etikett="Till och med"><input type="date" className={inmatning} value={till} min={fran || undefined} onChange={(e) => setTill(e.target.value)} /></Falt>
            </div>
          )}
          {a.slag !== 'medlem' && <Falt etikett="Villkor, ett på varje rad" hjalp="Ett förslag från Styrsam. Ändra det som inte passar hos er."><textarea rows={andrahand ? 4 : 6} className={inmatning} maxLength={2000} value={villkor} onChange={(e) => setVillkor(e.target.value)} /></Falt>}
          {andrahand && (
            <div>
              <Falt etikett="Avgift för hela tiden, om stadgarna tillåter det"><input className={inmatning} inputMode="numeric" maxLength={10} value={avgift} onChange={(e) => setAvgift(e.target.value)} onBlur={() => { if (n != null && !Number.isNaN(n)) setAvgift(Math.round(n).toLocaleString('sv-SE')) }} /></Falt>
              {max && <p className="mt-2 max-w-prose text-help text-muted" data-test="hogsta">Högst {kr(max.kr)}: tio procent av prisbasbeloppet om året, {max.ar.map((r) => `${antalOrd(r.manader, 'en månad', 'månader')} ${r.ar}`).join(' och ')}.{max.antaget && ' Beloppet för kommande år är inte bestämt än, så räkningen är ungefärlig.'}</p>}
              {max && n !== max.kr && <div className="mt-1"><Knapp variant="lank" onClick={() => setAvgift(max.kr.toLocaleString('sv-SE'))}>Fyll i {kr(max.kr)}</Knapp></div>}
              {max && n != null && n > max.kr && <p className="mt-2 font-bold text-err">Avgiften är högre än {kr(max.kr)}.</p>}
            </div>
          )}
          <Felrad fel={fel} />
          <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : 'Skriv in beslutet'}</Knapp><Knapp onClick={stang}>Avbryt</Knapp></div>
        </div>
      </Kort>
    </form>
  )
}

const NEJ_HJALP: Record<Slag, string> = {
  andrahand: 'Skriv skälet så att det går att förstå. Att lägenheten har varit uthyrd förut räcker sällan i sig, och reglerna ändrades den 1 juli 2026. Är ni osäkra, fråga er branschorganisation eller en jurist.',
  ombyggnad: 'Skriv vad i arbetet som skadar huset eller stör andra påtagligt. Går det att lösa med ett villkor är det oftast bättre att bevilja.',
  medlem: 'Skriv vilket krav i stadgarna som köparen inte uppfyller. Är ni osäkra, fråga er branschorganisation eller en jurist innan ni säger nej.',
}
function Nej({ a, idag, gor, stang }: { a: Ansokan; idag: string; gor: Gor; stang: () => void }) {
  const [datum, setDatum] = useState(idag), [form, setForm] = useState<'mote' | 'mellan'>('mote'), [skal, setSkal] = useState('')
  const [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (skal.trim().length < 5) { setFel('Skriv varför styrelsen säger nej. Skälet står med i beskedet.'); return }
    if (!datum || datum > idag) { setFel('Välj dagen då styrelsen beslutade. Den kan inte ligga framåt i tiden.'); return }
    setFel(''); setSparar(true)
    if (!(await gor(() => nekaAnsokan(a.id, { datum, form, skal }), 'Beslutet är inskrivet. Nu är det bara beskedet kvar.'))) setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate className="mt-3" data-test="nej-form">
      <Kort>
        <div className="space-y-6">
          <Falt etikett="Varför säger styrelsen nej?" hjalp={NEJ_HJALP[a.slag]}><textarea rows={4} className={inmatning} maxLength={2000} value={skal} onChange={(e) => setSkal(e.target.value)} /></Falt>
          <NarHur {...{ datum, setDatum, form, setForm, idag }} />
          <Felrad fel={fel} />
          <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={sparar}>{sparar ? 'Sparar' : 'Skriv in beslutet'}</Knapp><Knapp onClick={stang}>Avbryt</Knapp></div>
        </div>
      </Kort>
    </form>
  )
}

function MerUppgifter({ a, arende, gor, stang }: { a: Ansokan; arende?: Ansokansarende; gor: Gor; stang: () => void }) {
  const { meddela, meddelaFel } = useApp()
  const [text, setText] = useState(() => kompletteringstext(a)), [skickar, setSkickar] = useState(false)
  const via = !!arende?.harLank && arende.oppet
  const vantaPa = () => andraAnsokan(a.id, { status: 'kompletteras' })
  const skicka = async () => { setSkickar(true); if (await gor(async () => { await skrivTillMedlem(a.arendeId!, text); await vantaPa() }, 'Frågorna ligger på medlemmens sida. Ansökan väntar på svaret.', 'Det skickades inte.')) stang(); else setSkickar(false) }
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(text) } catch { meddelaFel('Det gick inte att kopiera. Markera texten och kopiera den för hand.'); return }
    meddela('Texten är kopierad.')
  }
  return (
    <Kort className="mt-3">
      <div className="space-y-5" data-test="mer-form">
        <Falt etikett="Meddelande" hjalp="Frågorna kommer från det ni inte har bockat av. Läs igenom och ändra som ni vill."><textarea rows={9} className={inmatning} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /></Falt>
        <div className="flex flex-wrap gap-3">
          {via ? <Knapp variant="primar" onClick={skicka} upptagen={skickar}>{skickar ? 'Skickar' : 'Skicka till medlemmens sida'}</Knapp>
            : <><Knapp variant="primar" onClick={kopiera}>Kopiera texten</Knapp><Knapp onClick={async () => { if (await gor(vantaPa, 'Ansökan väntar på medlemmen.')) stang() }}>Jag har skickat den</Knapp></>}
          <Knapp variant={via ? 'sekundar' : 'lank'} onClick={stang}>Avbryt</Knapp>
        </div>
      </div>
    </Kort>
  )
}

/* ---------------------------------------------------------------- beskedet */
function Besked({ a, arende, mig, foreningNamn, gor }: { a: Ansokan; arende?: Ansokansarende; mig: Mig; foreningNamn: string; gor: Gor }) {
  const { meddela, meddelaFel } = useApp()
  const nyckel = `besked:${a.id}`, forslag = beskedstext(a, foreningNamn, mig.namn)
  const [forra] = useState(() => hamtaUtkast<{ text: string; grund: string }>(nyckel))
  const [text, setText] = useState(forra && forra.grund === forslag ? forra.text : forslag)
  const slang = useUtkast(nyckel, { text, grund: forslag }, text !== forslag)
  const via = !!arende?.harLank && arende.oppet
  const [annatSatt, setAnnatSatt] = useState(false), sjalv = annatSatt || !via, bygge = a.slag === 'ombyggnad' && a.status === 'beviljad', [avsluta, setAvsluta] = useState(!bygge), [skickar, setSkickar] = useState(false)
  const rub = useRef<HTMLHeadingElement>(null)
  useEffect(() => { rub.current?.focus({ preventScroll: true }); rub.current?.closest('[data-test=besked]')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [])
  const lamna = async (hur: 'styrsam' | 'epost' | 'brev') => {
    setSkickar(true)
    if (await gor(() => lamnaBesked(a.id, text, hur, avsluta), hur === 'styrsam' ? 'Beskedet ligger på medlemmens sida.' : 'Beskedet är lämnat och sparat.', 'Beskedet sparades inte.')) slang(); else setSkickar(false)
  }
  const titel = `Besked om ${gemen(SLAG[a.slag].namn)}, ${lgh(a.lagenhet)}`
  const skrivUt = () => { if (!skrivUtPapper(window.open('', '_blank'), pappersark({ titel, forening: foreningNamn, hoger: datumMedAr(a.beslutDatum!), extra: 'body{font-size:12.5pt}.till{margin-bottom:8mm}', kropp: `<p class="till"><strong>Till ${skydda(a.sokande)}</strong><br>${skydda(Lgh(a.lagenhet))}</p><h1>${skydda(titel)}</h1><p class="rader">${skydda(text.trim())}</p>` }))) meddelaFel('Webbläsaren stoppade utskriften. Tillåt popupfönster för Styrsam och försök igen.') }
  const kopiera = async () => { try { await navigator.clipboard.writeText(text); meddela('Beskedet är kopierat. Klistra in det i ett mejl.') } catch { meddelaFel('Det gick inte att kopiera. Skriv ut det i stället.') } }
  return (
    <section aria-labelledby="an-besked" data-test="besked" className="scroll-mt-24">
      <h2 id="an-besked" ref={rub} tabIndex={-1} className="text-h3 outline-none">Lämna beskedet</h2>
      <p className="mt-1 max-w-prose text-muted">{via && !sjalv ? 'Medlemmen läser det på sin egen sida, och får ett mejl om det finns en adress. Beskedet går inte att ändra efteråt.' : 'Läs igenom, skicka det till den som sökte och tala om här hur det gick iväg. Beskedet går inte att ändra efteråt.'}</p>
      <Kort className="mt-3">
        <div className="space-y-5">
          <label className="block"><span className="mb-2 block font-bold">Beskedet</span><textarea rows={14} className={`${inmatning} [field-sizing:content] min-h-[24rem]`} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /></label>
          {text !== forslag && <div className="!mt-1"><Knapp variant="lank" onClick={() => setText(forslag)}>Ta tillbaka förslaget</Knapp></div>}
          {arende?.oppet && <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" checked={avsluta} onChange={(e) => setAvsluta(e.target.checked)} className="size-6 shrink-0 accent-[var(--c-ink)]" /><span>Avsluta ärendet samtidigt{bygge && <span className="block text-help text-muted">Är det öppet kan medlemmen skriva på sin sida när arbetet är klart.</span>}</span></label>}
          {!sjalv
            ? <div className="flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp variant="primar" onClick={() => lamna('styrsam')} upptagen={skickar}>{skickar ? 'Lämnar' : 'Lämna beskedet'}</Knapp><Knapp variant="lank" onClick={() => setAnnatSatt(true)}>Lämna det på annat sätt</Knapp></div>
            : <>
              <div className="flex flex-wrap gap-3">
                {epost(a.kontakt) && <a className="knapp inline-flex min-h-[3.25rem] items-center justify-center rounded-knapp border border-kontroll bg-card px-6 py-2 font-serif text-[1.1875rem] font-semibold text-ink no-underline hover:border-ink" href={`mailto:${epost(a.kontakt)}?subject=${encodeURIComponent(titel)}&body=${encodeURIComponent(text)}`}>Öppna i mejlprogrammet</a>}
                <Knapp onClick={kopiera}>Kopiera</Knapp>
                <Knapp onClick={skrivUt}>Skriv ut brevet</Knapp>
                <DelaKnapp titel={titel} text={text} om="beskedet" />
              </div>
              <div className="border-t border-line pt-5"><p className="font-bold">Hur lämnade du beskedet?</p><div className="mt-3 flex flex-wrap gap-3"><Knapp onClick={() => lamna('epost')} upptagen={skickar}>Med e-post</Knapp><Knapp onClick={() => lamna('brev')} upptagen={skickar}>Med brev</Knapp>{via && <Knapp variant="lank" onClick={() => setAnnatSatt(false)}>Lämna det på medlemmens sida</Knapp>}</div></div>
            </>}
        </div>
      </Kort>
    </section>
  )
}

// Filen sparas under Dokument innan ansökan sparas. Går det andra fel används samma fil vid nästa försök,
// och den som ändrar sig eller stänger lämnar inget löst dokument efter sig: det läggs i papperskorgen.
function useBilaga(foreningId: string) {
  const sparad = useRef<{ val: typeof tomtVal; id: string } | null>(null)
  const slapp = () => { const x = sparad.current; sparad.current = null; if (x) kastaDokument(x.id).catch(() => {}) }
  useEffect(() => slapp, [])
  return {
    spara: async (val: typeof tomtVal, d: { typ: string; titel: string; datum: string }): Promise<string | undefined> => {
      if (sparad.current && sparad.current.val !== val) slapp()
      if (!harVal(val)) return undefined
      if (sparad.current) return sparad.current.id
      const vag = await laddaUpp(foreningId, 'dokument', await valTillFil(val))
      try { sparad.current = { val, id: await sparaDokument(foreningId, { filvag: vag, ...d }) } } catch (e) { await taBortFil(vag, e); throw e }
      return sparad.current.id
    },
    // Ansökan är sparad och äger filen.
    klar: () => { sparad.current = null },
  }
}

/* ---------------------------------------------------------------- efter beskedet */
function Folj({ a, arende, far, idag, foreningId, gor }: { a: Ansokan; arende?: Ansokansarende; far: boolean; idag: string; foreningId: string; gor: Gor }) {
  const bilaga = useBilaga(foreningId)
  const andrahand = a.slag === 'andrahand', sen = overTiden(a, idag), stanger = !andrahand && !!arende?.oppet
  const { meddelaFel } = useApp()
  const [oppen, setOppen] = useState(false), [datum, setDatum] = useState(a.till && a.till < idag ? a.till : idag), [val, setVal] = useState(tomtVal), [fel, setFel] = useState(''), [sparar, setSparar] = useState('')
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (!datum || datum > idag) { setFel('Välj en dag som har varit.'); return }
    if (a.beslutDatum && datum < a.beslutDatum) { setFel(`Dagen ligger före beslutet ${datumMedAr(a.beslutDatum)}.`); return }
    if (valFel(val)) { setFel(valFel(val)); return }
    setFel(''); setSparar(val.sidor.length ? 'Gör om fotona till en pdf' : 'Sparar')
    const ok = await gor(async () => {
      const id = await bilaga.spara(val, { typ: 'ovrigt', titel: `Intyg efter ombyggnad, ${lgh(a.lagenhet)}`, datum })
      if (id) await andraAnsokan(a.id, { avslutad: datum, intyg_dokument_id: id })
      else await avslutaAnsokan(a.id, datum)
      bilaga.klar()
    }, andrahand ? 'Uthyrningen är avslutad.' : 'Arbetet är klart. Uppgifterna sparas för nästa styrelse.')
    if (!ok) { setSparar(''); return }
    if (stanger) await avslutaArende(a.arendeId!).catch(() => meddelaFel('Arbetet är sparat som klart, men ärendet är fortfarande öppet. Avsluta det under Ärenden.'))
  }
  const text = andrahand
    ? sen ? 'Tiden har gått ut. Bor medlemmen i lägenheten igen avslutar ni uthyrningen här. Vill medlemmen hyra ut längre behövs en ny ansökan.' : 'Slutar uthyrningen tidigare än planerat skriver ni in det här.'
    : `${sen ? 'Arbetet skulle vara klart. ' : ''}När arbetet är klart lägger ni in intygen här, så finns de kvar om det läcker eller lägenheten säljs.`
  return (
    <section aria-labelledby="an-folj" data-test="folj">
      <h2 id="an-folj" className="text-h3">{andrahand ? 'När uthyrningen slutar' : 'När arbetet är klart'}</h2>
      <p className="mt-1 max-w-prose text-muted">{text}</p>
      {far && !oppen && <div className="mt-4"><Knapp variant={sen ? 'primar' : 'sekundar'} onClick={() => setOppen(true)}>{andrahand ? 'Uthyrningen har upphört' : 'Arbetet är klart'}</Knapp></div>}
      {far && oppen && (
        <form onSubmit={spara} noValidate className="mt-4"><Kort><div className="space-y-6">
          <Falt etikett={andrahand ? 'Sista dagen' : 'Klart den'}><input type="date" className={inmatning} max={idag} value={datum} onChange={(e) => setDatum(e.target.value)} /></Falt>
          {!andrahand && <Filval etikett="Intygen, om de har kommit" hjalp="En pdf eller foton. De sparas under Dokument." val={val} satt={setVal} />}
          {stanger && <p className="text-muted">Medlemmens ärende avslutas samtidigt.</p>}
          <Felrad fel={fel} />
          <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={!!sparar}>{sparar || 'Spara'}</Knapp><Knapp onClick={() => setOppen(false)}>Avbryt</Knapp></div>
        </div></Kort></form>
      )}
    </section>
  )
}

/* ---------------------------------------------------------------- lägg in eller ändra */
const TOM: NyAnsokan = { slag: 'andrahand', lagenhet: '', sokande: '', kontakt: null, motpart: null, skal: null, delar: [], fran: null, till: null, beskrivning: null, svarSenast: null }
const franArende = (r: LiveArende): NyAnsokan => ({
  ...TOM, slag: r.kategori === 'renovering' ? 'ombyggnad' : r.kategori === 'overlatelse' ? 'medlem' : 'andrahand', lagenhet: /lägenhet (\S{1,20})/i.exec(r.rubrik)?.[1] ?? '', sokande: r.avsandare ?? '', kontakt: r.kontakt, beskrivning: r.meddelande,
})

function Ansokansform({ foreningId, ansokan, fran, dok, klar }: { foreningId: string; ansokan: Ansokan | null; fran?: LiveArende; dok: Dok[]; klar: (text?: string, id?: string) => void }) {
  const borjan: NyAnsokan = ansokan ? { slag: ansokan.slag, lagenhet: ansokan.lagenhet, sokande: ansokan.sokande, kontakt: ansokan.kontakt, motpart: ansokan.motpart, skal: ansokan.skal, delar: ansokan.delar, fran: ansokan.fran, till: ansokan.till, beskrivning: ansokan.beskrivning, svarSenast: ansokan.svarSenast } : fran ? franArende(fran) : TOM
  const nyckel = `ansokan:${foreningId}:${ansokan?.id ?? fran?.id ?? 'ny'}`
  const [utkast, setUtkast] = useState(() => hamtaUtkast<NyAnsokan>(nyckel))
  const [d, setD] = useState<NyAnsokan>(utkast ?? borjan)
  const [val, setVal] = useState(tomtVal), [fel, setFel] = useState(''), [sparar, setSparar] = useState('')
  const bilaga = useBilaga(foreningId)
  const slang = useUtkast(nyckel, d, JSON.stringify(d) !== JSON.stringify(borjan))
  const satt = (x: Partial<NyAnsokan>) => setD((v) => ({ ...v, ...x }))
  const s = SLAG[d.slag], underlag = dok.find((x) => x.id === ansokan?.underlagId)
  const spara = async (e: FormEvent) => {
    e.preventDefault()
    if (!d.lagenhet.trim() || d.sokande.trim().length < 2) { setFel('Skriv lägenhetens nummer och vem som söker.'); return }
    if (d.fran && d.till && d.slag !== 'medlem' && d.till < d.fran) { setFel('Slutet kan inte ligga före början.'); return }
    if (valFel(val)) { setFel(valFel(val)); return }
    setFel(''); setSparar(val.sidor.length ? 'Gör om fotona till en pdf' : 'Sparar')
    try {
      const underlagId = await bilaga.spara(val, { typ: 'ansokan', titel: `${d.slag === 'medlem' ? 'Överlåtelseavtal' : `Ansökan om ${gemen(s.namn)}`}, ${lgh(d.lagenhet.trim())}`.slice(0, 200), datum: lokalIdag() })
      const id = await sparaAnsokan(foreningId, ansokan?.id ?? null, d, { arendeId: fran?.id, underlagId })
      bilaga.klar(); slang(); klar(ansokan ? 'Uppgifterna är ändrade.' : 'Ansökan är inlagd.', id)
    } catch (err) { setFel(`Ansökan sparades inte. ${felText(err)}`); setSparar('') }
  }
  return (
    <form onSubmit={spara} noValidate data-test="ansokan-form">
      <Sidhuvud tillbaka={() => klar()} titel={ansokan ? 'Ändra uppgifterna' : 'Lägg in en ansökan'} ingress={fran ? `Ur ärendet från ${fran.avsandare ?? 'medlemmen'}. Fyll i det som saknas.` : ansokan ? undefined : 'När den har kommit med brev, mejl eller muntligt. Skriv det ni vet, resten går att fylla på.'} />
      <Kort>
        <div className="space-y-6">
          {utkast && <UtkastRad borjaOm={() => { slang(); setUtkast(null); setD(borjan) }} />}
          {!ansokan && (
            <fieldset>
              <legend className="mb-2 font-bold">Vad gäller den?</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {(Object.keys(SLAG) as Slag[]).map((k) => (
                  <label key={k} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-card border px-4 py-3 ${d.slag === k ? 'border-ink font-bold' : 'border-kontroll'}`}><input type="radio" name="slag" checked={d.slag === k} onChange={() => satt({ slag: k })} className="size-5 shrink-0 accent-[var(--c-ink)]" />{SLAG[k].namn}</label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid gap-5 sm:grid-cols-[11rem_minmax(0,1fr)]">
            <Falt etikett="Lägenhet"><input className={inmatning} maxLength={60} autoComplete="off" value={d.lagenhet} onChange={(e) => satt({ lagenhet: e.target.value })} /></Falt>
            <Falt etikett={d.slag === 'medlem' ? 'Den som köper' : 'Medlemmen som söker'}><input className={inmatning} maxLength={200} autoComplete="off" value={d.sokande} onChange={(e) => satt({ sokande: e.target.value })} /></Falt>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="E-post eller telefon"><input className={inmatning} maxLength={200} autoComplete="off" value={d.kontakt ?? ''} onChange={(e) => satt({ kontakt: e.target.value || null })} /></Falt>
            <Falt etikett={s.motpart}><input className={inmatning} maxLength={200} autoComplete="off" value={d.motpart ?? ''} onChange={(e) => satt({ motpart: e.target.value || null })} /></Falt>
          </div>
          {d.slag === 'andrahand' && <Falt etikett="Skäl"><select className={inmatning} value={d.skal ?? ''} onChange={(e) => satt({ skal: (e.target.value || null) as Skal | null })}><option value="">Välj</option>{(Object.keys(SKAL) as Skal[]).map((k) => <option key={k} value={k}>{SKAL[k]}</option>)}</select></Falt>}
          {d.slag === 'ombyggnad' && <DelVal delar={d.delar} satt={(delar) => satt({ delar })} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett={s.fran}><input type="date" className={inmatning} value={d.fran ?? ''} onChange={(e) => satt({ fran: e.target.value || null })} /></Falt>
            {s.till && <Falt etikett={s.till}><input type="date" className={inmatning} value={d.till ?? ''} min={d.fran ?? undefined} onChange={(e) => satt({ till: e.target.value || null })} /></Falt>}
          </div>
          <Falt etikett={d.slag === 'ombyggnad' ? 'Vad som ska göras' : 'Anteckning'} hjalp="Skriv inte om hälsa eller andra privata förhållanden. Det behövs inte för beslutet."><textarea rows={4} className={inmatning} maxLength={4000} value={d.beskrivning ?? ''} onChange={(e) => satt({ beskrivning: e.target.value || null })} /></Falt>
          <Falt etikett="Styrelsen ska svara senast" hjalp="Om ni har lovat en dag, eller om tillträdet är nära."><input type="date" className={inmatning} value={d.svarSenast ?? ''} onChange={(e) => satt({ svarSenast: e.target.value || null })} /></Falt>
          <Filval etikett={underlag ? 'Byt ut det bifogade' : d.slag === 'medlem' ? 'Överlåtelseavtalet' : 'Ansökan, ritning eller annat'} hjalp={`En pdf eller foton. Sparas under Dokument.${underlag ? ` Nu ligger ${underlag.titel} här.` : ''}`} val={val} satt={setVal} />
          <Felrad fel={fel} />
          <div className="flex flex-wrap gap-3"><Knapp type="submit" variant="primar" upptagen={!!sparar}>{sparar || 'Spara'}</Knapp><Knapp onClick={() => klar()}>Avbryt</Knapp></div>
        </div>
      </Kort>
    </form>
  )
}

function DelVal({ delar, satt }: { delar: Del[]; satt: (d: Del[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">Vad berörs?</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(DELAR) as Del[]).map((k) => (
          <label key={k} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-card border px-4 py-3 ${delar.includes(k) ? 'border-ink' : 'border-kontroll'}`}>
            <input type="checkbox" checked={delar.includes(k)} onChange={(e) => satt(e.target.checked ? [...delar, k] : delar.filter((x) => x !== k))} className="mt-0.5 size-5 shrink-0 accent-[var(--c-ink)]" />
            <span>{DELAR[k].namn}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

