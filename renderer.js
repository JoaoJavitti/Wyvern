// Global State
let games = [];
let filteredGames = [];
let focusables = [];
let focusedIndex = 0;
let appState = 'games'; // games | cover-source | explorer | online-search | keyboard | exit
let currentFilter = 'all'; // recent | favorite | all
let gameToSetCover = null;

let currentDirPath = '';
let currentSort = { type: 'lastPlayed', dir: 'desc' }; // default sort

let currentSettings = null;
let remappingKey = null;
let isCapturingInput = false;

// Lazy Loading Explorer
let explorerFiles = [];
let explorerCurrentPage = 1;
const explorerPageSize = 50;

// DOM
const gamesGrid = document.getElementById('games-grid');
const mainSearchInput = document.getElementById('search-input');
const template = document.getElementById('game-card-template');
const featuredGameSection = document.getElementById('featured-game');
const recentActivityList = document.getElementById('recent-activity-list');
const heroBackground = document.getElementById('hero-background');
const totalGamesBadge = document.getElementById('total-games-badge');
const currentSortDisplay = document.getElementById('current-sort-display');

const coverSourceModal = document.getElementById('cover-source-modal');
const explorerModal = document.getElementById('file-explorer-modal');
const onlineSearchModal = document.getElementById('online-search-modal');
const keyboardModal = document.getElementById('virtual-keyboard');
const exitModal = document.getElementById('exit-modal');
const optionsModal = document.getElementById('options-modal');
const sidebar = document.querySelector('.sidebar');
const optionsBtn = document.getElementById('options-btn');

const errorModal = document.getElementById('error-modal');
const errorTitle = document.getElementById('error-title');
const errorDesc = document.getElementById('error-desc');
const errorStack = document.getElementById('error-stack');
const errorCopyBtn = document.getElementById('error-copy-btn');
const errorCloseBtn = document.getElementById('error-close-btn');

const explorerGrid = document.getElementById('explorer-grid');
const explorerPath = document.getElementById('explorer-path');
const expSearchInput = document.getElementById('exp-search-input');
const dropOverlay = document.getElementById('drop-overlay');
const onlineGrid = document.getElementById('online-grid');
const onlineSearchInput = document.getElementById('online-search-input');

// Keyboard
const vkbLayout = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
    ['SPACE', 'BACKSPACE', 'DONE']
];
let keyboardTargetInput = null;
let keyboardInputValue = '';

// Gamepad
const gamepadState = {};
let homeHoldStartTime = 0;
let inputCooldown = false;
let currentGamepadType = 'keyboard';
let cursorTimeout;

function showCursor() {
    document.body.classList.remove('no-cursor');
    clearTimeout(cursorTimeout);
    cursorTimeout = setTimeout(hideCursor, 3000);
}

function hideCursor() {
    document.body.classList.add('no-cursor');
}

// Observer for lazy loading thumbnails
const lazyObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            const item = entry.target;
            if (item.dataset.loaded === 'false' && item.dataset.isdir === 'false') {
                item.dataset.loaded = 'true';
                lazyObserver.unobserve(item);
                window.electronAPI.readImageBase64(item.dataset.path).then(res => {
                    if (res && res.success) item.innerHTML = `<img src="${res.dataUrl}"/><span>${item.dataset.filename}</span>`;
                });
            }
        }
    });
}, { root: explorerGrid, rootMargin: '200px' });

const lazyOnlineObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            const item = entry.target;
            if (item.dataset.loaded === 'false') {
                item.dataset.loaded = 'true';
                lazyOnlineObserver.unobserve(item);
                item.innerHTML = `<img src="${item.dataset.url}" onerror="this.src='${item.dataset.thumb}'"/><span>${item.dataset.name}</span>`;
            }
        }
    });
}, { root: onlineGrid, rootMargin: '200px' });

// Init
async function init() {
    try {
        const res = await window.electronAPI.getGames();
        if (res.success) {
            games = res.data;
        } else {
            console.error('Failed to get games array:', res.error);
            showErrorModal('Initialization Error', 'Failed to load games from storage.', res.error);
            games = [];
        }
        
        filteredGames = [...games];
        
        const settingsRes = await window.electronAPI.getSettings();
        if (settingsRes.success) {
            currentSettings = settingsRes.data;
            applySettings();
        }

        renderGames();
        buildKeyboard();
        setupGenericHandlers();
        requestAnimationFrame(gamepadLoop);

        mainSearchInput.addEventListener('input', (e) => {
            renderGames();
        });

        // Sidebar filter handlers
        document.querySelectorAll('.nav-item[data-filter]').forEach(item => {
            item.addEventListener('click', () => {
                document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
                item.classList.add('active');
                currentFilter = item.dataset.filter;
                renderGames();
            });
        });

        expSearchInput.addEventListener('input', (e) => {
            if (appState === 'explorer') loadDirectory(currentDirPath);
        });

        // Native Physical Keyboard override
        document.addEventListener('input', (e) => {
            if (appState === 'keyboard' && keyboardTargetInput && e.target === keyboardTargetInput) {
                keyboardInputValue = keyboardTargetInput.value;
                vkbDisplay.textContent = keyboardInputValue || '_';
            }
        });

        explorerGrid.addEventListener('scroll', () => {
            if (explorerGrid.scrollTop + explorerGrid.clientHeight >= explorerGrid.scrollHeight - 200) {
                if (explorerCurrentPage * explorerPageSize < explorerFiles.length) {
                    explorerCurrentPage++;
                    renderExplorerChunk();
                }
            }
        });

        // Cursor management
        document.addEventListener('mousemove', showCursor);
        document.addEventListener('mousedown', showCursor);
        document.addEventListener('keydown', showCursor);
        showCursor();
    } catch (err) {
        console.error('Core init error:', err);
        showErrorModal('Critical Error', 'Falha ao iniciar o Wyvern Launcher.', err.message + '\n' + err.stack);
    } finally {
        setTimeout(() => {
            const splash = document.getElementById('splash-screen');
            if (splash) splash.classList.add('fade-out');
        }, 1500);
    }
}

