const { app, BrowserWindow, shell, ipcMain, protocol } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');
const net = require('net');
const fs = require('fs');
const crypto = require('crypto');
const { initAutoUpdater, stopAutoUpdater, checkForUpdates } = require('./auto-updater.cjs');
const queueManager = require('./queue/queue-manager.cjs');
const replayEngine = require('./queue/replay-engine.cjs');
const thermalPrinter = require('./thermal-printer.cjs');
const { resolveBackupDirectory, resolveBackupFiles } = require('./backup-validation.cjs');

const userDataOverride = process.env.SMP_USER_DATA_DIR?.trim();
if (userDataOverride) {
  app.setPath('userData', path.resolve(userDataOverride));
}

const PROTOCOL = 'smp';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

protocol.registerSchemesAsPrivileged([
  { scheme: PROTOCOL, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const isDev = process.env.SMP_ELECTRON_DEV === 'true';

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

function privacyPolicyFilePath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'privacy-policy.txt')
    : path.join(__dirname, '..', 'build', 'privacy-policy.txt');
}

function readPrivacyPolicy() {
  const policyText = fs.readFileSync(privacyPolicyFilePath(), 'utf8');
  const revision = policyText.match(/^POLICY_REVISION:\s*([A-Za-z0-9._-]+)\s*$/m)?.[1];
  if (!revision) throw new Error('Shared privacy policy has no valid revision.');
  return { revision, policyText };
}

function privacyConsentFilePath() {
  return path.join(app.getPath('userData'), 'privacy-policy-consent.json');
}

function readPrivacyPolicyStatus() {
  const policy = readPrivacyPolicy();
  const recordPath = privacyConsentFilePath();
  let record = null;
  if (fs.existsSync(recordPath)) {
    record = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    if (!record || typeof record.revision !== 'string' || typeof record.acceptedAt !== 'string') {
      throw new Error('Stored privacy policy acceptance is invalid.');
    }
  }
  const accepted = record?.revision === policy.revision;
  return {
    ...policy,
    accepted,
    acceptedAt: accepted ? record.acceptedAt : null,
  };
}

function startAutoUpdaterAfterConsent() {
  if (isDev || !privacyPolicyAccepted || autoUpdaterStarted) return;
  const window = BrowserWindow.getAllWindows()[0];
  if (!window || window.isDestroyed()) return;
  initAutoUpdater(window);
  autoUpdaterStarted = true;
}

ipcMain.handle('privacy-policy-status', (event) => {
  if (!isTrustedPrintRenderer(event)) throw new Error('Untrusted renderer cannot read privacy policy status.');
  return readPrivacyPolicyStatus();
});

ipcMain.handle('privacy-policy-accept', (event, requestedRevision) => {
  if (!isTrustedPrintRenderer(event)) throw new Error('Untrusted renderer cannot accept the privacy policy.');
  const policy = readPrivacyPolicy();
  if (requestedRevision !== policy.revision) {
    throw new Error('Privacy policy revision changed. Reload the policy before accepting.');
  }

  const acceptedAt = new Date().toISOString();
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(privacyConsentFilePath(), JSON.stringify({
    revision: policy.revision,
    acceptedAt,
    applicationVersion: app.getVersion(),
  }, null, 2), 'utf8');
  privacyPolicyAccepted = true;
  startAutoUpdaterAfterConsent();
  maybeStartReplay();
  return { accepted: true, revision: policy.revision, acceptedAt };
});

let BACKEND_PORT = 8080;
let BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
let HEALTH_CHECK_URL = `${BACKEND_URL}/api/setup/status`;
const BACKEND_TIMEOUT_MS = 90000;
const HEALTH_CHECK_INTERVAL_MS = 800;

function findAvailablePort(startPort = 8080, maxAttempts = 10) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    let attempts = 0;
    function tryPort() {
      if (attempts >= maxAttempts) {
        return reject(new Error(`No available port in range ${startPort}-${startPort + maxAttempts - 1}`));
      }
      const server = net.createServer();
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          port++;
          attempts++;
          tryPort();
        } else {
          reject(err);
        }
      });
      server.once('listening', () => {
        server.close(() => resolve(port));
      });
      server.listen(port, '127.0.0.1');
    }
    tryPort();
  });
}

function setBackendPort(port) {
  BACKEND_PORT = port;
  BACKEND_URL = `http://127.0.0.1:${port}`;
  HEALTH_CHECK_URL = `${BACKEND_URL}/api/setup/status`;
}

