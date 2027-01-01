/* Appen kan ligga öppen på hemskärmen, eller i en flik på datorn, i veckor. Alla dess filer är då redan hämtade, och inget
   säger till att Styrsam har publicerats på nytt. När den tas fram igen efter en stund frågar den därför, några gånger om
   dagen, om startsidan pekar på andra filer. I så fall läses den om, innan man har hunnit börja med något.
   Den som har skrivit något, spelar in ett möte eller har något som väntar på att sparas blir aldrig avbruten. */
import { harUtkast } from '../utkast'
import { arVisning } from './klient'

const MELLAN = 4 * 3600_000, BORTA = 10 * 60_000

// Allt som vill hindra att sidan stängs lyssnar redan på beforeunload. Här ställs samma fråga utan att något stängs.
const upptagen = (vantar: () => boolean) => {
  if (vantar() || harUtkast() || document.activeElement?.matches('input, textarea, select')) return true
  const fraga = new Event('beforeunload', { cancelable: true })
  dispatchEvent(fraga)
  return fraga.defaultPrevented
}

export function startaVersionskoll(vantar: () => boolean) {
  const start = document.querySelector<HTMLScriptElement>('script[type=module][src*="assets/"]')?.src.split('/').pop()
  if (arVisning || !start) return
  let kollad = Date.now(), dold = Infinity
  const byter = async () => {
    if (document.visibilityState === 'hidden') { dold = Date.now(); return }
    const nu = Date.now(), borta = nu - dold
    dold = Infinity
    if (borta < BORTA || nu - kollad < MELLAN || !navigator.onLine || upptagen(vantar)) return
    kollad = nu
    try {
      const svar = await fetch('./', { cache: 'no-cache' }), html = svar.ok ? await svar.text() : ''
      // Ett svar som inte är appen, till exempel inloggningen till ett hotells nät, är ingen ny version. Tog svaret lång
      // tid har man hunnit börja, och då får det vänta till nästa gång.
      if (!/<script[^>]+assets\//.test(html) || html.includes('/' + start) || Date.now() - nu > 5000 || upptagen(vantar)) return
      location.reload()
    } catch { /* utan svar är den som är öppen bra nog */ }
  }
  document.addEventListener('visibilitychange', byter)
  return () => document.removeEventListener('visibilitychange', byter)
}
