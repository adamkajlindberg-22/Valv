import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { arenden, forsaljning, mallar, medlemmar } from '../data'
import { Etikett, Falt, Ikon, Knapp, Kort, Markning, Sidhuvud, inmatning, useApp, angraTid } from '../ui'
import { Raknare } from '../prototypdelar'
import { t } from '../motion'
import { Lage } from '../Shell'

export function Medlemmar() {
  const { ga, meddela } = useApp()
  const [sok, setSok] = useState('')
  const [visaAlla, setVisaAlla] = useState(false)
  const [utskick, setUtskick] = useState(false)
  const [mall, setMall] = useState(mallar[0].id)
  const [text, setText] = useState(mallar[0].text)
  const [skickat, setSkickat] = useState(false)

  const traffar = useMemo(() => {
    const s = sok.trim().toLowerCase()
    return s ? medlemmar.filter((m) => m.namn.toLowerCase().includes(s) || m.lgh.includes(s)) : medlemmar
  }, [sok])
  const visade = visaAlla || sok ? traffar : traffar.slice(0, 8)
  const antal = (k: string) => medlemmar.filter((m) => m.kanal === k).length

  return (
    <div>
      <Sidhuvud titel="Medlemmar" ingress={`${medlemmar.length} lägenheter. Var och en får utskick på det sätt de valt: e-post, SMS eller brev.`} />

      <button onClick={() => ga('arenden')} className="mb-4 flex w-full items-center gap-4 rounded-card border border-line bg-card p-5 sm:p-6 text-left hover:border-ink/40">
        <Ikon namn="inkorg" className="size-8 shrink-0 text-brass" />
        <span className="min-w-0 flex-1">
          <span className="mb-1 block"><Lage finns /></span>
          <span className="block font-serif text-h4 font-semibold">Ärenden från medlemmarna</span>
          <span className="block text-muted">{arenden.length} ärenden väntar på styrelsen.</span>
        </span>
        <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
      </button>

      <button onClick={() => ga('forsaljning')} className="mb-4 flex w-full items-center gap-4 rounded-card border border-line bg-card p-5 sm:p-6 text-left hover:border-ink/40">
        <Ikon namn="nyckel" className="size-8 shrink-0 text-brass" />
        <span className="min-w-0 flex-1">
          <span className="mb-1 block"><Lage /></span>
          <span className="block font-serif text-h4 font-semibold">Köp och försäljning</span>
          <span className="block text-muted">Lägenhet {forsaljning.lgh} är såld. Underlaget om köparna väntar på styrelsens beslut.</span>
        </span>
        <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
      </button>

      <button onClick={() => ga('registret')} className="mb-4 flex w-full items-center gap-4 rounded-card border border-line bg-card p-5 sm:p-6 text-left hover:border-ink/40">
        <Ikon namn="profil" className="size-8 shrink-0 text-brass" />
        <span className="min-w-0 flex-1">
          <span className="mb-1 block"><Lage /></span>
          <span className="block font-serif text-h4 font-semibold">Bostadsrättsregistret</span>
          <span className="block text-muted">Styrsam har gått igenom registret. Nio uppgifter behöver rättas.</span>
        </span>
        <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
      </button>

      <section aria-labelledby="utskick-titel">
        <AnimatePresence mode="wait">
          {!utskick ? (
            <motion.div key="knapp" exit={{ opacity: 0 }} transition={t('snabb')} className="flex flex-col gap-3 rounded-card border border-line bg-card p-5 sm:p-6 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="mb-1"><Lage /></div>
                <h2 id="utskick-titel" className="text-h4">Nytt utskick till alla</h2>
                <p className="text-muted">Välj en mall, ändra texten och skicka.</p>
              </div>
              <Knapp variant="primar" ikon="brev" onClick={() => { setUtskick(true); setSkickat(false) }}>Skriv ett utskick</Knapp>
            </motion.div>
          ) : skickat ? (
            <motion.div key="skickat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t('normal')}>
              <Kort ton="klar">
                <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Utskicket har gått iväg</p>
                <p className="mt-1">{antal('E-post')} fick e-post och {antal('SMS')} fick SMS. {antal('Brev')} brev ligger färdiga att skriva ut, med föreningens sigill.</p>
                <div className="mt-4"><Knapp onClick={() => setUtskick(false)}>Klar</Knapp></div>
              </Kort>
            </motion.div>
          ) : (
            <motion.div key="form" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('normal')} className="rounded-card border border-line bg-card p-5 sm:p-6">
              <h2 id="utskick-titel" className="text-h3">Nytt utskick</h2>
              <div className="mt-6 space-y-6">
                <Falt etikett="Mall">
                  <select className={inmatning} value={mall} onChange={(e) => {
                    const forraMall = mall, forraText = text
                    const andrad = text !== mallar.find((m) => m.id === mall)?.text
                    setMall(e.target.value); setText(mallar.find((m) => m.id === e.target.value)!.text)
                    if (andrad) meddela('Texten är bytt mot den nya mallen. Det du skrivit finns kvar om du ångrar.', () => { setMall(forraMall); setText(forraText) })
                  }}>
                    {mallar.map((m) => <option key={m.id} value={m.id}>{m.namn}</option>)}
                  </select>
                </Falt>
                <Falt etikett="Text" hjalp="Utkastet sparas automatiskt medan du skriver.">
                  <textarea className={`${inmatning} min-h-56 leading-relaxed`} value={text} onChange={(e) => setText(e.target.value)} />
                </Falt>
                <div>
                  <p className="mb-2 font-bold">Så når det fram</p>
                  <ul className="grid gap-2 sm:grid-cols-3">
                    {['E-post', 'SMS', 'Brev'].map((k) => (
                      <li key={k} className="rounded-card border border-line p-4">
                        <p className="font-serif text-h3 font-semibold"><Raknare varde={antal(k)} /></p>
                        <p className="text-muted">{k === 'Brev' ? 'brev att skriva ut' : `får ${k === 'SMS' ? 'SMS' : 'e-post'}`}</p>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Knapp variant="primar" onClick={() => { setSkickat(true); meddela(`Utskicket går iväg till ${medlemmar.length} hushåll om ${angraTid()}. Till dess kan du ångra.`, () => setSkickat(false)) }}>
                    Skicka till {medlemmar.length} hushåll
                  </Knapp>
                  <Knapp variant="lank" onClick={() => { setUtskick(false); meddela('Utkastet är sparat. Du hittar det här nästa gång du skriver ett utskick.') }}>Spara som utkast</Knapp>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section className="mt-12" aria-labelledby="register">
        <div className="flex flex-wrap items-center gap-3"><h2 id="register" className="text-h3">Register</h2><Lage /></div>
        <div className="mt-4">
          <Falt etikett="Sök på namn eller lägenhet">
            <input className={inmatning} value={sok} onChange={(e) => setSok(e.target.value)} placeholder="Till exempel Berg eller 1104" />
          </Falt>
        </div>
        <table className="mt-4 w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-line text-help text-muted">
              <th className="py-2 pr-4 font-normal">Lägenhet</th>
              <th className="py-2 pr-4 font-normal">Namn</th>
              <th className="py-2 text-right font-normal">Kontaktväg</th>
            </tr>
          </thead>
          <tbody>
            {visade.map((m) => (
              <tr key={m.lgh} className="border-b border-line">
                <td className="py-3 pr-4 tabular-nums">{m.lgh}</td>
                <td className="py-3 pr-4">{m.namn}</td>
                <td className="py-3 text-right"><Markning ton={m.kanal === 'Brev' ? 'mässing' : 'neutral'}>{m.kanal}</Markning></td>
              </tr>
            ))}
          </tbody>
        </table>
        {traffar.length === 0 && <p className="mt-4 text-muted">Ingen medlem matchar "{sok}". Kontrollera stavningen eller sök på lägenhetsnummer.</p>}
        {!visaAlla && !sok && <div className="mt-4"><Knapp variant="lank" onClick={() => setVisaAlla(true)}>Visa alla {medlemmar.length} hushåll</Knapp></div>}
        <div className="mt-4"><Etikett>Personnummer visas aldrig i registret. Namnen är påhittade.</Etikett></div>
      </section>
    </div>
  )
}