function getOrCreateJwtSecret() {
  const secretPath = path.join(app.getPath('userData'), 'jwt-secret');
  try {
    if (fs.existsSync(secretPath)) {
      const secret = fs.readFileSync(secretPath, 'utf-8').trim();
      if (secret.length >= 32) return secret;
    }
  } catch (e) {
    // ignore read errors
  }
  const secret = crypto.randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    fs.writeFileSync(secretPath, secret, 'utf-8');
    console.log('Generated new JWT secret');
  } catch (e) {
    console.error('Failed to persist JWT secret:', e.message);
  }
  return secret;
}

function killStaleBackend(port) {
  try {
    const execSync = require('child_process').execSync;
    const output = execSync(`netstat -ano`, { encoding: 'utf-8', timeout: 5000 });
    for (const line of output.split('\n')) {
      const m = line.trim().match(new RegExp(`127\\.0\\.0\\.1:${port}\\s+.*?LISTENING\\s+(\\d+)`));
      if (m) {
        const pid = parseInt(m[1]);
        if (!pid || pid <= 0) continue;
        try {
          const cmdLine = execSync(`wmic process where ProcessId=${pid} get CommandLine /format:csv`, { encoding: 'utf-8', timeout: 3000 });
          if (!cmdLine.includes('backend.jar') && !cmdLine.includes('MyStocky')) {
            console.log(`Port ${port} is used by a non-SMP Lite process (PID ${pid}), skipping`);
            continue;
          }
          process.kill(pid, 'SIGTERM');
          console.log(`Killed stale SMP Lite backend PID ${pid}`);
        } catch (e) {
          console.log(`killStaleBackend: error checking/killing PID ${pid}: ${e.message}`);
        }
      }
    }
  } catch (e) { console.log(`killStaleBackend: ${e.message}`); }
}

function isPortInUse(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (err) => {
      server.close(() => resolve(err.code === 'EADDRINUSE'));
    });
    server.once('listening', () => {
      server.close(() => resolve(false));
    });
    server.listen(port, '127.0.0.1');
  });
}


let backendProcess = null;
let backendReady = false;
let rendererUiReady = false;
let replayStarted = false;
let backendWaitRunId = 0;

// State-based startup — renderer queries this synchronously
const StartupPhase = {
  BOOTING: 'BOOTING',
  STARTING_BACKEND: 'STARTING_BACKEND',
  BACKEND_READY: 'BACKEND_READY',
  BACKEND_FAILED: 'BACKEND_FAILED',
};
let startupPhase = StartupPhase.BOOTING;

function ensureDirs() {
  const userData = app.getPath('userData');
  for (const d of ['logs', 'tmp', 'queue']) {
    const p = path.join(userData, d);
    if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  }
  const tmpDir = path.join(userData, 'tmp');
  if (fs.existsSync(tmpDir)) {
    setImmediate(() => {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); fs.mkdirSync(tmpDir, { recursive: true }); } catch {}
    });
  }
  const logDir = path.join(userData, 'logs');
  if (fs.existsSync(logDir)) {
    setImmediate(() => {
      const now = Date.now();
      for (const f of fs.readdirSync(logDir)) {
        try { const fp = path.join(logDir, f); const stat = fs.statSync(fp); if (now - stat.mtimeMs > 7 * 86400000) fs.unlinkSync(fp); } catch {}
      }
    });
  }
}

function initDatabase() {
  const userDataDir = app.getPath('userData');
  const dbName = 'smplite.db';
  const targetDb = path.join(userDataDir, dbName);
  if (fs.existsSync(targetDb)) {
    console.log(`Database already exists at ${targetDb}`);
    return;
  }
  // Packaged database is in extraResources
  const sourceDb = path.join(resourcesDir(), dbName);
  if (!fs.existsSync(sourceDb)) {
    console.error(`Packaged database not found at ${sourceDb} — will be created by Hibernate`);
    return;
  }
  try {
    fs.copyFileSync(sourceDb, targetDb);
    console.log(`Database initialized from packaged resources: ${targetDb}`);
  } catch (err) {
    console.error(`Failed to copy database: ${err.message}`);
  }
}

ipcMain.handle('check-for-updates', async () => {
  try {
    return await checkForUpdates();
  } catch {
    return { available: false };
  }
});

ipcMain.handle('get-startup-state', () => ({
  phase: startupPhase,
  backendReady,
  rendererUiReady,
}));

ipcMain.on('get-backend-port', (event) => {
  event.returnValue = BACKEND_PORT;
});

