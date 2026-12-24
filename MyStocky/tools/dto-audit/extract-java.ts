import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { DtoDef, FieldDef } from './types';
import { isJavaEnumType, normalizeJavaType } from './type-mapper';

const BACKEND_DTO_PATTERNS = [
  /src\/main\/java\/.*\/dto\//,
  /src\/main\/java\/.*\/api\.dto\//,
];

interface ParsedFile {
  package: string;
  imports: string[];
  className: string;
  isRecord: boolean;
  hasLombokData: boolean;
  hasLombokGetter: boolean;
  superClass?: string;
  innerClasses: ParsedFile[];
  fields: ParsedJavaField[];
}

interface ParsedJavaField {
  annotations: string[];
  name: string;
  rawType: string;
  hasJsonProperty: boolean;
  jsonName?: string;
}

function isDtoPath(filePath: string): boolean {
  return BACKEND_DTO_PATTERNS.some(p => p.test(filePath.replace(/\\/g, '/')));
}

function isDtoClass(content: string): boolean {
  // Note: no \b before @ — @ is not a word char, so \b doesn't match after \n
  return /(@Data|@Getter|@Setter|public record)\b/.test(content)
    && /^\s*public\s+(class|record)\s+\w+(Response|Request|DTO|Model|Command|Event)/m.test(content);
}

function extractRecordParams(content: string, className: string): ParsedJavaField[] {
  const recordIdx = content.indexOf(`record ${className}`);
  if (recordIdx === -1) return [];
  const openParen = content.indexOf('(', recordIdx);
  if (openParen === -1) return [];

  let depth = 1;
  let closeParen = openParen + 1;
  let inString = false;
  let quoteChar = '';

  while (closeParen < content.length && depth > 0) {
    const char = content[closeParen];
    if (inString) {
      if (char === quoteChar && content[closeParen - 1] !== '\\') {
        inString = false;
      }
    } else if (char === '"' || char === '\'') {
      inString = true;
      quoteChar = char;
    } else if (char === '(') {
      depth++;
    } else if (char === ')') {
      depth--;
    }
    if (depth === 0) break;
    closeParen++;
  }

  if (depth !== 0) return [];
  const recordHeader = content.substring(openParen + 1, closeParen);

  const params: string[] = [];
  let currentParam = '';
  let parenDepth = 0;
  let angleDepth = 0;
  let inStr = false;

  for (let i = 0; i < recordHeader.length; i++) {
    const c = recordHeader[i];
    if (inStr) {
      currentParam += c;
      if (c === '"' && recordHeader[i - 1] !== '\\') inStr = false;
    } else if (c === '"') {
      inStr = true;
      currentParam += c;
    } else if (c === '(') {
      parenDepth++;
      currentParam += c;
    } else if (c === ')') {
      parenDepth--;
      currentParam += c;
    } else if (c === '<') {
      angleDepth++;
      currentParam += c;
    } else if (c === '>') {
      angleDepth--;
      currentParam += c;
    } else if (c === ',' && parenDepth === 0 && angleDepth === 0) {
      params.push(currentParam.trim());
      currentParam = '';
    } else {
      currentParam += c;
    }
  }
  if (currentParam.trim()) params.push(currentParam.trim());

  const fields: ParsedJavaField[] = [];
  for (const param of params) {
    const annotations: string[] = [];
    const annRegex = /@(\w+(?:\([^)]*\))?)/g;
    let match;
    while ((match = annRegex.exec(param)) !== null) {
      annotations.push(match[1]);
    }
    const clean = param.replace(/@\w+(?:\([^)]*\))?/g, '').trim();
    if (!clean) continue;
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      const name = parts[parts.length - 1];
      const type = parts.slice(0, -1).join(' ');
      fields.push({
        name,
        rawType: type,
        annotations,
        hasJsonProperty: annotations.some(a => a.startsWith('JsonProperty')),
        jsonName: extractJsonPropertyValue(annotations),
      });
    }
  }
  return fields;
}

