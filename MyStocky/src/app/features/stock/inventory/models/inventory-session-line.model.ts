export interface InventorySessionLineResponse {
  id: string;
  productId: string;
  unit: string;
  sku?: string;
  label?: string;
  locationCode?: string;
  expectedQuantity: number;
  countedQuantity: number | null;
  difference: number | null;
  reason?: string;
  countedAt?: string;
  countedBy?: string;
  status?: string;
}
