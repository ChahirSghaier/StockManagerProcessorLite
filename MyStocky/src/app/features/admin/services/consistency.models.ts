export type ConsistencyStatus = 'HEALTHY' | 'WARNING' | 'CRITICAL';
export type Severity = 'INFO' | 'WARNING' | 'ERROR';
export type IssueType =
  | 'UNKNOWN_PRODUCT'
  | 'UNKNOWN_LOCATION'
  | 'UNKNOWN_UNIT'
  | 'ORPHAN_BALANCE'
  | 'DUPLICATE_BALANCE'
  | 'NEGATIVE_BALANCE'
  | 'LEGACY_LOCATION_CODE'
  | 'BALANCE_WITHOUT_MOVEMENT'
  | 'QUANTITY_DRIFT';

export interface ConsistencyIssue {
  type: IssueType;
  severity: Severity;
  productId?: string;
  productLabel?: string;
  locationCode?: string;
  unitLabel?: string;
  currentValue?: number;
  expectedValue?: number;
  gap?: number;
  message: string;
}

export interface ConsistencyDrift {
  productId: string;
  productLabel: string;
  locationCode: string;
  unitLabel: string;
  currentBalance: number;
  expectedBalance: number;
  gap: number;
}

export interface ConsistencyReport {
  integrityScore: number;
  status: ConsistencyStatus;
  issues: ConsistencyIssue[];
  drifts: ConsistencyDrift[];
  totalBalances: number;
  totalProducts: number;
  totalLocations: number;
  unknownProducts: number;
  unknownLocations: number;
  unknownUnits: number;
  orphanBalances: number;
  duplicateBalances: number;
  negativeBalances: number;
  legacyLocationCodes: number;
  balancesWithoutMovement: number;
  quantityDrifts: number;
  totalGap: number;
  dryRunBalancesToCreate: number;
  dryRunBalancesToUpdate: number;
  dryRunBalancesToDelete: number;
  checkedAt: string;
}

export interface RebuildReport {
  preScore: number;
  postScore: number;
  preStatus: ConsistencyStatus;
  postStatus: ConsistencyStatus;
  balancesCreated: number;
  balancesUpdated: number;
  balancesDeleted: number;
  unresolvedIssues: ConsistencyIssue[];
  durationMs: number;
  rebuiltAt: string;
  productId?: string;
  locationCode?: string;
}
