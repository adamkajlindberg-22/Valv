/* En pdf som är tom, trasig eller något annat under fel namn ska märkas när den väljs, inte när en kollega försöker öppna den.
   Filen läses bara här i webbläsaren. */
export type Filkoll = { fel: string; varning: string }

const finns = (b: Uint8Array, ord: string, till = b.length) => {
  const o = [...ord].map((c) => c.charCodeAt(0))
  for (let i = b.indexOf(o[0]); i !== -1 && i <= till - o.length; i = b.indexOf(o[0], i + 1)) if (o.every((c, k) => b[i + k] === c)) return true
  return false
}

export const heterPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)

export async function kollaPdf(fil: File, last: (f: File) => Promise<boolean> = async (f) => (await import('./avlas/las')).arLast(f)): Promise<Filkoll> {
  const svar = (fel: string, varning = '') => ({ fel, varning })
  if (!fil.size) return svar(`”${fil.name}” är tom. Hämta hem den igen och välj den på nytt.`)
  let b: Uint8Array
  try { b = new Uint8Array(await fil.arrayBuffer()) } catch { return svar(`”${fil.name}” gick inte att läsa. Ligger den i molnet, hämta hem den först och välj den på nytt.`) }
  // Några program skriver något kort före själva pdf:en, och alla läsare godtar det inom de första tusen tecknen.
  if (!finns(b, '%PDF-', Math.min(b.length, 1029))) return svar(`”${fil.name}” heter pdf men är något annat. Öppna den och spara den som pdf igen.`)
  // Många pdf:er är skyddade mot ändringar men går att öppna. Bara den som kräver ett lösenord är ett problem.
  if (finns(b, '/Encrypt') && await last(fil).catch(() => false)) return svar('', 'Pdf:en är låst med ett lösenord, så de andra i styrelsen kan inte öppna den. Be avsändaren om en olåst, eller öppna den och skriv ut den till en ny pdf.')
  return svar('')
}
