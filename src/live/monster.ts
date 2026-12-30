// Safari före version 16.4 förstår inte "(?<!…)", alltså "inte direkt efter". Står det i ett vanligt mönster läses hela filen
// inte in, och sidan blir tom. Därför görs mönstret när koden körs. Går det inte tas villkoret bort: då hittas samma sak,
// men lite mindre noga. Den som använder värdet granskar det alltid innan det sparas.
export function monster(kalla: string, flaggor = ''): RegExp {
  try { return new RegExp(kalla, flaggor) } catch { return new RegExp(utanVillkor(kalla), flaggor) }
}
export const utanVillkor = (kalla: string) => kalla.replace(/\(\?<!(?:\[[^\]]*\]|\\.)\)/g, '')
