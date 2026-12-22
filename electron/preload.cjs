// Puente seguro entre la interfaz y el sistema de ficheros (solo lo imprescindible).
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('lmuDesktop', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (cfg) => ipcRenderer.invoke('config:set', cfg),
  pickFolder: (title, defaultPath) => ipcRenderer.invoke('dialog:pick', title, defaultPath),
  listFiles: () => ipcRenderer.invoke('files:list'),
  readFile: (p) => ipcRenderer.invoke('files:read', p),
  openExternal: (url) => ipcRenderer.invoke('app:open', url),
  getUpdate: () => ipcRenderer.invoke('update:get'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  onUpdate: (cb) => {
    const l = (_e, s) => cb(s)
    ipcRenderer.on('update:status', l)
    return () => ipcRenderer.removeListener('update:status', l)
  },
  onFilesChanged: (cb) => {
    const l = () => cb()
    ipcRenderer.on('files:changed', l)
    return () => ipcRenderer.removeListener('files:changed', l)
  },
})
