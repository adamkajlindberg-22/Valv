import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Knapp, useApp } from '../ui'
import { Bagar } from '../prototypdelar'
import { t } from '../motion'

// Animerad QR-kod: koden byts varje sekund, så som BankID kräver.
function QrKod({ fro }: { fro: number }) {
  const n = 25
  const celler = useMemo(() => {
    let s = fro * 9301 + 49297
    const slump = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    const ut: [number, number][] = []
    const iHorn = (x: number, y: number) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!iHorn(x, y) && slump() > 0.52) ut.push([x, y])
    return ut
  }, [fro])
  const horn = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="#15212B" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#fff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="#15212B" />
    </g>
  )
  return (
    <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} className="size-56 rounded-card bg-white" role="img" aria-label="QR-kod för BankID. Den byts varje sekund.">
      {celler.map(([x, y]) => <rect key={`${x}.${y}`} x={x} y={y} width={1.02} height={1.02} fill="#15212B" />)}
      {horn(0, 0)}{horn(n - 7, 0)}{horn(0, n - 7)}
    </svg>
  )
}

export function LoggaIn() {
  const { ga } = useApp()
  const [lage, setLage] = useState<'start' | 'vantar' | 'klar'>('start')
  const [fro, setFro] = useState(1)
  const [kvar, setKvar] = useState(30)

  useEffect(() => {
    if (lage !== 'vantar') return
    const qr = setInterval(() => setFro((f) => f + 1), 1000)
    const ned = setInterval(() => setKvar((k) => Math.max(0, k - 1)), 1000)
    return () => { clearInterval(qr); clearInterval(ned) }
  }, [lage])

  const godkann = () => {
    setLage('klar')
    setTimeout(() => ga('idag'), 900)
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-md text-center">
        <motion.div className="mx-auto mb-6 flex justify-center" animate={lage === 'klar' ? { scale: 1.6, opacity: 0 } : { scale: 1, opacity: 1 }} transition={t('lugn', { delay: lage === 'klar' ? 0.25 : 0 })}>
          <Bagar className="size-24" rita={lage !== 'start'} oppna={lage === 'klar'} key={lage === 'vantar' ? 'rita' : 'vila'} />
        </motion.div>
        <h1 className="text-h1">Styrsam</h1>
        <p className="mt-2 text-muted">Exempel med den påhittade föreningen Brf Linden</p>

        <AnimatePresence mode="wait">
          {lage === 'start' && (
            <motion.div key="start" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')} className="mt-8 space-y-4">
              <div className="rounded-card border border-line bg-card p-5 text-left">
                <p className="font-bold">Det här är en visning</p>
                <p className="mt-1">Brf Linden är en påhittad förening. Ingen riktig inloggning görs, och inget du gör sparas.</p>
                <p className="mt-2 text-help text-muted">I den riktiga appen loggar ni i dag in med en kod som kommer med e-post. BankID är planerat.</p>
              </div>
              <Knapp variant="primar" full onClick={() => { setLage('vantar'); setKvar(30) }}>Visa hur BankID ska fungera</Knapp>
              <Knapp variant="lank" onClick={() => ga('idag')}>Hoppa över och gå till exemplet</Knapp>
            </motion.div>
          )}
          {lage === 'vantar' && (
            <motion.div key="vantar" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')} className="mt-8 space-y-5">
              <p className="font-bold">Öppna BankID-appen och skanna koden</p>
              <div className="flex justify-center"><QrKod fro={fro} /></div>
              <p className="text-help text-muted" aria-live="polite">
                {kvar > 0 ? `Koden gäller i ${kvar} sekunder till.` : 'Tiden har gått ut. Ta en ny kod när du är redo.'}
              </p>
              <div className="flex gap-3">
                <Knapp full onClick={() => setKvar((k) => k + 30)}>Mer tid</Knapp>
                <Knapp full onClick={() => { setFro((f) => f + 7); setKvar(30) }}>Ny kod</Knapp>
              </div>
              <div className="border-t border-line pt-5">
                <p className="mb-3 text-help text-muted">Prototyp: legitimeringen simuleras.</p>
                <Knapp variant="primar" full onClick={godkann}>Godkänn i BankID</Knapp>
              </div>
            </motion.div>
          )}
          {lage === 'klar' && (
            <motion.p key="klar" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t('normal')} className="mt-10 font-bold" role="status">
              Välkommen, Birgitta. Styrsam öppnas.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </main>
  )
}
