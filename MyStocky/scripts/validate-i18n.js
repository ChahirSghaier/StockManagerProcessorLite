const fs = require('fs');
const path = require('path');

const i18nDir = path.join(__dirname, '..', 'src', 'assets', 'i18n');
const frPath = path.join(i18nDir, 'fr.json');
const enPath = path.join(i18nDir, 'en.json');
const arPath = path.join(i18nDir, 'ar.json');

// Load translation files
const fr = JSON.parse(fs.readFileSync(frPath, 'utf8'));
const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const ar = JSON.parse(fs.readFileSync(arPath, 'utf8'));

// Get all keys recursively
function getAllKeys(obj, prefix = '') {
  const keys = [];
  for (const key in obj) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof obj[key] === 'object' && obj[key] !== null) {
      keys.push(...getAllKeys(obj[key], fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys;
}

const frKeys = new Set(getAllKeys(fr));
const enKeys = new Set(getAllKeys(en));
const arKeys = new Set(getAllKeys(ar));

// Find missing keys
const missingInEn = [...frKeys].filter(k => !enKeys.has(k));
const missingInAr = [...frKeys].filter(k => !arKeys.has(k));
const extraInEn = [...enKeys].filter(k => !frKeys.has(k));
const extraInAr = [...arKeys].filter(k => !frKeys.has(k));

// Check specific nav.stock keys
const navStockKeys = [
  'nav.stock.dashboard',
  'nav.stock.warehouses',
  'nav.stock.locations',
  'nav.stock.locations_tree',
  'nav.stock.transfers',
  'nav.stock.counts',
  'nav.stock.history'
];

console.log('=== Audit i18n Navigation Stock ===\n');
navStockKeys.forEach(key => {
  const frValue = getNestedValue(fr, key);
  const enValue = getNestedValue(en, key);
  const arValue = getNestedValue(ar, key);
  
  console.log(`${key}:`);
  console.log(`  FR: ${frValue || '❌ MANQUANT'}`);
  console.log(`  EN: ${enValue || '❌ MANQUANT'}`);
  console.log(`  AR: ${arValue || '❌ MANQUANT'}`);
  console.log();
});

console.log('=== Clés manquantes dans EN (vs FR) ===');
if (missingInEn.length === 0) {
  console.log('✅ Aucune clé manquante');
} else {
  missingInEn.forEach(k => console.log(`  ❌ ${k}`));
}

console.log('\n=== Clés manquantes dans AR (vs FR) ===');
if (missingInAr.length === 0) {
  console.log('✅ Aucune clé manquante');
} else {
  missingInAr.forEach(k => console.log(`  ❌ ${k}`));
}

console.log('\n=== Clés supplémentaires dans EN (vs FR) ===');
if (extraInEn.length === 0) {
  console.log('✅ Aucune clé supplémentaire');
} else {
  extraInEn.forEach(k => console.log(`  ⚠️  ${k}`));
}

console.log('\n=== Clés supplémentaires dans AR (vs FR) ===');
if (extraInAr.length === 0) {
  console.log('✅ Aucune clé supplémentaire');
} else {
  extraInAr.forEach(k => console.log(`  ⚠️  ${k}`));
}

function getNestedValue(obj, path) {
  return path.split('.').reduce((o, k) => (o || {})[k], obj);
}
