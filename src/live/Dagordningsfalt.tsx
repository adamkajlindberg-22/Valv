import { useLayoutEffect, useRef } from 'react'
import { Ikon, inmatning, Knapp } from '../ui'

// En punkt kan vara lång. Fältet växer med texten, så att hela punkten syns också på en smal telefon.
function Punktfalt({ varde, andra, tips }: { varde: string; andra: (v: string) => void; tips: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [varde])
  return <textarea ref={ref} rows={1} maxLength={200} className={`${inmatning} block resize-none overflow-hidden`} value={varde} placeholder={tips}
    onChange={(e) => andra(e.target.value.replace(/\n/g, ' '))} />
}

// Dagordningen att ändra: punkterna i ordning, flytta upp, ta bort och lägg till. Styrelsemötet och stämman använder samma.
// En ny punkt hamnar före den punkt som brukar stå sist (fore).
export function Dagordningsfalt({ punkter, andra, fore, tips = 'Vad som ska tas upp' }: { punkter: string[]; andra: (p: string[]) => void; fore: RegExp; tips?: string }) {
  const laggTill = () => {
    const i = punkter.findIndex((x) => fore.test(x.trim()))
    andra(i < 0 ? [...punkter, ''] : [...punkter.slice(0, i), '', ...punkter.slice(i)])
  }
  const flyttaUpp = (n: number) => { const ny = [...punkter]; [ny[n], ny[n - 1]] = [ny[n - 1], ny[n]]; andra(ny) }
  return (
    <>
      <ol className="mt-4 space-y-3">
        {punkter.map((p, n) => (
          <li key={n} className="flex items-start gap-2 sm:gap-3" data-test="mote-punkt">
            <span className="mt-2.5 w-7 shrink-0 text-right font-serif text-h4 tabular-nums text-muted" aria-hidden="true">{n + 1}</span>
            <label className="block min-w-0 flex-1">
              <span className="sr-only">Punkt {n + 1}</span>
              <Punktfalt varde={p} tips={tips} andra={(v) => andra(punkter.map((x, k) => (k === n ? v : x)))} />
            </label>
            <button type="button" disabled={n === 0} onClick={() => flyttaUpp(n)} aria-label={`Flytta upp punkt ${n + 1}`}
              className="grid size-12 shrink-0 place-items-center rounded-full border border-line bg-card disabled:opacity-40"><Ikon namn="pil" className="size-5 -rotate-90" /></button>
            <button type="button" onClick={() => andra(punkter.filter((_, k) => k !== n))} aria-label={`Ta bort punkt ${n + 1}`}
              className="grid size-12 shrink-0 place-items-center rounded-full border border-line bg-card"><Ikon namn="stang" className="size-5" /></button>
          </li>
        ))}
      </ol>
      <div className="mt-4"><Knapp onClick={laggTill}>Lägg till en punkt</Knapp></div>
    </>
  )
}
