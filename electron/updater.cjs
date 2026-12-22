// Actualizaciones: la versión instalada se descarga e instala sola (electron-updater, desde las
// releases públicas de GitHub); la portable solo avisa y enlaza a la descarga.
const { app, ipcMain } = require('electron')

const REPO = 'JetLagFox/lmu-telemetry'
const RELEASES = `https://github.com/${REPO}/releases/latest`
const portable = !!process.env.PORTABLE_EXECUTABLE_FILE

/** estado que ve la interfaz: idle | checking | none | downloading | ready | available (portable) | error */
let state = { state: 'idle' }
let win = null
const set = (s) => {
  state = s
  win?.webContents.send('update:status', state)
}

const newer = (a, b) => {
  const pa = a.replace(/^v/, '').split('.').map(Number)
  const pb = b.replace(/^v/, '').split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0)
  return false
}

async function checkPortable() {
  set({ state: 'checking' })
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { accept: 'application/vnd.github+json' } })
    if (!r.ok) throw new Error(`GitHub ${r.status}`)
    const rel = await r.json()
    if (rel.tag_name && newer(rel.tag_name, app.getVersion())) set({ state: 'available', version: rel.tag_name.replace(/^v/, ''), url: rel.html_url || RELEASES })
    else set({ state: 'none', checkedAt: Date.now() })
  } catch (e) {
    set({ state: 'error', message: String(e?.message ?? e) })
  }
}

let updater = null
function setupInstalled() {
  updater = require('electron-updater').autoUpdater
  updater.autoDownload = true
  updater.autoInstallOnAppQuit = true
  updater.on('checking-for-update', () => state.state !== 'downloading' && state.state !== 'ready' && set({ state: 'checking' }))
  updater.on('update-not-available', () => set({ state: 'none', checkedAt: Date.now() }))
  updater.on('update-available', (i) => set({ state: 'downloading', version: i.version, percent: 0 }))
  updater.on('download-progress', (p) => set({ ...state, state: 'downloading', percent: Math.round(p.percent) }))
  updater.on('update-downloaded', (i) => set({ state: 'ready', version: i.version }))
  updater.on('error', (e) => {
    console.warn('[update]', e?.message ?? e)
    if (state.state !== 'ready') set({ state: 'error', message: String(e?.message ?? e).split('\n')[0] })
  })
}

const check = () => {
  if (state.state === 'downloading' || state.state === 'ready') return
  return portable ? checkPortable() : updater?.checkForUpdates().catch(() => {})
}

function initUpdates(window) {
  win = window
  ipcMain.handle('update:get', () => state)
  ipcMain.handle('update:check', async () => {
    if (!app.isPackaged && !process.env.LMU_FAKE_UPDATE) return { state: 'none', checkedAt: Date.now(), dev: true }
    await check()
    return state
  })
  ipcMain.handle('update:install', () => {
    if (state.state === 'ready') updater?.quitAndInstall(true, true)
  })
  // pruebas de la interfaz sin publicar nada: LMU_FAKE_UPDATE=ready|available
  const fake = process.env.LMU_FAKE_UPDATE
  if (fake) {
    if (fake === 'download') {
      let p = 0
      const id = setInterval(() => {
        p += 10
        if (p > 100) {
          clearInterval(id)
          set({ state: 'ready', version: '9.9.9' })
        } else set({ state: 'downloading', version: '9.9.9', percent: p })
      }, 700)
      return
    }
    setTimeout(() => set(fake === 'available' ? { state: 'available', version: '9.9.9', url: RELEASES } : { state: 'ready', version: '9.9.9' }), 3000)
    return
  }
  if (!app.isPackaged) return
  if (!portable) setupInstalled()
  setTimeout(check, 3000)
  setInterval(check, 6 * 60 * 60 * 1000)
}

module.exports = { initUpdates }
