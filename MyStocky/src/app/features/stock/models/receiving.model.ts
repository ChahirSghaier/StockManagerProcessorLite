export type PurchaseOrderStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'RECEIVING' | 'CLOSED' | 'CANCELLED';
export type PurchaseOrderLineStatus = 'PENDING' | 'PARTIAL' | 'COMPLETE';

export interface PurchaseOrderLineResponse {
  productId: string;
  productName?: string;
  productSku?: string;
  unit: string;
  baseUnit?: string;
  factorToBase?: number;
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

export interface ReceiptHistoryEntry {
  id: string;
  lineIndex: number;
  productId: string;
  productName: string;
  unit: string;
  quantityReceived: number;
  baseUnit: string;
  factorToBase: number;
  baseQuantityAdded: number;
  locationCode: string;
  movementId: string;
  supplierInvoiceRef?: string;
  receivedBy: string;
  receivedAt: string;
}

export interface PurchaseOrderEvent {
  id: string;
  type: string;
  label: string;
  actor: string;
  timestamp: string;
}

export interface PurchaseOrderResponse {
  id: string;
  supplierId: string;
  supplierName?: string;
  supplierCode?: string;
  supplierInvoiceRef?: string;
  expectedDate?: string | null;
  notes?: string;
  totalHT?: number;
  totalVAT?: number;
  totalTTC?: number;
  orderedQuantityTotal?: number;
  receivedQuantityTotal?: number;
  locationCode: string;
  currency: string;
  status: PurchaseOrderStatus;
  lines: PurchaseOrderLineResponse[];
  receiptHistory?: ReceiptHistoryEntry[];
  events?: PurchaseOrderEvent[];
  createdAt: string;
  approvedAt: string | null;
  closedAt: string | null;
  createdBy: string;
}

export interface CreatePurchaseOrderRequest {
  supplierId: string;
  locationCode: string;
  currency?: string;
  supplierInvoiceRef?: string;
  expectedDate?: string | null;
  notes?: string;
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

export interface SupplierContact {
  name: string;
  role?: string;
  phone?: string;
  email?: string;
  primary?: boolean;
}

export interface SupplierActivityEntry {
  id: string;
  type: string;
  message: string;
  timestamp: string;
  user?: string;
}

export interface SupplierResponse {
  id: string;
  name: string;
  code: string;
  matriculeFiscal: string;
  contactEmail: string;
  phone: string;
  address?: string;
  city?: string;
  paymentTerms?: string;
  contacts?: SupplierContact[];
  activity?: SupplierActivityEntry[];
  ordersCount?: number;
  openOrdersCount?: number;
  receptionsCount?: number;
  totalOrderedTTC?: number;
  lastActivityAt?: string | null;
  active: boolean;
}

export interface CreateSupplierRequest {
  name: string;
  code: string;
  matriculeFiscal: string;
  contactEmail?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  paymentTerms?: string | null;
}

export interface ReceiveRequest {
  lineIndex: number;
  quantity: number;
  supplierInvoiceRef?: string;
  idempotencyKey?: string;
}

export interface ReceiveResponse {
  success: boolean;
  purchaseOrderId: string;
  lineIndex: number;
  quantity: number;
  baseUnit?: string;
  factorToBase?: number;
  baseQuantityAdded?: number;
  movementId?: string;
  status?: PurchaseOrderStatus;
  error?: string;
}
