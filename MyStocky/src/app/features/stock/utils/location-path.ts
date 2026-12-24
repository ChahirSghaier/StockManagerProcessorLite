import { LocationTreeNode } from '../models/location.model';

export interface FlatLocationRef {
  code: string;
  parentCode?: string;
  label?: string;
  type?: string;
  kind?: string;
}

/**
 * S16 — Taxonomie canonique verrouillée :
 *   Niveau 1 (depth 0) = Site racine
 *   Niveau 2 (depth 1) = Zone / Département
 *   Niveau 3 (depth 2) = Emplacement / Sous-zone — feuille
 */

/**
 * Profondeur maximale (contrat miroir de LocationFactory.MAX_DEPTH côté backend).
 * Le backend est la source de vérité. Le frontend prévient + aide l'utilisateur.
 */
export const MAX_LOCATION_DEPTH = 3;

const codeKey = (code: string): string => String(code || '').trim().toUpperCase();

// ─── Taxonomie ───────────────────────────────────────────────

export function getLocationTierLabel(depth: number): string {
  if (depth === 0) return 'Site';
  if (depth === 1) return 'Zone';
  return 'Emplacement';
}

/**
 * Icône contextuelle dérivée du type et de la profondeur.
 * Jamais stockée comme donnée métier — toujours calculée.
 */
export function getLocationIcon(type?: string, depth?: number): string {
  const t = String(type || '').toUpperCase();
  if (depth === 0 || depth === undefined) {
    if (t === 'STORE' || t === 'MAGASIN') return '🏪';
    if (t === 'RESERVE' || t === 'WAREHOUSE' || t === 'ENTREPOT') return '🏭';
    if (t === 'HOME' || t === 'DOMICILE') return '🏠';
    if (t === 'VEHICLE' || t === 'VEHICULE') return '🚚';
    return '🏪';
  }
  if (depth === 1) return '📁';
  return '📍';
}

// ─── Règles de profondeur ────────────────────────────────────

/**
 * Un emplacement à cette profondeur peut-il avoir des enfants ?
 * Niveau 1 (depth 0) → oui, Niveau 2 (depth 1) → oui, Niveau 3 (depth 2) → non.
 */
export function canHaveChildren(depth: number): boolean {
  return depth < MAX_LOCATION_DEPTH - 1;
}

/**
 * Nombre de niveaux enfants restants sous cette profondeur.
 * Niveau 1 → 2, Niveau 2 → 1, Niveau 3 → 0.
 */
export function getDepthRemaining(depth: number): number {
  return Math.max(0, MAX_LOCATION_DEPTH - 1 - depth);
}

/**
 * Message UX décrivant les niveaux restants sous cette profondeur.
 */
export function getDepthRemainingLabel(depth: number): string {
  const remaining = getDepthRemaining(depth);
  if (remaining === 0) return 'Niveau maximal atteint (feuille)';
  return `${remaining} niveau(x) supplémentaire(s) possible(s)`;
}

// ─── Résolution de chemins (flat list) ───────────────────────

export function collectDescendantCodes(code: string, locations: FlatLocationRef[]): Set<string> {
  const descendants = new Set<string>();
  const byParent = new Map<string, string[]>();
  for (const location of locations) {
    const parent = codeKey(location.parentCode ?? '');
    if (!parent) continue;
    const siblings = byParent.get(parent) ?? [];
    siblings.push(codeKey(location.code));
    byParent.set(parent, siblings);
  }
  const queue = [codeKey(code)];
  while (queue.length) {
    const current = queue.shift()!;
    for (const child of byParent.get(current) ?? []) {
      if (descendants.has(child)) continue;
      descendants.add(child);
      queue.push(child);
    }
  }
  return descendants;
}

export function resolveLocationPath(code: string, locations: FlatLocationRef[]): FlatLocationRef[] {
  const byCode = new Map(locations.map((location) => [codeKey(location.code), location]));
  const path: FlatLocationRef[] = [];
  const seen = new Set<string>();
  let current = codeKey(code);
  while (current && !seen.has(current)) {
    const location = byCode.get(current);
    if (!location) break;
    path.unshift(location);
    seen.add(current);
    current = codeKey(location.parentCode ?? '');
  }
  return path;
}

export function locationPathLabel(code: string, locations: FlatLocationRef[]): string {
  const path = resolveLocationPath(code, locations);
  if (!path.length) return '';
  return path.map((location) => location.label || location.code).join(' / ');
}

export function locationLabel(code: string, locations: FlatLocationRef[]): string {
  const location = locations.find((l) => codeKey(l.code) === codeKey(code));
  return location ? (location.label || location.code) : code;
}

// ─── Résolution de chemins (arbre) ───────────────────────────

export function resolveTreePath(code: string, nodes: LocationTreeNode[]): LocationTreeNode[] {
  function findPath(currentNodes: LocationTreeNode[], targetCode: string, currentPath: LocationTreeNode[]): LocationTreeNode[] | null {
    for (const node of currentNodes) {
      const nextPath = [...currentPath, node];
      if (codeKey(node.code) === codeKey(targetCode)) {
        return nextPath;
      }
      if (node.children && node.children.length > 0) {
        const found = findPath(node.children, targetCode, nextPath);
        if (found) return found;
      }
    }
    return null;
  }
  return findPath(nodes, code, []) || [];
}

export function treePathLabel(code: string, nodes: LocationTreeNode[]): string {
  const path = resolveTreePath(code, nodes);
  if (!path.length) return code;
  return path.map((n) => n.label || n.code).join(' / ');
}

/**
 * Breadcrumb canonique avec icônes : « 🏪 MAGASIN  ›  📁 Épicerie  ›  📍 Étagère A »
 * C'est le format d'affichage standard pour tous les contextes métier.
 * Aucun composant ne doit construire manuellement un chemin — tout passe par ici (S16 §14).
 */
export function treePathBreadcrumb(code: string, nodes: LocationTreeNode[]): string {
  const path = resolveTreePath(code, nodes);
  if (!path.length) return code;
  return path.map((n, idx) => `${getLocationIcon(n.type, idx)} ${n.label || n.code}`).join('  ›  ');
}

/**
 * Texte de recherche combiné pour un nœud : inclut label, code et chemin complet.
 * Utilisé pour le filtrage path-aware dans le selector (S16 §6).
 */
export function getSearchText(node: LocationTreeNode, treePath: LocationTreeNode[]): string {
  const parts = [
    node.label?.toLowerCase() ?? '',
    node.code?.toLowerCase() ?? '',
    treePath.map((n) => (n.label || n.code).toLowerCase()).join(' '),
  ];
  return parts.join(' ');
}
