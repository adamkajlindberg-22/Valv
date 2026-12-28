import { startaFormularhjalp } from './formularhjalp'
import { fokusTillRubrik, startaFokushjalp } from './fokus.ts'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { AnimatePresence, animate, motion, useInView, useReducedMotion } from 'motion/react'
import { t, tempo, ease } from './motion'
import { dela, kanDela, type Delning } from './dela'

/* ---------- Ikoner: tunn linje, alltid tillsammans med text ---------- */
const ikonVagar: Record<string, ReactNode> = {
  idag: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>,
  moten: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  kalender: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01" /></>,
  minne: <><path d="M5 20V9a7 7 0 0 1 14 0v11" /><path d="M9 20v-9a3 3 0 0 1 6 0v9" /><path d="M3 20h18" /></>,
  huset: <><path d="M4 20V10l8-6 8 6v10" /><path d="M10 20v-5h4v5M3 20h18" /></>,
  ekonomi: <><path d="M4 19h16" /><path d="M7 16v-5M12 16V7M17 16v-8" /></>,
  medlemmar: <><circle cx="9" cy="9" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="10" r="2.4" /><path d="M15.5 15.2A4.5 4.5 0 0 1 21 19" /></>,
  fraga: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  rost: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8.5 12.5 2.5 2.5 4.5-5.5" /></>,
  besiktning: <><rect x="5" y="4.5" width="14" height="16" rx="2" /><path d="M9 4.5V3h6v1.5" /><path d="m9 13 2.2 2.2 4.3-4.4" /></>,
  meny: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  dela: <><path d="M12 15V4M8 7.5 12 3.5l4 4" /><path d="M7 11H5.5v9h13v-9H17" /></>,
  mobil: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></>,
  telefon: <path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" />,
  tillbaka: <path d="M15 5 8 12l7 7" />,
  pil: <path d="M9 5l7 7-7 7" />,
  varning: <><path d="M12 4 2.5 20h19Z" /><path d="M12 10v4M12 17v.5" /></>,
  klar: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  dokument: <><path d="M6 3h8l4 4v14H6Z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>,
  hjul: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2" /><path d="M12 3.5v6.5" /></>,
  brev: <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" /></>,
  klocka: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  mane: <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />,
  sol: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" /></>,
  stang: <path d="M6 6l12 12M18 6 6 18" />,
  sok: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  droppe: <><path d="M12 3.5c3.4 4 6 7 6 10.2a6 6 0 0 1-12 0C6 10.500 8.600 7.500 12 3.500Z" /><path d="M9 14.200a3 3 0 0 0 2.700 2.900" /></>,
  flamma: <><path d="M12.500 3c.6 3.200 5.500 5.300 5.500 10.500a6 6 0 0 1-12 0c0-2 .9-3.500 2.200-4.700.2 1.400.8 2.200 1.700 2.700C9.700 8.300 10.500 5.500 12.500 3Z" /><path d="M12 19.500a2.500 2.500 0 0 1-2.500-2.600c0-1.500 1.300-2.200 2.300-3.600 1.200 1.200 2.700 2 2.700 3.700a2.500 2.500 0 0 1-2.500 2.500Z" /></>,
  hiss: <><rect x="5" y="3" width="14" height="18" rx="1.500" /><path d="M12 3v18M7.200 11.500 8.500 9.700l1.300 1.800M14.200 12.500l1.300 1.800 1.300-1.800" /></>,
  blixt: <path d="M13.500 3 5.500 13.500h5L9.500 21l9-11.500h-5.500Z" />,
  las: <><rect x="5" y="10.500" width="14" height="10" rx="1.500" /><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3M12 14.500v2.500" /></>,
  verktyg: <><path d="m13.5 4.5 6 6-2.5 2.5-6-6z" /><path d="M12.25 9.75 4.4 17.6a1.4 1.4 0 0 0 2 2l7.85-7.85" /></>,
  mapp: <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" />,
  inkorg: <><path d="M3.5 13.5 6 5h12l2.5 8.5V19h-17Z" /><path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5" /></>,
  profil: <><path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.3 7.5 9.5 4.3-1.2 7.5-5 7.5-9.5V6Z" /><path d="m8.8 12 2.2 2.2 4.2-4.4" /></>,
  koppling: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  lan: <><circle cx="7.500" cy="7.500" r="2.700" /><circle cx="16.500" cy="16.500" r="2.700" /><path d="M18 5 6 19" /></>,
  budget: <><path d="M12 4v16M7.500 20h9M5 7.500 19 6" /><path d="M5 7.500 2.500 13.500a2.700 2.700 0 0 0 5 0ZM19 6l-2.500 6a2.700 2.700 0 0 0 5 0Z" /></>,
  parkering: <><path d="M4.500 3.500h15v17h-15Z" /><path d="M9.800 16.800V7.200h3.100a2.900 2.900 0 0 1 0 5.800H9.800" /></>,
  offerter: <><path d="M4 4.500h7v15H4ZM13 4.500h7v15h-7Z" /><path d="M6 8.500h3M6 11.500h3M15 8.500h3M15 11.500h3M15 14.500h3" /></>,
  procent: <><path d="M18.5 5.5 5.5 18.5" /><circle cx="7" cy="7" r="2.2" /><circle cx="17" cy="17" r="2.2" /></>,
  sigill: <><circle cx="12" cy="12" r="8.5" /><path d="m8.2 12.3 2.6 2.6 5-5.6" /></>,
  faktura: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6" /></>,
  rostkort: <><path d="M12 3.5v8.5M8.5 7 12 3.5 15.5 7" /><path d="M6.5 10H5a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 5 20h14a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 19 10h-1.5" /><path d="M8 15.5h8" /></>,
  bok: <><path d="M12 6.5C10 5 7 4.5 3.5 4.5v13c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-13C17 4.5 14 5 12 6.5Z" /><path d="M12 6.5v13" /></>,
  anslag: <><rect x="4" y="5.5" width="16" height="15" rx="1.5" /><path d="M12 3v2.5M8 11h8M8 15h5" /></>,
  prat: <><path d="M4 5.5h16v11h-9L6.5 20v-3.5H4Z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  undran: <><circle cx="12" cy="12" r="8.5" /><path d="M9.7 9.5a2.4 2.4 0 1 1 3.5 2.2c-.8.4-1.2.9-1.2 1.8M12 16.3v.2" /></>,
  dorr: <><path d="M6 20.500V4h12v16.500M3.500 20.500h17" /><path d="M9 7.500h6v3H9Z" /><path d="M15 14v1" /></>,
  nyckel: <><circle cx="8" cy="15" r="4" /><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2" /></>,
}
export function Ikon({ namn, className = 'size-6' }: { namn: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {ikonVagar[namn]}
    </svg>
  )
}

