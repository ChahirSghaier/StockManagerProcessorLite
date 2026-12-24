export interface PricingMetrics {
  auditedLines: number;
  divergentLines: number;
  divergenceRate: number;
  revenueAtRisk: number;
  totalPositiveDrift: number;
  totalNegativeDrift: number;
  topDivergentProducts: DivergentItem[];
  topDivergentServices: DivergentItem[];
}

export interface DivergentItem {
  id: string;
  label: string;
  count: number;
  totalDrift: number;
}

export interface PricingDashboardResponse {
  metrics: PricingMetrics;
  products: DivergentItem[];
  services: DivergentItem[];
  currencyCode: string;
}
