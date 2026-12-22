import kvall from './rum/kvall.webp'

// Huset i skymningen, ur samma 3D-modell som hemsidan. Fönstren på fasaden säger hur det står till: ett släckt
// fönster är något som väntar, och när inget väntar lyser alla. Siffran står alltid i text bredvid bilden.
// Måtten är fönsterglasens läge i bilden, i procent: vänster, topp, bredd, höjd.
const GLAS: [number, number, number, number][] = [
  [45.3, 35.5, 4.9, 11], [56.1, 35.7, 4.9, 10.8], [68.1, 36, 4.6, 10.5], [78.3, 36.2, 4.5, 10.3],
  [45.3, 55.7, 4.9, 10.8], [56.1, 55.7, 4.9, 10.8], [68.1, 55.6, 4.6, 10.5], [78.3, 55.6, 4.5, 10.3],
  [56.1, 75.7, 4.9, 10.2], [68.1, 75.5, 4.6, 9.6], [78.3, 75.2, 4.5, 9.4],
]
export const HUSETS_FONSTER = GLAS.length
// I en spridd ordning, så att huset inte släcks rad för rad.
const ORDNING = [5, 3, 8, 0, 10, 6, 4, 9, 1, 7, 2]

export function Kvallshus({ slackta = 0, className = '' }: { slackta?: number; className?: string }) {
  const n = Math.min(HUSETS_FONSTER, Math.max(0, slackta))
  return (
    <div aria-hidden="true" className={`kvallshus ${className}`} data-slackta={n}>
      <img src={kvall} alt="" width={1040} height={720} />
      {ORDNING.map((i, nr) => (
        <i key={i} className={nr < n ? 'slackt' : ''} style={{ left: `${GLAS[i][0]}%`, top: `${GLAS[i][1]}%`, width: `${GLAS[i][2]}%`, height: `${GLAS[i][3]}%`, transitionDelay: `${nr * 60}ms` }} />
      ))}
    </div>
  )
}
