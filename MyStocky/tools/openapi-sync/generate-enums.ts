/**
 * RC1.2.1 — Enum Sync: Java → TypeScript enum generator
 *
 * Reads Java enum source files directly and generates TypeScript enum/type files.
 * Java source is the single source of truth.
 *
 * Usage: npx tsx tools/openapi-sync/generate-enums.ts
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, resolve, relative } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');

const BACKEND_SRC = resolve(__dirname, '../../../MyStocky_backend/src/main/java');
const FRONTEND_SRC = resolve(__dirname, '../../src/app');
const OUTPUT_DIR = resolve(__dirname, '../../src/app/core/models/generated');
const LOG_FILE = resolve(__dirname, 'enum-sync-report.md');

// ========================
// 1. Java Enum Parser
// ========================

interface JavaEnum {
  filePath: string;        // full Java path
  packageName: string;     // e.g. ch.sghaier.mystocky.entities.facture
  enumName: string;        // e.g. PaymentStatus
  values: string[];        // e.g. ['UNPAID', 'PARTIALLY_PAID', 'PAID', ...]
}

function findAllJavaEnumFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = readdirRecursive(dir);
  for (const entry of entries) {
    if (entry.endsWith('.java')) {
      const content = readFileSync(entry, 'utf-8');
      if (content.includes('public enum ') || content.includes('enum ')) {
        results.push(entry);
      }
    }
  }
  return results;
}

function readdirRecursive(dir: string): string[] {
  const entries: string[] = [];
  try {
    const list = readdirSync(dir);
    for (const item of list) {
      const full = join(dir, item);
      if (existsSync(full)) {
        try {
          if (statSync(full).isDirectory()) {
            entries.push(...readdirRecursive(full));
          } else {
            entries.push(full);
          }
        } catch { /* skip unreadable */ }
      }
    }
  } catch { /* skip */ }
  return entries;
}

import { readdirSync, statSync } from 'fs';

function parseJavaEnum(filePath: string): JavaEnum | null {
  const content = readFileSync(filePath, 'utf-8');

  // Extract package name
  const pkgMatch = content.match(/package\s+([\w.]+);/);
  if (!pkgMatch) return null;
  const packageName = pkgMatch[1];

  // Extract enum name (handles public enum and plain enum)
  const enumMatch = content.match(/(?:public\s+)?enum\s+(\w+)/);
  if (!enumMatch) return null;
  const enumName = enumMatch[1];

  // Skip inner enums and non-domain enums
  // We only want top-level "public enum" declarations
  if (!content.includes('public enum ' + enumName)) return null;

  // Extract enum values: constants are always before the first ';' that terminates the constant list
  const values: string[] = [];
  const bodyMatch = content.match(/\{([^}]+)\}/s);
  if (!bodyMatch) return null;

  let body = bodyMatch[1];

  // Find the ';' that separates enum constants from methods/fields
  // Constants are comma-separated before the first ';'
  const semiIdx = body.indexOf(';');
  const constantSection = semiIdx >= 0 ? body.substring(0, semiIdx) : body;

  // Parse constants: split by comma, trim, take UPPER_CASE names
  const parts = constantSection.split(',');
  for (const part of parts) {
    const trimmed = part.trim();
    const valMatch = trimmed.match(/^([A-Z][A-Z_0-9]*)/);
    if (valMatch) {
      values.push(valMatch[1]);
    }
  }

  if (values.length === 0) return null;

  return { filePath, packageName, enumName, values };
}

// ========================
// 2. Java → TS Mapping
// ========================

interface EnumMapping {
  javaEnum: string;           // Java enum name
  javaPackage: string;        // Java package (for filtering)
  tsName: string;             // TS type/enum name
  tsFile: string;             // output filename (without path)
  generateAs: 'enum' | 'type'; // 'enum' if numeric/string enum, 'type' if string union
  onlyDomain?: boolean;       // skip if internal/implementation detail
}

