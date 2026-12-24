/**
 * Backend ↔ Frontend Endpoint Coverage Audit
 *
 * AST-based scanner that cross-references Java controllers with
 * Angular service/repository HTTP calls.
 *
 * Usage: npx tsx tools/endpoint-audit/audit.ts
 */

import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { scanFrontendAst } from './extract-fe-ast';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');

const PROJ_DIR = resolve(__dirname, '../..');
const BACKEND_DIR = resolve(PROJ_DIR, '../MyStocky_backend/src/main/java/ch/sghaier/mystocky');
const FRONTEND_DIR = resolve(PROJ_DIR, 'src/app');

interface HttpCall {
  method: string;
  path: string;
  file: string;
}

// ---- Scan backend with grep (platform-independent via Node) ----

function scanBackend(): HttpCall[] {
  const results: HttpCall[] = [];
  const annotations = ['GetMapping', 'PostMapping', 'PutMapping', 'PatchMapping', 'DeleteMapping'];
  const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

  function walk(dir: string) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('Controller.java')) {
        const content = readFileSync(full, 'utf-8');
        const lines = content.split('\n');

        // Find class-level @RequestMapping
        let basePath = '';
        for (const line of lines) {
          const m = line.match(/@RequestMapping\(.*?["']([^"']+)["']/);
          if (m) { basePath = m[1]; break; }
        }

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          for (let a = 0; a < annotations.length; a++) {
            const annotation = annotations[a];
            const annotationMatch = line.match(new RegExp(`@${annotation}(?:\\((.*?)\\))?`));
            if (!annotationMatch) continue;

            const args = annotationMatch[1] ?? '';
            const pathMatches = [...args.matchAll(/["']([^"']+)["']/g)].map(match => match[1]);
            const paths = pathMatches.length > 0 ? pathMatches : [''];

            for (const path of paths) {
              let fullPath = path
                ? (basePath + (path.startsWith('/') ? path : '/' + path))
                : basePath;
              fullPath = fullPath.replace(/\/{2,}/g, '/').replace(/\/$/, '') || '/';
              if (!fullPath.startsWith('/')) fullPath = '/' + fullPath;
              results.push({ method: methods[a], path: fullPath, file: full.replace(BACKEND_DIR, '') });
            }
          }
        }
      }
    }
  }

  walk(BACKEND_DIR);
  return results;
}

// ---- Scan frontend with AST ----

function scanFrontend(): HttpCall[] {
  return scanFrontendAst();
}

// ---- Normalize paths for matching ----

function normalizePath(p: string): string {
  const normalized = p
    .replace(/\?.*$/, '')                     // strip query parameters
    .replace(/^\/api/, '')                    // strip /api prefix (backend includes it, frontend doesn't)
    .replace(/\$\{[^}]+\}/g, ':id')           // frontend template vars: ${id}
    .replace(/\{[\w-]+\}/g, ':id')            // backend path vars: {id}
    .replace(/\/encodeURIComponent\([^)]+\)/g, '/:id')
    .replace(/\/\//g, '/')
    .replace(/\/$/g, '');
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}

// ---- Main ----

const be = scanBackend();
const fe = scanFrontend();

// Endpoint classification for release-oriented reporting
type DomainCategory = 'CORE' | 'OPTIONAL' | 'ENTERPRISE';

interface Domain {
  name: string;
  prefix: string;
  category: DomainCategory;
}

