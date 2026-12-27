/* Telefonens egen delning: Meddelanden, mejl, WhatsApp och det man annars har. Bara på pekskärm, för på en dator är
   det tydligare att kopiera. Vart det skickas, och om det skickas, vet Styrsam inte, så det sägs heller aldrig. */
export type Delning = { titel?: string; text?: string; url?: string }

export const kanDela = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches

/* Sant när delningen öppnades, även om man sedan ångrade sig. Falskt när telefonen sa nej. */
export async function dela({ titel, text, url }: Delning): Promise<boolean> {
  try {
    await navigator.share({ ...(titel ? { title: titel } : {}), ...(text ? { text } : {}), ...(url ? { url } : {}) })
    return true
  } catch (e) {
    return e instanceof Error && e.name === 'AbortError'
  }
}