// Maps every relevant Java enum to its TS equivalent
const ENUM_MAP: EnumMapping[] = [
  // === P1-P5 Domain Enums (verified in F7) ===
  { javaEnum: 'ReservationStatus', javaPackage: 'inventory.domain.reservation', tsName: 'ReservationStatus', tsFile: 'reservation-status.generated.ts', generateAs: 'type', onlyDomain: true },
  { javaEnum: 'PurchaseOrderStatus', javaPackage: 'procurement.domain', tsName: 'PurchaseOrderStatus', tsFile: 'purchase-order-status.generated.ts', generateAs: 'type', onlyDomain: true },
  { javaEnum: 'PurchaseOrderLineStatus', javaPackage: 'procurement.domain', tsName: 'PurchaseOrderLineStatus', tsFile: 'purchase-order-line-status.generated.ts', generateAs: 'type', onlyDomain: true },
  { javaEnum: 'TransferOrderStatus', javaPackage: 'transfer.domain', tsName: 'TransferOrderStatus', tsFile: 'transfer-order-status.generated.ts', generateAs: 'enum', onlyDomain: true },
  { javaEnum: 'ReturnOrderStatus', javaPackage: 'returns.domain', tsName: 'ReturnOrderStatus', tsFile: 'return-order-status.generated.ts', generateAs: 'enum', onlyDomain: true },
  { javaEnum: 'ReturnDirection', javaPackage: 'returns.domain', tsName: 'ReturnDirection', tsFile: 'return-direction.generated.ts', generateAs: 'enum', onlyDomain: true },

  // === 🔴 P1 Mismatches (Payment, Invoice, Roles) ===
  { javaEnum: 'PaymentStatus', javaPackage: 'entities.facture', tsName: 'PaymentStatus', tsFile: 'payment-status.generated.ts', generateAs: 'type' },
  { javaEnum: 'ModePaiement', javaPackage: 'entities.facture', tsName: 'ModePaiement', tsFile: 'mode-paiement.generated.ts', generateAs: 'type' },
  { javaEnum: 'ModePaiement', javaPackage: 'entities.facture', tsName: 'InvoicePaymentMode', tsFile: 'invoice-payment-mode.generated.ts', generateAs: 'type' },
  { javaEnum: 'FactureStatus', javaPackage: 'entities.facture', tsName: 'FactureStatus', tsFile: 'facture-status.generated.ts', generateAs: 'type' },
  { javaEnum: 'FactureNature', javaPackage: 'entities.facture', tsName: 'FactureNature', tsFile: 'facture-nature.generated.ts', generateAs: 'type' },
  { javaEnum: 'UserRole', javaPackage: 'entities.users', tsName: 'SmpRole', tsFile: 'smp-role.generated.ts', generateAs: 'type' },
  { javaEnum: 'Gender', javaPackage: 'entities.users', tsName: 'Gender', tsFile: 'gender.generated.ts', generateAs: 'type' },

  // === 🟡 Missing TS Enums ===
  { javaEnum: 'OriginType', javaPackage: 'inventory.domain.enums', tsName: 'OriginType', tsFile: 'origin-type.generated.ts', generateAs: 'type' },
  { javaEnum: 'MovementType', javaPackage: 'inventory.domain.enums', tsName: 'MovementType', tsFile: 'movement-type.generated.ts', generateAs: 'type' },
  { javaEnum: 'InventoryAdjustmentReason', javaPackage: 'inventory.domain.session', tsName: 'InventoryAdjustmentReason', tsFile: 'inventory-adjustment-reason.generated.ts', generateAs: 'type' },
  { javaEnum: 'InventorySessionStatus', javaPackage: 'inventory.domain.session', tsName: 'InventorySessionStatus', tsFile: 'inventory-session-status.generated.ts', generateAs: 'enum' },
  { javaEnum: 'InventorySessionLineStatus', javaPackage: 'inventory.domain.session', tsName: 'InventorySessionLineStatus', tsFile: 'inventory-session-line-status.generated.ts', generateAs: 'type' },
  { javaEnum: 'InventoryScope', javaPackage: 'inventory.domain.session', tsName: 'InventoryScope', tsFile: 'inventory-scope.generated.ts', generateAs: 'enum' },
  { javaEnum: 'WarehouseType', javaPackage: 'inventory.domain.enums', tsName: 'WarehouseType', tsFile: 'warehouse-type.generated.ts', generateAs: 'type' },
  { javaEnum: 'NotificationType', javaPackage: 'entities', tsName: 'NotificationType', tsFile: 'notification-type.generated.ts', generateAs: 'type' },
  { javaEnum: 'SetupStep', javaPackage: 'entities.config', tsName: 'SetupStep', tsFile: 'setup-step.generated.ts', generateAs: 'type' },
  { javaEnum: 'LicenseState', javaPackage: 'entities.config', tsName: 'LicenseStateType', tsFile: 'license-state.generated.ts', generateAs: 'type' },
  { javaEnum: 'SalesOrderStatus', javaPackage: 'sales.domain', tsName: 'SalesOrderStatus', tsFile: 'sales-order-status.generated.ts', generateAs: 'type' },

  // === POS / Cash ===
  { javaEnum: 'CashStatus', javaPackage: 'dto.pos', tsName: 'CashStatus', tsFile: 'cash-status.generated.ts', generateAs: 'type' },
  { javaEnum: 'CashEventType', javaPackage: 'dto.pos', tsName: 'CashEventType', tsFile: 'cash-event-type.generated.ts', generateAs: 'type' },
  { javaEnum: 'SessionStatus', javaPackage: 'domain.entity', tsName: 'SessionStatus', tsFile: 'session-status.generated.ts', generateAs: 'type' },

  // === Location ===
  { javaEnum: 'LocationType', javaPackage: 'domain.location', tsName: 'LocationType', tsFile: 'location-type.generated.ts', generateAs: 'enum' },
  { javaEnum: 'LocationKind', javaPackage: 'domain.location', tsName: 'LocationKind', tsFile: 'location-kind.generated.ts', generateAs: 'enum' },

  // === Certifications ===
  { javaEnum: 'CertificationStatus', javaPackage: 'inventory.internal', tsName: 'CertificationStatus', tsFile: 'certification-status.generated.ts', generateAs: 'type' },

  // === Audit / Health ===
  { javaEnum: 'HealthStatus', javaPackage: 'dto.audit', tsName: 'HealthStatus', tsFile: 'health-status.generated.ts', generateAs: 'type' },
];

