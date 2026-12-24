import { DtoDef, DtoMatch, AuditReport, FieldMatch } from './types';
import { mapJavaTypeToTs } from './type-mapper';

// ---- Name normalization ----

function normalizeDtoName(name: string): string {
  return name
    .replace(/^Create/, '')
    .replace(/^Update/, '')
    .replace(/Request$/, '')
    .replace(/Response$/, '')
    .replace(/Command$/, '')
    .replace(/DTO$/, '')
    .replace(/Info$/, '')
    .replace(/^I/, '');
}

// ---- Matching ----

function findMatchingTsDto(javaName: string, tsDtos: DtoDef[]): DtoDef | null {
  const exact = tsDtos.find(d => d.name === javaName);
  if (exact) return exact;
  const norm = normalizeDtoName(javaName);
  return tsDtos.find(d => normalizeDtoName(d.name) === norm && d.name !== javaName) || null;
}

function findMatchingJavaDto(tsName: string, javaDtos: DtoDef[]): DtoDef | null {
  const exact = javaDtos.find(d => d.name === tsName);
  if (exact) return exact;
  const norm = normalizeDtoName(tsName);
  return javaDtos.find(d => normalizeDtoName(d.name) === norm && d.name !== tsName) || null;
}

function fuzzyMatch(javaDto: DtoDef, tsDto: DtoDef): boolean {
  if (javaDto.name === tsDto.name) return true;
  const jNorm = normalizeDtoName(javaDto.name);
  const tNorm = normalizeDtoName(tsDto.name);
  return jNorm === tNorm && jNorm.length > 0;
}

// ---- Compare ----

// Known TS enum types — auto-populated from typeAliases, with hardcoded fallback
const KNOWN_TS_ENUMS = new Set([
  'InventorySessionStatus', 'InventoryScope', 'ReservationStatus',
  'PurchaseOrderStatus', 'PurchaseOrderLineStatus', 'TransferOrderStatus',
  'ReturnOrderStatus', 'ReturnDirection', 'PaymentStatus', 'InvoicePaymentMode',
  'FactureStatus', 'FactureNature', 'SmpRole', 'Gender', 'OriginType',
  'MovementType', 'InventoryAdjustmentReason', 'InventorySessionLineStatus',
  'WarehouseType', 'NotificationType', 'SetupStep', 'LicenseState',
  'SalesOrderStatus', 'CashStatus', 'CashEventType', 'SessionStatus',
  'LocationType', 'LocationKind', 'CertificationStatus', 'HealthStatus',
]);

function populateKnownTsEnums(typeAliases: Map<string, string[]>): void {
  for (const [name] of typeAliases) {
    KNOWN_TS_ENUMS.add(name);
  }
}

function isStringUnionType(typeText: string): boolean {
  return /^'[^']*'\s*\|/.test(typeText.trim());
}

function compareFields(javaField: FieldDef | null, tsField: FieldDef | null): FieldMatch {
  if (!javaField && !tsField) return { javaField: null, tsField: null, status: 'match' };
  if (!tsField) return { javaField, tsField: null, status: 'missing-ts', details: `Field '${javaField!.name}' exists in Java but not in TypeScript` };
  if (!javaField) return { javaField: null, tsField, status: 'missing-java', details: `Field '${tsField.name}' exists in TypeScript but not in Java` };

  const jType = mapJavaTypeToTs(javaField.type);
  const tRaw = tsField.type;
  const tClean = tRaw.replace(/\s*\|\s*(null|undefined)\s*/g, '').trim();

  // Type mismatch (skip special cases below)
  if (jType !== tClean && !isCompatibleType(javaField, tsField)) {
    // TS string union type (e.g., 'OPEN' | 'CLOSED') is compatible with Java String
    if (jType === 'string' && isStringUnionType(tClean)) {
      return { javaField, tsField, status: 'match' };
    }
    // Java record stores enum as String - TS uses typed enum: OK, skip
    const tsEnumRoot = tClean.replace(/\[\]$/, '');
    if (jType === 'string' && KNOWN_TS_ENUMS.has(tsEnumRoot)) {
      return { javaField, tsField, status: 'match' };
    }
    return { javaField, tsField, status: 'type-mismatch', details: `Java '${javaField.type}' vs TS '${tsField.type}'` };
  }

  // Collection mismatch
  if (javaField.isCollection !== tsField.isCollection) {
    return { javaField, tsField, status: 'collection-mismatch', details: `Java collection=${javaField.isCollection} vs TS collection=${tsField.isCollection}` };
  }

  // Enum mismatch: only flag if Java is NOT a String field (records store enums as String)
  if (javaField.isEnum !== tsField.isEnum) {
    if (!(javaField.type === 'String' && tsField.isEnum)) {
      return { javaField, tsField, status: 'enum-mismatch', details: `Java ${javaField.isEnum ? 'enum' : 'non-enum'} vs TS ${tsField.isEnum ? 'enum' : 'non-enum'}` };
    }
  }

  // Nullability: only flag when one side is EXPLICITLY required vs the other is EXPLICITLY optional
  // If Java field has no nullability annotations, treat as unknown (don't flag)
  const jHasNullAnnotation = javaField.annotations.some(a =>
    a.startsWith('@NotNull') || a.startsWith('@NotBlank') || a.startsWith('@NotEmpty') ||
    a.startsWith('@Nullable') || a.startsWith('@jakarta.annotation.Nullable')
  );
  if (jHasNullAnnotation && javaField.nullable !== tsField.nullable) {
    return { javaField, tsField, status: 'nullability-mismatch', details: `Java nullable=${javaField.nullable} vs TS nullable=${tsField.nullable}` };
  }

  return { javaField, tsField, status: 'match' };
}

