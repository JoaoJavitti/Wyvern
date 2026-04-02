const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getGames: () => ipcRenderer.invoke('get-games'),
    addGame: (game) => ipcRenderer.invoke('add-game', game),
    removeGame: (gamePath) => ipcRenderer.invoke('remove-game', gamePath),
    launchGame: (path) => ipcRenderer.invoke('launch-game', path),
    readDir: (p, sortType, filterStr) => ipcRenderer.invoke('read-dir', p, sortType, filterStr),
    readImageBase64: (p) => ipcRenderer.invoke('read-image-base64', p),
    setCoverData: (gamePath, dataUrl) => ipcRenderer.invoke('set-cover', gamePath, dataUrl),
    renameGame: (gamePath, newName) => ipcRenderer.invoke('rename-game', gamePath, newName),
    searchOnlineCovers: (term) => ipcRenderer.invoke('search-online-covers', term),
    downloadImageBase64: (url) => ipcRenderer.invoke('download-image-base64', url),
    getSettings: () => ipcRenderer.invoke('get-settings'),
    saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
    toggleFavorite: (gamePath) => ipcRenderer.invoke('toggle-favorite', gamePath),
    exitApp: () => ipcRenderer.send('exit-app'),
    onWindowFocus: (callback) => ipcRenderer.on('window-focus', callback)
});
