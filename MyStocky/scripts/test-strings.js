const fs = require('fs');

// Simulate the gen-nsh.js pipeline
const FR = {};
FR.WELCOME_TEXT = 'Cet assistant va installer SMP Lite version 1.1.4 sur votre ordinateur.$\\r$\\n$\\r$\\nSMP Lite est une solution de gestion commerciale et de stock pour PME.$\\r$\\n$\\r$\\nCliquez sur "Suivant" pour continuer.';

console.log('=== JS Value ===');
const v = FR.WELCOME_TEXT;
for (let i = 0; i < v.length; i++) {
  console.log(i, v.charCodeAt(i), JSON.stringify(v[i]));
}

console.log('\n=== LangString output ===');
const langLine = 'LangString WELCOME_TEXT 1036 "' + v + '"';
for (let i = 0; i < langLine.length && i < 60; i++) {
  console.log(i, langLine.charCodeAt(i), JSON.stringify(langLine[i]));
}
console.log('...');
console.log('Last 10 bytes:');
for (let i = Math.max(0, langLine.length - 10); i < langLine.length; i++) {
  console.log(i, langLine.charCodeAt(i), JSON.stringify(langLine[i]));
}

console.log('\n=== Unicode test ===');
console.log('\\r code:', '\\r'.charCodeAt(0), '\\r'.charCodeAt(1));
console.log('\\\\r test:', '$\\r'.length, Buffer.from('$\\r','utf8').toString('hex'));

console.log('\n=== Replace test ===');
const s = 'hello\\r\\nworld'; // literal backslash-r backslash-n
console.log('s bytes:', Buffer.from(s, 'utf8').toString('hex'));
const replaced = s.replace(/\\r\\n/g, '$\\r$\\n');
console.log('replaced bytes:', Buffer.from(replaced, 'utf8').toString('hex'));



