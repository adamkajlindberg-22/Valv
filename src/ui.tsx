import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useInView, useReducedMotion } from 'motion/react'
import { t, tempo, ease } from './motion'

/* ---------- Ikoner: tunn linje, alltid tillsammans med text ---------- */
const ikonVagar: Record<string, ReactNode> = {
  idag: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>,
  moten: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  minne: <><path d="M5 20V9a7 7 0 0 1 14 0v11" /><path d="M9 20v-9a3 3 0 0 1 6 0v9" /><path d="M3 20h18" /></>,
  huset: <><path d="M4 20V10l8-6 8 6v10" /><path d="M10 20v-5h4v5M3 20h18" /></>,
  ekonomi: <><path d="M4 19h16" /><path d="M7 16v-5M12 16V7M17 16v-8" /></>,
  medlemmar: <><circle cx="9" cy="9" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="10" r="2.4" /><path d="M15.5 15.2A4.5 4.5 0 0 1 21 19" /></>,
  fraga: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  meny: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  telefon: <path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" />,
  tillbaka: <path d="M15 5 8 12l7 7" />,
  pil: <path d="M9 5l7 7-7 7" />,
  varning: <><path d="M12 4 2.5 20h19Z" /><path d="M12 10v4M12 17v.5" /></>,
  klar: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  dokument: <><path d="M6 3h8l4 4v14H6Z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>,
  hjul: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2" /><path d="M12 3.5v6.5" /></>,
  brev: <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" /></>,
  mane: <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />,
  sol: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" /></>,
  stang: <path d="M6 6l12 12M18 6 6 18" />,
}
export function Ikon({ namn, className = 'size-6' }: { namn: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {ikonVagar[namn]}
    </svg>
  )
}

/* ---------- Logotyp: två tunna mässingsbågar, en valvport ---------- */
export function Bagar({ className = 'size-10', rita = false, oppna = false }: { className?: string; rita?: boolean; oppna?: boolean }) {
  const lugn = useReducedMotion()
  const bage = (d: string, fordrojning: number, riktning: number) => (
    <motion.path
      d={d}
      fill="none"
      stroke="var(--c-brass)"
      strokeWidth={1.6}
      strokeLinecap="round"
      initial={rita && !lugn ? { pathLength: 0 } : false}
      animate={{ pathLength: 1, x: oppna && !lugn ? riktning * 14 : 0, opacity: oppna ? 0 : 1 }}
      transition={oppna ? t('lugn') : { duration: 1.4, ease, delay: fordrojning }}
    />
  )
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {bage('M8 44V22a16 16 0 0 1 32 0v22', 0, -1)}
      {bage('M15 44V23a9 9 0 0 1 18 0v21', 0.35, 1)}
    </svg>
  )
}
export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <Bagar className="size-9" />
      <span className="font-serif text-h3 font-semibold tracking-tight">Valv</span>
    </span>
  )
}

/* ---------- Knappar: helt rundade, minst 48 px, högst en primär per skärm ---------- */
type KnappProps = { children: ReactNode; onClick?: () => void; variant?: 'primar' | 'sekundar' | 'lank' | 'fara'; full?: boolean; ikon?: string; type?: 'button' | 'submit'; disabled?: boolean }
export function Knapp({ children, onClick, variant = 'sekundar', full, ikon, type = 'button', disabled }: KnappProps) {
  const bas = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full text-body font-bold transition-colors duration-[120ms] disabled:opacity-50'
  const stil = {
    primar: 'px-6 bg-primary text-on-primary hover:opacity-90',
    sekundar: 'px-6 border border-ink/25 bg-card text-ink hover:border-ink',
    lank: '-mx-2 px-2 text-ink underline decoration-brass decoration-1 underline-offset-4 hover:decoration-2',
    fara: 'px-6 border border-err bg-card text-err hover:bg-err-soft',
  }[variant]
  return (
    <motion.button type={type} disabled={disabled} whileTap={{ scale: 0.98 }} transition={t('snabb')} onClick={onClick} className={`${bas} ${stil} ${full ? 'w-full' : ''}`}>
      {ikon && <Ikon namn={ikon} className="size-5" />}
      {children}
    </motion.button>
  )
}

