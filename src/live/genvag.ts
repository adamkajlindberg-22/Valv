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
