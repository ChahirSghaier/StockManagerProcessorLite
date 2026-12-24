const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const backendRoot = path.resolve(root, '..', 'MyStocky_backend');
const errors = [];
const warnings = [];

function rel(filePath) {
  return path.relative(root, filePath).replace(/\\/g, '/');
}

function mustExist(filePath, label) {
  if (!fs.existsSync(filePath)) {
    errors.push(`${label} missing: ${filePath}`);
  }
}

function readJson(filePath, label) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`${label} is not valid JSON: ${err.message}`);
    return null;
  }
}

function hasExtraResource(build, target) {
  return Array.isArray(build?.extraResources)
    && build.extraResources.some((entry) => entry && String(entry.to || '').replace(/\\/g, '/') === target);
}

console.log('>>> SMP Lite packaging preflight');

if (process.platform !== 'win32') {
  errors.push('desktop:pack targets the Windows NSIS installer and must run on Windows.');
}

[
  [path.join(root, 'package.json'), 'package.json'],
  [path.join(root, 'package-lock.json'), 'package-lock.json'],
  [path.join(root, 'angular.json'), 'angular.json'],
  [path.join(root, 'electron', 'main.cjs'), 'electron main process'],
  [path.join(root, 'electron', 'preload.cjs'), 'electron preload'],
  [path.join(root, 'build', 'icon.ico'), 'installer icon'],
  [path.join(root, 'build', 'installer.nsh'), 'NSIS include'],
  [path.join(root, 'build', 'privacy-policy.txt'), 'shared privacy policy'],
  [path.join(root, 'build', 'installer-sidebar.bmp'), 'NSIS sidebar'],
  [path.join(root, 'resources', 'smplite.db'), 'packaged SQLite database seed'],
  [path.join(backendRoot, 'pom.xml'), 'backend pom.xml'],
  [path.join(backendRoot, 'mvnw.cmd'), 'backend Maven wrapper'],
  [path.join(root, 'node_modules', '.bin', 'ng.cmd'), 'Angular CLI binary'],
  [path.join(root, 'node_modules', '.bin', 'electron-builder.cmd'), 'electron-builder binary'],
].forEach(([filePath, label]) => mustExist(filePath, label));

