import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// VITE_BASE : chemin de publication ("/" sur Vercel ou getjetpix.com, "/jetpix-app/" sur GitHub Pages).
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  build: { target: 'es2022', sourcemap: false },
})
