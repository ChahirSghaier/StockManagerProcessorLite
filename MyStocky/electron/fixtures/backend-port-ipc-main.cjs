const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const requestedUserData = process.env.SMP_IPC_TEST_USER_DATA;
const resultPath = process.env.SMP_IPC_TEST_RESULT;
const testPort = 18765;

if (!requestedUserData || !path.isAbsolute(requestedUserData) || !resultPath || !path.isAbsolute(resultPath)) {
  throw new Error('Absolute isolated user-data and result paths are required.');
}

app.setPath('userData', requestedUserData);

if (path.resolve(app.getPath('userData')).toLowerCase() !== path.resolve(requestedUserData).toLowerCase()) {
  throw new Error('Electron userData did not resolve to the isolated test directory.');
}

ipcMain.on('get-backend-port', (event) => {
  event.returnValue = testPort;
});

function writeResult(result, exitCode) {
  fs.writeFileSync(resultPath, JSON.stringify({
    ...result,
    userData: app.getPath('userData'),
    backendStarted: false,
    databaseOpened: false,
  }));
  app.exit(exitCode);
}

app.whenReady().then(() => {
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, '..', 'preload.cjs'),
    },
  });

  window.webContents.once('did-finish-load', async () => {
    try {
      const result = await window.webContents.executeJavaScript(
        "JSON.stringify({ backendPort: window.electronAPI.getBackendPort(), rendererReady: document.readyState })",
      );
      writeResult(JSON.parse(result), 0);
    } catch (error) {
      console.error('Renderer IPC assertion failed:', error);
      writeResult({ error: error.message }, 1);
    }
  });

  window.loadURL('data:text/html,<title>IPC integration fixture</title>');
}).catch((error) => {
  console.error('Electron IPC fixture failed to initialize:', error);
  writeResult({ error: error.message }, 1);
});