function getActiveContainer() {
    if (appState === 'error') return errorModal;
    if (appState === 'games') return document.querySelector('#app');
    if (appState === 'cover-source') return coverSourceModal;
    if (appState === 'explorer') return explorerModal;
    if (appState === 'online-search') return onlineSearchModal;
    if (appState === 'keyboard') return keyboardModal;
    if (appState === 'exit') return exitModal;
    if (appState === 'options') return optionsModal;
    return document.body;
}

function applySettings() {
    if (!currentSettings) return;
    
    // Toggles
    const autoStartToggle = document.getElementById('autostart-toggle');
    const closeOnLaunchToggle = document.getElementById('closeonlaunch-toggle');
    
    if (currentSettings.autoStart) autoStartToggle.classList.add('active');
    else autoStartToggle.classList.remove('active');
    
    if (currentSettings.closeOnLaunch) closeOnLaunchToggle.classList.add('active');
    else closeOnLaunchToggle.classList.remove('active');
    
    // Bindings
    updateBindingVisual('select', currentSettings.controls.select);
    updateBindingVisual('back', currentSettings.controls.back);
    updateBindingVisual('remove', currentSettings.controls.remove);
    updateBindingVisual('cover', currentSettings.controls.cover);
    updateBindingVisual('menu', currentSettings.controls.menu);
}

function updateBindingVisual(key, btnIndex) {
    const el = document.getElementById(`bind-${key}`);
    if (!el) return;
    
    const icon = getButtonIconPath(btnIndex);
    if (icon) {
        el.innerHTML = `<img src="${icon}" style="width:20px; height:20px; filter: drop-shadow(0 0 5px rgba(255,255,255,0.4));"/>`;
    } else {
        el.textContent = `Botão ${btnIndex}`;
    }
}

function getButtonIconPath(btnIndex) {
    const map = {
        0: 'assets/outline-cross.svg',
        1: 'assets/outline-circle.svg',
        2: 'assets/outline-square.svg',
        3: 'assets/outline-triangle.svg',
        8: 'assets/plain-small-option.svg',
        9: 'assets/plain-small-option.svg'
    };
    return map[btnIndex] || null;
}

function updateJoystickList() {
    const container = document.getElementById('joystick-list');
    if (!container) return;

    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    const activePads = Array.from(gamepads).filter(gp => gp !== null);

    if (activePads.length === 0) {
        container.innerHTML = '<p style="color: var(--text-muted); font-size: 14px;">Nenhum controle detectado.</p>';
        return;
    }

    container.innerHTML = '';
    activePads.forEach(gp => {
        const item = document.createElement('div');
        item.className = 'joystick-item';
        item.innerHTML = `
            <div class="joystick-status"></div>
            <span>${gp.id}</span>
            <span style="margin-left:auto; color:var(--text-muted); font-size:12px;">Slot ${gp.index}</span>
        `;
        container.appendChild(item);
    });
}

function updateFocusables() {
    const container = getActiveContainer();
    focusables = Array.from(container.querySelectorAll('.focusable'));
    if (focusables.length > 0) {
        if (focusedIndex >= focusables.length) focusedIndex = focusables.length - 1;
        if (focusedIndex < 0) focusedIndex = 0;
        applyFocus();
    }
}

function applyFocus() {
    focusables.forEach((f, idx) => {
        if (idx === focusedIndex) {
            f.classList.add('focused');
            f.scrollIntoView({ behavior: 'smooth', block: 'center' });
            
            // Update Hero Background when focusing a game card
            if (f.dataset.type === 'game') {
                const game = games.find(g => g.path === f.dataset.path);
                if (game) {
                    const bg = game.customCoverData || game.iconData || '';
                    heroBackground.style.backgroundImage = `url(${bg})`;
                }
            }
        } else {
            f.classList.remove('focused');
        }
    });
}

function updateUIHints(type) {
    if (currentGamepadType === type) return;
    currentGamepadType = type;

    // Always use these mapped PS icons
    const icons = {
        bottom: 'assets/outline-cross.svg',
        right: 'assets/outline-circle.svg',
        left: 'assets/outline-square.svg',
        top: 'assets/outline-triangle.svg',
        options: 'assets/plain-small-option.svg'
    };

    const l = document.getElementById('icon-launch');
    const r = document.getElementById('icon-remove');
    const c = document.getElementById('icon-cover');
    if (l) l.src = icons.bottom;
    if (r) r.src = icons.top; // Y is top
    if (c) c.src = icons.options;

    document.querySelectorAll('.icon-select').forEach(el => el.src = icons.bottom);
    document.querySelectorAll('.icon-back').forEach(el => el.src = icons.right);
    document.querySelectorAll('.icon-space').forEach(el => el.src = icons.top);
    document.querySelectorAll('.icon-backspace').forEach(el => el.src = icons.right);
    document.querySelectorAll('.icon-enter').forEach(el => el.src = icons.left);
}

function updateSortUI() {
    document.querySelectorAll('.sort-btn').forEach(btn => {
        const arrow = btn.querySelector('.sort-arrow');
        if (btn.dataset.sort === currentSort.type) {
            arrow.textContent = currentSort.dir === 'asc' ? '▲' : '▼';
        } else {
            arrow.textContent = '';
        }
    });
}

