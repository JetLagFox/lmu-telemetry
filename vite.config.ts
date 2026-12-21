import react from '@vitejs/plugin-react'
import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

// Los ficheros de ejemplo de public/__samples llevan datos personales (nombre, Steam ID):
// solo se sirven en desarrollo y nunca acaban en la compilación.
const dropSamples = (): Plugin => ({
  name: 'drop-dev-samples',
  apply: 'build',
  closeBundle() {
    rmSync(resolve(__dirname, 'dist/__samples'), { recursive: true, force: true })
  },
})

// base relativa: funciona en GitHub Pages, Netlify, Vercel, cualquier hosting estático y en la app de escritorio
export default defineConfig({
  base: './',
  plugins: [react(), dropSamples()],
  build: { chunkSizeWarningLimit: 1500 },
})
