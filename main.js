'use strict';
/*
 * D2 Nexus – Destiny-2-Begleiter von GhostNode.
 * Hauptprozess: Fenster, Bungie-Anmeldung (eigenes Fenster, Weiterleitung wird abgefangen), sichere Ablage, Benachrichtigungen.
 */
const { app, BrowserWindow, ipcMain, shell, safeStorage, Notification, Menu, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { Store } = require('./backend/store');
const { D2NexusApp, call } = require('./backend/app');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.setAppUserModelId('dev.ghostnode-labs.d2nexus');
// portabel vom Stick: Ordner „D2-Nexus-Daten“ neben der .exe ⇒ alle Daten dort
const PORT_DIR = process.env.PORTABLE_EXECUTABLE_DIR || '';
if (PORT_DIR && fs.existsSync(path.join(PORT_DIR, 'D2-Nexus-Daten'))) app.setPath('userData', path.join(PORT_DIR, 'D2-Nexus-Daten'));

function logLine(s) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'd2nexus.log'), new Date().toISOString() + ' ' + s + '\n'); } catch (e) { /* egal */ } }
process.on('uncaughtException', e => logLine('Fehler: ' + (e && e.stack || e)));
process.on('unhandledRejection', e => logLine('Fehler: ' + (e && e.stack || e)));

let win = null, core = null, loginWin = null;

function createCore() {
    const dataDir = app.getPath('userData');
    const enc = safeStorage.isEncryptionAvailable();
    const store = new Store(path.join(dataDir, 'd2nexus.json'), enc ? {
        encrypt: s => safeStorage.encryptString(s).toString('base64'),
        decrypt: s => safeStorage.decryptString(Buffer.from(s, 'base64'))
    } : {});
    core = new D2NexusApp({ dataDir, store, log: logLine });
}

function createWindow() {
    win = new BrowserWindow({
        width: 1440, height: 900, minWidth: 980, minHeight: 640, backgroundColor: '#0a0d14', title: 'D2 Nexus', show: false,
        icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
        webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
    });
    Menu.setApplicationMenu(null);
    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    win.once('ready-to-show', () => win.show());
    // Links immer im Standard-Browser öffnen, nie in der App
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
}

/** Bungie-Anmeldung in eigenem Fenster; die Weiterleitungs-URL wird abgefangen, sie muss nicht existieren */
function login() {
    return new Promise((resolve) => {
        let start;
        try { start = core.loginStart(); } catch (e) { resolve({ ok: false, error: e.message }); return; }
        if (loginWin) { try { loginWin.close(); } catch (e) { /* egal */ } }
        const ses = session.fromPartition('persist:bungie');
        loginWin = new BrowserWindow({ width: 520, height: 760, parent: win, modal: false, title: 'Mit Bungie anmelden', autoHideMenuBar: true, backgroundColor: '#ffffff',
            webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false, sandbox: true } });
        let done = false;
        const finish = async (url) => {
            if (done) return; done = true;
            let result;
            try { result = { ok: true, data: await core.loginFinish(url) }; }
            catch (e) { result = { ok: false, error: e.message }; }
            try { loginWin.close(); } catch (e) { /* egal */ }
            resolve(result);
        };
        const check = (e, url) => { if (url && url.startsWith(start.redirect)) { if (e && e.preventDefault) e.preventDefault(); finish(url); } };
        loginWin.webContents.on('will-redirect', check);
        loginWin.webContents.on('will-navigate', check);
        loginWin.webContents.on('did-redirect-navigation', (e, url) => check(null, url));
        loginWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
        loginWin.on('closed', () => { loginWin = null; if (!done) { done = true; resolve({ ok: false, error: 'Anmeldung abgebrochen.' }); } });
        loginWin.loadURL(start.url);
    });
}

/* ---------- Benachrichtigungen (Xûr, Wochen-Reset) ---------- */
function notify(title, body) { if (Notification.isSupported()) new Notification({ title, body, icon: path.join(__dirname, 'build', 'icon.png') }).show(); }
async function notifyTick() {
    const s = core.settings();
    const seen = core.store.get('seen', {});
    const now = new Date();
    if (s.notify.reset) {
        const last = new Date(new Date(core.d2.nextReset(now)).getTime() - 7 * 86400000).toISOString();
        if (seen.reset !== last && now.getTime() - Date.parse(last) < 6 * 3600000) { seen.reset = last; notify('D2 Nexus', 'Wochen-Reset! Neue Herausforderungen, Raid- und Dungeon-Rotation sind da.'); }
    }
    if (s.notify.xur && s.hasApiKey) {
        try {
            const x = await core.xur();
            const key = x.vendor && x.vendor.refresh || '';
            if (x.here && seen.xur !== key) { seen.xur = key; notify('Xûr ist da', x.vendor.sales.filter(i => i.exotic).map(i => i.name).slice(0, 4).join(', ') || 'Neue Angebote'); }
        } catch (e) { /* nächstes Mal */ }
    }
    core.store.set('seen', seen);
}

app.whenReady().then(() => {
    createCore();
    ipcMain.handle('d2:call', (e, name, args) => {
        if (e.sender !== (win && win.webContents)) return { ok: false, error: 'Nicht erlaubt.' };
        return call(core, String(name), args);
    });
    ipcMain.handle('d2:login', e => (e.sender === (win && win.webContents) ? login() : { ok: false }));
    ipcMain.handle('d2:open', (e, url) => { if (/^https:\/\/[^\s]+$/.test(String(url))) shell.openExternal(String(url)); return true; });
    createWindow();
    setTimeout(notifyTick, 20000);
    setInterval(notifyTick, 30 * 60000);
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (core) core.store.flush(); app.quit(); });
