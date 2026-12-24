import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import * as ts from 'typescript';
import { DtoDef, FieldDef } from './types';

const FRONTEND_DIR = resolve(__dirname, '../../src/app');

function isModelFile(name: string): boolean {
  return /\.(model|models|types)\.ts$/.test(name) && !name.endsWith('.spec.ts') && !name.endsWith('.generated.ts');
}

function tsTypeToString(typeNode: ts.TypeNode | undefined, sourceFile: ts.SourceFile): string {
  if (!typeNode) return 'unknown';
  return typeNode.getText(sourceFile);
}

function extractInterfaces(filePath: string): DtoDef[] {
  const content = readFileSync(filePath, 'utf-8');
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
  const results: DtoDef[] = [];

  function visit(node: ts.Node) {
    if (ts.isInterfaceDeclaration(node)) {
      const name = node.name.text;
      const fields: FieldDef[] = [];
      let parentClass: string | undefined;

      if (node.heritageClauses) {
        for (const clause of node.heritageClauses) {
          if (clause.token === ts.SyntaxKind.ExtendsKeyword) {
            for (const type of clause.types) {
              parentClass = type.expression.getText(sourceFile);
            }
          }
        }
      }

      for (const member of node.members) {
        if (ts.isPropertySignature(member) && member.name) {
          const fieldName = member.name.getText(sourceFile);
          const typeText = member.type ? tsTypeToString(member.type, sourceFile) : 'unknown';
          const isOptional = !!(member.questionToken);

          let isArray = false;
          let arrayValueType: string | undefined;
          let recordValueType: string | undefined;
          let baseType = typeText;

          if (typeText.endsWith('[]')) {
            isArray = true;
            arrayValueType = typeText.slice(0, -2);
            baseType = arrayValueType;
          } else if (typeText.startsWith('Array<')) {
            isArray = true;
            arrayValueType = typeText.slice(6, -1);
            baseType = arrayValueType;
          }

          const recordM = typeText.match(/^Record<string,\s*(.+)>$/);
          if (recordM) {
            recordValueType = recordM[1];
          }

          const isNullable = typeText.includes('| null') || typeText.includes('| null ') || typeText.endsWith('| null');

          const isEnumType = /^[A-Z][A-Za-z]*$/.test(baseType)
            && !['string', 'number', 'boolean', 'unknown', 'void', 'any', 'never'].includes(baseType)
            && !isArray;

          const isNestedObject = /^[A-Z]/.test(baseType)
            && !['string', 'number', 'boolean', 'unknown', 'void', 'any', 'never', 'Date'].includes(baseType)
            && !isEnumType;

          fields.push({
            name: fieldName,
            type: typeText,
            nullable: isOptional || isNullable,
            isCollection: isArray || !!recordValueType,
            collectionValueType: arrayValueType,
            isEnum: isEnumType,
            isNestedObject: isNestedObject,
            nestedType: isNestedObject ? baseType : undefined,
            annotations: [],
          });
        }
      }

      results.push({
        name,
        source: 'typescript',
        filePath: filePath.replace(FRONTEND_DIR, '').replace(/\\/g, '/'),
        pattern: 'interface',
        fields,
        isInnerClass: false,
        parentClass,
      });
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return results;
}

function extractTypeAliases(filePath: string): Map<string, string[]> {
  const content = readFileSync(filePath, 'utf-8');
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
  const typeAliases = new Map<string, string[]>();

  function visit(node: ts.Node) {
    if (ts.isTypeAliasDeclaration(node)) {
      const name = node.name.text;
      if (node.type && ts.isUnionTypeNode(node.type)) {
        const values: string[] = [];
        for (const t of node.type.types) {
          if (ts.isLiteralTypeNode(t) && t.literal && ts.isStringLiteral(t.literal)) {
            values.push(t.literal.text);
          }
        }
        if (values.length > 0) {
          typeAliases.set(name, values);
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return typeAliases;
}

export function extractTsDtos(frontendDir: string): { dtos: DtoDef[]; typeAliases: Map<string, string[]> } {
  const dtos: DtoDef[] = [];
  let typeAliases = new Map<string, string[]>();

  function walk(dir: string) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('node_modules') && entry.name !== '.git' && entry.name !== 'generated') walk(full);
      } else if (isModelFile(entry.name)) {
        const interfaces = extractInterfaces(full);
        dtos.push(...interfaces);
        const aliases = extractTypeAliases(full);
        for (const [k, v] of aliases) typeAliases.set(k, v);
      }
    }
  }

  walk(frontendDir);

  // Resolve inheritance (extends) across TypeScript interfaces
  const dtoMap = new Map(dtos.map(d => [d.name, d]));
  for (const dto of dtos) {
    if (dto.parentClass) {
      const parent = dtoMap.get(dto.parentClass);
      if (parent) {
        for (const pField of parent.fields) {
          if (!dto.fields.some(f => f.name === pField.name)) {
            dto.fields.push({ ...pField });
          }
        }
      }
    }
  }

  return { dtos, typeAliases };
}
