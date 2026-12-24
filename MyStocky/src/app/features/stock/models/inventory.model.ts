export interface InventoryLine {
  productId: string;
  sku: string;
  label: string;
  expectedQuantity: number;
  unit: string;
}

export interface InventoryAdjustmentItem {
  productId: string;
  countedQuantity: number;
}

export interface InventoryAdjustmentRequest {
  locationId: string;
  idempotencyKey?: string;
  items: InventoryAdjustmentItem[];
}

export interface InventoryAdjustmentLine {
  productId: string;
  expectedQuantity: number;
  countedQuantity: number;
  difference: number;
  adjustmentType: string;
}

export interface InventoryAdjustmentResponse {
  adjustmentId: string;
  locationId: string;
  lines: InventoryAdjustmentLine[];
}
