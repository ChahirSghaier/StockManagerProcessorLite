# SMP Lite — Backup & Restore

## Overview

SMP Lite supports backing up and restoring the SQLite/H2 database used by the Spring Boot backend. Backups include all database files (`.db`, `.mv.db`, `.sqlite.db`, `.h2.db`).

## Creating a Backup

1. Navigate to **Admin > Backup & Restore**.
2. Click **Create Backup Now**.
3. The backend is gracefully stopped, database files are copied, and the backend is restarted.
4. A success message shows the backup file names.

Backups are stored in versioned directories:
`%APPDATA%/SMP Lite/backups/SMP_Backup_YYYY-MM-DD_HHmm/`

## Listing Backups

The backup page lists all available backups with:
- Date and time of backup
- Number of files
- File names, sizes, and modification dates

## Restoring a Backup

1. Navigate to **Admin > Backup & Restore**.
2. Find the backup you want to restore.
3. Click **Restore** next to the backup.
4. Confirm the action — this replaces the current database.
5. The backend is stopped, files are restored, and the backend is restarted.
6. The page reloads automatically.

**Warning**: Restore replaces the current database. This cannot be undone. Create a backup before restoring if you need to preserve the current state.

## Opening the Backup Folder

Click **Open Backup Folder** to open the backups directory in your file explorer.

## Import from External File

Click **Import Backup** to select a `.zip` or `.tar.gz` backup file from outside the default backup directory.

## Export to External File

Click **Export Backup** to save a backup as a `.zip` file to a location of your choice.

## Best Practices

- Create a backup before any major operation (upgrade, data migration, cleanup).
- Create regular backups (daily or weekly depending on usage volume).
- Keep backups for at least 30 days.
- Test restore on a non-production system periodically.
- Use the Diagnostic page to verify database file integrity.
