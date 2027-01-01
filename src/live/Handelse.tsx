import { useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Markning, Sidhuvud, Skelett, useApp, Mer } from '../ui'
import { hamtaForeningsuppgifter, hamtaHandelseuppgifter, hamtaKontakter, hamtaStyrelsen, sparaHandelseuppgift, taBortHandelseuppgift, type Handelseuppgift, type NyHandelseuppgift } from './data'
import { LAGEN, TYPNAMN, type Handelsetyp } from './handelse'
import { FelRad } from './FelRad'
import { dagOchTid, felText, ihop } from './text'
import { hamtaKopia, lasbarUtanNat, sparaKopia, type Kopia } from './utannat'
import { useVersion } from './nat'

const tel = (nr: string) => `tel:${nr.replace(/[^\d+]/g, '')}`
export const Ring = ({ nr, namn }: { nr: string; namn: string }) => (
  <a href={tel(nr)} className="inline-flex min-h-12 items-center gap-2 font-bold underline decoration-brass decoration-2 underline-offset-4">
    <Ikon namn="telefon" className="size-5 shrink-0 text-brass" /><span><span className="sr-only">Ring {namn}, </span>{ihop(nr)}</span>
  </a>
)

// Med kopia visas det som är sparat på enheten, utan att något hämtas.
export function HandelseSida({ foreningId, foreningNamn, farSkriva: far, kopia, tillbaka }: { foreningId: string; foreningNamn: string; farSkriva: boolean; kopia?: Kopia; tillbaka?: () => void }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [sparad, setSparad] = useState<Kopia | null>(kopia ?? null)
  const farSkriva = far && !sparad
  const [lista, setLista] = useState<Handelseuppgift[] | null>(kopia?.lista ?? null)
  const [jour, setJour] = useState<string | null | undefined>(kopia?.jour)   // undefined: hämtas, null: gick inte att hämta
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [redigerar, setRedigerar] = useState<{ rad: Handelseuppgift | null; slag: 'ring' | 'plats' } | null>(null)
  const [tarBort, setTarBort] = useState<string | null>(null)
  useEffect(() => {
    if (kopia) return
    let borta = false; setFel('')
    Promise.all([hamtaHandelseuppgifter(foreningId), hamtaForeningsuppgifter(foreningId).then((u) => u.jourTelefon ?? '', () => null)]).then(([l, j]) => { if (borta) return; setSparad(null); setLista(l); setJour(j); if (j !== null) sparaKopia({ foreningId, foreningNamn, jour: j, lista: l }) }, (e) => { const k = hamtaKopia(); if (!borta && k?.foreningId === foreningId) { setSparad(k); setLista(k.lista); setJour(k.jour) } else if (!borta) { setFel(felText(e)); setJour((j) => j ?? null) } })
    return () => { borta = true }
  }, [foreningId, foreningNamn, version, kopia])
  // Styrelsens egna nummer visas här men sparas inte på enheten och följer inte med på pappret som sätts upp.
  const [kollegor, setKollegor] = useState<{ id: string; namn: string; telefon: string }[]>([])
  useEffect(() => {
    if (kopia) return
    let borta = false
    Promise.all([hamtaStyrelsen(foreningId), hamtaKontakter(foreningId)]).then(([sty, k]) => {
      const lista = sty.filter((l, i, a) => l.roll !== 'revisor' && a.findIndex((x) => x.personId === l.personId) === i)
        .map((l) => ({ id: l.personId, namn: l.namn, telefon: k.find((x) => x.personId === l.personId)?.telefon ?? '' })).filter((l) => l.telefon)
      if (!borta) setKollegor(lista)
    }, () => { /* sidan fungerar utan dem */ })
    return () => { borta = true }
  }, [foreningId, kopia])
  if (redigerar) return <UppgiftForm foreningId={foreningId} rad={redigerar.rad} slag={redigerar.slag} klar={(t) => { setRedigerar(null); if (t) { meddela(t); setVersion((v) => v + 1) } }} />
  const bort = async (h: Handelseuppgift) => {
    try { await taBortHandelseuppgift(foreningId, h.id); meddela(`${h.rubrik} är borttaget.`); setTarBort(null); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Det togs inte bort. ${felText(e)}`) }
  }
  const rad = (h: Handelseuppgift) => (
    <li key={h.id} data-traff={h.id} data-test="handelse-rad">
      <p className="font-bold">{h.rubrik}</p>
      <p className="text-muted">{TYPNAMN[h.typ]}</p>
      {h.telefon && <Ring nr={h.telefon} namn={h.rubrik} />}
      {h.text && <p className="mt-1 max-w-prose whitespace-pre-line">{h.text}</p>}
      {h.forBoende && <p className="utskrift-dold mt-2"><Markning ton="mässing">Syns för de boende</Markning></p>}
      {farSkriva && (tarBort === h.id ? (
        <div className="utskrift-dold mt-3 flex flex-wrap items-center gap-x-6 gap-y-2"><span className="font-bold">Ta bort uppgiften?</span><Knapp onClick={() => bort(h)}>Ja, ta bort</Knapp><Knapp variant="lank" onClick={() => setTarBort(null)}>Avbryt</Knapp></div>
      ) : (
        <div className="utskrift-dold"><Mer om={h.rubrik}>
          <Knapp variant="lank" onClick={() => setRedigerar({ rad: h, slag: h.slag })}>Ändra<span className="sr-only"> {h.rubrik}</span></Knapp>
          <Knapp variant="lank" onClick={() => setTarBort(h.id)}>Ta bort<span className="sr-only"> {h.rubrik}</span></Knapp>
        </Mer></div>
      ))}
    </li>
  )
  const del = (slag: 'ring' | 'plats', id: string, rubrik: string, tomt: string, knapp: string) => {
    const l = (lista ?? []).filter((h) => h.slag === slag)
    return (
      <section aria-labelledby={id}>
        <h2 id={id} className="text-h3">{rubrik}</h2>
        {l.length > 0 ? <ul className="ark mt-3">{l.map(rad)}</ul> : <p className="mt-2 max-w-prose text-muted">{tomt}</p>}
        {farSkriva && <div className="utskrift-dold mt-4"><Knapp onClick={() => setRedigerar({ rad: null, slag })}>{knapp}</Knapp></div>}
      </section>
    )
  }
  return (
    <div>
      <Sidhuvud tillbaka={tillbaka ?? (() => ga('meny'))} titel="Om något händer" ingress={`Vem man ringer i ${foreningNamn}, vad man gör först och var saker sitter i huset.`}
        forklaring={<>
          <p>Fyll i sidan en lugn dag, och skriv ut den. Sätt ett exemplar där jouren och styrelsen hittar det, för när strömmen är borta är det kanske pappret som fungerar.</p>
          <p>När du har öppnat Styrsam på din telefon sparas numren och platserna där, så att de går att läsa utan täckning, till exempel i källaren. De tas bort när du loggar ut. Var nycklarna finns sparas inte.</p>
          <p>Du väljer för varje uppgift om de boende också ska se den på sidan Från styrelsen. Var nycklarna finns visas aldrig där.</p>
          <p>Skriv aldrig portkoder, koder till nyckelskåp eller larmkoder här. Skriv i stället vem som har dem.</p>
        </>} />
      {sparad ? <p className="utskrift-dold mb-6 max-w-prose" role="status" data-test="handelse-sparad"><span className="font-bold">Du läser det som är sparat på enheten.</span> Det hämtades {dagOchTid(sparad.nar)}. Något kan ha ändrats sedan dess, och var nycklarna finns sparas inte.</p>
        : lista && lasbarUtanNat() && <p className="utskrift-dold mb-6 flex max-w-prose items-start gap-3 text-muted" data-test="handelse-utan-nat"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" />Sidan är sparad på enheten och går att läsa också utan täckning.</p>}
      <section aria-label="Ring först" className="mb-10 grid gap-4 sm:grid-cols-2">
        <div className="rounded-card border border-err/40 bg-card p-5">
          <p className="font-bold">Är någon i fara</p>
          <a href="tel:112" className="inline-flex min-h-14 items-center font-serif text-h2 font-semibold text-err underline decoration-2 underline-offset-4">Ring 112</a>
        </div>
        <div className="rounded-card border border-line bg-card p-5" data-test="handelse-jour">
          <p className="font-bold">Akut i huset, dygnet runt</p>
          {jour ? <a href={tel(jour)} className="inline-flex min-h-14 items-center font-serif text-h3 font-semibold underline decoration-brass decoration-2 underline-offset-4">{ihop(jour)}</a>
            : jour === undefined ? <p className="mt-1 text-muted">Numret hämtas.</p>
            : jour === null ? <p className="mt-1 text-muted">Numret gick inte att hämta just nu.</p>
            : <><p className="mt-1 text-muted">Jourens nummer är inte inlagt.</p>{farSkriva && <Knapp variant="lank" onClick={() => ga('foreningen')}>Skriv in det under Föreningen</Knapp>}</>}
        </div>
      </section>
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!lista && !fel && <Skelett rader={4} />}
      <section aria-labelledby="hand-lagen">
        <h2 id="hand-lagen" className="text-h3">Vad har hänt?</h2>
        <div className="ark mt-3 divide-y divide-line">
          {LAGEN.map((x) => {
            const ring = (lista ?? []).filter((h) => h.slag === 'ring' && x.typer.includes(h.typ))
            const plats = (lista ?? []).filter((h) => h.slag === 'plats' && x.typer.includes(h.typ))
            return (
              <details key={x.id} className="egen grupp-lage" data-test={`lage-${x.id}`}>
                <summary className="flex min-h-[4.25rem] cursor-pointer list-none items-center gap-4 px-4 py-3 font-serif text-h4 font-semibold hover:bg-bg/60 sm:px-6">
                  <Ikon namn={x.ikon} className="size-7 shrink-0 text-brass" /><span className="flex-1">{x.rubrik}</span><Ikon namn="pil" className="lage-pil size-5 shrink-0 text-muted" />
                </summary>
                <div className="px-4 pb-6 sm:px-6">
                  {x.ring && <a href={`tel:${x.ring.tel}`} className="inline-flex min-h-12 items-center font-bold text-err underline decoration-2 underline-offset-4">{x.ring.namn}</a>}
                  <ol className="mt-2 max-w-prose list-decimal space-y-2 pl-6 marker:font-bold">{x.steg.map((s) => <li key={s}>{s}</li>)}</ol>
                  {(x.jour && jour || ring.length > 0 || plats.length > 0) && (
                    <dl className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                      {x.jour && jour && <div><dt className="font-bold">Jouren</dt><dd><Ring nr={jour} namn="jouren" /></dd></div>}
                      {ring.map((h) => <div key={h.id}><dt className="font-bold">{h.rubrik}</dt><dd><Ring nr={h.telefon!} namn={h.rubrik} />{h.text && <span className="block">{h.text}</span>}</dd></div>)}
                      {plats.map((h) => <div key={h.id}><dt className="font-bold">{h.rubrik}</dt><dd>{h.text}</dd></div>)}
                    </dl>
                  )}
                  {x.sida && farSkriva && <div className="utskrift-dold mt-4"><Knapp onClick={() => ga(x.sida!.till)}>{x.sida.knapp}</Knapp></div>}
                </div>
              </details>
            )
          })}
        </div>
      </section>
      {lista && (
        <div className="mt-10 space-y-10">
          {del('ring', 'hand-ring', 'Vi ringer', farSkriva ? 'Lägg in hissfirman, elektrikern, låsfirman och försäkringsbolaget. Numren syns då också vid rätt händelse ovanför.' : 'Styrelsen har inte lagt in några nummer än.', 'Lägg till ett nummer')}
          {!sparad && kollegor.length > 0 && (
            <section aria-labelledby="hand-styrelsen" className="utskrift-dold" data-test="handelse-styrelsen">
              <h2 id="hand-styrelsen" className="text-h3">Styrelsen</h2>
              <ul className="ark mt-3">{kollegor.map((l) => <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-6"><span className="font-bold">{l.namn}</span><Ring nr={l.telefon} namn={l.namn} /></li>)}</ul>
              <p className="mt-2 text-help text-muted">Styrelsens egna nummer följer inte med när sidan skrivs ut.</p>
            </section>
          )}
          {del('plats', 'hand-plats', 'Här sitter det', farSkriva ? 'Lägg in var huvudkranen för vattnet, elcentralen och brandsläckarna sitter.' : 'Styrelsen har inte lagt in några platser än.', 'Lägg till en plats')}
          {!sparad && <div className="utskrift-dold"><Knapp ikon="dokument" onClick={() => {
            // Alla händelser fälls ut på pappret, och fälls ihop igen efteråt.
            const d = [...document.querySelectorAll<HTMLDetailsElement>('.grupp-lage')].filter((x) => !x.open)
            d.forEach((x) => { x.open = true }); window.print(); d.forEach((x) => { x.open = false })
          }}>Skriv ut och sätt upp</Knapp></div>}
        </div>
      )}
    </div>
  )
}

const FORSLAG_PLATS: Partial<Record<Handelsetyp, string>> = { vatten: 'Huvudkranen för vattnet', el: 'Elcentralen', brand: 'Brandsläckarna', nycklar: 'Nycklarna' }
function UppgiftForm({ foreningId, rad, slag, klar }: { foreningId: string; rad: Handelseuppgift | null; slag: 'ring' | 'plats'; klar: (text?: string) => void }) {
  const ring = slag === 'ring'
  const [typ, setTyp] = useState<Handelsetyp>(rad?.typ ?? (ring ? 'hiss' : 'vatten'))
  const [rubrik, setRubrik] = useState(rad?.rubrik ?? (ring ? '' : FORSLAG_PLATS.vatten!))
  const [telefon, setTelefon] = useState(rad?.telefon ?? '')
  const [text, setText] = useState(rad?.text ?? '')
  const [boende, setBoende] = useState(rad?.forBoende ?? false)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const byt = (t: Handelsetyp) => { if (!ring && (!rubrik.trim() || rubrik === FORSLAG_PLATS[typ])) setRubrik(FORSLAG_PLATS[t] ?? ''); setTyp(t); if (t === 'nycklar') setBoende(false) }
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rubrik.trim()) { setFel(ring ? 'Skriv vem man ringer, till exempel hissfirmans namn.' : 'Skriv vad som sitter där, till exempel Huvudkranen för vattnet.'); return }
    if (ring && !/^[\d +()-]{3,20}$/.test(telefon.trim())) { setFel('Skriv telefonnumret med bara siffror, mellanslag och bindestreck.'); return }
    if (!ring && !text.trim()) { setFel('Beskriv var det sitter, så att någon som aldrig har varit i huset hittar.'); return }
    setFel(''); setSparar(true)
    const d: NyHandelseuppgift = { slag, typ, rubrik: rubrik.trim(), telefon: ring ? telefon.trim() : null, text: text.trim() || null, forBoende: boende && typ !== 'nycklar' }
    try { await sparaHandelseuppgift(foreningId, rad?.id ?? null, d); klar(`${d.rubrik} är ${rad ? 'ändrat' : 'sparat'}.`) }
    catch (err) { setFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }
  const typer = (Object.keys(TYPNAMN) as Handelsetyp[]).filter((t) => (ring ? t !== 'nycklar' : !['forsakring', 'sanering', 'skadedjur'].includes(t)))
  return (
    <form onSubmit={spara} noValidate data-test="handelse-form">
      <Sidhuvud tillbaka={() => klar()} titel={rad ? 'Ändra uppgiften' : ring ? 'Lägg till ett nummer' : 'Lägg till en plats'} ingress={ring ? 'Ett nummer som någon kan behöva ringa mitt i natten.' : 'Beskriv så att en jourmontör som aldrig har varit i huset hittar.'} />
      <Kort>
        <div className="space-y-5">
          <Falt etikett="Vad det gäller">
            <select className={inmatning} value={typ} onChange={(e) => byt(e.target.value as Handelsetyp)}>{typer.map((t) => <option key={t} value={t}>{TYPNAMN[t]}</option>)}</select>
          </Falt>
          <Falt etikett={ring ? 'Vem man ringer' : 'Vad som sitter där'}><input className={inmatning} required maxLength={80} value={rubrik} onChange={(e) => setRubrik(e.target.value)} /></Falt>
          {ring && <Falt etikett="Telefon"><input type="tel" className={inmatning} required pattern="[0-9 +\(\)\-]{3,20}" maxLength={20} value={telefon} onChange={(e) => setTelefon(e.target.value)} /></Falt>}
          <Falt etikett={ring ? 'Bra att veta, om du vill' : 'Var det sitter'} hjalp={ring ? 'Till exempel avtalsnumret eller när de svarar.' : 'Till exempel: I källaren under trapphus B, bakom den grå dörren. Skriv inga koder.'}>
            <textarea rows={3} className={inmatning} required={!ring} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} />
          </Falt>
          {typ === 'nycklar' ? <p className="text-muted">Var nycklarna finns visas aldrig för de boende.</p> : (
            <label className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
              <input type="checkbox" checked={boende} onChange={(e) => setBoende(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-[var(--c-ink)]" />
              <span>Visa också för de boende<span className="block text-help text-muted">Uppgiften syns då på sidan Från styrelsen, för alla som har länken.</span></span>
            </label>
          )}
        </div>
        <FelRad text={fel} />
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : 'Spara'}</Knapp><Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp></div>
      </Kort>
    </form>
  )
}
