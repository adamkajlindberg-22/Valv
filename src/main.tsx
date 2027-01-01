import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { Felgrans } from './Felgrans'
// Webbläsaren frågar om installation tidigt. Frågan ska fångas innan appen har ritats.
import './live/Hemskarm'
import { startaDatumfalt } from './datumfalt'
import { startaOversattningsskydd } from './oversattning'

startaDatumfalt()
startaOversattningsskydd()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Felgrans>
      <App />
    </Felgrans>
  </StrictMode>,
)
