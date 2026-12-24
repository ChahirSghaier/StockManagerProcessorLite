# SMP Lite — Offline Mode

## How Offline Works

SMP Lite is designed for environments with intermittent connectivity. When the backend is unreachable, the app continues to function — all write operations (stock movements, transfers, counts) are queued locally and replayed when connectivity is restored.

## Queue Architecture

- **Queue storage**: JSONL files in `%APPDATA%/SMP Lite/queue/`, one file per day.
- **Queue Manager** (`queue-manager.cjs`): EventEmitter-based, handles enqueue, archive, purge, and metrics.
- **Replay Engine** (`replay-engine.cjs`): State machine (IDLE → WAITING → REPLAYING) that replays entries sequentially.
- **Poison messages**: Entries that fail with 4xx client errors are moved to `queue/archive/`.
- **TTL**: Entries older than 30 days are automatically purged at startup.

## Sync Status

A sync status badge appears on stock pages:
- **Green**: All entries synced, backend reachable.
- **Orange (N)**: N entries pending replay.
- **Red**: Backend is offline or unreachable.

## Admin Queue Page

Navigate to **Admin > Queue** to:
- View all pending, retrying, and archived entries.
- Retry individual entries.
- Discard individual entries.
- Flush the entire queue.

## Admin Offline Sync Settings

Navigate to **Admin > Offline Sync Settings** to configure:
- **Replay interval** (1–60s): How long to wait between replay attempts.
- **Max retries** (0–100): Maximum retries before an entry is archived as poison.
- **Auto-retry**: Enable/disable automatic replay when connectivity returns.
- **Archive retention** (1–365 days): Retention period for archived entries.
- **Purge Archives Now**: Manually trigger archive cleanup.

## What Happens During Replay

1. Engine checks backend health via `GET /api/health`.
2. If healthy, it replays the oldest pending entry.
3. On success, the entry is removed from the queue.
4. On 4xx error, the entry is moved to archive (poison).
5. On network error, retry count increments; after max retries, the entry is archived.

## Limitations

- Replay is sequential (one entry at a time).
- No conflict resolution — last write wins.
- Queue is stored locally in the user data directory.
