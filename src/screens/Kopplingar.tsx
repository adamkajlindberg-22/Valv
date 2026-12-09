import { motion } from 'motion/react'
import { kopplingar } from '../data'
import { Etikett, Sidhuvud, useApp } from '../ui'
import { kort, lista } from '../motion'
import { Lage } from '../Shell'

// Var Styrsam ska hämta uppgifter ifrån. Styrsam läser, men flyttar aldrig pengar och ändrar inget hos någon annan.
export function Kopplingar() {
  const { ga } = useApp()
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Kopplingar"
        ingress="Det Styrsam ska kunna hämta från andra, så att ni slipper skriva in det. Det mesta här är planerat. Styrsam flyttar aldrig pengar och ändrar inget hos banken eller förvaltaren." />
      <motion.ul variants={lista} initial="dold" animate="synlig" className="border-t border-line">
        {kopplingar.map((k) => (
          <motion.li key={k.id} variants={kort} className="border-b border-line py-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-serif text-h4 font-semibold">{k.namn}</span>
              <Lage finns={k.status === 'finns'} />
            </div>
            <p className="mt-1">{k.ger}</p>
            <p className="mt-1 text-help text-muted">{k.detalj}</p>
          </motion.li>
        ))}
      </motion.ul>
      <div className="mt-6"><Etikett>Lösenord och nycklar till kopplingarna ska sparas krypterat och aldrig visas för någon.</Etikett></div>
    </div>
  )
}
