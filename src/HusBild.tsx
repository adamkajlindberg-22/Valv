import { useEffect, useRef } from 'react'
import { husSvg } from './huset'

// Huset i appen. Fönstren tänds och släcks med en liten förskjutning var när antalet ändras.
const BILD = husSvg()

export function HusBild({ tanda, className = '' }: { tanda: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const fonster = ref.current?.querySelectorAll<SVGGElement>('.hus-f')
    if (!fonster) return
    // En bildruta efter att huset har ritats, så att fönstren tänds ett i taget i stället för alla på en gång.
    const id = requestAnimationFrame(() => fonster.forEach((g) => g.classList.toggle('tand', Number(g.style.getPropertyValue('--i')) < tanda)))
    return () => cancelAnimationFrame(id)
  }, [tanda])
  return <div ref={ref} aria-hidden="true" className={className} dangerouslySetInnerHTML={{ __html: BILD }} />
}
