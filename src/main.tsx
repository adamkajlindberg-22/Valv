import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { Felgrans } from './Felgrans'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Felgrans>
      <App />
    </Felgrans>
  </StrictMode>,
)