// -----------------------------------------------------------------------------
// UI RENDERING
// -----------------------------------------------------------------------------
function createGameCard(game) {
    const clone = template.content.cloneNode(true);
    const card = clone.querySelector('.game-card');
    card.dataset.path = game.path;
    
    if (game.isFavorite) card.classList.add('is-favorite');
    
    let imgTag = card.querySelector('.game-cover-img');
    let fallback = card.querySelector('.game-icon-fallback');
    if (game.customCoverData || game.iconData) {
        imgTag.src = game.customCoverData || game.iconData;
        imgTag.style.display = 'block'; fallback.style.display = 'none';
    } else {
        imgTag.style.display = 'none'; fallback.style.display = 'flex';
    }
    
    const info = document.createElement('div');
    info.className = 'game-info';
    info.innerHTML = `
        <h3 class="game-title">${game.name}</h3>
        <div class="game-meta">
            <span class="game-time">${game.lastPlayed ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle; margin-right:4px;"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg> ${formatTimeAgo(game.lastPlayed)}` : ''}</span>
            <div class="favorite-indicator">
                <svg viewBox="0 0 24 24" fill="var(--accent)" stroke="var(--accent)" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
            </div>
        </div>
    `;
    card.querySelector('.card-glass').appendChild(info);
    
    gamesGrid.appendChild(clone);
}

function formatDate(timestamp) {
    if (!timestamp) return 'Nunca';
    const date = new Date(timestamp);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
}

function formatTimeAgo(timestamp) {
    const now = Date.now();
    const diff = now - timestamp;
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d atrás`;
    if (hours > 0) return `${hours}h atrás`;
    if (mins > 0) return `${mins}m atrás`;
    return 'Agora mesmo';
}

function renderHero(game) {
    featuredGameSection.innerHTML = '';
    if (!game) return;

    const hero = document.createElement('div');
    hero.className = 'hero-card focusable';
    hero.dataset.type = 'game';
    hero.dataset.path = game.path;
    
    const banner = game.customCoverData || game.iconData;
    
    hero.innerHTML = `
        <div class="hero-banner">
            <img src="${banner}" alt="Hero">
        </div>
        <div class="hero-info">
            <h1 style="font-size: 3.5rem; margin-bottom: 25px; font-weight:800; letter-spacing: -1px; text-shadow: 0 5px 15px rgba(0,0,0,0.5);">${game.name}</h1>
            <div class="hero-meta">
                <div>
                    <strong>JOGADO ULTIMAMENTE</strong>
                    <span style="display:flex; align-items:center; gap:8px;">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                        ${formatTimeAgo(game.lastPlayed)}
                    </span>
                </div>
                <div>
                    <strong>DATA DA ÚLTIMA VEZ JOGADO</strong>
                    <span style="display:flex; align-items:center; gap:8px;">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                        ${formatDate(game.lastPlayed)}
                    </span>
                </div>
            </div>
            
            <div class="hero-actions">
                <button class="btn-continue focusable" data-action="launch" data-path="${game.path}">CONTINUAR</button>
                <button class="btn-secondary focusable" data-action="game-settings" data-path="${game.path}">CONFIGURAÇÕES DO JOGO</button>
            </div>
        </div>
    `;
    featuredGameSection.appendChild(hero);
    
    // Set Hero Background
    const bg = game.customCoverData || game.iconData || '';
    heroBackground.style.backgroundImage = `url(${bg})`;
}

function renderActivity(recentGames) {
    recentActivityList.innerHTML = '';
    recentGames.forEach(game => {
        const item = document.createElement('div');
        item.className = 'activity-item focusable';
        item.dataset.type = 'game';
        item.dataset.path = game.path;
        item.innerHTML = `
            <div class="activity-thumb">
                <img src="${game.customCoverData || game.iconData}" alt="Thumb">
            </div>
            <div class="activity-info">
                <h4>${game.name}</h4>
                <p>${formatTimeAgo(game.lastPlayed)}</p>
            </div>
        `;
        recentActivityList.appendChild(item);
    });
}

function renderGames() {
    gamesGrid.innerHTML = '';
    totalGamesBadge.textContent = games.length;
    
    // Sort all games by lastPlayed
    const sortedByRecent = [...games].sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
    
    // Featured (last played)
    const featured = sortedByRecent.length > 0 ? sortedByRecent[0] : null;
    renderHero(featured);
    
    // Activity (2nd, 3rd, 4th)
    const activity = sortedByRecent.slice(1, 4);
    renderActivity(activity);

    // Apply Filters for the Grid
    let gridGames = [...games];
    if (currentFilter === 'recent') {
        gridGames = sortedByRecent;
    } else if (currentFilter === 'favorite') {
        gridGames = games.filter(g => g.isFavorite);
    }
    
    // Search filter
    const term = mainSearchInput.value.toLowerCase();
    if (term) gridGames = gridGames.filter(g => g.name.toLowerCase().includes(term));
    
    // Grid Sorting
    if (currentSort.type === 'name') {
        gridGames.sort((a, b) => a.name.localeCompare(b.name));
    } else if (currentSort.type === 'lastPlayed') {
        gridGames.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
    }

    gridGames.forEach(game => createGameCard(game));

    if (appState === 'games') updateFocusables();
}

// -----------------------------------------------------------------------------
// VIRTUAL KEYBOARD
// -----------------------------------------------------------------------------
const vkbDisplay = document.getElementById('vkb-display');
const vkbKeysContainer = document.getElementById('vkb-keys');

