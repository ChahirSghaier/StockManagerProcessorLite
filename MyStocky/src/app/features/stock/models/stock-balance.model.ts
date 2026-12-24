export interface StockBalanceSummary {
  totalQuantity: number;
  totalProducts: number;
  locationsCount: number;
  totalBalances: number;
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