function parseJavaFile(filePath: string, content: string): ParsedFile | null {
  const pkgM = content.match(/^package\s+([\w.]+);/m);
  if (!pkgM) return null;

  const imports: string[] = [];
  const importRe = /^import\s+([\w.*]+);/gm;
  let im;
  while ((im = importRe.exec(content)) !== null) imports.push(im[1]);

  const classM = content.match(/public\s+(?:static\s+)?(?:class|record)\s+(\w+)(?:\s+extends\s+(\w+))?/);
  if (!classM) return null;

  const className = classM[1];
  const isRecord = content.includes(`record ${className}`);
  const hasLombokData = /\b@Data\b/.test(content);
  const hasLombokGetter = /\b@Getter\b/.test(content);
  const superClass = classM[2];

  const fields: ParsedJavaField[] = [];

  if (isRecord) {
    fields.push(...extractRecordParams(content, className));
  } else {
    const fieldLines: string[] = [];
    const lines = content.split('\n');
    let currentAnnotations: string[] = [];
    let inJavadoc = false;

    for (const rawLine of lines) {
      const line = rawLine.trim();

      if (line.startsWith('/**')) { inJavadoc = true; continue; }
      if (inJavadoc) { if (line.includes('*/')) inJavadoc = false; continue; }
      if (line.startsWith('*') || line.startsWith('//')) continue;

      if (line.startsWith('@') && !line.startsWith('@Override') && !line.startsWith('@SuppressWarnings')) {
        const annM = line.match(/^@(\w+(?:\([^)]*\))?)/);
        if (annM) currentAnnotations.push(annM[1]);
        continue;
      }

      const fieldM = line.match(/^(?:private|public)\s+(.+?)\s+(\w+)\s*(?:;|=)/);
      if (fieldM && !line.includes('class ') && !line.includes(' serialVersionUID') && !line.includes('static final') && !line.includes('static long') && !line.includes('transient')) {
        fields.push({
          annotations: [...currentAnnotations],
          name: fieldM[2],
          rawType: fieldM[1],
          hasJsonProperty: currentAnnotations.some(a => a.startsWith('@JsonProperty')),
          jsonName: extractJsonPropertyValue(currentAnnotations),
        });
      }
      currentAnnotations = [];
    }
  }

    function extractInnerClassFields(innerContent: string): ParsedJavaField[] {
    const innerFields: ParsedJavaField[] = [];
    const innerLines = innerContent.split('\n');
    let innerAnnotations: string[] = [];
    let inInnerJavadoc = false;
    for (const rawLine of innerLines) {
      const line = rawLine.trim();
      if (line.startsWith('/**')) { inInnerJavadoc = true; continue; }
      if (inInnerJavadoc) { if (line.includes('*/')) inInnerJavadoc = false; continue; }
      if (line.startsWith('*') || line.startsWith('//')) continue;
      if (line.startsWith('@') && !line.startsWith('@Override')) {
        const annM = line.match(/^@(\w+(?:\([^)]*\))?)/);
        if (annM) innerAnnotations.push(annM[1]);
        continue;
      }
      const fieldM = line.match(/^(?:private|public)\s+(.+?)\s+(\w+)\s*(?:;|=)/);
      if (fieldM && !line.includes('class ') && !line.includes(' serialVersionUID') && !line.includes('static final') && !line.includes('transient')) {
        innerFields.push({
          annotations: [...innerAnnotations],
          name: fieldM[2],
          rawType: fieldM[1],
          hasJsonProperty: innerAnnotations.some(a => a.startsWith('@JsonProperty')),
          jsonName: extractJsonPropertyValue(innerAnnotations),
        });
      }
      innerAnnotations = [];
    }
    return innerFields;
  }

  const innerClasses: ParsedFile[] = [];
  const innerRe = /public\s+static\s+(class|record)\s+(\w+)(?:\s+extends\s+(\w+))?/g;
  let icm;
  while ((icm = innerRe.exec(content)) !== null) {
    const innerName = icm[2];
    const innerStart = icm.index;
    let depth = 0;
    let braceStart = content.indexOf('{', innerStart);
    if (braceStart === -1) continue;
    let braceEnd = braceStart;
    for (let i = braceStart; i < content.length; i++) {
      if (content[i] === '{') depth++;
      else if (content[i] === '}') { depth--; if (depth === 0) { braceEnd = i; break; } }
    }
    const innerContent = content.substring(innerStart, braceEnd + 1);
    innerClasses.push({
      package: pkgM[1], imports, className: innerName,
      isRecord: innerContent.includes(`record ${innerName}`),
      hasLombokData: /\b@Data\b/.test(innerContent),
      hasLombokGetter: /\b@Getter\b/.test(innerContent),
      innerClasses: [], fields: extractInnerClassFields(innerContent),
    });
  }

  return { package: pkgM[1], imports, className, isRecord, hasLombokData, hasLombokGetter, superClass, innerClasses, fields };
}

