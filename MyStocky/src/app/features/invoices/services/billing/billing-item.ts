import { MoneyAmount } from '../../../../core/models/money.model';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';

export interface BillingItem {
  readonly kind: 'PRODUCT' | 'SERVICE';
  readonly lineId?: number | null;
  getLabel(): string;
  getTotal(): number | string;
  getQuantity(): number;
  getUnitPrice(): number | string;
}

export class ProductBillingItem implements BillingItem {
  readonly kind = 'PRODUCT' as const;

  constructor(
    public readonly productId: string,
    public readonly designation: string,
    public readonly unit: string,
    public readonly locationCode: string,
    public quantity: number,
    public unitPrice: number | null,
    public readonly lineId?: number | null,
    public readonly unitPriceAmount?: MoneyAmount,
  ) {}

  getLabel(): string { return this.designation; }
  getTotal(): number | string {
    if (this.unitPriceAmount?.value) {
      return this.unitPriceAmount.value.multiply(MoneyDecimal.fromNumber(this.quantity)).toString();
    }
    return this.quantity * (this.unitPrice ?? 0);
  }
  getQuantity(): number { return this.quantity; }
  getUnitPrice(): number | string {
    return this.unitPriceAmount?.value?.toString() ?? this.unitPrice ?? 0;
  }
}

export class ServiceBillingItem implements BillingItem {
  readonly kind = 'SERVICE' as const;

  constructor(
    public readonly serviceId: string,
    public readonly designation: string,
    public quantity: number,
    public unitPrice: number,
    public readonly lineId?: number | null,
  ) {}

  getLabel(): string { return this.designation; }
  getTotal(): number { return this.quantity * this.unitPrice; }
  getQuantity(): number { return this.quantity; }
  getUnitPrice(): number { return this.unitPrice; }
}
