import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Ikon, Knapp, LANK_SOM_KNAPP, inmatning, useApp, DelaKnapp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import { BOENDERUBRIK, Boendeband } from '../live/Boendeband'
import { t } from '../motion'
import { DELAR, SKAL, type Del, type Formularsansokan, type Skal } from '../live/ansokan'

type Typ = { id: string; namn: string; hjalp: string }
const typer: Typ[] = [
  { id: 'felanmalan', namn: 'Något är trasigt', hjalp: 'Till exempel en lampa, en dörr eller tvättstugan.' },
  { id: 'fraga', namn: 'Jag har en fråga', hjalp: 'Om avgiften, stadgarna, parkeringen eller annat.' },
  { id: 'storning', namn: 'Något stör mig', hjalp: 'Till exempel ljud på nätterna, rök eller saker i trapphuset.' },
  { id: 'ovrigt', namn: 'Något annat', hjalp: 'Förslag, synpunkter eller beröm.' },
]
// Det som styrelsen behöver ge sitt tillstånd till. Finns bara i en bostadsrättsförening.
const ansokningar: Typ[] = [
  { id: 'andrahand', namn: 'Jag vill hyra ut i andra hand', hjalp: 'Ansök här innan någon flyttar in.' },
  { id: 'ombyggnad', namn: 'Jag vill bygga om', hjalp: 'Ansök här om väggar, badrum, el, golv och annat som behöver ett ja.' },
]
type Uppgifter = { skal: Skal | ''; motpart: string; fran: string; till: string; delar: Del[] }
const inga: Uppgifter = { skal: '', motpart: '', fran: '', till: '', delar: [] }

type Fel = Partial<Record<'typ' | 'lgh' | 'namn' | 'skal' | 'fran' | 'till' | 'text' | 'kontakt' | 'server', string>>
export type Inskick = { typ: string; lgh: string; namn: string; text: string; kontakt: string; mejla: boolean; ansokan?: Formularsansokan }
// Det formuläret får tillbaka: ärendenumret, medlemmens egen länk och om ett mejl lämnades till e-posttjänsten.
export type Kvitto = { kod: string; lank?: string | null; mejlad?: boolean }
type Props = {
  foreningNamn: string
  // Formulärets nyckel. Med den ligger det man skriver kvar i fliken om sidan laddas om.
  nyckel?: string
  // Jourens nummer, om föreningen har lagt in det. Annars hänvisas till anslagstavlan.
  jour?: { visas: string; tel: string } | null
  // En samfällighet har fastigheter, inte lägenheter, och oftast ingen hiss.
  samfallighet?: boolean
  // Skickar till databasen och ger ärendenumret tillbaka. Utan den är det prototypen.
  skicka?: (d: Inskick) => Promise<Kvitto>
  // Falskt när styrelsen inte kan svara via Styrsam just nu. Då lovar formuläret inget svar.
  svarar?: boolean
  // I visningsläget öppnas medlemmens länk inne i visningen, så att det som skickats finns kvar.
  oppnaArende?: (lank: string) => void
  // Det som redan är valt när man kommer från en genväg, till exempel andrahand.
  vill?: string
}

