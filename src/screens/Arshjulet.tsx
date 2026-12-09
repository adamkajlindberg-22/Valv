import { useEffect, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'motion/react'
import { arshjul, datumText, IDAG, type Handelse } from '../data'
import { Etikett, Markning, Sidhuvud, useApp } from '../ui'
import { ease, tempo } from '../motion'
import { Lage } from '../Shell'

const MANADER = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
const dagIAret = (d: Date) => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000
const vinkel = (d: Date) => (dagIAret(d) / 365) * 360
const typNamn: Record<Handelse['typ'], string> = { lag: 'Lag eller stadgar', rutin: 'Bra rutin', mote: 'Möte', avtal: 'Avtal', hus: 'Huset' }

// Hjulet roterar så att dagens datum hamnar högst upp, vid mässingsmarkören.
export function Hjul({ storlek = 320, etiketter = true }: { storlek?: number; etiketter?: boolean }) {
  const ref = useRef<SVGSVGElement>(null)
  const synlig = useInView(ref, { once: true })
  const lugn = useReducedMotion()
  const mal = -vinkel(IDAG)
  const r = 120
  const kommande = arshjul.filter((h) => h.datum >= IDAG)
  return (
    <svg ref={ref} viewBox="-160 -160 320 320" width={storlek} height={storlek} className="h-auto max-w-full" role="img"
      aria-label={`Årshjulet. Idag är det ${datumText(IDAG)}. Nästa händelse: ${kommande[0]?.namn}.`}>
      <motion.g initial={{ rotate: lugn ? mal : mal + 90 }} animate={{ rotate: synlig ? mal : mal + 90 }} transition={{ duration: tempo.lugn, ease }}>
        {/* osynlig ring gör hjulets yta symmetrisk så att det roterar kring mitten */}
        <circle r={140} fill="none" stroke="none" />
        <circle r={r} fill="none" stroke="var(--c-line)" strokeWidth={1} />
        <circle r={r - 28} fill="none" stroke="var(--c-line)" strokeWidth={1} />
        {MANADER.map((m, i) => {
          const v = ((i * 30.4) * Math.PI) / 180
          const vm = (((i + 0.5) * 30.4) * Math.PI) / 180
          // Månadsnamnen vänds så att de alltid står rättvända när hjulet har stannat.
          const netto = ((((i + 0.5) * 30.4 + mal) % 360) + 360) % 360
          const vrid = (i + 0.5) * 30.4 + (netto > 90 && netto < 270 ? 180 : 0)
          return (
            <g key={m}>
              <line x1={Math.sin(v) * (r - 28)} y1={-Math.cos(v) * (r - 28)} x2={Math.sin(v) * r} y2={-Math.cos(v) * r} stroke="var(--c-line)" />
              {etiketter && (
                <text x={Math.sin(vm) * (r - 14)} y={-Math.cos(vm) * (r - 14)} textAnchor="middle" dominantBaseline="central"
                  fontSize={14} fill="var(--c-muted)" transform={`rotate(${vrid} ${Math.sin(vm) * (r - 14)} ${-Math.cos(vm) * (r - 14)})`}>
                  {m}
                </text>
              )}
            </g>
          )
        })}
        {kommande.map((h) => {
          const v = (vinkel(h.datum) * Math.PI) / 180
          return <circle key={h.namn} cx={Math.sin(v) * (r + 12)} cy={-Math.cos(v) * (r + 12)} r={4.5} fill={h.typ === 'lag' ? 'var(--c-ink)' : 'var(--c-card)'} stroke="var(--c-ink)" strokeWidth={1.4} />
        })}
      </motion.g>
      <path d="M0 -146 L-7 -158 L7 -158 Z" fill="var(--c-brass)" />
      {etiketter && <text y={-6} textAnchor="middle" fontSize={13} fill="var(--c-muted)">Idag</text>}
      <text y={etiketter ? 16 : 0} dominantBaseline={etiketter ? undefined : 'central'} textAnchor="middle" fontSize={etiketter ? 20 : 30} fontFamily="Source Serif 4, serif" fontWeight={600} fill="var(--c-ink)">{datumText(IDAG)}</text>
    </svg>
  )
}

export function Arshjulet() {
  const { ga } = useApp()
  const [visa, setVisa] = useState(false)
  useEffect(() => setVisa(true), [])
  const kommande = arshjul.filter((h) => h.datum >= IDAG).sort((a, b) => +a.datum - +b.datum)
  return (
    <div>
      <Sidhuvud titel="Årshjulet" tillbaka={() => ga('idag')}
        ingress="Styrelsens år, räknat från föreningens räkenskapsår och stadgar. Styrsam påminner i god tid före varje händelse." />
      <div className="-mt-4 mb-8"><Lage /></div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 justify-center">{visa && <Hjul storlek={340} />}</div>
        <ol className="space-y-0 border-t border-line">
          {kommande.map((h) => (
            <li key={h.namn} className="flex flex-col gap-1 border-b border-line py-4 sm:flex-row sm:gap-4">
              <span className="shrink-0 font-serif font-semibold tabular-nums sm:w-32">{datumText(h.datum)}</span>
              <span className="min-w-0 flex-1 break-words hyphens-auto">
                <span className="block">{h.namn}</span>
                <span className="mt-1 block"><Markning ton={h.typ === 'lag' ? 'mässing' : 'neutral'}>{typNamn[h.typ]}</Markning></span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-6"><Etikett>Fyllda prickar är krav i lag eller stadgar. Bra rutin betyder att inget krav finns, men att det är klokt. Händelserna är exempel för Brf Linden.</Etikett></div>

      <section aria-labelledby="overlamning" className="mt-12 rounded-[12px] border border-line bg-card p-5 sm:p-6 md:p-8">
        <Markning ton="mässing">Efter stämman 20 maj</Markning>
        <h2 id="overlamning" className="mt-3 text-h3">Överlämningen</h2>
        <p className="mt-2 text-muted">När stämman har valt styrelse brukar kunskap och behörigheter försvinna på vägen. Styrsam ger er en lista att gå efter. Ni gör stegen, och Styrsam håller reda på vad som är klart.</p>
        <ol className="mt-5 space-y-3">
          {[
            'Ni bjuder in de nya ledamöterna. De kan logga in samma kväll.',
            'Var och en får en kort introduktion: föreningen, årshjulet och det som pågår.',
            'Ett underlag till anmälan om ny styrelse finns klart. Ni lämnar in anmälan hos Bolagsverket.',
            'Ni får en lista att lämna till banken, över behörigheter som ska läggas till och tas bort.',
            'Ni stänger avgående ledamöters inloggning. Allt de gjort finns kvar i föreningens minne.',
          ].map((s, i) => (
            <li key={s} className="flex gap-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-brass/60 font-serif font-semibold">{i + 1}</span>
              <span className="pt-1">{s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-help text-muted">Bra rutin: klart senast 3 juni. Styrsam påminner den som har något kvar att göra. Att bjuda in nya ledamöter finns redan i dag.</p>
      </section>
    </div>
  )
}
