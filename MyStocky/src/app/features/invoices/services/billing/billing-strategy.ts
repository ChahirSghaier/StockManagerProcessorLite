import { InvoiceCreateRequest } from '../../models/invoice.model';
import { BillingItem } from './billing-item';

export type BillingStrategyType = 'PRODUCT_ONLY' | 'SERVICE_ONLY' | 'MIXED';

export interface BillingStrategy {
  supports(): BillingStrategyType;
  process(items: BillingItem[], baseRequest: InvoiceCreateRequest): InvoiceCreateRequest;
}
