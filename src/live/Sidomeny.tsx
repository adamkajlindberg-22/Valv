import { useEffect, useRef, useState } from 'react'
import { Ikon, Logo, useApp } from '../ui'
import { MENY, menyFor } from './Sidor'
import type { Mig } from './data'

const FRAGA = '(min-width: 1024px)'
// Sant på en dator eller en liggande surfplatta, där sidomenyn får plats. Bara den ena menyn finns då på sidan.
export function useBred() {
  const [bred, setBred] = useState(() => typeof matchMedia === 'function' && matchMedia(FRAGA).matches)
  useEffect(() => {
    const m = matchMedia(FRAGA)
    const f = () => setBred(m.matches)
    f(); m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return bred
}

type Val = { id: string; namn: string; ikon: string }

// Sidomenyn på datorn. De fyra huvudvalen står överst, som på telefonen, och under dem ligger menyns områden.
// Området man är i är utfällt. Allt i Styrsam är då högst två tryck bort.
export function Sidomeny({ sida, aktiv, val, mig, admin, loggaUt }: { sida: string; aktiv: string; val: Val[]; mig: Mig; admin: boolean; loggaUt: () => void }) {
  const { ga } = useApp()
  const har = MENY.find((g) => g.rader.some((r) => r.till === (UNDER[sida] ?? sida)))?.id ?? null
  const [oppen, setOppen] = useState<string | null>(har)
  useEffect(() => { if (har) setOppen(har) }, [har])
  // På en låg skärm får inte allt plats. Då rullar menyn, inte sidan, så att den valda sidan eller det man nyss öppnade syns.
  const ruta = useRef<HTMLDivElement>(null), forra = useRef('')
  useEffect(() => {
    const m = ruta.current, vald = m?.querySelector('[aria-current]'), omrade = m?.querySelector('details[open]')
    const mal = forra.current === sida && omrade && !omrade.contains(vald ?? null) ? omrade : vald
    forra.current = sida
    if (!m || !mal) return
    const a = m.getBoundingClientRect(), b = mal.getBoundingClientRect(), luft = 24
    if (b.bottom > a.bottom - luft) m.scrollTop += Math.min(b.bottom - a.bottom + luft, b.top - a.top - luft)
    else if (b.top < a.top + luft) m.scrollTop += b.top - a.top - luft
  }, [sida, oppen])
  const lank = (till: string) => ({
    href: `#${till}`, 'aria-current': sida === till ? 'page' as const : UNDER[sida] === till ? 'true' as const : undefined,
    onClick: (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); ga(till) },
  })
  return (
    <div ref={ruta} className="rals utskrift-dold" data-test="sidomeny">
      <div className="shrink-0 px-5 pb-2 pt-6"><Logo /></div>
      {mig.foreningar.length > 1
        ? <button data-test="byt-forening" onClick={() => { ga('meny'); setTimeout(() => document.getElementById('dina-foreningar')?.scrollIntoView({ block: 'start' }), 60) }} className="rals-val shrink-0 font-bold">
            <span className="min-w-0 truncate">{mig.forening?.namn}</span><span className="sr-only">. Byt förening</span><Ikon namn="pil" className="size-4 shrink-0" />
          </button>
        : <p className="shrink-0 truncate px-5 pb-2">{mig.forening?.namn}</p>}
      <nav aria-label="Huvudmeny" className="mt-3 shrink-0">
        {val.map((v) => (
          <button key={v.id} onClick={() => ga(v.id)} aria-current={(v.id === 'meny' ? sida === 'meny' : aktiv === v.id) ? 'page' : undefined} className="rals-val">
            <Ikon namn={v.ikon} className="size-6 shrink-0 text-ljus" />{v.namn}
          </button>
        ))}
      </nav>
      <nav aria-label="Alla sidor" className="mt-4 shrink-0 border-t border-white/10 py-4">
        <a {...lank('sok')} className="rals-val"><Ikon namn="sok" className="size-6 shrink-0 text-ljus" />Sök</a>
        {menyFor(!!mig.forening?.samfallighet).map((g) => (
          <details key={g.id} className="egen" open={oppen === g.id}>
            <summary className="rals-val cursor-pointer list-none" onClick={(e) => { e.preventDefault(); setOppen(oppen === g.id ? null : g.id) }}>
              <Ikon namn="pil" className={`size-5 shrink-0 transition-transform duration-200 ${oppen === g.id ? 'rotate-90' : ''}`} />{g.rubrik}
            </summary>
            <ul className="pb-2">
              {g.rader.map((r) => <li key={r.till}><a {...lank(r.till)} className="rals-val rals-under">{KORTA[r.till] ?? r.titel}</a></li>)}
            </ul>
          </details>
        ))}
        {admin && <a {...lank('drift')} className="rals-val"><Ikon namn="verktyg" className="size-6 shrink-0 text-ljus" />Styrsams drift</a>}
      </nav>
      <div className="mt-auto shrink-0 border-t border-white/10 px-5 pb-5 pt-3">
        <p className="truncate text-help">{mig.namn}</p>
        <button onClick={loggaUt} className="inline-flex min-h-12 items-center font-bold underline decoration-1 underline-offset-4">Logga ut</button>
      </div>
    </div>
  )
}
// Sidor som ligger under en annan sida i menyn.
const UNDER: Record<string, string> = { abonnemang: 'foreningen', overlamning: 'foreningen', underlag: 'moten' }
// Namn som inte får plats på en rad i sidomenyn.
const KORTA: Record<string, string> = { forvaltning: 'Förvaltningsberättelsen', tycktill: 'Tyck till' }
