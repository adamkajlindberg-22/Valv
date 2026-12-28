import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Ikon, Knapp, LANK_SOM_KNAPP, inmatning, Stampel } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import { BOENDERUBRIK, Boendeband } from './Boendeband'
import { andraArendemejl, hamtaMittArende, skrivTillStyrelsen, type MittArende as Arende } from './data'
import { dagOchTid } from './text'

// Medlemmens sida för ett ärende. Nås med den egna länken från formuläret eller mejlet, utan inloggning.
// Visar bara det här ärendet: hur långt det har kommit och det medlemmen och styrelsen har skrivit.
// Vem i styrelsen som skrev visas aldrig, och inte heller styrelsens interna anteckningar.

const KATEGORI: Record<string, string> = { felanmalan: 'Felanmälan', fraga: 'Fråga', storning: 'Störning', ovrigt: 'Meddelande', andrahand: 'Andrahand', renovering: 'Ombyggnad', overlatelse: 'Överlåtelse' }
const tid = dagOchTid
const dag = (iso: string) => new Date(iso.length > 10 ? iso : iso + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' })
const felText = (e: unknown) => (e instanceof Error && e.message ? e.message.replace(/\.$/, '') + '.' : 'Det gick inte. Kontrollera att du är uppkopplad och försök igen.')

export function MittArende({ nyckel }: { nyckel: string }) {
  const [a, setA] = useState<Arende | null>(null)
  const [fel, setFel] = useState('')
  const hamta = useCallback(() => hamtaMittArende(nyckel).then((x) => { setA(x); setFel('') }, (e) => setFel(felText(e))), [nyckel])
  useEffect(() => { hamta() }, [hamta])
  // Den som kommer tillbaka till fliken ser det senaste utan att ladda om.
  useEffect(() => {
    const igen = () => { if (document.visibilityState === 'visible') hamta() }
    document.addEventListener('visibilitychange', igen)
    return () => document.removeEventListener('visibilitychange', igen)
  }, [hamta])
  useEffect(() => { if (a) document.title = `Ditt ärende ${a.kod} · ${a.forening}` }, [a])

  if (fel && !a) {
    return (
      <Sida forening="" titel="Länken fungerar inte">
        <p className="mt-4">{fel}</p>
        <p className="mt-4">Kontrollera att hela länken kom med, till exempel genom att öppna den direkt från mejlet. Fungerar det ändå inte kan du skriva ett nytt ärende med QR-koden på anslagstavlan, eller lägga en lapp i styrelsens brevlåda.</p>
      </Sida>
    )
  }
  if (!a) return <Sida forening=""><p className="text-muted" role="status">Hämtar ditt ärende</p></Sida>

  const styrelsenHarSkrivit = !!a.tidigtSvar || a.meddelanden.some((m) => m.fran === 'styrelsen')
  const steg = a.status === 'klart' ? 3 : a.status === 'pagar' || styrelsenHarSkrivit ? 2 : 1
  const jourTel = a.jour?.replace(/[^\d+]/g, '')

  return (
    <Sida forening={a.forening} under={`Ärende ${a.kod}. ${KATEGORI[a.kategori] ?? 'Meddelande'}`} titel={a.namn ? `Hej ${a.namn.trim().split(' ')[0]}` : 'Ditt ärende'}>
      {a.ansokan && a.ansokan.status !== 'aterkallad' ? <Ansokningslage a={a} s={a.ansokan} /> : <><p>{steg === 3
        ? `Styrelsen har markerat ärendet som klart${a.avslutad ? ` ${dag(a.avslutad)}` : ''}.`
        : steg === 2 ? 'Styrelsen arbetar med ditt ärende.'
        : 'Styrelsen har fått ditt ärende men inte svarat än. Styrelsen är ideell och svarar så snart någon har tittat på det.'}</p>

      <Steg steg={steg} skapad={a.skapad} /></>}

      <section aria-labelledby="skrivet" className="mt-10">
        <h2 id="skrivet" className="text-h3">Det som har skrivits</h2>
        <ol className="mt-4 space-y-4">
          <Inlagg fran="Du" nar={a.skapad} text={a.meddelande ?? ''} egen />
          {a.tidigtSvar && (a.tidigtSvar.via === 'telefon'
            ? <li className="text-muted">Styrelsen ringde dig{a.tidigtSvar.nar ? ` ${dag(a.tidigtSvar.nar)}` : ''}.</li>
            : <Inlagg fran={a.tidigtSvar.via === 'brev' ? 'Styrelsen, med brev' : 'Styrelsen, med e-post'} nar={a.tidigtSvar.nar} text={a.tidigtSvar.text ?? ''} />)}
          {a.meddelanden.map((m, i) => <Inlagg key={i} fran={m.fran === 'styrelsen' ? 'Styrelsen' : 'Du'} nar={m.skapad} text={m.text} egen={m.fran === 'medlem'} />)}
        </ol>
      </section>

      {a.status === 'klart'
        ? (
          <div className="mt-10 rounded-card border border-line bg-card p-5">
            <p className="font-bold">Ärendet är avslutat</p>
            <p className="mt-1">Har du något nytt att ta upp skriver du ett nytt ärende.</p>
            {a.formular && <div className="mt-4"><a href={`?formular=${a.formular}`} className={LANK_SOM_KNAPP}>Skriv ett nytt ärende</a></div>}
          </div>
        )
        : <Skriv nyckel={nyckel} klar={hamta} />}

      <Mejl nyckel={nyckel} epost={a.epost} klar={(e) => setA({ ...a, epost: e })} />

      <div className="mt-10 border-t border-line pt-6 text-help text-muted">
        <p>Är något akut, som en vattenläcka, ring jouren dygnet runt{a.jour
          ? <> på <a href={`tel:${jourTel}`} className="whitespace-nowrap font-bold text-ink underline underline-offset-4">{a.jour}</a>.</>
          : a.samfallighet ? '. Numret finns hos styrelsen.' : '. Numret sitter på anslagstavlan.'}</p>
        <p className="mt-3">Sidan visar bara ditt ärende. Den som har länken kan läsa den, så dela den inte. Styrelsen och Styrsam ber aldrig om koder, lösenord eller betalningar.</p>
        <p className="mt-3">Föreningen sparar ärendet medan det pågår och två år efter att det avslutats.</p>
      </div>
    </Sida>
  )
}

function Sida({ forening, titel, under, children }: { forening: string; titel?: string; under?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <main>
        <Boendeband forening={forening} under={under}>{titel && <h1 className={BOENDERUBRIK}>{titel}</h1>}</Boendeband>
        <div className="mx-auto max-w-xl px-5 pb-14 pt-6 md:pt-8">{children}</div>
      </main>
    </div>
  )
}


// En ansökan har sitt eget läge: den prövas, styrelsen behöver veta mer, eller så är den avgjord och beskedet lämnat.
function Ansokningslage({ a, s }: { a: Arende; s: NonNullable<Arende['ansokan']> }) {
  const klar = s.status === 'beviljad' || s.status === 'nekad'
  const vad = s.slag === 'andrahand' ? 'hyra ut i andra hand' : s.slag === 'ombyggnad' ? 'bygga om' : 'bli medlem'
  return (
    <div data-test="ansokningslage">
      {klar ? (
        <div className="kort rounded-card border border-line bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <h2 className="font-serif text-[1.75rem] font-light leading-tight">{s.status === 'beviljad' ? 'Styrelsen har sagt ja' : 'Styrelsen har sagt nej'}</h2>
            <Stampel ton={s.status === 'beviljad' ? undefined : 'varning'}>{s.status === 'beviljad' ? 'Beviljad' : 'Nekad'}</Stampel>
          </div>
          <p className="mt-3">{s.status === 'beviljad'
            ? s.slag === 'andrahand' && s.fran && s.till ? <>Du får hyra ut från {dag(s.fran)} till och med {dag(s.till)}.</> : s.slag === 'ombyggnad' ? 'Du får bygga om enligt beskedet nedan.' : 'Ansökan om medlemskap är beviljad.'
            : 'Skälet står i beskedet nedan.'}{s.beslutad && ` Beslutet togs ${dag(s.beslutad)}.`}</p>
          {s.status === 'beviljad' && s.slag !== 'medlem' && <p className="mt-2 text-muted">Läs villkoren i beskedet innan du börjar.</p>}
        </div>
      ) : (
        <>
          <p>{s.status === 'kompletteras' ? 'Styrelsen behöver veta lite mer innan den kan bestämma. Frågorna står längre ned, och du svarar här på sidan.'
            : `Styrelsen prövar din ansökan. Vänta med att ${vad === 'bli medlem' ? 'flytta in' : vad} tills du har fått beskedet.`}</p>
          <Steg steg={2} skapad={a.skapad} mitten={s.status === 'kompletteras' ? 'Väntar på ditt svar' : 'Styrelsen prövar den'} sist="Besked" />
        </>
      )}
    </div>
  )
}

function Steg({ steg, skapad, mitten = 'Styrelsen arbetar med det', sist = 'Klart' }: { steg: number; skapad: string; mitten?: string; sist?: string }) {
  const d = new Date(skapad), iAr = d.getFullYear() === new Date().getFullYear()   // året behövs bara när det är ett annat
  const nar = d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', ...(iAr ? {} : { year: 'numeric' }) }).replace('.', '').replace(' ', '\u00a0')
  const namn = [`Skickat ${nar}`, mitten, sist]
  return (
    <ol className="mt-8 grid grid-cols-3 gap-2" aria-label="Hur långt ärendet har kommit">
      {namn.map((n, i) => {
        const gjort = i + 1 <= steg
        return (
          <li key={n} aria-current={i + 1 === steg ? 'step' : undefined} className="flex flex-col gap-2">
            <span aria-hidden className={`h-1.5 rounded-full ${gjort ? 'bg-ink' : 'bg-line'}`} />
            <span className={`text-help ${gjort ? 'font-bold' : 'text-muted'}`}>{n}{!gjort && <span className="sr-only">, inte än</span>}</span>
          </li>
        )
      })}
    </ol>
  )
}

function Inlagg({ fran, nar, text, egen }: { fran: string; nar: string | null; text: string; egen?: boolean }) {
  return (
    <li className={`rounded-card border p-4 ${egen ? 'border-line bg-bg' : 'border-ink bg-card'}`}>
      <p className="text-help"><span className="font-bold">{fran}</span>{nar && <span className="text-muted">, {tid(nar)}</span>}</p>
      <p className="mt-2 whitespace-pre-line break-words">{text}</p>
    </li>
  )
}

function Skriv({ nyckel, klar }: { nyckel: string; klar: () => Promise<void> }) {
  const [text, setText] = useState(() => hamtaUtkast<{ text: string }>(`mitt:${nyckel}`)?.text ?? '')
  const slang = useUtkast(`mitt:${nyckel}`, { text }, text.trim() !== '')
  const [fel, setFel] = useState('')
  const [status, setStatus] = useState('')
  const [skickar, setSkickar] = useState(false)
  const falt = useRef<HTMLTextAreaElement>(null)
  const skicka = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) { setFel('Skriv något till styrelsen först.'); falt.current?.focus(); return }
    setFel(''); setSkickar(true)
    try {
      await skrivTillStyrelsen(nyckel, text)
      slang(); setText(''); setStatus('Skickat till styrelsen.')
      await klar()
    } catch (err) { setFel(`${felText(err)} Det du skrev finns kvar.`) }
    setSkickar(false)
  }
  return (
    <form onSubmit={skicka} noValidate className="mt-10">
      <label htmlFor="skriv" className="mb-2 block font-bold">Skriv till styrelsen</label>
      <p id="skriv-hjalp" className="mb-2 text-help text-muted">Till exempel om något har hänt igen, eller om du har en fråga om svaret.</p>
      <textarea ref={falt} id="skriv" rows={4} required maxLength={2000} value={text} onChange={(e) => setText(e.target.value)}
        aria-invalid={!!fel || undefined} aria-describedby={`skriv-hjalp${fel ? ' skriv-fel' : ''}`} className={inmatning} />
      {fel && <p id="skriv-fel" className="mt-2 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
      <div className="mt-4"><Knapp variant="primar" type="submit" disabled={skickar}>{skickar ? 'Skickar' : 'Skicka'}</Knapp></div>
      <p aria-live="polite" className="mt-2 text-help">{status}</p>
    </form>
  )
}

