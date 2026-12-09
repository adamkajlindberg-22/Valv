import { useState } from 'react'
import { anvandare, arenden, arshjul, attGora, datumText, forening, IDAG } from '../data'
import { Etikett, Ikon, Kort, Sidhuvud, useApp } from '../ui'

type Kanal = 'E-post' | 'Brev på papper' | 'Inget brev'
const kanaler: { v: Kanal; text: string }[] = [
  { v: 'E-post', text: 'Kommer måndag klockan sju. Knapparna i brevet öppnar Styrsam med BankID.' },
  { v: 'Brev på papper', text: 'Kommer med posten på tisdagen. Det som ska signeras gör du sedan i Styrsam, eller ber någon i styrelsen om hjälp.' },
  { v: 'Inget brev', text: 'Du ser samma sak under Idag när du loggar in.' },
]

// Nästa måndag räknat från demons "idag".
const nastaMandag = (() => {
  const d = new Date(IDAG)
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7))
  return d
})()

// Den som inte loggar in ska ändå veta vad som händer. Brevet är hela Styrsam på en sida.
export function Brevet() {
  const { ga, meddela } = useApp()
  const [kanal, setKanal] = useState<Kanal>('E-post')
  const kommande = arshjul.filter((h) => h.datum >= nastaMandag).sort((a, b) => +a.datum - +b.datum).slice(0, 3)
  const skott = arenden.filter((a) => a.hanterat).length

  const valj = (v: Kanal) => {
    if (v === kanal) return
    const forra = kanal
    setKanal(v)
    meddela(v === 'Inget brev' ? 'Du får inget måndagsbrev längre. Allt finns kvar under Idag.' : `Måndagsbrevet kommer nu som ${v.toLowerCase()}. Nästa kommer ${datumText(nastaMandag)}.`, () => setKanal(forra))
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('idag')} titel="Måndagsbrevet"
        ingress="Varje måndag en sida om det som behöver dig och det som Styrsam har skött. Den som inte vill logga in varje vecka behöver inte göra det." />

      <section aria-labelledby="forhand">
        <h2 id="forhand" className="text-h3">Så ser ditt brev ut {datumText(nastaMandag)}</h2>
        <article className="mt-4 rounded-[4px] border border-line bg-card px-6 py-8 shadow-sm sm:px-10">
          <p className="text-help text-muted">Från Styrsam, för {forening.namn}</p>
          <p className="mt-6 font-serif text-h4">Hej {anvandare.fornamn},</p>
          <p className="mt-3">Den här veckan behöver {attGora.length} saker dig. Resten håller Styrsam ordning på.</p>
          <ol className="mt-4 space-y-3">
            {attGora.map((a, i) => (
              <li key={a.id} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-brass/60 font-serif text-help font-semibold">{i + 1}</span>
                <span><span className="font-bold">{a.rubrik}.</span> {a.text}</span>
              </li>
            ))}
          </ol>
          <p className="mt-6"><span className="font-bold">Det här har Styrsam skött.</span> {skott} av {arenden.length} nya ärenden från medlemmarna är redan besvarade. På de andra {arenden.length - skott} finns förslag till svar som väntar på styrelsen.</p>
          <p className="mt-6 font-bold">Kommande datum</p>
          <ul className="mt-2 space-y-1">
            {kommande.map((h) => <li key={h.namn} className="flex gap-3"><span className="w-28 shrink-0 tabular-nums text-muted">{datumText(h.datum)}</span><span>{h.namn}</span></li>)}
          </ul>
          <p className="mt-8 text-muted">Frågor om brevet? Svara på det, så ringer vi upp.</p>
        </article>
      </section>

      <section aria-labelledby="kanal" className="mt-12">
        <h2 id="kanal" className="text-h3">Hur vill du få brevet?</h2>
        <fieldset className="mt-4 space-y-3">
          <legend className="sr-only">Hur vill du få brevet?</legend>
          {kanaler.map((k) => (
            <label key={k.v} className={`flex min-h-16 cursor-pointer items-start gap-4 rounded-[12px] border-2 bg-card p-5 ${kanal === k.v ? 'border-ink' : 'border-line hover:border-ink/40'}`}>
              <input type="radio" name="kanal" value={k.v} checked={kanal === k.v} onChange={() => valj(k.v)} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{k.v}</span>
                <span className="mt-1 block text-help text-muted">{k.text}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </section>

      <Kort className="mt-10">
        <p className="flex items-center gap-2 font-bold"><Ikon namn="nyckel" className="size-5 text-brass" />Brevet ber aldrig om lösenord</p>
        <p className="mt-1">Brevet ber dig aldrig skriva in lösenord eller kortuppgifter. Allt som ska signeras gör du med BankID inne i Styrsam. Ett brev som ber om något annat kommer inte från oss.</p>
      </Kort>
      <div className="mt-4"><Etikett>I prototypen skickas inga brev.</Etikett></div>
    </div>
  )
}