const pkg = readJson(path.join(root, 'package.json'), 'package.json');
if (pkg) {
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(String(pkg.version || ''))) {
    errors.push(`package.json version is not a release semver: ${pkg.version || '<empty>'}`);
  }

  const privacyPolicyPath = path.join(root, 'build', 'privacy-policy.txt');
  if (fs.existsSync(privacyPolicyPath)) {
    const policyText = fs.readFileSync(privacyPolicyPath, 'utf8');
    if (!/^POLICY_REVISION:\s*[A-Za-z0-9._-]+\s*$/m.test(policyText)) {
      errors.push('Shared privacy policy must declare a POLICY_REVISION.');
    }
    for (const language of ['FR', 'EN', 'AR']) {
      if (!new RegExp(`^=== ${language} ===$`, 'm').test(policyText)) {
        errors.push(`Shared privacy policy is missing its ${language} section.`);
      }
    }
  }
  if (pkg.main !== 'electron/main.cjs') {
    warnings.push(`Unexpected Electron entry point: ${pkg.main || '<empty>'}`);
  }
  if (!pkg.build?.appId) errors.push('build.appId is required for stable Windows upgrades.');
  if (!pkg.build?.productName) errors.push('build.productName is required.');
  if (pkg.build?.nsis?.include !== 'build/installer.nsh') {
    errors.push('build.nsis.include must point to build/installer.nsh.');
  }
  if (Object.prototype.hasOwnProperty.call(pkg.build?.nsis || {}, 'license')) {
    errors.push('Commercial license pages must not be included in the NSIS installer.');
  }
  if (!hasExtraResource(pkg.build, 'privacy-policy.txt')) {
    errors.push('privacy-policy.txt must be bundled for the application privacy consent screen.');
  }
  const angularConfigPath = path.join(root, 'angular.json');
  const angularConfig = readJson(angularConfigPath, 'angular.json');
  const angularAssets = angularConfig?.projects?.MyStocky?.architect?.build?.options?.assets;
  if (!Array.isArray(angularAssets) || !angularAssets.some((asset) =>
    asset && typeof asset === 'object' && asset.input === 'build'
    && asset.glob === 'privacy-policy.txt' && asset.output === 'assets/legal')) {
    errors.push('Angular must copy the shared privacy policy from build/privacy-policy.txt into its assets.');
  }
  if (!String(pkg.build?.win?.artifactName || '').includes('${version}')) {
    errors.push('build.win.artifactName must include ${version}.');
  }
  if (!hasExtraResource(pkg.build, 'backend.jar')) {
    errors.push('backend.jar must be listed in build.extraResources.');
  }
  if (!hasExtraResource(pkg.build, 'jre')) {
    errors.push('jre must be listed in build.extraResources.');
  }
  if (pkg.build?.nsis?.deleteAppDataOnUninstall !== false) {
    warnings.push('deleteAppDataOnUninstall should remain false; custom uninstall page owns data deletion.');
  }
  if (pkg.build?.nsis?.createDesktopShortcut !== false || pkg.build?.nsis?.createStartMenuShortcut !== false) {
    warnings.push('Electron-builder shortcuts should stay false because installer.nsh creates selected shortcuts.');
  }
  if (String(pkg.scripts?.['desktop:pack'] || '').includes('pack:init-db')) {
    errors.push('desktop:pack must not regenerate or stamp the SQLite seed directly; MigrationRunner owns V1–V39.');
  }

  const pomPath = path.join(backendRoot, 'pom.xml');
  if (fs.existsSync(pomPath)) {
    const pom = fs.readFileSync(pomPath, 'utf8');
    const versionMatch = pom.match(/<artifactId>MyStocky<\/artifactId>\s*<version>\s*([^<]+?)\s*<\/version>/);
    if (!versionMatch || versionMatch[1].trim() !== pkg.version) {
      errors.push(`Backend POM version must match package.json (${pkg.version}).`);
    }
  }

  const appVersionPath = path.join(root, 'src', 'app', 'core', 'config', 'version.ts');
  if (fs.existsSync(appVersionPath)) {
    const appVersion = fs.readFileSync(appVersionPath, 'utf8').match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
    if (!appVersion || appVersion[1] !== pkg.version) {
      errors.push(`Frontend APP_VERSION must match package.json (${pkg.version}).`);
    }
  }

  const schemaVersionPath = path.join(
    backendRoot,
    'src',
    'main',
    'java',
    'ch',
    'sghaier',
    'mystocky',
    'services',
    'database',
    'DatabaseVersionService.java',
  );
  mustExist(schemaVersionPath, 'backend schema version source');
  if (fs.existsSync(schemaVersionPath)) {
    const schemaSource = fs.readFileSync(schemaVersionPath, 'utf8');
    const schemaVersion = schemaSource.match(/LATEST_SCHEMA_VERSION\s*=\s*(\d+)/);
    if (!schemaVersion || Number(schemaVersion[1]) !== 39) {
      errors.push('Backend schema source and migration runner must explicitly target V39.');
    }
  }

  const migrationSourcePath = path.join(
    backendRoot,
    'src', 'main', 'java', 'ch', 'sghaier', 'mystocky', 'services', 'database',
    'V39_ExactInvoiceCostSnapshotsMigration.java',
  );
  mustExist(migrationSourcePath, 'V39 schema normalization migration');
  if (fs.existsSync(migrationSourcePath)) {
    const migrationSource = fs.readFileSync(migrationSourcePath, 'utf8');
    for (const indexName of [
      'idx_product_units_unique',
      'idx_products_sku_unique',
      'idx_stock_locations_code',
      'idx_unit_conversion_rules_unique',
    ]) {
      if (!migrationSource.includes(indexName)) {
        errors.push(`V39 schema normalization is missing required unique index ${indexName}.`);
      }
    }
  }

  const initDbPath = path.join(root, 'scripts', 'init-db.ps1');
  mustExist(initDbPath, 'SQLite bootstrap generator');
  if (fs.existsSync(initDbPath)) {
    const initDbSource = fs.readFileSync(initDbPath, 'utf8');
    if (!initDbSource.includes('MigrationRunner applies V1')
      || !initDbSource.includes('Bootstrap version: 0')
      || /INSERT\s+INTO\s+database_version\s*\(\s*version/i.test(initDbSource)) {
      errors.push('SQLite bootstrap generator must leave the seed at V0 for MigrationRunner; it must not stamp V39.');
    }
  }
}

['fr', 'en', 'ar'].forEach((lang) => {
  const filePath = path.join(root, 'src', 'assets', 'i18n', `${lang}.json`);
  if (fs.existsSync(filePath)) {
    readJson(filePath, `i18n ${lang}`);
  }
});

const javaHome = process.env.JAVA_HOME;
if (!javaHome) {
  errors.push('JAVA_HOME is required so bundle-jre.ps1 can run jlink.');
} else {
  mustExist(path.join(javaHome, 'bin', 'jlink.exe'), 'JAVA_HOME jlink.exe');
  mustExist(path.join(javaHome, 'jmods'), 'JAVA_HOME jmods directory');
}

const resourcesDir = path.join(root, 'resources');
if (!fs.existsSync(resourcesDir)) {
  fs.mkdirSync(resourcesDir, { recursive: true });
  console.log(`Created ${rel(resourcesDir)}`);
}

if (errors.length === 0) {
  const command = 'mvnw.cmd -Dtest=ReleaseSeedSchemaQualificationTest test';
  console.log('Running isolated-copy SQLite seed and V39 schema convergence qualification...');
  const result = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], {
    cwd: backendRoot,
    stdio: 'inherit',
    windowsHide: true,
  });
  if (result.error) {
    errors.push(`Could not execute SQLite seed qualification: ${result.error.message}`);
  } else if (result.status !== 0) {
    errors.push(`SQLite seed migration and V39 structural qualification failed (exit ${result.status}).`);
  }
}

warnings.forEach((msg) => console.warn(`WARN: ${msg}`));

if (errors.length) {
  errors.forEach((msg) => console.error(`ERROR: ${msg}`));
  console.error('<<< Preflight failed');
  process.exit(1);
}

console.log(`Version: ${pkg?.version || '<unknown>'}`);
console.log('Checks: Electron config, NSIS assets, SQLite V0/V3/V39 seed compatibility, schema invariants, backend project, JDK, i18n JSON');
console.log('<<< Preflight OK');
