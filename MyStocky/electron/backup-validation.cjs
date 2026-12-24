'use strict';

const fs = require('fs');
const path = require('path');

function resolveBackupDirectory(requestedPath, backupRoot, fileSystem = fs) {
  if (typeof requestedPath !== 'string' || requestedPath.trim().length === 0) {
    throw new Error('Backup directory is required');
  }

  const root = path.resolve(backupRoot);
  const requested = path.resolve(requestedPath);
  const requestedStat = fileSystem.lstatSync(requested);
  if (requestedStat.isSymbolicLink() || !requestedStat.isDirectory()) {
    throw new Error('Backup path must be a regular backup directory');
  }

  const realRoot = fileSystem.realpathSync(root);
  const realRequested = fileSystem.realpathSync(requested);
  const relative = path.relative(realRoot, realRequested);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error('Backup directory must be inside the application backup folder');
  }
  if (relative.includes(path.sep)) {
    throw new Error('Backup directory must be a direct child of the application backup folder');
  }
  if (!path.basename(realRequested).startsWith('SMP_Backup_')) {
    throw new Error('Selected directory is not an application backup');
  }

  return realRequested;
}

function resolveBackupFiles(backupDirectory, expectedNames, isValidSqliteHeader, fileSystem = fs) {
  if (!Array.isArray(expectedNames) || expectedNames.length === 0) {
    throw new Error('No database files are available to restore');
  }

  return expectedNames.map((name) => {
    if (typeof name !== 'string' || path.basename(name) !== name || name === '.' || name === '..') {
      throw new Error('Database file name is invalid');
    }

    const candidate = path.join(backupDirectory, name);
    const stat = fileSystem.lstatSync(candidate);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error(`Backup database ${name} must be a regular file`);
    }

    const lowerName = name.toLowerCase();
    const isSqlite = lowerName.endsWith('.db') && !lowerName.endsWith('.mv.db') && !lowerName.endsWith('.h2.db');
    if (isSqlite && !isValidSqliteHeader(candidate)) {
      throw new Error(`Backup database ${name} is not a valid SQLite file`);
    }

    return { name, path: candidate };
  });
}

module.exports = { resolveBackupDirectory, resolveBackupFiles };
