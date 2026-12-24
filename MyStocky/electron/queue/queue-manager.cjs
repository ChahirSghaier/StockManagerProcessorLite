const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');

// Backoff schedule (in ms): 30s, 2min, 5min, 15min, 30min
const BACKOFF_DELAYS = [30_000, 120_000, 300_000, 900_000, 1_800_000];
const LEGACY_FILE = 'invoice-queue.jsonl';
const MAX_RETRIES = 10;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days TTL
let _migrated = false;

const emitter = new EventEmitter();
emitter.setMaxListeners(50);

// ── helpers ──────────────────────────────────────────────────────────

function getNextRetryDelayMs(retries) {
  if (retries <= 0) return 0;
  const idx = Math.min(retries - 1, BACKOFF_DELAYS.length - 1);
  return BACKOFF_DELAYS[idx];
}

function queueDir(userDataPath) {
  return path.join(userDataPath, 'queue');
}

function archiveDir(userDataPath) {
  return path.join(queueDir(userDataPath), 'archive');
}

function dayFilePath(userDataPath, dateStr) {
  return path.join(queueDir(userDataPath), dateStr + '.jsonl');
}

function archiveDayFilePath(userDataPath, dateStr) {
  return path.join(archiveDir(userDataPath), dateStr + '.jsonl');
}

function _ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function _dayDates(dir) {
  if (!fs.existsSync(dir)) return [];
  const names = fs.readdirSync(dir);
  return names
    .filter((n) => n.endsWith('.jsonl') && n !== LEGACY_FILE)
    .map((n) => n.replace(/\.jsonl$/, ''))
    .sort();
}

function _readFileLines(fp) {
  if (!fs.existsSync(fp)) return [];
  const content = fs.readFileSync(fp, 'utf-8').trim();
  if (!content) return [];
  return content.split('\n').filter(Boolean).map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean);
}

function _writeFileLines(fp, entries) {
  const lines = entries.map((e) => JSON.stringify(e)).join('\n');
  fs.writeFileSync(fp, lines + (lines ? '\n' : ''), 'utf-8');
}

function _entryDateStr(entry) {
  return (entry.timestamp || new Date().toISOString()).slice(0, 10);
}

function _entryAgeMs(entry) {
  return Date.now() - new Date(entry.timestamp || Date.now()).getTime();
}

function _entryIsPoison(entry) {
  // An entry is "poison" if it received a 4xx client error (will never succeed on retry)
  return entry.lastError && /^HTTP [45]0\d/.test(entry.lastError);
}

function _migrateLegacyFile(userDataPath) {
  if (_migrated) return;
  const dir = queueDir(userDataPath);
  const legacyFp = path.join(dir, LEGACY_FILE);
  if (!fs.existsSync(legacyFp)) { _migrated = true; return; }
  _ensureDir(dir);
  const content = fs.readFileSync(legacyFp, 'utf-8').trim();
  if (content) {
    const lines = content.split('\n').filter(Boolean);
    const byDay = {};
    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        if (!entry) continue;
        const date = _entryDateStr(entry);
        if (!byDay[date]) byDay[date] = [];
        byDay[date].push(entry);
      } catch { /* skip corrupt line */ }
    }
    for (const [date, entries] of Object.entries(byDay)) {
      _writeFileLines(dayFilePath(userDataPath, date), entries);
    }
  }
  fs.unlinkSync(legacyFp);
  _migrated = true;
  console.log(`[queue] Migrated legacy file to per-day JSONL (${Object.keys(byDay).length} day(s))`);
}

// ── core API ─────────────────────────────────────────────────────────

function enqueue(userDataPath, payload) {
  _ensureDir(queueDir(userDataPath));
  const entry = {
    id: crypto.randomUUID(),
    method: payload.method,
    path: payload.path,
    headers: payload.headers || {},
    body: payload.body || null,
    idempotencyKey: payload.idempotencyKey || null,
    timestamp: new Date().toISOString(),
    retries: 0,
    lastError: null,
    nextRetryAt: null,
  };
  const date = _entryDateStr(entry);
  const fp = dayFilePath(userDataPath, date);
  fs.appendFileSync(fp, JSON.stringify(entry) + '\n', 'utf-8');
  emitter.emit('change', 'enqueue', entry.id);
  return entry.id;
}

