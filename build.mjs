import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(__dirname, 'MyStocky');
const ngBin = path.join(appDir, 'node_modules', '.bin', 'ng');

execFileSync(ngBin, ['build'], { cwd: appDir, stdio: 'inherit' });
