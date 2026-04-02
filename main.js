const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const dataPath = path.join(app.getPath('userData'), 'games.json');
const settingsPath = path.join(app.getPath('userData'), 'settings.json');

const defaultSettings = {
    autoStart: false,
    closeOnLaunch: false,
    controls: {
        select: 0,
        back: 1,
        remove: 3,
        cover: 8,
        menu: 9
    }
};

function getGames() {
    if (!fs.existsSync(dataPath)) return [];
    return JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
}

function getSettings() {
    if (!fs.existsSync(settingsPath)) {
        fs.writeFileSync(settingsPath, JSON.stringify(defaultSettings, null, 2));
        return defaultSettings;
    }
    return JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
}

function saveSettings(settings) {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
    
    // Handle Auto Start
    app.setLoginItemSettings({
        openAtLogin: settings.autoStart,
        path: app.getPath('exe')
    });
}


function removeGame(gamePath) {
    let games = getGames();
    games = games.filter(g => g.path !== gamePath);
    fs.writeFileSync(dataPath, JSON.stringify(games, null, 2));
}

function createWindow() {
    const mainWindow = new BrowserWindow({
        width: 1280,
        height: 720,
        backgroundColor: '#0B0E14',
        fullscreen: true,
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js')
        }
    });
    mainWindow.setMenuBarVisibility(false);
    mainWindow.loadFile('index.html');
    mainWindow.on('focus', () => mainWindow.webContents.send('window-focus', true));
    mainWindow.on('blur', () => mainWindow.webContents.send('window-focus', false));
}