function buildKeyboard() {
    vkbKeysContainer.innerHTML = '';
    vkbLayout.forEach(row => {
        const rowEl = document.createElement('div');
        rowEl.className = 'vkb-keys-row';
        row.forEach(key => {
            const btn = document.createElement('div');
            btn.className = 'vkb-key focusable';
            btn.textContent = key;
            btn.dataset.key = key;
            if (key === 'SPACE') btn.classList.add('key-space');
            if (key === 'BACKSPACE' || key === 'DONE') btn.classList.add('key-wide');
            rowEl.appendChild(btn);
        });
        vkbKeysContainer.appendChild(rowEl);
    });
}

function openKeyboard(inputElement) {
    keyboardTargetInput = inputElement;
    keyboardInputValue = inputElement.value;
    vkbDisplay.textContent = keyboardInputValue || '_';

    appState = 'keyboard';
    keyboardModal.classList.remove('modal-hidden');
    focusedIndex = 0;
    updateFocusables();

    inputElement.focus();
}

function closeKeyboard() {
    keyboardModal.classList.add('modal-hidden');
    if (keyboardTargetInput === mainSearchInput) appState = 'games';
    else if (keyboardTargetInput === expSearchInput) appState = 'explorer';
    else if (keyboardTargetInput === onlineSearchInput) appState = 'online-search';
    else if (keyboardTargetInput === document.getElementById('rename-input')) {
        doRenameGame();
        return;
    }

    if (keyboardTargetInput) keyboardTargetInput.blur();

    updateFocusables();
    const inputIdx = focusables.findIndex(f => f === keyboardTargetInput || f.contains(keyboardTargetInput));
    if (inputIdx >= 0) { focusedIndex = inputIdx; applyFocus(); }
}

function processKeyInput(action) {
    if (!keyboardTargetInput) return;
    let val = keyboardInputValue;

    if (action === 'CHAR') {
        const el = focusables[focusedIndex];
        if (el && el.dataset.key) {
            const k = el.dataset.key;
            if (k === 'DONE') { closeKeyboard(); return; }
            else if (k === 'BACKSPACE') val = val.slice(0, -1);
            else if (k === 'SPACE') val += ' ';
            else val += k;
        }
    } else if (action === 'BACKSPACE') {
        val = val.slice(0, -1);
    } else if (action === 'SPACE') {
        val += ' ';
    } else if (action === 'DONE') {
        const isOnlineSearch = (keyboardTargetInput === onlineSearchInput);
        closeKeyboard();
        if (isOnlineSearch) doOnlineSearch();
        return;
    }

    keyboardInputValue = val;
    vkbDisplay.textContent = val || '_';
    keyboardTargetInput.value = val;
    keyboardTargetInput.dispatchEvent(new Event('input', { bubbles: true }));
}

// -----------------------------------------------------------------------------
// EXPLORER & SEARCH
// -----------------------------------------------------------------------------
async function loadDirectory(dirPath) {
    const res = await window.electronAPI.readDir(dirPath, currentSort, expSearchInput.value);
    if (res.success) {
        currentDirPath = res.path;
        explorerPath.textContent = currentDirPath;
        explorerFiles = res.files;
        explorerCurrentPage = 1;
        explorerGrid.innerHTML = '';
        renderExplorerChunk();
        explorerGrid.scrollTop = 0;
    } else {
        if (!dirPath) currentDirPath = 'C:\\';
    }
}

function renderExplorerChunk() {
    const start = (explorerCurrentPage - 1) * explorerPageSize;
    const end = Math.min(start + explorerPageSize, explorerFiles.length);

    for (let i = start; i < end; i++) {
        const f = explorerFiles[i];
        const item = document.createElement('div');
        item.className = 'explorer-item focusable';
        item.dataset.path = f.path; item.dataset.isdir = f.isDir;
        item.dataset.filename = f.name;

        if (f.isDir) {
            item.classList.add('is-dir');
            item.innerHTML = `<svg viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8z"/></svg><span>${f.name}</span>`;
            explorerGrid.appendChild(item);
        } else {
            item.dataset.loaded = 'false';
            item.innerHTML = `<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg><span>${f.name}</span>`;
            explorerGrid.appendChild(item);
            lazyObserver.observe(item);
        }
    }
    updateFocusables();
}

async function doOnlineSearch() {
    const term = onlineSearchInput.value.trim();
    if (!term) return;
    onlineGrid.innerHTML = '<p style="color:var(--text-muted); padding: 20px;">Searching Generic Image Bank...</p>';
    const res = await window.electronAPI.searchOnlineCovers(term);
    onlineGrid.innerHTML = '';

    if (!res.success) {
        showErrorModal('Search Error', res.error, res.stack);
        return;
    }

    const items = res.data;

    if (items.length === 0) {
        onlineGrid.innerHTML = '<p style="color:var(--text-muted); padding: 20px;">No results found.</p>';
    } else {
        items.forEach(item => {
            const el = document.createElement('div');
            el.className = 'explorer-item is-online focusable';
            el.dataset.url = item.url;
            el.dataset.thumb = item.thumb;
            el.dataset.name = item.name;
            el.dataset.loaded = 'false';
            el.innerHTML = `<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg><span>${item.name}</span>`;
            onlineGrid.appendChild(el);
            lazyOnlineObserver.observe(el);
        });
    }
    updateFocusables();
}

// -----------------------------------------------------------------------------
// MULTI-MODAL LOGIC
// -----------------------------------------------------------------------------
async function doRenameGame() {
    const renameInput = document.getElementById('rename-input');
    const newName = renameInput.value.trim();
    if (newName && gameToSetCover) {
        const res = await window.electronAPI.renameGame(gameToSetCover, newName);
        if (res.success) {
            games = res.data;
            const term = mainSearchInput.value.toLowerCase();
            filteredGames = term ? games.filter(g => g.name.toLowerCase().includes(term)) : [...games];
            renderGames();
        } else {
            showErrorModal('Rename Error', res.error, res.stack);
            return;
        }
    }
    closeModals();
}

