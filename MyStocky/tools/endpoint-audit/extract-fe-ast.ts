import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import * as ts from 'typescript';

const FRONTEND_DIR = resolve(__dirname, '../../src/app');

export interface HttpCall {
  method: string;
  path: string;
  file: string;
}

/**
 * Walk a node's children to find first return statement with a string value.
 */
function resolveMethodReturn(
  method: ts.MethodDeclaration,
  classMethods: Map<string, ts.MethodDeclaration>,
): string | null {
  const body = method.body;
  if (!body) return null;
  let result: string | null = null;
  ts.forEachChild(body, (node) => {
    if (result !== null) return;
    if (ts.isReturnStatement(node) && node.expression) {
      result = resolveUrlArg(node.expression, classMethods);
    }
  });
  return result;
}

/**
 * Resolve a TS expression to a URL path string.
 * - StringLiteral → use directly
 * - TemplateExpression → resolve ${...} spans
 * - CallExpression → this.base() → look up method, encodeURIComponent(x) → :id, unknown → :id
 * - Identifier → :id (variable)
 * - PropertyAccess (this.xxx) → :id
 */
function resolveUrlArg(
  node: ts.Expression,
  classMethods: Map<string, ts.MethodDeclaration>,
): string | null {
  // Static string: '/admin/returns'
  if (ts.isStringLiteral(node)) return node.text;

  // Static backtick: `/admin/returns`
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text;

  // Template with substitutions: `/prefix/${expr}/suffix`
  if (ts.isTemplateExpression(node)) {
    let result = node.head.text;
    for (const span of node.templateSpans) {
      result += resolveTemplateSpan(span.expression, classMethods);
      result += span.literal.text;
    }
    return result;
  }

  // Call: this.base(), this.poBase(), encodeURIComponent(x)
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
    const methodName = node.expression.name.text;
    if (methodName === 'encodeURIComponent' || methodName === 'encodeURI') {
      return ':id';
    }
    if (ts.isThis(node.expression.expression)) {
      const method = classMethods.get(methodName);
      if (method) return resolveMethodReturn(method, classMethods);
    }
    return ':id';
  }

  // Identifier: just a variable
  if (ts.isIdentifier(node)) return ':id';

  // PropertyAccess: this.something
  if (ts.isPropertyAccessExpression(node)) {
    return ':id';
  }

  // BinaryExpression: a + b (string concatenation like KERNEL_CONFIG.x + '/' + id)
  if (ts.isBinaryExpression(node)) {
    const left = resolveUrlArg(node.left, classMethods) || '';
    const right = resolveUrlArg(node.right, classMethods) || '';
    if (left || right) return left + right;
    return ':id';
  }

  return null;
}

function resolveTemplateSpan(
  expr: ts.Expression,
  classMethods: Map<string, ts.MethodDeclaration>,
): string {
  // encodeURIComponent(x) → :id
  if (ts.isCallExpression(expr)) {
    const callee = expr.expression;
    if (ts.isIdentifier(callee) && (callee.text === 'encodeURIComponent' || callee.text === 'encodeURI')) {
      return ':id';
    }
    // this.base() — resolve and use result
    if (ts.isPropertyAccessExpression(callee) && ts.isThis(callee.expression)) {
      const methodName = callee.name.text;
      const method = classMethods.get(methodName);
      if (method) {
        const resolved = resolveMethodReturn(method, classMethods);
        if (resolved !== null) return resolved;
      }
    }
    return ':id';
  }

  // Identifier: variable like id, days → :id
  if (ts.isIdentifier(expr)) return ':id';

  // PropertyAccess: this.someProperty → :id
  if (ts.isPropertyAccessExpression(expr) && ts.isThis(expr.expression)) {
    return ':id';
  }

  return ':id';
}

/**
 * Check if a CallExpression is api.url(...) or apiUrl.url(...) or this.api.url(...) or this.apiUrl.url(...).
 */
