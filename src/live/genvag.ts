import { klockan } from './text'

// Småsaker som Idag behöver från sidor som hämtas först senare.

export const OPPNA_PROTOKOLL = 'valv-oppna-protokoll'
export const FRAGA_OM = 'valv-revisor-fraga'
// När Ny i styrelsen har öppnats en gång försvinner raden på Idag, på den här enheten.
export const NY_SEDD = 'valv-ny-sedd'
export const nySedd = (personId: string) => { try { return localStorage.getItem(NY_SEDD) === personId } catch { return true } }

export const veckodag = (datum: string, ar = false) => new Date(datum + 'T12:00:00')
  .toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', ...(ar ? { year: 'numeric' } : {}) })
const stor = (t: string) => t.replace(/^./, (c) => c.toUpperCase())
export const moteRubrik = (m: { datum: string; tid: string }) => `${stor(veckodag(m.datum))} klockan ${klockan(m.tid)}`

// Sök leder till själva träffen: raden på sidan man kommer till. Sidorna märker sina rader med data-traff, och här väntar
// appen in raden, fäller ut det den ligger i, rullar dit och markerar den en stund.
let traff = ''
let vakt: MutationObserver | null = null
export const traffVantar = () => traff
export function visaTraff(id: string) {
  traff = id
  vakt?.disconnect()
  const slut = window.setTimeout(() => { vakt?.disconnect(); traff = '' }, 12000)
  const leta = () => {
    const rad = document.querySelector<HTMLElement>(`[data-traff="${CSS.escape(id)}"]`)
    if (!rad) return
    vakt?.disconnect(); clearTimeout(slut); traff = ''
    for (let e = rad.closest('details'); e; e = e.parentElement?.closest('details') ?? null) e.open = true
    window.setTimeout(() => {
      rad.scrollIntoView({ block: 'center' })
      rad.classList.add('traff-lyser')
      if (!rad.hasAttribute('tabindex')) rad.tabIndex = -1
      rad.focus({ preventScroll: true })
      window.setTimeout(() => rad.classList.remove('traff-lyser'), 3000)
    }, 80)
  }
  vakt = new MutationObserver(leta)
  vakt.observe(document.body, { childList: true, subtree: true })
}
