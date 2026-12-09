import { useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Ikon, Installningar, Lankkort, Logo, Markning, Sidhuvud, useApp } from './ui'
import { forening } from './data'
import { t } from './motion'

export { Installningar }

/* ---------- Finns i dag eller Planerat ---------- */
// Samma lilla märke överallt i prototypen. Finns i dag: fungerar redan i den riktiga appen.
export function Lage({ finns = false }: { finns?: boolean }) {
  return finns
    ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Finns i dag</Markning>
    : <Markning>Planerat</Markning>
}

// Märket Planerat med en kort förklaring bredvid.
export function Planerat({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <Lage />
      <span className="text-help text-muted">{children}</span>
    </div>
  )
}

// De sex huvudvalen, alltid i samma ordning.
export const HUVUDVAL = [
  { id: 'idag', namn: 'Idag', ikon: 'idag', text: 'Det viktigaste just nu' },
  { id: 'moten', namn: 'Möten', ikon: 'moten', text: 'Kallelser, protokoll och beslut' },
  { id: 'minne', namn: 'Föreningens minne', ikon: 'minne', text: 'Arkivet och Fråga Styrsam' },
  { id: 'huset', namn: 'Huset', ikon: 'huset', text: 'Underhållsplanen och avtalen' },
  { id: 'ekonomi', namn: 'Ekonomi', ikon: 'ekonomi', text: 'Attest och Bedrägerivakten' },
  { id: 'medlemmar', namn: 'Medlemmar', ikon: 'medlemmar', text: 'Ärenden, register och utskick' },
]
// Samma val under huvudvalen på dator och i mobilens meny.
export const OVRIGA = [
  { id: 'brevet', namn: 'Måndagsbrevet', ikon: 'brev', text: 'Veckan på en sida, med e-post eller på papper.' },
  { id: 'kom-igang', namn: 'Kom igång på en kväll', ikon: 'dokument', text: 'Så flyttar en ny förening in i Styrsam.' },
  { id: 'kopplingar', namn: 'Kopplingar', ikon: 'koppling', text: 'Det Styrsam hämtar från andra system.' },
  { id: 'installningar', namn: 'Inställningar', ikon: 'klocka', text: 'Textstorlek, kvällsläge och tid att ångra.' },
  { id: 'om', namn: 'Om Styrsam', ikon: 'profil', text: 'Vilka vi är, era uppgifter och priset.' },
]
const tillhor: Record<string, string> = { justering: 'moten', arshjulet: 'idag', fraga: 'minne', arenden: 'medlemmar', profil: 'ekonomi', registret: 'medlemmar', stamman: 'moten', arsredovisning: 'ekonomi', avtal: 'huset', forsaljning: 'medlemmar', offerter: 'huset' }

function RingOssKnapp() {
  const { ringOss } = useApp()
  return (
    <button onClick={ringOss} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-brass/60 bg-card px-4 font-bold">
      <Ikon namn="telefon" className="size-5 text-brass" />
      Ring oss
    </button>
  )
}

