import { Component, type ErrorInfo, type ReactNode } from 'react'
import { startKlar } from './start'

// Om något i appen går sönder visas en lugn sida i stället för en tom skärm. Inget som redan sparats påverkas.
// Felet skrivs bara i webbläsarens konsol, aldrig till någon annan.
export class Felgrans extends Component<{ children: ReactNode }, { fel: boolean }> {
  state = { fel: false }
  static getDerivedStateFromError() { return { fel: true } }
  componentDidCatch(e: Error, info: ErrorInfo) {
    console.error('Styrsam stötte på ett fel', e, info.componentStack)
    startKlar()
  }
  render() {
    if (!this.state.fel) return this.props.children
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="font-serif text-h2">Något gick fel i Styrsam</h1>
        <p className="mt-4">Det du redan har sparat finns kvar. Ladda om sidan och försök igen. Händer det igen, skriv ner vad du gjorde och säg till oss.</p>
        <button onClick={() => location.reload()} className="mt-8 min-h-12 rounded-knapp bg-primary px-6 font-bold text-on-primary">Ladda om sidan</button>
      </main>
    )
  }
}