function extractJsonPropertyValue(annotations: string[]): string | undefined {
  for (const a of annotations) {
    const m = a.match(/@JsonProperty\s*\(\s*["']([^"']+)["']\s*\)/);
    if (m) return m[1];
  }
  return undefined;
}

function toFieldDef(f: ParsedJavaField, imports: string[]): FieldDef {
  const normalized = normalizeJavaType(f.rawType);
  const baseType = normalized.baseType;
  const isEnum = isJavaEnumType(baseType) && !imports.some(i => i.endsWith('.' + baseType) && !i.includes('.enum.') && !i.includes('.entities.'));
  const isImportEnum = imports.some(i => i.endsWith('.' + baseType) && (i.includes('.entities.') || i.includes('.enums.')));
  const hasNullable = f.annotations.some(a => a === '@Nullable' || a === '@jakarta.annotation.Nullable');
  const hasNotNull = f.annotations.some(a => a.startsWith('@NotNull') || a.startsWith('@NotBlank') || a.startsWith('@NotEmpty'));

  return {
    name: f.name,
    jsonName: f.jsonName,
    type: normalized.baseType,
    nullable: !hasNotNull || hasNullable,
    isCollection: normalized.isCollection,
    collectionValueType: normalized.collectionValueType,
    isEnum: isEnum || isImportEnum,
    isNestedObject: !isEnum && !isImportEnum && /^[A-Z]/.test(baseType) && !['String', 'Integer', 'Long', 'Boolean', 'Double', 'BigDecimal', 'BigInteger', 'Object', 'LocalDate', 'LocalDateTime', 'Date'].includes(baseType),
    nestedType: /^[A-Z]/.test(baseType) && !['String', 'Integer', 'Long', 'Boolean', 'Double', 'BigDecimal', 'BigInteger', 'Object', 'LocalDate', 'LocalDateTime', 'Date'].includes(baseType) ? baseType : undefined,
    annotations: f.annotations,
  };
}

function toDtoDef(file: ParsedFile, filePath: string): DtoDef {
  return {
    name: file.className,
    source: 'java',
    filePath: filePath,
    pattern: file.isRecord ? 'record' : 'data-class',
    fields: file.fields.map(f => toFieldDef(f, file.imports)),
    isInnerClass: false,
  };
}

export function extractJavaDtos(backendDir: string): DtoDef[] {
  const results: DtoDef[] = [];

  function walk(dir: string) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.java') && isDtoPath(full)) {
        const content = readFileSync(full, 'utf-8');
        if (!isDtoClass(content)) continue;
        const parsed = parseJavaFile(full, content);
        if (parsed) {
          results.push(toDtoDef(parsed, full.replace(backendDir, '').replace(/\\/g, '/')));
          for (const inner of parsed.innerClasses) {
            results.push({
              name: inner.className,
              source: 'java',
              filePath: full.replace(backendDir, '').replace(/\\/g, '/') + `#${inner.className}`,
              pattern: inner.isRecord ? 'record' : 'data-class',
              fields: [],
              isInnerClass: true,
              parentClass: parsed.className,
            });
          }
        }
      }
    }
  }

  walk(backendDir);
  return results;
}
