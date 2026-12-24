const https = require('https');
const http = require('http');
const { EventEmitter } = require('events');
const queueManager = require('./queue-manager.cjs');

const BACKEND_HEALTH_INTERVAL = 3000;

// ── backend health check ────────────────────────────────────────────

function isBackendReady(backendUrl) {
  return new Promise((resolve) => {
    const client = backendUrl.startsWith('https') ? https : http;
    const req = client.get(`${backendUrl}/api/system/health`, (res) => {
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(3000, () => { req.destroy(); resolve(false); });
  });
}

function isEntryDue(entry) {
  if (!entry.nextRetryAt) return true;
  return new Date(entry.nextRetryAt).getTime() <= Date.now();
}

// ── single entry replay ─────────────────────────────────────────────

function replayEntry(userDataPath, backendUrl, entry, force) {
  if (!force && !isEntryDue(entry)) {
    return Promise.resolve({ success: true, entryId: entry.id, skipped: true });
  }

  return new Promise((resolve) => {
    const urlObj = new URL(`${backendUrl}${entry.path}`);
    const body = entry.body ? JSON.stringify(entry.body) : null;

    const headers = { 'Content-Type': 'application/json' };
    if (entry.idempotencyKey) {
      headers['Idempotency-Key'] = entry.idempotencyKey;
    }

    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method: entry.method,
      headers,
      timeout: 15000,
    };

    const client = backendUrl.startsWith('https') ? https : http;
    const req = client.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        const status = res.statusCode;
        if (status >= 200 && status < 300) {
          // Success — remove from queue
          queueManager.remove(userDataPath, entry.id);
          resolve({ success: true, entryId: entry.id, status });
        } else if (status >= 400 && status < 500) {
          // Client error → poison message (archive for diagnosis, don't block queue)
          queueManager.archiveEntry(userDataPath, entry.id);
          console.log(`[replay] Archived ${entry.id} (${entry.path}): HTTP ${status} (poison)`);
          resolve({ success: true, entryId: entry.id, status, archived: true, poison: true });
        } else {
          // Server error → retry later
          _handleRetry(userDataPath, backendUrl, entry, `HTTP ${status}: ${data.slice(0, 200)}`, resolve, status);
        }
      });
    });

    req.on('error', (err) => {
      _handleRetry(userDataPath, backendUrl, entry, err.message, resolve, null);
    });

    if (body) req.write(body);
    req.end();
  });
}

function _handleRetry(userDataPath, backendUrl, entry, errorMessage, resolve, status) {
  const updated = queueManager.incrementRetry(userDataPath, entry.id, errorMessage);
  const retries = updated ? updated.retries : (entry.retries || 0) + 1;
  if (retries >= queueManager.MAX_RETRIES) {
    queueManager.archiveEntry(userDataPath, entry.id);
    console.log(`[replay] Archived ${entry.id} after ${queueManager.MAX_RETRIES} retries (${errorMessage})`);
    resolve({ success: true, entryId: entry.id, status, archived: true, dropped: true });
  } else {
    resolve({ success: false, entryId: entry.id, status, error: errorMessage, retries });
  }
}

// ── one-shot replay (all eligible entries) ──────────────────────────

function startReplay(userDataPath, backendUrl) {
  const entries = _getDueEntries(userDataPath);
  if (entries.length === 0) return Promise.resolve({ replayed: 0, failed: 0 });

  console.log(`[replay] Starting replay of ${entries.length} queued requests`);

  return entries.reduce((promise, entry) => {
    return promise.then((results) => {
      return replayEntry(userDataPath, backendUrl, entry).then((r) => {
        results.push(r);
        return results;
      });
    });
  }, Promise.resolve([])).then((results) => {
    const replayed = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;
    console.log(`[replay] Complete: ${replayed} replayed, ${failed} remaining`);
    return { replayed, failed };
  });
}

function _getDueEntries(userDataPath) {
  return queueManager.list(userDataPath).filter(isEntryDue);
}

// ── QueueSyncEngine — event-driven state machine ────────────────────
//
// States:  IDLE → WAITING → REPLAYING → IDLE → ...
//
// IDLE        — queue is empty, waiting for QUEUE_CHANGED event
// WAITING     — backend is unreachable, will retry health check periodically
// REPLAYING   — actively replaying entries
//
// Transitions:
//   IDLE       + QUEUE_CHANGED    → WAITING
//   WAITING    + backend ready    → REPLAYING
//   WAITING    + backend down     → WAITING (stay, check later)
//   REPLAYING  + queue empty      → IDLE
//   REPLAYING  + backend down     → WAITING
//   REPLAYING  + more entries     → REPLAYING (continue)

