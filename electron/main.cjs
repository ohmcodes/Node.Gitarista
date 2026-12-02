// Windows desktop shell. Serves the bundled client (dist/app) over a secure custom scheme (app://gitarista) so ES modules,
// service workers and the microphone work, and talks to the Gitarista server for community features.
const { app, BrowserWindow, protocol, net, session, shell, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

const WEB = path.join(__dirname, '..', 'dist', 'app');
const MIME_FIX = { '.webmanifest': 'application/manifest+json' };

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 720, minHeight: 520, backgroundColor: '#070b16', title: 'Gitarista',
    icon: path.join(WEB, 'icons', 'icon-256.png'), autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  win.loadURL('app://gitarista/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', (req) => {
    const u = new URL(req.url); let rel = decodeURIComponent(u.pathname); if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(WEB, rel));
    if (!file.startsWith(WEB)) return new Response('Forbidden', { status: 403 }); // no path traversal
    return net.fetch(pathToFileURL(file).toString()).then((r) => { const ext = path.extname(file); return MIME_FIX[ext] ? new Response(r.body, { headers: { 'content-type': MIME_FIX[ext] } }) : r; });
  });
  // microphone (learn mode), MIDI guitars and controllers and fullscreen are the only permissions the app needs
  const ok = new Set(['media', 'midi', 'midiSysex', 'fullscreen', 'audioCapture']);
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(ok.has(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ok.has(perm));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