// ========================
// 3. TS Code Generator
// ========================

function generateTypeEnum(tsName: string, values: string[]): string {
  const union = values.map(v => `  | '${v}'`).join('\n');
  return `// GENERATED — DO NOT EDIT MANUALLY\n// Source: Java enum ${'TODO'}\n\nexport type ${tsName} =\n${union};\n`;
}

function generateConstEnum(tsName: string, values: string[]): string {
  const members = values.map(v => `  ${v} = '${v}'`).join(',\n');
  return `// GENERATED — DO NOT EDIT MANUALLY\n// Source: Java enum ${'TODO'}\n\nexport enum ${tsName} {\n${members},\n}\n`;
}

// ========================
// 4. Main
// ========================

function main(): void {
  // Ensure output directory exists
  if (!existsSync(OUTPUT_DIR)) {
    mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  // Find all Java enum files
  const allEnumFiles = findAllJavaEnumFiles(BACKEND_SRC);
  const javaEnums: JavaEnum[] = [];

  for (const file of allEnumFiles) {
    const parsed = parseJavaEnum(file);
    if (parsed) {
      javaEnums.push(parsed);
    }
  }

  console.log(`Found ${javaEnums.length} Java enum declarations in ${BACKEND_SRC}`);

  // Build lookup: javaEnumName → JavaEnum
  const javaEnumMap = new Map<string, JavaEnum>();
  // Index by name — if multiple, take the domain one (prefer inventory.domain over entities)
  for (const je of javaEnums) {
    const existing = javaEnumMap.get(je.enumName);
    if (!existing || je.packageName.includes('domain')) {
      javaEnumMap.set(je.enumName, je);
    }
  }

  // Generate each mapped enum
  let generatedCount = 0;
  let notFound = 0;

  for (const mapping of ENUM_MAP) {
    const javaEnum = javaEnumMap.get(mapping.javaEnum)
      || javaEnums.find(je => je.enumName === mapping.javaEnum && je.packageName.includes(mapping.javaPackage));
    if (!javaEnum) {
      console.log(`  ⚠️  NOT FOUND: ${mapping.javaEnum} (package: ${mapping.javaPackage})`);
      notFound++;
      continue;
    }
    const ts = generateOutput(mapping, javaEnum);
    if (ts) {
      writeFileSync(join(OUTPUT_DIR, mapping.tsFile), ts, 'utf-8');
      generatedCount++;
      console.log(`  ✅ Generated: ${mapping.javaEnum} → ${mapping.tsFile}`);
    }
  }

  console.log(`\nGenerated: ${generatedCount}, Not found: ${notFound}`);
  console.log(`Output: ${OUTPUT_DIR}/`);
}

function generateOutput(mapping: EnumMapping, javaEnum: JavaEnum): string | null {
  const srcPath = relative(BACKEND_SRC, javaEnum.filePath).replace(/\\/g, '/');
  const comment = `// Source: ${srcPath}\n`;

  const values = javaEnum.values;

  if (mapping.generateAs === 'enum') {
    const members = values.map(v => `  ${v} = '${v}'`).join(',\n');
    return `// GENERATED — DO NOT EDIT MANUALLY\n${comment}\nexport enum ${mapping.tsName} {\n${members},\n}\n`;
  } else {
    const union = values.map(v => `  | '${v}'`).join('\n');
    return `// GENERATED — DO NOT EDIT MANUALLY\n${comment}\nexport type ${mapping.tsName} =\n${union};\n`;
  }
}

main();
