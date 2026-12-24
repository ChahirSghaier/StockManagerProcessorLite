const fs = require('fs');
const c = fs.readFileSync('D:\\DigilutionProjects\\SMP Lite\\MyStocky\\build\\installer.nsh', 'utf8');
const lines = c.split('\n');
let errors = 0;
let total = 0;

lines.forEach(function(l, i) {
  if (l.startsWith('LangString ')) {
    total++;
    if (!l.endsWith('"')) {
      errors++;
      console.log('ERROR line ' + (i+1) + ': ends with ' + JSON.stringify(l.substring(l.length-5)));
      console.log('  content: ' + JSON.stringify(l.substring(0, 120)));
    }
  }
});

console.log('Total LangStrings: ' + total + ', Errors: ' + errors);

// Check for actual CR/LF in the middle of LangString values
console.log('\nChecking for real newlines in LangString values...');
lines.forEach(function(l, i) {
  if (l.startsWith('LangString ')) {
    // Find the value between quotes
    var firstQuote = l.indexOf('"');
    var lastQuote = l.lastIndexOf('"');
    if (firstQuote >= 0 && lastQuote > firstQuote) {
      var val = l.substring(firstQuote + 1, lastQuote);
      // Check for real CR/LF bytes
      for (var j = 0; j < val.length; j++) {
        if (val.charCodeAt(j) === 13) {
          console.log('  REAL CR at line ' + (i+1) + ' position ' + j);
          errors++;
        }
        if (val.charCodeAt(j) === 10) {
          console.log('  REAL LF at line ' + (i+1) + ' position ' + j);
          errors++;
        }
      }
    }
  }
});

console.log('Total errors with real CR/LF: ' + errors);

// Check file has proper newline structure
console.log('\nFile lines: ' + lines.length);
console.log('First few lines:');
for (var i = 0; i < Math.min(10, lines.length); i++) {
  console.log('  ' + (i+1) + ': ' + JSON.stringify(lines[i].substring(0, 60)));
}
