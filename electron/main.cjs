// Proceso principal de la app de escritorio (Windows/macOS/Linux).
// Lee directamente las carpetas de telemetría y logs de Le Mans Ultimate, las vigila
// y avisa a la interfaz cuando aparece o cambia un fichero. No sube nada a ningún sitio.
const { app, BrowserWindow, ipcMain, dialog, protocol, shell } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const fsp = fs.promises
const { initUpdates } = require('./updater.cjs')

const DIST = path.join(__dirname, '..', 'dist')
const DEV_URL = process.env.VITE_DEV_URL
// pruebas: perfil aislado y consola del renderer en stdout
if (process.env.LMU_USERDATA) app.setPath('userData', process.env.LMU_USERDATA)
const DEBUG = !!process.env.LMU_DEBUG

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
])

// ---------- configuración ----------
const configPath = () => path.join(app.getPath('userData'), 'config.json')

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath(), 'utf8'))
  } catch {
    return null
  }
}

function writeConfig(cfg) {
  fs.mkdirSync(path.dirname(configPath()), { recursive: true })
  fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2))
}

/** Busca la instalación del juego en las rutas típicas de Steam. */
function detectDefaults() {
  const roots = []
  if (process.platform === 'win32') {
    roots.push('C:\\Program Files (x86)\\Steam\\steamapps\\common\\Le Mans Ultimate\\UserData')
    roots.push('C:\\Program Files\\Steam\\steamapps\\common\\Le Mans Ultimate\\UserData')
    for (const d of 'CDEFGH') {
      roots.push(`${d}:\\SteamLibrary\\steamapps\\common\\Le Mans Ultimate\\UserData`)
      roots.push(`${d}:\\Steam\\steamapps\\common\\Le Mans Ultimate\\UserData`)
      roots.push(`${d}:\\Games\\Steam\\steamapps\\common\\Le Mans Ultimate\\UserData`)
    }
  }
  const found = roots.find((r) => fs.existsSync(path.join(r, 'Telemetry')))
  const root = found ?? roots[0] ?? ''
  return {
    telemetryDir: root ? path.join(root, 'Telemetry') : '',
    logDir: root ? path.join(root, 'Log') : '',
    found: !!found,
  }
}

const isDir = (p) => {
  try {
    return !!p && fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

async function listDir(dir, re) {
  if (!isDir(dir)) return []
  const out = []
  for (const name of await fsp.readdir(dir)) {
    if (!re.test(name)) continue
    const p = path.join(dir, name)
    try {
      const st = await fsp.stat(p)
      if (st.isFile()) out.push({ name, path: p, size: st.size, mtime: st.mtimeMs })
    } catch {
      /* fichero en uso o borrado */
    }
  }
  return out
}

/** Solo se pueden leer ficheros de las carpetas configuradas. */
function allowed(p) {
  const cfg = readConfig()
  if (!cfg) return false
  const r = path.resolve(p)
  return [cfg.telemetryDir, cfg.logDir].some((d) => d && (r === path.resolve(d) || r.startsWith(path.resolve(d) + path.sep)))
}

// ---------- vigilancia de carpetas ----------
let watchers = []
let win = null
let debounce = null

function notifyChanged() {
  clearTimeout(debounce)
  debounce = setTimeout(() => win?.webContents.send('files:changed'), 1500)
}

function startWatching() {
  for (const w of watchers) w.close()
  watchers = []
  const cfg = readConfig()
  if (!cfg) return
  for (const dir of [cfg.telemetryDir, cfg.logDir]) {
    if (!isDir(dir)) continue
    try {
      watchers.push(fs.watch(dir, { persistent: false }, notifyChanged))
    } catch {
      /* sin permisos: la interfaz vuelve a comprobar cada minuto */
    }
  }
}

// ---------- IPC ----------
// si la carpeta de telemetría guardada ya no existe (reinstalación, otro disco…) se vuelve a pedir
const validConfig = () => {
  const c = readConfig()
  return c && isDir(c.telemetryDir) ? c : null
}

ipcMain.handle('config:get', () => ({ config: validConfig(), saved: readConfig(), defaults: detectDefaults(), platform: process.platform, version: app.getVersion() }))

ipcMain.handle('config:set', (_e, cfg) => {
  const clean = { telemetryDir: String(cfg?.telemetryDir ?? ''), logDir: String(cfg?.logDir ?? '') }
  if (!isDir(clean.telemetryDir)) return { ok: false, error: 'telemetry' }
  if (clean.logDir && !isDir(clean.logDir)) return { ok: false, error: 'log' }
  writeConfig(clean)
  startWatching()
  return { ok: true }
})

ipcMain.handle('dialog:pick', async (_e, title, defaultPath) => {
  const r = await dialog.showOpenDialog(win, { title, defaultPath: isDir(defaultPath) ? defaultPath : undefined, properties: ['openDirectory'] })
  return r.canceled ? null : r.filePaths[0]
})

ipcMain.handle('files:list', async () => {
  const cfg = readConfig()
  if (!cfg) return { telemetry: [], logs: [] }
  return {
    telemetry: await listDir(cfg.telemetryDir, /\.duckdb$/i),
    logs: await listDir(cfg.logDir, /^trace_.*\.txt$/i),
  }
})

ipcMain.handle('files:read', async (_e, p) => {
  if (!allowed(p)) throw new Error('Ruta no permitida')
  const buf = await fsp.readFile(p)
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
})

ipcMain.handle('app:open', (_e, url) => {
  if (/^https:\/\//.test(url)) shell.openExternal(url)
})

// ---------- ventana ----------
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

function createWindow() {
  win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1000,
    minHeight: 600,
    backgroundColor: '#02041a',
    title: 'LMU Telemetry',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  })
  win.once('ready-to-show', () => win.show())
  if (DEBUG) win.webContents.on('console-message', (e) => console.log('[renderer]', e.level, e.message))
  // enlaces externos en el navegador del sistema
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.loadURL(DEV_URL || 'app://bundle/index.html')
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.whenReady().then(() => {
    protocol.handle('app', async (req) => {
      const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '') || 'index.html'
      const file = path.resolve(DIST, rel)
      if (!file.startsWith(DIST + path.sep)) return new Response('Not found', { status: 404 })
      try {
        const data = await fsp.readFile(file)
        return new Response(data, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' } })
      } catch {
        return new Response('Not found', { status: 404 })
      }
    })
    startWatching()
    createWindow()
    initUpdates(win)
  })
  app.on('window-all-closed', () => app.quit())
}