ipcMain.handle('get-backend-logs', () => {
  try {
    const logPath = path.join(app.getPath('userData'), 'logs', 'electron.log');
    if (!fs.existsSync(logPath)) return { lines: [], error: 'no log file' };
    const content = fs.readFileSync(logPath, 'utf-8');
    const lines = content.split(/\r?\n/).filter(Boolean);
    // Return last 30 lines
    return { lines: lines.slice(-30) };
  } catch (e) {
    return { lines: [], error: e.message };
  }
});

ipcMain.handle('open-external-url', (_event, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    shell.openExternal(url);
  }
});

function resourcesDir() {
  const projectResources = path.join(__dirname, '..', 'resources');
  if (fs.existsSync(projectResources)) {
    return projectResources;
  }
  return path.join(process.resourcesPath);
}

function jreJavaBin() {
  const jreDir = path.join(resourcesDir(), 'jre');
  const javaBin = path.join(jreDir, 'bin', 'java.exe');
  if (fs.existsSync(javaBin)) {
    return javaBin;
  }
  return null;
}

function backendJarPath() {
  return path.join(resourcesDir(), 'backend.jar');
}

async function waitForBackend(maxMs) {
  const start = Date.now();
  const retryInterval = HEALTH_CHECK_INTERVAL_MS;

  // Listen for process exit to abort early
  let processExited = false;
  let exitCode = null;
  const onExit = (code) => { processExited = true; exitCode = code; };
  if (backendProcess) {
    backendProcess.once('exit', onExit);
  }

  while (Date.now() - start < maxMs) {
    if (processExited || (backendProcess && backendProcess.exitCode !== null)) {
      if (backendProcess) backendProcess.removeListener('exit', onExit);
      console.error(`Backend process exited prematurely with code ${exitCode ?? backendProcess?.exitCode}`);
      return false;
    }
    try {
      const ok = await new Promise((resolve) => {
        const req = http.get(HEALTH_CHECK_URL, (res) => {
          let data = '';
          res.on('data', (chunk) => data += chunk);
          res.on('end', () => {
            try {
              const json = JSON.parse(data);
              if (json.state === 'READY') {
                resolve(true);
              } else {
                resolve(false);
              }
            } catch {
              resolve(false);
            }
          });
        });
        req.on('error', () => resolve(false));
        req.setTimeout(5000, () => { req.destroy(); resolve(false); });
      });
      if (ok) {
        if (backendProcess) backendProcess.removeListener('exit', onExit);
        return true;
      }
    } catch {
      // unreachable with resolve(false) pattern
    }
    await new Promise((r) => setTimeout(r, retryInterval));
  }
  if (backendProcess) backendProcess.removeListener('exit', onExit);
  console.error(`Backend did not become ready within ${maxMs}ms`);
  return false;
}

