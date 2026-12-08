import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// base './' så att bygget fungerar från vilken sökväg som helst (även som artifact)
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
