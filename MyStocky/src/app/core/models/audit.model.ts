export interface AuditLog {
  id?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  userId?: string;
  details?: string;
  timestamp?: string;
  status?: string;
}

export interface AuditListFilter {
  dateDebut?: string;
  dateFin?: string;
  action?: string;
  entityType?: string;
  userId?: string;
  status?: string;
  q?: string;
  page?: number;
  pageSize?: number;
  limit?: number;
}
