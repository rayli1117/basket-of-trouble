'use strict';
const { app, BrowserWindow, Menu, protocol, session } = require('electron');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const origin = 'basket://game/';
// Only the build-generated map is addressable. Never serve the app directory.
const files = new Map(require('./resources.json').map(file => {
  if (!/^(?:index\.html|(?:vendor\/)?[a-zA-Z0-9_-]+(?:\.min)?\.js)$/.test(file)) {
    throw new Error('Invalid desktop resource');
  }
  return [origin + file, file];
}));
const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:", "connect-src https://0.peerjs.com wss://0.peerjs.com",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"
].join('; ');

protocol.registerSchemesAsPrivileged([{
  scheme: 'basket', privileges: { standard: true, secure: true }
}]);

app.on('session-created', profile => {
  // Chromium can request a dictionary at startup even with spellcheck disabled.
  profile.setSpellCheckerDictionaryDownloadURL(origin + 'dictionaries/');
  profile.setSpellCheckerEnabled(false);
});
let window;
app.whenReady().then(async () => {
  const profile = session.defaultSession;
  profile.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    ({ url }, respond) => {
      const remote = new URL(url);
      respond({ cancel: !['https:', 'wss:'].includes(remote.protocol) || remote.host !== '0.peerjs.com' });
    });
  profile.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  profile.setPermissionCheckHandler(() => false);
  profile.on('will-download', event => event.preventDefault());
  protocol.handle('basket', async request => {
    // Never resolve a renderer-supplied path on disk.
    const file = files.get(request.url);
    if (!file || request.method !== 'GET') return new Response(null, { status: 404 });
    const bytes = await readFile(path.join(__dirname, 'game', file));
    return new Response(bytes, { headers: {
      'Content-Type': file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    } });
  });

  Menu.setApplicationMenu(null);
  window = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 540,
    backgroundColor: '#5cc3e6',
    webPreferences: {
      nodeIntegration: false, contextIsolation: true, sandbox: true,
      webSecurity: true, spellcheck: false, webviewTag: false, navigateOnDragDrop: false
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  for (const event of ['will-navigate', 'will-frame-navigate', 'will-redirect']) {
    window.webContents.on(event, e => e.preventDefault());
  }
  await window.loadURL(origin + 'index.html');
}).catch(error => {
  console.error(error);
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
