export interface CrmKpiDTO {
  activeCustomers30d: number;
  activeCustomers90d: number;
  activeCustomersPeriod?: number;
  totalCustomers: number;
  revenue30d: number;
  revenue90d: number;
  revenuePeriod?: number;
  averageTicket90d: number;
  averageTicketPeriod?: number;
  purchaseFrequency90d: number;
  retentionRate90d: number;
  newCustomers90d: number;
  newCustomersPeriod?: number;
  inactiveCustomers90d: number;
}

export interface CrmFinancialSummaryDTO {
  grossSalesTtc: number;
  netSalesTtc: number;
  collectedAmount: number;
  returnedAmount: number;
  returnsCount: number;
  remainingBalance: number;
  cancelledCount: number;
  invoiceCount: number;
}

export interface CrmPreviousPeriodDTO {
  revenueTtc: number;
  collectedAmount: number;
  activeCustomers: number;
  newCustomers: number;
  invoiceCount: number;
  averageTicket: number;
}

export interface CrmSalesEvolutionPointDTO {
  label: string;
  startDate: string;
  endDate: string;
  salesTtc: number;
  collectedAmount: number;
  returnedAmount: number;
  invoiceCount: number;
}

export interface CrmTopProductDTO {
  productName: string;
  quantity: number;
  revenueTtc: number;
  customerCount: number;
}

export interface CrmSegmentBreakdownDTO {
  segment: string;
  customerCount: number;
  activeCount: number;
  revenueTtc: number;
  remainingBalance: number;
}

export interface CustomerAbcItemDTO {
  customerId: number;
  customerName: string;
  revenueTtc: number;
  revenuePercent: number;
  cumulativePercent: number;
  abcClass: string;
  invoiceCount: number;
  averageTicket: number;
}

export interface AbcSummary {
  classACount: number;
  classBCount: number;
  classCCount: number;
  classAPercentOfTotal: number;
  classBPercentOfTotal: number;
  classCPercentOfTotal: number;
}

export interface CustomerAbcResponse {
  items: CustomerAbcItemDTO[];
  summary: AbcSummary;
}

export interface RfmScoreDTO {
  customerId: number;
  customerName: string;
  recencyScore: number;
  frequencyScore: number;
  monetaryScore: number;
  rfmTotal: number;
  rfmSegment: string;
  daysSinceLastPurchase: number;
  invoiceCount: number;
  revenueTtc: number;
}

export interface CrmRecommendationDTO {
  customerId: number;
  customerName: string;
  action: string;
  priority: string;
  urgencyScore: number;
  reason: string;
  segment: string;
}

export interface CrmDashboardDTO {
  generatedAt: string;
  periodDays?: number;
  dataSource?: string;
  activeDefinitionDays?: number;
  kpis: CrmKpiDTO;
  financial?: CrmFinancialSummaryDTO;
  previousPeriod?: CrmPreviousPeriodDTO;
  salesEvolution?: CrmSalesEvolutionPointDTO[];
  topProducts?: CrmTopProductDTO[];
  segmentBreakdown?: CrmSegmentBreakdownDTO[];
  abcSegmentation: CustomerAbcResponse;
  rfmScores: RfmScoreDTO[];
  recommendations: CrmRecommendationDTO[];
}
