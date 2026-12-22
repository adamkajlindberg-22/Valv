import type { ReactNode } from 'react'
import { Logo } from '../ui'
import trapphus from './rum/trapphus.webp'

// Överst på sidorna som boende når utan konto: trapphuset ur Styrsams hus, föreningens namn och rubriken.
// Samma rum som på hemsidan och över styrelsens sida Ärenden.
export function Boendeband({ forening, under, children }: { forening: string; under?: ReactNode; children?: ReactNode }) {
  return (
    <header className="rumsband boendeband" style={{ backgroundColor: '#18291F' }}>
      <img src={trapphus} alt="" className="rumsbild" style={{ objectPosition: '50% 45%' }} />
      <div className="mx-auto flex min-h-[14rem] max-w-xl flex-col px-5 pb-6 pt-6 md:min-h-[18rem] md:pb-9 md:pt-8">
        <Logo />
        <div className="mt-auto pt-6">
          {forening && <p className="font-bold">{forening}</p>}
          {children}
          {under && <p className="mt-1">{under}</p>}
        </div>
      </div>
    </header>
  )
}
export const BOENDERUBRIK = 'text-[2.25rem] font-light leading-[1.1] focus:outline-none md:text-[2.875rem]'
