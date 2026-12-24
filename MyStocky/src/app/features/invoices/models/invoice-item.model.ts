import { ServiceType } from './service-definition.model';

export interface BillableItem {
  readonly label: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface ProductItem extends BillableItem {
  readonly kind: 'PRODUCT';
  productId: string;
  unit: string;
  locationCode: string;
}

export interface ServiceItem extends BillableItem {
  readonly kind: 'SERVICE';
  serviceId: ServiceType;
  designation: string;
}

export type InvoiceItem = ProductItem | ServiceItem;

export type InvoiceComposition = 'PRODUCT_ONLY' | 'SERVICE_ONLY' | 'MIXED';

export function classifyInvoiceComposition(items: InvoiceItem[]): InvoiceComposition {
  const hasProduct = items.some((i) => i.kind === 'PRODUCT');
  const hasService = items.some((i) => i.kind === 'SERVICE');
  if (hasProduct && hasService) return 'MIXED';
  if (hasService) return 'SERVICE_ONLY';
  return 'PRODUCT_ONLY';
}
