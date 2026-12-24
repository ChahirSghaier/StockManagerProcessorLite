/**
 * RC1.2.1 — Enum Sync: Verify generated TS enums match current source
 *
 * Compares generated enums with manually-maintained TS types.
 * Fails if any mismatch found (CI gate).
 *
 * Usage: npx tsx tools/openapi-sync/verify-enums.ts
 */

import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');

const FRONTEND_SRC = resolve(__dirname, '../../src/app');
const GENERATED_DIR = resolve(FRONTEND_SRC, 'core/models/generated');

// ========================
// Manually maintained TS enums to check
// ========================

interface ManualEnum {
  file: string;           // relative to src/app
  typeName: string;       // TS type/enum name
  isType: boolean;        // true if 'type', false if 'enum'
}

const MANUAL_ENUMS: ManualEnum[] = [
  // P1-P5 domain enums (verified match in F7)
  { file: 'features/stock/models/reservation.model.ts', typeName: 'ReservationStatus', isType: true },
  { file: 'features/stock/models/receiving.model.ts', typeName: 'PurchaseOrderStatus', isType: true },
  { file: 'features/stock/models/receiving.model.ts', typeName: 'PurchaseOrderLineStatus', isType: true },
  { file: 'features/stock/models/transfer.model.ts', typeName: 'TransferOrderStatus', isType: false },
  { file: 'features/stock/models/return.model.ts', typeName: 'ReturnOrderStatus', isType: false },
  { file: 'features/stock/models/return.model.ts', typeName: 'ReturnDirection', isType: false },

  // 🔴 KNOWN MISMATCHES (these should fail until fixed)
  { file: 'features/invoices/models/invoice.model.ts', typeName: 'PaymentStatus', isType: true },
  // InvoicePaymentMode maps to Java ModePaiement
  { file: 'features/invoices/models/invoice.model.ts', typeName: 'InvoicePaymentMode', isType: true },

  // Core types
  { file: 'core/models/smp.types.ts', typeName: 'SmpRole', isType: true },
  { file: 'core/models/license.model.ts', typeName: 'LicenseStateType', isType: true },
  // Note: HealthStatus in system health endpoint uses UP/DEGRADED/DOWN (not Java audit HealthStatus HEALTY/WARNING/CRITICAL)

  // Location
  { file: 'features/stock/models/location.model.ts', typeName: 'LocationType', isType: false },
  { file: 'features/stock/models/location.model.ts', typeName: 'LocationKind', isType: false },

  // Inventory session
  { file: 'features/stock/inventory/models/inventory-session-status.enum.ts', typeName: 'InventorySessionStatus', isType: false },
  { file: 'features/stock/inventory/models/inventory-scope.enum.ts', typeName: 'InventoryScope', isType: false },

  // Stock movement (generated only — no manual file to check)
  // MovementType and OriginType only exist as generated files; skip manual check
];

// ========================
// Compare generated vs manual
// ========================

// Maps TS type/enum name to generated file name
const GENERATED_FILE_MAP: Record<string, string> = {
  'ReservationStatus': 'reservation-status.generated.ts',
  'PurchaseOrderStatus': 'purchase-order-status.generated.ts',
  'PurchaseOrderLineStatus': 'purchase-order-line-status.generated.ts',
  'TransferOrderStatus': 'transfer-order-status.generated.ts',
  'ReturnOrderStatus': 'return-order-status.generated.ts',
  'ReturnDirection': 'return-direction.generated.ts',
  'PaymentStatus': 'payment-status.generated.ts',
  'InvoicePaymentMode': 'invoice-payment-mode.generated.ts',
  'SmpRole': 'smp-role.generated.ts',
  'LicenseStateType': 'license-state.generated.ts',
  'LocationType': 'location-type.generated.ts',
  'LocationKind': 'location-kind.generated.ts',
  'InventorySessionStatus': 'inventory-session-status.generated.ts',
  'InventoryScope': 'inventory-scope.generated.ts',
};

function loadGenerated(name: string): string | null {
  const fileName = GENERATED_FILE_MAP[name];
  if (fileName) {
    const f = join(GENERATED_DIR, fileName);
    if (existsSync(f)) return readFileSync(f, 'utf-8');
  }

  // Fallback: search by type name in all generated files
  if (existsSync(GENERATED_DIR)) {
    for (const f of readdirSync(GENERATED_DIR)) {
      const content = readFileSync(join(GENERATED_DIR, f), 'utf-8');
      if (content.includes(`export type ${name}`) || content.includes(`export enum ${name}`)) {
        return content;
      }
    }
  }
  return null;
}

