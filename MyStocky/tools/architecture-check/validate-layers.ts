import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { relative, resolve, extname, dirname } from 'path';
import { fileURLToPath } from 'url';
import { LAYER_DETECTORS, RULES } from './stock-layer-rules';
import { A5Violation, runAllA5Checks } from './a5-rules';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '../../src/app');

interface Violation {
  file: string;
  line: number;
  importPath: string;
  rule: string;
}

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const fullPath = resolve(dir, entry);
      if (statSync(fullPath).isDirectory()) {
        results.push(...collectTsFiles(fullPath));
      } else if (extname(fullPath) === '.ts' && !fullPath.endsWith('.spec.ts') && !fullPath.endsWith('.test.ts')) {
        results.push(fullPath);
      }
    }
  } catch {
    // directory doesn't exist
  }
  return results;
}

function detectLayer(filePath: string): string | null {
  const rel = relative(ROOT, filePath).replace(/\\/g, '/');
  for (const d of LAYER_DETECTORS) {
    if (d.pattern.test(rel)) return d.name;
  }
  return null;
}

function resolveTargetLayer(importPath: string): string | null {
  for (const d of LAYER_DETECTORS) {
    if (d.pattern.test(importPath)) return d.name;
  }
  return null;
}

function parseImports(content: string): Array<{ path: string; line: number }> {
  const results: Array<{ path: string; line: number }> = [];
  const lines = content.split('\n');
  const re = /import\s+(?:\{[^}]*\}|\*\s+as\s+\w+|[^@{]\S+)\s+from\s+['"]([^'"]+)['"]/g;
  for (let i = 0; i < lines.length; i++) {
    re.lastIndex = 0;
    const match = re.exec(lines[i]);
    if (match) {
      results.push({ path: match[1], line: i + 1 });
    }
  }
  return results;
}

function isAllowed(explicitAllowed: string[], patterns: RegExp[], targetLayer: string, importPath: string): boolean {
  if (explicitAllowed.some((a) => targetLayer === a || targetLayer.endsWith(`/${a}`))) return true;
  if (patterns.some((p) => p.test(importPath))) return true;
  return false;
}

function run(): void {
  const featureDirs = ['stock', 'products', 'dashboard', 'stock-info', 'invoices', 'causal', 'pos-management'];

  let totalFiles = 0;
  const allViolations: Violation[] = [];

  for (const feature of featureDirs) {
    const basePath = resolve(ROOT, `features/${feature}`);

    if (!existsSync(basePath)) continue;

    const files = collectTsFiles(basePath);
    totalFiles += files.length;

    for (const file of files) {
      const sourceLayer = detectLayer(file);
      if (!sourceLayer) continue;

      const rule = RULES.find((r) => r.sourceLayer === sourceLayer);
      if (!rule) continue;

      const content = readFileSync(file, 'utf-8');
      const imports = parseImports(content);

      for (const imp of imports) {
        const targetLayer = resolveTargetLayer(imp.path);
        if (!targetLayer) continue;

        if (isAllowed(rule.allowedTargets, rule.allowedTargetPatterns, targetLayer, imp.path)) continue;

        allViolations.push({
          file: relative(ROOT, file),
          line: imp.line,
          importPath: imp.path,
          rule: rule.description,
        });
      }
    }
  }

  console.log('═══ Layer Architecture Validation ═══');
  console.log('='.repeat(50));
  console.log(`Files scanned: ${totalFiles}`);
  console.log(`Layer violations: ${allViolations.length}\n`);

  if (allViolations.length > 0) {
    console.log('LAYER VIOLATIONS');
    console.log('-'.repeat(30));
    for (const v of allViolations) {
      console.log(`  ${v.file}:${v.line}`);
      console.log(`    import: ${v.importPath}`);
      console.log(`    rule:   ${v.rule}\n`);
    }
  }

  // ---- A5 Query Pattern Validation ----
  console.log('\n═══ A5 Query Pattern Validation ═══');
  console.log('='.repeat(50));
  const a5Violations: A5Violation[] = runAllA5Checks();
  console.log(`A5 violations: ${a5Violations.length}\n`);

  if (a5Violations.length > 0) {
    for (const v of a5Violations) {
      console.log(`  ${v.rule}: ${v.file}:${v.line}`);
      console.log(`    ${v.detail}\n`);
    }
  }

  const totalViolations = allViolations.length + a5Violations.length;
  if (totalViolations > 0) {
    console.log(`\nFAIL: ${totalViolations} total violation(s) found (${allViolations.length} layer, ${a5Violations.length} A5)`);
    process.exit(1);
  }

  console.log('\nPASS: all architecture rules satisfied');
  process.exit(0);
}

run();
