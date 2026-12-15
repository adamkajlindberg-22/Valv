import { useState } from 'react'
import { motion } from 'motion/react'
import { Bagar, Etikett, Falt, Ikon, Knapp, Kort, Markning, Raknare, Sidhuvud, Skelett, inmatning, useApp } from '../ui'
import { kort, lista, t, tempo } from '../motion'

const farger = [
  { namn: 'Natt', hex: '#15212B', till: 'All text, primära knappar, logotyp och kvällsbandet' },
  { namn: 'Skymning', hex: '#22364A', till: 'Himlen i kvällsbandet och på hemsidan' },
  { namn: 'Kalk', hex: '#EDEFEC', till: 'Bakgrund på alla sidor' },
  { namn: 'Papper', hex: '#FFFFFF', till: 'Kort, formulär och utskrifter' },
  { namn: 'Puts', hex: '#D8DDD8', till: 'Linjer, ramar, inaktiva fält' },
  { namn: 'Mässing', hex: '#B08D45', till: 'Logotypens S och tunna detaljer. Aldrig text' },
  { namn: 'Fönsterljus', hex: '#F2C063', till: 'Tända fönster i huset. Aldrig text' },
  { namn: 'Salvia', hex: '#3E6A55', till: 'Klart, godkänt, signerat' },
  { namn: 'Tegel', hex: '#A6402F', till: 'Varningar och fel, alltid med text' },
  { namn: 'Sekundär text', hex: '#4B5A61', till: 'Hjälptexter och etiketter' },
]

export function Designsystem() {
  const { ga, meddela } = useApp()
  const [nyckel, setNyckel] = useState(0)
  return (
    <div>
      <Sidhuvud titel="Designsystemet" tillbaka={() => ga('idag')} ingress="Färger, typsnitt, komponenter och rörelse som alla skärmar byggs av. Följer avsnitt 3 och 7 i huvuddokumentet." />

      <section className="space-y-4">
        <h2 className="text-h3">Färger</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {farger.map((f) => (
            <li key={f.namn} className="flex items-center gap-4 rounded-[12px] border border-line bg-card p-4">
              <span className="size-14 shrink-0 rounded-[12px] border border-line" style={{ background: f.hex }} />
              <span><span className="block font-bold">{f.namn} <span className="font-normal tabular-nums text-muted">{f.hex}</span></span><span className="text-help text-muted">{f.till}</span></span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12 space-y-4">
        <h2 className="text-h3">Typografi</h2>
        <Kort className="space-y-3">
          <p className="font-serif text-h1 font-semibold">Rubrik 40, Source Serif 4</p>
          <p className="font-serif text-h2 font-semibold">Rubrik 30</p>
          <p className="font-serif text-h3 font-semibold">Rubrik 24</p>
          <p className="font-serif text-h4 font-semibold">Rubrik 20</p>
          <p>Brödtext 18, Atkinson Hyperlegible. Ett typsnitt gjort för läsbarhet, där l, I och 1 aldrig kan förväxlas.</p>
          <p className="text-help text-muted">Hjälptext 16. Aldrig mindre än så.</p>
        </Kort>
      </section>

      <section className="mt-12 space-y-4">
        <h2 className="text-h3">Knappar och märken</h2>
        <Kort className="space-y-6">
          <div className="flex flex-wrap gap-3">
            <Knapp variant="primar" onClick={() => meddela('Det här är en huvudknapp. Det får bara finnas en per skärm.')}>Huvudknapp</Knapp>
            <Knapp>Vanlig knapp</Knapp>
            <Knapp variant="fara">Stoppa</Knapp>
            <Knapp variant="lank">Länk</Knapp>
          </div>
          <div className="flex flex-wrap gap-2">
            <Markning>Planerat</Markning>
            <Markning ton="klar"><Ikon namn="klar" className="size-4" />Signerat</Markning>
            <Markning ton="varning"><Ikon namn="varning" className="size-4" />Kontrollera</Markning>
            <Markning ton="mässing">Utkast från Styrsam</Markning>
          </div>
          <div className="flex flex-wrap gap-6 text-muted">
            {['idag', 'moten', 'minne', 'huset', 'ekonomi', 'medlemmar'].map((i) => (
              <span key={i} className="flex flex-col items-center gap-1"><Ikon namn={i} className="size-7 text-ink" /><span className="text-help">{i}</span></span>
            ))}
          </div>
        </Kort>
      </section>

      <section className="mt-12 space-y-4">
        <h2 className="text-h3">Formulär</h2>
        <Kort className="space-y-6">
          <Falt etikett="Föreningens organisationsnummer" hjalp="Tio siffror. Vi hämtar resten från Bolagsverket.">
            <input className={inmatning} placeholder="769600-1962" inputMode="numeric" />
          </Falt>
          <Falt etikett="Meddelande till styrelsen">
            <textarea className={`${inmatning} min-h-32`} placeholder="Skriv här" />
          </Falt>
        </Kort>
      </section>

      <section className="mt-12 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-h3">Rörelse</h2>
          <Knapp onClick={() => setNyckel((n) => n + 1)}>Spela upp igen</Knapp>
        </div>
        <Kort>
          <ul className="grid gap-3 sm:grid-cols-3">
            {(Object.keys(tempo) as (keyof typeof tempo)[]).map((k) => (
              <li key={k + nyckel} className="rounded-[12px] border border-line p-4">
                <p className="font-bold first-letter:uppercase">{k}, {tempo[k] * 1000} ms</p>
                <div className="mt-3 h-2 rounded-full bg-line">
                  <motion.div className="h-full rounded-full bg-brass" initial={{ width: 0 }} animate={{ width: '100%' }} transition={t(k, { delay: 0.3 })} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-help text-muted">Samma kurva överallt: cubic-bezier(0.2, 0, 0, 1). Inga studsar. Vid minskad rörelse visas bara mjuka toningar.</p>
        </Kort>
        <div key={nyckel} className="grid gap-4 sm:grid-cols-2">
          <Kort>
            <Etikett>Logotypen ritas upp</Etikett>
            <div className="mt-3 flex items-center gap-4"><Bagar className="size-20" rita /><span className="font-serif text-h2 font-semibold">Styrsam</span></div>
          </Kort>
          <Kort>
            <Etikett>Siffror räknar upp</Etikett>
            <p className="mt-3 font-serif text-h1 font-semibold"><Raknare varde={2310000} format={(n) => Math.round(n).toLocaleString('sv-SE') + ' kr'} /></p>
          </Kort>
          <Kort className="sm:col-span-2">
            <Etikett>Korten vaknar ett i taget</Etikett>
            <motion.ul variants={lista} initial="dold" animate="synlig" className="mt-3 grid grid-cols-3 gap-3">
              {[1, 2, 3].map((n) => <motion.li key={n} variants={kort} className="h-16 rounded-[12px] border border-line bg-bg" />)}
            </motion.ul>
          </Kort>
          <div className="sm:col-span-2"><Etikett>Laddning visas som konturer, aldrig snurrande hjul</Etikett><div className="mt-2"><Skelett /></div></div>
        </div>
      </section>
    </div>
  )
}
