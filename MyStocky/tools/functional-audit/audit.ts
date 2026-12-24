/**
 * F7 — Functional Coverage Audit
 *
 * Checks layer completeness for each domain:
 *   Model → Service → Store → Pages (list/create/detail) → Routes → Nav → i18n → Permissions
 *
 * Uses method-name pattern matching (not raw URL strings) to handle dynamic path construction.
 *
 * Usage: npx tsx tools/functional-audit/audit.ts
 */

import { readFileSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');
const SRC = resolve(__dirname, '../../src/app');

interface DomainSpec {
  name: string;
  feature: string;
  model: string;
  service: string;
  store: string;
  pages: { name: string; file: string }[];
  routeFile: string;
  routes: string[];
  navKey: string;
  navRoute: string;
  i18nPrefix: string;
  i18nNavKey: string;
  permissions: string[];
  hasIntents: boolean;
  methods: string[];               // method names expected in the service
  detailActions: string[];         // action methods expected in detail page component
}

const DOMAINS: DomainSpec[] = [
  {
    name: 'Reservations',
    feature: 'stock',
    model: 'features/stock/models/reservation.model.ts',
    service: 'features/stock/services/inventory-reservation.service.ts',
    store: 'features/stock/stores/inventory-reservation.store.ts',
    pages: [
      { name: 'List', file: 'features/stock/pages/reservations/reservation-list.page.ts' },
      { name: 'Create', file: 'features/stock/pages/reservations/reservation-create.page.ts' },
      { name: 'Detail', file: 'features/stock/pages/reservations/reservation-detail.page.ts' },
    ],
    routeFile: 'features/stock/stock.routes.ts',
    routes: ['reservations', 'reservations/new', 'reservations/:id'],
    navKey: 'nav.stock_reservations',
    navRoute: '/app/stock/reservations',
    i18nPrefix: 'stock.reservations',
    i18nNavKey: 'stock_reservations',
    permissions: ['ADMIN'],
    hasIntents: false,
    methods: ['create', 'cancel', 'consume', 'getById', 'list', 'getAvailability'],
    detailActions: ['cancel', 'consume'],
  },
  {
    name: 'Purchase Orders',
    feature: 'stock',
    model: 'features/stock/models/receiving.model.ts',
    service: 'features/stock/services/receiving.service.ts',
    store: 'features/stock/stores/receiving.store.ts',
    pages: [
      { name: 'List', file: 'features/stock/pages/receiving/receiving-list.page.ts' },
      { name: 'Create', file: 'features/stock/pages/receiving/receiving-create.page.ts' },
      { name: 'Detail', file: 'features/stock/pages/receiving/receiving-detail.page.ts' },
    ],
    routeFile: 'features/stock/stock.routes.ts',
    routes: ['receiving', 'receiving/new', 'receiving/:id'],
    navKey: 'nav.stock_receiving',
    navRoute: '/app/stock/receiving',
    i18nPrefix: 'stock.receiving',
    i18nNavKey: 'stock_receiving',
    permissions: ['ADMIN'],
    hasIntents: false,
    methods: ['listPurchaseOrders', 'getPurchaseOrder', 'createPurchaseOrder', 'submitPurchaseOrder', 'approvePurchaseOrder', 'cancelPurchaseOrder', 'listSuppliers', 'getSupplier', 'createSupplier', 'receiveLine'],
    detailActions: ['submit', 'approve', 'cancel'],
    // Note: 'receive' is inline per-line form (startReceive/confirmReceive), not modal — verified present
  },
  {
    name: 'Transfers',
    feature: 'stock',
    model: 'features/stock/models/transfer.model.ts',
    service: 'features/stock/services/transfer.service.ts',
    store: 'features/stock/stores/transfer.store.ts',
    pages: [
      { name: 'Quick Transfer', file: 'features/stock/pages/transfer/transfer.page.ts' },
      { name: 'List', file: 'features/stock/pages/transfer/admin/transfer-list.page.ts' },
      { name: 'Create', file: 'features/stock/pages/transfer/admin/transfer-create.page.ts' },
      { name: 'Detail', file: 'features/stock/pages/transfer/admin/transfer-detail.page.ts' },
    ],
    routeFile: 'features/stock/stock.routes.ts',
    routes: ['transfers', 'transfers/list', 'transfers/new', 'transfers/:id'],
    navKey: 'nav.stock_transfers',
    navRoute: '/app/stock/transfers/list',
    i18nPrefix: 'stock.transfers',
    i18nNavKey: 'stock_transfers',
    permissions: ['ADMIN'],
    hasIntents: true,
    methods: ['transfer', 'listTransfers', 'getTransfer', 'createTransferOrder', 'executeTransfer', 'cancelTransfer'],
    detailActions: ['execute', 'cancel'],
  },
  {
    name: 'Returns',
    feature: 'stock',
    model: 'features/stock/models/return.model.ts',
    service: 'features/stock/services/return.service.ts',
    store: 'features/stock/stores/return.store.ts',
    pages: [
      { name: 'List', file: 'features/stock/pages/return/admin/return-list.page.ts' },
      { name: 'Create', file: 'features/stock/pages/return/admin/return-create.page.ts' },
      { name: 'Detail', file: 'features/stock/pages/return/admin/return-detail.page.ts' },
    ],
    routeFile: 'features/stock/stock.routes.ts',
    routes: ['returns', 'returns/new', 'returns/:id'],
    navKey: 'nav.stock_returns',
    navRoute: '/app/stock/returns',
    i18nPrefix: 'stock.returns',
    i18nNavKey: 'stock_returns',
    permissions: ['ADMIN'],
    hasIntents: false,
    methods: ['listReturns', 'getReturn', 'createReturn', 'confirmReturn', 'completeReturn', 'cancelReturn'],
    detailActions: ['confirm', 'complete', 'cancel'],
  },
  {
    name: 'Service Executions',
    feature: 'admin',
    model: 'features/admin/models/service-execution.model.ts',
    service: 'features/admin/services/service-execution.service.ts',
    store: 'features/admin/stores/service-execution.store.ts',
    pages: [
      { name: 'List', file: 'features/admin/pages/service-executions/service-execution-list.page.ts' },
      { name: 'Create', file: 'features/admin/pages/service-executions/service-execution-create.page.ts' },
      { name: 'Detail', file: 'features/admin/pages/service-executions/service-execution-detail.page.ts' },
    ],
    routeFile: 'features/admin/admin.routes.ts',
    routes: ['service-executions', 'service-executions/new', 'service-executions/:id'],
    navKey: 'nav.service_executions',
    navRoute: '/app/admin/service-executions',
    i18nPrefix: 'admin.service_executions',
    i18nNavKey: 'service_executions',
    permissions: ['ADMIN'],
    hasIntents: false,
    methods: ['listExecutions', 'getExecution', 'createExecution', 'startExecution', 'completeExecution', 'cancelExecution', 'deleteExecution', 'getExecutionsByInvoice'],
    detailActions: ['start', 'complete', 'cancel', 'delete'],
  },
];

function fileContents(rel: string): string | null {
  const full = join(SRC, rel);
  if (!existsSync(full)) return null;
  return readFileSync(full, 'utf-8');
}

function checkDomain(d: DomainSpec): { ok: boolean; details: string[] } {
  const details: string[] = [];
  let ok = true;

  details.push(`\n  ── ${d.name} ──`);

  // 1. Model
  if (fileContents(d.model)) {
    details.push(`  ✅ Model: ${d.model}`);
  } else {
    details.push(`  ❌ Model MISSING: ${d.model}`);
    ok = false;
  }

  // 2. Service + endpoints (by method name)
  const svcContent = fileContents(d.service);
  if (svcContent) {
    details.push(`  ✅ Service: ${d.service}`);
    for (const method of d.methods) {
      // Use word-boundary match to avoid partial matches
      const re = new RegExp(`\\b${method}\\s*\\(`);
      if (re.test(svcContent)) {
        details.push(`    ✅ method: ${method}()`);
      } else {
        details.push(`    ❌ MISSING method: ${method}()`);
        ok = false;
      }
    }
  } else {
    details.push(`  ❌ Service MISSING: ${d.service}`);
    ok = false;
  }

  // 3. Store
  const storeContent = fileContents(d.store);
  if (storeContent) {
    details.push(`  ✅ Store: ${d.store}`);
    if (d.hasIntents) {
      if (storeContent.includes('IntentFactory') || storeContent.includes('intent')) {
        details.push(`    ✅ Intent factory connected`);
      } else {
        details.push(`    ⚠️  No intent factory found`);
      }
    }
  } else {
    details.push(`  ❌ Store MISSING: ${d.store}`);
    ok = false;
  }

  // 4. Pages
  for (const page of d.pages) {
    const pageContent = fileContents(page.file);
    if (pageContent) {
      details.push(`  ✅ ${page.name} page: ${page.file}`);
    } else {
      details.push(`  ❌ ${page.name} page MISSING: ${page.file}`);
      ok = false;
    }
  }

  // 5. Detail page — check action buttons
  const detailFile = d.pages.filter(p => p.name === 'Detail' || p.name.includes('Detail'))[0]?.file;
  const detailContent = fileContents(detailFile);
  if (detailContent) {
    for (const action of d.detailActions) {
      if (detailContent.includes(`'${action}'`)) {
        details.push(`    ✅ Detail action: ${action}`);
      } else {
        details.push(`    ❌ Detail action MISSING: ${action}`);
        ok = false;
      }
    }
    // Special check for inline receive pattern
    if (d.name === 'Purchase Orders' && detailContent.includes('canReceive()')) {
      details.push(`    ✅ Detail action: receive (inline per-line form)`);
    }
  }

  // 6. Routes
  const routeContent = fileContents(d.routeFile);
  if (routeContent) {
    for (const route of d.routes) {
      if (routeContent.includes(`path: '${route}'`)) {
        details.push(`    ✅ Route: ${route}`);
      } else {
        details.push(`    ❌ Route MISSING: ${route}`);
        ok = false;
      }
    }
  } else {
    details.push(`  ❌ Routes file MISSING: ${d.routeFile}`);
    ok = false;
  }

  // 7. Navigation
  const navContent = fileContents('core/navigation/navigation.config.ts');
  if (navContent) {
    if (navContent.includes(d.navRoute)) {
      details.push(`  ✅ Nav entry → ${d.navRoute}`);
    } else {
      details.push(`  ❌ Nav route MISSING: ${d.navRoute}`);
      ok = false;
    }
  } else {
    details.push(`  ❌ Nav config MISSING`);
    ok = false;
  }

  // 8. i18n — check keys exist in en, fr, ar
  for (const lang of ['en', 'fr', 'ar']) {
    const i18nContent = fileContents(`../assets/i18n/${lang}.json`);
    if (!i18nContent) {
      details.push(`  ⚠️  i18n file missing: ${lang}.json`);
      continue;
    }
    // Check the domain i18n prefix has keys (nested JSON, so we check for '"reservations"' etc)
    const prefix = d.i18nPrefix.split('.').pop()!;
    if (i18nContent.includes(`"${prefix}"`)) {
      // Check specific detail keys exist
      const detailKeysPresent = d.detailActions.some(a => i18nContent.includes(`confirm_${a}_title`));
      if (detailKeysPresent) {
        // OK
      } else {
        details.push(`  ⚠️  Some confirm i18n keys missing in ${lang}.json for actions: [${d.detailActions.join(', ')}]`);
      }
    } else {
      details.push(`  ❌ i18n prefix missing in ${lang}.json: ${d.i18nPrefix}`);
      ok = false;
    }
    // Check nav i18n key
    if (i18nContent.includes(`"${d.i18nNavKey}"`)) {
      // nav key OK
    } else {
      details.push(`  ⚠️  Nav i18n key "nav.${d.i18nNavKey}" missing in ${lang}.json`);
    }
  }

  // 9. Permissions in route config
  if (routeContent) {
    for (const role of d.permissions) {
      if (routeContent.includes(role)) {
        // role check present
      } else {
        details.push(`  ⚠️  Role "${role}" not found in route config — may use a different guard pattern`);
      }
    }
  }

  return { ok, details };
}

// ---- Main ----

console.log('========================================================');
console.log('  F7 — FUNCTIONAL COVERAGE AUDIT');
console.log('  Layer completeness per domain (method-name matching)');
console.log('========================================================\n');

const DOMAINS_TO_CHECK = DOMAINS;
const results = DOMAINS_TO_CHECK.map(d => ({ name: d.name, result: checkDomain(d) }));

let allOk = true;
for (const r of results) {
  r.result.details.forEach(d => console.log(d));
  if (!r.result.ok) allOk = false;
}

console.log(`\n  ── ORPHANED CALL CHECK ──`);
const tsSvcContent = fileContents('features/stock/services/transfer.service.ts');
if (tsSvcContent?.includes('/admin/stock/transfers')) {
  const backendFile = resolve(__dirname, '../../../MyStocky_backend/src/main/java/ch/sghaier/mystocky/controllers/AdminTransferController.java');
  if (existsSync(backendFile)) {
    console.log(`  ✅ TransferService.transfer() → /admin/stock/transfers — backed by AdminTransferController.java`);
  } else {
    console.log(`  ⚠️  TransferService.transfer() → /admin/stock/transfers — cannot verify backend (file not found at expected path)`);
  }
}

console.log(`\n  ──────────────────────────────────────`);
const passed = results.filter(r => r.result.ok).length;
const total = results.length;
console.log(`  Domains fully covered: ${passed}/${total}`);
console.log(`  ${allOk ? '✅ ALL DOMAINS PASS' : '⚠️  REVIEW ISSUES ABOVE'}`);
console.log('');
console.log('========================================================');
console.log('  F7 AUDIT COMPLETE');
console.log('========================================================');
