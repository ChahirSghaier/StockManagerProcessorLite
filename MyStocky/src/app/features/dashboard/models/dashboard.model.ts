export interface DashboardStatistics {
  totalProducts?: number;
  totalStockValue?: number;
  pendingInvoices?: number;
  monthlyRevenue?: number;
  salesInvoicesCount?: number;
  monthlySalesRevenue?: number;
  monthlyGrossProfit?: number;
  monthlyNetCashFlow?: number;
  purchaseInvoicesCount?: number;
  monthlyPurchases?: number;
}

export interface DashboardMetrics {
  productsChangePercent?: number;
  stockChangePercent?: number;
  invoicesChangePercent?: number;
  revenueChangePercent?: number;
  salesInvoicesChangePercent?: number;
  grossProfitChangePercent?: number;
  purchaseInvoicesChangePercent?: number;
}

export interface DashboardActivity {
  id?: string;
  type?: string;
  description?: string;
  timestamp?: string;
  user?: string;
  status?: string;
  route?: string;
}

export interface DashboardIndicativeKpi {
  grossMarginRatePercent?: number;
  marginValuatedCount?: number;
  marginTotalCount?: number;
  marginDataPartial?: boolean;
  paymentRatePercent?: number;
  averageTicketTtc?: number;
  estimatedRevenueNextMonth?: number;
  estimatedProfitNextMonth?: number;
  stockCoverageDays?: number;
  demandForecastMapePercent?: number;
  demandForecastAccuracyPercent?: number;
  demandForecastSampleSize?: number;
}

export interface ProfitOptimization {
  demandEstimationMethod?: string;
  optimizationModel?: string;
  solverUsed?: string;
  operationalCapacity?: number;
  capacityUsed?: number;
  procurementBudget?: number;
  budgetUsed?: number;
  maxExpectedProfit?: number;
  recommendedMix?: OptimizationLine[];
  constraintDiagnostics?: ConstraintDiagnostic[];
  assumptions?: string[];
}

export interface OptimizationLine {
  productId?: string;
  productName?: string;
  sku?: string;
  recommendedQuantity?: number;
  unit?: string;
  expectedMargin?: number;
  priority?: number;
}

export interface ConstraintDiagnostic {
  constraintType?: string;
  severity?: 'INFO' | 'WARNING' | 'ERROR';
  message?: string;
  details?: Record<string, unknown>;
}

export interface DashboardFinancialSummary {
  collectedAmount?: number;
  remainingToCollect?: number;
  returnsCount?: number;
  returnsAmount?: number;
}

export interface DashboardSessionsSummary {
  total: number;
  open: number;
  closed: number;
  scheduled?: number;
  present?: number;
  totalRevenue?: number;
}

export interface DashboardResponse {
  scope?: 'GLOBAL' | 'PERSONAL';
  period?: string;
  periodFrom?: string;
  periodTo?: string;
  statistics?: DashboardStatistics;
  financial?: DashboardFinancialSummary;
  sessionsSummary?: DashboardSessionsSummary;
  recentActivities?: DashboardActivity[];
  metrics?: DashboardMetrics;
  kpiIndicatifs?: DashboardIndicativeKpi;
  profitOptimization?: ProfitOptimization;
}

export interface ProductProfitability {
  productId?: string;
  productName?: string;
  productReference?: string;
  categoryName?: string;
  totalMarginGenerated?: number;
  marginRatePercent?: number;
  salesCount?: number;
  totalSoldQuantity?: number;
  rotationSpeed?: number;
  turnoverRate?: number;
  totalRevenue?: number;
  revenueContributionPercent?: number;
  profitabilityScore?: number;
  rank?: number;
}

export interface StockHealthSegment {
  label?: string;
  count?: number;
  percent?: number;
  color?: string;
}

export interface StockHealth {
  totalProducts?: number;
  healthyStockCount?: number;
  lowStockCount?: number;
  outOfStockCount?: number;
  dormantStockCount?: number;
  healthyStockPercent?: number;
  lowStockPercent?: number;
  outOfStockPercent?: number;
  dormantStockPercent?: number;
  segments?: StockHealthSegment[];
}

export interface StockHealthDTO extends StockHealth {}

export interface SimplePieDataset {
  data?: number[];
  backgroundColor?: string[];
}

export interface RevenueDataset {
  label?: string;
  data?: number[];
  borderColor?: string;
  backgroundColor?: string;
}

export interface TopProductsDataset {
  label?: string;
  data?: number[];
  backgroundColor?: string;
}

export interface TopProductInsight {
  productId?: string;
  label?: string;
  estimatedProfit?: number;
  salesInvoiceCount?: number;
  purchaseInvoiceCount?: number;
  soldQuantity?: number;
  purchasedQuantity?: number;
}

export interface StockChartData {
  labels?: string[];
  datasets?: SimplePieDataset[];
}

export interface InvoiceChartData {
  labels?: string[];
  datasets?: SimplePieDataset[];
}

export interface RevenueChartData {
  labels?: string[];
  datasets?: RevenueDataset[];
}

export interface TopProductsChartData {
  labels?: string[];
  datasets?: TopProductsDataset[];
  insights?: TopProductInsight[];
}

export interface ChartTemporalSummary {
  salesInvoices?: number;
  paidInvoices?: number;
  pendingInvoices?: number;
  withDocumentInvoices?: number;
  totalInvoices?: number;
  missingDocumentInvoices?: number;
}

export interface DashboardPriority {
  label: string;
  value: string;
  description: string;
  route: string | unknown[];
  queryParams?: Record<string, string>;
  tone: 'primary' | 'success' | 'warning' | 'danger' | 'violet';
}

export interface DashboardStockBarItem {
  label: string;
  value: string;
  percent: number;
  hint: string;
  icon: 'rayon' | 'home' | 'stock';
  route: string[] | string;
  queryParams?: Record<string, string>;
}

export interface ChartsDataResponse {
  stockChart?: StockChartData;
  invoiceChart?: InvoiceChartData;
  revenueChart?: RevenueChartData;
  topProductsChart?: TopProductsChartData;
  temporalSummary?: ChartTemporalSummary;
  appliedPeriod?: string;
}

export interface TopSellingProduct {
  productId?: string;
  productName?: string;
  label: string;
  salesCount: number;
  totalRevenue?: number;
  sku?: string;
  maxSales?: number;
}

export interface StockAlertItem {
  productId?: string;
  productName: string;
  currentStock: number;
  alertThreshold: number;
  status: 'critical' | 'warning' | 'ok';
  sku?: string;
  locationCode?: string;
}

export interface DailyRevenuePoint {
  date: string;
  value: number;
}

export interface DashboardAggregateResponse {
  scope?: 'GLOBAL' | 'PERSONAL';
  period?: string;
  dashboard: DashboardResponse | null;
  topSellingProducts: TopSellingProduct[];
  stockAlerts: StockAlertItem[];
  revenueChart: DailyRevenuePoint[];
  totalProducts: number;
  totalStockValue?: number;
}

export interface DashboardEstimativePlanResponse {
  projectedRevenue: number;
  projectedExpenses: number;
  projectedProfit: number;
  confidenceLevel: number;
  generatedAt: string;
}

export interface InvoiceSettlementPriority {
  invoiceId: string;
  invoiceNumber: string;
  clientName: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  daysOverdue: number;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  dueDate: string;
}

export interface DashboardStockHealth {
  totalProducts: number;
  healthyStockPercent: number;
  lowStockPercent: number;
  outOfStockPercent: number;
  averageStockCoverageDays: number;
  stockValue: number;
}


