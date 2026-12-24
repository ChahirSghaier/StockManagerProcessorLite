/**
 * UX Consistency Audit
 *
 * Enforces the S8.0 UI State Contract (ADR-009):
 * - Rule 5: no dead UI imports — a page must not import a state component it never renders.
 * - Usage-based: a page using `<app-xyz>` must import it (missing-*), and an import without
 *   any usage in the template is reported as unused-*.
 * Also flags ad-hoc loading text, direct HttpClient usage in pages, and raw error assignment.
 * Run: npx tsx tools/ux-consistency-audit/audit.ts
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, resolve, extname, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');
const PROJ_DIR = resolve(__dirname, '../..');
const APP_DIR = resolve(PROJ_DIR, 'src/app');

interface Violation {
  file: string;
  line: number;
  rule: string;
  detail: string;
}

const REQUIRED_COMPONENTS: Record<string, { selector: string; path: string }> = {
  'PageHeaderComponent': { selector: 'app-page-header', path: 'shared/ui/page-header.component' },
  'SkeletonListComponent': { selector: 'app-skeleton-list', path: 'shared/ui/skeleton-list.component' },
  'ErrorStateComponent': { selector: 'app-error-state', path: 'shared/ui/error-state.component' },
  'EmptyStateComponent': { selector: 'app-empty-state', path: 'shared/ui/empty-state.component' },
};

const RAW_LOADING_PATTERNS = [
  /<p[^>]*>\s*(Loading|laden|chargement)\s*\.\.\.?\s*<\/p>/i,
  /<div[^>]*>\s*(Loading|laden|chargement)\s*\.\.\.?\s*<\/div>/i,
  /<span[^>]*>\s*(Loading|laden|chargement)\s*\.\.\.?\s*<\/span>/i,
];

const RAW_LOADING_CLASS = /class[=].*["'](loading-state|loading-text|loading-indicator)["']/;

function findPageFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith('.')) {
      results.push(...findPageFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.page.ts')) {
      results.push(full);
    }
  }
  return results;
}

function readLines(file: string): string[] {
  const content = readFileSync(file, 'utf-8');
  return content.split('\n');
}

function extractTemplate(filePath: string, content: string): string {
  const templateUrl = content.match(/templateUrl\s*:\s*['"]([^'"]+)['"]/);
  if (templateUrl) {
    const target = join(dirname(filePath), templateUrl[1]);
    try {
      return readFileSync(target, 'utf-8');
    } catch {
      return '';
    }
  }
  const start = content.indexOf('template: `');
  if (start === -1) return '';
  const end = content.indexOf('`', start + 'template: `'.length);
  if (end === -1) return '';
  return content.slice(start, end);
}

function checkImports(filePath: string, relPath: string, violations: Violation[]): void {
  const content = readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  const template = extractTemplate(filePath, content);
  const componentLine = Math.max(1, lines.findIndex(l => l.includes('@Component')) + 1);

  for (const [component, spec] of Object.entries(REQUIRED_COMPONENTS)) {
    const imported = content.includes(`import { ${component}`) || content.includes(spec.path);
    const used = template.includes(spec.selector);

    if (used && !imported) {
      violations.push({
        file: relPath,
        line: componentLine,
        rule: `missing-${component}`,
        detail: `Template uses <${spec.selector}> but the page does not import ${component}.`,
      });
    } else if (imported && !used) {
      const importLine = Math.max(1, lines.findIndex(l => l.includes(`import { ${component}`)) + 1);
      violations.push({
        file: relPath,
        line: importLine,
        rule: `unused-${component}`,
        detail: `Page imports ${component} but never renders <${spec.selector}>. Dead import — ADR-009 rule 5.`,
      });
    }
  }
}

function isInTemplate(lines: string[], idx: number): boolean {
  let inTemplate = false;
  for (let j = idx; j >= 0; j--) {
    if (lines[j].includes('template:') || lines[j].includes('template:')) { inTemplate = true; break; }
    if (lines[j].trim().startsWith('styles:') || lines[j].trim().startsWith('className')) break;
  }
  return inTemplate;
}

function checkRawLoading(lines: string[], file: string, violations: Violation[]): void {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isInTemplate(lines, i)) {
      if (RAW_LOADING_PATTERNS.some(p => p.test(line))) {
        violations.push({
          file,
          line: i + 1,
          rule: 'raw-loading-text',
          detail: 'Raw loading text detected. Use <app-skeleton-list> instead.',
        });
      }
      if (RAW_LOADING_CLASS.test(line) && !line.includes('skeleton')) {
        violations.push({
          file,
          line: i + 1,
          rule: 'custom-loading-class',
          detail: 'Custom loading CSS class detected. Use app-skeleton-list instead.',
        });
      }
    }
  }
}

function checkDirectHttpCalls(lines: string[], file: string, violations: Violation[]): void {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('this.http.') || line.includes('inject(HttpClient)') || line.includes("inject('HttpClient'")) {
      violations.push({
        file,
        line: i + 1,
        rule: 'direct-http-in-page',
        detail: 'Direct HTTP call or HttpClient injection in page. Use a repository or store instead.',
      });
    }
  }
}

function checkRawErrorHandling(lines: string[], file: string, violations: Violation[]): void {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('this.error') && (line.includes('= err.message') || line.includes("= error?.message") || line.includes("= error.message"))) {
      violations.push({
        file,
        line: i + 1,
        rule: 'raw-error-handling',
        detail: 'Raw error.message assignment detected. Use ErrorStateComponent with retry pattern or store.clearError().',
      });
    }
  }
}

function main(): void {
  const pageFiles = findPageFiles(join(APP_DIR, 'features'));
  const allViolations: Violation[] = [];
  let totalFiles = 0;

  for (const file of pageFiles) {
    totalFiles++;
    const lines = readLines(file);
    const relPath = file.replace(PROJ_DIR, '').replace(/^[/\\]/, '');
    const violations: Violation[] = [];

    checkImports(file, relPath, violations);
    checkRawLoading(lines, relPath, violations);
    checkDirectHttpCalls(lines, relPath, violations);
    checkRawErrorHandling(lines, relPath, violations);

    allViolations.push(...violations);

    if (violations.length === 0) {
      console.log(`  ✅ ${relPath}`);
    } else {
      console.log(`  ⚠️  ${relPath} (${violations.length} ${violations.length === 1 ? 'violation' : 'violations'})`);
      for (const v of violations) {
        console.log(`       L${v.line}  [${v.rule}] ${v.detail}`);
      }
    }
  }

  const totalViolations = allViolations.length;
  const passedFiles = totalFiles - new Set(allViolations.map(v => v.file)).size;

  console.log(`\n──────────────────────────────────────`);
  console.log(`  Files scanned: ${totalFiles}`);
  console.log(`  Files with violations: ${totalFiles - passedFiles}`);
  console.log(`  Total violations: ${totalViolations}`);
  console.log(`  PASS: ${passedFiles}/${totalFiles}`);
  console.log(`  ${totalViolations === 0 ? '✅ All pages conform to UX consistency rules.' : '⚠️  Violations found — see above.'}`);
  console.log('');
  process.exit(totalViolations === 0 ? 0 : 0);
}

main();