function closeExitModal() {
    exitModal.classList.add('modal-hidden');
    appState = 'games';
    updateFocusables();
}

async function confirmExit() {
    await window.electronAPI.exitApp();
}

let isLaunching = false;
async function handleSelectAction() {
    const el = focusables[focusedIndex];
    if (!el) return;

    if (appState === 'games') {
        // Sidebar Navigation
        if (el.classList.contains('nav-item') && el.dataset.filter) {
            document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
            el.classList.add('active');
            currentFilter = el.dataset.filter;
            renderGames();
            return;
        }

        // Hero/Grid Actions
        if (el.dataset.type === 'game' || el.dataset.action === 'launch') {
            const gamePath = el.dataset.path;
            if (isLaunching) return;
            isLaunching = true;
            el.classList.add('launching');
            setTimeout(() => el.classList.remove('launching'), 500);
            const res = await window.electronAPI.launchGame(gamePath);
            if (res && res.success && res.data) {
                games = res.data;
                renderGames();
            }
        } else if (el.dataset.action === 'change-sort') {
            if (currentSort.type === 'lastPlayed') {
                currentSort.type = 'name';
                currentSortDisplay.textContent = 'NOME';
            } else {
                currentSort.type = 'lastPlayed';
                currentSortDisplay.textContent = 'DATA JOGADO';
            }
            renderGames();
        } else if (el.dataset.action === 'game-settings') {
            gameToSetCover = el.dataset.path;
            appState = 'cover-source';
            coverSourceModal.classList.remove('modal-hidden');
            focusedIndex = 0;
            updateFocusables();
        } else if (el.id === 'options-btn' || el.dataset.action === 'open-settings') {
            openOptions();
        } else if (el.dataset.action === 'add-game') {
            // Manual add or focus on drop?
        } else if (el.classList.contains('search-container')) {
            openKeyboard(mainSearchInput);
        }
    }
    else if (appState === 'keyboard') {
        processKeyInput('CHAR');
    }
    else if (appState === 'exit') {
        if (el.dataset.action === 'confirm-exit') {
            confirmExit();
        } else if (el.dataset.action === 'cancel-exit') {
            closeExitModal();
        }
    }
    else if (appState === 'cover-source') {
        if (el.dataset.action === 'rename-game') {
            const gn = games.find(g => g.path === gameToSetCover)?.name || '';
            const renameInput = document.getElementById('rename-input');
            renameInput.value = gn;
            openKeyboard(renameInput);
        } else if (el.dataset.action === 'source-local') {
            appState = 'explorer';
            coverSourceModal.classList.add('modal-hidden');
            explorerModal.classList.remove('modal-hidden');
            focusedIndex = 0;
            updateSortUI();
            loadDirectory(null);
        } else if (el.dataset.action === 'source-online') {
            appState = 'online-search';
            coverSourceModal.classList.add('modal-hidden');
            onlineSearchModal.classList.remove('modal-hidden');
            focusedIndex = 0;
            const gn = games.find(g => g.path === gameToSetCover)?.name || '';
            onlineSearchInput.value = gn;
            updateFocusables();
        }
    }
    else if (appState === 'explorer') {
        if (el.classList.contains('search-container')) {
            openKeyboard(expSearchInput);
        } else if (el.dataset.sort) {
            const st = el.dataset.sort;
            if (currentSort.type === st) {
                if (currentSort.dir === 'asc') currentSort.dir = 'desc';
                else { currentSort.type = 'none'; currentSort.dir = 'asc'; }
            } else {
                currentSort.type = st;
                currentSort.dir = 'asc';
            }
            updateSortUI();
            loadDirectory(currentDirPath);
        } else if (el.classList.contains('explorer-item')) {
            if (el.dataset.isdir === 'true') {
                focusedIndex = 0;
                loadDirectory(el.dataset.path);
            } else {
                const resBase64 = await window.electronAPI.readImageBase64(el.dataset.path);
                if (resBase64 && resBase64.success) {
                    if (gameToSetLandscape) {
                        const res = await window.electronAPI.setLandscape(gameToSetLandscape, resBase64.dataUrl);
                        if (res.success) games = res.data;
                        gameToSetLandscape = null;
                    } else if (gameToSetCover) {
                        const res = await window.electronAPI.setCoverData(gameToSetCover, resBase64.dataUrl);
                        if (res.success) games = res.data;
                    }
                    renderGames();
                } else if (resBase64 && !resBase64.success) {
                    showErrorModal('Read Image Error', resBase64.error, resBase64.stack);
                }
                closeModals();
            }
        }
    }
    else if (appState === 'online-search') {
        if (el.classList.contains('search-container')) {
            openKeyboard(onlineSearchInput);
        } else if (el.classList.contains('explorer-item')) {
            const resBase64 = await window.electronAPI.downloadImageBase64(el.dataset.url);
            if (resBase64 && resBase64.success && gameToSetCover) {
                const res = await window.electronAPI.setCoverData(gameToSetCover, resBase64.dataUrl);
                if (res.success) {
                    games = res.data;
                    const term = mainSearchInput.value.toLowerCase();
                    filteredGames = term ? games.filter(g => g.name.toLowerCase().includes(term)) : [...games];
                    renderGames();
                } else {
                    showErrorModal('Set Cover Error', res.error, res.stack);
                }
            } else if (resBase64 && !resBase64.success) {
                showErrorModal('Download Error', resBase64.error, resBase64.stack);
            }
            closeModals();
        }
    }
    else if (appState === 'error') {
        if (el === errorCopyBtn) {
            navigator.clipboard.writeText(errorDesc.textContent + '\\n' + errorStack.textContent);
            errorCopyBtn.textContent = 'Copied!';
            setTimeout(() => errorCopyBtn.textContent = 'Copy to Clipboard', 2000);
        } else if (el === errorCloseBtn) {
            errorModal.classList.add('modal-hidden');
            appState = 'games';
            updateFocusables();
        }
    }
    else if (appState === 'options') {
        if (el.dataset.action === 'toggle-autostart') {
            currentSettings.autoStart = !currentSettings.autoStart;
            window.electronAPI.saveSettings(currentSettings);
            applySettings();
        } else if (el.dataset.action === 'toggle-closeonlaunch') {
            currentSettings.closeOnLaunch = !currentSettings.closeOnLaunch;
            window.electronAPI.saveSettings(currentSettings);
            applySettings();
        } else if (el.dataset.action === 'remap') {
            startRemapping(el.dataset.key);
        }
    }
    else if (appState === 'exit') {
        if (el.dataset.action === 'confirm-exit') {
            window.electronAPI.exitApp();
        } else if (el.dataset.action === 'cancel-exit') {
            closeModals();
        }
    }
}

