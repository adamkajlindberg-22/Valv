import { useEffect, useMemo, useRef, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Sidhuvud, Skelett, useApp } from '../ui'
import { avkoda, FORKLARING, gissaForklaring, lasTabell, lasUtbetalningar, type Forklaringstyp, type Kolumnval, type Lasning, type Tabell } from './bank'
import { arAvvikelse, behoverForklaring, forklaraBetalningar, hamtaAvstamning, hamtaNamn, lokalIdag, sparaAvstamning, type Avstamning, type Bankrad, type Fakturanamn } from './data'
import { datumIhop as datumMedAr, felText, kr } from './text'

// Avstämning mot banken. Styrsam ser vad styrelsen har attesterat, men inte vad som har lämnat kontot.
// Här läser kassören in bankens kontoutdrag, och varje utbetalning jämförs med de attesterade fakturorna.
// Filen läses i webbläsaren. Bara utbetalningarna sparas: datum, belopp och bankens text.

const antalText = (n: number, en: string, flera: string) => (n === 1 ? en : `${n} ${flera}`)
const summa = (l: Bankrad[]) => Math.round(l.reduce((s, r) => s + r.belopp, 0) * 100) / 100

// Vad som sticker ut med en utbetalning, i en mening.
export function avvikelseText(r: Bankrad, f: Fakturanamn): string {
  const fa = r.fakturaId ? f[r.fakturaId] : null
  const vem = fa ? `fakturan från ${fa.leverantor} (nummer ${fa.nummer})` : 'fakturan'
  const delar: string[] = []
  if (r.utfall === 'inte_attesterad') delar.push(fa?.status === 'avvisad' ? `Betald, men ${vem} är avvisad av styrelsen.` : `Betald, men ${vem} är inte attesterad.`)
  if (r.utfall === 'fore_attest') delar.push(`Betald innan ${vem} var attesterad.`)
  if (r.utfall === 'dubbel') delar.push(`Samma belopp som ${vem}, som redan har en betalning. Den kan vara betald två gånger.`)
  if (r.annatBankgiro) delar.push(`Bankens text nämner bankgiro ${r.annatBankgiro}, men fakturan har ${fa?.bankgiro ?? 'ett annat'}.`)
  if (r.varnat) delar.push('Bankgirot finns på Styrsams lista över bankgiron som andra föreningar har varnat för.')
  return delar.join(' ')
}

// Utbetalningar utan faktura med samma text från banken förklaras tillsammans.
const nyckel = (t: string) => t.toLowerCase().replace(/[\d\-./:]+/g, ' ').replace(/\s+/g, ' ').trim() || 'utan text'

