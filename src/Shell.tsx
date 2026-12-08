import { useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Ikon, Lankkort, Logo, useApp } from './ui'
import { forening } from './data'
import { t } from './motion'

// De sex huvudvalen, alltid i samma ordning.
export const HUVUDVAL = [
  { id: 'idag', namn: 'Idag', ikon: 'idag', text: 'Det viktigaste just nu' },
  { id: 'moten', namn: 'Möten', ikon: 'moten', text: 'Kallelser, protokoll och beslut' },
  { id: 'minne', namn: 'Föreningens minne', ikon: 'minne', text: 'Arkivet och Fråga Valv' },
  { id: 'huset', namn: 'Huset', ikon: 'huset', text: 'Underhållsplanen år för år' },
  { id: 'ekonomi', namn: 'Ekonomi', ikon: 'ekonomi', text: 'Budget, attest, räntor och larm' },
  { id: 'medlemmar', namn: 'Medlemmar', ikon: 'medlemmar', text: 'Ärenden, register och utskick' },
]
const tillhor: Record<string, string> = { justering: 'moten', arshjulet: 'idag', fraga: 'minne', arenden: 'medlemmar', profil: 'ekonomi', registret: 'medlemmar', stamman: 'moten', arsredovisning: 'ekonomi', avtal: 'huset', 'kom-igang': 'meny', brevet: 'idag', forsaljning: 'medlemmar', offerter: 'huset' }