/* ---------- Logotyp: två mässingsbågar som möts i mitten och bildar ett S.
   En kurs som styrs, och två halvor som hör ihop: styr + sam. ---------- */
export function Bagar({ className = 'size-10', rita = false, oppna = false, linje = 1.6 }: { className?: string; rita?: boolean; oppna?: boolean; linje?: number }) {
  const lugn = useReducedMotion()
  const bage = (d: string, fordrojning: number, riktning: number) => (
    <motion.path
      d={d}
      fill="none"
      stroke="var(--c-brass)"
      strokeWidth={linje}
      strokeLinecap="round"
      initial={rita && !lugn ? { pathLength: 0 } : false}
      animate={{ pathLength: 1, y: oppna && !lugn ? riktning * 10 : 0, opacity: oppna ? 0 : 1 }}
      transition={oppna ? t('lugn') : { duration: tempo.lugn, ease, delay: fordrojning }}
    />
  )
  return (
    <svg viewBox="6 6 36 36" className={className} aria-hidden="true">
      {bage('M30.13 10.86A8 8 0 1 0 24 24', 0, -1)}
      {bage('M24 24A8 8 0 1 1 17.87 37.14', 0.35, 1)}
    </svg>
  )
}
export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <Bagar className="size-9" linje={2.6} />
      <span className="font-serif text-[1.625rem] font-normal tracking-[0.02em]">Styrsam</span>
    </span>
  )
}

/* ---------- Knappar: helt rundade, minst 48 px, högst en primär per skärm ---------- */
// En länk som ser ut som den primära knappen, för en riktig adress som ska gå att öppna i ny flik eller spara.
export const LANK_SOM_KNAPP = 'knapp knapp-primar inline-flex min-h-[3.25rem] py-2 items-center justify-center gap-2 rounded-knapp bg-primary px-7 font-serif text-[1.1875rem] font-semibold tracking-[0.01em] text-on-primary no-underline'
type KnappProps = { children: ReactNode; onClick?: () => void; variant?: 'primar' | 'sekundar' | 'lank' | 'fara'; full?: boolean; ikon?: string; type?: 'button' | 'submit'; disabled?: boolean; upptagen?: boolean }
// En upptagen knapp gör inget när man trycker, men behåller fokus. En avstängd knapp tappar det, och då börjar den som
// går med tangentbordet om från sidans topp.
export function Knapp({ children, onClick, variant = 'sekundar', full, ikon, type = 'button', disabled, upptagen }: KnappProps) {
  const bas = 'knapp utskrift-dold inline-flex min-h-[3.25rem] py-2 items-center justify-center gap-2 rounded-knapp font-serif text-[1.1875rem] font-semibold tracking-[0.01em] transition-[background-color,border-color,box-shadow] duration-200 disabled:opacity-50'
  const stil = {
    primar: 'knapp-primar px-7 bg-primary text-on-primary',
    sekundar: 'px-6 border border-kontroll bg-card text-ink hover:border-ink',
    lank: '-mx-2 px-2 text-left !font-sans !text-body !font-bold !tracking-normal text-ink underline decoration-brass decoration-1 underline-offset-[5px] hover:decoration-2',
    fara: 'px-6 border border-err bg-card text-err hover:bg-err-soft',
  }[variant]
  return (
    <motion.button type={type} disabled={disabled} aria-disabled={upptagen || undefined} whileTap={{ scale: 0.98 }} transition={t('snabb')} onClick={upptagen ? undefined : onClick} className={`${bas} ${stil} ${full ? 'w-full' : ''}`}>
      {ikon && <Ikon namn={ikon} className="size-5" />}
      {children}
    </motion.button>
  )
}

/* ---------- Dela: telefonens egen delning. På en dator visas den inte, där finns Kopiera ---------- */
export function DelaKnapp({ etikett = 'Dela', om, variant = 'sekundar', ...d }: Delning & { etikett?: string; om?: string; variant?: KnappProps['variant'] }) {
  const { meddelaFel } = useApp()
  if (!kanDela()) return null
  return (
    <Knapp variant={variant} ikon={variant === 'lank' ? undefined : 'dela'} onClick={async () => { if (!(await dela(d))) meddelaFel('Telefonen kunde inte dela just nu. Kopiera i stället.') }}>
      <span>{etikett}{om && <span className="sr-only"> {om}</span>}</span>
    </Knapp>
  )
}