function _findEntryDay(userDataPath, entryId) {
  const dates = _dayDates(queueDir(userDataPath));
  for (const date of dates) {
    const entries = _readFileLines(dayFilePath(userDataPath, date));
    if (entries.some((e) => e.id === entryId)) return { date, entries };
  }
  return null;
}

function _removeFromDayFile(userDataPath, date, entryId) {
  const fp = dayFilePath(userDataPath, date);
  const entries = _readFileLines(fp);
  const filtered = entries.filter((e) => e.id !== entryId);
  if (filtered.length < entries.length) {
    _writeFileLines(fp, filtered);
    return true;
  }
  return false;
}

function remove(userDataPath, entryId) {
  const found = _findEntryDay(userDataPath, entryId);
  if (!found) return false;
  const ok = _removeFromDayFile(userDataPath, found.date, entryId);
  if (ok) emitter.emit('change', 'remove', entryId);
  return ok;
}

function list(userDataPath) {
  _migrateLegacyFile(userDataPath);
  return _listAll(userDataPath, queueDir(userDataPath));
}

function _listAll(userDataPath, dir) {
  const dates = _dayDates(dir);
  const all = [];
  for (const date of dates) {
    const fp = path.join(dir, date + '.jsonl');
    const entries = _readFileLines(fp);
    all.push(...entries);
  }
  all.sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
  return all;
}

function listDay(userDataPath, dateStr) {
  _migrateLegacyFile(userDataPath);
  return _readFileLines(dayFilePath(userDataPath, dateStr));
}

function dayDates(userDataPath) {
  _migrateLegacyFile(userDataPath);
  return _dayDates(queueDir(userDataPath));
}

function size(userDataPath) {
  _migrateLegacyFile(userDataPath);
  return _countLinesInDir(queueDir(userDataPath));
}

function _countLinesInDir(dir) {
  if (!fs.existsSync(dir)) return 0;
  const names = fs.readdirSync(dir);
  let total = 0;
  for (const name of names) {
    if (!name.endsWith('.jsonl') || name === LEGACY_FILE) continue;
    const fp = path.join(dir, name);
    if (!fs.existsSync(fp)) continue;
    const content = fs.readFileSync(fp, 'utf-8').trim();
    if (!content) continue;
    total += content.split('\n').filter(Boolean).length;
  }
  return total;
}

function incrementRetry(userDataPath, entryId, errorMessage) {
  const found = _findEntryDay(userDataPath, entryId);
  if (!found) return null;
  const idx = found.entries.findIndex((e) => e.id === entryId);
  if (idx === -1) return null;
  found.entries[idx].retries = (found.entries[idx].retries || 0) + 1;
  found.entries[idx].lastError = errorMessage || null;
  found.entries[idx].lastRetryAt = new Date().toISOString();
  const delayMs = getNextRetryDelayMs(found.entries[idx].retries);
  found.entries[idx].nextRetryAt = delayMs > 0
    ? new Date(Date.now() + delayMs).toISOString()
    : null;
  _writeFileLines(dayFilePath(userDataPath, found.date), found.entries);
  return found.entries[idx];
}

function clear(userDataPath) {
  const dir = queueDir(userDataPath);
  if (!fs.existsSync(dir)) return;
  const names = fs.readdirSync(dir);
  for (const name of names) {
    if (name.endsWith('.jsonl')) {
      fs.unlinkSync(path.join(dir, name));
    }
  }
  emitter.emit('change', 'clear');
}

// ── archive API ──────────────────────────────────────────────────────

function archiveEntry(userDataPath, entryId) {
  const found = _findEntryDay(userDataPath, entryId);
  if (!found) return false;
  const idx = found.entries.findIndex((e) => e.id === entryId);
  if (idx === -1) return false;
  const [entry] = found.entries.splice(idx, 1);
  entry.archivedAt = new Date().toISOString();

  // Write to archive
  _ensureDir(archiveDir(userDataPath));
  const archiveDate = _entryDateStr(entry);
  const archiveFp = archiveDayFilePath(userDataPath, archiveDate);
  fs.appendFileSync(archiveFp, JSON.stringify(entry) + '\n', 'utf-8');

  // Remove from active queue
  _writeFileLines(dayFilePath(userDataPath, found.date), found.entries);
  emitter.emit('change', 'archive', entryId);
  return true;
}

