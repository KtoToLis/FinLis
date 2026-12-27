// FinLis для Windows: окно с игрой. Игра лежит внутри приложения и открывается по адресу finlis://app/ —
// так у неё свой постоянный «сайт» (сохранения не пропадают), а интернет нужен только для облака и котировок.
const { app, BrowserWindow, protocol, net, shell, session, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const APP_DIR = path.join(__dirname, 'app');
const HOME = 'finlis://app/oversize.html';

// Отпечатки (SHA-256 от DER) корневого и двух промежуточных сертификатов Минцифры («Russian Trusted Root CA»).
// Нужны, чтобы Мосбиржа (iss.moex.com) открывалась на компьютерах, где этот сертификат не установлен.
// Доверяем ТОЛЬКО для узлов Мосбиржи и ТОЛЬКО если в цепочке есть один из этих сертификатов.
const MOEX_HOSTS = new Set(['iss.moex.com', 'www.moex.com', 'moex.com']);
const PINS = new Set([
  'sha256/0m0tAjG3w5+SzHOFErpUEDUZ5EBdaLW9cD6XiMqOzzE=',
  'sha256/u73iED55C5mexivQPPYlpaLnwxbhCv5qSQ7t6tiz/Zs=',
  'sha256/IVV4UDbJANu18bsqFWnIDFVZW9a/lIZ6KbvdvH2Io/I=',
]);

protocol.registerSchemesAsPrivileged([
  { scheme: 'finlis', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;

function chainHasPin(cert) {
  for (let c = cert, i = 0; c && i < 8; c = c.issuerCert, i++) {
    if (PINS.has(c.fingerprint)) return true;
  }
  return false;
}

app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
  let ok = false;
  try { ok = MOEX_HOSTS.has(new URL(url).hostname) && chainHasPin(certificate); } catch (e) { ok = false; }
  event.preventDefault();
  callback(ok);
});

function isHttp(u) { return /^https?:\/\//i.test(u); }

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 360, minHeight: 560,
    title: 'FinLis', backgroundColor: '#000000', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  // ссылки наружу (после предупреждения внутри игры) открываются в обычном браузере
  win.webContents.setWindowOpenHandler(({ url }) => { if (isHttp(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('finlis://app/')) { e.preventDefault(); if (isHttp(url)) shell.openExternal(url); }
  });
  win.loadURL(HOME);
  win.on('closed', () => { win = null; });
}

// Ярлык на рабочем столе для портативной версии (установщику ярлыки делает сам NSIS).
// Перезаписывается при каждом запуске, чтобы не сломался, если exe переместили.
function createPortableShortcut() {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE; // есть только у FinLis-Portable.exe
  if (process.platform !== 'win32' || !exe) return;
  try {
    const link = path.join(app.getPath('desktop'), 'FinLis Portable.lnk');
    shell.writeShortcutLink(link, 'create', {
      target: exe,
      cwd: path.dirname(exe),
      icon: exe,
      iconIndex: 0,
      description: 'FinLis — симулятор инвестиций',
    });
  } catch (e) { console.warn('Не удалось создать ярлык:', e.message); }
}

app.whenReady().then(() => {
  app.setAppUserModelId('ru.finlis.app');
  // отдаём файлы игры только из папки app (выйти за её пределы нельзя)
  protocol.handle('finlis', (req) => {
    const u = new URL(req.url);
    let rel = decodeURIComponent(u.pathname);
    if (rel === '/' || rel === '') rel = '/oversize.html';
    const file = path.normalize(path.join(APP_DIR, rel));
    if (!file.startsWith(APP_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return new Response('not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(file).toString());
  });
  // никаких разрешений (камера, микрофон, геолокация) игре не нужно
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'fullscreen' || perm === 'clipboard-sanitized-write'));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Игра', submenu: [
      { label: 'Основная версия', click: () => win && win.loadURL(HOME) },
      { label: 'Школьная версия', click: () => win && win.loadURL('finlis://app/school.html') },
      { type: 'separator' },
      { label: 'Перезагрузить', accelerator: 'F5', click: () => win && win.webContents.reload() },
      { label: 'Полный экран', accelerator: 'F11', click: () => win && win.setFullScreen(!win.isFullScreen()) },
      { type: 'separator' },
      { role: 'quit', label: 'Выход' },
    ] },
  ]));
  createPortableShortcut();
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { app.quit(); });
