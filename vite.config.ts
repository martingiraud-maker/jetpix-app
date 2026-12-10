import { defineConfig, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// VITE_BASE : chemin de publication ("/" sur Vercel ou getjetpix.com, "/jetpix-app/" sur GitHub Pages).
const base = process.env.VITE_BASE ?? '/'

// Deux pages : le site vitrine statique (index.html, servi à la racine)
// et l'application (app.html, servie pour toutes ses routes : /app, /registre, /handler…).
// En production, vercel.json / _redirects / 404.html font ce renvoi ; ce plugin fait de même en dev et en preview.
function appRoutes(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const [path, query] = (req.url ?? '').split('?')
    const html = (req.headers.accept ?? '').includes('text/html')
    const isSite = path === base || path === `${base}index.html`
    if (html && !isSite && path.startsWith(base) && !path.startsWith(`${base}@`) && !path.split('/').pop()!.includes('.')) {
      req.url = `${base}app.html${query ? `?${query}` : ''}`
    }
    next()
  }
  return {
    name: 'jetpix-app-routes',
    configureServer: (s) => { s.middlewares.use(rewrite) },
    configurePreviewServer: (s) => { s.middlewares.use(rewrite) },
  }
}

export default defineConfig({
  base,
  plugins: [react(), appRoutes()],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: { input: { site: resolve(import.meta.dirname, 'index.html'), app: resolve(import.meta.dirname, 'app.html') } },
  },
})
