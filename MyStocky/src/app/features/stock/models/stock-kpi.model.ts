export interface ProductRotationDTO {
  productId: string;
  productName: string;
  sku: string;
  categoryId: string;
  qtySold: number;
  averageStock: number;
  rotationScore: number;
  rotationLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  stockValueTtc: number;
}

export interface DeadStockDTO {
  productId: string;
  productName: string;
  sku: string;
  categoryId: string;
  currentStock: number;
  stockValueTtc: number;
  daysSinceLastSale: number;
}

export interface AbcItemDTO {
  productId: string;
  productName: string;
  sku: string;
  revenueTtc: number;
  revenuePercent: number;
  cumulativePercent: number;
  abcClass: string;
}

export interface AbcSummaryDTO {
  classACount: number;
  classBCount: number;
  classCCount: number;
  classARevenue: number;
  classBRevenue: number;
  classCRevenue: number;
  classAPercentOfCatalog: number;
  classBPercentOfCatalog: number;
  classCPercentOfCatalog: number;
}

export interface AbcAnalysisResponse {
  items: AbcItemDTO[];
  summary: AbcSummaryDTO;
}

export interface ProductProfitabilityDTO {
  productId: string;
  productName: string;
  sku: string;
  qtySold?: number;
  revenueTtc?: number;
  costHt?: number | null;
  grossProfitHt?: number | null;
  marginPercent?: number | null;
}

export interface ProductHealthScoreDTO {
  productId: string;
  productName: string;
  sku: string;
  categoryId: string;
  healthScore: number;
  healthLevel: 'STAR' | 'HEALTHY' | 'WATCH' | 'CRITICAL';
  rotationLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  marginPercent: number;
  abcClass: 'A' | 'B' | 'C';
  deadStock: boolean;
}

export interface RecommendationContext {
  healthScore: number;
  rotationDays: number;
  velocityState: string;
  abcClass: string;
  marginPercent: number;
  currentStock: number;
  stockValueTtc: number;
  daysSinceLastSale: number;
}

export interface RecommendationDTO {
  productId: string;
  productName: string;
  sku: string;
  action: 'REORDER' | 'LIQUIDATE' | 'DISCONTINUE' | 'PROMOTE' | 'MONITOR' | 'STAR';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  urgencyScore: number;
  reason: string;
  context: RecommendationContext;
}

export interface RecommendationSummary {
  total: number;
  reorder: number;
  liquidate: number;
  discontinue: number;
  promote: number;
  monitor: number;
  star: number;
}

export interface RecommendationResponse {
  generatedAt: string;
  summary: RecommendationSummary;
  items: RecommendationDTO[];
}