export function AvstamningSida({ foreningId, foreningNamn, farSkriva }: { foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [data, setData] = useState<{ avstamningar: Avstamning[]; rader: Bankrad[]; fakturor: Fakturanamn } | null>(null)
  const [namn, setNamn] = useState<Record<string, string>>({})
  const [fel, setFel] = useState('')
  const [version, setVersion] = useState(0)
  const [laser, setLaser] = useState(false)
  const [forklarar, setForklarar] = useState<string | null>(null)

  useEffect(() => {
    let borta = false
    hamtaAvstamning(foreningId).then(async (d) => {
      const ids = [...new Set([...d.avstamningar.map((a) => a.skapadAv), ...d.rader.map((r) => r.forklaradAv)].filter((x): x is string => !!x))]
      const n = ids.length ? await hamtaNamn(ids).catch(() => ({})) : {}
      if (!borta) { setData(d); setNamn(n); setFel('') }
    }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const rader = data?.rader ?? []
  const oforklarade = rader.filter((r) => behoverForklaring(r) && !r.forklarad)
  const avvikelser = oforklarade.filter(arAvvikelse)
  const utan = oforklarade.filter((r) => !arAvvikelse(r))
  const grupper = useMemo(() => {
    const m = new Map<string, Bankrad[]>()
    for (const r of utan) m.set(nyckel(r.text), [...(m.get(nyckel(r.text)) ?? []), r])
    return [...m.entries()].map(([k, l]) => ({ k, l })).sort((a, b) => summa(b.l) - summa(a.l))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  const forklarade = rader.filter((r) => r.forklarad)
  const stammer = rader.filter((r) => !behoverForklaring(r))
  const senast = data?.avstamningar.map((a) => a.till).sort().at(-1) ?? null

  if (laser) {
    return <Inlasning foreningId={foreningId} klar={(text) => { setLaser(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
  }

  const forklaring = (ids: string[], forslag: Forklaringstyp | null, kravText: boolean) => (
    <Forklara ids={ids} forslag={forslag} kravText={kravText} stang={() => setForklarar(null)}
      klar={(n) => { setForklarar(null); meddela(n === 1 ? 'Förklaringen är sparad.' : `Förklaringen är sparad för ${n} utbetalningar.`); setVersion((v) => v + 1) }} fel={meddelaFel} />
  )

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Stäm av mot banken"
        ingress={`Läs in kontoutdraget från banken, så jämför Styrsam varje utbetalning från ${foreningNamn} med de attesterade fakturorna.`}
        forklaring={<>
          <p>Styrsam ser vad styrelsen har attesterat, men inte vad som faktiskt har lämnat kontot. Avstämningen stänger den luckan. Den visar betalningar som saknar attest, betalningar som gjordes innan fakturan var attesterad och belopp som kan ha betalats två gånger.</p>
          <p>Så gör du: logga in i internetbanken, öppna föreningens konto och ta ut kontohändelserna som en fil. Den brukar heta CSV eller textfil. Välj sedan filen här.</p>
          <p>Filen läses på din egen dator. Styrsam sparar bara utbetalningarna: dag, belopp och bankens text. Insättningar, saldo och kontonummer lämnar aldrig datorn. Styrsam loggar aldrig in i banken och flyttar aldrig pengar.</p>
          <p>Revisorn kan läsa avstämningen men inte ändra den. Den står också i kontrollrapporten.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!data && !fel && <Skelett rader={4} />}
      {data && (
        <div className="space-y-10">
          <div className="utskrift-dold flex flex-wrap items-center gap-x-6 gap-y-3">
            {farSkriva && <Knapp variant="primar" onClick={() => setLaser(true)}>Läs in ett kontoutdrag</Knapp>}
            {senast && <p className="text-muted" data-test="avst-senast">Avstämt till och med {datumMedAr(senast)}.</p>}
          </div>

          {rader.length === 0 && (
            <Kort>
              <p className="font-bold">Inget kontoutdrag är inläst än</p>
              <p className="mt-1 max-w-prose text-muted">{farSkriva
                ? 'Börja med den senaste månaden. Det tar ett par minuter, och efteråt ser ni om varje utbetalning hör till en attesterad faktura.'
                : 'Här syns avstämningen när styrelsen har läst in ett kontoutdrag från banken.'}</p>
            </Kort>
          )}

          {avvikelser.length > 0 && (
            <section aria-labelledby="avst-avv" data-test="avst-avvikelser">
              <h2 id="avst-avv" className="text-h3">Behöver förklaras: {antalText(avvikelser.length, 'en utbetalning', 'utbetalningar')}</h2>
              <p className="mt-1 max-w-prose text-muted">{avvikelser.length === 1 ? 'Den här betalningen stämmer' : 'De här betalningarna stämmer'} inte med fakturorna i Styrsam. Ta reda på vad som har hänt och skriv en förklaring. Den syns för revisorn.</p>
              <ul className="ark mt-3">
                {avvikelser.map((r) => (
                  <li key={r.id} data-traff={r.id} data-test="avst-avvikelse">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="min-w-0 font-bold">{datumMedAr(r.datum)}. {r.text || 'Ingen text från banken'}</p>
                      <p className="shrink-0 font-serif text-h4 font-semibold tabular-nums">{kr(r.belopp)}</p>
                    </div>
                    <p className="mt-1 flex max-w-prose items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{avvikelseText(r, data.fakturor)}</p>
                    {farSkriva && (forklarar === r.id
                      ? forklaring([r.id], r.utfall === 'dubbel' ? 'faktura_utanfor' : 'annat', true)
                      : <div className="utskrift-dold mt-2"><Knapp variant="lank" onClick={() => setForklarar(r.id)}>Skriv en förklaring<span className="sr-only">: {r.text}, {kr(r.belopp)}</span></Knapp></div>)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {grupper.length > 0 && (
            <section aria-labelledby="avst-utan" data-test="avst-utan">
              <h2 id="avst-utan" className="text-h3">Utan faktura i Styrsam: {antalText(utan.length, 'en utbetalning', 'utbetalningar')}</h2>
              <p className="mt-1 max-w-prose text-muted">Det mesta här är vanliga saker som inte attesteras som fakturor, till exempel bankens avgifter, räntor och skatt. Säg vad varje sak är, så står den inte kvar nästa gång.</p>
              <ul className="ark mt-3">
                {grupper.map(({ k, l }) => (
                  <li key={k} data-test="avst-grupp">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="min-w-0"><span className="font-bold">{l[0].text || 'Ingen text från banken'}</span>{l.length > 1 ? `, ${l.length} utbetalningar` : `, ${datumMedAr(l[0].datum)}`}</p>
                      <p className="shrink-0 font-serif text-h4 font-semibold tabular-nums">{kr(summa(l))}</p>
                    </div>
                    {l.length > 1 && <p className="mt-1 text-muted">{datumMedAr(l.at(-1)!.datum)} till {datumMedAr(l[0].datum)}</p>}
                    {farSkriva && (forklarar === k
                      ? forklaring(l.map((r) => r.id), gissaForklaring(l[0].text), false)
                      : <div className="utskrift-dold mt-2"><Knapp variant="lank" onClick={() => setForklarar(k)}>Säg vad det är<span className="sr-only">: {l[0].text}</span></Knapp></div>)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {rader.length > 0 && oforklarade.length === 0 && (
            <Kort ton="klar"><p className="font-bold" data-test="avst-klart">Alla inlästa utbetalningar hör till en attesterad faktura eller har en förklaring.</p></Kort>
          )}

          {stammer.length > 0 && (
            <details className="papper-oppen" data-test="avst-stammer">
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Stämmer med en attesterad faktura: {antalText(stammer.length, 'en utbetalning', 'utbetalningar')}, {kr(summa(stammer))}</summary>
              <ul className="ark mt-3">
                {stammer.map((r) => {
                  const fa = r.fakturaId ? data.fakturor[r.fakturaId] : null
                  return (
                    <li key={r.id} data-traff={r.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="min-w-0">{datumMedAr(r.datum)}. {fa ? `${fa.leverantor}, faktura ${fa.nummer}` : r.text}</p>
                      <p className="shrink-0 tabular-nums">{kr(r.belopp)}</p>
                    </li>
                  )
                })}
              </ul>
            </details>
          )}

          {forklarade.length > 0 && (
            <details className="papper-oppen" data-test="avst-forklarade">
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Förklarade: {antalText(forklarade.length, 'en utbetalning', 'utbetalningar')}, {kr(summa(forklarade))}</summary>
              <ul className="ark mt-3">
                {forklarade.map((r) => (
                  <li key={r.id} data-traff={r.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="min-w-0">{datumMedAr(r.datum)}. {r.text || 'Ingen text från banken'}</p>
                      <p className="shrink-0 tabular-nums">{kr(r.belopp)}</p>
                    </div>
                    {arAvvikelse(r) && <p className="mt-1 max-w-prose">{avvikelseText(r, data.fakturor)}</p>}
                    <p className="mt-1 max-w-prose text-muted">{r.forklaringTyp ? FORKLARING[r.forklaringTyp] : ''}{r.forklaring ? `. ${r.forklaring}` : ''}. Förklarat av {r.forklaradAv ? namn[r.forklaradAv] ?? 'en ledamot' : 'en ledamot'} {datumMedAr(r.forklarad!)}.</p>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {data.avstamningar.length > 0 && (
            <section aria-labelledby="avst-filer">
              <h2 id="avst-filer" className="text-h3">Inlästa kontoutdrag</h2>
              <ul className="ark mt-3">
                {data.avstamningar.map((a) => (
                  <li key={a.id} data-test="avst-fil">
                    <p><span className="font-bold">{datumMedAr(a.fran)} till {datumMedAr(a.till)}.</span> {antalText(a.antal, 'En utbetalning', 'utbetalningar')}, {kr(a.summa)}{a.nya < a.antal ? `. ${a.antal - a.nya === 1 ? 'En av dem fanns redan inläst' : `${a.antal - a.nya} av dem fanns redan inlästa`}` : ''}.</p>
                    <p className="text-muted">Inläst {datumMedAr(a.skapad)} av {a.skapadAv ? namn[a.skapadAv] ?? 'en ledamot' : 'en ledamot'}.</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {rader.length > 0 && <div className="utskrift-dold"><Knapp variant="lank" onClick={() => window.print()}>Skriv ut avstämningen</Knapp></div>}
        </div>
      )}
    </div>
  )
}

function Forklara({ ids, forslag, kravText, stang, klar, fel }: { ids: string[]; forslag: Forklaringstyp | null; kravText: boolean; stang: () => void; klar: (n: number) => void; fel: (t: string) => void }) {
  const [typ, setTyp] = useState<Forklaringstyp | null>(forslag)
  const [text, setText] = useState('')
  const [brist, setBrist] = useState('')
  const [sparar, setSparar] = useState(false)
  const behoverText = kravText || typ === 'annat'
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!typ) { setBrist('Välj vad utbetalningen gäller.'); return }
    if (behoverText && text.trim().length < 3) { setBrist('Skriv en kort förklaring, så att revisorn förstår vad som har hänt.'); return }
    setBrist(''); setSparar(true)
    try { klar(await forklaraBetalningar(ids, typ, text)) }
    catch (err) { fel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form onSubmit={spara} noValidate className="utskrift-dold mt-4 rounded-card border border-kontroll p-4" data-test="avst-forklara">
      <fieldset>
        <legend className="mb-3 font-bold">Vad gäller {ids.length === 1 ? 'utbetalningen' : `de ${ids.length} utbetalningarna`}?</legend>
        <div className="space-y-2">
          {(Object.keys(FORKLARING) as Forklaringstyp[]).map((t) => (
            <label key={t} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-card border bg-card px-4 py-2 ${typ === t ? 'border-ink' : 'border-kontroll'}`}>
              <input type="radio" name={`forkl-${ids[0]}`} required checked={typ === t} onChange={() => setTyp(t)} className="size-5 shrink-0 accent-[var(--c-ink)]" />
              <span>{FORKLARING[t]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4">
        <Falt etikett={behoverText ? 'Förklaring' : 'Förklaring, om du vill'} hjalp={kravText ? 'Skriv vad som hände och vem som har kontrollerat det.' : 'Till exempel vilket avtal eller vilket lån det gäller.'}>
          <input className={inmatning} required={behoverText} minLength={behoverText ? 3 : undefined} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
        </Falt>
      </div>
      {brist && <p className="mt-4 flex items-start gap-2 font-bold text-err" role="alert"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{brist}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Knapp type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara förklaringen'}</Knapp>
        <Knapp variant="lank" onClick={stang}>Avbryt</Knapp>
      </div>
    </form>
  )
}

// Väljer filen, visar vad Styrsam hittade i den och läser in utbetalningarna.
function Inlasning({ foreningId, klar }: { foreningId: string; klar: (text?: string) => void }) {
  const { meddelaFel } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [filnamn, setFilnamn] = useState('')
  const [tabell, setTabell] = useState<Tabell | null>(null)
  const [val, setVal] = useState<Kolumnval | null>(null)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const [valjer, setValjer] = useState(false)

  const lasning: Lasning | { fel: string } | null = useMemo(() => (tabell && val ? lasUtbetalningar(tabell, val, lokalIdag()) : null), [tabell, val])
  const ok = lasning && !('fel' in lasning) ? lasning : null

  const valj = async (lista: FileList | null) => {
    const fil = lista?.[0]
    if (input.current) input.current.value = ''
    if (!fil) return
    setFel(''); setTabell(null); setVal(null); setValjer(false); setFilnamn(fil.name)
    if (/\.(xlsx?|pdf|ods|numbers)$/i.test(fil.name)) {
      setFel('Styrsam läser kontoutdrag som textfil, till exempel CSV. Välj det formatet när du tar ut filen i internetbanken.'); return
    }
    if (fil.size > 5 * 1024 * 1024) { setFel('Filen är större än 5 MB. Ta ut en kortare period från banken.'); return }
    const t = lasTabell(avkoda(new Uint8Array(await fil.arrayBuffer())))
    if (!t) { setFel('Styrsam kan inte läsa filen. Kontrollera att det är kontoutdraget från banken, sparat som CSV eller textfil.'); return }
    setTabell(t); setVal(t.val); setValjer(!t.val)
  }
  const spara = async () => {
    if (!ok) return
    setSparar(true)
    try {
      await sparaAvstamning(foreningId, ok.fran, ok.till, ok.rader)
      klar(`Kontoutdraget är inläst: ${antalText(ok.rader.length, 'en utbetalning', 'utbetalningar')} från ${datumMedAr(ok.fran)} till ${datumMedAr(ok.till)}.`)
    } catch (e) { meddelaFel(`Kontoutdraget lästes inte in. ${felText(e)}`); setSparar(false) }
  }
  const kol = (namn: 'datum' | 'belopp', v: string) => setVal((nu) => ({ datum: nu?.datum ?? -1, belopp: nu?.belopp ?? -1, text: nu?.text ?? [], [namn]: Number(v) }))

  return (
    <div data-test="avst-inlasning">
      <Sidhuvud tillbaka={() => klar()} titel="Läs in ett kontoutdrag" ingress="Ta ut kontohändelserna som fil i internetbanken och välj filen här. Den läses på din egen dator." />
      <Kort>
        <label className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <input ref={input} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" onChange={(e) => valj(e.target.files)} className="peer sr-only" />
          <span className="inline-flex min-h-12 cursor-pointer items-center rounded-knapp border border-kontroll bg-card px-5 font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
            {filnamn ? 'Välj en annan fil' : 'Välj kontoutdraget'}
          </span>
          {filnamn && <span className="break-all text-muted">{filnamn}</span>}
        </label>
        <p className="mt-3 max-w-prose text-muted">Styrsam sparar bara utbetalningarna: dag, belopp och bankens text. Insättningar, saldo och kontonummer skickas aldrig.</p>

        {fel && <p className="mt-5 flex items-start gap-2 font-bold text-err" role="alert"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}

        {tabell && valjer && (
          <div className="mt-6" data-test="avst-kolumner">
            <p className="max-w-prose font-bold">Styrsam känner inte igen kolumnerna i filen. Välj vilken som är vilken.</p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <Falt etikett="Kolumnen med datum">
                <select className={inmatning} value={val?.datum ?? -1} onChange={(e) => kol('datum', e.target.value)}>
                  <option value={-1}>Välj</option>
                  {tabell.rubriker.map((r, i) => <option key={i} value={i}>{r || `Kolumn ${i + 1}`}</option>)}
                </select>
              </Falt>
              <Falt etikett="Kolumnen med belopp" hjalp="Utbetalningar ska stå med minus.">
                <select className={inmatning} value={val?.belopp ?? -1} onChange={(e) => kol('belopp', e.target.value)}>
                  <option value={-1}>Välj</option>
                  {tabell.rubriker.map((r, i) => <option key={i} value={i}>{r || `Kolumn ${i + 1}`}</option>)}
                </select>
              </Falt>
              <Falt etikett="Kolumnen med text">
                <select className={inmatning} value={val?.text[0] ?? -1} onChange={(e) => setVal((nu) => ({ datum: nu?.datum ?? -1, belopp: nu?.belopp ?? -1, text: Number(e.target.value) >= 0 ? [Number(e.target.value)] : [] }))}>
                  <option value={-1}>Välj</option>
                  {tabell.rubriker.map((r, i) => <option key={i} value={i}>{r || `Kolumn ${i + 1}`}</option>)}
                </select>
              </Falt>
            </div>
          </div>
        )}

        {lasning && 'fel' in lasning && (!valjer || (val && val.datum >= 0 && val.belopp >= 0)) && (
          <p className="mt-5 flex items-start gap-2 font-bold text-err" role="alert"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{lasning.fel}</p>
        )}

        {ok && (
          <div className="mt-6" data-test="avst-forhand">
            <p className="max-w-prose"><span className="font-bold">Filen har {antalText(ok.rader.length, 'en utbetalning', 'utbetalningar')}</span> från {datumMedAr(ok.fran)} till {datumMedAr(ok.till)}, tillsammans <span className="font-serif text-h4 font-semibold tabular-nums">{kr(ok.summa)}</span>.</p>
            {(ok.insattningar > 0 || ok.hoppade > 0) && (
              <p className="mt-1 max-w-prose text-muted">
                {ok.insattningar > 0 ? `${antalText(ok.insattningar, 'En insättning', 'insättningar')} läses inte in. ` : ''}
                {ok.hoppade > 0 ? `${antalText(ok.hoppade, 'En rad', 'rader')} utan datum eller belopp hoppas över.` : ''}
              </p>
            )}
            <ul className="mt-4 space-y-1" aria-label="De tre största utbetalningarna i filen">
              {[...ok.rader].sort((a, b) => b.belopp - a.belopp).slice(0, 3).map((r, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-6"><span className="min-w-0">{datumMedAr(r.datum)}. {r.text || 'Ingen text'}</span><span className="tabular-nums">{kr(r.belopp)}</span></li>
              ))}
            </ul>
            <p className="mt-2 text-muted">Det här är de tre största. Stämmer de med kontot?</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Knapp variant="primar" disabled={sparar} onClick={spara}>{sparar ? 'Läser in' : 'Läs in och jämför'}</Knapp>
              {!valjer && <Knapp variant="lank" onClick={() => setValjer(true)}>Fel kolumner? Välj själv</Knapp>}
              <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
            </div>
          </div>
        )}
      </Kort>
    </div>
  )
}