function isCompatibleType(java: FieldDef, ts: FieldDef): boolean {
  const jMap = mapJavaTypeToTs(java.type);
  const tBase = ts.type.replace(/\s*\|\s*(null|undefined)\s*/g, '').replace(/\[\]/g, '').replace(/^Array<(.+)>$/, '$1').trim();
  return jMap === tBase || jMap.toLowerCase() === tBase.toLowerCase();
}

function compareDtos(javaDto: DtoDef, tsDto: DtoDef): DtoMatch {
  const javaFields = new Map(javaDto.fields.map(f => [f.jsonName || f.name, f]));
  const tsFields = new Map(tsDto.fields.map(f => [f.name, f]));

  const allFieldNames = new Set([...javaFields.keys(), ...tsFields.keys()]);
  const fieldMatches: FieldMatch[] = [];

  for (const fieldName of allFieldNames) {
    const jf = javaFields.get(fieldName) || null;
    const tf = tsFields.get(fieldName) || null;
    fieldMatches.push(compareFields(jf, tf));
  }

  const issues = fieldMatches.filter(f => f.status !== 'match');
  const coverage = fieldMatches.length > 0
    ? Math.round(((fieldMatches.length - issues.length) / fieldMatches.length) * 100)
    : 100;

  let status: DtoMatch['status'] = 'perfect';
  if (issues.length === 0) status = 'perfect';
  else if (coverage >= 80) status = 'warning';
  else status = 'mismatch';

  return { javaDto, tsDto, name: javaDto.name, fieldMatches, status, coverage };
}

// ---- Report ----

export function generateReport(javaDtos: DtoDef[], tsDtos: DtoDef[], typeAliases: Map<string, string[]> = new Map()): AuditReport {
  populateKnownTsEnums(typeAliases);
  const tsMap = new Map(tsDtos.map(d => [d.name, d]));

  // Match by exact name first, then fuzzy
  const matched: DtoMatch[] = [];
  const usedJava = new Set<string>();
  const usedTs = new Set<string>();

  for (const jdto of javaDtos) {
    const tdto = findMatchingTsDto(jdto.name, tsDtos);
    if (tdto && fuzzyMatch(jdto, tdto)) {
      matched.push(compareDtos(jdto, tdto));
      usedJava.add(jdto.name);
      usedTs.add(tdto.name);
    }
  }

  const unmatchedJava = javaDtos.filter(d => !usedJava.has(d.name));
  const unmatchedTs = tsDtos.filter(d => !usedTs.has(d.name));

  let perfect = 0, warning = 0, mismatch = 0;
  let fieldComparisons = 0, fieldMatches = 0, fieldIssues = 0;

  for (const m of matched) {
    fieldComparisons += m.fieldMatches.length;
    fieldMatches += m.fieldMatches.filter(f => f.status === 'match').length;
    fieldIssues += m.fieldMatches.filter(f => f.status !== 'match').length;
    switch (m.status) {
      case 'perfect': perfect++; break;
      case 'warning': warning++; break;
      case 'mismatch': mismatch++; break;
    }
  }

  const totalCompared = matched.length;
  const totalCoverage = fieldComparisons > 0 ? Math.round((fieldMatches / fieldComparisons) * 100) : 100;

  return {
    timestamp: new Date().toISOString(),
    javaDtos: javaDtos.length,
    tsDtos: tsDtos.length,
    matched: totalCompared,
    perfect,
    warning,
    mismatch,
    missingTs: unmatchedJava.length - matched.filter(m => m.status === 'missing-ts').length,
    missingJava: unmatchedTs.length,
    fieldComparisons,
    fieldMatches,
    fieldIssues,
    totalCoverage,
    dtoMatches: matched,
    unmatchedJava,
    unmatchedTs,
  };
}

