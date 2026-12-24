const fs = require('fs');
const path = require('path');

const pomPath = path.join(__dirname, '..', '..', 'MyStocky_backend', 'pom.xml');
const pkgPath = path.join(__dirname, '..', 'package.json');
const lockPath = path.join(__dirname, '..', 'package-lock.json');
const appVersionPath = path.join(__dirname, '..', 'src', 'app', 'core', 'config', 'version.ts');

if (!fs.existsSync(pomPath)) {
  console.error('pom.xml introuvable:', pomPath);
  process.exit(1);
}

const pomXml = fs.readFileSync(pomPath, 'utf-8');
const match = pomXml.match(/<artifactId>MyStocky<\/artifactId>\s*<version>\s*([^<]+?)\s*<\/version>/);
if (!match) {
  console.error('Version introuvable dans pom.xml');
  process.exit(1);
}

const pomVersion = match[1].trim();
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
let changed = false;

if (pkg.version !== pomVersion) {
  pkg.version = pomVersion;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');
  changed = true;
  console.log(`Version synchronisee: package.json -> ${pomVersion}`);
}

if (fs.existsSync(lockPath)) {
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf-8'));
  let lockChanged = false;

  if (lock.version !== pomVersion) {
    lock.version = pomVersion;
    lockChanged = true;
  }

  if (lock.packages && lock.packages[''] && lock.packages[''].version !== pomVersion) {
    lock.packages[''].version = pomVersion;
    lockChanged = true;
  }

  if (lockChanged) {
    fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n', 'utf-8');
    changed = true;
    console.log(`Version synchronisee: package-lock.json -> ${pomVersion}`);
  }
}

if (fs.existsSync(appVersionPath)) {
  const source = fs.readFileSync(appVersionPath, 'utf-8');
  const updated = source.replace(
    /export const APP_VERSION = ['"][^'"]+['"];/,
    `export const APP_VERSION = '${pomVersion}';`,
  );
  if (updated === source && !source.includes(`export const APP_VERSION = '${pomVersion}';`)) {
    console.error('APP_VERSION declaration not found in:', appVersionPath);
    process.exit(1);
  }
  if (updated !== source) {
    fs.writeFileSync(appVersionPath, updated, 'utf-8');
    changed = true;
    console.log(`Version synchronisee: APP_VERSION -> ${pomVersion}`);
  }
}

if (!changed) {
  console.log(`Version deja synchronisee: ${pomVersion}`);
}