function Sidomeny({ hopfalld, vaxla }: { hopfalld: boolean; vaxla: () => void }) {
  const { sida, ga } = useApp()
  const aktiv = tillhor[sida] ?? sida
  const val = (v: { id: string; namn: string; ikon: string }, liten = false) => {
    const ar = aktiv === v.id
    return (
      <li key={v.id}>
        <button onClick={() => ga(v.id)} aria-current={ar ? 'page' : undefined} title={hopfalld ? v.namn : undefined}
          className={`relative flex w-full items-center gap-3 rounded-[12px] px-4 text-left transition-colors duration-[120ms] hover:bg-card ${liten ? 'min-h-12' : 'min-h-14'} ${ar ? 'bg-card font-bold' : ''} ${hopfalld ? 'justify-center' : ''}`}>
          {ar && <motion.span layoutId="aktivlinje" className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-brass" transition={t('normal')} />}
          <Ikon namn={v.ikon} className={`${liten ? 'size-5' : 'size-6'} shrink-0`} />
          <span className={hopfalld ? 'sr-only' : liten ? 'text-help' : ''}>{v.namn}</span>
        </button>
      </li>
    )
  }
  return (
    <nav aria-label="Huvudmeny" className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-bg md:flex ${hopfalld ? 'w-24' : 'w-72'} transition-[width] duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)]`}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={`px-6 pb-3 pt-5 ${hopfalld ? 'flex justify-center px-2' : ''}`}>
          {hopfalld ? <Ikon namn="minne" className="size-8 text-brass" /> : <><Logo /><p className="mt-1 text-help text-muted">{forening.namn}, påhittad</p></>}
        </div>
        <ul className="space-y-1 px-3">{HUVUDVAL.map((v) => val(v))}</ul>
        <ul className="mt-3 space-y-0.5 border-t border-line px-3 pb-4 pt-3">{OVRIGA.map((v) => val(v, true))}</ul>
      </div>
      <div className={`shrink-0 space-y-2 border-t border-line p-4 ${hopfalld ? 'px-3' : ''}`}>
        <RingOssKnapp />
        <button onClick={vaxla} className="hidden min-h-12 w-full items-center justify-center gap-2 rounded-full text-help text-muted md:flex lg:hidden">
          <Ikon namn={hopfalld ? 'pil' : 'tillbaka'} className="size-4" />
          {hopfalld ? 'Visa menyn' : 'Fäll ihop menyn'}
        </button>
      </div>
    </nav>
  )
}

// Mobil: tre stora knappar längst ner. Ring oss finns alltid nära till hands.
function Bottenmeny() {
  const { sida, ga, ringOss } = useApp()
  const aktiv = sida === 'idag' || sida === 'arshjulet' ? 'idag' : 'meny'
  const knapp = 'relative flex min-h-20 w-full flex-col items-center justify-center gap-1'
  return (
    <nav aria-label="Huvudmeny" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg md:hidden">
      <ul className="grid grid-cols-3">
        {[{ id: 'idag', namn: 'Idag', ikon: 'idag' }, { id: 'meny', namn: 'Meny', ikon: 'meny' }].map((v) => (
          <li key={v.id}>
            <button onClick={() => ga(v.id)} aria-current={aktiv === v.id ? 'page' : undefined}
              className={`${knapp} ${aktiv === v.id ? 'font-bold' : 'text-muted'}`}>
              {aktiv === v.id && <motion.span layoutId="bottenlinje" className="absolute top-0 h-0.5 w-12 rounded-full bg-brass" transition={t('normal')} />}
              <Ikon namn={v.ikon} className="size-7" />
              <span className="text-help">{v.namn}</span>
            </button>
          </li>
        ))}
        <li>
          <button onClick={ringOss} className={`${knapp} text-muted`}>
            <Ikon namn="telefon" className="size-7" />
            <span className="text-help">Ring oss</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}

// Lugn rad överst på varje sida i prototypen, så att ingen tror att allt redan finns.
function Prototyprad() {
  return (
    <div className="utskrift-dold border-b border-line bg-card px-5 py-3 md:px-10">
      <p className="mx-auto max-w-3xl text-help leading-relaxed">
        Påhittad förening. Det som är märkt <Lage finns /> fungerar redan. Resten är planerat. Exemplet visar en dag i december 2026.
      </p>
    </div>
  )
}

export function Skal({ children }: { children: ReactNode }) {
  const [hopfalld, setHopfalld] = useState(false)
  return (
    <div className="flex min-h-dvh">
      <Sidomeny hopfalld={hopfalld} vaxla={() => setHopfalld(!hopfalld)} />
      <div className="min-w-0 flex-1">
        <div className="utskrift-dold flex items-center justify-between border-b border-line px-5 py-3 md:hidden">
          <Logo />
          <span className="text-help text-muted">{forening.namn}</span>
        </div>
        <Prototyprad />
        <main id="innehall" tabIndex={-1} className="mx-auto focus:outline-none w-full max-w-3xl px-5 pb-36 pt-8 md:px-10 md:pb-16 md:pt-12">{children}</main>
      </div>
      <Bottenmeny />
    </div>
  )
}

// Styrsam som en ikon bland de andra på telefonen, utan någon appbutik.
function Hemskarm() {
  const [oppen, setOppen] = useState(false)
  return (
    <div className="mt-10 rounded-[12px] border border-line bg-card">
      <button onClick={() => setOppen(!oppen)} aria-expanded={oppen} className="flex min-h-16 w-full items-center gap-4 p-5 text-left">
        <Ikon namn="idag" className="size-8 shrink-0 text-brass" />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-h4 font-semibold">Lägg Styrsam på hemskärmen</span>
          <span className="block text-help text-muted">Då öppnar du Styrsam som vilken app som helst.</span>
        </span>
        <Ikon namn="pil" className={`size-5 shrink-0 text-muted transition-transform duration-[220ms] ${oppen ? 'rotate-90' : ''}`} />
      </button>
      {oppen && (
        <div className="grid gap-6 border-t border-line p-5 sm:grid-cols-2">
          <div>
            <p className="font-bold">På iPhone</p>
            <ol className="mt-2 list-decimal space-y-1 pl-6">
              <li>Öppna Styrsam i Safari.</li>
              <li>Tryck på dela-knappen, rutan med en pil uppåt.</li>
              <li>Välj Lägg till på hemskärmen.</li>
            </ol>
          </div>
          <div>
            <p className="font-bold">På Android</p>
            <ol className="mt-2 list-decimal space-y-1 pl-6">
              <li>Öppna Styrsam i Chrome.</li>
              <li>Tryck på de tre prickarna uppe till höger.</li>
              <li>Välj Lägg till på startskärmen.</li>
            </ol>
          </div>
        </div>
      )}
    </div>
  )
}

// Mobilens Meny: samma val som sidomenyn på dator, i samma ordning.
export function Meny() {
  const { ga } = useApp()
  return (
    <div>
      <h1 className="mb-6 text-h2">Meny</h1>
      <ul className="space-y-3">
        {HUVUDVAL.map((v) => (
          <li key={v.id}>
            <button onClick={() => ga(v.id)} className="flex min-h-20 w-full items-center gap-4 rounded-[12px] border border-line bg-card px-5 py-4 text-left">
              <Ikon namn={v.ikon} className="size-8 shrink-0 text-brass" />
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-h4 font-semibold">{v.namn}</span>
                <span className="block text-help text-muted">{v.text}</span>
              </span>
              <Ikon namn="pil" className="size-5 text-muted" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-8 space-y-3">
        {OVRIGA.map((v) => <Lankkort key={v.id} ikon={v.ikon} titel={v.namn} text={v.text} onClick={() => ga(v.id)} />)}
      </div>
      <div className="mt-10 border-t border-line pt-8">
        <RingOssKnapp />
      </div>
    </div>
  )
}

// Inställningarna har en egen sida, så att menyn får plats även på mindre skärmar.
export function InstallningarSida() {
  const { ga } = useApp()
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Inställningar" ingress="Gör Styrsam bekvämt att läsa. Valen sparas på den här enheten." />
      <div className="max-w-md"><Installningar stor /></div>
      <Hemskarm />
    </div>
  )
}
