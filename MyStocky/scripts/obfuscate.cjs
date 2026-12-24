const { readdirSync, readFileSync, writeFileSync } = require('fs');
const { join } = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const distDir = join(__dirname, '..', 'dist', 'my-stocky', 'browser');

const files = readdirSync(distDir).filter(f => f.endsWith('.js') && !f.includes('polyfills'));

const options = {
  compact: true,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  debugProtection: false,
  disableConsoleOutput: false,
  identifierNamesGenerator: 'hexadecimal',
  numbersToExpressions: false,
  selfDefending: false,
  simplify: true,
  splitStrings: false,
  stringArray: false,
  stringArrayCallsTransform: false,
  stringArrayIndexShift: false,
  stringArrayRotate: false,
  stringArrayShuffle: false,
  stringArrayThreshold: 0,
  target: 'browser',
  transformObjectKeys: false,
};

console.log(`Obfuscating ${files.length} JS files...`);

for (const file of files) {
  const filePath = join(distDir, file);
  const source = readFileSync(filePath, 'utf-8');
  const result = JavaScriptObfuscator.obfuscate(source, options);
  writeFileSync(filePath, result.getObfuscatedCode(), 'utf-8');
  console.log(`  OK  ${file}`);
}

console.log('Obfuscation complete.');