function openOptions() {
    appState = 'options';
    optionsModal.classList.remove('modal-hidden');
    focusedIndex = 0;
    updateFocusables();
}

function closeOptions() {
    optionsModal.classList.add('modal-hidden');
    appState = 'games';
    updateFocusables();
}

function startRemapping(key) {
    if (remappingKey) return;
    remappingKey = key;
    isCapturingInput = false; // Wait for release
    const item = focusables[focusedIndex];
    if (item) item.classList.add('remapping');
    const bindingEl = document.getElementById(`bind-${key}`);
    if (bindingEl) bindingEl.textContent = '...Pressione Botão...';
}

function handleBackAction() {
    if (remappingKey) {
        const item = focusables[focusedIndex];
        if (item) item.classList.remove('remapping');
        remappingKey = null;
        applySettings();
        return;
    }
    if (appState === 'options') {
        closeOptions();
        return;
    }
    if (appState === 'explorer') {
        const parentDir = pathObj().dirname(currentDirPath);
        if (parentDir && parentDir !== currentDirPath) {
            focusedIndex = 0; loadDirectory(parentDir);
        } else { closeModals(); }
    } else if (appState === 'online-search' || appState === 'cover-source' || appState === 'exit') {
        closeModals();
    } else if (appState === 'keyboard') {
        processKeyInput('BACKSPACE');
    }
}

function closeModals() {
    coverSourceModal.classList.add('modal-hidden');
    explorerModal.classList.add('modal-hidden');
    onlineSearchModal.classList.add('modal-hidden');
    keyboardModal.classList.add('modal-hidden');
    exitModal.classList.add('modal-hidden');
    appState = 'games';
    updateFocusables();
}

function triggerSetCoverForSelected() {
    if (appState !== 'games') return;
    const el = focusables[focusedIndex];
    if (el && el.dataset.type === 'game') {
        gameToSetCover = el.dataset.path;
        appState = 'cover-source';
        coverSourceModal.classList.remove('modal-hidden');
        focusedIndex = 0;
        updateFocusables();
    }
}

function pathObj() {
    return {
        dirname: (p) => {
            const parts = p.split('\\');
            if (parts.length <= 1) return p;
            parts.pop();
            const res = parts.join('\\');
            return res.endsWith(':') ? res + '\\' : res;
        }
    };
}

async function removeSelectedGame() {
    const el = focusables[focusedIndex];
    if (el && el.dataset.type === 'game') {
        el.classList.add('removing');
        const res = await window.electronAPI.removeGame(el.dataset.path);
        if (res.success) {
            games = res.data;
            const term = mainSearchInput.value.toLowerCase();
            filteredGames = term ? games.filter(g => g.name.toLowerCase().includes(term)) : [...games];
            setTimeout(() => renderGames(), 200);
        } else {
            el.classList.remove('removing');
            showErrorModal('Remove Error', res.error, res.stack);
        }
    }
}

// -----------------------------------------------------------------------------
// GEOMETRIC SPATIAL NAVIGATION
// -----------------------------------------------------------------------------
function navigateSpatial(dx, dy) {
    if (focusables.length === 0) return;
    const currentEl = focusables[focusedIndex];
    if (!currentEl) return;

    const currentRect = currentEl.getBoundingClientRect();
    let bestDist = Infinity;
    let bestIndex = focusedIndex;

    const currentCenterX = currentRect.left + currentRect.width / 2;
    const currentCenterY = currentRect.top + currentRect.height / 2;

    for (let i = 0; i < focusables.length; i++) {
        if (i === focusedIndex) continue;
        const r = focusables[i].getBoundingClientRect();

        const targetCenterX = r.left + r.width / 2;
        const targetCenterY = r.top + r.height / 2;

        let valid = false;
        if (dx > 0 && targetCenterX > currentCenterX + 10) valid = true; // Right
        if (dx < 0 && targetCenterX < currentCenterX - 10) valid = true; // Left
        if (dy > 0 && targetCenterY > currentCenterY + 10) valid = true; // Down
        if (dy < 0 && targetCenterY < currentCenterY - 10) valid = true; // Up

        if (valid) {
            const distX = Math.abs(targetCenterX - currentCenterX);
            const distY = Math.abs(targetCenterY - currentCenterY);
            let score = Infinity;

            if (dx !== 0) {
                if (distY > r.height * 1.5) continue;
                score = distX + distY * 3;
            }
            if (dy !== 0) {
                const overlapX = Math.max(0, Math.min(r.right, currentRect.right) - Math.max(r.left, currentRect.left));
                if (overlapX > 0) {
                    score = distY;
                } else {
                    score = distY + distX * 2;
                }
            }

            if (score <= bestDist) {
                bestDist = score; bestIndex = i;
            }
        }
    }
    focusedIndex = bestIndex;
    applyFocus();
}

