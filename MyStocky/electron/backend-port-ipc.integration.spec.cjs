const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const runIntegration = process.env.SMP_RUN_ELECTRON_IPC_INTEGRATION === '1';

test('Electron preload receives backend port over isolated synchronous IPC', { skip: !runIntegration }, async () => {
  const electronBinary = require('electron');
  assert.equal(typeof electronBinary, 'string', 'Electron binary must be installed');
  assert.ok(fs.existsSync(electronBinary), `Electron binary not found: ${electronBinary}`);

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'smp-electron-ipc-'));
  const userDataPath = path.join(tempRoot, 'user-data');
  const resultPath = path.join(tempRoot, 'result.json');
  const fixturePath = path.join(__dirname, 'fixtures', 'backend-port-ipc-main.cjs');
  const profilePath = path.resolve(userDataPath).toLowerCase();
  const env = {
    ...process.env,
    SMP_IPC_TEST_USER_DATA: userDataPath,
    SMP_IPC_TEST_RESULT: resultPath,
    APPDATA: path.join(tempRoot, 'roaming'),
    LOCALAPPDATA: path.join(tempRoot, 'local'),
  };

  try {
    const output = await new Promise((resolve, reject) => {
      const child = spawn(electronBinary, [`--user-data-dir=${userDataPath}`, fixturePath], {
        cwd: path.resolve(__dirname, '..'),
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      let stdout = '';
      let stderr = '';
      const timeout = setTimeout(() => {
        child.kill();
        reject(new Error(`Electron IPC fixture timed out.\n${stdout}\n${stderr}`));
      }, 20000);

      child.stdout.setEncoding('utf8').on('data', (chunk) => stdout += chunk);
      child.stderr.setEncoding('utf8').on('data', (chunk) => stderr += chunk);
      child.once('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child.once('exit', (code, signal) => {
        clearTimeout(timeout);
        resolve({ code, signal, stdout, stderr });
      });
    });

    assert.equal(output.code, 0, `Electron IPC fixture failed.\n${output.stdout}\n${output.stderr}`);
    assert.ok(fs.existsSync(resultPath), `Electron IPC fixture did not write its result.\n${output.stdout}\n${output.stderr}`);

    const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
    assert.equal(path.resolve(result.userData).toLowerCase(), profilePath);
    assert.equal(result.backendStarted, false);
    assert.equal(result.databaseOpened, false);
    assert.equal(result.rendererReady, 'complete');
    assert.equal(result.backendPort, 18765);
    assert.equal(fs.existsSync(path.join(userDataPath, 'smplite.db')), false);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
