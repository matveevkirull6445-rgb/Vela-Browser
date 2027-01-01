const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('vela', {
  act: (name, data) => ipcRenderer.send('command', name, data),
  listen: callback => ipcRenderer.on('update', (_, event, data)=>callback(event, data))
})
