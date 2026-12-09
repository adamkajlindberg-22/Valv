import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { arsredovisning, dagarTill, datumText, kr, stamma } from '../data'
import { Etikett, Ikon, Knapp, Kort, Markning, Sidhuvud, useApp, angraTid } from '../ui'
import { kort, lista, t } from '../motion'
import { Lage } from '../Shell'

// Första året med K3. Styrsam räknar baklänges från stämman.
export function Arsredovisning() {
  const { ga, meddela } = useApp()
  const [skickad, setSkickad] = useState(false)
  const kvar = dagarTill(stamma.datum)
  const klara = arsredovisning.steg.filter((s) => s.klart).length
  const komp = arsredovisning.komponenter.map((k) => ({ ...k, perAr: Math.round(k.varde / k.period / 1000) * 1000 }))
  const summa = komp.reduce((s, k) => s + k.perAr, 0)

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('ekonomi')} titel="Årsredovisningen 2026"
        ingress="Det första året med K3, de regler som alla bostadsrättsföreningar ska följa från räkenskapsåret 2026. Styrsam påminner i tid om varje steg." />
      <div className="-mt-4 mb-8"><Lage /></div>

      <Kort>
        <p className="font-serif text-h2 font-semibold tabular-nums">{kvar} dagar kvar till stämman</p>
        <p className="mt-1">Styrelsen skriver under årsredovisningen i så god tid att revisorn hinner granska den och den kan finnas för medlemmarna före stämman, så som stadgarna säger.</p>
        <p className="mt-2">Efter stämman skickar ni årsredovisningen med revisionsberättelsen till Bolagsverket. Det ska ske inom en månad från att stämman fastställde den. Styrsam påminner er {datumText(arsredovisning.tillBolagsverket)}.</p>
        <p className="mt-3 text-muted">{klara} av {arsredovisning.steg.length} steg är klara.</p>
      </Kort>

      <section aria-labelledby="steg" className="mt-10">
        <h2 id="steg" className="text-h3">Steg för steg</h2>
        <motion.ol variants={lista} initial="dold" animate="synlig" className="mt-4 border-t border-line">
          {arsredovisning.steg.map((s) => (
            <motion.li key={s.namn} variants={kort} className="flex items-start gap-4 border-b border-line py-4">
              <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${s.klart ? 'border-ok bg-ok text-on-primary' : 'border-line'}`}>
                {s.klart && <Ikon namn="klar" className="size-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-bold">{s.namn}</span>
                  <span className="text-help text-muted">{s.klart ? 'Klart' : datumText(s.datum)}</span>
                </span>
                <span className="mt-1 block text-muted">{s.text}</span>
              </span>
            </motion.li>
          ))}
        </motion.ol>
      </section>

      <section aria-labelledby="k3" className="mt-12" data-ai-genererat="true">
        <h2 id="k3" className="text-h3">Huset i komponenter</h2>
        <p className="mt-1 text-muted">K3 kräver att varje del av huset skrivs av efter sin egen livslängd. Styrsam har tagit fram delarna ur underhållsplanen som underlag. Avskrivningarna bestäms av förvaltaren och revisorn, inte av Styrsam.</p>
        <div className="mt-3"><Markning ton="mässing">Underlag skrivet av AI. Förvaltaren och revisorn bestämmer</Markning></div>
        <div className="mt-4 overflow-x-auto rounded-[12px] border border-line bg-card">
          <table className="w-full min-w-[34rem] text-left">
            <caption className="sr-only">Komponenter, värde och avskrivning per år</caption>
            <thead className="text-help text-muted">
              <tr className="border-b border-line">
                <th scope="col" className="p-4 font-normal">Del</th>
                <th scope="col" className="p-4 font-normal">Från år</th>
                <th scope="col" className="p-4 text-right font-normal">Värde</th>
                <th scope="col" className="p-4 text-right font-normal">Livslängd</th>
                <th scope="col" className="p-4 text-right font-normal">Per år</th>
              </tr>
            </thead>
            <tbody>
              {komp.map((k) => (
                <tr key={k.namn} className="border-b border-line last:border-0">
                  <th scope="row" className="p-4 font-normal">{k.namn}</th>
                  <td className="p-4 tabular-nums">{k.ar}</td>
                  <td className="p-4 text-right tabular-nums">{kr(k.varde)}</td>
                  <td className="p-4 text-right tabular-nums">{k.period} år</td>
                  <td className="p-4 text-right font-bold tabular-nums">{kr(k.perAr)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line">
                <th scope="row" colSpan={4} className="p-4 text-right">Avskrivning per år</th>
                <td className="p-4 text-right font-bold tabular-nums">{kr(summa)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            {skickad ? (
              <motion.div key="klar" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')}>
                <Kort ton="klar">
                  <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Skickad till förvaltaren</p>
                  <p className="mt-1">Förvaltaren lägger in komponenterna i bokföringen. Styrsam säger till när de har svarat.</p>
                </Kort>
              </motion.div>
            ) : (
              <motion.div key="knapp" exit={{ opacity: 0 }} transition={t('snabb')}>
                <Knapp variant="primar" onClick={() => { setSkickad(true); meddela(`Komponentlistan går till förvaltaren om ${angraTid()}. Till dess kan du ångra.`, () => setSkickad(false)) }}>Skicka listan till förvaltaren</Knapp>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="mt-4"><Etikett>Styrsam lämnar aldrig in något till Bolagsverket utan styrelsens underskrifter.</Etikett></div>
      </section>
    </div>
  )
}