/* Text som låg kvar från förra gången. Raden säger varför rutan inte är tom, och hur man börjar om. */
export function UtkastRad({ borjaOm, children }: { borjaOm: () => void; children?: ReactNode }) {
  return (
    <div data-test="utkast-rad" role="status" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-card border border-dashed border-kontroll bg-bg px-4 py-2">
      <p className="min-w-0 flex-1 basis-56">{children ?? 'Det du skrev förra gången finns kvar.'}</p>
      <Knapp variant="lank" onClick={borjaOm}>Börja om</Knapp>
    </div>
  )
}

/* ---------- Kort: vita kort på kalksten, tunna linjer, inga skuggor ---------- */
export function Kort({ children, className = '', ton }: { children: ReactNode; className?: string; ton?: 'varning' | 'klar' }) {
  const kant = ton === 'varning' ? 'border-err/60' : ton === 'klar' ? 'border-ok/60' : 'border-line'
  return <div className={`kort rounded-card border ${kant} bg-card p-5 sm:p-6 ${className}`}>{children}</div>
}

export function Markning({ children, ton = 'neutral' }: { children: ReactNode; ton?: 'neutral' | 'klar' | 'varning' | 'mässing' }) {
  const stil = {
    neutral: 'bg-bg text-muted border-line',
    klar: 'bg-ok-soft text-ok border-ok/30',
    varning: 'bg-err-soft text-err border-err/30',
    mässing: 'bg-brass-soft text-ink border-brass/40',
  }[ton]
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-[4px] border px-2.5 py-0.5 text-help font-bold ${stil}`}>{children}</span>
}

/* Stämpeln används bara för det som är avgjort: attesterat, betalt eller spärrat. `ny` låter den slå ner
   när man själv just har gjort det. */
export function Stampel({ children, ton, ny }: { children: ReactNode; ton?: 'varning'; ny?: boolean }) {
  return <span className={`stampel ${ton === 'varning' ? 'stampel-varning' : ''} ${ny ? 'stampel-ny' : ''}`}>{children}</span>
}

// Sigillet visas när inget väntar: en ring i mässing kring en bock.
export function Sigill({ className = 'size-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="29.5" fill="none" stroke="var(--c-brass)" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="25" fill="none" stroke="var(--c-brass)" strokeWidth="1.2" strokeDasharray="0.1 3.6" strokeLinecap="round" />
      <path d="M22.5 33.5l6.5 6.5 13-15" fill="none" stroke="var(--c-ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// Det som sällan behövs på en rad ligger bakom "Mer", så att raden har en enda tydlig knapp.
export function Mer({ om, children }: { om?: string; children: ReactNode }) {
  return (
    <details className="mer utskrift-dold">
      <summary className="-ml-3 inline-flex min-h-12 min-w-12 cursor-pointer items-center rounded-knapp px-3 font-bold text-muted underline decoration-line decoration-2 underline-offset-4">Mer{om && <span className="sr-only">, {om}</span>}</summary>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">{children}</div>
    </details>
  )
}

// Långa listor visas en bit i taget, så att sidan öppnas direkt också när föreningen har tusentals rader.
// På papper kommer allt med: en utskrift som slutar mitt i säger inte att den gör det.
export function useFler(antal: number, steg = 25, minst = 0) {
  const [visas, setVisas] = useState(() => Math.max(steg, Math.ceil(minst / steg) * steg))
  useEffect(() => {
    const allt = () => flushSync(() => setVisas(Infinity))
    addEventListener('beforeprint', allt)
    return () => removeEventListener('beforeprint', allt)
  }, [])
  const knapp = antal > visas && (
    <div className="utskrift-dold mt-6" data-test="visa-fler">
      <Knapp onClick={() => setVisas((n) => n + steg)}>Visa {Math.min(steg, antal - visas)} till</Knapp>
      <p className="mt-2 text-help text-muted">Visar {visas} av {antal.toLocaleString('sv-SE')}.</p>
    </div>
  )
  return { visas, knapp, fran: () => setVisas(steg) }
}

// Listor i underlag som ska gå att läsa på papper. Blir de långa står de första, och var resten finns.
const LANGST = 20
export const Punktlista = <T,>({ rader, rad, resten, className = 'mt-2' }: { rader: T[]; rad: (x: T) => ReactNode; resten: string; className?: string }) => (
  <>
    <ul className={`list-disc space-y-1 pl-6 ${className}`}>{rader.slice(0, LANGST).map((x, i) => <li key={i}>{rad(x)}</li>)}</ul>
    {rader.length > LANGST && <p className="mt-2 text-muted">Och {rader.length - LANGST} till. Alla står i Styrsam, under {resten}.</p>}
  </>
)

// Ett helt kort som leder vidare till en annan sida.
export function Lankkort({ ikon, titel, text, onClick, className = '' }: { ikon: string; titel: string; text: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-4 rounded-card border border-line bg-card p-5 sm:p-6 text-left hover:border-ink/40 ${className}`}>
      <Ikon namn={ikon} className="size-8 shrink-0 text-brass" />
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-h4 font-semibold">{titel}</span>
        <span className="block text-muted">{text}</span>
      </span>
      <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
    </button>
  )
}

// Delar som visas i prototypen men byggs först i en senare version.
export function Senare({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <Markning>Kommer i en senare version</Markning>
      <span className="text-help text-muted">{children}</span>
    </div>
  )
}

export function Etikett({ children }: { children: ReactNode }) {
  return <p className="text-help text-muted">{children}</p>
}