function listArchived(userDataPath) {
  return _listAll(userDataPath, archiveDir(userDataPath));
}

function purgeStale(userDataPath, maxAgeMs) {
  maxAgeMs = maxAgeMs !== undefined ? maxAgeMs : MAX_AGE_MS;
  _migrateLegacyFile(userDataPath);
  const dir = queueDir(userDataPath);
  const dates = _dayDates(dir);
  let purged = 0;
  for (const date of dates) {
    const fp = dayFilePath(userDataPath, date);
    const entries = _readFileLines(fp);
    const fresh = [];
    for (const entry of entries) {
      if (_entryAgeMs(entry) >= maxAgeMs) {
        // Archive stale entry
        _ensureDir(archiveDir(userDataPath));
        entry.archivedAt = new Date().toISOString();
        entry.purgeReason = 'ttl';
        const archiveFp = archiveDayFilePath(userDataPath, _entryDateStr(entry));
        fs.appendFileSync(archiveFp, JSON.stringify(entry) + '\n', 'utf-8');
        purged++;
      } else {
        fresh.push(entry);
      }
    }
    if (fresh.length < entries.length) {
      _writeFileLines(fp, fresh);
    }
  }
  if (purged > 0) {
    console.log(`[queue] Purged ${purged} stale entries (≥${Math.round(maxAgeMs / 86400000)}d)`);
    emitter.emit('change', 'purge', purged);
  }
  return purged;
}

// ── metrics ──────────────────────────────────────────────────────────

function metrics(userDataPath) {
  _migrateLegacyFile(userDataPath);
  const all = list(userDataPath);
  const now = Date.now();
  let pending = 0, retrying = 0, poisoned = 0, totalRetries = 0, oldestTimestamp = null;
  let lastSuccess = null, lastFailure = null;
  for (const e of all) {
    const retries = e.retries || 0;
    totalRetries += retries;
    if (_entryIsPoison(e)) { poisoned++; }
    else if (retries > 0) { retrying++; }
    else { pending++; }
    if (!oldestTimestamp || (e.timestamp && e.timestamp < oldestTimestamp)) {
      oldestTimestamp = e.timestamp;
    }
    if (e.lastRetryAt) {
      if (e.lastError && (!lastFailure || e.lastRetryAt > lastFailure)) lastFailure = e.lastRetryAt;
      if (!e.lastError && (!lastSuccess || e.lastRetryAt > lastSuccess)) lastSuccess = e.lastRetryAt;
    }
  }
  const avgRetryCount = all.length > 0 ? Math.round((totalRetries / all.length) * 10) / 10 : 0;
  const oldestAgeSec = oldestTimestamp ? Math.floor((now - new Date(oldestTimestamp).getTime()) / 1000) : 0;

  const nowDate = new Date();
  const todayStr = nowDate.toISOString().slice(0, 10);
  const entries = listDay(userDataPath, todayStr);
  const archiveCount = _countLinesInDir(archiveDir(userDataPath));

  return {
    total: all.length,
    pending,
    retrying,
    poisoned,
    archived: archiveCount,
    totalToday: entries.length,
    avgRetryCount,
    oldestAgeSec,
    lastSuccess,
    lastFailure,
  };
}

function getEntry(userDataPath, entryId) {
  const found = _findEntryDay(userDataPath, entryId);
  if (!found) return null;
  return found.entries.find((e) => e.id === entryId) || null;
}

// ── events ───────────────────────────────────────────────────────────

function onChange(callback) {
  emitter.on('change', callback);
  return () => emitter.off('change', callback);
}

module.exports = {
  enqueue, remove, list, listDay, dayDates, size,
  incrementRetry, clear, metrics, getEntry,
  archiveEntry, listArchived, purgeStale,
  onChange, emitter,
  queueDir, archiveDir, ensureQueueDir: (up) => _ensureDir(queueDir(up)),
  MAX_RETRIES, MAX_AGE_MS,
};
