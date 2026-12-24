export enum LocationType {
  STORE = 'STORE',
  RESERVE = 'RESERVE',
  VEHICLE = 'VEHICLE',
  HOME = 'HOME',
  CUSTOM = 'CUSTOM'
}

export enum LocationKind {
  ROOT = 'ROOT',
  DEPARTMENT = 'DEPARTMENT',
  STORAGE_AREA = 'STORAGE_AREA'
}

export interface LocationTreeNode {
  id: string;
  code: string;
  label: string;
  type: string;
  kind?: string;
  active: boolean;
  displayOrder: number;
  children: LocationTreeNode[];
}

export function isStockAssignableLocation(
  location: Pick<LocationTreeNode, 'kind' | 'type' | 'active'>,
): boolean {
  if (!location.active) return false;
  switch (location.kind) {
    case LocationKind.ROOT:
      return location.type === LocationType.STORE;
    case LocationKind.DEPARTMENT:
    case LocationKind.STORAGE_AREA:
      return true;
    default:
      return false;
  }
}

export interface CreateLocationCommand {
  label: string;
  kind: LocationKind.DEPARTMENT | LocationKind.STORAGE_AREA;
  parentCode: string;
}

export interface LocationUpdateRequest {
  label?: string;
  active?: boolean;
  parentCode?: string;
  displayOrder?: number;
}

export interface LocationParentKindRule {
  parentKind: string;
  parentTypes: string[];
  childKinds: string[];
}

export interface LocationPolicy {
  creatableKinds: string[];
  kindRules: LocationParentKindRule[];
}

export function childKindsFor(
  policy: LocationPolicy | null | undefined,
  kind: string | undefined,
  type: string | undefined,
): string[] | null {
  if (!policy) return null;
  const rule = policy.kindRules.find((r) => r.parentKind === kind);
  if (!rule) return [];
  if (rule.parentTypes.length > 0 && !rule.parentTypes.includes(type ?? '')) return [];
  return rule.childKinds;
}