function Mejl({ nyckel, epost, klar }: { nyckel: string; epost: string | null; klar: (e: string | null) => void }) {
  const [andrar, setAndrar] = useState(false)
  const [ny, setNy] = useState('')
  const [fel, setFel] = useState('')
  const [status, setStatus] = useState('')
  const spara = async (adress: string) => {
    setFel('')
    try {
      const e = await andraArendemejl(nyckel, adress)
      klar(e); setAndrar(false); setNy('')
      setStatus(e ? `Du får ett mejl till ${e} när styrelsen skriver eller avslutar ärendet.` : 'Du får inga fler mejl om ärendet.')
    } catch (err) { setFel(felText(err)) }
  }
  return (
    <section aria-labelledby="mejl" className="mt-10 rounded-card border border-line bg-card p-5">
      <h2 id="mejl" className="font-bold">Mejl om ärendet</h2>
      <p className="mt-1">{epost
        ? `Du får ett mejl till ${epost} när styrelsen skriver eller avslutar ärendet. Mejlet innehåller bara länken hit.`
        : 'Du får inga mejl om ärendet. Titta in här med länken, eller lämna din e-post så mejlar vi när styrelsen skriver.'}</p>
      {andrar || !epost ? (
        <form onSubmit={(e) => { e.preventDefault(); spara(ny) }} noValidate className="mt-4">
          <label htmlFor="mejl-adress" className="mb-2 block font-bold">E-post</label>
          <input id="mejl-adress" type="email" autoComplete="email" value={ny} onChange={(e) => setNy(e.target.value)} maxLength={200}
            aria-invalid={!!fel || undefined} aria-describedby={fel ? 'mejl-fel' : undefined} className={inmatning} />
          {fel && <p id="mejl-fel" className="mt-2 font-bold text-err">{fel}</p>}
          <div className="mt-3 flex flex-wrap gap-3">
            <Knapp type="submit">Mejla mig</Knapp>
            {andrar && <Knapp variant="lank" onClick={() => { setAndrar(false); setFel('') }}>Avbryt</Knapp>}
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-x-6">
          <Knapp variant="lank" onClick={() => setAndrar(true)}>Byt adress</Knapp>
          <Knapp variant="lank" onClick={() => spara('')}>Sluta mejla mig</Knapp>
        </div>
      )}
      <p aria-live="polite" className="mt-2 text-help">{status}</p>
    </section>
  )
}
