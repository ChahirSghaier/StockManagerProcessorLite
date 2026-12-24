const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const yauzl = require('yauzl');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const releaseDir = path.join(root, 'release');
const productName = pkg.build?.productName || pkg.productName || pkg.name;
const installer = path.join(releaseDir, `SMPL-Setup-${pkg.version}.exe`);
const blockmap = `${installer}.blockmap`;
const unpackedDir = path.join(releaseDir, 'win-unpacked');
const unpackedExe = path.join(unpackedDir, `${productName}.exe`);
const unpackedBackend = path.join(unpackedDir, 'resources', 'backend.jar');
const unpackedJava = path.join(unpackedDir, 'resources', 'jre', 'bin', 'java.exe');
const unpackedPrivacyPolicy = path.join(unpackedDir, 'resources', 'privacy-policy.txt');
const builtPrivacyPolicy = path.join(root, 'build', 'privacy-policy.txt');
const frontendPrivacyPolicy = path.join(root, 'dist', 'my-stocky', 'browser', 'assets', 'legal', 'privacy-policy.txt');
const effectiveConfig = fs.existsSync(path.join(releaseDir, 'builder-effective-config.yaml'))
  ? path.join(releaseDir, 'builder-effective-config.yaml')
  : path.join(releaseDir, 'builder-debug.yml');
const errors = [];

function formatSize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function mustExist(filePath, label) {
  if (!fs.existsSync(filePath)) {
    errors.push(`${label} missing: ${filePath}`);
    return null;
  }
  return fs.statSync(filePath);
}

function sha256(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function readJarManifest(jarPath) {
  return new Promise((resolve, reject) => {
    yauzl.open(jarPath, { lazyEntries: true }, (openError, zipFile) => {
      if (openError) {
        reject(openError);
        return;
      }
      zipFile.readEntry();
      zipFile.on('entry', (entry) => {
        if (entry.fileName !== 'META-INF/MANIFEST.MF') {
          zipFile.readEntry();
          return;
        }
        zipFile.openReadStream(entry, (streamError, stream) => {
          if (streamError) {
            reject(streamError);
            return;
          }
          const chunks = [];
          stream.on('data', (chunk) => chunks.push(chunk));
          stream.on('error', reject);
          stream.on('end', () => {
            zipFile.close();
            resolve(Buffer.concat(chunks).toString('utf8'));
          });
        });
      });
      zipFile.on('end', () => reject(new Error('JAR manifest missing')));
      zipFile.on('error', reject);
    });
  });
}

async function main() {
console.log('>>> SMP Lite release postcheck');

const installerStat = mustExist(installer, 'installer');
mustExist(blockmap, 'installer blockmap');
mustExist(unpackedExe, 'unpacked application executable');
mustExist(unpackedBackend, 'bundled backend.jar');
mustExist(unpackedJava, 'bundled java.exe');
mustExist(unpackedPrivacyPolicy, 'bundled shared privacy policy');
mustExist(frontendPrivacyPolicy, 'frontend shared privacy policy asset');
mustExist(effectiveConfig, 'electron-builder effective config');

if (installerStat && installerStat.size < 100 * 1024 * 1024) {
  errors.push(`installer looks too small: ${formatSize(installerStat.size)}`);
}

if (errors.length) {
  errors.forEach((msg) => console.error(`ERROR: ${msg}`));
  console.error('<<< Release postcheck failed');
  process.exit(1);
}

const policyRevision = (filePath) => fs.readFileSync(filePath, 'utf8').match(/^POLICY_REVISION:\s*([A-Za-z0-9._-]+)\s*$/m)?.[1];
const sourcePolicyRevision = policyRevision(builtPrivacyPolicy);
if (!sourcePolicyRevision
  || policyRevision(unpackedPrivacyPolicy) !== sourcePolicyRevision
  || policyRevision(frontendPrivacyPolicy) !== sourcePolicyRevision
  || fs.readFileSync(unpackedPrivacyPolicy, 'utf8') !== fs.readFileSync(builtPrivacyPolicy, 'utf8')
  || fs.readFileSync(frontendPrivacyPolicy, 'utf8') !== fs.readFileSync(builtPrivacyPolicy, 'utf8')) {
  errors.push('NSIS resource, frontend asset, and source privacy policy do not match.');
}

if (errors.length) {
  errors.forEach((msg) => console.error(`ERROR: ${msg}`));
  console.error('<<< Release postcheck failed');
  process.exit(1);
}

const sourceBackend = path.resolve(root, '..', 'MyStocky_backend', 'target', `MyStocky-${pkg.version}.jar`);
mustExist(sourceBackend, 'versioned backend build artifact');
if (fs.existsSync(sourceBackend) && fs.existsSync(unpackedBackend)) {
  const expectedHash = sha256(path.join(root, 'resources', 'backend.jar'));
  if (sha256(sourceBackend) !== expectedHash || sha256(unpackedBackend) !== expectedHash) {
    errors.push('Bundled backend does not match the tested backend build artifact.');
  }
  const manifest = await readJarManifest(unpackedBackend);
  const implementationVersion = manifest.match(/^Implementation-Version:\s*(.+)$/m)?.[1]?.trim();
  if (implementationVersion !== pkg.version) {
    errors.push(`Backend manifest version mismatch: expected ${pkg.version}, got ${implementationVersion || '<missing>'}.`);
  }
}

if (errors.length) {
  errors.forEach((msg) => console.error(`ERROR: ${msg}`));
  console.error('<<< Release postcheck failed');
  process.exit(1);
}

console.log(`Installer: ${path.relative(root, installer)} (${formatSize(installerStat.size)})`);
console.log(`SHA256: ${sha256(installer)}`);
console.log(`Bundled runtime: backend ${pkg.version} + jre/bin/java.exe`);
console.log('<<< Release postcheck OK');
}

main().catch((error) => {
  console.error(`ERROR: Could not validate packaged backend manifest: ${error.message}`);
  process.exit(1);
});