/* Sidans rubrik. En kort ingress syns direkt. Längre förklaringar läggs i `forklaring` och visas först
   när man trycker på "Så fungerar det", så att sidan börjar med det man ska göra. */
// Området sidan hör till, till exempel Möten och beslut. Appen sätter det, och då står det överst på sidan.
export const OmradeCtx = createContext<{ namn: string; ikon: string } | null>(null)
// Rummet ur Styrsams hus som hör till sidan. Appen sätter det, och då ligger rubriken på ett band med rummets bild.
export const RumCtx = createContext<{ bild: string; ton: string; lage: string } | null>(null)

export function Sidhuvud({ titel, ingress, tillbaka, forklaring }: { titel: string; ingress?: ReactNode; tillbaka?: () => void; forklaring?: ReactNode }) {
  const omrade = useContext(OmradeCtx)
  const rum = useContext(RumCtx)
  const [oppen, setOppen] = useState(false)
  // Förklaringen öppnas med en länk i slutet av ingressen, så att den inte tar en egen rad på varje sida.
  const lank = forklaring && (
    <button type="button" aria-expanded={oppen} onClick={() => setOppen(!oppen)} data-test="sa-fungerar-det"
      className="utskrift-dold -my-3.5 inline rounded-knapp py-3.5 font-bold text-ink underline decoration-line decoration-2 underline-offset-4">Så fungerar det</button>
  )
  const under = <>
    {ingress ? <p className="mt-3 max-w-[60ch] text-body text-muted">{ingress}{lank && <>{' '}{lank}</>}</p>
      : lank ? <p className="mt-3 text-body">{lank}</p> : null}
    {forklaring && oppen && <div className="utskrift-dold mt-2 max-w-[60ch] space-y-3 pb-2 text-body text-muted">{forklaring}</div>}
  </>
  if (rum) {
    return (
      <header className="mb-8">
        <div className="kvallsband rumsband" style={{ backgroundColor: rum.ton }}>
          <img key={rum.bild} src={rum.bild} alt="" className="rumsbild" style={{ objectPosition: rum.lage }} />
          <div className="bandinne rumstext">
            {(tillbaka || omrade) && (
              <div className="utskrift-dold flex min-h-12 items-center justify-between gap-3">
                {tillbaka ? (
                  <button onClick={tillbaka} className="-ml-2 inline-flex min-h-12 items-center gap-1 rounded-knapp px-2 text-body font-bold">
                    <Ikon namn="tillbaka" className="size-5" />
                    Tillbaka
                  </button>
                ) : <span />}
                {omrade && (
                  <span data-test="omrade" className="inline-flex items-center gap-2 rounded-knapp px-2.5 py-1 text-body rumsskylt">
                    <Ikon namn={omrade.ikon} className="size-5 shrink-0 text-ljus" />{omrade.namn}
                  </span>
                )}
              </div>
            )}
            <h1 className="mt-auto pt-5 text-[2.25rem] font-light leading-[1.1] md:text-[2.875rem]">{titel}</h1>
          </div>
        </div>
        <div className="pt-3">{under}</div>
      </header>
    )
  }
  return (
    <header className="mb-8 pt-1 md:pt-4">
      {(tillbaka || omrade) && (
        <div className="utskrift-dold mb-4 flex min-h-12 items-center justify-between gap-3">
          {tillbaka ? (
            <button onClick={tillbaka} className="-ml-2 inline-flex min-h-12 items-center gap-1 rounded-knapp px-2 text-body font-bold">
              <Ikon namn="tillbaka" className="size-5" />
              Tillbaka
            </button>
          ) : <span />}
          {omrade && (
            <span data-test="omrade" className="inline-flex items-center gap-2 border-b-2 border-brass pb-1 text-body text-muted">
              <Ikon namn={omrade.ikon} className="size-5 shrink-0 text-brass" />{omrade.namn}
            </span>
          )}
        </div>
      )}
      <h1 className="text-[2.125rem] leading-[1.15] md:text-h1">{titel}</h1>
      {under}
    </header>
  )
}

// Ett avsnitt på en lång sida. Det är stängt tills man trycker på rubriken, så att sidan går att överblicka
// på en telefon. I utskriften står alla avsnitt öppna. AllaAvsnitt öppnar eller stänger alla på sidan.
const AVSNITT = 'styrsam-avsnitt'
export function Avsnitt({ id, rubrik, antal, test, forst, children }: { id: string; rubrik: string; antal?: number; test?: string; forst?: boolean; children: ReactNode }) {
  const [oppen, setOppen] = useState(!!forst)
  useEffect(() => {
    const h = (e: Event) => setOppen((e as CustomEvent<boolean>).detail)
    window.addEventListener(AVSNITT, h)
    return () => window.removeEventListener(AVSNITT, h)
  }, [])
  return (
    <section aria-labelledby={id} data-test={test} className="avsnitt border-t border-line print:border-t-0">
      <h2 id={id} className="text-h3">
        <button type="button" aria-expanded={oppen} aria-controls={`${id}-innehall`} onClick={() => setOppen(!oppen)}
          className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left">
          <span>{rubrik}{antal != null && antal > 0 && <span className="ml-2 font-sans text-body font-normal text-muted tabular-nums">{antal}</span>}</span>
          <Ikon namn="pil" className={`utskrift-dold size-5 shrink-0 text-muted transition-transform ${oppen ? '-rotate-90' : 'rotate-90'}`} />
        </button>
      </h2>
      <div id={`${id}-innehall`} className={`space-y-3 ${oppen ? 'pb-6' : 'hidden print:block print:pb-4'}`}>{children}</div>
    </section>
  )
}
export function AllaAvsnitt() {
  const [alla, setAlla] = useState(false)
  const vaxla = () => { const ny = !alla; setAlla(ny); window.dispatchEvent(new CustomEvent(AVSNITT, { detail: ny })) }
  return <Knapp variant="lank" onClick={vaxla}>{alla ? 'Stäng alla avsnitt' : 'Visa alla avsnitt'}</Knapp>
}

