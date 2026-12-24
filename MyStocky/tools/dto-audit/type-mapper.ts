const JAVA_TO_TS: [RegExp, string][] = [
  [/^String$/, 'string'],
  [/^(int|long|Integer|Long)$/, 'number'],
  [/^(double|Double|float|Float)$/, 'number'],
  [/^(BigDecimal|BigInteger)$/, 'number'],
  [/^(boolean|Boolean)$/, 'boolean'],
  [/^(LocalDate|LocalDateTime|LocalTime|Date|Instant)$/, 'string'],
  [/^byte\[\]$/, 'string'],
  [/^(Object|Object\[\])$/, 'unknown'],
];

export function mapJavaTypeToTs(javaType: string): string {
  const clean = javaType.replace(/^@\w+\s+/, '').trim();
  for (const [pattern, ts] of JAVA_TO_TS) {
    if (pattern.test(clean)) return ts;
  }
  return clean;
}

export function javaCollectionValueType(rawType: string): string | null {
  const m = rawType.match(/^(?:List|Set|Collection|ArrayList)<(.+)>$/);
  return m ? m[1].trim() : null;
}

export function tsArrayValueType(rawType: string): string | null {
  const m = rawType.match(/^(.+)\[\]$/);
  if (m) return m[1].trim();
  const m2 = rawType.match(/^Array<(.+)>$/);
  return m2 ? m2[1].trim() : null;
}

export function tsRecordValueType(rawType: string): string | null {
  const m = rawType.match(/^Record<string,\s*(.+)>$/);
  return m ? m[1].trim() : null;
}

const JAVA_PRIMITIVE_WRAPPERS = new Set([
  'String', 'Integer', 'Long', 'Double', 'Float', 'Boolean', 'Byte', 'Short', 'Character',
  'Object', 'BigDecimal', 'BigInteger',
  'LocalDate', 'LocalDateTime', 'LocalTime', 'Date', 'Instant', 'UUID', 'Void'
]);

export function isJavaEnumType(type: string): boolean {
  return /^[A-Z][A-Za-z0-9]*$/.test(type) && !JAVA_PRIMITIVE_WRAPPERS.has(type);
}

export function normalizeJavaType(raw: string): { baseType: string; isCollection: boolean; collectionValueType?: string } {
  const cleaned = raw.replace(/^@\w+\s+/, '').trim();
  const collType = javaCollectionValueType(cleaned);
  if (collType) {
    const inner = normalizeJavaType(collType);
    return { baseType: inner.baseType, isCollection: true, collectionValueType: inner.baseType };
  }
  if (cleaned.startsWith('Map<')) {
    const mapM = cleaned.match(/^Map<String,\s*(.+)>$/);
    if (mapM) {
      const inner = normalizeJavaType(mapM[1]);
      return { baseType: `Record<string, ${inner.baseType}>`, isCollection: false };
    }
    return { baseType: 'Record<string, unknown>', isCollection: false };
  }
  if (cleaned.endsWith('[]')) {
    const inner = normalizeJavaType(cleaned.slice(0, -2));
    return { baseType: inner.baseType, isCollection: true, collectionValueType: inner.baseType };
  }
  return { baseType: cleaned, isCollection: false };
}
