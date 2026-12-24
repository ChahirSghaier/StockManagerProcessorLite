import { Injectable, inject } from '@angular/core';
import { BillingItem } from './billing-item';
import { BillingStrategy, BillingStrategyType } from './billing-strategy';
import { ProductBillingStrategy } from './strategies/product-billing.strategy';
import { ServiceBillingStrategy } from './strategies/service-billing.strategy';
import { MixedBillingStrategy } from './strategies/mixed-billing.strategy';
import { InvoiceCreateRequest } from '../../models/invoice.model';

@Injectable({ providedIn: 'root' })
export class BillingEngine {
  private readonly strategies: BillingStrategy[] = [
    inject(ProductBillingStrategy),
    inject(ServiceBillingStrategy),
    inject(MixedBillingStrategy),
  ];

  process(items: BillingItem[], base: InvoiceCreateRequest, type: BillingStrategyType): InvoiceCreateRequest {
    const strategy = this.strategies.find((s) => s.supports() === type);
    if (!strategy) throw new Error(`No strategy for type: ${type}`);
    return strategy.process(items, base);
  }
}