export function printReport(report: AuditReport): void {
  const OK = '✅';
  const W = '⚠️';
  const E = '❌';

  console.log('========================================================');
  console.log('  DTO SYNCHRONIZATION AUDIT REPORT');
  console.log('  Java ↔ TypeScript');
  console.log('========================================================\n');

  console.log(`  Java DTOs found:       ${String(report.javaDtos).padStart(4)}`);
  console.log(`  TypeScript interfaces:  ${String(report.tsDtos).padStart(4)}`);
  console.log(`  Matched by name:        ${String(report.matched).padStart(4)}`);
  console.log(`  ── Perfect match:       ${String(report.perfect).padStart(4)} ${OK}`);
  console.log(`  ── With warnings:       ${String(report.warning).padStart(4)} ${W}`);
  console.log(`  ── Mismatched:          ${String(report.mismatch).padStart(4)} ${E}`);
  console.log(`  Java-only (no TS):      ${String(report.unmatchedJava.length).padStart(4)}`);
  console.log(`  TS-only (no Java):      ${String(report.unmatchedTs.length).padStart(4)}`);
  console.log(`  Field comparisons:      ${String(report.fieldComparisons).padStart(4)}`);
  console.log(`  Field matches:          ${String(report.fieldMatches).padStart(4)} ${OK}`);
  console.log(`  Field issues:           ${String(report.fieldIssues).padStart(4)} ${report.fieldIssues > 0 ? E : OK}`);
  console.log(`  Coverage:               ${String(report.totalCoverage).padStart(3)}%\n`);

  if (report.matched > 0) {
    console.log('  ──── MATCHED DTO DETAIL ────\n');

    for (const match of report.dtoMatches) {
      const icon = match.status === 'perfect' ? OK : match.status === 'warning' ? W : E;
      const issues = match.fieldMatches.filter(f => f.status !== 'match');
      console.log(`  ${icon} ${match.name} — ${match.coverage}% (${match.status})`);

      for (const fm of match.fieldMatches) {
        if (fm.status === 'match') continue;
        const fmIcon = fm.status === 'type-mismatch' || fm.status === 'missing-ts' || fm.status === 'collection-mismatch' || fm.status === 'enum-mismatch' ? E : W;
        const fieldLabel = fm.javaField?.jsonName || fm.javaField?.name || fm.tsField?.name || '?';
        console.log(`       ${fmIcon} ${fieldLabel} — ${fm.status}${fm.details ? ': ' + fm.details : ''}`);
      }
    }
  }

  if (report.unmatchedJava.length > 0) {
    console.log(`\n  ${W} Java-only DTOs (${report.unmatchedJava.length} — no matching TS interface):`);
    for (const d of report.unmatchedJava) {
      console.log(`       ${d.name} (${d.filePath})`);
    }
  }

  if (report.unmatchedTs.length > 0) {
    console.log(`\n  ${W} TS-only interfaces (${report.unmatchedTs.length} — no matching Java DTO):`);
    for (const d of report.unmatchedTs) {
      console.log(`       ${d.name} (${d.filePath})`);
    }
  }

  const passed = report.matched === 0 || (report.mismatch === 0 && report.fieldIssues === 0);
  console.log(`\n  ──────────────────────────────────────`);
  console.log(`  Coverage: ${report.totalCoverage}% — ${report.totalCoverage >= 95 ? 'PASS' : report.totalCoverage >= 80 ? 'WARNING' : 'INFO'}`);
  console.log('  AUDIT COMPLETE\n');
}