document.addEventListener('keydown', (e) => {
    if (document.activeElement.tagName === 'INPUT') {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === 'Escape') {
            document.activeElement.blur();
            if (appState === 'online-search' && e.key === 'Enter') doOnlineSearch();
            if (appState === 'keyboard' && e.key === 'Enter') {
                const isOnlineSearch = (keyboardTargetInput === onlineSearchInput);
                closeKeyboard();
                if (isOnlineSearch) doOnlineSearch();
            }
        }
        if (appState !== 'keyboard') {
            return;
        }
    }

    if (e.key === 'ArrowRight') navigateSpatial(1, 0);
    else if (e.key === 'ArrowLeft') navigateSpatial(-1, 0);
    else if (e.key === 'ArrowDown') navigateSpatial(0, 1);
    else if (e.key === 'ArrowUp') navigateSpatial(0, -1);
    else if (e.key === 'Enter') handleSelectAction();
    else if (e.key === 'Backspace' || e.key === 'Escape') handleBackAction();
    else if (e.key === 'Delete' && appState === 'games') removeSelectedGame();
    else if ((e.key === 'c' || e.key === 'C') && appState === 'games') triggerSetCoverForSelected();
    else if ((e.key === 'o' || e.key === 'O' || e.key === 's' || e.key === 'S') && appState === 'games') openOptions();
    else if ((e.key === 'f' || e.key === 'F') && appState === 'games') toggleFavorite();
});

async function toggleFavorite() {
    const el = focusables[focusedIndex];
    if (el && el.dataset.type === 'game') {
        const res = await window.electronAPI.toggleFavorite(el.dataset.path);
        if (res.success) {
            games = res.data;
            renderGames();
        }
    }
}

function setupGenericHandlers() {
    document.addEventListener('click', (e) => {
        const item = e.target.closest('.focusable');
        if (item && focusables.includes(item)) {
            focusedIndex = focusables.indexOf(item);
            applyFocus();
            handleSelectAction();
        }
    });

    document.addEventListener('mousemove', (e) => {
        const item = e.target.closest('.focusable');
        if (item && focusables.includes(item)) {
            const idx = focusables.indexOf(item);
            if (idx !== -1 && idx !== focusedIndex) { focusedIndex = idx; applyFocus(); }
        }
    });
}

// -----------------------------------------------------------------------------
// GAMEPAD LOGIC
// -----------------------------------------------------------------------------
let isWindowFocused = true;
window.electronAPI.onWindowFocus((event, focused) => {
    isWindowFocused = focused;
    if (!focused && typeof isLaunching !== 'undefined' && isLaunching) {
        isLaunching = false;
        document.querySelectorAll('.game-card.launching').forEach(c => c.classList.remove('launching'));
    }
});

