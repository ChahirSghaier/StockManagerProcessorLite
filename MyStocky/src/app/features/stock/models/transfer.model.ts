export enum TransferStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum TransferOrderStatus {
  DRAFT = 'DRAFT',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export interface StockTransfer {
  id: string;
  productId: string;
  quantity: number;
  fromLocationCode: string;
  toLocationCode: string;
  status: TransferStatus;
  createdAt: string;
}

export interface TransferItemRequest {
  productId: string;
  quantity: number;
}

export interface TransferRequest {
  fromLocationCode: string;
  toLocationCode: string;
  items: TransferItemRequest[];
  idempotencyKey?: string;
}

export interface TransferItemResponse {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unit: string;
}

export interface TransferResponse {
  transferId: string;
  status: string;
  fromLocationCode: string;
  toLocationCode: string;
  items: TransferItemResponse[];
}

/* Domain-based transfer order types (TransferController) */

export interface TransferOrderLineResponse {
  productId: string;
  unit: string;
  quantity: number;
}

export interface TransferOrderResponse {
  transferId: string;
  sourceLocation: string;
  destinationLocation: string;
  status: TransferOrderStatus;
  createdAt: string;
  executedAt: string | null;
  createdBy: string;
  lines: TransferOrderLineResponse[];
}

export interface CreateTransferOrderLine {
  productId: string;
  unit: string;
  quantity: number;
}

export interface CreateTransferOrderRequest {
  sourceLocation: string;
  destinationLocation: string;
  createdBy: string;
  lines: CreateTransferOrderLine[];
}
