interface QueueEntry {
  id: string;
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
  idempotencyKey: string | null;
  timestamp: string;
  retries: number;
  lastError: string | null;
  lastRetryAt?: string;
  nextRetryAt?: string | null;
  archivedAt?: string;
  purgeReason?: string;
}

interface QueueStatus {
  total: number;
  pending: number;
  retrying: number;
  poisoned: number;
  archived: number;
  totalToday: number;
  avgRetryCount: number;
  oldestAgeSec: number;
  lastSuccess: string | null;
  lastFailure: string | null;
}

interface BackupEntry {
  name: string;
  path: string;
  files: { name: string; size: number; mtime: string }[];
  date: string;
}

interface DiagnosticReport {
  version: { app: string; electron: string; node: string; chrome: string };
  platform: { os: string; release: string; arch: string; hostname: string };
  memory: { total: number; free: number; usage: number };
  uptime: { system: number; app: number };
  backend: { port: number; ready: boolean; phase: string };
  queue: QueueStatus;
  database: {
    files: { path: string; name: string; size: number; mtime: string }[];
    backupDir: string;
    backupCount: number;
  };
  electronLog: { path: string; size: number };
  userData: string;
}

interface PrivacyPolicyStatus {
  revision: string;
  policyText: string;
  accepted: boolean;
  acceptedAt: string | null;
}

interface ElectronApi {
  checkForUpdates: () => Promise<{ available: boolean; version?: string }>;
  loadTranslation: (lang: string) => Promise<Record<string, string> | null>;
  restartApp: () => Promise<void>;
  restartBackend: () => Promise<{ ok: boolean }>;
  getPrivacyPolicyStatus: () => Promise<PrivacyPolicyStatus>;
  acceptPrivacyPolicy: (revision: string) => Promise<{ accepted: boolean; revision: string; acceptedAt: string }>;
  testThermalPrinter: (config: { host: string; port: number; timeout?: number }) => Promise<{ online: boolean; error?: string }>;
  printEscPosTicket: (request: {
    host: string;
    port: number;
    timeout?: number;
    copies?: number;
    base64: string;
  }) => Promise<{ success: boolean; error?: string }>;
  markUiReady: () => Promise<{ ok: boolean }>;
  onAppClosing: (callback: () => void) => void;
  onBackendStatus: (callback: (status: string) => void) => void;
  onBarcodeScanned: (callback: (barcode: string) => void) => void;
  onUpdateAvailable: (callback: (info: unknown) => void) => void;
  onUpdateDownloadProgress: (callback: (progress: unknown) => void) => void;

  // Offline queue
  enqueueRequest: (payload: {
    method: string;
    path: string;
    headers?: Record<string, string>;
    body?: unknown;
    idempotencyKey?: string;
  }) => Promise<{ queueId: string }>;
  getQueueStatus: () => Promise<QueueStatus>;
  getQueueList: () => Promise<QueueEntry[]>;
  getQueueSize: () => Promise<number>;
  getQueueArchiveList: () => Promise<QueueEntry[]>;
  retryQueue: () => Promise<{ started: boolean }>;
  discardQueueEntry: (entryId: string) => Promise<{ removed: boolean }>;
  archiveQueueEntry: (entryId: string) => Promise<{ archived: boolean }>;
  retryQueueEntry: (entryId: string) => Promise<{ success: boolean; error?: string }>;
  purgeStaleEntries: () => Promise<{ purged: number }>;

  // Backup / Restore
  createBackup: () => Promise<{ ok: boolean; created: boolean; backupPath?: string; files?: string[]; error?: string }>;
  listBackups: () => Promise<BackupEntry[]>;
  restoreBackup: (dir: string) => Promise<{ ok: boolean; restored?: string[]; safetyBackup?: string; error?: string }>;
  openBackupFolder: () => Promise<{ ok: boolean; error?: string }>;
  /** @deprecated ZIP export placeholder — not implemented in RC1 */
  showExportDialog: () => Promise<{ canceled: boolean; filePath?: string }>;
  /** @deprecated ZIP import placeholder — not implemented in RC1 */
  showImportDialog: () => Promise<{ canceled: boolean; filePaths?: string[] }>;

  // Diagnostic
  getDiagnosticReport: () => Promise<DiagnosticReport>;
}

interface Window {
  electronAPI?: ElectronApi;
}
