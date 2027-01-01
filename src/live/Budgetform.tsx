import { useMemo, useState } from 'react'
import { Falt, inmatning, Knapp, Kort, Sidhuvud, useApp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import { sattKostnadsslag, sparaBudget, sparaUtfall } from './data'
import { arIn, arsnamn, FAKTURASLAG, IN, manadenFore, period, radnamn, rakna, saknarHelaAret, slagFor, SLAGNAMN, summaPerSlag, tips, UT, type Budget, type Budgetrad, type Grund, type Slag } from './budget'
import { FelRad } from './FelRad'
import { krTal as tal } from './belopp'
import { datumIhop, felText, kr } from './text'

/* Beloppen i budgeten och utfallet under året. Där Styrsam redan vet något står det under fältet, med en knapp som fyller i det. */

const visat = (n: number) => (n === 0 ? '' : Math.round(n).toLocaleString('sv-SE'))
// Beloppet får sina mellanrum när man lämnar fältet: 1850000 blir 1 850 000.
const snyggt = (t: string) => { const n = tal(t); return n == null || Number.isNaN(n) ? t : Math.round(n).toLocaleString('sv-SE') }
const DELAR: { id: string; rubrik: string; slag: Slag[] }[] = [
  { id: 'in', rubrik: 'Pengar in', slag: IN },
  { id: 'drift', rubrik: 'Huset och driften', slag: UT.filter((s) => !['rantor', 'amortering', 'underhall', 'ovrigt'].includes(s)) },
  { id: 'lan', rubrik: 'Lån, sparande och övrigt', slag: ['rantor', 'amortering', 'underhall', 'ovrigt'] },
]
type Falten = Record<string, string>

export function Radform({ foreningId, budget: b, grund, sam, klar }: { foreningId: string; budget: Budget; grund: Grund; sam: boolean; klar: (text?: string) => void }) {
  const nyckel = `budget:${foreningId}:${b.ar}`
  const borjan = useMemo(() => {
    const finns = new Set(b.rader.filter((r) => !r.namn).map((r) => r.slag))
    // Alla vanliga rader finns alltid att fylla i, även de som är tomma i den sparade budgeten.
    return [...b.rader, ...[...IN, ...UT].filter((s) => !finns.has(s)).map((s): Budgetrad => ({ id: s, slag: s, namn: null, belopp: 0, anteckning: null }))]
  }, [b])
  const [utkast, setUtkast] = useState(() => hamtaUtkast<{ rader: Budgetrad[]; text: Falten }>(nyckel))
  const [rader, setRader] = useState<Budgetrad[]>(utkast?.rader ?? borjan)
  const [text, setText] = useState<Falten>(utkast?.text ?? Object.fromEntries(borjan.map((r) => [r.id, visat(r.belopp)])))
  const [fel, setFel] = useState(''), [felId, setFelId] = useState(''), [sparar, setSparar] = useState(false)
  const andrat = JSON.stringify(rader) !== JSON.stringify(borjan) || borjan.some((r) => (tal(text[r.id] ?? '') ?? 0) !== r.belopp)
  const slang = useUtkast(nyckel, { rader, text }, andrat)
  const belopp = (id: string) => { const n = tal(text[id] ?? ''); return n == null ? 0 : n }
  const nu = rader.map((r) => ({ ...r, belopp: Number.isNaN(belopp(r.id)) ? 0 : Math.round(belopp(r.id)) }))
  const s = rakna(nu, b.hojning, b.franManad)
  const satt = (id: string, v: string) => setText((t) => ({ ...t, [id]: v }))
  const andra = (id: string, d: Partial<Budgetrad>) => setRader((l) => l.map((r) => (r.id === id ? { ...r, ...d } : r)))
  const egen = (slag: Slag) => { const id = `egen-${Date.now().toString(36)}`; setRader((l) => [...l, { id, slag, namn: '', belopp: 0, anteckning: null }]); setTimeout(() => document.getElementById(`namn-${id}`)?.focus(), 60) }

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const trasig = rader.find((r) => { const n = tal(text[r.id] ?? ''); return n != null && !(n >= 0 && n <= 1e10) })
    if (trasig) { setFel(`Skriv beloppet för ${radnamn(trasig, sam).toLowerCase() || 'raden'} med siffror, till exempel 85 000.`); setFelId(trasig.id); document.getElementById(`belopp-${trasig.id}`)?.focus(); return }
    const namnlos = rader.find((r) => r.namn != null && !r.namn.trim() && belopp(r.id) > 0)
    if (namnlos) { setFel('Skriv vad den egna raden heter.'); setFelId(namnlos.id); document.getElementById(`namn-${namnlos.id}`)?.focus(); return }
    setFel(''); setFelId(''); setSparar(true)
    try { await sparaBudget(b, { rader: nu.filter((r) => r.belopp > 0 || r.anteckning || (r.namn == null && r.slag === 'arsavgifter')) }); slang(); klar('Beloppen är sparade.') }
    catch (err) { setFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }

  const rad = (r: Budgetrad) => {
    const t = r.namn == null ? tips(r.slag, b.ar, grund) : []
    const eget = r.namn != null
    return (
      <div key={r.id} className="budgetfalt" data-test={`falt-${r.id}`}>
        {eget && <Falt etikett="Vad raden heter"><input id={`namn-${r.id}`} className={inmatning} maxLength={80} value={r.namn ?? ''} onChange={(e) => andra(r.id, { namn: e.target.value })} /></Falt>}
        <Falt etikett={eget ? 'Belopp i kronor' : radnamn(r, sam)} fel={felId === r.id && fel ? 'Kontrollera beloppet.' : undefined}>
          <input id={`belopp-${r.id}`} className={`${inmatning} text-right tabular-nums`} inputMode="numeric" maxLength={16} value={text[r.id] ?? ''} onChange={(e) => satt(r.id, e.target.value)} onBlur={(e) => satt(r.id, snyggt(e.target.value))} />
        </Falt>
        {t.map((x) => (
          <p key={x.text} className="mt-1.5 text-help text-muted">{x.text}{x.belopp > 0 && Math.abs(x.belopp - belopp(r.id)) > x.belopp * 0.01 && <>{' '}<Fyll onClick={() => satt(r.id, visat(x.belopp))} vad={`${kr(x.belopp)} för ${radnamn(r, sam).toLowerCase()}`}>Använd {kr(x.belopp)}</Fyll></>}</p>
        ))}
        {eget && <Knapp variant="lank" onClick={() => setRader((l) => l.filter((q) => q.id !== r.id))}>Ta bort raden<span className="sr-only"> {r.namn}</span></Knapp>}
      </div>
    )
  }
  return (
    <form onSubmit={spara} noValidate data-test="budget-form">
      <Sidhuvud tillbaka={() => klar()} titel={`Beloppen ${arsnamn(b.ar, grund.start)}`} ingress="Hela kronor för hela året. Lämna tomt det ni inte har." />
      {utkast && <div className="mb-6"><UtkastRad borjaOm={() => { slang(); setUtkast(null); setRader(borjan); setText(Object.fromEntries(borjan.map((r) => [r.id, visat(r.belopp)]))) }} /></div>}
      <div className="space-y-8">
        {DELAR.map((d) => (
          <Kort key={d.id}>
            <section aria-labelledby={`del-${d.id}`}>
              <h2 id={`del-${d.id}`} className="text-h3">{d.rubrik}</h2>
              {d.id === 'in' && <p className="mt-1 max-w-prose text-muted">Skriv {sam ? 'avgifterna' : 'årsavgifterna'} som de är i dag. Höjningen lägger ni till efteråt.</p>}
              <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">{d.slag.flatMap((slag) => rader.filter((r) => r.slag === slag)).map(rad)}</div>
              {d.id !== 'drift' && <div className="mt-5"><Knapp variant="lank" onClick={() => egen(d.id === 'in' ? 'ovrigt_in' : 'ovrigt')}>{d.id === 'in' ? 'Lägg till något annat som kommer in' : 'Lägg till något annat som betalas ut'}</Knapp></div>}
            </section>
          </Kort>
        ))}
      </div>
      <div className="budgetfot">
        <p aria-live="polite" className="tabular-nums"><span className="text-muted">In</span> <strong>{kr(s.in)}</strong> <span className="ml-3 text-muted">Ut</span> <strong>{kr(s.ut)}</strong><span className="block">{s.in === 0 && s.ut === 0 ? 'Skriv in beloppen.' : s.over === 0 ? 'Det går jämnt ut.' : s.over > 0 ? `${kr(s.over)} över.` : `Det saknas ${kr(-s.over)}.`}</span></p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara beloppen'}</Knapp><Knapp variant="lank" onClick={() => { slang(); klar() }}>Avbryt</Knapp></div>
        <FelRad text={fel} />
      </div>
    </form>
  )
}
const Fyll = ({ onClick, children, vad }: { onClick: () => void; children: React.ReactNode; vad: string }) => (
  <button type="button" aria-label={`Använd ${vad}`} onClick={onClick} className="-my-3 inline min-h-12 rounded-knapp py-3 font-bold text-ink underline decoration-line decoration-2 underline-offset-4">{children}</button>
)

export function Utfallsform({ foreningId, budget: b, grund, sam, klar }: { foreningId: string; budget: Budget; grund: Grund; sam: boolean; klar: (text?: string) => void }) {
  const { meddela, meddelaFel } = useApp()
  const p = period(b.ar, grund.start)
  const sista = grund.idag < p.till ? grund.idag : p.till
  const nyckel = `utfall:${foreningId}:${b.ar}`
  // När året är slut börjar man om med hela årets belopp. De gamla siffrorna gällde bara en del av året.
  const helaAret = saknarHelaAret(b, grund.idag, grund.start) && !!b.utfallTill
  const borjan = useMemo(() => Object.fromEntries(b.rader.map((r) => [r.id, helaAret || b.utfall[r.id] == null ? '' : Math.round(b.utfall[r.id]).toLocaleString('sv-SE')])), [b, helaAret])
  const [utkast, setUtkast] = useState(() => hamtaUtkast<{ till: string; text: Falten }>(nyckel))
  const [till, setTill] = useState(utkast?.till ?? (helaAret ? p.till : b.utfallTill ?? foreslagenDag(grund.idag, p)))
  const [text, setText] = useState<Falten>(utkast?.text ?? borjan)
  const [firmor, setFirmor] = useState(grund.firmor)
  const [fel, setFel] = useState(''), [sparar, setSparar] = useState(false)
  const slang = useUtkast(nyckel, { till, text }, JSON.stringify(text) !== JSON.stringify(borjan))
  const fakturor = useMemo(() => summaPerSlag(grund.kostnader, firmor, p.fran, till || sista), [grund.kostnader, firmor, p.fran, till, sista])
  const medFaktura = useMemo(() => { const ids = new Set(grund.kostnader.filter((k) => k.datum >= p.fran && k.datum <= p.till).map((k) => k.leverantorId)); return firmor.filter((f) => ids.has(f.id)) }, [grund.kostnader, firmor, p])
  const ur = (r: Budgetrad) => (r.namn ? null : fakturor.per.get(r.slag) ?? null)
  const fyllbara = b.rader.filter((r) => ur(r) && Math.round(tal(text[r.id] ?? '') ?? -1) !== ur(r)!.belopp)

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!till || till < p.fran || till > sista) { setFel(`Välj en dag mellan ${datumIhop(p.fran)} och ${datumIhop(sista)}.`); return }
    const utfall: Record<string, number> = {}
    for (const r of b.rader) {
      const n = tal(text[r.id] ?? '')
      if (n == null) continue
      if (!(n >= 0 && n <= 1e10)) { setFel(`Skriv beloppet för ${radnamn(r, sam).toLowerCase()} med siffror, till exempel 85 000.`); document.getElementById(`utfall-${r.id}`)?.focus(); return }
      utfall[r.id] = Math.round(n)
    }
    if (Object.keys(utfall).length === 0) { setFel('Skriv minst ett belopp.'); return }
    setFel(''); setSparar(true)
    try { await sparaUtfall(b, till, utfall); slang(); klar('Siffrorna är sparade.') }
    catch (err) { setFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }
  const del = (rubrik: string, rader: Budgetrad[]) => rader.length > 0 && (
    <Kort>
      <h2 className="text-h3">{rubrik}</h2>
      <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {rader.map((r) => {
          const f = ur(r)
          return (
            <div key={r.id}>
              <Falt etikett={radnamn(r, sam)}><input id={`utfall-${r.id}`} className={`${inmatning} text-right tabular-nums`} inputMode="numeric" maxLength={16} value={text[r.id] ?? ''} onChange={(e) => setText((t) => ({ ...t, [r.id]: e.target.value }))} onBlur={(e) => { const v = snyggt(e.target.value); setText((t) => ({ ...t, [r.id]: v })) }} /></Falt>
              <p className="mt-1.5 text-help text-muted">Budget {kr(r.belopp)} för hela året.{f ? ` Fakturor i Styrsam: ${kr(f.belopp)}.` : ''}</p>
            </div>
          )
        })}
      </div>
    </Kort>
  )
  return (
    <form onSubmit={spara} noValidate data-test="utfall-form">
      <Sidhuvud tillbaka={() => klar()} titel={`Så har ${arsnamn(b.ar, grund.start)} gått`} ingress="Be förvaltaren om en resultatrapport till och med en viss dag, och skriv in beloppen. Lämna tomt det ni inte har siffror på." />
      {helaAret && <p className="mb-6 max-w-prose" data-test="hela-aret">Siffrorna ni har skrivit in gäller till och med {datumIhop(b.utfallTill!)}. De ligger kvar tills ni sparar hela årets.</p>}
      {utkast && <div className="mb-6"><UtkastRad borjaOm={() => { slang(); setUtkast(null); setText(borjan) }} /></div>}
      <div className="mb-8 max-w-xs"><Falt etikett="Till och med"><input type="date" className={inmatning} required min={p.fran} max={sista} value={till} onChange={(e) => setTill(e.target.value)} /></Falt></div>
      {fyllbara.length > 0 && (
        <div className="mb-8 rounded-card border border-line bg-brass-soft px-5 py-4" data-test="fyll-fakturor">
          <p className="max-w-prose">Styrsam har fakturor som hör till {fyllbara.length === 1 ? 'en rad' : `${fyllbara.length} rader`} under perioden. Det som banken drar själv, till exempel räntor och autogiro, finns inte med där.</p>
          <div className="mt-3"><Knapp onClick={() => setText((t) => ({ ...t, ...Object.fromEntries(fyllbara.map((r) => [r.id, ur(r)!.belopp.toLocaleString('sv-SE')])) }))}>Fyll i från fakturorna</Knapp></div>
        </div>
      )}
      <div className="space-y-8">{del('Pengar in', b.rader.filter((r) => arIn(r.slag)))}{del('Pengar ut', b.rader.filter((r) => !arIn(r.slag)))}</div>
      {medFaktura.length > 0 && (
        <details className="mt-8 rounded-card border border-line bg-card px-5" data-test="leverantorsrader">
          <summary className="min-h-14 cursor-pointer py-3 font-bold">Vilken rad leverantörerna hör till</summary>
          <p className="max-w-prose text-muted">Styrsam gissar på namnet tills ni har valt. Valet sparas direkt och används också nästa år.</p>
          <ul className="mb-5 mt-4 space-y-4">
            {medFaktura.map((f) => (
              <li key={f.id}><Falt etikett={f.namn}>
                <select className={inmatning} value={slagFor(f) ?? ''} onChange={async (e) => {
                  const slag = (e.target.value || null) as Slag | null
                  try { await sattKostnadsslag(f.id, slag); setFirmor((l) => l.map((x) => (x.id === f.id ? { ...x, kostnadsslag: slag } : x))); meddela(`${f.namn} hör nu till ${slag ? SLAGNAMN[slag].toLowerCase() : 'ingen rad'}.`) }
                  catch (err) { meddelaFel(`Det sparades inte. ${felText(err)}`) }
                }}><option value="">Välj rad</option>{FAKTURASLAG.map((s) => <option key={s} value={s}>{SLAGNAMN[s]}</option>)}</select>
              </Falt></li>
            ))}
          </ul>
        </details>
      )}
      <FelRad text={fel} />
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara siffrorna'}</Knapp><Knapp variant="lank" onClick={() => { slang(); klar() }}>Avbryt</Knapp></div>
    </form>
  )
}
// Dagen siffrorna föreslås gälla till. Är året slut är det årets sista dag, annars förra månadens sista. I årets första månad blir det i dag.
function foreslagenDag(idag: string, p: { fran: string; till: string }): string {
  if (idag > p.till) return p.till
  const d = manadenFore(idag)
  return d < p.fran ? idag : d
}
