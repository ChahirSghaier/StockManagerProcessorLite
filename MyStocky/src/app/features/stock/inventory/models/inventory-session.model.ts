import { InventorySessionStatus } from './inventory-session-status.enum';
import { InventoryScope } from './inventory-scope.enum';
import { InventorySessionLineResponse } from './inventory-session-line.model';

export interface InventorySessionResponse {
  id: string;
  sessionNumber: string;
  status: InventorySessionStatus;
  scope: InventoryScope;
  scopeLocationCode?: string;
  lines: InventorySessionLineResponse[];
  totalExpected: number;
  totalCounted: number;
  totalDifference: number;
  startedAt?: string;
  completedAt?: string;
  approvedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy: string;
  createdByName?: string;
}

export interface CreateInventorySessionRequest {
  scope: InventoryScope;
  scopeLocationCode?: string;
  notes?: string;
}

export interface RecordCountRequest {
  sessionId: string;
  productId: string;
  unit: string;
  countedQuantity: number;
}

export interface CancelSessionRequest {
  reason?: string;
}

export interface InventorySessionFilters {
  status?: InventorySessionStatus;
  scope?: InventoryScope;
  dateFrom?: string;
  dateTo?: string;
  createdBy?: string;
}

export interface InventorySessionStatistics {
  totalSessions: number;
  draftCount: number;
  openCount: number;
  countingCount: number;
  approvedCount: number;
  cancelledCount: number;
}