// Group by domain
const domains: Domain[] = [
  { name: 'Reservations', prefix: '/inventory/reservations', category: 'CORE' },
  { name: 'Purchase Orders', prefix: '/procurement/purchase-orders', category: 'CORE' },
  { name: 'Suppliers', prefix: '/procurement/suppliers', category: 'CORE' },
  { name: 'Receiving', prefix: '/procurement/receiving', category: 'CORE' },
  { name: 'Transfers (admin)', prefix: '/admin/transfers', category: 'CORE' },
  { name: 'Transfers (simple)', prefix: '/admin/stock/transfers', category: 'CORE' },
  { name: 'Returns', prefix: '/admin/returns', category: 'CORE' },
  { name: 'Service Definitions', prefix: '/services/definitions', category: 'CORE' },
  { name: 'Service Executions', prefix: '/services/executions', category: 'CORE' },
  { name: 'Service Revenue', prefix: '/services/revenue', category: 'OPTIONAL' },
  { name: 'Locations', prefix: '/stock/locations', category: 'CORE' },
  { name: 'Inventory Sessions', prefix: '/inventory/sessions', category: 'CORE' },
  { name: 'Stock Inventory', prefix: '/stock/inventory', category: 'CORE' },
  { name: 'Stock Balance', prefix: '/stock/balances', category: 'CORE' },
  { name: 'Warehouse', prefix: '/warehouse', category: 'CORE' },
  { name: 'Consistency', prefix: '/stock/consistency', category: 'CORE' },
  { name: 'Promotions', prefix: '/promotions', category: 'OPTIONAL' },
  { name: 'Customers', prefix: '/customers', category: 'CORE' },
  { name: 'Users', prefix: '/users', category: 'CORE' },
  { name: 'Categories', prefix: '/categories', category: 'CORE' },
  { name: 'Products', prefix: '/produits', category: 'CORE' },
  { name: 'Invoices', prefix: '/factures', category: 'CORE' },
  { name: 'Dashboard', prefix: '/dashboard', category: 'CORE' },
  { name: 'Agent Sessions', prefix: '/daily-sessions', category: 'OPTIONAL' },
  { name: 'Auth / Login', prefix: '/auth', category: 'CORE' },
  { name: 'Setup', prefix: '/setup', category: 'CORE' },
  { name: 'License', prefix: '/license', category: 'CORE' },
  { name: 'Reports / Export', prefix: '/export', category: 'OPTIONAL' },
  { name: 'CRM', prefix: '/crm', category: 'OPTIONAL' },
  { name: 'Pricing Analytics', prefix: '/pricing-analytics', category: 'ENTERPRISE' },
  { name: 'Explain', prefix: '/explain', category: 'ENTERPRISE' },
  { name: 'Intents / Inbox', prefix: '/intents', category: 'ENTERPRISE' },
  { name: 'Causal Query', prefix: '/causal/query', category: 'ENTERPRISE' },
  { name: 'System Health', prefix: '/health', category: 'ENTERPRISE' },
];

console.log('========================================================');
console.log('  ENDPOINT COVERAGE AUDIT REPORT');
console.log('  Backend ↔ Frontend');
console.log('========================================================\n');

const beMap = new Map(be.map(e => [`${e.method}:${normalizePath(e.path)}`, e]));
const feMap = new Map(fe.map(e => [`${e.method}:${normalizePath(e.path)}`, e]));

let totalBe = 0, totalFe = 0, matched = 0;

for (const d of domains) {
  const beInDomain = be.filter(e => normalizePath(e.path).includes(d.prefix));
  const feInDomain = fe.filter(e => normalizePath(e.path).includes(d.prefix));

  const matchedInDomain = beInDomain.filter(e => feMap.has(`${e.method}:${normalizePath(e.path)}`));
  const missingBe = beInDomain.filter(e => !feMap.has(`${e.method}:${normalizePath(e.path)}`));

  totalBe += beInDomain.length;
  totalFe += feInDomain.length;
  matched += matchedInDomain.length;

  const pct = beInDomain.length > 0 ? Math.round((matchedInDomain.length / beInDomain.length) * 100) : 0;
  const status = pct === 100 ? '✅' : pct >= 80 ? '⚠️' : '❌';
  console.log(`  ${status} ${d.name}: ${matchedInDomain.length}/${beInDomain.length} (${pct}%)`);

  if (missingBe.length > 0) {
    for (const ep of missingBe) {
      console.log(`       MISSING FE: ${ep.method} ${ep.path}`);
    }
  }
}

// Category summary
const categories: DomainCategory[] = ['CORE', 'OPTIONAL', 'ENTERPRISE'];
console.log(`\n  ──────────────────────────────────────`);
console.log(`  Total: ${matched}/${totalBe} backend endpoints covered (${totalBe > 0 ? Math.round(matched/totalBe*100) : 0}%)`);
console.log(`  Total frontend HTTP calls: ${fe.length}\n`);

console.log(`  ─── Coverage by Category ───`);
for (const cat of categories) {
  const catDomains = domains.filter(d => d.category === cat);
  let catBe = 0, catMatched = 0;
  for (const d of catDomains) {
    const beIn = be.filter(e => normalizePath(e.path).includes(d.prefix));
    const matchedIn = beIn.filter(e => feMap.has(`${e.method}:${normalizePath(e.path)}`));
    catBe += beIn.length;
    catMatched += matchedIn.length;
  }
  const barLen = 10;
  const pct = catBe > 0 ? Math.round(catMatched / catBe * 100) : 0;
  const filled = Math.round(pct / 100 * barLen);
  const bar = '█'.repeat(filled) + '░'.repeat(barLen - filled);
  console.log(`  ${cat.padEnd(12)} ${bar} ${catMatched}/${catBe} (${pct}%)`);
}

// Check for frontend-only calls
const feOnly = fe.filter(e => !beMap.has(`${e.method}:${normalizePath(e.path)}`));
if (feOnly.length > 0) {
  console.log('  ⚠️  Frontend calls without matching backend:');
  for (const call of feOnly) {
    console.log(`       ${call.method} ${call.path} (${call.file})`);
  }
}

console.log('\n========================================================');
console.log('  AUDIT COMPLETE');
console.log('========================================================');
