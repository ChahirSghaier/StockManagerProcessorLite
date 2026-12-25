export interface AgentDailySession {
  id?: string;
  agentId?: string;
  agentName?: string;
  siteId?: string;
  sessionDate?: string;
  status?: 'SCHEDULED' | 'OPEN' | 'CLOSED' | 'CANCELLED' | 'SUSPENDED' | string;
  presenceStatus?: 'PRESENT' | 'ABSENT' | 'SUSPENDED' | 'DISABLED' | string;
  autoClosed?: boolean;
  legacySnapshot?: boolean;
  legacySalesInvoiceCount?: number;
  legacyPaymentCount?: number;
  legacyTotalRevenue?: number;
  notes?: string;
  cancelReason?: string;
  cancelledAt?: string | null;
  preparedAt?: string;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  expectedOpenAt?: string | null;
  expectedCloseAt?: string | null;
  openedAt?: string | null;
  closedAt?: string | null;
  salesInvoiceCount?: number;
  paymentCount?: number;
  totalRevenue?: number;
  returnCount?: number;
  stockTransferCount?: number;
  totalSalesAmount?: number;
  totalReturnAmount?: number;
  refundCount?: number;
  totalRefundAmount?: number;
  remainingToCollect?: number;
  durationMinutes?: number;
  firstActivityAt?: string;
  lastActivityAt?: string;
  closeNote?: string;
  linkedCashSessionId?: string;
  openingCash?: number;
  declaredCash?: number;
  declaredAt?: string;
  actualCash?: number;
  actualCashVerifiedAt?: string;
  cashDifference?: number;
  cashStatus?: 'UNVERIFIED' | 'BALANCED' | 'SURPLUS' | 'SHORTAGE' | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AgentSessionsSummary {
  total: number;
  open: number;
  scheduled: number;
  closed: number;
  cancelled: number;
  present: number;
  absent: number;
  suspended: number;
  autoClosed: number;
  totalInvoices: number;
  totalPayments: number;
  totalReturns: number;
  totalRevenue: number;
}

export interface AgentSessionPagedResponse {
  content: AgentDailySession[];
  page: number;
  size: number;
  pageSize?: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
  first: boolean;
  last: boolean;
  empty: boolean;
  summary?: AgentSessionsSummary;
}

export interface AgentSessionOverview {
  activeSession: AgentDailySession | null;
  upcomingSessions: AgentDailySession[];
  todaySessions: AgentDailySession[];
  recentSessions: AgentDailySession[];
  summary: AgentSessionsSummary;
  todaySales: {
    count: number;
    revenue: number;
    totalTtc: number;
  };
}

export interface AgentDailySessionRequest {
  closeNote?: string;
  declaredCash?: number;
  linkedCashSessionId?: string;
  scheduledSessionId?: string;
  expectedCloseAt?: string;
}

export interface ScheduleSessionRequest {
  agentId: string;
  scheduledStart: string;
  scheduledEnd: string;
  notes?: string;
}

export interface AgentDailySessionFilter {
  page?: number;
  size?: number;
  agentId?: string;
  status?: string;
  presenceStatus?: string;
  period?: 'TODAY' | 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM' | 'ALL' | string;
  dateFrom?: string;
  dateTo?: string;
}

export interface AgentDailySessionEvent {
  id?: string;
  sessionId?: string;
  agentId?: string;
  eventType?: string;
  entityType?: string;
  entityId?: string;
  label?: string;
  details?: string;
  amount?: number;
  timestamp?: string;
}

export interface AgentSessionInvoiceItem {
  id?: string;
  numeroFacture?: string;
  type?: string;
  statut?: string;
  origin?: string;
  agentName?: string;
  montantTTC?: number;
  montantPaye?: number;
  resteAPayer?: number;
  dateCreation?: string;
}

export interface AgentSessionPaymentItem {
  invoiceId?: string;
  numeroFacture?: string;
  modePaiement?: string;
  montant?: number;
  cumulPaye?: number;
  resteApresPaiement?: number;
  reference?: string;
  datePaiement?: string;
}

export interface AgentSessionReturnItem {
  invoiceId?: string;
  numeroFacture?: string;
  produitId?: string;
  nomProduit?: string;
  unite?: string;
  quantite?: number;
  montantAvoir?: number;
  actif?: boolean;
  dateRetour?: string;
}

export interface AgentDailySessionDetail {
  session?: AgentDailySession;
  invoices?: import('../../../core/models/paged-response.model').PagedResponse<AgentSessionInvoiceItem>;
  payments?: import('../../../core/models/paged-response.model').PagedResponse<AgentSessionPaymentItem>;
  returns?: import('../../../core/models/paged-response.model').PagedResponse<AgentSessionReturnItem>;
  activity?: import('../../../core/models/paged-response.model').PagedResponse<AgentDailySessionEvent>;
  firstActivityAt?: string;
  lastActivityAt?: string;
  durationMinutes?: number;
  totalSold?: number;
  totalCollected?: number;
  remainingToCollect?: number;
}

export interface CashReconciliationDTO {
  sessionId?: string;
  expectedCash: number;
  declaredCash: number;
  actualCash: number;
  difference: number;
  cashStatus: 'UNVERIFIED' | 'BALANCED' | 'SURPLUS' | 'SHORTAGE' | string;
  breakdown: CashReconciliationBreakdown;
  adminVerified: boolean;
}

export interface CashReconciliationBreakdown {
  openingCash: number;
  salesCash: number;
  refunds: number;
  withdrawals: number;
  deposits: number;
}

export interface AgentPresenceSummary {
  agentsPresent: number;
  activeAgents?: number;
  agentsAbsent: number;
  agentsSuspended: number;
  sessionsOpened: number;
  sessionsOpen?: number;
  sessionsScheduledToday?: number;
  sessionsClosedToday?: number;
  sessionsAutoClosed: number;
  totalAgents: number;
}
