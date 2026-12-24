export interface CrmKpiDTO {
  activeCustomers30d: number;
  activeCustomers90d: number;
  totalCustomers: number;
  revenue30d: number;
  revenue90d: number;
  averageTicket90d: number;
  purchaseFrequency90d: number;
  retentionRate90d: number;
  newCustomers90d: number;
  inactiveCustomers90d: number;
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
  kpis: CrmKpiDTO;
  abcSegmentation: CustomerAbcResponse;
  rfmScores: RfmScoreDTO[];
  recommendations: CrmRecommendationDTO[];
}