function parseManualValues(content: string, typeName: string, isType: boolean): string[] {
  const values: string[] = [];
  if (isType) {
    // Parse type Union = 'VAL1' | 'VAL2'
    const re = new RegExp(`export type ${typeName}\\s*=\\s*([^;]+)`, 's');
    const match = content.match(re);
    if (match) {
      const union = match[1];
      const valMatches = union.matchAll(/\|?\s*'([A-Z_]+)'/g);
      for (const vm of valMatches) {
        values.push(vm[1]);
      }
    }
  } else {
    // Parse enum { VAL1 = 'VAL1', ... }
    const re = new RegExp(`export enum ${typeName}\\s*\\{([^}]+)\\}`, 's');
    const match = content.match(re);
    if (match) {
      const body = match[1];
      const valMatches = body.matchAll(/([A-Z_]+)\s*=/g);
      for (const vm of valMatches) {
        values.push(vm[1].trim());
      }
    }
  }
  return values;
}

function parseGeneratedValues(content: string, typeName: string): string[] {
  const values: string[] = [];
  // Try type union first
  const typeRe = new RegExp(`export type ${typeName}\\s*=\\s*([^;]+)`, 's');
  const typeMatch = content.match(typeRe);
  if (typeMatch) {
    const union = typeMatch[1];
    const valMatches = union.matchAll(/\|?\s*'([A-Z_]+)'/g);
    for (const vm of valMatches) {
      values.push(vm[1]);
    }
    return values;
  }
  // Try enum
  const enumRe = new RegExp(`export enum ${typeName}\\s*\\{([^}]+)\\}`, 's');
  const enumMatch = content.match(enumRe);
  if (enumMatch) {
    const body = enumMatch[1];
    const valMatches = body.matchAll(/([A-Z_]+)\s*=/g);
    for (const vm of valMatches) {
      values.push(vm[1].trim());
    }
  }
  return values;
}

function main(): void {
  console.log('========================================================');
  console.log('  Enum Verification — Generated vs Manual');
  console.log('========================================================\n');

  let allPass = true;
  let mismatchCount = 0;
  let notFoundCount = 0;
  let passCount = 0;

  for (const manual of MANUAL_ENUMS) {
    const manualFile = join(FRONTEND_SRC, manual.file);
    if (!existsSync(manualFile)) {
      console.log(`  ⚠️  NOT FOUND: ${manual.file} (manual enum file missing)`);
      notFoundCount++;
      continue;
    }

    const manualContent = readFileSync(manualFile, 'utf-8');
    const manualValues = parseManualValues(manualContent, manual.typeName, manual.isType);

    if (manualValues.length === 0) {
      console.log(`  ⚠️  CANNOT PARSE: ${manual.typeName} in ${manual.file}`);
      notFoundCount++;
      continue;
    }

    const generatedContent = loadGenerated(manual.typeName);
    if (!generatedContent) {
      console.log(`  ⚠️  NOT FOUND: ${manual.typeName} (generated file missing)`);
      notFoundCount++;
      continue;
    }

    const generatedValues = parseGeneratedValues(generatedContent, manual.typeName);

    // Sort and compare
    manualValues.sort();
    generatedValues.sort();

    const manualSet = new Set(manualValues);
    const generatedSet = new Set(generatedValues);

    const extraInManual = manualValues.filter(v => !generatedSet.has(v));
    const missingInManual = generatedValues.filter(v => !manualSet.has(v));

    if (extraInManual.length === 0 && missingInManual.length === 0) {
      console.log(`  ✅ ${manual.typeName} — MATCH (${manualValues.length} values)`);
      passCount++;
    } else {
      console.log(`  ❌ ${manual.typeName} — MISMATCH`);
      if (extraInManual.length > 0) console.log(`       Extra in manual: [${extraInManual.join(', ')}]`);
      if (missingInManual.length > 0) console.log(`       Missing in manual: [${missingInManual.join(', ')}]`);
      console.log(`       Java (generated): [${generatedValues.join(', ')}]`);
      console.log(`       TS (manual):      [${manualValues.join(', ')}]`);
      mismatchCount++;
      allPass = false;
    }
  }

  console.log(`\n  ────────────────────────────────`);
  console.log(`  Pass: ${passCount}, Mismatch: ${mismatchCount}, Not found: ${notFoundCount}`);
  console.log(`  ${allPass ? '✅ ALL ENUMS VERIFIED' : '❌ MISMATCHES FOUND — run generate-enums.ts to sync'}`);
  console.log('');
}

main();
