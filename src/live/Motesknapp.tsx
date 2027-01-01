import { Ikon } from '../ui'
import { motesplats } from './motesplats'

/* Är mötet på distans räcker ett tryck för att vara med. Länken öppnas i mötesappen eller i en egen flik, så att Styrsam
   ligger kvar med dagordningen. */
export function Motesknapp({ plats, rad }: { plats: string | null | undefined; rad?: boolean }) {
  const { lank, video } = motesplats(plats)
  if (!lank) return null
  const text = <>{video ? 'Anslut till mötet' : 'Öppna länken'}<span className="sr-only">, öppnas i en ny flik</span></>
  return rad
    ? <p><a href={lank} target="_blank" rel="noopener noreferrer" data-test="anslut" className="utskrift-dold inline-flex min-h-12 items-center font-bold underline decoration-brass decoration-2 underline-offset-4">{text}</a></p>
    : <p className="mt-4"><a href={lank} target="_blank" rel="noopener noreferrer" data-test="anslut" className="knapp utskrift-dold inline-flex min-h-[3.25rem] items-center justify-center gap-2 rounded-knapp border border-kontroll bg-card px-6 py-2 font-serif text-[1.1875rem] font-semibold tracking-[0.01em] text-ink no-underline hover:border-ink">
        {video && <Ikon namn="video" className="size-5" />}{text}
      </a></p>
}
