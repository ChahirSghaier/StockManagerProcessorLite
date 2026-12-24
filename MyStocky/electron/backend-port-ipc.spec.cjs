const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mainSource = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8');
const preloadSource = fs.readFileSync(path.join(__dirname, 'preload.cjs'), 'utf8');

test('get-backend-port uses a synchronous IPC listener for sendSync', () => {
  assert.equal((mainSource.match(/(?:ipcMain\.on|ipcMain\.handle)\(['"]get-backend-port['"]/g) || []).length, 1);
  assert.match(mainSource, /ipcMain\.on\(['"]get-backend-port['"],\s*\(event\)\s*=>\s*\{\s*event\.returnValue\s*=\s*BACKEND_PORT;\s*\}\s*\)/);
  assert.match(preloadSource, /ipcRenderer\.sendSync\(['"]get-backend-port['"]\)/);
  assert.doesNotMatch(preloadSource, /ipcRenderer\.invoke\(['"]get-backend-port['"]/);
});

test('get-backend-port reads the live port after it is initialized', () => {
  const portDeclaration = mainSource.indexOf('let BACKEND_PORT = 8080;');
  const handler = mainSource.indexOf("ipcMain.on('get-backend-port'");

  assert.notEqual(portDeclaration, -1);
  assert.notEqual(handler, -1);
  assert.ok(portDeclaration < handler);

  const onReady = mainSource.slice(mainSource.indexOf('async function onReady()'), mainSource.indexOf("ipcMain.handle('restart-app'"));
  assert.ok(onReady.indexOf('setBackendPort(port)') < onReady.indexOf('createWindow()'));
});

test('embedded backend binds only to the local loopback interface', () => {
  assert.match(mainSource, /['"]-Dserver\.address=127\.0\.0\.1['"]/);
});
