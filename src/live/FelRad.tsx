import { Ikon } from '../ui'

// Raden som säger vad som gick fel, vid det som gick fel.
export const FelRad = ({ text }: { text: string }) =>
  text ? <p role="alert" className="mt-4 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{text}</p> : null
