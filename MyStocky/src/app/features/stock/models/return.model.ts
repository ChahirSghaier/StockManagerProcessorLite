export enum ReturnOrderStatus {
  DRAFT = 'DRAFT',
  CONFIRMED = 'CONFIRMED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum ReturnDirection {
  CUSTOMER_RETURN = 'CUSTOMER_RETURN',
  VENDOR_RETURN = 'VENDOR_RETURN',
}

export interface ReturnOrderLineResponse {
  productId: string;
  unit: string;
  quantity: number;
  originalMovementId: string | null;
  sourceInvoiceReturnId?: string | null;
  reason: string | null;
}

export interface ReturnOrderResponse {
  returnOrderId: string;
  status: ReturnOrderStatus;
  direction: ReturnDirection;
  locationCode: string;
  createdAt: string;
  completedAt: string | null;
  createdBy: string;
  lines: ReturnOrderLineResponse[];
}

export interface CreateReturnOrderLine {
  productId: string;
  unit: string;
  quantity: number;
  originalMovementId?: string;
  sourceInvoiceReturnId?: string;
  reason?: string;
}

export interface CreateReturnOrderRequest {
  direction: ReturnDirection;
  locationCode: string;
  createdBy: string;
  lines: CreateReturnOrderLine[];
}

export interface CompleteResult {
  returnOrderId: string;
  success: boolean;
  movementId?: string;
  errorMessage?: string;
}