/* ---------- Kort: vita kort på kalksten, tunna linjer, inga skuggor ---------- */
export function Kort({ children, className = '', ton }: { children: ReactNode; className?: string; ton?: 'varning' | 'klar' }) {
  const kant = ton === 'varning' ? 'border-err/60' : ton === 'klar' ? 'border-ok/60' : 'border-line'
  return <div className={`rounded-[12px] border ${kant} bg-card p-6 ${className}`}>{children}</div>
}

export function Markning({ children, ton = 'neutral' }: { children: ReactNode; ton?: 'neutral' | 'klar' | 'varning' | 'mässing' }) {
  const stil = {
    neutral: 'bg-bg text-muted border-line',
    klar: 'bg-ok-soft text-ok border-ok/30',
    varning: 'bg-err-soft text-err border-err/30',
    mässing: 'bg-brass-soft text-ink border-brass/40',
  }[ton]
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-help font-bold ${stil}`}>{children}</span>
}

export function Etikett({ children }: { children: ReactNode }) {
  return <p className="text-help text-muted">{children}</p>
}

export function Sidhuvud({ titel, ingress, tillbaka }: { titel: string; ingress?: ReactNode; tillbaka?: () => void }) {
  return (
    <header className="mb-8">
      {tillbaka && (
        <button onClick={tillbaka} className="-ml-2 mb-4 inline-flex min-h-12 items-center gap-1 rounded-full px-2 text-body font-bold">
          <Ikon namn="tillbaka" className="size-5" />
          Tillbaka
        </button>
      )}
      <h1 className="text-h2 md:text-h1">{titel}</h1>
      {ingress && <p className="mt-3 max-w-[60ch] text-body text-muted">{ingress}</p>}
    </header>
  )
}

export function Falt({ etikett, hjalp, children }: { etikett: string; hjalp?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block font-bold">{etikett}</span>
      {children}
      {hjalp && <span className="mt-2 block text-help text-muted">{hjalp}</span>}
    </label>
  )
}
export const inmatning = 'w-full min-h-12 rounded-[12px] border border-line bg-card px-4 py-3 text-body placeholder:text-muted/80 focus:border-ink focus:outline-none'

/* ---------- Siffror räknar upp på en halv sekund första gången de visas ---------- */
export function Raknare({ varde, format = (n: number) => Math.round(n).toLocaleString('sv-SE') }: { varde: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const synlig = useInView(ref, { once: true })
  const lugn = useReducedMotion()
  const [n, setN] = useState(lugn ? varde : 0)
  useEffect(() => {
    if (!synlig || lugn) { setN(varde); return }
    const c = animate(0, varde, { duration: 0.5, ease, onUpdate: setN })
    return () => c.stop()
  }, [synlig, varde, lugn])
  return <span ref={ref} className="tabular-nums">{format(n)}</span>
}

/* ---------- Laddning som konturer ---------- */
export function Skelett({ rader = 3 }: { rader?: number }) {
  return (
    <div className="rounded-[12px] border border-line bg-card p-6" aria-label="Laddar" role="status">
      <div className="skeleton mb-4 h-6 w-1/2" />
      {Array.from({ length: rader }, (_, i) => <div key={i} className="skeleton mb-2 h-4" style={{ width: `${90 - i * 15}%` }} />)}
    </div>
  )
}

/* ---------- Appens tillstånd: sida, textstorlek, kvällsläge, ångra, Ring oss ---------- */
type Angra = { id: number; text: string; angra?: () => void }
type App = {
  sida: string
  ga: (s: string) => void
  storlek: number
  setStorlek: (n: number) => void
  kvall: boolean
  setKvall: (b: boolean) => void
  meddela: (text: string, angra?: () => void) => void
  ringOss: () => void
}
const AppCtx = createContext<App>(null as unknown as App)
export const useApp = () => useContext(AppCtx)

const SIDOR = ['logga-in', 'idag', 'moten', 'justering', 'minne', 'huset', 'ekonomi', 'medlemmar', 'arshjulet', 'fraga', 'meny', 'designsystem']
const lasHash = () => {
  const h = location.hash.replace('#', '')
  return SIDOR.includes(h) ? h : 'logga-in'
}
const spara = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* utan lagring fungerar appen ändå */ } }
const hamta = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }

export function AppProvider({ children }: { children: ReactNode }) {
  const [sida, setSida] = useState(lasHash)
  const [storlek, setStorlekState] = useState(() => Number(hamta('valv-storlek')) || 1)
  const [kvall, setKvallState] = useState(() => hamta('valv-kvall') === '1')
  const [angra, setAngra] = useState<Angra | null>(null)
  const [ring, setRing] = useState(false)

  useEffect(() => {
    const f = () => setSida(lasHash())
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  useEffect(() => { document.documentElement.dataset.size = String(storlek) }, [storlek])
  useEffect(() => { document.documentElement.dataset.theme = kvall ? 'kvall' : '' }, [kvall])
  useEffect(() => {
    if (!angra) return
    const id = setTimeout(() => setAngra(null), 10000)
    return () => clearTimeout(id)
  }, [angra])

  const ga = (s: string) => {
    if (location.hash !== '#' + s) location.hash = s
    setSida(s)
    window.scrollTo({ top: 0 })
  }
  const app: App = {
    sida, ga, storlek, kvall,
    setStorlek: (n) => { setStorlekState(n); spara('valv-storlek', String(n)) },
    setKvall: (b) => { setKvallState(b); spara('valv-kvall', b ? '1' : '0') },
    meddela: (text, fn) => setAngra({ id: Date.now(), text, angra: fn }),
    ringOss: () => setRing(true),
  }
  return (
    <AppCtx.Provider value={app}>
      {children}
      <AngraRuta angra={angra} stang={() => setAngra(null)} />
      <RingOss oppen={ring} stang={() => setRing(false)} />
    </AppCtx.Provider>
  )
}

/* Ångra i tio sekunder i stället för "är du säker?". Säger vad som hände. */
function AngraRuta({ angra, stang }: { angra: Angra | null; stang: () => void }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-4 md:bottom-8">
      <AnimatePresence>
        {angra && (
          <motion.div key={angra.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={t('normal')}
            className="pointer-events-auto relative w-full max-w-xl overflow-hidden rounded-[12px] bg-primary p-4 pl-6 text-on-primary">
            <div className="flex items-center gap-4">
              <Ikon namn="klar" className="size-6 shrink-0 text-brass" />
              <p className="flex-1">{angra.text}</p>
              {angra.angra && (
                <button onClick={() => { angra.angra?.(); stang() }} className="min-h-12 rounded-full border border-on-primary/40 px-5 font-bold">Ångra</button>
              )}
            </div>
            <motion.div className="absolute bottom-0 left-0 h-0.5 bg-brass" initial={{ width: '100%' }} animate={{ width: 0 }} transition={{ duration: 10, ease: 'linear' }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function RingOss({ oppen, stang }: { oppen: boolean; stang: () => void }) {
  const { meddela } = useApp()
  return (
    <AnimatePresence>
      {oppen && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-4 md:items-center" style={{ background: 'color-mix(in srgb, #1F2A2E 45%, transparent)' }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t('normal')} onClick={stang}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="ring-titel" onClick={(e) => e.stopPropagation()}
            initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={t('lugn')}
            className="w-full max-w-md rounded-[12px] border border-line bg-card p-8">
            <h2 id="ring-titel" className="text-h3">Ring oss</h2>
            <p className="mt-3">En människa på Valv svarar vardagar 8–18. Vi hjälper dig med allt i appen och med frågor om styrelsearbetet.</p>
            <p className="mt-6 font-serif text-h3 tabular-nums">Numret läggs in före lansering</p>
            <p className="mt-2 text-help text-muted">I prototypen finns inget riktigt nummer. Du kan också be oss ringa upp dig.</p>
            <div className="mt-8 flex flex-col gap-3">
              <Knapp variant="primar" full onClick={() => { stang(); meddela('Tack. Vi ringer upp dig inom en timme på numret i din profil. (I prototypen ringer ingen.)') }}>Be oss ringa upp mig</Knapp>
              <Knapp variant="lank" onClick={stang}>Stäng</Knapp>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export { tempo }
