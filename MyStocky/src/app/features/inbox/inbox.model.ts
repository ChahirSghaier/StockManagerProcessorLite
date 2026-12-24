export interface InboxEntry {
  intentId: string;
  kind: string;
  correlationId: string;
  source: string;
  userId: string;
  success: boolean;
  emittedAt: string;
  completedAt: string;
  movementCount: number;
  edgeCount: number;
  hasCausalClosure: boolean;
  hasMovements: boolean;
  chainBroken: boolean;
}

export interface InboxResponse {
  entries: InboxEntry[];
  page: number;
  totalElements: number;
  totalPages: number;
}
