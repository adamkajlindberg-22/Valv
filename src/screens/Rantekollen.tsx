import { useState } from 'react'
import { motion } from 'motion/react'
import { arsavgifter, boarea, datumText, kr, lan, nyckeltal, skuld, snittranta, typLagenhet } from '../data'
import { Etikett, Ikon, Knapp } from '../ui'
import { Planerat } from '../Shell'
import { kort, lista, t } from '../motion'

const procent = (n: number, d = 2) => n.toLocaleString('sv-SE', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' %'

// Nyckeltalen som årsredovisningen ska visa, förklarade i vanliga ord.
export function Nyckeltal() {
  return (
    <section aria-labelledby="nyckeltal">
      <h2 id="nyckeltal" className="text-h3">Föreningens nyckeltal</h2>
      <p className="mt-1 text-muted">Samma tal som står i årsredovisningen. Köpare och banker jämför dem mellan föreningar.</p>
      <motion.dl variants={lista} initial="dold" animate="synlig" className="mt-4 grid gap-3 sm:grid-cols-2">
        {nyckeltal.map((n) => (
          <motion.div key={n.namn} variants={kort} className="rounded-[12px] border border-line bg-card p-5">
            <dt className="text-help text-muted">{n.namn}</dt>
            <dd className="mt-1 font-serif text-h3 font-semibold tabular-nums">{n.enhet === '%' ? procent(n.varde, 1) : kr(n.varde)}</dd>
            <dd className="mt-1 text-help">{n.forklaring}</dd>
          </motion.div>
        ))}
      </motion.dl>
    </section>
  )
}

// Vad händer med avgiften om räntan ändras? Styrelsen provar själv, utan kalkylark.
export function Rantekollen() {
  const idag = Math.round(snittranta * 4) / 4
  const [ranta, setRanta] = useState(idag)
  const kostnadIdag = skuld * (idag / 100)
  const kostnad = skuld * (ranta / 100)
  const skillnad = kostnad - kostnadIdag
  const hojning = (skillnad / arsavgifter) * 100
  const perManad = Math.round((skillnad / boarea) * typLagenhet / 12)
  const andra = (d: number) => setRanta((r) => Math.min(7, Math.max(0.5, Math.round((r + d) * 4) / 4)))
  const narmast = lan.filter((l) => l.omforhandlas).sort((a, b) => +a.omforhandlas! - +b.omforhandlas!)[0]

  return (
    <section aria-labelledby="rantekollen">
      <h2 id="rantekollen" className="text-h3">Räntekollen</h2>
      <p className="mt-1 text-muted">Föreningen lånar {kr(skuld)} till en snittränta på cirka {procent(idag)}. Pröva vad en annan ränta skulle betyda för avgiften.</p>
      <Planerat>Räntekollen är ett räkneexempel, aldrig ett råd om lån.</Planerat>

      <div className="mt-4 rounded-[12px] border border-line bg-card p-5 sm:p-6">
        <label htmlFor="ranta" className="font-bold">Om snitträntan blir</label>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <Knapp onClick={() => andra(-0.25)}>Lägre</Knapp>
          <output htmlFor="ranta" className="order-first w-full text-center sm:order-none sm:w-auto sm:flex-1 font-serif text-h2 font-semibold tabular-nums" aria-live="polite">{procent(ranta)}</output>
          <Knapp onClick={() => andra(0.25)}>Högre</Knapp>
        </div>
        <input id="ranta" type="range" min={0.5} max={7} step={0.25} value={ranta} onChange={(e) => setRanta(Number(e.target.value))}
          aria-valuetext={procent(ranta)} className="mt-4 h-12 w-full cursor-pointer accent-[var(--c-brass)]" />

        <dl className="mt-4 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-help text-muted">Räntekostnad per år</dt>
            <dd className="font-serif text-h3 font-semibold tabular-nums">{kr(Math.round(kostnad / 1000) * 1000)}</dd>
          </div>
          <div>
            <dt className="text-help text-muted">För en lägenhet på {typLagenhet} kvadratmeter</dt>
            <motion.dd key={perManad} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={t('snabb')}
              className={`font-serif text-h3 font-semibold tabular-nums ${perManad > 0 ? 'text-err' : perManad < 0 ? 'text-ok' : ''}`}>
              {perManad === 0 ? 'Ingen ändring' : `${perManad > 0 ? '+' : '−'}${kr(Math.abs(perManad))} i månaden`}
            </motion.dd>
          </div>
        </dl>
        <p className="mt-4" aria-live="polite">
          {Math.abs(hojning) < 0.05
            ? 'Så här ser det ut i dag.'
            : hojning > 0
              ? `För att täcka det behöver årsavgiften höjas med ungefär ${procent(hojning, 1)}, om inget annat ändras.`
              : `Det skulle ge ungefär ${kr(Math.round(-skillnad / 1000) * 1000)} mer om året till underhåll eller lägre avgift.`}
        </p>
      </div>

      <ul className="mt-4 border-t border-line" aria-label="Föreningens lån">
        {lan.map((l) => (
          <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 border-b border-line py-3">
            <span className="font-bold">{l.namn}</span>
            <span className="whitespace-nowrap text-right tabular-nums">{kr(l.belopp)}</span>
            <span className="text-muted">{l.villkor}</span>
            <span className="whitespace-nowrap text-right tabular-nums">{procent(l.ranta)}</span>
          </li>
        ))}
      </ul>
      {narmast && (
        <p className="mt-4 flex items-start gap-2 rounded-[12px] border border-brass/50 bg-brass-soft p-4">
          <Ikon namn="hjul" className="mt-0.5 size-5 shrink-0 text-brass" />
          <span>{narmast.namn} ska förhandlas om {datumText(narmast.omforhandlas!)}. Styrsam påminner 1 februari, så att ni hinner be minst två banker om offert. Det står i årshjulet.</span>
        </p>
      )}
      <div className="mt-3"><Etikett>Beräkningen är förenklad: den tar bara med räntan. Förvaltarens budget gäller.</Etikett></div>
    </section>
  )
}
