import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Ikon, Knapp, Logo, inmatning, useApp } from '../ui'
import { t } from '../motion'

const typer = [
  { id: 'felanmalan', namn: 'Något är trasigt', hjalp: 'Till exempel en lampa, en dörr eller tvättstugan.' },
  { id: 'fraga', namn: 'Jag har en fråga', hjalp: 'Om avgiften, renovering, andrahand eller annat.' },
  { id: 'ovrigt', namn: 'Något annat', hjalp: 'Förslag, synpunkter eller beröm.' },
]

type Fel = Partial<Record<'typ' | 'lgh' | 'namn' | 'text' | 'kontakt' | 'server', string>>
export type Inskick = { typ: string; lgh: string; namn: string; text: string; kontakt: string }
type Props = {
  foreningNamn: string
  // Jourens nummer, om föreningen har lagt in det. Annars hänvisas till anslagstavlan.
  jour?: { visas: string; tel: string } | null
  // En samfällighet har fastigheter, inte lägenheter, och oftast ingen hiss.
  samfallighet?: boolean
  // Skickar till databasen och ger ärendenumret tillbaka. Utan den är det prototypen.
  skicka?: (d: Inskick) => Promise<string>
  // Falskt när styrelsen inte kan svara via Styrsam just nu. Då lovar formuläret inget svar.
  svarar?: boolean
}

