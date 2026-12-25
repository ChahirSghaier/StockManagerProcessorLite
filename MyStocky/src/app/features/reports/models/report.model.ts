export type ReportDomain = 'sales' | 'finance' | 'purchases' | 'products' | 'inventory' | 'sessions' | 'audit';
export type ReportExportFormat = 'PDF' | 'CSV' | 'XLSX';

export interface SalesPreviewRow {
  reference?: string;
  date?: string;
  partner?: string;
  status?: string;
  totalTtc?: number;
  paid?: number;
  remaining?: number;
}

export interface SalesPreview {
  totalInvoices?: number;
  totalRevenue?: number;
  totalCollected?: number;
  remainingToCollect?: number;
  returnsAmount?: number;
  grossProfit?: number;
  grossMarginRate?: number;
  valuatedInvoicesCount?: number;
  totalPaidInvoicesCount?: number;
  isPartialMargin?: boolean;
  pendingInvoices?: number;
  averageTicket?: number;
  rows?: SalesPreviewRow[];
}

export interface FinancePreviewRow {
  reference?: string;
  invoice?: string;
  date?: string;
  method?: string;
  amount?: number;
  remaining?: number;
}

export interface FinancePreview {
  totalInvoiced?: number;
  totalCollected?: number;
  remainingToCollect?: number;
  returnsAmount?: number;
  paymentCount?: number;
  paymentRatePercent?: number;
  rows?: FinancePreviewRow[];
}

export interface PurchasesPreviewRow {
  reference?: string;
  date?: string;
  supplier?: string;
  status?: string;
  totalTtc?: number;
}

export interface PurchasesPreview {
  totalOrders?: number;
  totalPurchases?: number;
  suppliersCount?: number;
  rows?: PurchasesPreviewRow[];
}

export interface ProductsPreviewRow {
  sku?: string;
  name?: string;
  category?: string;
  stock?: number;
  unit?: string;
  status?: string;
  valuation?: number;
}

export interface ProductsPreview {
  totalProducts?: number;
  totalStockValue?: number;
  totalCommercialValue?: number;
  grossMarginRate?: number;
  stockCoverageDays?: number;
  lowStockCount?: number;
  outOfStockCount?: number;
  rows?: ProductsPreviewRow[];
}

export interface InventoryPreviewRow {
  code?: string;
  location?: string;
  status?: string;
  counted?: string;
  variances?: number;
  date?: string;
}

export interface InventoryPreview {
  totalSessions?: number;
  inProgress?: number;
  varianceCount?: number;
  rows?: InventoryPreviewRow[];
}

export interface SessionsPreviewRow {
  id?: string;
  agent?: string;
  date?: string;
  status?: string;
  invoices?: number;
  collected?: number | null;
  legacy?: boolean;
}

export interface SessionsPreview {
  total?: number;
  open?: number;
  closed?: number;
  totalRevenue?: number;
  rows?: SessionsPreviewRow[];
}

export interface AuditPreviewRow {
  id?: string;
  date?: string;
  action?: string;
  entity?: string;
  user?: string;
  details?: string;
}

export interface AuditPreview {
  totalEvents?: number;
  periodStart?: string;
  periodEnd?: string;
  rows?: AuditPreviewRow[];
}

export interface ReportPreviewResponse {
  sales?: SalesPreview;
  finance?: FinancePreview;
  purchases?: PurchasesPreview;
  products?: ProductsPreview;
  inventory?: InventoryPreview;
  sessions?: SessionsPreview;
  audit?: AuditPreview;
}

export interface ReportPreviewCriteria {
  salesDateFrom?: string;
  salesDateTo?: string;
  salesStatus?: string;
  productsActiveOnly?: boolean;
  productsStockMin?: number;
  auditDateFrom?: string;
  auditDateTo?: string;
  auditAction?: string;
}

export interface SalesExportCriteria {
  dateDebut?: string;
  dateFin?: string;
  statut?: string;
}

export interface ProductsExportCriteria {
  categorieId?: string;
  actif?: boolean;
  stockMin?: number;
}

export interface AuditExportCriteria {
  dateDebut?: string;
  dateFin?: string;
  action?: string;
  entityType?: string;
}

export interface ReportHistoryEntry {
  id: string;
  domain: ReportDomain;
  label: string;
  format: ReportExportFormat;
  periodSummary: string;
  metricSummary: string;
  createdAt: string;
  criteria: Record<string, unknown>;
}