// Orden som en ny ledamot inte alltid kan. Står under Så fungerar det på de sidor där de används.
const ORD = {
  attest: ['Attest', 'Att intyga att en faktura stämmer och får betalas. Det är inte samma sak som att betala den.'],
  bankgiro: ['Bankgiro', 'Leverantörens nummer för betalningar. Ett bedrägeri byter ofta just det numret.'],
  ocr: ['OCR-nummer', 'Ett referensnummer som skrivs in vid betalningen, så att leverantören ser vilken faktura som är betald.'],
  firmatecknare: ['Firmatecknare', 'Den som får skriva under för föreningen, så som det är registrerat hos Bolagsverket.'],
  suppleant: ['Suppleant', 'En ersättare som hoppar in när en ordinarie ledamot inte kan.'],
} as const
export function Ordlista({ ord }: { ord: (keyof typeof ORD)[] }) {
  return (
    <dl className="space-y-2">
      {ord.map((o) => <div key={o}><dt className="inline font-bold text-ink">{ORD[o][0]}: </dt><dd className="inline">{ORD[o][1]}</dd></div>)}
    </dl>
  )
}

// Felet står under fältet det gäller, så att det syns när markören flyttas dit på en telefon.
export function Falt({ etikett, hjalp, fel, children }: { etikett: string; hjalp?: string; fel?: string; children: ReactNode }) {
  return (
    <label className={`block max-w-[42rem] ${fel ? '[&_input]:!border-err [&_select]:!border-err' : ''}`}>
      <span className="mb-2 block font-bold">{etikett}</span>
      {children}
      {fel && <span role="alert" className="mt-2 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</span>}
      {hjalp && <span className="mt-2 block text-help text-muted">{hjalp}</span>}
    </label>
  )
}
export const inmatning = 'w-full min-h-12 rounded-card border border-kontroll bg-card px-4 py-3 text-body placeholder:text-muted/80 focus:border-ink focus:outline-none'

/* ---------- Siffror räknar upp på en halv sekund första gången de visas ---------- */
export function Raknare({ varde, format = (n: number) => Math.round(n).toLocaleString('sv-SE') }: { varde: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const synlig = useInView(ref, { once: true })
  const lugn = useReducedMotion()
  const [n, setN] = useState(lugn ? varde : 0)
  useEffect(() => {
    if (!synlig || lugn) { setN(varde); return }
    const c = animate(0, varde, { duration: tempo.lugn, ease, onUpdate: setN })
    return () => c.stop()
  }, [synlig, varde, lugn])
  return <span ref={ref} className="tabular-nums">{format(n)}</span>
}

/* ---------- Laddning som konturer ---------- */
export function Skelett({ rader = 3 }: { rader?: number }) {
  return (
    <div className="rounded-card border border-line bg-card p-5 sm:p-6" aria-label="Laddar" role="status">
      <div className="skeleton mb-4 h-6 w-1/2" />
      {Array.from({ length: rader }, (_, i) => <div key={i} className="skeleton mb-2 h-4" style={{ width: `${90 - i * 15}%` }} />)}
    </div>
  )
}

/* ---------- Dialog: fokus flyttas in, stannar inne, Escape stänger, fokus går tillbaka ---------- */
export function useFokusfalla(ruta: React.RefObject<HTMLElement | null>, oppen: boolean, stang: () => void) {
  const stangRef = useRef(stang)
  stangRef.current = stang
  useEffect(() => {
    if (!oppen) return
    const forra = document.activeElement as HTMLElement | null
    const fokuserbara = () => Array.from(ruta.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])
    const id = requestAnimationFrame(() => (fokuserbara()[0] ?? ruta.current)?.focus())
    const tangent = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); stangRef.current() }
      if (e.key !== 'Tab') return
      const f = fokuserbara()
      if (!f.length) return
      const forsta = f[0], sista = f[f.length - 1]
      if (e.shiftKey && document.activeElement === forsta) { e.preventDefault(); sista.focus() }
      else if (!e.shiftKey && document.activeElement === sista) { e.preventDefault(); forsta.focus() }
    }
    document.addEventListener('keydown', tangent)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      cancelAnimationFrame(id)
      document.removeEventListener('keydown', tangent)
      document.body.style.overflow = overflow
      forra?.focus?.()
    }
  }, [oppen, ruta])
}

