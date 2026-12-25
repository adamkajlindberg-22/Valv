import type { ReactNode } from 'react'
import { Ikon } from '../ui'
import { lokalIdag } from './data'
import { dagarText, dagarTill, kr } from './text'
import { dagensVinkel, initialer, MANADER, manadsVinkel, platser, prickar, punkt, tioArsplan } from './bilder.ts'

// Årets klocka, samma som hänger på vinden i huset. Varje prick är en uppgift och visaren står på i dag.
// Månaderna som har något är knappar som visar bara den månaden i listan.
export function Arsklocka({ uppgifter, vald, valj }: { uppgifter: { id: string; text: string; datum: string }[]; vald: number | null; valj: (m: number | null) => void }) {
  const idag = lokalIdag()
  const alla = prickar(uppgifter, idag)
  const iManad = (m: number) => uppgifter.filter((u) => Number(u.datum.slice(5, 7)) - 1 === m)
  const narmast = [...uppgifter].filter((u) => u.datum >= idag).sort((a, b) => a.datum.localeCompare(b.datum))[0]
  const visar = dagensVinkel(idag)
  const d = narmast ? dagarTill(narmast.datum) : 0
  const antal = vald == null ? 0 : iManad(vald).length
  const [vx, vy] = vald == null ? [0, 0] : punkt(vald * 30, 47), [wx, wy] = vald == null ? [0, 0] : punkt(vald * 30 + 30, 47)
  return (
    <div className="utskrift-dold" data-test="arsklocka">
      <div className="arsklocka" role="group" aria-label="Årets klocka. Välj en månad för att bara se den.">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="tavla" cx="50" cy="50" r="49" />
          {vald != null && <path className="tarta" d={`M50 50 L${vx} ${vy} A47 47 0 0 1 ${wx} ${wy} Z`} />}
          <circle className="mitten" cx="50" cy="50" r="23.5" />
          {MANADER.map((_, m) => { const [x, y] = punkt(m * 30, 48.4), [a, b] = punkt(m * 30, 45.6); return <line key={m} className="streck" x1={x} y1={y} x2={a} y2={b} /> })}
          <g className="visare" transform={`rotate(${visar} 50 50)`}><line x1="50" y1="12.5" x2="50" y2="7" /><path d="M50 2.2 L52 9 L48 9 Z" /></g>
          {alla.map((p) => { const [x, y] = punkt(p.vinkel, 44.2 - p.rad * 4.3); return <circle key={p.id} className={`prick ${p.sort}`} cx={x} cy={y} r="1.75" /> })}
        </svg>
        {MANADER.map((namn, m) => {
          const [x, y] = punkt(manadsVinkel(m), 33), n = iManad(m).length, stil = { left: `${x}%`, top: `${y}%` }
          return n > 0
            ? <button key={m} type="button" className="manad" style={stil} aria-pressed={vald === m} onClick={() => valj(vald === m ? null : m)}><span aria-hidden="true">{namn.slice(0, 3).toLowerCase()}</span><span className="sr-only">{namn}, {n === 1 ? 'en uppgift' : `${n} uppgifter`}</span></button>
            : <span key={m} className="manad tom" style={stil} aria-hidden="true">{namn.slice(0, 3).toLowerCase()}</span>
        })}
        <div className="klocktext" aria-live="polite">
          {vald != null ? <><strong>{MANADER[vald]}</strong><span>{antal === 1 ? 'en uppgift' : `${antal} uppgifter`}</span></>
            : narmast ? <><span>Närmast</span><strong>{d === 0 ? 'i dag' : `om ${dagarText(d)}`}</strong></> : <strong>{uppgifter.length === 1 ? 'En sak är sen' : `${uppgifter.length} är sena`}</strong>}
        </div>
      </div>
      <p className="mt-3 text-center text-help text-muted">Visaren står på i dag.{alla.some((p) => p.sort === 'senare') && ' En ihålig prick är mer än ett år bort.'}</p>
    </div>
  )
}

export type Plats = { id: string; namn: string; lage: 'ja' | 'nej' | 'vantar' | 'utan' }
// Styrelsebordet uppifrån, med en stol för var och en. Namnen och svaren står alltid i text under bilden.
export function Bordet({ stolar, rubrik, under }: { stolar: Plats[]; rubrik: string; under: ReactNode }) {
  if (stolar.length < 3 || stolar.length > 12) return null
  const p = platser(stolar.length, 41, 37)
  return (
    <div className="bordet" aria-hidden="true" data-test="bordet">
      <div className="skiva"><strong>{rubrik}</strong><span>{under}</span></div>
      {stolar.map((s, i) => (
        <span key={s.id} className={`stol ${s.lage}`} style={{ left: `${50 + p[i].x}%`, top: `${50 + p[i].y}%` }}>
          {initialer(s.namn)}
          {(s.lage === 'ja' || s.lage === 'nej') && <i><Ikon namn={s.lage === 'ja' ? 'klar' : 'stang'} className="size-3.5" /></i>}
        </span>
      ))}
    </div>
  )
}

// Planen år för år, så att ett tungt år syns i tid. Beloppen står också i listan under.
export function TioArsplan({ arbeten, arNu }: { arbeten: { ar: number | null; kostnad: number | null }[]; arNu: number }) {
  const rader = tioArsplan(arbeten, arNu), max = Math.max(...rader.map((r) => r.kostnad))
  if (rader.filter((r) => r.antal > 0).length < 2 || max === 0) return null
  return (
    <figure data-test="tioarsplan">
      <figcaption className="text-help text-muted">Ungefärlig kostnad per år</figcaption>
      <div className="staplar" aria-hidden="true">
        {rader.map((r) => (
          <div key={r.ar} className={r.antal ? 'har' : ''}>
            <div className="stapelyta">
              {r.kostnad > 0 && <b className={r.kostnad === max ? 'storst' : ''}>{kr(r.kostnad)}</b>}
              {r.kostnad > 0 ? <i style={{ height: `${Math.max(3, (r.kostnad / max) * 100)}%` }} /> : r.antal > 0 ? <i className="okand" /> : null}
            </div>
            <span><em>{String(r.ar).slice(0, 2)}</em>{String(r.ar).slice(2)}</span>
          </div>
        ))}
      </div>
      {rader.some((r) => r.antal > 0 && r.kostnad === 0) && <p className="mt-3 text-help text-muted">En streckad ruta är ett arbete utan angiven kostnad.</p>}
    </figure>
  )
}
