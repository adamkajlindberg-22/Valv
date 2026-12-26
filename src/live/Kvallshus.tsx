import kvall from './rum/kvall.webp'

// Bilden är det första man ser på Idag, så den börjar hämtas innan sidan har ritats.
if (typeof Image !== 'undefined') new Image().src = kvall

// Huset i skymningen, ur samma 3D-modell som hemsidan. Fönstren på fasaden säger hur det står till: ett släckt
// fönster är något som väntar, och när inget väntar lyser alla. Siffran står alltid i text bredvid bilden.
// Måtten är fönsterglasens läge i bilden, i procent: vänster, topp, bredd, höjd.
const GLAS: [number, number, number, number][] = [
  [47.39, 40.22, 4.49, 10.15], [57.41, 40.43, 4.4, 10.03], [68.44, 40.74, 4.21, 9.81], [77.91, 40.99, 4.1, 9.69],
  [47.39, 58.89, 4.49, 10.25], [57.41, 58.89, 4.4, 10.19], [68.44, 58.83, 4.21, 10.09], [77.91, 58.83, 4.1, 10],
  [57.41, 77.53, 4.4, 9.5], [68.44, 77.16, 4.21, 9.3], [77.91, 76.85, 4.1, 9.2],
]
export const HUSETS_FONSTER = GLAS.length
// I en spridd ordning, så att huset inte släcks rad för rad.
const ORDNING = [5, 3, 8, 0, 10, 6, 4, 9, 1, 7, 2]

export function Kvallshus({ slackta = 0, className = '' }: { slackta?: number; className?: string }) {
  const n = Math.min(HUSETS_FONSTER, Math.max(0, slackta))
  return (
    <div aria-hidden="true" className={`kvallshus ${className}`} data-slackta={n}>
      <img src={kvall} alt="" width={1560} height={1080} />
      {ORDNING.map((i, nr) => (
        <i key={i} className={nr < n ? 'slackt' : ''} style={{ left: `${GLAS[i][0]}%`, top: `${GLAS[i][1]}%`, width: `${GLAS[i][2]}%`, height: `${GLAS[i][3]}%`, transitionDelay: `${nr * 60}ms` }} />
      ))}
    </div>
  )
}
