const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('stradaDesktop', Object.freeze({
  isDesktop: true,
  platform: process.platform,
  electronVersion: process.versions.electron,
  chromeVersion: process.versions.chrome
}))
