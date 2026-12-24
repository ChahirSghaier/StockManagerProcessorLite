export interface SalesPreview {
  totalInvoices?: number;
  totalRevenue?: number;
  grossProfit?: number;
  grossMarginRate?: number;
  valuatedInvoicesCount?: number;
  totalPaidInvoicesCount?: number;
  isPartialMargin?: boolean;
  pendingInvoices?: number;
  averageTicket?: number;
}

export interface ProductsPreview {
  totalProducts?: number;
  totalStockValue?: number;
  grossMarginRate?: number;
  stockCoverageDays?: number;
}

export interface AuditPreview {
  totalEvents?: number;
  periodStart?: string;
  periodEnd?: string;
}

export interface ReportPreviewResponse {
  sales?: SalesPreview;
  products?: ProductsPreview;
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
