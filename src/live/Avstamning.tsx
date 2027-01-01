import { useEffect, useMemo, useRef, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Mer, Sidhuvud, Skelett, useApp, useFler } from '../ui'
import { FORKLARING, gissaForklaring, gruppnyckel, lasFil, lasUtbetalningar, type Forklaringstyp, type Kolumnval, type Lasning, type Tabell } from './bank'
import { arAvvikelse, behoverForklaring, betaldEnligtBanken, forklaraBetalningar, hamtaAvstamning, hamtaNamn, jamforBetalningar, lokalIdag, luckor, sparaAvstamning, taBortAvstamning, type Avstamning, type Avstamningsdata, type Bankrad, type Fakturanamn } from './data'
import { datumIhop as datumMedAr, felText, kr } from './text'
import { useVersion } from './nat'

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
  // Fakturan kan ha attesterats efter att kontoutdraget lästes in. Då säger raden det som är sant nu.
  if (r.utfall === 'inte_attesterad') delar.push(fa?.status === 'avvisad' ? `Betald, men ${vem} är avvisad av styrelsen.` : fa?.status === 'attesterad' ? `Betald innan ${vem} var attesterad.` : `Betald, men ${vem} är inte attesterad.`)
  if (r.utfall === 'fore_attest') delar.push(`Betald innan ${vem} var attesterad.`)
  if (r.utfall === 'dubbel') delar.push(`Samma belopp som ${vem}, som redan har en betalning. Den kan vara betald två gånger.`)
  if (r.annatBankgiro && r.paradPa === 'belopp') delar.push(`Samma belopp som ${vem}.`)
  if (r.annatBankgiro) delar.push(`Bankens text nämner bankgiro ${r.annatBankgiro}, men fakturan har ${fa?.bankgiro ?? 'ett annat'}.`)
  if (r.varnat) delar.push('Bankgirot finns på Styrsams lista över bankgiron som andra föreningar har varnat för.')
  return delar.join(' ')
}

// En faktura med samma belopp är bara en ledtråd. Styrelsen avgör om det är den.
export function ledtradText(r: Bankrad, f: Fakturanamn): string | null {
  const fa = r.utfall === 'utan_faktura' && r.fakturaId ? f[r.fakturaId] : null
  if (!fa) return null
  const lage = fa.status === 'avvisad' ? ', som styrelsen har avvisat' : fa.status === 'attesterad' ? ', som redan har en betalning' : ', som inte är attesterad'
  return `Samma belopp som fakturan från ${fa.leverantor} (nummer ${fa.nummer})${lage}. Bankens text säger inte om det är den.`
}

