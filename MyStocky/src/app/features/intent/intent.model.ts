export interface IntentCommand {
  readonly kind: string;
  readonly productId: string;
  readonly quantity: number;
  readonly correlationId: string;
  readonly source: string;
  readonly userId: string;
  readonly metadata?: Record<string, unknown>;
}

export interface IntentStatus {
  readonly intentId: string;
  readonly status: 'PENDING' | 'ACCEPTED' | 'OVERRULED' | 'COMPENSATED';
  readonly decision: string;
  readonly overruledBy?: string;
}

export interface IntentInboxEntry {
  readonly intentId: string;
  readonly kind: string;
  readonly status: string;
  readonly emittedAt: string;
  readonly source: string;
}

export interface IntentContext {
  readonly source: 'UI' | 'ELECTRON' | 'API';
  readonly correlationId: string;
  readonly userId?: string;
  readonly warehouseScope?: string;
  readonly emittedAt: string;
}

export interface IntentResult {
  readonly correlationId: string;
  readonly success: boolean;
  readonly movementId?: string;
  readonly errorMessage?: string;
}

export interface SalesFulfillmentIntent {
  readonly salesOrderId: string;
  readonly ctx: IntentContext;
}

export interface ReturnExecutionIntent {
  readonly returnOrderId: string;
  readonly ctx: IntentContext;
}

export interface ManualAdjustmentIntent {
  readonly productId: string;
  readonly unit: string;
  readonly quantity: number;
  readonly location: string;
  readonly reason?: string;
  readonly ctx: IntentContext;
}

export interface PurchaseReceiptIntent {
  readonly purchaseOrderId: string;
  readonly lines: Array<{ productId: string; unit: string; quantity: number }>;
  readonly ctx: IntentContext;
}

export interface TransferExecutionIntent {
  readonly transferOrderId: string;
  readonly ctx: IntentContext;
}
