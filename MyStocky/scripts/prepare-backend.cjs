const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const backendTarget = path.resolve(root, '..', 'MyStocky_backend', 'target');
const resourcesDir = path.join(root, 'resources');
const destination = path.join(resourcesDir, 'backend.jar');
const dbSource = path.join(resourcesDir, 'smplite.db');
const minJarBytes = 10 * 1024 * 1024;

function formatSize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

console.log('>>> Preparing backend bundle');

if (!fs.existsSync(backendTarget)) {
  console.error(`Backend target directory missing: ${backendTarget}`);
  process.exit(1);
}

const jars = fs.readdirSync(backendTarget)
  .filter((name) => name.endsWith('.jar'))
  .filter((name) => !name.endsWith('-sources.jar'))
  .filter((name) => !name.endsWith('-javadoc.jar'))
  .filter((name) => !name.includes('dependency-reduced'))
  .filter((name) => !name.startsWith('original-'))
  .map((name) => {
    const filePath = path.join(backendTarget, name);
    return { name, filePath, stat: fs.statSync(filePath) };
  })
  .filter((entry) => entry.stat.isFile())
  .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);

if (!jars.length) {
  console.error(`No runnable backend JAR found in ${backendTarget}`);
  process.exit(1);
}

const jar = jars[0];
if (jar.stat.size < minJarBytes) {
  console.error(`Backend JAR looks too small: ${jar.name} (${formatSize(jar.stat.size)})`);
  process.exit(1);
}

fs.mkdirSync(resourcesDir, { recursive: true });
fs.copyFileSync(jar.filePath, destination);

const copied = fs.statSync(destination);
if (copied.size !== jar.stat.size) {
  console.error('Backend JAR copy size mismatch.');
  process.exit(1);
}

console.log(`Copied ${jar.name} -> resources/backend.jar (${formatSize(copied.size)})`);

// Verify bundled database
if (!fs.existsSync(dbSource)) {
  console.error(`Packaged database missing: ${dbSource}`);
  process.exit(1);
}
const dbStat = fs.statSync(dbSource);
console.log(`Database: smplite.db (${formatSize(dbStat.size)})`);

console.log('<<< Backend bundle ready');
