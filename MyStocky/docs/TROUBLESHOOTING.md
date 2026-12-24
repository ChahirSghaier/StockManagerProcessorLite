# SMP Lite — Troubleshooting

## App Won't Start

1. Check that the Java backend is running on port 8080.
2. Check the Electron logs:
   - Navigate to **Admin > Diagnostic** and find the log path.
   - Or open `%APPDATA%/SMP Lite/logs/` directly.
3. Restart the app.

## Backend Not Reachable

- Check if the Spring Boot backend process is running.
- Verify the port (default 8080) is not blocked.
- The sync status badge on stock pages shows red when offline.
- Navigate to **Admin > Health** to check backend status.

## Offline Queue Not Syncing

1. Go to **Admin > Queue** to view pending entries.
2. Check the **Admin > Offline Sync Settings** page:
   - Ensure **Auto-retry** is enabled.
   - Verify **Replay interval** is reasonable (3–10 seconds).
3. Try manual retry on individual entries.
4. If entries are stuck with high retry counts, they may be poison — check the **Poisoned** count in Admin > Queue.

## Data Appears Inconsistent

1. Create a backup first: **Admin > Backup & Restore > Create Backup Now**.
2. Run a stock consistency check on **Admin > Stock Consistency**.
3. Check the sync queue for pending entries that may not have been replayed.

## Backup Fails

- Ensure there is sufficient disk space.
- Check that the backend is running (backup stops it gracefully).
- Verify write permissions to the backup directory (`%APPDATA%/SMP Lite/backups/`).
- Check the Electron logs for specific error messages.

## Restore Fails

- Ensure the backup directory contains valid database files.
- Verify the backend is running (restore stops it gracefully).
- Check disk space.

## Diagnostic Information

To gather diagnostic information for support:

1. Go to **Admin > Diagnostic**.
2. Click **Refresh** to get the latest data.
3. The page shows:
   - App, Electron, Node.js, and Chrome versions
   - OS, architecture, hostname, uptime
   - RAM total, free, usage percentage
   - Backend port and ready status
   - Queue metrics (pending, retrying, poisoned, archived)
   - Database files and backup count
   - Electron log size and path
   - User data path

## Log Files

- **Electron logs**: `%APPDATA%/SMP Lite/logs/`
- **Queue data**: `%APPDATA%/SMP Lite/queue/`
- **Backups**: `%APPDATA%/SMP Lite/backups/`

## Getting Help

When reporting an issue, include:
1. Output from the **Diagnostic** page.
2. Recent Electron log entries.
3. Steps to reproduce the issue.
4. Screenshots if applicable.
