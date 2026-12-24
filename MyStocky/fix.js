const fs = require('fs');
let text = fs.readFileSync('src/assets/i18n/fr.json', 'utf8');
text = text.replace(/`n/g, '\n');
fs.writeFileSync('src/assets/i18n/fr.json', text, 'utf8');

let text2 = fs.readFileSync('src/assets/i18n/en.json', 'utf8');
text2 = text2.replace(/`n/g, '\n');
fs.writeFileSync('src/assets/i18n/en.json', text2, 'utf8');
