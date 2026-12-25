import { PagedResponse } from './paged-response.model';

export interface AuditChangeEntry {
  field: string;
  before?: string | null;
  after?: string | null;
}

export interface AuditActor {
  id: string;
  fullName: string;
  role: string;
}

export interface AuditLog {
  id?: string;
  action?: string;
  category?: 'SECURITY' | 'BUSINESS' | 'STOCK' | 'SYSTEM' | string;
  entity?: string;
  entityType?: string;
  entityId?: string;
  reference?: string;
  userId?: string;
  user?: string;
  role?: string;
  result?: 'SUCCESS' | 'DENIED' | 'FAILURE' | string;
  details?: string;
  changes?: AuditChangeEntry[] | null;
  partial?: boolean;
  source?: string;
  timestamp?: string;
  status?: string;
}

export interface AuditSummary {
  total: number;
  filtered: number;
  securityCount: number;
  businessCount: number;
  stockCount: number;
  deniedCount: number;
  partialCount: number;
}

export interface AuditPageResponse extends PagedResponse<AuditLog> {
  summary?: AuditSummary;
  actors?: AuditActor[];
}

export interface AuditListFilter {
  dateDebut?: string;
  dateFin?: string;
  action?: string;
  category?: string;
  entityType?: string;
  userId?: string;
  result?: string;
  status?: string;
  q?: string;
  page?: number;
  pageSize?: number;
  limit?: number;
}