function gamepadLoop() {
    if (!document.hasFocus() || !isWindowFocused) {
        requestAnimationFrame(gamepadLoop);
        return;
    }
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    let padDetected = false;

    for (let i = 0; i < gamepads.length; i++) {
        const gp = gamepads[i];
        if (!gp) continue;

        padDetected = true;
        
        // Hide cursor if any button is pressed or axes moved
        const hasInput = gp.buttons.some(b => b.pressed) || gp.axes.some(a => Math.abs(a) > 0.1);
        if (hasInput) hideCursor();

        const gpId = gp.id.toLowerCase();

        if (gpId.includes('playstation') || gpId.includes('dualshock') || gpId.includes('dualsense') || gpId.includes('054c')) {
            updateUIHints('playstation');
        } else {
            updateUIHints('xbox');
        }

        let gpState = gamepadState[i];
        if (!gpState) {
            gpState = { a: false, b: false, y: false, x: false, select: false, up: false, down: false, left: false, right: false, home: false };
            gamepadState[i] = gpState;
        }

        if (!currentSettings) continue;

        // Populate joystick list if options is open
        if (appState === 'options' && i === 0) updateJoystickList();

        // Remapping Logic
        if (remappingKey) {
            const anyButtonPressed = gp.buttons.some(b => b?.pressed);
            if (!isCapturingInput && !anyButtonPressed) {
                isCapturingInput = true;
            }

            if (isCapturingInput && anyButtonPressed) {
                for (let b = 0; b < gp.buttons.length; b++) {
                    if (gp.buttons[b]?.pressed) {
                        currentSettings.controls[remappingKey] = b;
                        window.electronAPI.saveSettings(currentSettings);
                        remappingKey = null;
                        isCapturingInput = false;
                        document.querySelectorAll('.control-item.remapping').forEach(el => el.classList.remove('remapping'));
                        applySettings();
                        triggerCooldown(500);
                        break;
                    }
                }
            }
            continue;
        }

        const aPressed = gp.buttons[currentSettings.controls.select]?.pressed;
        const bPressed = gp.buttons[currentSettings.controls.back]?.pressed;
        const xPressed = gp.buttons[2]?.pressed; // x/Square is mostly fixed or unmapped in UI?
        const yPressed = gp.buttons[currentSettings.controls.remove]?.pressed;
        const selectPressed = gp.buttons[currentSettings.controls.cover]?.pressed;
        const menuPressed = gp.buttons[currentSettings.controls.menu]?.pressed;
        const homePressed = gp.buttons[16]?.pressed || gp.buttons[17]?.pressed;

        const dUp = gp.buttons[12]?.pressed || (gp.axes[1] && gp.axes[1] < -0.5);
        const dDown = gp.buttons[13]?.pressed || (gp.axes[1] && gp.axes[1] > 0.5);
        const dLeft = gp.buttons[14]?.pressed || (gp.axes[0] && gp.axes[0] < -0.5);
        const dRight = gp.buttons[15]?.pressed || (gp.axes[0] && gp.axes[0] > 0.5);

        // Home Button Hold Logic
        if (homePressed) {
            if (!gpState.home) {
                homeHoldStartTime = Date.now();
            } else {
                if (homeHoldStartTime > 0 && Date.now() - homeHoldStartTime > 1500) {
                    if (appState !== 'exit') {
                        appState = 'exit';
                        exitModal.classList.remove('modal-hidden');
                        focusedIndex = 0;
                        updateFocusables();
                        homeHoldStartTime = 0; // Reset to avoid multiple triggers
                    }
                }
            }
        } else {
            homeHoldStartTime = 0;
        }

        if (document.activeElement.tagName === 'INPUT' && appState !== 'keyboard') {
            if (aPressed && !gpState.a) { document.activeElement.blur(); if (appState === 'online-search') doOnlineSearch(); triggerCooldown(500); }
            gpState.a = aPressed;
            continue;
        }

        if (!inputCooldown) {
            if (dRight && !gpState.right) { navigateSpatial(1, 0); triggerCooldown(150); }
            else if (dLeft && !gpState.left) { navigateSpatial(-1, 0); triggerCooldown(150); }
            else if (dDown && !gpState.down) { navigateSpatial(0, 1); triggerCooldown(150); }
            else if (dUp && !gpState.up) { navigateSpatial(0, -1); triggerCooldown(150); }

            else if (aPressed && !gpState.a) {
                handleSelectAction();
                triggerCooldown(300);
            }
            else if (bPressed && (!gpState.b || appState === 'keyboard')) {
                handleBackAction();
                triggerCooldown(!gpState.b ? 400 : 80);
            }
            else if (yPressed && !gpState.y) {
                if (appState === 'games') removeSelectedGame();
                else if (appState === 'keyboard') processKeyInput('SPACE');
                triggerCooldown(300);
            }
            else if (xPressed && !gpState.x) {
                if (appState === 'keyboard') processKeyInput('DONE');
                else if (appState === 'games') toggleFavorite();
                triggerCooldown(300);
            }
            else if (selectPressed && !gpState.select && appState === 'games') {
                triggerSetCoverForSelected();
                triggerCooldown(400);
            }
            else if (menuPressed && !gpState.menu && appState === 'games') {
                openOptions();
                triggerCooldown(400);
            }
        }

        gpState.a = aPressed;
        gpState.b = bPressed;
        gpState.x = xPressed;
        gpState.y = yPressed;
        gpState.select = selectPressed;
        gpState.menu = menuPressed;
        gpState.home = homePressed;
        gpState.up = dUp;
        gpState.down = dDown;
        gpState.left = dLeft;
        gpState.right = dRight;
    }

    if (!padDetected && currentGamepadType !== 'keyboard') {
        updateUIHints('keyboard');
    }

    requestAnimationFrame(gamepadLoop);
}

function triggerCooldown(ms) {
    inputCooldown = true;
    setTimeout(() => { inputCooldown = false; }, ms);
}

// Drag functionality
let dragCounter = 0;
document.addEventListener('dragenter', (e) => { e.preventDefault(); dragCounter++; dropOverlay.classList.add('active'); });
document.addEventListener('dragleave', (e) => { e.preventDefault(); dragCounter--; if (dragCounter === 0) dropOverlay.classList.remove('active'); });
document.addEventListener('dragover', (e) => { e.preventDefault(); });
document.addEventListener('drop', async (e) => {
    try {
        e.preventDefault(); dragCounter = 0; dropOverlay.classList.remove('active');
        if (e.dataTransfer.files.length > 0) {
            const file = e.dataTransfer.files[0];
            const gamePath = file.path;
            if (gamePath.endsWith('.exe') || gamePath.endsWith('.lnk')) {
                let name = gamePath.split('\\').pop().replace('.exe', '').replace('.lnk', '');
                name = name.replace(/[-_]/g, ' ');
                const res = await window.electronAPI.addGame({ name, path: gamePath });
                if (res.success) {
                    games = res.data;
                    const term = mainSearchInput.value.toLowerCase();
                    filteredGames = term ? games.filter(g => g.name.toLowerCase().includes(term)) : [...games];
                    if (appState === 'games') renderGames();
                } else {
                    showErrorModal('Add Game Error', res.error, res.stack);
                }
            } else {
                showErrorModal('Invalid File', 'Apenas atalhos (.lnk) ou executáveis (.exe) são suportados!');
            }
        }
    } catch (err) {
        showErrorModal('Drop Error', err.message, err.stack);
    }
});

function showErrorModal(title, desc, stack) {
    appState = 'error';
    errorTitle.textContent = title || 'Error';
    errorDesc.textContent = desc || 'An unknown error occurred.';
    errorStack.textContent = stack || '';
    errorModal.classList.remove('modal-hidden');
    focusedIndex = 0;
    updateFocusables();
}

window.addEventListener('unhandledrejection', (event) => {
    showErrorModal('Unhandled Promise Rejection', event.reason?.message || event.reason, event.reason?.stack);
});
window.addEventListener('error', (event) => {
    showErrorModal('Error', event.message, event.error?.stack);
});

function closeErrorModal() {
    errorModal.classList.add('modal-hidden');
    appState = 'games';
    updateFocusables();
}

init();