// Medlemmarnas väg in. Ingen inloggning, ett formulär, ett tydligt kvitto.
// Nås via QR-koden på anslagstavlan eller länken i varje utskick.
export function Lamna({ foreningNamn, jour, samfallighet = false, skicka: tillDatabasen, svarar = true }: Props) {
  const { ga } = useApp()
  const [typ, setTyp] = useState('')
  const [lgh, setLgh] = useState('')
  const [namn, setNamn] = useState('')
  const [text, setText] = useState('')
  const [kontakt, setKontakt] = useState('')
  const [fel, setFel] = useState<Fel>({})
  const [ref, setRef] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const [forsok, setForsok] = useState(0)
  const [skickar, setSkickar] = useState(false)

  // Efter ett misslyckat försök: fokus till det första som behöver rättas, när felen syns.
  useEffect(() => {
    if (forsok) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [forsok])

  const skicka = async (e: FormEvent) => {
    e.preventDefault()
    const nya: Fel = {}
    if (!typ) nya.typ = 'Välj vad det gäller.'
    if (!lgh.trim()) nya.lgh = samfallighet ? 'Skriv din adress eller fastighet.' : 'Skriv ditt lägenhetsnummer.'
    if (!namn.trim()) nya.namn = 'Skriv ditt namn.'
    if (!text.trim()) nya.text = 'Skriv vad du vill säga till styrelsen.'
    const k = kontakt.trim()
    if (k && (k.includes('@') ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(k) : !/^[\d\s+()-]{6,20}$/.test(k) || (k.match(/\d/g) ?? []).length < 6))
      nya.kontakt = k.includes('@') ? 'Skriv hela e-postadressen, till exempel namn@exempel.se.' : 'Skriv ett telefonnummer med siffror, eller en e-postadress.'
    setFel(nya)
    if (Object.keys(nya).length) { setForsok((n) => n + 1); return }
    if (!tillDatabasen) { setRef(Math.random().toString(16).slice(2, 8).toUpperCase().padEnd(6, '0')); return }
    setSkickar(true)
    try {
      setRef(await tillDatabasen({ typ, lgh, namn, text, kontakt }))
    } catch (err) {
      // Den som skickar ger alltid ett meddelande skrivet för människor.
      const m = err instanceof Error && err.message ? err.message.replace(/\.$/, '') : 'Meddelandet kom inte fram. Kontrollera att du är uppkopplad och försök igen'
      setFel({ server: `${m}. Det du skrev finns kvar.` })
    }
    setSkickar(false)
  }

  const felId = (k: keyof Fel) => (fel[k] ? `fel-${k}` : undefined)
  const felrad = (k: keyof Fel) => fel[k] ? <p id={`fel-${k}`} className="mt-2 flex items-center gap-2 font-bold text-err"><Ikon namn="varning" className="size-5 shrink-0" />{fel[k]}</p> : null

  return (
    <div className="min-h-dvh bg-bg">
      <div className="mx-auto max-w-xl px-5 py-8 md:py-14">
        <div className="flex items-center justify-between gap-4">
          <Logo />
          <span className="text-right font-bold">{foreningNamn}</span>
        </div>

        <AnimatePresence mode="wait">
          {ref ? (
            <motion.main key="tack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('lugn')} className="mt-10">
              <h1 ref={(el) => el?.focus()} tabIndex={-1} className="text-h2 focus:outline-none md:text-h1">Tack, {namn.trim().split(' ')[0]}</h1>
              <p className="mt-4">{svarar
                ? `Styrelsen har fått ditt meddelande. Styrelsen är ideell och svarar så snart någon har tittat på det${kontakt.trim() ? `, till ${kontakt.trim()}` : ', med brev i brevlådan'}.`
                : 'Ditt meddelande är sparat hos styrelsen. Styrelsen kan just nu inte svara härifrån, så lägg också en lapp i styrelsens brevlåda om du behöver ett svar.'}</p>
              <div className="mt-6 rounded-[12px] border border-line bg-card p-5 sm:p-6">
                <p className="text-help text-muted">Ditt ärendenummer</p>
                <p className="mt-1 font-serif text-h2 font-semibold tracking-wider">{ref}</p>
                <p className="mt-2 text-help">Spara numret om du vill fråga hur det går.</p>
              </div>
              <p className="mt-6 text-muted">Är något akut, som en vattenläcka, ring jouren dygnet runt{jour ? ` på ${jour.visas}` : '. Numret sitter på anslagstavlan'}.</p>
              {!tillDatabasen && (
                <div className="mt-8 border-t border-line pt-6">
                  <button onClick={() => ga('arenden')} className="min-h-12 font-bold underline decoration-line underline-offset-4">Visa ärendet som styrelsen ser det</button>
                  <p className="mt-1 text-help text-muted">Bara i prototypen.</p>
                </div>
              )}
            </motion.main>
          ) : (
            <motion.main key="form" exit={{ opacity: 0 }} transition={t('snabb')} className="mt-10">
              <h1 className="text-h2 md:text-h1">Skriv till styrelsen</h1>
              <p className="mt-3 text-muted">{svarar
                ? 'Styrelsen läser allt som kommer in och svarar så snart någon har tittat på det. Styrelsen arbetar ideellt.'
                : 'Styrelsen kan just nu inte svara via det här formuläret. Behöver du ett svar, lägg en lapp i styrelsens brevlåda.'}</p>

              <div className="mt-6 flex items-start gap-3 rounded-[12px] border border-err/50 bg-card p-5">
                <Ikon namn="telefon" className="mt-0.5 size-6 shrink-0 text-err" />
                <p><strong>Är det akut?</strong> {samfallighet ? 'Vid vattenläcka eller ett stopp i avloppet' : 'Vid vattenläcka, stopp i avloppet eller om någon är instängd i hissen'}: ring jouren dygnet runt{jour
                  ? <> på <a href={`tel:${jour.tel}`} className="font-bold underline underline-offset-4">{jour.visas}</a>.</>
                  : samfallighet ? '. Numret finns hos styrelsen.' : '. Numret sitter på anslagstavlan i entrén.'}</p>
              </div>

              <form ref={formRef} onSubmit={skicka} noValidate className="mt-8 space-y-7">
                <fieldset aria-describedby={felId('typ')}>
                  <legend className="mb-3 font-bold">Vad gäller det?</legend>
                  <div className="space-y-2">
                    {typer.map((ty, i) => (
                      <label key={ty.id} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border bg-card p-4 ${typ === ty.id ? 'border-ink' : 'border-kontroll'}`}>
                        <input type="radio" name="typ" value={ty.id} checked={typ === ty.id} onChange={() => setTyp(ty.id)}
                          aria-invalid={i === 0 && !!fel.typ ? true : undefined}
                          className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
                        <span>
                          <span className="block font-bold">{ty.namn}</span>
                          <span className="block text-help text-muted">{ty.hjalp}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {felrad('typ')}
                </fieldset>

                <div className="grid gap-7 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <div>
                    <label htmlFor="lgh" className="mb-2 block font-bold">{samfallighet ? 'Adress eller fastighet' : 'Lägenhet'}</label>
                    <input id="lgh" inputMode={samfallighet ? 'text' : 'numeric'} autoComplete="off" value={lgh} onChange={(e) => setLgh(e.target.value)}
                      aria-invalid={!!fel.lgh || undefined} aria-describedby={['lgh-hjalp', felId('lgh')].filter(Boolean).join(' ')} className={inmatning} />
                    <p id="lgh-hjalp" className="mt-2 text-help text-muted">{samfallighet ? 'Till exempel Björkvägen 4.' : 'Numret står på dörren.'}</p>
                    {felrad('lgh')}
                  </div>
                  <div>
                    <label htmlFor="namn" className="mb-2 block font-bold">Ditt namn</label>
                    <input id="namn" autoComplete="name" value={namn} onChange={(e) => setNamn(e.target.value)}
                      aria-invalid={!!fel.namn || undefined} aria-describedby={felId('namn')} className={inmatning} />
                    {felrad('namn')}
                  </div>
                </div>

                <div>
                  <label htmlFor="text" className="mb-2 block font-bold">Meddelande</label>
                  <p id="text-hjalp" className="mb-2 text-help text-muted">Skriv det styrelsen behöver veta för att hjälpa till. Uppgifter om hälsa eller andra personliga förhållanden behövs oftast inte.</p>
                  <textarea id="text" rows={6} value={text} onChange={(e) => setText(e.target.value)}
                    aria-invalid={!!fel.text || undefined} aria-describedby={['text-hjalp', felId('text')].filter(Boolean).join(' ')} className={inmatning} />
                  {felrad('text')}
                </div>

                <div>
                  <label htmlFor="kontakt" className="mb-2 block font-bold">Telefon eller e-post <span className="font-normal text-muted">(om du vill)</span></label>
                  <input id="kontakt" autoComplete="email" value={kontakt} onChange={(e) => setKontakt(e.target.value)}
                    aria-invalid={!!fel.kontakt || undefined} aria-describedby={['kontakt-hjalp', felId('kontakt')].filter(Boolean).join(' ')} className={inmatning} />
                  <p id="kontakt-hjalp" className="mt-2 text-help text-muted">Annars får du svar med brev i brevlådan.</p>
                  {felrad('kontakt')}
                </div>

                {fel.server && <p role="alert" className="flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel.server}</p>}
                <Knapp variant="primar" type="submit" full disabled={skickar}>{skickar ? 'Skickar' : 'Skicka till styrelsen'}</Knapp>
                <p className="text-help text-muted">Bara styrelsen läser det du skriver. Föreningen sparar meddelandet medan ärendet pågår och två år efter.</p>
              </form>
            </motion.main>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
