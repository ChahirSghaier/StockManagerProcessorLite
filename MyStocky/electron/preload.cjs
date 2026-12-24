const { contextBridge, ipcRenderer } = require('electron');

const backendPort = ipcRenderer.sendSync('get-backend-port');

contextBridge.exposeInMainWorld('electronAPI', {
  getStartupState:     () => ipcRenderer.invoke('get-startup-state'),
  getBackendPort:      () => backendPort,
  checkForUpdates:     () => ipcRenderer.invoke('check-for-updates'),
  loadTranslation:     (lang) => ipcRenderer.invoke('load-translation', lang),
  restartApp:          () => ipcRenderer.invoke('restart-app'),
  restartBackend:      () => ipcRenderer.invoke('restart-backend'),
  markUiReady:         () => ipcRenderer.invoke('ui-ready'),
  openExternalUrl:     (url) => ipcRenderer.invoke('open-external-url', url),
  getPrivacyPolicyStatus: () => ipcRenderer.invoke('privacy-policy-status'),
  acceptPrivacyPolicy: (revision) => ipcRenderer.invoke('privacy-policy-accept', revision),
  testThermalPrinter:  (config) => ipcRenderer.invoke('thermal-printer-probe', config),
  printEscPosTicket:   (request) => ipcRenderer.invoke('thermal-printer-print', request),
  onAppClosing:        (callback) => ipcRenderer.on('app-closing', (_event) => callback()),
  onStartupPhase:      (callback) => ipcRenderer.on('startup-phase', (_event, phase) => callback(phase)),
  onBarcodeScanned:    (callback) => ipcRenderer.on('barcode-scanned', (_event, barcode) => callback(barcode)),
  onUpdateAvailable:   (callback) => ipcRenderer.on('update-available', (_event, info) => callback(info)),
  onUpdateDownloadProgress: (callback) => ipcRenderer.on('update-download-progress', (_event, progress) => callback(progress)),

  // Offline queue
  enqueueRequest:      (payload) => ipcRenderer.invoke('queue-enqueue', payload),
  getQueueStatus:      () => ipcRenderer.invoke('queue-get-status'),
  getQueueList:        () => ipcRenderer.invoke('queue-list'),
  getQueueSize:        () => ipcRenderer.invoke('queue-size'),
  getQueueArchiveList: () => ipcRenderer.invoke('queue-archive-list'),
  retryQueue:          () => ipcRenderer.invoke('queue-retry'),
  discardQueueEntry:   (entryId) => ipcRenderer.invoke('queue-discard', entryId),
  archiveQueueEntry:   (entryId) => ipcRenderer.invoke('queue-archive-entry', entryId),
  retryQueueEntry:     (entryId) => ipcRenderer.invoke('queue-retry-single', entryId),
  purgeStaleEntries:   () => ipcRenderer.invoke('queue-purge-stale'),

  // Backup / Restore
  createBackup:        () => ipcRenderer.invoke('backup-create'),
  listBackups:         () => ipcRenderer.invoke('backup-list'),
  restoreBackup:       (dir) => ipcRenderer.invoke('backup-restore', dir),
  openBackupFolder:    () => ipcRenderer.invoke('backup-open-folder'),
  showExportDialog:    () => ipcRenderer.invoke('backup-export-dialog'),
  showImportDialog:    () => ipcRenderer.invoke('backup-import-dialog'),

  // Diagnostic
  getDiagnosticReport: () => ipcRenderer.invoke('diagnostic-report'),
});
