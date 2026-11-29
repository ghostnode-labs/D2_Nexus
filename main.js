'use strict';
/*
 * D2 Nexus – Destiny-2-Begleiter von GhostNode (aufgebaut wie VRC Nexus).
 * Hauptprozess: Fenster mit eigener Titelleiste, Infobereich, Autostart, Bungie-Anmeldung, Benachrichtigungen, Auto-Update.
 */
const { app, BrowserWindow, ipcMain, shell, safeStorage, Notification, Menu, Tray, nativeImage, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Store } = require('./backend/store');
const { D2NexusApp, call } = require('./backend/app');
const UPDSIG = require('./backend/updsig');   // Update-Signaturen
const { safeExternal, sameFile } = require('./backend/extlink');   // nur https-Adressen nach draußen

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.setAppUserModelId('dev.ghostnode-labs.d2nexus');
// portabel vom Stick: Ordner „D2-Nexus-Daten“ neben der .exe ⇒ alle Daten dort
const PORT_DIR = process.env.PORTABLE_EXECUTABLE_DIR || '';
if (PORT_DIR && fs.existsSync(path.join(PORT_DIR, 'D2-Nexus-Daten'))) app.setPath('userData', path.join(PORT_DIR, 'D2-Nexus-Daten'));

const ICON = path.join(__dirname, 'build', 'icon.png');
const TITLEBAR_H = 34;
let win = null, core = null, loginWin = null, tray = null, quitting = false;

function logLine(s) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'd2nexus.log'), new Date().toISOString() + ' ' + s + '\n'); } catch (e) { /* egal */ } }
process.on('uncaughtException', e => logLine('Fehler: ' + (e && e.stack || e)));
process.on('unhandledRejection', e => logLine('Fehler: ' + (e && e.stack || e)));

function notify(title, body) { try { if (Notification.isSupported()) { const n = new Notification({ title, body, icon: ICON }); n.on('click', showWin); n.show(); } } catch (e) { /* egal */ } }
function showWin() { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }

/** Funktionen, die das Backend beim Hauptprozess aufruft */
const host = {
    notify,
    openUrl: url => { if (safeExternal(url)) shell.openExternal(String(url)).catch(() => {}); },
    openDataDir: () => shell.openPath(app.getPath('userData')),
    restart: () => { quitting = true; app.relaunch(); app.quit(); },
    applySystem: sys => {
        try { if (process.platform !== 'linux') app.setLoginItemSettings({ openAtLogin: !!sys.autostart, args: ['--hidden'] }); } catch (e) { /* egal */ }
        if (tray) tray.setContextMenu(trayMenu());
    },
    /** Update installieren: Windows-Installer still, portable EXE / AppImage ersetzen, dann neu starten.
     *  Nur nach geprüfter Ed25519-Signatur (backend/updsig.js) – sonst wird die Datei gelöscht und nichts gestartet. */
    installUpdate: async (asset, kind, progress, version) => {
        let file;
        try {
            file = await UPDSIG.download({ asset, version, dir: app.getPath('temp'), progress: (got, total) => {
                progress(got, total);
                if (win && total) win.setProgressBar(Math.min(1, got / total));
            } });
        } catch (e) { if (win) win.setProgressBar(-1); throw e; }
        if (win) win.setProgressBar(2);
        if (kind === 'portable') {
            const exe = process.env.PORTABLE_EXECUTABLE_FILE;
            const cmd = path.join(app.getPath('temp'), 'd2-nexus-update.cmd');
            fs.writeFileSync(cmd, ['@echo off', 'set n=0', ':retry', 'ping 127.0.0.1 -n 2 > nul', 'copy /y "' + file + '" "' + exe + '" > nul',
                'if errorlevel 1 (set /a n+=1 & if %n% lss 30 goto retry)', 'start "" "' + exe + '"', 'del "' + file + '"'].join('\r\n'));
            spawn('cmd.exe', ['/c', cmd], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
        } else if (kind === 'appimage') {
            const target = process.env.APPIMAGE;
            fs.chmodSync(file, 0o755);
            fs.copyFileSync(file, target + '.neu'); fs.chmodSync(target + '.neu', 0o755); fs.renameSync(target + '.neu', target);
            app.relaunch({ execPath: target });
        } else {
            spawn(file, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
        }
        setTimeout(() => { quitting = true; app.quit(); }, 1200);
    }
};

function createCore() {
    const dataDir = app.getPath('userData');
    const enc = safeStorage.isEncryptionAvailable();
    const store = new Store(path.join(dataDir, 'd2nexus.json'), enc ? {
        encrypt: s => safeStorage.encryptString(s).toString('base64'),
        decrypt: s => safeStorage.decryptString(Buffer.from(s, 'base64'))
    } : {});
    core = new D2NexusApp({ dataDir, store, log: logLine, host });
}

const INDEX = path.join(__dirname, 'renderer', 'index.html');
/** gehört die Adresse zur eigenen Oberfläche? (file://…/renderer/index.html, Abfrage/Anker egal) */
const sameIndex = u => sameFile(u, INDEX);

function createWindow() {
    const sys = core.system();
    const b = core.store.get('win.bounds', null) || {};
    const winOpts = process.platform === 'win32' ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#0f1420', symbolColor: '#dce6f2', height: TITLEBAR_H } } : {};
    win = new BrowserWindow({
        width: b.width || 1440, height: b.height || 900, x: b.x, y: b.y, minWidth: 980, minHeight: 640, backgroundColor: '#0a0d14', title: 'D2 Nexus', show: false, icon: ICON, ...winOpts,
        webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
    });
    if (b.max) win.maximize();
    Menu.setApplicationMenu(null);
    win.loadFile(INDEX, { query: { titlebar: winOpts.titleBarOverlay ? String(TITLEBAR_H) : '0' } });
    const hidden = process.argv.includes('--hidden') || sys.startMin;
    win.once('ready-to-show', () => { if (!hidden || !sys.tray) win.show(); });
    win.webContents.setWindowOpenHandler(({ url }) => { if (safeExternal(url)) shell.openExternal(url).catch(() => {}); return { action: 'deny' }; });
    // nur genau die eigene index.html (mit beliebiger ?query/#hash) – keine anderen lokalen Dateien (die bekämen sonst den Preload)
    win.webContents.on('will-navigate', (e, url) => { if (!sameIndex(url)) { e.preventDefault(); if (safeExternal(url)) shell.openExternal(url).catch(() => {}); } });
    win.webContents.on('will-redirect', (e, url) => { if (!sameIndex(url)) e.preventDefault(); });
    win.webContents.on('will-attach-webview', e => e.preventDefault());
    const keep = () => { try { core.store.set('win.bounds', { ...win.getNormalBounds(), max: win.isMaximized() }); } catch (e) { /* egal */ } };
    win.on('resized', keep); win.on('moved', keep); win.on('maximize', keep); win.on('unmaximize', keep);
    win.on('close', e => {
        if (!quitting && core.system().tray && tray) {
            e.preventDefault(); win.hide();
            if (!core.store.get('seen.trayHint')) { core.store.set('seen.trayHint', true); notify('D2 Nexus läuft weiter', 'Im Infobereich – für Xûr- und Reset-Hinweise. Beenden über das Symbol.'); }
        }
    });
}

function createTray() {
    try {
        tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
        tray.setToolTip('D2 Nexus');
        tray.setContextMenu(trayMenu());
        tray.on('click', () => { if (win.isVisible()) win.focus(); else showWin(); });
    } catch (e) { tray = null; }
}
function goPage(p) { showWin(); if (win) win.webContents.executeJavaScript('window.D2Nav && D2Nav(' + JSON.stringify(p) + ')').catch(() => {}); }
function trayMenu() {
    return Menu.buildFromTemplate([
        { label: 'D2 Nexus öffnen', click: showWin },
        { type: 'separator' },
        { label: '🎒 Inventar', click: () => goPage('inventory') },
        { label: '🧩 Loadouts', click: () => goPage('loadouts') },
        { label: '📅 Woche', click: () => goPage('weekly') },
        { label: '👁 Xûr', click: () => goPage('xur') },
        { label: '⬆ Nach Updates suchen', click: () => core.updater.check().then(st => notify('D2 Nexus', st.available ? 'Version ' + st.version + ' ist verfügbar – Einstellungen → System & Updates.' : 'Du hast die neueste Version (' + st.current + ').')).catch(e => notify('D2 Nexus', e.message)) },
        { type: 'separator' },
        ...(process.platform !== 'linux' ? [{ label: 'Mit dem System starten', type: 'checkbox', checked: core.system().autostart, click: m => core.saveSystem({ autostart: m.checked }) }] : []),
        { label: 'Datenordner öffnen', click: () => shell.openPath(app.getPath('userData')) },
        { type: 'separator' },
        { label: 'Beenden', click: () => { quitting = true; app.quit(); } }
    ]);
}

/** Bungie-Anmeldung in eigenem Fenster; die Weiterleitungs-URL wird abgefangen, sie muss nicht existieren */
function login() {
    return new Promise((resolve) => {
        let start;
        try { start = core.loginStart(); } catch (e) { resolve({ ok: false, error: e.message }); return; }
        if (loginWin) { try { loginWin.close(); } catch (e) { /* egal */ } }
        const ses = session.fromPartition('persist:bungie');
        loginWin = new BrowserWindow({ width: 520, height: 760, parent: win, modal: false, title: 'Mit Bungie anmelden', autoHideMenuBar: true, backgroundColor: '#ffffff', icon: ICON,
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
        loginWin.webContents.setWindowOpenHandler(({ url }) => { if (safeExternal(url)) shell.openExternal(url).catch(() => {}); return { action: 'deny' }; });
        loginWin.on('closed', () => { loginWin = null; if (!done) { done = true; resolve({ ok: false, error: 'Anmeldung abgebrochen.' }); } });
        loginWin.loadURL(start.url);
    });
}

/* ---------- Benachrichtigungen (Xûr, Wochen-/Tages-Reset, Postmeister) ---------- */
async function notifyTick() {
    const s = core.settings();
    const seen = core.store.get('seen', {});
    const now = new Date();
    if (s.notify.reset) {
        const last = new Date(new Date(core.d2.nextReset(now)).getTime() - 7 * 86400000).toISOString();
        if (seen.reset !== last && now.getTime() - Date.parse(last) < 6 * 3600000) { seen.reset = last; notify('D2 Nexus', 'Wochen-Reset! Neue Herausforderungen, Raid- und Dungeon-Rotation sind da.'); }
    }
    if (s.notify.daily) {
        // täglicher Reset 17:00 UTC
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 17));
        if (d > now) d.setUTCDate(d.getUTCDate() - 1);
        const last = d.toISOString();
        if (seen.daily !== last && now.getTime() - d.getTime() < 3 * 3600000) { seen.daily = last; notify('D2 Nexus', 'Täglicher Reset – neue Tages-Kopfgelder und Rotationen.'); }
    }
    if (s.notify.post && s.loggedIn) {
        try {
            const p = await core.postmaster();
            const warn = p.characters.filter(c => c.level !== 'ok');
            const key = warn.map(c => c.id + ':' + c.level).join(',');
            if (warn.length && seen.post !== key) notify('Postmeister fast voll', warn.map(c => c.className + ' ' + c.count + '/' + c.size).join(' · ') + ' – sonst gehen Gegenstände verloren.');
            seen.post = key;
        } catch (e) { /* nächstes Mal */ }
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
    ipcMain.handle('d2:open', (e, url) => { if (e.sender === (win && win.webContents) && safeExternal(url)) shell.openExternal(String(url)).catch(() => {}); return true; });
    createWindow();
    createTray();
    host.applySystem(core.system());
    core.updater.start();
    core.plugins.start();
    setTimeout(notifyTick, 20000);
    setInterval(notifyTick, 30 * 60000);
});
app.on('second-instance', showWin);
app.on('before-quit', () => { quitting = true; if (core) { core.store.flush(); try { core.plugins.stop(); } catch (e) { /* egal */ } } });
app.on('window-all-closed', () => { if (core) core.store.flush(); app.quit(); });
