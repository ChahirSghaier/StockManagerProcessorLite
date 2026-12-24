import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { relative, resolve, extname, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FRONTEND_ROOT = resolve(__dirname, '../../src/app');
const BACKEND_ROOT = resolve(__dirname, '../../../MyStocky_backend/src/main/java');

export interface A5Violation {
  file: string;
  line: number;
  rule: string;
  detail: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function collectFiles(dir: string, ext: string, skipSpec = true): string[] {
  const results: string[] = [];
  if (!existsSync(dir)) return results;
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const fullPath = resolve(dir, entry);
      if (statSync(fullPath).isDirectory() && entry !== 'node_modules' && !entry.startsWith('.')) {
        results.push(...collectFiles(fullPath, ext, skipSpec));
      } else if (entry.endsWith(ext)) {
        if (skipSpec && (entry.endsWith('.spec.ts') || entry.endsWith('.test.ts'))) continue;
        results.push(fullPath);
      }
    }
  } catch { /* skip */ }
  return results;
}

function readLines(file: string): string[] {
  return readFileSync(file, 'utf-8').split('\n');
}

function relPath(file: string, base: string): string {
  return relative(base, file).replace(/\\/g, '/');
}

// ---------------------------------------------------------------------------
// A5-R1: No computed filter on backend collections in list pages
// ---------------------------------------------------------------------------
export function checkNoLocalFilter(): A5Violation[] {
  const violations: A5Violation[] = [];
  const pages = collectFiles(resolve(FRONTEND_ROOT, 'features'), '.ts')
    .filter(f => /\.page\.ts$/.test(f));

  for (const file of pages) {
    const lines = readLines(file);
    const content = lines.join('\n');

    // Detect computed(() => ... .filter(...))
    const computedFilterRe = /computed\s*\([^)]*\)\s*\{[^}]*\.filter\s*\(/g;
    let match: RegExpExecArray | null;
    while ((match = computedFilterRe.exec(content)) !== null) {
      // Find line number
      const lineNum = content.substring(0, match.index).split('\n').length;
      violations.push({
        file: relPath(file, FRONTEND_ROOT),
        line: lineNum,
        rule: 'A5-R1',
        detail: 'computed() with .filter() on backend collection — move filter to API',
      });
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// A5-R2: Repositories with list features must implement listByQuery
// ---------------------------------------------------------------------------
export function checkRepositoryContract(): A5Violation[] {
  const violations: A5Violation[] = [];
  const repos = collectFiles(resolve(FRONTEND_ROOT, 'features'), '.ts')
    .filter(f => f.endsWith('.repository.ts'));

  for (const file of repos) {
    const content = readFileSync(file, 'utf-8');
    const hasListMethod = /\blist\s*\(/.test(content) || /\bsearch\s*\(/.test(content);
    const hasListByQuery = /\blistByQuery\s*\(/.test(content);

    if (hasListMethod && !hasListByQuery) {
      violations.push({
        file: relPath(file, FRONTEND_ROOT),
        line: 1,
        rule: 'A5-R2',
        detail: 'Repository has list/search but no listByQuery(query: ListQuery)',
      });
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// A5-R3: List stores/facades must have updateQuery + reload
// ---------------------------------------------------------------------------
export function checkStorePattern(): A5Violation[] {
  const violations: A5Violation[] = [];
  const stores = collectFiles(resolve(FRONTEND_ROOT, 'features'), '.ts')
    .filter(f => /\.(store|facade)\.service\.ts$/.test(f));

  for (const file of stores) {
    const content = readFileSync(file, 'utf-8');
    const isListStore = /\b(pageSize|listByQuery|PagedResponse|totalElements)\b/.test(content);
    if (!isListStore) continue;

    const hasUpdate = /\bupdateQuery\s*\(/.test(content);
    const hasReload = /\breload\s*\(/.test(content);

    if (!hasUpdate || !hasReload) {
      violations.push({
        file: relPath(file, FRONTEND_ROOT),
        line: 1,
        rule: 'A5-R3',
        detail: `Missing ${!hasUpdate ? 'updateQuery()' : ''}${!hasUpdate && !hasReload ? ' and ' : ''}${!hasReload ? 'reload()' : ''}`,
      });
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// A5-R4: Backend list endpoints must return Page/PagedResponse not raw List
// ---------------------------------------------------------------------------
// Exemptions are keyed by controller method so source edits cannot invalidate
// them by shifting line numbers. Each endpoint has a bounded or lookup purpose.
const A5_R4_EXEMPTIONS = new Set([
  'AdminStockLocationController#getTree',             // P2 — location tree lookup
  'AdminStockLocationController#listActiveLocations', // P2 — active location selector
  'AgentStockLocationController#getTree',             // P2 — location tree lookup
  'AgentStockLocationController#listActiveLocations', // P2 — active location selector
  'CategorieController#getAll',                       // P2 — category selector
  'ProduitController#getTaxDefinitions',              // P2 — small fiscal catalogue
  'ProduitImageController#list',                       // P2 — images for one product
  'DashboardController#getSettlementPriorities',      // P1 — explicitly limited dashboard result
  'DashboardController#getProductProfitabilityRanking', // P1 — explicitly limited ranking
  'DashboardController#getRotationStock',             // P1 — explicitly limited analytics
  'DashboardController#getDeadStock',                 // P1 — fixed period analytics
  'PricingAnalyticsController#topProducts',            // P1 — explicitly limited analytics
  'PricingAnalyticsController#topServices',            // P1 — explicitly limited analytics
  'ServiceRevenueController#getTopServices',           // P1 — explicitly limited ranking
  'ServiceRevenueController#getTrend',                 // P1 — fixed month series
  'StockBalanceController#getPerLocationSummary',     // P1 — one summary per configured location
  'CacheStatsController#getCacheStats',                // P3 — bounded technical diagnostics
]);
export function checkBackendListReturns(): A5Violation[] {
  const violations: A5Violation[] = [];
  const controllers = collectFiles(BACKEND_ROOT, '.java')
    .filter(f => f.endsWith('Controller.java'));

  for (const file of controllers) {
    const lines = readLines(file);
    const fileName = file.split(/[/\\]/).pop() ?? '';
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // Find @GetMapping
      const isGetMapping = line.startsWith('@GetMapping') && !line.includes('{') && !line.includes('id');

      if (isGetMapping) {
        // Look ahead for method signature
        for (let j = i + 1; j < Math.min(i + 10, lines.length); j++) {
          const sig = lines[j].trim();
          if (sig.startsWith('public ') || sig.startsWith('ResponseEntity')) {
            // Check for raw List return type
            const returnsRawList = /ResponseEntity\s*<\s*List\s*</.test(sig) && !/PagedResponse|Page\s*</.test(sig);
            if (returnsRawList) {
              const methodName = sig.match(/\b([A-Za-z_$][\w$]*)\s*\(/)?.[1];
              const violationKey = methodName ? `${fileName.replace(/\.java$/, '')}#${methodName}` : '';
              if (!A5_R4_EXEMPTIONS.has(violationKey)) {
                violations.push({
                  file: relPath(file, BACKEND_ROOT),
                  line: j + 1,
                  rule: 'A5-R4',
                  detail: `List endpoint returns raw List<> — use PagedResponse or Page<>: ${sig.trim().substring(0, 100)}`,
                });
              }
            }
            break;
          }
        }
      }
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// A5-R5: Paginated endpoints must accept Pageable or page/pageSize params
// ---------------------------------------------------------------------------
export function checkBackendPaginationParams(): A5Violation[] {
  const violations: A5Violation[] = [];
  const controllers = collectFiles(BACKEND_ROOT, '.java')
    .filter(f => f.endsWith('Controller.java'));

  for (const file of controllers) {
    const lines = readLines(file);
    const rel = relPath(file, BACKEND_ROOT);
    let content = lines.join('\n');
    let idx = 0;

    // Find ResponseEntity<Page< or ResponseEntity<PagedResponse< patterns
    const pagedRe = /ResponseEntity\s*<\s*(Page\s*<|PagedResponse\s*<)/g;
    let m: RegExpExecArray | null;
    while ((m = pagedRe.exec(content)) !== null) {
      const lineNum = content.substring(0, m.index).split('\n').length;

      // Look backward for @GetMapping within 5 lines
      let hasAnnotation = false;
      for (let k = Math.max(0, lineNum - 8); k < lineNum; k++) {
        if (lines[k]?.trim().startsWith('@GetMapping')) { hasAnnotation = true; break; }
      }

      // Check if the method has Pageable or page/pageSize parameters
      // Look at the method block for parameters
      const methodStart = content.lastIndexOf('public ', m.index);
      const methodEnd = content.indexOf('{', methodStart);
      const methodBlock = methodStart >= 0 && methodEnd > methodStart
        ? content.substring(methodStart, methodEnd) : '';

      const hasPageParam = /\bPageable\b/.test(methodBlock) ||
                           /@RequestParam.*\bpage\b/.test(methodBlock);

      if (hasAnnotation && !hasPageParam) {
        violations.push({
          file: rel,
          line: lineNum,
          rule: 'A5-R5',
          detail: 'Returns Page/PagedResponse but has no Pageable or page/pageSize param',
        });
      }
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// Run all A5 checks
// ---------------------------------------------------------------------------
export function runAllA5Checks(): A5Violation[] {
  return [
    ...checkNoLocalFilter(),
    ...checkRepositoryContract(),
    ...checkStorePattern(),
    ...checkBackendListReturns(),
    ...checkBackendPaginationParams(),
  ];
}