// Fakturor som är markerade som betalda i Styrsam men saknas i kontoutdraget för de dagarna. Betalningen kan ha en
// framtida dag i banken, så fakturan räknas först fem dagar efter både förfallodagen och dagen den markerades.
export function saknasIBanken(d: Avstamningsdata): { id: string; leverantor: string; nummer: string; belopp: number; betald: string }[] {
  const har = new Set(d.rader.filter((r) => r.fakturaId && r.utfall !== 'utan_faktura').map((r) => r.fakturaId))
  const plus = (dag: string, n: number) => new Date(Date.parse(dag + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
  return Object.entries(d.fakturor).flatMap(([id, f]) => {
    if (!f.betald || har.has(id)) return []
    const sist = plus(f.betald > f.forfaller ? f.betald : f.forfaller, 5)
    return d.avstamningar.some((a) => a.fran <= f.betald! && a.till >= sist) ? [{ id, leverantor: f.leverantor, nummer: f.nummer, belopp: f.belopp, betald: f.betald }] : []
  }).sort((a, b) => b.betald.localeCompare(a.betald))
}

export function AvstamningSida({ foreningId, foreningNamn, farSkriva }: { foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [data, setData] = useState<Avstamningsdata | null>(null)
  const [namn, setNamn] = useState<Record<string, string>>({})
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [laser, setLaser] = useState(false)
  const [forklarar, setForklarar] = useState<string | null>(null)
  const [arbetar, setArbetar] = useState('')
  const [tarBort, setTarBort] = useState<string | null>(null)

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
    // En rad med en ledtråd står för sig själv, så att ledtråden hör till rätt rad.
    for (const r of utan) { const k = r.fakturaId ? r.id : gruppnyckel(r.text); m.set(k, [...(m.get(k) ?? []), r]) }
    return [...m.entries()].map(([k, l]) => ({ k, l })).sort((a, b) => summa(b.l) - summa(a.l))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  const forklarade = rader.filter((r) => r.forklarad)
  const stammer = rader.filter((r) => !behoverForklaring(r))
  const senast = data?.avstamningar.map((a) => a.till).sort().at(-1) ?? null
  const hal = luckor(data?.avstamningar ?? [])
  // Banken visar att fakturan är betald, men ingen har markerat den i Styrsam.
  const omarkerade = data?.betalarSjalv ? rader.filter((r) => r.fakturaId && r.paradPa !== 'belopp' && (r.utfall === 'attesterad' || r.utfall === 'fore_attest') && data.fakturor[r.fakturaId]?.status === 'attesterad' && !data.fakturor[r.fakturaId]?.betald) : []
  const saknas = data?.betalarSjalv ? saknasIBanken(data) : []
  const { visas: stammerN, knapp: stammerFler } = useFler(stammer.length)
  const { visas: forklaradeN, knapp: forklaradeFler } = useFler(forklarade.length)
  const gor = async (vad: string, f: () => Promise<string>) => {
    setArbetar(vad)
    try { meddela(await f()); setVersion((v) => v + 1) } catch (e) { meddelaFel(`Det sparades inte. ${felText(e)}`) }
    setArbetar('')
  }

  if (laser) {
    return <Inlasning foreningId={foreningId} klar={(text) => { setLaser(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
  }

  const forklaring = (ids: string[], forslag: Forklaringstyp | null, kravText: boolean, forut = '') => (
    <Forklara ids={ids} forslag={forslag} kravText={kravText} forut={forut} stang={() => setForklarar(null)}
      klar={(n) => { setForklarar(null); meddela(n === 1 ? 'Förklaringen är sparad.' : `Förklaringen är sparad för ${n} utbetalningar.`); setVersion((v) => v + 1) }} fel={meddelaFel} />
  )

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Stäm av mot banken"
        ingress={`Läs in kontoutdraget från banken, så jämför Styrsam varje utbetalning från ${foreningNamn} med de attesterade fakturorna.`}
        forklaring={<>
          <p>Styrsam ser vad styrelsen har attesterat, men inte vad som faktiskt har lämnat kontot. Avstämningen stänger den luckan. Den visar betalningar som saknar attest, betalningar som gjordes innan fakturan var attesterad och belopp som kan ha betalats två gånger.</p>
          <p>Så gör du: logga in i internetbanken, öppna föreningens konto och ta ut kontohändelserna som en fil. CSV, text och Excel går bra. Välj sedan filen här.</p>
          <p>Filen läses på din egen dator. Styrsam sparar bara utbetalningarna: dag, belopp och bankens text. Insättningar och saldo lämnar aldrig datorn, och kontonummer och personnummer som Styrsam känner igen tas bort ur texten. Styrsam loggar aldrig in i banken och flyttar aldrig pengar.</p>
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

          {hal.length > 0 && (
            <Kort>
              <p className="font-bold" data-test="avst-lucka">Det saknas dagar mellan kontoutdragen</p>
              <p className="mt-1 max-w-prose text-muted">{hal.map((h) => `${datumMedAr(h.fran)} till ${datumMedAr(h.till)}`).join(' och ')} finns inte i något inläst kontoutdrag. Hände något på kontot de dagarna är det inte avstämt.</p>
            </Kort>
          )}

          {omarkerade.length > 0 && farSkriva && (
            <Kort>
              <p className="font-bold" data-test="avst-omarkerade">{omarkerade.length === 1 ? 'En faktura är betald enligt banken' : `${omarkerade.length} fakturor är betalda enligt banken`}, men inte markerad{omarkerade.length === 1 ? '' : 'e'} som betald{omarkerade.length === 1 ? '' : 'a'} i Styrsam</p>
              <ul className="mt-2 space-y-1">
                {omarkerade.slice(0, 5).map((r) => <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-6"><span className="min-w-0">{data.fakturor[r.fakturaId!].leverantor}, faktura {data.fakturor[r.fakturaId!].nummer}, betald {datumMedAr(r.datum)}</span><span className="tabular-nums">{kr(r.belopp)}</span></li>)}
              </ul>
              {omarkerade.length > 5 && <p className="mt-1 text-muted">Och {omarkerade.length - 5} till.</p>}
              <div className="utskrift-dold mt-4"><Knapp disabled={!!arbetar} onClick={() => gor('betalda', async () => { const n = await betaldEnligtBanken(omarkerade.slice(0, 500).map((r) => r.id)); return n === 1 ? 'Fakturan är markerad som betald, med dagen från banken.' : `${n} fakturor är markerade som betalda, med dagen från banken.` })}>
                {arbetar === 'betalda' ? 'Markerar' : omarkerade.length === 1 ? 'Markera den som betald' : 'Markera dem som betalda'}</Knapp></div>
            </Kort>
          )}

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
              <p className="mt-1 max-w-prose text-muted">Det mesta här är vanliga saker som inte attesteras som fakturor, till exempel bankens avgifter, räntor och skatt. Säg vad varje sak är, så försvinner den härifrån.</p>
              {farSkriva && <div className="utskrift-dold mt-1"><Knapp variant="lank" disabled={!!arbetar} onClick={() => gor('jamfor', async () => { const n = await jamforBetalningar(foreningId); return n === 0 ? 'Jämförelsen är gjord. Inget har ändrats.' : n === 1 ? 'Jämförelsen är gjord. En utbetalning fick ett nytt svar.' : `Jämförelsen är gjord. ${n} utbetalningar fick ett nytt svar.` })}>{arbetar === 'jamfor' ? 'Jämför' : 'Har ni lagt in en faktura sedan dess? Jämför igen'}</Knapp></div>}
              <ul className="ark mt-3">
                {grupper.map(({ k, l }) => (
                  <li key={k} data-test="avst-grupp" data-traff={l.length === 1 ? l[0].id : undefined}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="min-w-0"><span className="font-bold">{l[0].text || 'Ingen text från banken'}</span>{l.length > 1 ? `, ${l.length} utbetalningar` : `, ${datumMedAr(l[0].datum)}`}</p>
                      <p className="shrink-0 font-serif text-h4 font-semibold tabular-nums">{kr(summa(l))}</p>
                    </div>
                    {ledtradText(l[0], data.fakturor) && <p className="mt-1 max-w-prose" data-test="avst-ledtrad">{ledtradText(l[0], data.fakturor)}</p>}
                    {l.length > 1 && (
                      <details className="papper-oppen">
                        <summary className="inline-flex min-h-12 cursor-pointer items-center text-muted underline decoration-line decoration-2 underline-offset-4">{datumMedAr(l.at(-1)!.datum)} till {datumMedAr(l[0].datum)}, visa alla {l.length}</summary>
                        <ul className="mb-2 space-y-1">
                          {l.map((r) => <li key={r.id} data-traff={r.id} className="flex flex-wrap items-baseline justify-between gap-x-6"><span className="min-w-0">{datumMedAr(r.datum)}. {r.text || 'Ingen text från banken'}</span><span className="tabular-nums">{kr(r.belopp)}</span></li>)}
                        </ul>
                      </details>
                    )}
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
                {stammer.slice(0, stammerN).map((r) => {
                  const fa = r.fakturaId ? data.fakturor[r.fakturaId] : null
                  return (
                    <li key={r.id} data-traff={r.id}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                        <p className="min-w-0">{datumMedAr(r.datum)}. {fa ? `${fa.leverantor}, faktura ${fa.nummer}` : r.text}</p>
                        <p className="shrink-0 tabular-nums">{kr(r.belopp)}</p>
                      </div>
                      {fa && <p className="text-help text-muted">Bankens text: {r.text || 'ingen'}.{r.paradPa === 'belopp' ? ' Bara beloppet och dagen stämmer, för texten nämner inte leverantören.' : ''}</p>}
                    </li>
                  )
                })}
              </ul>
              {stammerFler}
            </details>
          )}

          {forklarade.length > 0 && (
            <details className="papper-oppen" data-test="avst-forklarade">
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Förklarade: {antalText(forklarade.length, 'en utbetalning', 'utbetalningar')}, {kr(summa(forklarade))}</summary>
              <ul className="ark mt-3">
                {forklarade.slice(0, forklaradeN).map((r) => (
                  <li key={r.id} data-traff={r.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="min-w-0">{datumMedAr(r.datum)}. {r.text || 'Ingen text från banken'}</p>
                      <p className="shrink-0 tabular-nums">{kr(r.belopp)}</p>
                    </div>
                    {arAvvikelse(r) && <p className="mt-1 max-w-prose">{avvikelseText(r, data.fakturor)}</p>}
                    <p className="mt-1 max-w-prose text-muted">{r.forklaringTyp ? FORKLARING[r.forklaringTyp] : ''}{r.forklaring ? `. ${r.forklaring}` : ''}. Förklarat av {r.forklaradAv ? namn[r.forklaradAv] ?? 'en ledamot' : 'en ledamot'} {datumMedAr(r.forklarad!)}.</p>
                    {farSkriva && (forklarar === r.id
                      ? forklaring([r.id], r.forklaringTyp, arAvvikelse(r), r.forklaring ?? '')
                      : <div className="utskrift-dold"><Knapp variant="lank" onClick={() => setForklarar(r.id)}>Ändra förklaringen<span className="sr-only">: {r.text}, {kr(r.belopp)}</span></Knapp></div>)}
                  </li>
                ))}
              </ul>
              {forklaradeFler}
            </details>
          )}

          {saknas.length > 0 && (
            <section aria-labelledby="avst-saknas" data-test="avst-saknas">
              <h2 id="avst-saknas" className="text-h3">Markerade som betalda, men saknas i banken: {antalText(saknas.length, 'en faktura', 'fakturor')}</h2>
              <p className="mt-1 max-w-prose text-muted">Kontoutdraget täcker dagen då {saknas.length === 1 ? 'fakturan' : 'fakturorna'} markerades som betald{saknas.length === 1 ? '' : 'a'}, men ingen utbetalning passar. Kontrollera att betalningen gick iväg, och från rätt konto.</p>
              <ul className="ark mt-3">
                {saknas.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <p className="min-w-0">{s.leverantor}, faktura {s.nummer}. Markerad som betald {datumMedAr(s.betald)}.</p>
                    <p className="shrink-0 tabular-nums">{kr(s.belopp)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.avstamningar.length > 0 && (
            <section aria-labelledby="avst-filer">
              <h2 id="avst-filer" className="text-h3">Inlästa kontoutdrag</h2>
              <ul className="ark mt-3">
                {data.avstamningar.map((a) => (
                  <li key={a.id} data-test="avst-fil">
                    <p><span className="font-bold">{datumMedAr(a.fran)} till {datumMedAr(a.till)}.</span> {antalText(a.antal, 'En utbetalning', 'utbetalningar')}, {kr(a.summa)}{a.nya < a.antal ? `. ${a.antal - a.nya === 1 ? 'En av dem fanns redan inläst' : `${a.antal - a.nya} av dem fanns redan inlästa`}` : ''}.</p>
                    <p className="text-muted">Inläst {datumMedAr(a.skapad)} av {a.skapadAv ? namn[a.skapadAv] ?? 'en ledamot' : 'en ledamot'}.</p>
                    {farSkriva && (tarBort === a.id ? <TaBort a={a} data={data} arbetar={arbetar === a.id} stang={() => setTarBort(null)}
                      gor={() => gor(a.id, async () => { const n = await taBortAvstamning(a.id); setTarBort(null); return `Kontoutdraget är borttaget, med ${antalText(n, 'en utbetalning', 'utbetalningar')}.` })} />
                      : <Mer om={`kontoutdraget ${datumMedAr(a.fran)} till ${datumMedAr(a.till)}`}><Knapp variant="lank" onClick={() => setTarBort(a.id)}>Ta bort inläsningen</Knapp></Mer>)}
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

// Fel fil, eller fel konto. Det som försvinner sägs innan.
function TaBort({ a, data, arbetar, stang, gor }: { a: Avstamning; data: Avstamningsdata; arbetar: boolean; stang: () => void; gor: () => void }) {
  const egna = data.rader.filter((r) => r.avstamningId === a.id)
  const forklarade = egna.filter((r) => r.forklarad).length
  const overlapp = data.avstamningar.some((b) => b.id !== a.id && b.skapad > a.skapad && b.nya < b.antal && b.fran <= a.till && b.till >= a.fran)
  return (
    <div className="utskrift-dold mt-2 rounded-card border border-kontroll p-4" data-test="avst-ta-bort">
      <p className="font-bold">Ta bort kontoutdraget ur Styrsam?</p>
      <p className="mt-1 max-w-prose">{antalText(egna.length, 'En utbetalning', 'utbetalningar')} försvinner{forklarade > 0 ? `, och ${antalText(forklarade, 'en förklaring', 'förklaringar')} med ${egna.length === 1 ? 'den' : 'dem'}` : ''}. Banken påverkas inte. I loggen står det att inläsningen togs bort och av vem.</p>
      {overlapp && <p className="mt-1 max-w-prose">Ett annat inläst kontoutdrag täcker samma dagar. Läs in det igen efteråt, för de gemensamma utbetalningarna följer med det här.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Knapp variant="fara" disabled={arbetar} onClick={gor}>{arbetar ? 'Tar bort' : 'Ta bort'}</Knapp>
        <Knapp variant="lank" onClick={stang}>Behåll</Knapp>
      </div>
    </div>
  )
}

function Forklara({ ids, forslag, kravText, forut, stang, klar, fel }: { ids: string[]; forslag: Forklaringstyp | null; kravText: boolean; forut: string; stang: () => void; klar: (n: number) => void; fel: (t: string) => void }) {
  const [typ, setTyp] = useState<Forklaringstyp | null>(forslag)
  const [text, setText] = useState(forut)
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
    if (fil.size > 5 * 1024 * 1024) { setFel('Filen är större än 5 MB. Ta ut en kortare period från banken.'); return }
    const t = await fil.arrayBuffer().then((b) => lasFil(new Uint8Array(b)), () => ({ fel: 'Filen gick inte att öppna. Ligger den i ett moln, hämta ner den till datorn först.' }))
    if ('fel' in t) { setFel(t.fel); return }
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
      <Sidhuvud tillbaka={() => klar()} titel="Läs in ett kontoutdrag" ingress="Ta ut kontohändelserna som CSV, text eller Excel i internetbanken och välj filen här. Den läses på din egen dator." />
      <Kort>
        <label className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <input ref={input} type="file" accept=".csv,.txt,.tsv,.xlsx,.xls,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" onChange={(e) => valj(e.target.files)} className="peer sr-only" />
          <span className="inline-flex min-h-12 cursor-pointer items-center rounded-knapp border border-kontroll bg-card px-5 font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
            {filnamn ? 'Välj en annan fil' : 'Välj kontoutdraget'}
          </span>
          {filnamn && <span className="break-all text-muted">{filnamn}</span>}
        </label>
        <p className="mt-3 max-w-prose text-muted">Styrsam sparar bara utbetalningarna: dag, belopp och bankens text. Insättningar och saldo skickas aldrig, och kontonummer och personnummer som Styrsam känner igen tas bort ur texten.</p>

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