export function Installningar({ stor = false }: { stor?: boolean }) {
  const { storlek, setStorlek, kvall, setKvall } = useApp()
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
              className={`flex min-h-12 flex-1 items-center justify-center rounded-full border font-serif font-semibold transition-colors duration-[120ms] ${s.klass} ${storlek === s.n ? 'border-ink bg-primary text-on-primary' : 'border-line bg-card'}`}>
              A
            </button>
          ))}
        </div>
      </div>
      <button role="switch" aria-checked={kvall} onClick={() => setKvall(!kvall)}
        className="flex min-h-12 w-full items-center gap-3 rounded-full border border-line bg-card px-4 text-left">
        <Ikon namn="mane" className="size-5" />
        <span className="flex-1">Kvällsläge</span>
        <span className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-[120ms] ${kvall ? 'border-ok bg-ok' : 'border-kontroll bg-line'}`}>
          <motion.span className="absolute top-[3px] size-5 rounded-full bg-card shadow-[0_0_0_1px_var(--c-kontroll)]" animate={{ left: kvall ? 23 : 3 }} transition={t('snabb')} />
        </span>
      </button>
    </div>
  )
}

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
  return (
    <nav aria-label="Huvudmeny" className={`sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r border-line bg-bg md:flex ${hopfalld ? 'w-24' : 'w-72'} transition-[width] duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)]`}>
      <div className={`flex items-center gap-2 px-6 pb-6 pt-8 ${hopfalld ? 'justify-center px-2' : ''}`}>
        {hopfalld ? <Ikon namn="minne" className="size-8 text-brass" /> : <Logo />}
      </div>
      {!hopfalld && (
        <div className="mx-6 mb-6 border-y border-line py-3">
          <p className="font-bold">{forening.namn}</p>
          <p className="text-help text-muted">Exempelförening</p>
        </div>
      )}
      <ul className="flex-1 space-y-1 px-3">
        {HUVUDVAL.map((v) => {
          const ar = aktiv === v.id
          return (
            <li key={v.id}>
              <button onClick={() => ga(v.id)} aria-current={ar ? 'page' : undefined} title={hopfalld ? v.namn : undefined}
                className={`relative flex min-h-14 w-full items-center gap-3 rounded-[12px] px-4 text-left transition-colors duration-[120ms] hover:bg-card ${ar ? 'bg-card font-bold' : ''} ${hopfalld ? 'justify-center' : ''}`}>
                {ar && <motion.span layoutId="aktivlinje" className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-brass" transition={t('normal')} />}
                <Ikon namn={v.ikon} className="size-6 shrink-0" />
                <span className={hopfalld ? 'sr-only' : ''}>{v.namn}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className={`space-y-4 p-6 ${hopfalld ? 'px-3' : ''}`}>
        {!hopfalld && <Installningar />}
        <RingOssKnapp />
        <button onClick={vaxla} className="hidden min-h-12 w-full items-center justify-center gap-2 rounded-full text-help text-muted md:flex lg:hidden">
          <Ikon namn={hopfalld ? 'pil' : 'tillbaka'} className="size-4" />
          {hopfalld ? 'Visa menyn' : 'Fäll ihop menyn'}
        </button>
        {!hopfalld && (
          <button onClick={() => ga('kom-igang')} className="block min-h-12 w-full text-center text-help text-muted underline decoration-brass underline-offset-4">
            Kom igång på en kväll
          </button>
        )}
        {!hopfalld && (
          <button onClick={() => ga('kopplingar')} className="block min-h-12 w-full text-center text-help text-muted underline decoration-brass underline-offset-4">
            Kopplingar
          </button>
        )}
        {!hopfalld && (
          <button onClick={() => ga('designsystem')} className="block min-h-12 w-full text-center text-help text-muted underline decoration-brass underline-offset-4">
            Designsystemet
          </button>
        )}
      </div>
    </nav>
  )
}

// Mobil: tre stora knappar längst ner.
function Bottenmeny() {
  const { sida, ga } = useApp()
  const val = [
    { id: 'idag', namn: 'Idag', ikon: 'idag' },
    { id: 'fraga', namn: 'Fråga Valv', ikon: 'fraga' },
    { id: 'meny', namn: 'Meny', ikon: 'meny' },
  ]
  const aktiv = sida === 'idag' || sida === 'arshjulet' ? 'idag' : sida === 'fraga' ? 'fraga' : 'meny'
  return (
    <nav aria-label="Huvudmeny" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg md:hidden">
      <ul className="grid grid-cols-3">
        {val.map((v) => (
          <li key={v.id}>
            <button onClick={() => ga(v.id)} aria-current={aktiv === v.id ? 'page' : undefined}
              className={`relative flex min-h-20 w-full flex-col items-center justify-center gap-1 ${aktiv === v.id ? 'font-bold' : 'text-muted'}`}>
              {aktiv === v.id && <motion.span layoutId="bottenlinje" className="absolute top-0 h-0.5 w-12 rounded-full bg-brass" transition={t('normal')} />}
              <Ikon namn={v.ikon} className="size-7" />
              <span className="text-help">{v.namn}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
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
        <main id="innehall" tabIndex={-1} className="mx-auto focus:outline-none w-full max-w-3xl px-5 pb-36 pt-8 md:px-10 md:pb-16 md:pt-14">{children}</main>
      </div>
      <Bottenmeny />
    </div>
  )
}

// Valv som en ikon bland de andra på telefonen, utan någon appbutik.
function Hemskarm() {
  const [oppen, setOppen] = useState(false)
  return (
    <div className="mt-3 rounded-[12px] border border-line bg-card">
      <button onClick={() => setOppen(!oppen)} aria-expanded={oppen} className="flex min-h-16 w-full items-center gap-4 p-5 text-left">
        <Ikon namn="idag" className="size-8 shrink-0 text-brass" />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-h4 font-semibold">Lägg Valv på hemskärmen</span>
          <span className="block text-help text-muted">Då öppnar du Valv som vilken app som helst.</span>
        </span>
        <Ikon namn="pil" className={`size-5 shrink-0 text-muted transition-transform duration-[220ms] ${oppen ? 'rotate-90' : ''}`} />
      </button>
      {oppen && (
        <div className="grid gap-6 border-t border-line p-5 sm:grid-cols-2">
          <div>
            <p className="font-bold">På iPhone</p>
            <ol className="mt-2 list-decimal space-y-1 pl-6">
              <li>Öppna Valv i Safari.</li>
              <li>Tryck på dela-knappen, rutan med en pil uppåt.</li>
              <li>Välj Lägg till på hemskärmen.</li>
            </ol>
          </div>
          <div>
            <p className="font-bold">På Android</p>
            <ol className="mt-2 list-decimal space-y-1 pl-6">
              <li>Öppna Valv i Chrome.</li>
              <li>Tryck på de tre prickarna uppe till höger.</li>
              <li>Välj Lägg till på startskärmen.</li>
            </ol>
          </div>
        </div>
      )}
    </div>
  )
}

// Mobilens Meny: de sex huvudvalen som stora kort i samma ordning.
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
              <span className="flex-1">
                <span className="block font-serif text-h4 font-semibold">{v.namn}</span>
                <span className="block text-help text-muted">{v.text}</span>
              </span>
              <Ikon namn="pil" className="size-5 text-muted" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-8 space-y-3">
        <Lankkort ikon="brev" titel="Måndagsbrevet" text="Veckan på en sida, med e-post eller på papper." onClick={() => ga('brevet')} />
        <Lankkort ikon="dokument" titel="Kom igång på en kväll" text="Så flyttar en ny förening in i Valv." onClick={() => ga('kom-igang')} />
      </div>
      <Hemskarm />
      <div className="mt-10 space-y-4 border-t border-line pt-8">
        <Installningar stor />
        <RingOssKnapp />
        <button onClick={() => ga('kopplingar')} className="block w-full min-h-12 text-center text-help text-muted underline decoration-brass underline-offset-4">
          Kopplingar till andra system
        </button>
        <button onClick={() => ga('designsystem')} className="block w-full min-h-12 text-center text-help text-muted underline decoration-brass underline-offset-4">
          Designsystemet
        </button>
      </div>
    </div>
  )
}