function startBackend() {
  const jarPath = backendJarPath();
  if (!fs.existsSync(jarPath)) {
    console.error('Backend JAR not found at', jarPath);
    return null;
  }

  const javaBin = jreJavaBin();
  const javaCmd = javaBin || 'java';

  const env = {
    ...process.env,
    SPRING_PROFILES_ACTIVE: 'prod,jpa',
    JWT_SECRET: getOrCreateJwtSecret(),
  };

  console.log(`Starting backend: ${javaCmd} -jar "${jarPath}" on port ${BACKEND_PORT}`);

  const jvmArgs = [
    '-Xmx256m', '-Xms64m',
    '-XX:+ExitOnOutOfMemoryError',
    '-XX:+UseStringDeduplication',
    '-XX:+UseG1GC', '-XX:MaxGCPauseMillis=200',
    '-Dserver.port=' + BACKEND_PORT,
    '-Dserver.address=127.0.0.1',
    '-Djava.io.tmpdir=' + path.join(app.getPath('userData'), 'tmp'),
    '-jar', jarPath,
  ];

  const proc = spawn(javaCmd, jvmArgs, {
    cwd: app.getPath('userData'),
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const logPath = path.join(app.getPath('userData'), 'logs', 'electron.log');
  const logStream = fs.createWriteStream(logPath, { flags: 'a' });

  proc.stdout.on('data', (data) => {
    const msg = `[backend] ${data.toString().trim()}\n`;
    console.log(msg);
    logStream.write(msg);
  });

  proc.stderr.on('data', (data) => {
    const msg = `[backend:err] ${data.toString().trim()}\n`;
    console.error(msg);
    logStream.write(msg);
  });

  proc.on('exit', (code) => {
    const msg = `Backend process exited with code ${code}\n`;
    console.log(msg);
    logStream.write(msg);
    backendProcess = null;
  });

  proc.on('error', (err) => {
    const msg = `Failed to start backend: ${err.message}\n`;
    console.error(msg);
    logStream.write(msg);
  });

  return proc;
}

function broadcastStartupPhase() {
  const win = BrowserWindow.getAllWindows()[0];
  if (win && !win.isDestroyed()) {
    win.webContents.send('startup-phase', startupPhase);
  }
}

let syncEngine = null;
let privacyPolicyAccepted = false;
let autoUpdaterStarted = false;

function startSyncEngine() {
  if (syncEngine) return;
  // Purge stale entries before starting
  try { queueManager.purgeStale(userDataPath); } catch (e) { console.error('[sync] purgeStale error:', e.message); }

  syncEngine = new replayEngine.QueueSyncEngine(userDataPath, BACKEND_URL);
  syncEngine.on('state-changed', (state) => {
    console.log(`[sync] State: ${state}`);
  });
  syncEngine.start();
}

function maybeStartReplay() {
  if (!privacyPolicyAccepted || !backendReady || !rendererUiReady || replayStarted) return;
  replayStarted = true;
  startSyncEngine();
}

async function waitAndNotifyBackend() {
  const MAX_ATTEMPTS = 2;
  const runId = ++backendWaitRunId;
  let backendOk = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (runId !== backendWaitRunId) return backendOk;
    if (attempt > 0) {
      console.error(`Backend attempt ${attempt} failed, retrying (${attempt + 1}/${MAX_ATTEMPTS})...`);
      await killProcess(backendProcess, 'Backend');
      backendProcess = null;
      await new Promise((r) => setTimeout(r, 2000));
      const proc = startBackend();
      if (proc) backendProcess = proc;
    }
    startupPhase = StartupPhase.STARTING_BACKEND;
    broadcastStartupPhase();
    backendOk = backendProcess ? await waitForBackend(BACKEND_TIMEOUT_MS) : false;
    if (backendOk) break;
  }
  if (runId !== backendWaitRunId) return backendOk;
  backendReady = backendOk;
  startupPhase = backendOk ? StartupPhase.BACKEND_READY : StartupPhase.BACKEND_FAILED;
  broadcastStartupPhase();
  if (backendOk) {
    maybeStartReplay();
  } else {
    console.error(`Backend failed to start after ${MAX_ATTEMPTS} attempts`);
  }
  return backendOk;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1180,
    minHeight: 760,
    title: 'Stock Manager Processor Lite',
    backgroundColor: '#101713',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
    icon: isDev
      ? path.join(__dirname, '..', 'src', 'assets', 'favicon.ico')
      : path.join(__dirname, '..', 'dist', 'my-stocky', 'browser', 'assets', 'favicon.ico'),
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Barcode scanner: detect fast keystroke bursts (USB scanner)
  let scanBuffer = '';
  let scanTimer = null;
  win.webContents.on('before-input-event', (_event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'Enter' && scanBuffer.length >= 2) {
      const barcode = scanBuffer;
      scanBuffer = '';
      if (scanTimer) clearTimeout(scanTimer);
      scanTimer = null;
      win.webContents.send('barcode-scanned', barcode);
      return;
    }
    if (input.key.length === 1 && input.key >= ' ') {
      scanBuffer += input.key;
      if (scanTimer) clearTimeout(scanTimer);
      scanTimer = setTimeout(() => { scanBuffer = ''; scanTimer = null; }, 80);
    } else {
      scanBuffer = '';
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
    }
  });

  // Outro animation: intercept close, show outro for 3s, then close
  let outroPlayed = false;
  win.on('close', (e) => {
    if (!outroPlayed) {
      e.preventDefault();
      win.webContents.send('app-closing');
      outroPlayed = true;
      setTimeout(() => {
        win.destroy();
      }, 3000);
    }
  });

  if (isDev) {
    win.loadURL('http://localhost:4200');
    win.webContents.openDevTools({ mode: 'detach' });
    return;
  }

  win.loadURL(`${PROTOCOL}://app/dist/my-stocky/browser/index.html`);
}

function resolveAssetPath(distDir, rel) {
  let filePath = path.join(distDir, rel || 'index.html');
  if (fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory()) return filePath;
  const unpackedDir = distDir.replace(/\.asar([\\/])/, '.asar.unpacked$1');
  if (unpackedDir !== distDir) {
    filePath = path.join(unpackedDir, rel || 'index.html');
    if (fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory()) return filePath;
  }
  return path.join(distDir, 'index.html');
}

