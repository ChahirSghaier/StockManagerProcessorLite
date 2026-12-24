/**
 * Signal Store Contract Audit
 *
 * Verifies every *.store.ts exposes the canonical CRUD surface.
 * Run: npx tsx tools/store-audit/audit.ts
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, resolve, extname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');
const PROJ_DIR = resolve(__dirname, '../..');
const APP_DIR = resolve(PROJ_DIR, 'src/app');

const REQUIRED_SIGNALS = ['loading', 'saving', 'error', 'actionError', 'empty', 'filters', 'pagination', 'selection'];
const REQUIRED_METHODS = ['clearError', 'clearSelection'];
const OPTIONAL_METHODS = ['load', 'refresh', 'create', 'update', 'delete'];

interface StoreReport {
  file: string;
  name: string;
  signals: Record<string, boolean>;
  methods: Record<string, boolean>;
  hasImportedParseError: boolean;
  hasLocalParseError: boolean;
  violations: string[];
}

function extractStoreName(content: string): string {
  const m = content.match(/export\s+class\s+(\w+Store)/);
  return m ? m[1] : 'unknown';
}

function hasToken(content: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(readonly\\s+)?${escaped}\\s*(\\=|:|\\()`);
  return pattern.test(content);
}

function hasMethod(content: string, name: string): boolean {
  const pattern = new RegExp(`^\\s+${name}\\s*\\(`, 'm');
  return pattern.test(content);
}

function collectStoreFiles(dir: string): string[] {
  const results: string[] = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        results.push(...collectStoreFiles(full));
      } else if (entry.endsWith('.store.ts')) {
        results.push(full);
      }
    }
  } catch { /* ignore non-existent dirs */ }
  return results;
}

function auditStore(filePath: string): StoreReport {
  const content = readFileSync(filePath, 'utf-8');
  const name = extractStoreName(content);
  const signals: Record<string, boolean> = {};
  const methods: Record<string, boolean> = {};
  const violations: string[] = [];

  for (const s of REQUIRED_SIGNALS) {
    signals[s] = hasToken(content, s);
    if (!signals[s]) violations.push(`Missing signal: ${s}`);
  }

  for (const m of REQUIRED_METHODS) {
    methods[m] = hasMethod(content, m);
    if (!methods[m]) violations.push(`Missing method: ${m}()`);
  }

  for (const m of OPTIONAL_METHODS) {
    methods[m] = hasMethod(content, m);
  }

  const hasImportedParseError = content.includes("from '@core/utils/store-error.util'") || content.includes("from '../../../core/utils/store-error.util'");
  const hasLocalParseError = /private\s+parseError\s*\(/.test(content);

  if (!hasImportedParseError) violations.push('Missing shared parseError import');
  if (hasLocalParseError) violations.push('Has private parseError (use shared import instead)');

  return { file: filePath, name, signals, methods, hasImportedParseError, hasLocalParseError, violations };
}

function main(): void {
  const storeFiles = collectStoreFiles(APP_DIR);
  const reports: StoreReport[] = storeFiles.map((f) => auditStore(f));

  const total = reports.length;
  let passCount = 0;
  let failCount = 0;

  const VIOLATION_HEADER = `  ${'Signal'.padEnd(24)}${'loading'.padEnd(10)}${'saving'.padEnd(10)}${'error'.padEnd(10)}${'actionErr'.padEnd(12)}${'empty'.padEnd(10)}${'filters'.padEnd(10)}${'page'.padEnd(10)}${'select'.padEnd(10)}${'parseErr'}`;

  console.log('='.repeat(100));
  console.log('  SIGNAL STORE CONTRACT AUDIT');
  console.log('='.repeat(100));

  for (const r of reports) {
    const sigs = r.signals;
    const methods = r.methods;
    const line = [
      `${r.name.padEnd(22)}`,
      sigs.loading ? '✓'.padEnd(10) : '✗'.padEnd(10),
      sigs.saving ? '✓'.padEnd(10) : '✗'.padEnd(10),
      sigs.error ? '✓'.padEnd(10) : '✗'.padEnd(10),
      sigs.actionError ? '✓'.padEnd(12) : '✗'.padEnd(12),
      sigs.empty ? '✓'.padEnd(10) : '✗'.padEnd(10),
      sigs.filters ? '✓'.padEnd(10) : '✗'.padEnd(10),
      sigs.pagination ? '✓'.padEnd(10) : '✗'.padEnd(10),
      sigs.selection ? '✓'.padEnd(10) : '✗'.padEnd(10),
      r.hasImportedParseError && !r.hasLocalParseError ? '✓'.padEnd(10) : '⚠'.padEnd(10),
    ].join('');

    if (r.violations.length === 0) {
      console.log(`  ✅ ${line}`);
      passCount++;
    } else {
      console.log(`  ❌ ${line}`);
      console.log(`      ${r.violations.join(', ')}`);
      failCount++;
    }

    const methodList = ['load', 'refresh', 'create', 'update', 'delete', 'clearError', 'clearSelection']
      .filter((m) => methods[m])
      .join(', ');
    if (methodList) {
      console.log(`      methods: ${methodList}`);
    }
  }

  console.log('');
  console.log('─'.repeat(50));
  console.log(`  Total: ${total}  |  PASS: ${passCount}  |  FAIL: ${failCount}`);
  if (failCount > 0) {
    console.log('  ❌ Some stores do not conform to the canonical contract.');
    process.exit(1);
  } else {
    console.log('  ✅ All stores conform to the canonical Signal Store contract.');
  }
}

main();