export function Dialog({ oppen, stang, titelId, children, bred = false }: { oppen: boolean; stang: () => void; titelId: string; children: ReactNode; bred?: boolean }) {
  const ruta = useRef<HTMLDivElement>(null)
  useFokusfalla(ruta, oppen, stang)
  return (
    <AnimatePresence>
      {oppen && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-4 md:items-center" style={{ background: 'var(--c-sloja)' }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t('normal')} onClick={stang}>
          <motion.div ref={ruta} role="dialog" aria-modal="true" aria-labelledby={titelId} tabIndex={-1} onClick={(e) => e.stopPropagation()}
            initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={t('lugn')}
            className={`max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-card border border-line bg-card p-5 sm:p-6 md:p-8 ${bred ? 'max-w-xl' : 'max-w-md'}`}>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------- Källor: varje svar visar var det kommer ifrån, och vad som faktiskt står där ---------- */
export function Kallor({ kallor, rubrik = 'Källor' }: { kallor: { namn: string; utdrag?: string }[]; rubrik?: string }) {
  const [oppen, setOppen] = useState<string | null>(null)
  return (
    <div>
      <p className="mb-2 font-bold">{rubrik}</p>
      <ul className="space-y-2">
        {kallor.map((k) => (
          <li key={k.namn}>
            {k.utdrag ? (
              <>
                <button onClick={() => setOppen(oppen === k.namn ? null : k.namn)} aria-expanded={oppen === k.namn}
                  className="flex min-h-12 w-full flex-wrap items-start gap-x-2 gap-y-1 py-2 text-left">
                  <span className="flex min-w-0 flex-[1_1_10rem] items-start gap-2">
                    <Ikon namn="dokument" className="mt-0.5 size-5 shrink-0 text-brass" />
                    <span className="min-w-0 underline decoration-brass decoration-1 underline-offset-4">{k.namn}</span>
                  </span>
                  <span className="ml-7 shrink-0 text-help text-muted">{oppen === k.namn ? 'Dölj stycket' : 'Visa stycket'}</span>
                </button>
                <AnimatePresence initial={false}>
                  {oppen === k.namn && (
                    <motion.blockquote initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={t('normal')}
                      className="overflow-hidden">
                      <p className="mb-2 ml-7 border-l-2 border-brass bg-brass-soft px-4 py-3 font-serif">”{k.utdrag}”</p>
                    </motion.blockquote>
                  )}
                </AnimatePresence>
              </>
            ) : (
              <span className="flex items-start gap-2 py-2"><Ikon namn="dokument" className="mt-0.5 size-5 shrink-0 text-brass" />{k.namn}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------- Inställningar: textstorlek, kvällsläge och tid att ångra ---------- */
export function Installningar({ stor = false }: { stor?: boolean }) {
  const { storlek, setStorlek, kvall, setKvall, merTid, setMerTid } = useApp()
  const steg = [
    { n: 1, namn: 'Normal', klass: 'text-[16px]' },
    { n: 2, namn: 'Större', klass: 'text-[20px]' },
    { n: 3, namn: 'Störst', klass: 'text-[24px]' },
  ]
  return (
    <div className={stor ? 'space-y-6' : 'space-y-4'}>
      <div>
        <p className="mb-2 text-help text-muted" id="textstorlek">Textstorlek</p>
        <div className="flex gap-2" role="radiogroup" aria-labelledby="textstorlek"
          onKeyDown={(e) => {
            const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
            if (!d) return
            e.preventDefault()
            const n = ((storlek - 1 + d + 3) % 3) + 1
            setStorlek(n)
            ;(e.currentTarget.querySelectorAll('button')[n - 1] as HTMLButtonElement)?.focus()
          }}>
          {steg.map((s) => (
            <button key={s.n} role="radio" aria-checked={storlek === s.n} aria-label={s.namn} tabIndex={storlek === s.n ? 0 : -1} onClick={() => setStorlek(s.n)}
              className={`flex min-h-12 flex-1 items-center justify-center rounded-knapp border font-serif font-semibold transition-colors duration-[120ms] ${s.klass} ${storlek === s.n ? 'border-ink bg-primary text-on-primary' : 'border-line bg-card'}`}>
              A
            </button>
          ))}
        </div>
      </div>
      <Vaxel pa={kvall} vaxla={() => setKvall(!kvall)} ikon="mane" namn="Kvällsläge" />
      <Vaxel pa={merTid} vaxla={() => setMerTid(!merTid)} ikon="klocka" namn="Mer tid att ångra" hjalp="30 sekunder i stället för 10" />
    </div>
  )
}


export function Vaxel({ pa, vaxla, ikon, namn, hjalp }: { pa: boolean; vaxla: () => void; ikon: string; namn: string; hjalp?: string }) {
  return (
    <button role="switch" aria-checked={pa} onClick={vaxla}
      className="flex min-h-12 w-full items-center gap-3 rounded-knapp border border-line bg-card px-4 py-2 text-left">
      <Ikon namn={ikon} className="size-5 shrink-0" />
      <span className="min-w-0 flex-1">{namn}{hjalp && <span className="block text-help text-muted">{hjalp}</span>}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-[120ms] ${pa ? 'border-ok bg-ok' : 'border-kontroll bg-line'}`}>
        <motion.span className="absolute top-[3px] size-5 rounded-full bg-card shadow-[0_0_0_1px_var(--c-kontroll)]" animate={{ left: pa ? 23 : 3 }} transition={t('snabb')} />
      </span>
    </button>
  )
}

/* ---------- Appens tillstånd: sida, textstorlek, kvällsläge, ångra, Ring oss ---------- */
// angra svarar false när det redan var för sent att ångra, och har då själv sagt vad som gäller.
type Angra = { id: number; text: string; angra?: () => boolean | void; fel?: boolean }
type App = {
  sida: string
  ga: (s: string) => void
  storlek: number
  setStorlek: (n: number) => void
  kvall: boolean
  setKvall: (b: boolean) => void
  merTid: boolean
  setMerTid: (b: boolean) => void
  meddela: (text: string, angra?: () => boolean | void) => void
  // Ett fel ligger kvar tills man stänger det, med en varningssymbol, så att det inte går förbi.
  meddelaFel: (text: string) => void
  tystna: () => void
  ringOss: () => void
}
/* Text som inte är sparad. Så länge en sida har sådan frågar Styrsam innan man går till en annan sida eller stänger fliken. */
const osparat = new Map<symbol, (() => void) | undefined>()
const LAMNA = 'Det du har skrivit är inte sparat. Vill du lämna sidan utan att spara?'
export const farLamna = () => {
  if (osparat.size === 0) return true
  if (!window.confirm(LAMNA)) return false
  // Den som väljer att lämna utan att spara menar det. Då ligger inget utkast kvar heller.
  for (const slang of osparat.values()) slang?.()
  osparat.clear()
  return true
}
export function useOsparat(aktivt: boolean, slang?: () => void) {
  const slangNu = useRef(slang)
  useEffect(() => { slangNu.current = slang })
  useEffect(() => {
    if (!aktivt) return
    const jag = Symbol('osparat')
    const stopp = (e: BeforeUnloadEvent) => { if (osparat.has(jag)) { e.preventDefault(); e.returnValue = '' } }
    osparat.set(jag, () => slangNu.current?.())
    addEventListener('beforeunload', stopp)
    return () => { osparat.delete(jag); removeEventListener('beforeunload', stopp) }
  }, [aktivt])
}

const AppCtx = createContext<App>(null as unknown as App)
export const useApp = () => useContext(AppCtx)

const SIDOR = ['installningar', 'nyheter', 'platser', 'logga-in', 'idag', 'moten', 'justering', 'minne', 'huset', 'ekonomi', 'medlemmar', 'arshjulet', 'fraga', 'meny', 'designsystem', 'styrelsear', 'arenden', 'profil', 'kopplingar', 'registret', 'stamman', 'arsredovisning', 'lamna', 'avtal', 'kom-igang', 'brevet', 'forsaljning', 'offerter', 'styrelsen', 'abonnemang', 'overlamning', 'leverantorer', 'aret', 'underlag', 'kontroll', 'dokument', 'beslut', 'foreningen', 'om', 'installningar', 'stamma', 'behorigheter', 'jav', 'rutin', 'protokoll', 'underhall', 'sok', 'avstamning', 'forslag', 'besiktningar', 'forvaltning', 'revisorsfragor', 'ny', 'tycktill', 'kommande', 'lan', 'handelse', 'budget', 'ansokningar']
const lasHash = (nuvarande = 'logga-in') => {
  const h = location.hash.replace('#', '')
  return SIDOR.includes(h) ? h : nuvarande
}

// Rullar fram ett element, mjukt bara för den som inte bett om mindre rörelse.
export const rulla = (el: Element | null | undefined, block: ScrollLogicalPosition = 'nearest') => {
  const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches
  el?.scrollIntoView({ behavior: lugn ? 'auto' : 'smooth', block })
}
const spara = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* utan lagring fungerar appen ändå */ } }
const hamta = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }

// Tiden att ångra går att förlänga i inställningarna, för den som behöver mer tid (WCAG 2.2.1).
export const angraMs = () => (hamta('valv-angra') === '30' ? 30000 : 10000)
export const angraTid = () => (angraMs() === 30000 ? 'trettio sekunder' : 'tio sekunder')

/* Det som väntar på att ångra-tiden ska gå ut. Stängs appen, eller läggs telefonen undan, sparas det direkt
   i stället för att försvinna. Den som kommer tillbaka och trycker Ångra får veta att det redan är sparat. */
const vantande = new Map<number, () => unknown>()
export function skjutUpp(fn: () => unknown, ms = angraMs()): number {
  const id = window.setTimeout(() => { vantande.delete(id); fn() }, ms)
  vantande.set(id, fn)
  return id
}
// Avbryter det som väntar. Svarar false om det redan har sparats.
export function avbrytUppskjutet(id: number | null | undefined): boolean {
  if (id == null || !vantande.has(id)) return false
  clearTimeout(id); vantande.delete(id)
  return true
}
function sparaAlltSomVantar() {
  return [...vantande].map(([id, fn]) => { clearTimeout(id); vantande.delete(id); return fn() })
}
/* Före en utloggning: det som väntar sparas klart medan man fortfarande är inloggad, men aldrig längre än åtta sekunder. */
export const sparaVantande = async () => {
  await Promise.race([Promise.allSettled(sparaAlltSomVantar()), new Promise((r) => setTimeout(r, 8000))])
}
if (typeof window !== 'undefined') {
  addEventListener('pagehide', sparaAlltSomVantar)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sparaAlltSomVantar() })
}
// Hur länge ett meddelande utan Ångra visas: längre för en längre text, så att den hinner läsas.
const lasTid = (text: string) => Math.min(20000, Math.max(6000, text.split(/\s+/).length * 450))

export function AppProvider({ children }: { children: ReactNode }) {
  const [sida, setSida] = useState(lasHash)
  const sidaNu = useRef(sida)
  const [storlek, setStorlekState] = useState(() => Number(hamta('valv-storlek')) || 1)
  // Kvällsläget följer telefonens eller datorns inställning tills man har valt själv.
  const [kvall, setKvallState] = useState(() => {
    const val = hamta('valv-kvall')
    if (val === '1' || val === '0') return val === '1'
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
  })
  const [merTid, setMerTidState] = useState(() => hamta('valv-angra') === '30')
  const [angra, setAngra] = useState<Angra | null>(null)
  const [ring, setRing] = useState(false)

  useEffect(() => {
    // Bakåtknappen och länkar byter adressen först. Vill man stanna läggs den gamla adressen tillbaka.
    const f = () => {
      const ny = lasHash(sidaNu.current)
      if (ny !== sidaNu.current && !farLamna()) { history.pushState(null, '', '#' + sidaNu.current); return }
      sidaNu.current = ny
      setSida(ny)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  useEffect(() => { document.documentElement.dataset.size = String(storlek) }, [storlek])
  useEffect(() => { document.documentElement.dataset.theme = kvall ? 'kvall' : '' }, [kvall])

  useEffect(startaFormularhjalp, [])
  useEffect(startaFokushjalp, [])
  const forsta = useRef(true)
  useEffect(() => {
    if (forsta.current) { forsta.current = false; return }
    return fokusTillRubrik()
  }, [sida])

  const stangAngra = useCallback(() => setAngra(null), [])
  const angrat = useCallback(() => setAngra({ id: Date.now(), text: 'Ångrat. Allt är som innan.' }), [])
  const ga = (s: string) => {
    if (s !== sidaNu.current && !farLamna()) return
    sidaNu.current = s
    if (location.hash !== '#' + s) location.hash = s
    setSida(s)
    window.scrollTo({ top: 0 })
  }
  const app: App = {
    sida, ga, storlek, kvall, merTid,
    setMerTid: (b) => { setMerTidState(b); spara('valv-angra', b ? '30' : '10') },
    setStorlek: (n) => { setStorlekState(n); spara('valv-storlek', String(n)) },
    setKvall: (b) => { setKvallState(b); spara('valv-kvall', b ? '1' : '0') },
    meddela: (text, fn) => setAngra({ id: Date.now(), text, angra: fn }),
    meddelaFel: (text) => setAngra({ id: Date.now(), text, fel: true }),
    tystna: stangAngra,
    ringOss: () => setRing(true),
  }
  return (
    <AppCtx.Provider value={app}>
      {children}
      <AngraRuta angra={angra} stang={stangAngra} angrat={angrat} ms={merTid ? 30000 : 10000} />
      <RingOss oppen={ring} stang={() => setRing(false)} />
    </AppCtx.Provider>
  )
}

/* Ångra i tio sekunder, eller trettio för den som valt mer tid, i stället för "är du säker?". Säger vad som hände.
   Rutan försvinner när tiden att ångra är slut, så den lovar aldrig mer än handlingen väntar.
   Försvann knappen man tryckte på flyttas fokus till Ångra. */
function AngraRuta({ angra, stang, angrat, ms }: { angra: Angra | null; stang: () => void; angrat: () => void; ms: number }) {
  const knapp = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!angra) return
    if (angra.fel) return
    const id = setTimeout(stang, angra.angra ? Math.max(0, angra.id + ms - Date.now()) : lasTid(angra.text))
    return () => clearTimeout(id)
  }, [angra, stang, ms])
  useEffect(() => {
    if (!angra?.angra) return
    const id = requestAnimationFrame(() => {
      const aktiv = document.activeElement
      if (!aktiv || aktiv === document.body || !aktiv.isConnected) knapp.current?.focus()
    })
    return () => cancelAnimationFrame(id)
  }, [angra])
  return (
    <div aria-live={angra?.fel ? 'assertive' : 'polite'} className="utskrift-dold pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-4 md:bottom-8">
      <AnimatePresence>
        {angra && (
          <motion.div key={angra.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={t('normal')}
            className="pointer-events-auto relative w-full max-w-xl overflow-hidden rounded-card bg-primary p-4 pl-6 text-on-primary">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <p className="flex min-w-0 grow basis-56 items-start gap-4"><Ikon namn={angra.fel ? 'varning' : 'klar'} className="mt-0.5 size-6 shrink-0 text-brass" /><span className="min-w-0">{angra.text}</span></p>
              {angra.fel && (
                <button onClick={stang} className="ml-auto min-h-12 rounded-knapp border border-on-primary/40 px-5 font-bold">Stäng</button>
              )}
              {angra.angra && (
                <button ref={knapp} onClick={() => { if (angra.angra?.() !== false) angrat() }} className="ml-auto min-h-12 rounded-knapp border border-on-primary/40 px-5 font-bold">Ångra</button>
              )}
            </div>
            {angra.angra && (
              <motion.div className="absolute bottom-0 left-0 h-0.5 bg-brass" initial={{ width: '100%' }}
                animate={{ width: 0 }} transition={{ duration: ms / 1000, ease: 'linear' }} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function RingOss({ oppen, stang }: { oppen: boolean; stang: () => void }) {
  const { meddela } = useApp()
  return (
    <Dialog oppen={oppen} stang={stang} titelId="ring-titel">
      <h2 id="ring-titel" className="text-h3">Ring oss</h2>
      <p className="mt-3">En människa på Styrsam svarar vardagar 8–18. Vi hjälper dig med allt i appen och med frågor om styrelsearbetet.</p>
      <p className="mt-6 font-serif text-h3 tabular-nums">Numret läggs in före lansering</p>
      <p className="mt-2 text-help text-muted">I prototypen finns inget riktigt nummer. Du kan också be oss ringa upp dig.</p>
      <div className="mt-8 flex flex-col gap-3">
        <Knapp variant="primar" full onClick={() => { stang(); meddela('Tack. Vi ringer upp dig inom en timme på numret i din profil. I prototypen ringer ingen.') }}>Be oss ringa upp mig</Knapp>
        <Knapp variant="lank" onClick={stang}>Stäng</Knapp>
      </div>
    </Dialog>
  )
}

export { tempo }