function protocolHandler(distDir) {
  protocol.handle(PROTOCOL, (request) => {
    try {
      const url = new URL(request.url);
      const rel = url.pathname.replace(/^\/dist\/my-stocky\/browser/, '').replace(/^[/\\]+/, '');
      const filePath = resolveAssetPath(distDir, rel || 'index.html');
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const content = fs.readFileSync(filePath);
      return new Response(content, { status: 200, headers: { 'Content-Type': contentType } });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });
}

async function onReady() {
  if (!isDev) {
    const distDir = path.join(__dirname, '..', 'dist', 'my-stocky', 'browser');
    protocolHandler(distDir);
    ensureDirs();
    try {
      privacyPolicyAccepted = readPrivacyPolicyStatus().accepted;
    } catch (error) {
      console.error('Could not load privacy policy acceptance:', error.message);
    }

    // Kill any stale backend from a previous launch
    killStaleBackend(8080);
    // Brief pause to let OS release the port
    await new Promise((r) => setTimeout(r, 500));

    // Find available port (Windows-safe via netstat)
    try {
      let port = 8080;
      const inUse = await isPortInUse(8080);
      if (inUse) {
        // Try fallback ports
        for (let p = 8081; p <= 8090; p++) {
          // eslint-disable-next-line no-await-in-loop
          if (!await isPortInUse(p)) { port = p; break; }
        }
        console.log(`Port 8080 busy, falling back to ${port}`);
      }
      setBackendPort(port);
      console.log(`Backend port set to ${port}`);
    } catch (err) {
      console.error('Port discovery failed, using default 8080:', err.message);
    }

    // Initialize database from packaged resources if not present
    initDatabase();

    // Start backend (background), UI shows spinner
    const proc = startBackend();
    if (proc) backendProcess = proc;
  }

  createWindow();

  if (!isDev) {
    startAutoUpdaterAfterConsent();
    // Wait for backend asynchronously — notify renderer when ready
    waitAndNotifyBackend();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}

ipcMain.handle('restart-app', () => {
  app.relaunch();
  app.exit(0);
});

function isTrustedPrintRenderer(event) {
  try {
    if (!BrowserWindow.getAllWindows().some((window) => window.webContents.id === event.sender.id)) return false;
    const url = new URL(event.senderFrame.url);
    return isDev
      ? (url.origin === 'http://localhost:4200' || url.origin === 'http://127.0.0.1:4200')
      : url.protocol === `${PROTOCOL}:` && url.hostname === 'app';
  } catch {
    return false;
  }
}

ipcMain.handle('thermal-printer-probe', async (event, config) => {
  if (!isTrustedPrintRenderer(event)) return { online: false, error: 'Untrusted renderer' };
  try {
    await thermalPrinter.probePrinter({ host: config?.host, port: Number(config?.port), timeout: Number(config?.timeout) });
    return { online: true };
  } catch (error) {
    return { online: false, error: error.message };
  }
});

ipcMain.handle('thermal-printer-print', async (event, request) => {
  if (!isTrustedPrintRenderer(event)) return { success: false, error: 'Untrusted renderer' };
  if (typeof request?.base64 !== 'string' || request.base64.length > 2_800_000
      || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(request.base64)) {
    return { success: false, error: 'Invalid ESC/POS payload' };
  }
  try {
    return await thermalPrinter.sendEscPosTicket({
      host: request.host,
      port: Number(request.port),
      timeout: Number(request.timeout),
      copies: Number(request.copies || 1),
      data: Buffer.from(request.base64, 'base64'),
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ui-ready', () => {
  rendererUiReady = true;
  maybeStartReplay();
  return { ok: true };
});

ipcMain.handle('restart-backend', async () => {
  backendReady = false;
  replayStarted = false;
  ++backendWaitRunId;
  startupPhase = StartupPhase.STARTING_BACKEND;

  if (backendProcess) {
    await killProcess(backendProcess, 'Backend');
    backendProcess = null;
  }

  if (!isDev) {
    // Re-discover port after killing previous process
    try {
      const port = await findAvailablePort(8080);
      setBackendPort(port);
      console.log(`Restart: backend port set to ${port}`);
    } catch (err) {
      console.error('Restart: port discovery failed, using default:', err.message);
    }
    const proc = startBackend();
    if (proc) backendProcess = proc;
  }

  const ok = await waitAndNotifyBackend();
  return { ok: !!ok };
});

const translationCache = {};

function initTranslations() {
  const appPath = app.getAppPath();
  ['en', 'fr', 'ar'].forEach(lang => {
    const fileName = `${lang}.json`;
    let filePath;
    if (isDev) {
      filePath = path.join(__dirname, '..', 'src', 'assets', 'i18n', fileName);
    } else {
      filePath = path.join(appPath, 'dist', 'my-stocky', 'browser', 'assets', 'i18n', fileName);
      if (!fs.existsSync(filePath)) {
        filePath = path.join(appPath.replace(/\.asar$/, '.asar.unpacked'), 'dist', 'my-stocky', 'browser', 'assets', 'i18n', fileName);
      }
    }
    try {
      translationCache[lang] = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch (e) {
      console.error('i18n init FAIL:', lang, '- path:', filePath, '- err:', e.message);
    }
  });
}

initTranslations();

ipcMain.handle('load-translation', (_event, lang) => {
  return translationCache[lang] || null;
});

// Offline queue IPC handlers
const userDataPath = app.getPath('userData');
queueManager.ensureQueueDir(userDataPath);

ipcMain.handle('queue-enqueue', (_event, payload) => {
  const id = queueManager.enqueue(userDataPath, payload);
  return { queueId: id };
});

ipcMain.handle('queue-list', () => {
  return queueManager.list(userDataPath);
});

ipcMain.handle('queue-size', () => {
  return queueManager.size(userDataPath);
});

ipcMain.handle('queue-retry', () => {
  if (syncEngine) {
    syncEngine.notify();
  } else {
    startSyncEngine();
  }
  return { started: true };
});

ipcMain.handle('queue-get-status', () => {
  return queueManager.metrics(userDataPath);
});

ipcMain.handle('queue-archive-list', () => {
  return queueManager.listArchived(userDataPath);
});

ipcMain.handle('queue-purge-stale', () => {
  const count = queueManager.purgeStale(userDataPath);
  return { purged: count };
});

ipcMain.handle('queue-discard', (_event, entryId) => {
  const removed = queueManager.remove(userDataPath, entryId);
  return { removed };
});

ipcMain.handle('queue-archive-entry', (_event, entryId) => {
  const archived = queueManager.archiveEntry(userDataPath, entryId);
  return { archived };
});

ipcMain.handle('queue-retry-single', async (_event, entryId) => {
  const entry = queueManager.getEntry(userDataPath, entryId);
  if (!entry) return { success: false, error: 'not found' };
  return replayEngine.replayEntry(userDataPath, BACKEND_URL, entry, true);
});

// ── backup / restore ────────────────────────────────────────────────

const BACKUP_DIR = path.join(userDataPath, 'backups');

function findDbFiles() {
  const patterns = ['.db', '.mv.db', '.sqlite.db', '.h2.db'];
  const files = [];
  for (const f of fs.readdirSync(userDataPath)) {
    for (const ext of patterns) {
      if (f.toLowerCase().endsWith(ext)) {
        files.push(path.join(userDataPath, f));
      }
    }
  }
  return files;
}

function isValidSqliteHeader(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    return bytesRead === 16 && buf.toString('utf8') === 'SQLite format 3\u0000';
  } catch {
    return false;
  }
}

function tsDirName() {
  const now = new Date();
  const ts = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}`;
  return ts;
}

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

async function stopBackendForMaintenance() {
  if (!backendProcess) return;
  try {
    await fetch(`http://127.0.0.1:${BACKEND_PORT}/api/shutdown`, {
      method: 'POST', signal: AbortSignal.timeout(3000),
    }).catch(() => {});
  } catch {}
  await killProcess(backendProcess, 'Backend');
  backendProcess = null;
  backendReady = false;
}

async function startBackendAndWait() {
  if (isDev) return;
  const proc = startBackend();
  if (proc) backendProcess = proc;
  startupPhase = StartupPhase.STARTING_BACKEND;
  broadcastStartupPhase();
  const ok = await waitForBackend(BACKEND_TIMEOUT_MS);
  backendReady = ok;
  startupPhase = ok ? StartupPhase.BACKEND_READY : StartupPhase.BACKEND_FAILED;
  broadcastStartupPhase();
  return ok;
}

ipcMain.handle('backup-create', async () => {
  ensureBackupDir();
  const dbFiles = findDbFiles();
  if (dbFiles.length === 0) return { ok: false, created: false, error: 'No database files found' };

  const ts = tsDirName();
  const backupDir = path.join(BACKUP_DIR, `SMP_Backup_${ts}`);
  fs.mkdirSync(backupDir, { recursive: true });

  // Graceful stop of backend
  await stopBackendForMaintenance();

  // Copy all db files
  const copied = [];
  const copyFailed = [];
  const integrityFailed = [];
  for (const fp of dbFiles) {
    const dest = path.join(backupDir, path.basename(fp));
    try {
      fs.copyFileSync(fp, dest);
      // Validate SQLite header integrity
      if (!isValidSqliteHeader(dest)) {
        integrityFailed.push(path.basename(fp));
      }
      copied.push(path.basename(fp));
    } catch (e) {
      console.error(`[backup] Failed to copy ${fp}:`, e.message);
      copyFailed.push(path.basename(fp));
    }
  }

  // Restart backend
  const ok = await startBackendAndWait();

  if (integrityFailed.length > 0) {
    console.error(`[backup] Integrity check failed for: ${integrityFailed.join(', ')}`);
  }
  if (copyFailed.length > 0) {
    console.error(`[backup] Copy failed for: ${copyFailed.join(', ')}`);
  }

  const created = copyFailed.length === 0 && integrityFailed.length === 0 && copied.length === dbFiles.length;
  const error = integrityFailed.length > 0
    ? `Backup integrity check failed: ${integrityFailed.join(', ')}`
    : copyFailed.length > 0
      ? `Backup copy failed: ${copyFailed.join(', ')}`
      : ok ? null : 'Backend restart failed';
  return { ok: created && ok, created, backupPath: backupDir, files: copied, error };
});

ipcMain.handle('backup-list', () => {
  ensureBackupDir();
  const names = fs.readdirSync(BACKUP_DIR);
  const backups = names.filter((n) => n.startsWith('SMP_Backup_')).sort().reverse();
  return backups.map((name) => {
    const dirPath = path.join(BACKUP_DIR, name);
    const files = fs.readdirSync(dirPath).map((f) => {
      const fp = path.join(dirPath, f);
      const stat = fs.statSync(fp);
      return { name: f, size: stat.size, mtime: stat.mtime.toISOString() };
    });
    return { name, path: dirPath, files, date: name.replace('SMP_Backup_', '').replace('_', ' ') };
  });
});

ipcMain.handle('backup-restore', async (_event, backupDirPath) => {
  const dbFiles = findDbFiles();
  if (dbFiles.length === 0) return { ok: false, error: 'No database files to restore' };

  ensureBackupDir();
  let validatedBackupDirectory;
  let validatedBackupFiles;
  try {
    validatedBackupDirectory = resolveBackupDirectory(backupDirPath, BACKUP_DIR);
    validatedBackupFiles = resolveBackupFiles(
      validatedBackupDirectory,
      dbFiles.map((filePath) => path.basename(filePath)),
      isValidSqliteHeader,
    );
  } catch (error) {
    return { ok: false, error: error.message || 'Backup validation failed' };
  }

  await stopBackendForMaintenance();

  // Create safety backup of current DB before restoring
  const ts = tsDirName();
  const safetyDir = path.join(BACKUP_DIR, `SMP_AutoSafety_${ts}`);
  fs.mkdirSync(safetyDir, { recursive: true });
  const safetyFiles = new Map();
  const safetyErrors = [];
  for (const fp of dbFiles) {
    try {
      const name = path.basename(fp);
      const safetyPath = path.join(safetyDir, name);
      fs.copyFileSync(fp, safetyPath);
      safetyFiles.set(fp, safetyPath);
    } catch (e) {
      console.error(`[backup] Safety backup failed for ${fp}:`, e.message);
      safetyErrors.push(path.basename(fp));
    }
  }

  if (safetyErrors.length > 0) {
    const restarted = await startBackendAndWait();
    return {
      ok: false,
      restored: [],
      safetyBackup: safetyDir,
      error: `Could not create a complete safety backup (${safetyErrors.join(', ')}); backend restart ${restarted ? 'succeeded' : 'failed'}`,
    };
  }

  // Restore only the complete, validated database set; retain rollback copies until startup succeeds.
  const restored = [];
  let restoreError = null;
  for (const backupFile of validatedBackupFiles) {
    const destination = dbFiles.find((filePath) => path.basename(filePath) === backupFile.name);
    try {
      fs.copyFileSync(backupFile.path, destination);
      restored.push(backupFile.name);
    } catch (e) {
      console.error(`[backup] Restore failed for ${destination}:`, e.message);
      restoreError = `${backupFile.name}: ${e.message}`;
      break;
    }
  }

  if (restoreError) {
    const rollbackErrors = [];
    for (const [destination, safetyPath] of safetyFiles) {
      try {
        fs.copyFileSync(safetyPath, destination);
      } catch (e) {
        rollbackErrors.push(`${path.basename(destination)}: ${e.message}`);
      }
    }
    const restarted = rollbackErrors.length === 0 && await startBackendAndWait();
    return {
      ok: false,
      restored: [],
      safetyBackup: safetyDir,
      error: `Restore failed (${restoreError}); rollback ${rollbackErrors.length === 0 ? 'completed' : `failed (${rollbackErrors.join('; ')})`}; backend restart ${restarted ? 'succeeded' : 'failed'}`,
    };
  }

  const ok = await startBackendAndWait();
  if (!ok) {
    await stopBackendForMaintenance();
    const rollbackErrors = [];
    for (const [destination, safetyPath] of safetyFiles) {
      try {
        fs.copyFileSync(safetyPath, destination);
      } catch (e) {
        rollbackErrors.push(`${path.basename(destination)}: ${e.message}`);
      }
    }
    const originalRestarted = rollbackErrors.length === 0 && await startBackendAndWait();
    return {
      ok: false,
      restored: [],
      safetyBackup: safetyDir,
      error: `Backend did not start with the selected backup; rollback ${rollbackErrors.length === 0 ? 'completed' : `failed (${rollbackErrors.join('; ')})`}; original backend restart ${originalRestarted ? 'succeeded' : 'failed'}`,
    };
  }

  return { ok: true, restored, safetyBackup: safetyDir, error: null };
});

ipcMain.handle('backup-open-folder', async () => {
  ensureBackupDir();
  const error = await shell.openPath(BACKUP_DIR);
  return error ? { ok: false, error } : { ok: true };
});

ipcMain.handle('backup-export-dialog', async () => {
  const { dialog } = require('electron');
  const result = await dialog.showSaveDialog({
    defaultPath: path.join(BACKUP_DIR, `SMP_Backup_${new Date().toISOString().slice(0,10)}.zip`),
    filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
  });
  return { canceled: result.canceled, filePath: result.filePath };
});

ipcMain.handle('backup-import-dialog', async () => {
  const { dialog } = require('electron');
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory'],
    defaultPath: BACKUP_DIR,
  });
  return { canceled: result.canceled, filePaths: result.filePaths };
});

