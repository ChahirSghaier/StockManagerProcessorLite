const { autoUpdater } = require('electron-updater');
const { BrowserWindow, dialog } = require('electron');

let updateCheckInterval = null;
let handlersRegistered = false;

function configuredPublishEntries() {
  try {
    const pkg = require('../package.json');
    const publish = pkg.build?.publish || pkg.publish;
    if (Array.isArray(publish)) return publish.filter(Boolean);
    if (publish) return [publish];
  } catch {}
  return [];
}

function isAutoUpdaterConfigured() {
  if (process.env.SMP_UPDATE_URL) return true;
  return configuredPublishEntries().length > 0;
}

function registerHandlers(mainWindow) {
  if (handlersRegistered) return;
  handlersRegistered = true;

  autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update-available', info);

    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Mise a jour disponible',
      message: `Une nouvelle version (${info.version}) est disponible.`,
      detail: 'Voulez-vous la telecharger maintenant ?',
      buttons: ['Telecharger', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
    }).then(({ response }) => {
      if (response === 0) {
        autoUpdater.downloadUpdate();
      }
    });
  });

  autoUpdater.on('update-not-available', () => {
    console.log('Aucune mise a jour disponible');
  });

  autoUpdater.on('download-progress', (progress) => {
    mainWindow.webContents.send('update-download-progress', progress);
  });

  autoUpdater.on('update-downloaded', () => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Mise a jour prete',
      message: 'La mise a jour a ete telechargee.',
      detail: "L'application va redemarrer pour installer la mise a jour.",
      buttons: ['Redemarrer maintenant', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
    }).then(({ response }) => {
      if (response === 0) {
        setImmediate(() => autoUpdater.quitAndInstall());
      }
    });
  });

  autoUpdater.on('error', (err) => {
    console.error('Auto-updater error:', err.message);
  });
}

function initAutoUpdater(mainWindow) {
  if (!isAutoUpdaterConfigured()) {
    console.log('Auto-updater disabled: no publish feed configured');
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  registerHandlers(mainWindow);

  updateCheckInterval = setInterval(() => {
    autoUpdater.checkForUpdates();
  }, 6 * 60 * 60 * 1000);

  setTimeout(() => {
    autoUpdater.checkForUpdates();
  }, 10000);
}

async function checkForUpdates() {
  if (!isAutoUpdaterConfigured()) {
    return { available: false, disabled: true };
  }

  const result = await autoUpdater.checkForUpdates();
  return { available: true, version: result?.updateInfo?.version };
}

function stopAutoUpdater() {
  if (updateCheckInterval) {
    clearInterval(updateCheckInterval);
    updateCheckInterval = null;
  }
}

module.exports = { initAutoUpdater, stopAutoUpdater, checkForUpdates, isAutoUpdaterConfigured };