app.whenReady().then(() => {
    ipcMain.handle('get-games', () => {
        try {
            return { success: true, data: getGames() };
        } catch (e) { return { success: false, error: e.message, stack: e.stack }; }
    });

    ipcMain.handle('add-game', async (event, gameData) => {
        try {
            const games = getGames();
            if (games.find(g => g.path === gameData.path)) throw new Error(`Game already in library: ${gameData.path}`);
            let iconData = null;
            try {
                const nativeIcon = await app.getFileIcon(gameData.path, { size: 'large' });
                iconData = nativeIcon.toDataURL();
            } catch (ignore) { console.warn('Could not extract icon from executable'); }

            gameData.iconData = iconData || '';
            games.push(gameData);
            fs.writeFileSync(dataPath, JSON.stringify(games, null, 2));
            return { success: true, data: games };
        } catch (e) { return { success: false, error: e.message, stack: e.stack }; }
    });

    ipcMain.handle('remove-game', (event, gamePath) => {
        try {
            let games = getGames();
            games = games.filter(g => g.path !== gamePath);
            fs.writeFileSync(dataPath, JSON.stringify(games, null, 2));
            return { success: true, data: games };
        } catch (e) { return { success: false, error: e.message, stack: e.stack }; }
    });

    ipcMain.handle('set-cover', (event, gamePath, coverData) => {
        try {
            const games = getGames();
            const game = games.find(g => g.path === gamePath);
            if (game) {
                game.customCoverData = coverData;
                fs.writeFileSync(dataPath, JSON.stringify(games, null, 2));
                return { success: true, data: games };
            }
            throw new Error(`Game not found: ${gamePath}`);
        } catch (e) { return { success: false, error: e.message, stack: e.stack }; }
    });


    ipcMain.handle('rename-game', (event, gamePath, newName) => {
        try {
            const games = getGames();
            const game = games.find(g => g.path === gamePath);
            if (game) {
                game.name = newName;
                fs.writeFileSync(dataPath, JSON.stringify(games, null, 2));
                return { success: true, data: games };
            }
            throw new Error(`Game not found: ${gamePath}`);
        } catch (e) { return { success: false, error: e.message, stack: e.stack }; }
    });

    ipcMain.handle('launch-game', async (event, gamePath) => {
        const settings = getSettings();
        let updatedGames = null;
        try {
            const games = getGames();
            const game = games.find(g => g.path === gamePath);
            if (game) {
                game.lastPlayed = Date.now();
                fs.writeFileSync(dataPath, JSON.stringify(games, null, 2));
                updatedGames = games;
            }
        } catch (e) {
            console.error('Failed to update lastPlayed:', e);
        }

        const result = await shell.openPath(gamePath);
        if (result) return { success: false, error: result };

        if (settings.closeOnLaunch) {
            setTimeout(() => app.quit(), 2000); // Give some time for shell to open
        }

        return { success: true, data: updatedGames };
    });

    ipcMain.handle('toggle-favorite', async (event, gamePath) => {
        try {
            const games = getGames();
            const game = games.find(g => g.path === gamePath);
            if (game) {
                game.isFavorite = !game.isFavorite;
                fs.writeFileSync(dataPath, JSON.stringify(games, null, 2));
                return { success: true, data: games };
            }
            throw new Error(`Game not found: ${gamePath}`);
        } catch (e) { return { success: false, error: e.message, stack: e.stack }; }
    });

    ipcMain.handle('get-settings', () => {
        try {
            return { success: true, data: getSettings() };
        } catch (e) { return { success: false, error: e.message }; }
    });

    ipcMain.handle('save-settings', (event, settings) => {
        try {
            saveSettings(settings);
            return { success: true };
        } catch (e) { return { success: false, error: e.message }; }
    });

    // File Explorer backend
    ipcMain.handle('read-dir', async (event, dirPath, sortObj = { type: 'none', dir: 'asc' }, filterStr = '') => {
        try {
            if (!dirPath) dirPath = app.getPath('home');
            dirPath = path.resolve(dirPath);
            const dirents = fs.readdirSync(dirPath, { withFileTypes: true });
            let files = [];
            const parentDir = path.dirname(dirPath);
            if (parentDir !== dirPath && !filterStr) {
                files.push({ name: '..', isDir: true, path: parentDir, size: 0, mtimeMs: 0 });
            }
            const term = filterStr.toLowerCase();

            for (const dirent of dirents) {
                try {
                    if (term && !dirent.name.toLowerCase().includes(term)) continue;

                    const fullPath = path.join(dirPath, dirent.name);
                    const stat = fs.statSync(fullPath);
                    if (dirent.isDirectory()) {
                        if (!dirent.name.startsWith('.')) files.push({ name: dirent.name, isDir: true, path: fullPath, size: stat.size, mtimeMs: stat.mtimeMs });
                    } else if (dirent.isFile()) {
                        const ext = path.extname(dirent.name).toLowerCase();
                        if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) {
                            files.push({ name: dirent.name, isDir: false, path: fullPath, size: stat.size, mtimeMs: stat.mtimeMs });
                        }
                    }
                } catch (e) { }
            }
            files.sort((a, b) => {
                if (a.name === '..') return -1;
                if (b.name === '..') return 1;
                if (a.isDir && !b.isDir) return -1;
                if (!a.isDir && b.isDir) return 1;

                if (sortObj.type === 'none') return 0;
                let res = 0;
                if (sortObj.type === 'date') res = b.mtimeMs - a.mtimeMs;
                else if (sortObj.type === 'size') res = b.size - a.size;
                else res = a.name.localeCompare(b.name);

                return sortObj.dir === 'asc' ? res : -res;
            });
            return { success: true, path: dirPath, files };
        } catch (e) { return { success: false, error: e.message }; }
    });

    ipcMain.handle('read-image-base64', async (event, imgPath) => {
        try {
            const data = fs.readFileSync(imgPath);
            const ext = path.extname(imgPath).toLowerCase().substring(1);
            return { success: true, dataUrl: `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${data.toString('base64')}` };
        } catch (e) { return { success: false, error: e.message }; }
    });

    ipcMain.handle('search-online-covers', async (event, term) => {
        try {
            const query = encodeURIComponent(term);
            const response = await fetch(`https://www.bing.com/images/search?q=${query}&form=HDRSC2&first=1`, {
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
            });
            if (!response.ok) throw new Error(`Bing Image Search returned status ${response.status}`);
            const html = await response.text();
            const regex = /murl&quot;:&quot;(.*?)&quot;/g;
            let match;
            let results = [];
            let seen = new Set();
            while ((match = regex.exec(html)) !== null && results.length < 50) {
                const url = match[1];
                if (!seen.has(url)) {
                    seen.add(url);
                    results.push({ name: term, url: url, thumb: url });
                }
            }
            return { success: true, data: results };
        } catch (e) { return { success: false, error: e.message, stack: e.stack }; }
    });

    ipcMain.handle('download-image-base64', async (event, urlStr) => {
        try {
            const response = await fetch(urlStr);
            if (!response.ok) throw new Error(`Failed to download image HTTP ${response.status}`);
            const buffer = await response.arrayBuffer();
            const base64 = Buffer.from(buffer).toString('base64');
            return { success: true, dataUrl: `data:image/jpeg;base64,${base64}` };
        } catch (e) { return { success: false, error: e.message, stack: e.stack }; }
    });

    ipcMain.on('exit-app', () => {
        app.quit();
    });

    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
