import type { StockAuditMovement } from './stock.model';

export interface StockBalanceSummary {
  totalQuantity: number;
  totalProducts: number;
  locationsCount: number;
  totalLocations?: number;
  totalBalances?: number;
  lowStockCount?: number;
  outOfStockCount?: number;
  totalValuationPurchase?: number | null;
  totalValuationSale?: number | null;
  currency?: string;
  totalMovements?: number;
  adjustmentsCount?: number;
  recentMovements?: StockAuditMovement[];
}

export interface StockBalancePerLocation {
  locationCode: string;
  totalQuantity: number;
  productCount: number;
  lastMovement: string | null;
}

export interface StockBalanceEntry {
  id: string;
  productId: string;
  locationCode: string;
  baseUnit: string;
  currentQuantity: number;
  lastMovementTimestamp: string;
}