// ── diagnostic ──────────────────────────────────────────────────────

ipcMain.handle('diagnostic-report', async () => {
  const os = require('os');
  const qm = queueManager.metrics(userDataPath);
  const dbFiles = findDbFiles();
  const dbInfo = dbFiles.map((fp) => {
    try {
      const stat = fs.statSync(fp);
      return { path: fp, name: path.basename(fp), size: stat.size, mtime: stat.mtime.toISOString() };
    } catch { return null; }
  }).filter(Boolean);
  const logPath = path.join(userDataPath, 'logs', 'electron.log');
  let logSize = 0;
  try { logSize = fs.statSync(logPath).size; } catch {}

  return {
    version: { app: app.getVersion(), electron: process.versions.electron, node: process.versions.node, chrome: process.versions.chrome },
    platform: { os: os.platform(), release: os.release(), arch: os.arch(), hostname: os.hostname() },
    memory: { total: os.totalmem(), free: os.freemem(), usage: Math.round((1 - os.freemem() / os.totalmem()) * 100) },
    uptime: { system: Math.floor(os.uptime()), app: Math.floor(process.uptime()) },
    backend: { port: BACKEND_PORT, ready: backendReady, phase: startupPhase },
    queue: qm,
    database: { files: dbInfo, backupDir: BACKUP_DIR, backupCount: fs.existsSync(BACKUP_DIR) ? fs.readdirSync(BACKUP_DIR).filter((n) => n.startsWith('SMP_Backup_')).length : 0 },
    electronLog: { path: logPath, size: logSize },
    userData: userDataPath,
  };
});

app.whenReady().then(onReady);

app.on('second-instance', (_event, _argv) => {
  const wins = BrowserWindow.getAllWindows();
  if (wins.length > 0) {
    const win = wins[0];
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

let isQuitting = false;

function killProcess(proc, name) {
  if (!proc || proc.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      try { process.kill(proc.pid, 'SIGKILL'); } catch {}
      resolve();
    }, 3000);
    proc.on('exit', () => { clearTimeout(timeout); resolve(); });
    try { process.kill(proc.pid, 'SIGTERM'); } catch { clearTimeout(timeout); resolve(); }
  });
}

app.on('before-quit', async (e) => {
  if (isQuitting) return;
  e.preventDefault();
  isQuitting = true;

  stopAutoUpdater();
  console.log('Shutting down gracefully...');

  // Graceful shutdown via HTTP first (Spring Boot actuator)
  if (backendProcess) {
    try {
      await fetch(`http://127.0.0.1:${BACKEND_PORT}/api/shutdown`, {
        method: 'POST',
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    } catch {}
  }

  // Targeted kill — only our backend process
  await killProcess(backendProcess, 'Backend');

  app.quit();
});
