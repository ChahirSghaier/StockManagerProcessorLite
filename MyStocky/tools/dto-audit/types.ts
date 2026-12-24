export interface FieldDef {
  name: string;
  jsonName?: string;
  type: string;
  nullable: boolean;
  isCollection: boolean;
  collectionValueType?: string;
  isEnum: boolean;
  isNestedObject: boolean;
  nestedType?: string;
  annotations: string[];
}

export interface DtoDef {
  name: string;
  source: 'java' | 'typescript';
  filePath: string;
  pattern: 'data-class' | 'record' | 'interface' | 'type';
  fields: FieldDef[];
  isInnerClass: boolean;
  parentClass?: string;
}

export interface TypeMapping {
  javaType: string;
  tsType: string;
  confidence: 'exact' | 'likely' | 'unknown';
}

export interface FieldMatch {
  javaField: FieldDef | null;
  tsField: FieldDef | null;
  status: 'match' | 'missing-ts' | 'missing-java' | 'type-mismatch' | 'nullability-mismatch' | 'collection-mismatch' | 'enum-mismatch' | 'nested-mismatch';
  details?: string;
}

export interface DtoMatch {
  javaDto: DtoDef | null;
  tsDto: DtoDef | null;
  name: string;
  fieldMatches: FieldMatch[];
  status: 'perfect' | 'warning' | 'mismatch' | 'missing-ts' | 'missing-java';
  coverage: number;
}

export interface AuditReport {
  timestamp: string;
  javaDtos: number;
  tsDtos: number;
  matched: number;
  perfect: number;
  warning: number;
  mismatch: number;
  missingTs: number;
  missingJava: number;
  fieldComparisons: number;
  fieldMatches: number;
  fieldIssues: number;
  totalCoverage: number;
  dtoMatches: DtoMatch[];
  unmatchedJava: DtoDef[];
  unmatchedTs: DtoDef[];
}