// Medlemmarnas väg in. Ingen inloggning, ett formulär, ett tydligt kvitto.
// Nås via QR-koden på anslagstavlan eller länken i varje utskick.
export function Lamna({ foreningNamn, nyckel = '', jour, samfallighet = false, skicka: tillDatabasen, svarar = true, oppnaArende, vill }: Props) {
  const { ga } = useApp()
  // Telefonen kan ladda om sidan när man byter till kameran eller ett sms. Då står det man skrev kvar.
  const [forra, setForra] = useState(() => (nyckel ? hamtaUtkast<{ typ: string; lgh: string; namn: string; text: string; kontakt: string; upp?: Uppgifter }>(`formular:${nyckel}`) : null))
  const [typ, setTyp] = useState(vill && ansokningar.some((x) => x.id === vill) && !samfallighet ? vill : forra?.typ ?? '')
  const [lgh, setLgh] = useState(forra?.lgh ?? '')
  const [namn, setNamn] = useState(forra?.namn ?? '')
  const [text, setText] = useState(forra?.text ?? '')
  const [kontakt, setKontakt] = useState(forra?.kontakt ?? '')
  const [upp, setUpp] = useState<Uppgifter>({ ...inga, ...forra?.upp })
  const andrahand = typ === 'andrahand', ombyggnad = typ === 'ombyggnad', soker = andrahand || ombyggnad
  const slang = useUtkast(`formular:${nyckel}`, { typ, lgh, namn, text, kontakt, upp }, nyckel !== '' && [typ, lgh, namn, text, kontakt].some((x) => x.trim() !== ''))
  const [mejla, setMejla] = useState(true)
  const [visade, setFel] = useState<Fel>({})
  const [kvitto, setKvitto] = useState<Kvitto | null>(null)
  const ref = kvitto?.kod ?? null
  const arEpost = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(kontakt.trim())
  const formRef = useRef<HTMLFormElement>(null)
  const [forsok, setForsok] = useState(0)
  const [skickar, setSkickar] = useState(false)

  // Efter ett misslyckat försök: fokus till det första som behöver rättas, när felen syns.
  useEffect(() => {
    if (forsok) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [forsok])

  // Det som fattas just nu. Raden under ett fält visas efter ett försök att skicka och försvinner så fort uppgiften stämmer.
  const kolla = () => {
    const nya: Fel = {}
    if (!typ) nya.typ = 'Välj vad det gäller.'
    if (!lgh.trim()) nya.lgh = samfallighet ? 'Skriv din adress eller fastighet.' : 'Skriv ditt lägenhetsnummer.'
    if (!namn.trim()) nya.namn = 'Skriv ditt namn.'
    if (andrahand && !upp.skal) nya.skal = 'Välj varför du vill hyra ut.'
    if (soker && !upp.fran) nya.fran = andrahand ? 'Välj från vilken dag.' : 'Välj vilken dag arbetet börjar. En ungefärlig dag går bra.'
    if (andrahand && !upp.till) nya.till = 'Välj till vilken dag.'
    else if (soker && upp.fran && upp.till && upp.till < upp.fran) nya.till = 'Slutet kan inte ligga före början.'
    if (!text.trim() && !(andrahand && upp.skal !== 'annat')) nya.text = andrahand ? 'Skriv varför du vill hyra ut.' : ombyggnad ? 'Beskriv vad du vill göra.' : 'Skriv vad du vill säga till styrelsen.'
    const k = kontakt.trim()
    if (k && (k.includes('@') ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(k) : !/^[\d\s+()-]{6,20}$/.test(k) || (k.match(/\d/g) ?? []).length < 6))
      nya.kontakt = k.includes('@') ? 'Skriv hela e-postadressen, till exempel namn@exempel.se.' : 'Skriv ett telefonnummer med siffror, eller en e-postadress.'
    return nya
  }
  const kvar = kolla()
  const fel: Fel = Object.fromEntries((Object.keys(visade) as (keyof Fel)[]).map((k) => [k, k === 'server' ? visade.server : kvar[k]]).filter(([, v]) => v))

  const skicka = async (e: FormEvent) => {
    e.preventDefault()
    const nya = kolla()
    setFel(nya)
    if (Object.keys(nya).length) { setForsok((n) => n + 1); return }
    if (!tillDatabasen) { setKvitto({ kod: Math.random().toString(16).slice(2, 8).toUpperCase().padEnd(6, '0') }); return }
    setSkickar(true)
    try {
      const svar = await tillDatabasen({ typ, lgh, namn, text, kontakt, mejla: arEpost && mejla,
        ansokan: andrahand ? { slag: 'andrahand', skal: upp.skal || null, motpart: upp.motpart.trim(), beskrivning: text.trim(), fran: upp.fran, till: upp.till }
          : ombyggnad ? { slag: 'ombyggnad', delar: upp.delar, motpart: upp.motpart.trim(), beskrivning: text.trim(), fran: upp.fran, till: upp.till } : undefined })
      slang(); setForra(null)
      setKvitto(svar)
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
      <Boendeband forening={foreningNamn}>
        {ref
          ? <h1 key="tack" ref={(el) => el?.focus()} tabIndex={-1} className={BOENDERUBRIK}>Tack, {namn.trim().split(' ')[0]}</h1>
          : <h1 key="skriv" className={BOENDERUBRIK}>Skriv till styrelsen</h1>}
      </Boendeband>
      <div className="mx-auto max-w-xl px-5 pb-14 pt-6 md:pt-8">
        <AnimatePresence mode="wait">
          {ref ? (
            <motion.main key="tack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('lugn')}>
              <p>{soker && svarar
                ? `Styrelsen har fått din ansökan och prövar den så snart den kan. Vänta med att ${andrahand ? 'hyra ut' : 'börja bygga'} tills du har fått beskedet.${kvitto?.lank ? ' Det ser du med länken nedan.' : ''}`
                : !svarar
                ? 'Ditt meddelande är sparat hos styrelsen. Styrelsen kan just nu inte svara härifrån, så lägg också en lapp i styrelsens brevlåda om du behöver ett svar.'
                : kvitto?.lank
                  ? 'Styrelsen har fått ditt meddelande. Styrelsen är ideell och svarar så snart någon har tittat på det. Svaret ser du med länken nedan.'
                  : `Styrelsen har fått ditt meddelande. Styrelsen är ideell och svarar så snart någon har tittat på det${kontakt.trim() ? `, till ${kontakt.trim()}` : ', med brev i brevlådan'}.`}</p>
              {kvitto?.lank ? <DinLank lank={kvitto.lank} kod={kvitto.kod} mejlad={!!kvitto.mejlad} epost={arEpost && mejla ? kontakt.trim() : ''} oppna={oppnaArende} /> : (
                <div className="mt-6 rounded-card border border-line bg-card p-5 sm:p-6">
                  <p className="text-help text-muted">Ditt ärendenummer</p>
                  <p className="mt-1 font-serif text-h2 font-semibold tracking-wider">{ref}</p>
                  <p className="mt-2 text-help">Spara numret om du vill fråga hur det går.</p>
                </div>
              )}
              <p className="mt-6 text-muted">Är något akut, som en vattenläcka, ring jouren dygnet runt{jour ? <> på <span className="whitespace-nowrap">{jour.visas}</span></> : '. Numret sitter på anslagstavlan'}.</p>
              {!tillDatabasen && (
                <div className="mt-8 border-t border-line pt-6">
                  <button onClick={() => ga('arenden')} className="min-h-12 font-bold underline decoration-line underline-offset-4">Visa ärendet som styrelsen ser det</button>
                  <p className="mt-1 text-help text-muted">Bara i prototypen.</p>
                </div>
              )}
            </motion.main>
          ) : (
            <motion.main key="form" exit={{ opacity: 0 }} transition={t('snabb')}>
              <p className="text-muted">{svarar
                ? 'Styrelsen läser allt som kommer in och svarar så snart någon har tittat på det. Styrelsen arbetar ideellt.'
                : 'Styrelsen kan just nu inte svara via det här formuläret. Behöver du ett svar, lägg en lapp i styrelsens brevlåda.'}</p>

              <div className="mt-6 flex items-start gap-3 rounded-card border border-err/50 bg-card p-5">
                <Ikon namn="telefon" className="mt-0.5 size-6 shrink-0 text-err" />
                <p><strong>Är det akut?</strong> {samfallighet ? 'Vid vattenläcka eller ett stopp i avloppet' : 'Vid vattenläcka, stopp i avloppet eller om någon är instängd i hissen'}: ring jouren dygnet runt{jour
                  ? <> på <a href={`tel:${jour.tel}`} className="whitespace-nowrap font-bold underline underline-offset-4">{jour.visas}</a>.</>
                  : samfallighet ? '. Numret finns hos styrelsen.' : '. Numret sitter på anslagstavlan i entrén.'}</p>
              </div>

              <form ref={formRef} onSubmit={skicka} noValidate className="mt-8 space-y-7">
                {forra && <UtkastRad borjaOm={() => { slang(); setTyp(''); setLgh(''); setNamn(''); setText(''); setKontakt(''); setUpp(inga); setFel({}); setForra(null) }} />}
                <fieldset aria-describedby={felId('typ')}>
                  <legend className="mb-3 font-bold">Vad gäller det?</legend>
                  <div className="space-y-2">
                    {(samfallighet || !tillDatabasen ? typer : [...typer.slice(0, 2), ...ansokningar, ...typer.slice(2)]).map((ty, i) => (
                      <label key={ty.id} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-card border bg-card p-4 ${typ === ty.id ? 'border-ink' : 'border-kontroll'}`}>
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
                  {typ === 'storning' && (
                    <div className="mt-4 rounded-card border border-line bg-card p-4" role="note">
                      <p>Prata gärna med grannen först, om det känns möjligt. Går ärendet vidare kan styrelsen behöva berätta för grannen vem som har hört av sig.</p>
                      <p className="mt-2">Pågår något farligt just nu, ring 112. Polisen når du på 114 14 när det inte är akut.</p>
                    </div>
                  )}
                  {soker && (
                    <div className="mt-4 rounded-card border border-line bg-card p-4" role="note">
                      <p>{andrahand
                        ? 'Du behöver styrelsens ja innan någon flyttar in. Sök i god tid, så hinner styrelsen ta upp ansökan på ett möte.'
                        : 'Vänta med arbetet tills du har fått styrelsens besked. Att måla, tapetsera eller byta vitvaror kräver oftast inget tillstånd. Fråga om du är osäker.'}</p>
                    </div>
                  )}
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

                {andrahand && (
                  <fieldset aria-describedby={felId('skal')}>
                    <legend className="mb-3 font-bold">Varför vill du hyra ut?</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(Object.keys(SKAL) as Skal[]).map((k, i) => (
                        <label key={k} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-card border bg-card px-4 py-3 ${upp.skal === k ? 'border-ink' : 'border-kontroll'}`}>
                          <input type="radio" name="skal" value={k} checked={upp.skal === k} onChange={() => setUpp({ ...upp, skal: k })} aria-invalid={i === 0 && !!fel.skal ? true : undefined} className="size-5 shrink-0 accent-[var(--c-ink)]" />
                          <span>{SKAL[k]}</span>
                        </label>
                      ))}
                    </div>
                    {felrad('skal')}
                  </fieldset>
                )}
                {ombyggnad && (
                  <fieldset>
                    <legend className="mb-1 font-bold">Vad berörs?</legend>
                    <p className="mb-3 text-help text-muted">Kryssa i allt som stämmer. Då vet styrelsen vad den behöver kolla.</p>
                    <div className="space-y-2">
                      {(Object.keys(DELAR) as Del[]).map((k) => (
                        <label key={k} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-card border bg-card p-4 ${upp.delar.includes(k) ? 'border-ink' : 'border-kontroll'}`}>
                          <input type="checkbox" checked={upp.delar.includes(k)} onChange={(e) => setUpp({ ...upp, delar: e.target.checked ? [...upp.delar, k] : upp.delar.filter((x) => x !== k) })} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
                          <span><span className="block font-bold">{DELAR[k].namn}</span><span className="block text-help text-muted">{DELAR[k].hjalp}</span></span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                {soker && (
                  <>
                    <div>
                      <label htmlFor="motpart" className="mb-2 block font-bold">{andrahand ? 'Vem ska hyra?' : 'Vem gör arbetet?'}</label>
                      <input id="motpart" autoComplete="off" maxLength={200} value={upp.motpart} onChange={(e) => setUpp({ ...upp, motpart: e.target.value })} aria-describedby="motpart-hjalp" className={inmatning} />
                      <p id="motpart-hjalp" className="mt-2 text-help text-muted">{andrahand ? 'Namnet räcker. Är det inte klart än lämnar du fältet tomt.' : 'Firmans namn, eller du själv. Är det inte klart än lämnar du fältet tomt.'}</p>
                    </div>
                    <div className="grid gap-7 sm:grid-cols-2">
                      <div>
                        <label htmlFor="fran" className="mb-2 block font-bold">{andrahand ? 'Från och med' : 'När börjar arbetet?'}</label>
                        <input id="fran" type="date" value={upp.fran} onChange={(e) => setUpp({ ...upp, fran: e.target.value })} aria-invalid={!!fel.fran || undefined} aria-describedby={felId('fran')} className={inmatning} />
                        {felrad('fran')}
                      </div>
                      <div>
                        <label htmlFor="till" className="mb-2 block font-bold">{andrahand ? 'Till och med' : <>När är det klart? <span className="font-normal text-muted">(om du vet)</span></>}</label>
                        <input id="till" type="date" value={upp.till} min={upp.fran || undefined} onChange={(e) => setUpp({ ...upp, till: e.target.value })} aria-invalid={!!fel.till || undefined} aria-describedby={felId('till')} className={inmatning} />
                        {felrad('till')}
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="text" className="mb-2 block font-bold">{ombyggnad ? 'Vad vill du göra?' : !andrahand ? 'Meddelande' : upp.skal === 'annat' ? 'Berätta varför' : <>Något mer styrelsen bör veta? <span className="font-normal text-muted">(om du vill)</span></>}</label>
                  <p id="text-hjalp" className="mb-2 text-help text-muted">{ombyggnad ? 'Rum för rum, med egna ord. En ritning går inte att bifoga här. Styrelsen säger till om den behövs.'
                    : andrahand ? 'Uppgifter om hälsa behövs inte.'
                    : 'Skriv det styrelsen behöver veta för att hjälpa till. Uppgifter om hälsa eller andra personliga förhållanden behövs oftast inte.'}</p>
                  <textarea id="text" rows={andrahand ? 4 : 6} maxLength={soker ? 3000 : undefined} value={text} onChange={(e) => setText(e.target.value)}
                    aria-invalid={!!fel.text || undefined} aria-describedby={['text-hjalp', felId('text')].filter(Boolean).join(' ')} className={inmatning} />
                  {felrad('text')}
                </div>

                <div>
                  <label htmlFor="kontakt" className="mb-2 block font-bold">Telefon eller e-post <span className="font-normal text-muted">(om du vill)</span></label>
                  <input id="kontakt" autoComplete="email" value={kontakt} onChange={(e) => setKontakt(e.target.value)}
                    aria-invalid={!!fel.kontakt || undefined} aria-describedby={['kontakt-hjalp', felId('kontakt')].filter(Boolean).join(' ')} className={inmatning} />
                  <p id="kontakt-hjalp" className="mt-2 text-help text-muted">{tillDatabasen ? andrahand ? 'Styrelsen behöver kunna nå dig medan du hyr ut. Efter att du skickat får du också en egen länk där du ser beskedet.' : 'Efter att du skickat får du en egen länk där du ser svaret. Med e‑post kan du också få ett mejl när styrelsen skriver.' : 'Annars får du svar med brev i brevlådan.'}</p>
                  {felrad('kontakt')}
                  {tillDatabasen && arEpost && (
                    <label className="mt-3 flex min-h-12 cursor-pointer items-start gap-3">
                      <input type="checkbox" checked={mejla} onChange={(e) => setMejla(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
                      <span>Mejla mig när styrelsen skriver om ärendet</span>
                    </label>
                  )}
                </div>

                {fel.server && <p role="alert" className="flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel.server}</p>}
                <Knapp variant="primar" type="submit" full disabled={skickar}>{skickar ? 'Skickar' : soker ? 'Skicka ansökan' : 'Skicka till styrelsen'}</Knapp>
                <p className="text-help text-muted">{soker ? `Styrelsen och föreningens revisor kan läsa ansökan. ${andrahand ? 'Föreningen sparar den medan du hyr ut och två år efter.' : 'En beviljad ombyggnad sparas så länge föreningen använder Styrsam, så att nästa styrelse vet vad som är ändrat i huset.'}` : 'Bara styrelsen läser det du skriver. Föreningen sparar meddelandet medan ärendet pågår och två år efter.'} <a href="../integritet/" target="_blank" rel="noopener" className="inline-flex min-h-11 items-center text-ink underline decoration-brass underline-offset-4">Så hanteras personuppgifter</a></p>
              </form>
            </motion.main>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// Medlemmens egen länk till ärendet. Visas en gång, här. Den som har länken kan läsa ärendet.
function DinLank({ lank, kod, mejlad, epost, oppna }: { lank: string; kod: string; mejlad: boolean; epost: string; oppna?: (lank: string) => void }) {
  const [kopierad, setKopierad] = useState('')
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(lank); setKopierad('Länken är kopierad. Spara den, till exempel i ett mejl till dig själv.') }
    catch { setKopierad('Det gick inte att kopiera. Spara sidan som bokmärke i stället.') }
  }
  return (
    <div className="mt-6 rounded-card border border-ink bg-card p-5 sm:p-6">
      <p className="text-help text-muted">Ärende {kod}</p>
      <h2 className="mt-1 text-h3">Din länk till ärendet</h2>
      <p className="mt-2">Med länken ser du hur det går, läser vad styrelsen skriver och kan svara. Du behöver inget konto.</p>
      <p className="mt-3 break-all rounded-card bg-bg p-3 text-help">{lank}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href={lank} className={LANK_SOM_KNAPP} onClick={oppna ? (e) => { e.preventDefault(); oppna(lank) } : undefined}>Öppna ditt ärende</a>
        <DelaKnapp etikett="Spara eller skicka länken" titel={`Mitt ärende ${kod}`} url={lank} />
        <Knapp onClick={kopiera}>Kopiera länken</Knapp>
      </div>
      <p aria-live="polite" className="mt-2 text-help">{kopierad}</p>
      <p className="mt-3 text-help text-muted">{mejlad
        ? `Vi har skickat länken till ${epost}. Hittar du inget mejl, titta bland skräpposten.`
        : 'Spara länken nu. Den visas bara här, och styrelsen kan inte se den.'} Länken visar bara ditt ärende. Dela den inte med någon annan.</p>
    </div>
  )
}
