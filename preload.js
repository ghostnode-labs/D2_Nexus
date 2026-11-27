'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('d2', {
    call: (name, ...args) => ipcRenderer.invoke('d2:call', name, args),
    login: () => ipcRenderer.invoke('d2:login'),
    open: url => ipcRenderer.invoke('d2:open', url),
    platform: process.platform
});
