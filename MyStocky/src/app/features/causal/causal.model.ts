import type { AbcAnalysisResponse, DeadStockDTO, ProductHealthScoreDTO, ProductProfitabilityDTO, ProductRotationDTO, RecommendationResponse } from '../stock/models/stock-kpi.model';

export interface MovementProjection {
  readonly id: string;
  readonly productId: string;
  readonly productSku: string;
  readonly productLabel: string;
  readonly direction: 'IN' | 'OUT' | 'TRANSFER';
  readonly quantity: number;
  readonly unit: string;
  readonly source: string;
  readonly destination?: string;
  readonly originType: string;
  readonly originId: string;
  readonly originNumber?: string;
  readonly intentKind?: string;
  readonly timestamp: string;
  readonly userId?: string;
  readonly performedBy?: string;
  readonly notes?: string;
}

/** @deprecated Use CausalGraphView instead — backend is single source of truth */
export interface CausalChainLink {
  readonly movementId: string;
  readonly direction: 'IN' | 'OUT' | 'TRANSFER';
  readonly productId: string;
  readonly quantity: number;
  readonly originType: string;
  readonly originId: string;
  readonly timestamp: string;
}

/** @deprecated Use CausalGraphView instead — backend is single source of truth */
export interface CausalChain {
  readonly root: MovementProjection;
  readonly ancestors: CausalChainLink[];
  readonly descendants: CausalChainLink[];
}

/** Pure projection of backend CausalGraph — NO business logic, NO inference, NO reconstruction */
export interface CausalGraphView {
  readonly rootIntentId: string;
  readonly depth: number;
  readonly nodes: CausalGraphNode[];
  readonly edges: CausalGraphEdge[];
}

export interface CausalGraphNode {
  readonly id: string;
  readonly type: 'INTENT' | 'STOCK_MOVEMENT';
  readonly label: string;
  readonly metadata: Record<string, unknown>;
}

export interface CausalGraphEdge {
  readonly from: string;
  readonly to: string;
  readonly relation: 'GENERATED' | 'PRECEDES' | 'COMPENSATES' | 'OVERRULES';
}

export interface CausalWarehouseSummary {
  readonly code: string;
  readonly label: string;
  readonly description?: string;
  readonly productCount: number;
  readonly totalQuantity: number;
  readonly quantityDisplay?: string;
  readonly movementCount: number;
  readonly lastMovement?: string;
  readonly configured: boolean;
  readonly active: boolean;
  readonly type?: string;
  readonly parentCode?: string;
  readonly childrenCount: number;
}

export interface CausalProductBalance {
  readonly productId: string;
  readonly productName: string;
  readonly sku?: string;
  readonly locationCode: string;
  readonly locationLabel: string;
  readonly unit: string;
  readonly quantity: number;
  readonly baseUnit?: string;
  readonly quantityInBaseUnit?: number;
  readonly quantityDisplay?: string;
  readonly lastMovementTimestamp?: string;
}

export interface CausalTimelineFilter {
  page?: number;
  size?: number;
  source?: string;
  dateFrom?: string;
  dateTo?: string;
  location?: string;
  productId?: string;
}

export interface GraphNode {
  readonly id: string;
  readonly type: string;
  readonly label: string;
  readonly metadata: Record<string, unknown>;
}

export interface GraphEdge {
  readonly from: string;
  readonly to: string;
  readonly relation: string;
}

export interface CausalGraphResponse {
  readonly rootIntentId: string;
  readonly depth: number;
  readonly nodes: GraphNode[];
  readonly edges: GraphEdge[];
}

export interface CausalAnalytics {
  readonly rotation: ProductRotationDTO[];
  readonly deadStock: DeadStockDTO[];
  readonly abc: AbcAnalysisResponse | null;
  readonly profitability: ProductProfitabilityDTO[];
  readonly health: ProductHealthScoreDTO[];
  readonly recommendations: RecommendationResponse | null;
}