function isApiUrlCall(node: ts.CallExpression): boolean {
  if (!ts.isPropertyAccessExpression(node.expression)) return false;
  const prop = node.expression;  // e.g. api.url or this.api.url
  if (prop.name.text !== 'url') return false;

  const obj = prop.expression;
  // Case 1: api.url() — obj is Identifier('api')
  if (ts.isIdentifier(obj)) {
    return obj.text === 'api' || obj.text === 'apiUrl';
  }
  // Case 2: this.api.url() — obj is PropertyAccess(this.api)
  if (ts.isPropertyAccessExpression(obj) && ts.isThis(obj.expression)) {
    return obj.name.text === 'api' || obj.name.text === 'apiUrl';
  }
  return false;
}

/**
 * Collect all method declarations from a class.
 */
function collectClassMethods(sourceFile: ts.SourceFile): Map<string, ts.MethodDeclaration> {
  const methods = new Map<string, ts.MethodDeclaration>();

  function visit(node: ts.Node) {
    if (ts.isClassDeclaration(node)) {
      for (const member of node.members) {
        if (ts.isMethodDeclaration(member) && member.name && ts.isIdentifier(member.name)) {
          methods.set(member.name.text, member);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  return methods;
}

/**
 * Find variable declarations that match a given name,
 * and return the initializer expression if it contains api.url().
 */
function findApiUrlAssignment(sourceFile: ts.SourceFile, varName: string): ts.CallExpression | null {
  let result: ts.CallExpression | null = null;

  function visit(node: ts.Node) {
    if (result) return;
    // const/let url = ... or this.url = ...
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === varName && node.initializer) {
      const init = node.initializer;
      if (ts.isCallExpression(init) && isApiUrlCall(init)) {
        result = init;
      }
    }
    ts.forEachChild(node, visit);
  }

  ts.forEachChild(sourceFile, visit);
  return result;
}

/**
 * Extract all HTTP calls from a single .service.ts or .repository.ts file.
 */
function extractHttpCallsFromFile(filePath: string, results: HttpCall[]): void {
  const content = readFileSync(filePath, 'utf-8');
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
  const fileShort = filePath.replace(FRONTEND_DIR, '').replace(/\\/g, '/');
  const classMethods = collectClassMethods(sourceFile);

  function visit(node: ts.Node) {
    // We only care about CallExpression nodes
    if (!ts.isCallExpression(node)) {
      ts.forEachChild(node, visit);
      return;
    }

    const callExpr = node;

    // Check if this is .httpMethod(...) — find the HTTP verb
    if (!ts.isPropertyAccessExpression(callExpr.expression)) {
      ts.forEachChild(node, visit);
      return;
    }

    const httpMethods = ['get', 'post', 'put', 'patch', 'delete'];
    const methodName = callExpr.expression.name.text;
    if (!httpMethods.includes(methodName)) {
      ts.forEachChild(node, visit);
      return;
    }

    const httpMethod = methodName.toUpperCase();

    // Search arguments for api.url(...) or an identifier that resolves to api.url(...)
    for (const arg of callExpr.arguments) {
      let urlPath: string | null = null;

      // Direct: this.api.url('/path') or this.apiUrl.url('/path')
      if (ts.isCallExpression(arg) && isApiUrlCall(arg)) {
        urlPath = resolveUrlArg(arg.arguments[0], classMethods);
      }

      // Identifier: this.http.get(url) — find where url was assigned
      if (ts.isIdentifier(arg)) {
        const assignment = findApiUrlAssignment(sourceFile, arg.text);
        if (assignment) {
          urlPath = resolveUrlArg(assignment.arguments[0], classMethods);
        }
      }

      if (urlPath !== null) {
        results.push({ method: httpMethod, path: urlPath, file: fileShort });
        break; // Only one URL per HTTP call
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
}

export function scanFrontendAst(): HttpCall[] {
  const results: HttpCall[] = [];

  function walk(dir: string) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('node_modules') && entry.name !== '.git') walk(full);
      } else if ((entry.name.endsWith('.service.ts') || entry.name.endsWith('.repository.ts'))
          && !entry.name.includes('.spec.')) {
        try {
          extractHttpCallsFromFile(full, results);
        } catch (err) {
          console.error(`  ⚠️  Error parsing ${full}: ${err}`);
        }
      }
    }
  }

  walk(FRONTEND_DIR);
  return results;
}
