import { useEffect, useState } from 'react'
import { Falt, inmatning, Knapp, Kort, Sidhuvud, Skelett, useApp, Mer } from '../ui'
import { hamtaBoarea, hamtaLan, lokalIdag, sparaBoarea, sparaLan, taBortLan, type Lan, type NyttLan } from './data'
import { krTal } from './belopp'
import { omsattning, procent, summera, tal } from './lan'
import { FelRad } from './FelRad'
import { dagarText, dagarTill, datumIhop as datumMedAr, felText, kr } from './text'
import { useVersion } from './nat'

const hela = (n: number) => kr(Math.round(n))
const bindning = (l: Lan) => {
  if (!l.bundenTill) return 'Rörlig ränta.'
  const n = dagarTill(l.bundenTill)
  return n < 0 ? `Räntan var bunden till ${datumMedAr(l.bundenTill)}. Skriv in det som gäller nu.` : `Räntan är bunden till ${datumMedAr(l.bundenTill)}${n <= 400 ? `, om ${dagarText(n)}` : ''}.`
}

export function LanSida({ foreningId, foreningNamn, farSkriva, ordinarie }: { foreningId: string; foreningNamn: string; farSkriva: boolean; ordinarie: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lista, setLista] = useState<Lan[] | null>(null)
  const [boarea, setBoarea] = useState<number | null>(null)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [redigerar, setRedigerar] = useState<Lan | 'ny' | null>(null)
  const [tarBort, setTarBort] = useState<string | null>(null)
  const [arbetar, setArbetar] = useState('')
  useEffect(() => {
    let borta = false; setFel('')
    Promise.all([hamtaLan(foreningId), hamtaBoarea(foreningId)]).then(([l, b]) => { if (!borta) { setLista(l); setBoarea(b) } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])
  const bort = async (l: Lan) => {
    setArbetar(l.id)
    try { await taBortLan(foreningId, l.id); meddela(`${l.namn} är borttaget.`); setTarBort(null); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Det togs inte bort. ${felText(e)}`) }
    setArbetar('')
  }
  if (redigerar) return <LanForm foreningId={foreningId} rad={redigerar === 'ny' ? null : redigerar} klar={(t) => { setRedigerar(null); if (t) { meddela(t); setVersion((v) => v + 1) } }} />
  const s = lista ? summera(lista, boarea) : null
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Föreningens lån" ingress={`Vad ${foreningNamn} är skyldig, vad räntan kostar och när den ska bindas om.`}
        forklaring={<>
          <p>Skriv in lånen som de står i bankens lånebesked. Styrsam räknar på det ni har skrivit in och hämtar inget från banken, så ändra beloppet när ni har amorterat och räntan när den har bundits om.</p>
          <p>Tre månader innan en ränta ska bindas om påminner Styrsam på Idag. Dagen syns också under Kommande.</p>
          <p>Skulden per kvadratmeter är ett av nyckeltalen i årsredovisningen. Styrsam ger inga råd om räntor eller bindningstider. Det bestämmer styrelsen med banken.</p>
          <p>Revisorn kan läsa sidan men inte ändra den.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!lista && !fel && <Skelett rader={4} />}
      {lista && s && (
        <div className="space-y-10">
          {farSkriva && <div className="utskrift-dold"><Knapp variant="primar" onClick={() => setRedigerar('ny')}>Lägg till ett lån</Knapp></div>}
          {lista.length === 0 && (
            <Kort>
              <p className="font-bold">Inga lån är inlagda</p>
              <p className="mt-1 max-w-prose text-muted">{farSkriva ? 'Ta fram det senaste lånebeskedet från banken. För varje lån behövs beloppet, räntan och dagen då räntan ska bindas om.' : 'Här syns föreningens lån när styrelsen har lagt in dem.'}</p>
            </Kort>
          )}
          {lista.length > 0 && (
            <section aria-labelledby="lan-summa" data-test="lan-summa">
              <h2 id="lan-summa" className="sr-only">Sammanlagt</h2>
              <p className="text-muted">Sammanlagd skuld</p>
              <p className="font-serif text-[2.75rem] font-light leading-tight tabular-nums md:text-[3.5rem]">{hela(s.skuld)}</p>
              <dl className="mt-5 grid gap-x-10 gap-y-4 border-t border-line pt-5 sm:grid-cols-2">
                {s.snittranta != null && <Uppgift namn="Räntan i genomsnitt" varde={procent(s.snittranta)} />}
                {s.rantaPerAr > 0 && <Uppgift namn="Ränta på ett år, med dagens skuld och ränta" varde={hela(s.rantaPerAr)} />}
                <Uppgift namn="Om räntan på alla lån blir en procentenhet högre" varde={`${hela(s.procentenhet)} mer om året`} />
                {s.amortering > 0 && <Uppgift namn="Amortering på ett år" varde={hela(s.amortering)} />}
                {s.perKvm != null && <Uppgift namn="Skuld per kvadratmeter bostadsrätt" varde={hela(s.perKvm)} />}
              </dl>
              {s.utanRanta > 0 && <p className="mt-4 text-muted">{s.utanRanta === 1 ? 'Ett lån saknar ränta' : `${s.utanRanta} lån saknar ränta`} och är inte med i räntan.</p>}
              <Boarea boarea={boarea} far={farSkriva && ordinarie} spara={async (n) => { await sparaBoarea(foreningId, n); setBoarea(n); meddela('Ytan är sparad.') }} />
            </section>
          )}
          {lista.length > 1 && (
            <section aria-labelledby="lan-nar">
              <h2 id="lan-nar" className="text-h3">När räntan ska bindas om</h2>
              <ul className="mt-4 space-y-3" data-test="lan-ar">
                {omsattning(lista).map((o) => (
                  <li key={o.namn} className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 sm:grid-cols-[8rem_1fr_9rem]">
                    <span className="font-bold">{o.namn}</span>
                    <span className="text-right tabular-nums sm:order-3">{hela(o.belopp)}</span>
                    <span className="stapel col-span-2 mt-1.5 block h-3 self-center rounded-[2px] bg-line sm:order-2 sm:col-span-1 sm:mt-0" aria-hidden="true"><span className="block h-full rounded-[2px] bg-brass" style={{ width: `${Math.max(1.5, o.andel * 100)}%` }} /></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {lista.length > 0 && (
            <section aria-labelledby="lan-lista">
              <h2 id="lan-lista" className="text-h3">Lånen</h2>
              <ul className="ark mt-3">
                {lista.map((l) => (
                  <li key={l.id} data-traff={l.id} data-test="lan-rad">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="min-w-0"><span className="font-bold">{l.namn}</span>{l.kreditgivare ? `, ${l.kreditgivare}` : ''}</p>
                      <p className="shrink-0 font-serif text-h4 font-semibold tabular-nums">{hela(l.belopp)}</p>
                    </div>
                    <p className="mt-1">{l.ranta != null ? `${procent(l.ranta)} ränta.` : 'Ingen ränta angiven.'}{l.amortering ? ` Amorteras med ${hela(l.amortering)} om året.` : ''}</p>
                    <p className={`mt-1 ${l.bundenTill && dagarTill(l.bundenTill) <= 90 ? 'font-bold text-err' : 'text-muted'}`}>{bindning(l)}</p>
                    {l.anteckning && <p className="mt-1 max-w-prose">{l.anteckning}</p>}
                    {farSkriva && (tarBort === l.id ? (
                      <div className="utskrift-dold mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                        <span className="font-bold">Ta bort lånet ur Styrsam?</span>
                        <Knapp disabled={arbetar === l.id} onClick={() => bort(l)}>Ja, ta bort</Knapp>
                        <Knapp variant="lank" onClick={() => setTarBort(null)}>Avbryt</Knapp>
                      </div>
                    ) : (
                      <div className="utskrift-dold mt-1"><Mer om={l.namn}>
                        <Knapp variant="lank" onClick={() => setRedigerar(l)}>Ändra<span className="sr-only"> {l.namn}</span></Knapp>
                        <Knapp variant="lank" onClick={() => setTarBort(l.id)}>Ta bort<span className="sr-only"> {l.namn}</span></Knapp>
                      </Mer></div>
                    ))}
                  </li>
                ))}
              </ul>
              <div className="utskrift-dold mt-6 flex flex-wrap items-center gap-x-6 gap-y-2"><Knapp onClick={() => ga('budget')}>Prova en högre ränta i budgeten</Knapp><Knapp variant="lank" onClick={() => window.print()}>Skriv ut</Knapp></div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

const Uppgift = ({ namn, varde }: { namn: string; varde: string }) => (
  <div><dt className="text-muted">{namn}</dt><dd className="mt-0.5 font-serif text-h4 font-semibold tabular-nums">{varde}</dd></div>
)

function Boarea({ boarea, far, spara }: { boarea: number | null; far: boolean; spara: (n: number | null) => Promise<void> }) {
  const [oppen, setOppen] = useState(false)
  const [text, setText] = useState('')
  const [fel, setFel] = useState('')
  if (!far) return null
  if (!oppen) return <div className="utskrift-dold mt-3"><Knapp variant="lank" onClick={() => { setText(boarea != null ? String(boarea).replace('.', ',') : ''); setFel(''); setOppen(true) }}>{boarea != null ? `Ändra ytan, ${boarea.toLocaleString('sv-SE')} kvadratmeter` : 'Skriv in ytan, så räknas skulden per kvadratmeter ut'}</Knapp></div>
  return (
    <form noValidate className="utskrift-dold mt-5 max-w-md" onSubmit={async (e) => {
      e.preventDefault()
      const n = krTal(text)
      if (n != null && !(n >= 10 && n <= 1000000)) { setFel('Skriv ytan i kvadratmeter, bara siffror.'); return }
      try { await spara(n); setOppen(false) } catch (err) { setFel(`Det sparades inte. ${felText(err)}`) }
    }}>
      <Falt etikett="Yta upplåten med bostadsrätt, i kvadratmeter" hjalp="Den står i årsredovisningen, ofta bland nyckeltalen eller under Fastigheten."><input className={inmatning} inputMode="decimal" maxLength={12} value={text} onChange={(e) => setText(e.target.value)} /></Falt>
      <FelRad text={fel} />
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp type="submit">Spara ytan</Knapp><Knapp variant="lank" onClick={() => setOppen(false)}>Avbryt</Knapp></div>
    </form>
  )
}

function LanForm({ foreningId, rad, klar }: { foreningId: string; rad: Lan | null; klar: (text?: string) => void }) {
  const visat = (n: number | null | undefined) => (n == null ? '' : n.toLocaleString('sv-SE', { maximumFractionDigits: 3 }))
  const [namn, setNamn] = useState(rad?.namn ?? '')
  const [bank, setBank] = useState(rad?.kreditgivare ?? '')
  const [belopp, setBelopp] = useState(visat(rad?.belopp))
  const [ranta, setRanta] = useState(visat(rad?.ranta))
  const [rorlig, setRorlig] = useState(rad ? !rad.bundenTill : false)
  const [bunden, setBunden] = useState(rad?.bundenTill ?? '')
  const [amortering, setAmortering] = useState(visat(rad?.amortering))
  const [anteckning, setAnteckning] = useState(rad?.anteckning ?? '')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const b = krTal(belopp), r = tal(ranta), a = krTal(amortering)
    if (!namn.trim()) { setFel('Skriv vad lånet kallas, till exempel lånenumrets sista siffror.'); return }
    if (b == null || !(b > 0 && b <= 1e11)) { setFel('Skriv hur mycket som är kvar av lånet, i kronor.'); return }
    if (r != null && !(r >= 0 && r <= 30)) { setFel('Skriv räntan i procent, till exempel 2,85.'); return }
    if (!rorlig && !bunden) { setFel('Välj dagen räntan är bunden till, eller kryssa i att räntan är rörlig.'); return }
    if (!rorlig && !rad && bunden < lokalIdag()) { setFel('Dagen har passerat. Välj dagen som gäller nu.'); return }
    if (a != null && !(a >= 0 && a <= 1e11)) { setFel('Skriv amorteringen i kronor per år.'); return }
    setFel(''); setSparar(true)
    const d: NyttLan = { namn, kreditgivare: bank.trim() || null, belopp: Math.round(b), ranta: r, bundenTill: rorlig ? null : bunden, amortering: a == null ? null : Math.round(a), anteckning: anteckning.trim() || null }
    try { await sparaLan(foreningId, rad?.id ?? null, d); klar(rad ? `${namn.trim()} är ändrat.` : `${namn.trim()} är sparat.`) }
    catch (err) { setFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form onSubmit={spara} noValidate data-test="lan-form">
      <Sidhuvud tillbaka={() => klar()} titel={rad ? 'Ändra lånet' : 'Lägg till ett lån'} ingress="Uppgifterna står i bankens lånebesked eller i internetbanken." />
      <Kort>
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="Vad lånet kallas" hjalp="Till exempel Taklånet."><input className={inmatning} required maxLength={80} value={namn} onChange={(e) => setNamn(e.target.value)} /></Falt>
            <Falt etikett="Bank" hjalp="Lämna tomt om du vill."><input className={inmatning} maxLength={80} value={bank} onChange={(e) => setBank(e.target.value)} /></Falt>
            <Falt etikett="Kvar av lånet, i kronor"><input className={inmatning} inputMode="numeric" required maxLength={16} value={belopp} onChange={(e) => setBelopp(e.target.value)} /></Falt>
            <Falt etikett="Ränta i procent"><input className={inmatning} inputMode="decimal" maxLength={7} value={ranta} onChange={(e) => setRanta(e.target.value)} /></Falt>
          </div>
          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={rorlig} onChange={(e) => setRorlig(e.target.checked)} className="size-6 shrink-0 accent-[var(--c-ink)]" />Räntan är rörlig
          </label>
          {!rorlig && <Falt etikett="Räntan är bunden till"><input type="date" className={inmatning} required value={bunden} onChange={(e) => setBunden(e.target.value)} /></Falt>}
          <Falt etikett="Amortering i kronor per år" hjalp="Lämna tomt om ni inte amorterar."><input className={inmatning} inputMode="numeric" maxLength={14} value={amortering} onChange={(e) => setAmortering(e.target.value)} /></Falt>
          <Falt etikett="Anteckning, om du vill" hjalp="Till exempel vem på banken ni brukar tala med."><input className={inmatning} maxLength={500} value={anteckning} onChange={(e) => setAnteckning(e.target.value)} /></Falt>
        </div>
        <FelRad text={fel} />
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : rad ? 'Spara ändringarna' : 'Spara lånet'}</Knapp>
          <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
        </div>
      </Kort>
    </form>
  )
}
