export type PurchaseOrderStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'RECEIVING' | 'CLOSED' | 'CANCELLED';
export type PurchaseOrderLineStatus = 'PENDING' | 'PARTIAL' | 'COMPLETE';

export interface PurchaseOrderLineResponse {
  productId: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  unitPriceHT: number;
  grossHT: number;
  discountType: string | null;
  discountValue: number | null;
  discountAmount: number;
  netHT: number;
  vatApplicable: boolean;
  vatRate: number | null;
  vatAmount: number;
  totalTTC: number;
  status: PurchaseOrderLineStatus;
  remainingQuantity: number;
  receivable: boolean;
  /** @deprecated use unitPriceHT */
  unitPrice?: number;
}

export interface PurchaseOrderResponse {
  id: string;
  supplierId: string;
  locationCode: string;
  currency: string;
  status: PurchaseOrderStatus;
  lines: PurchaseOrderLineResponse[];
  createdAt: string;
  approvedAt: string | null;
  closedAt: string | null;
  createdBy: string;
}

export interface CreatePurchaseOrderRequest {
  supplierId: string;
  locationCode: string;
  currency?: string;
  lines: CreatePurchaseOrderLine[];
}

export interface CreatePurchaseOrderLine {
  productId: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  discountType?: string;
  discountValue?: number;
  vatApplicable?: boolean;
  vatRate?: number;
}

export interface SupplierResponse {
  id: string;
  name: string;
  code: string;
  matriculeFiscal: string;
  contactEmail: string;
  phone: string;
  active: boolean;
}

export interface CreateSupplierRequest {
  name: string;
  code: string;
  matriculeFiscal: string;
  contactEmail?: string | null;
  phone?: string | null;
}

export interface ReceiveRequest {
  lineIndex: number;
  quantity: number;
}

export interface ReceiveResponse {
  success: boolean;
  purchaseOrderId: string;
  lineIndex: number;
  quantity: number;
  movementId?: string;
  error?: string;
}