const SyncState = { IDLE: 'IDLE', WAITING: 'WAITING', REPLAYING: 'REPLAYING' };

class QueueSyncEngine extends EventEmitter {
  constructor(userDataPath, backendUrl) {
    super();
    this.userDataPath = userDataPath;
    this.backendUrl = backendUrl;
    this.state = SyncState.IDLE;
    this._timer = null;
    this._stopped = false;

    // Listen for queue changes
    this._unsubChange = queueManager.onChange(() => this.notify());
  }

  // ── public API ───────────────────────────────────────────────

  /** Start the sync engine (called once at app init) */
  start() {
    if (this._stopped) return;
    console.log(`[sync] Engine started (state: ${this.state})`);
    // If there are pending entries, transition immediately
    if (queueManager.size(this.userDataPath) > 0) {
      this._transition(SyncState.WAITING);
    }
  }

  /** Stop the engine (cleanup) */
  stop() {
    this._stopped = true;
    if (this._timer) clearTimeout(this._timer);
    if (this._unsubChange) this._unsubChange();
    console.log('[sync] Engine stopped');
  }

  /** Notify the engine that the queue changed */
  notify() {
    if (this._stopped) return;
    if (this.state === SyncState.IDLE) {
      this._transition(SyncState.WAITING);
    }
    // In WAITING or REPLAYING: the cycle will naturally continue
  }

  // ── state machine ────────────────────────────────────────────

  _transition(newState) {
    if (this._stopped) return;
    const prev = this.state;
    this.state = newState;
    this.emit('state-changed', newState, prev);
    this._runState();
  }

  async _runState() {
    if (this._stopped) return;

    switch (this.state) {
      case SyncState.IDLE:
        // Do nothing — waiting for notify()
        break;

      case SyncState.WAITING:
        await this._waitForBackend();
        break;

      case SyncState.REPLAYING:
        await this._replayAll();
        break;
    }
  }

  async _waitForBackend() {
    if (this._stopped) return;

    const ready = await isBackendReady(this.backendUrl);
    if (this._stopped) return;

    if (ready) {
      console.log('[sync] Backend ready, starting replay');
      this._transition(SyncState.REPLAYING);
    } else {
      const remaining = queueManager.size(this.userDataPath);
      if (remaining === 0) {
        // Queue is empty, go idle
        this._transition(SyncState.IDLE);
      } else {
        // Schedule another health check
        this._scheduleTimer(() => this._transition(SyncState.WAITING), BACKEND_HEALTH_INTERVAL);
      }
    }
  }

  async _replayAll() {
    if (this._stopped) return;

    const entries = _getDueEntries(this.userDataPath);
    if (entries.length === 0) {
      console.log('[sync] Queue empty, going idle');
      this._transition(SyncState.IDLE);
      return;
    }

    // Replay one entry at a time
    for (const entry of entries) {
      if (this._stopped) return;

      // Check backend health before each entry
      const ready = await isBackendReady(this.backendUrl);
      if (this._stopped) return;

      if (!ready) {
        console.log('[sync] Backend went down during replay, waiting');
        this._transition(SyncState.WAITING);
        return;
      }

      await replayEntry(this.userDataPath, this.backendUrl, entry);
    }

    // Check if more entries were enqueued during replay
    const remaining = queueManager.size(this.userDataPath);
    if (remaining > 0) {
      console.log(`[sync] ${remaining} entries remaining, continuing`);
      this._scheduleTimer(() => this._transition(SyncState.REPLAYING), 500);
    } else {
      console.log('[sync] All entries replayed, going idle');
      this._transition(SyncState.IDLE);
    }
  }

  _scheduleTimer(fn, ms) {
    if (this._timer) clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._timer = null;
      if (!this._stopped) fn();
    }, ms);
  }
}

// ── legacy compat ───────────────────────────────────────────────────

function startReplayWithRetry(userDataPath, backendUrl) {
  const engine = new QueueSyncEngine(userDataPath, backendUrl);
  engine.start();
  return () => engine.stop();
}

module.exports = {
  startReplay,
  startReplayWithRetry,
  replayEntry,
  isBackendReady,
  QueueSyncEngine,
};
