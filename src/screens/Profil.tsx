import { motion } from 'motion/react'
import { forening, IDAG, kr, nyckeltal, profil, underhall } from '../data'
import { Etikett, Ikon, Knapp, Sidhuvud, useApp } from '../ui'
import { kort, lista, t } from '../motion'
import { Lage } from '../Shell'
import { Rantekollen } from './Rantekollen'

// Det mäklare, banker och köpare frågar om. Godkänt av styrelsen en gång, aktuellt hela året.
export function Profil() {
  const { ga, meddela } = useApp()
  const kommande = underhall.filter((u) => !u.klart && u.ar >= IDAG.getFullYear()).slice(0, 4)

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('ekonomi')} titel="Föreningsprofilen"
        ingress="Det mäklare, banker och köpare brukar fråga om, samlat på en sida. Styrelsen godkänner den. Styrsam säger till när något har ändrats, så att ni kan uppdatera den." />
      <div className="-mt-4 mb-8"><Lage /></div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('lugn')}
        className="rounded-[12px] border border-line bg-card p-5 sm:p-6 md:p-8">
        <div className="flex items-start gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full border-2 border-brass font-serif text-h4 font-semibold">{forening.monogram}</span>
          <div className="min-w-0 flex-1">
            <p className="font-serif text-h3 font-semibold">{forening.namn}</p>
            <p className="text-muted">{forening.adress}. Byggt {forening.byggar}, {forening.lagenheter} lägenheter. Org.nr {forening.orgnr}.</p>
          </div>
        </div>
        <p className="mt-5 flex items-start gap-2 rounded-[12px] bg-ok-soft p-4 text-ok">
          <Ikon namn="profil" className="mt-0.5 size-5 shrink-0" />
          <span><strong>Godkänd av styrelsen {profil.verifierad}</strong><br /><span className="text-ink">{profil.verifieradAv}. Bygger på {profil.kalla}.</span></span>
        </p>

        <h2 className="mt-8 text-h4">Nyckeltal</h2>
        <motion.dl variants={lista} initial="dold" animate="synlig" className="mt-3 border-t border-line">
          {nyckeltal.map((n) => (
            <motion.div key={n.namn} variants={kort} className="flex flex-wrap justify-between gap-x-4 border-b border-line py-3">
              <dt>{n.namn}</dt>
              <dd className="font-bold tabular-nums">{n.enhet === '%' ? `${n.varde.toLocaleString('sv-SE')} %` : kr(n.varde)}</dd>
            </motion.div>
          ))}
        </motion.dl>

        <h2 className="mt-8 text-h4">Det som brukar frågas om</h2>
        <dl className="mt-3 border-t border-line">
          {profil.fakta.map((f) => (
            <div key={f.fraga} className="grid gap-x-6 gap-y-1 border-b border-line py-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
              <dt className="text-muted">{f.fraga}</dt>
              <dd>{f.svar}</dd>
            </div>
          ))}
        </dl>

        <h2 className="mt-8 text-h4">Planerat underhåll</h2>
        <ul className="mt-3 border-t border-line">
          {kommande.map((u) => (
            <li key={u.namn} className="flex gap-4 border-b border-line py-3">
              <span className="w-14 shrink-0 font-serif font-semibold tabular-nums">{u.ar}</span>
              <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-4">
                <span className="min-w-0">{u.namn}</span>
                <span className="whitespace-nowrap tabular-nums text-muted">{u.kostnad.toLocaleString('sv-SE')} mkr</span>
              </span>
            </li>
          ))}
        </ul>
      </motion.div>

      <section aria-labelledby="dela" data-utskrift="dold" className="mt-8 rounded-[12px] border border-line bg-card p-5 sm:p-6">
        <h2 id="dela" className="text-h3">Dela med en mäklare eller bank</h2>
        <p className="mt-2">Mottagaren får en egen länk och ser bara den här sidan. Aldrig protokoll, medlemsregister eller ekonomi utöver nyckeltalen. Varje gång länken öppnas syns det i loggen.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Knapp variant="primar" ikon="koppling" onClick={() => meddela('En länk som gäller i 30 dagar är kopierad. Klistra in den i mejlet till mäklaren. I prototypen kopieras ingen riktig länk.')}>Kopiera en länk</Knapp>
          <Knapp ikon="dokument" onClick={() => print()}>Skriv ut</Knapp>
        </div>
        <div className="mt-4"><Etikett>När en mäklare frågar styrelsen kan ni svara med länken. Styrsam föreslår svaret, ni skickar det.</Etikett></div>
      </section>

      <div className="mt-12"><Rantekollen /></div>
    </div>
  )
}
