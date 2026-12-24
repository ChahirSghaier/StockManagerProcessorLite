const fs = require('fs');
const c = fs.readFileSync('build/installer.nsh', 'utf8');
const lines = c.split('\n');

const obsoleteLicenseStrings = lines.filter(l => /^LangString LICENSE_(TEXT|ACCEPT)\s/.test(l));
if (obsoleteLicenseStrings.length) {
  console.error('Commercial license text must not be present in the installer script.');
  process.exitCode = 1;
} else {
  console.log('Commercial license text: absent');
}

console.log('Total lines:', lines.length);
console.log('Macros found:', lines.filter(l => l.startsWith('!macro')).length);

// Check all LangString lines end properly
const bad = lines.filter(l => /^LangString\s/.test(l) && !l.trim().endsWith('"'));
if (bad.length) {
  console.log('BAD LangStrings (no terminator):', bad.length);
  bad.forEach(b => console.log('  -', b.substring(0, 60)));
} else {
  console.log('All LangStrings properly terminated: OK');
}

// Encoding validation: detect mojibake patterns
const mojibakePatterns = [
  { pattern: /Ã[ˆ‰Š‹ŒŽ]/, hint: 'UTF-8 bytes read as Latin-1 (e.g. Ã© instead of é)' },
  { pattern: /â€[™"]/, hint: 'UTF-8 smart quotes read as Latin-1' },
  { pattern: /Â[«»]/, hint: 'UTF-8 guillemets read as Latin-1' },
  { pattern: /[ØÙŠØ£]/, hint: 'Arabic UTF-8 bytes read as Latin-1' },
];

let encodingOk = true;
lines.forEach((l, idx) => {
  if (l.startsWith('LangString ')) {
    mojibakePatterns.forEach(({ pattern, hint }) => {
      if (pattern.test(l)) {
        console.log(`ENCODING WARNING: Line ${idx + 1} may have mojibake: ${hint}`);
        console.log(`  ${l.substring(0, 100)}`);
        encodingOk = false;
      }
    });
  }
});
if (encodingOk) console.log('Encoding validation: OK (no mojibake detected)');

const versionedTexts = lines.filter((line) => /^LangString WELCOME_TEXT /.test(line));
const staleVersionTexts = versionedTexts.filter((line) => !line.includes('${VERSION}'));
if (staleVersionTexts.length) {
  console.error('Version validation: WELCOME_TEXT must use ${VERSION}');
  process.exitCode = 1;
} else {
  console.log('Version validation: WELCOME_TEXT uses the package version');
}

const keepDataDefault = /\$\{NSD_SetState\}\s+\$SMP_KeepRadio\s+\$\{BST_CHECKED\}/.test(c);
const deleteDataOptIn = /\$\{If\}\s+\$SMP_DeleteDataChoice\s*==\s*"1"[\s\S]*?RmDir \/r "\$APPDATA\\stock-manager-processor-lite"/.test(c);
if (!keepDataDefault || !deleteDataOptIn) {
  console.error('Data-retention validation: user data must be kept by default and deleted only by explicit choice');
  process.exitCode = 1;
} else {
  console.log('Data-retention validation: user data kept by default');
}
