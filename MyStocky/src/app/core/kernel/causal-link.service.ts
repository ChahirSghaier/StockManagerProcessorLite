import { Injectable } from '@angular/core';

interface IntentRecord {
  readonly kind: string;
  readonly correlationId: string;
  readonly timestamp: number;
}

const CAUSAL_MAP: Record<string, string[]> = {
  ADJUSTMENT: ['SALE', 'RETURN'],
  TRANSFER: ['SALE', 'RETURN'],
  LOCATION_CREATE: ['SYSTEM_INIT', 'COMPANY_INIT'],
  LOCATION_UPDATE: ['SYSTEM_INIT'],
  LOCATION_ARCHIVE: ['SYSTEM_INIT'],
  PRODUCT_CREATE: ['SYSTEM_INIT', 'PURCHASE_RECEIPT'],
  PRODUCT_UPDATE: ['PURCHASE_RECEIPT'],
  PRODUCT_PRICE_CHANGE: ['SALE', 'PRODUCT_CREATE'],
  CATEGORY_CREATE: ['SYSTEM_INIT', 'PRODUCT_CREATE'],
  CATEGORY_UPDATE: ['PRODUCT_CREATE'],
  CATEGORY_DELETE: ['PRODUCT_CREATE'],
  SESSION_OPENED: ['SYSTEM_INIT', 'COMPANY_INIT'],
  SESSION_CLOSED: ['SESSION_OPENED'],
  ADMIN_USER_CREATE: ['SYSTEM_INIT', 'COMPANY_INIT'],
  ADMIN_USER_UPDATE: ['ADMIN_USER_CREATE'],
  ADMIN_USER_STATUS_CHANGE: ['ADMIN_USER_CREATE'],
  PROMOTION_CREATE: ['SYSTEM_INIT', 'COMPANY_INIT'],
  PROMOTION_UPDATE: ['PROMOTION_CREATE'],
  PROMOTION_DELETE: ['PROMOTION_CREATE'],
  CUSTOMER_CREATE: ['SYSTEM_INIT', 'COMPANY_INIT'],
  CUSTOMER_UPDATE: ['CUSTOMER_CREATE'],
  CUSTOMER_DELETE: ['CUSTOMER_CREATE'],
  SERVICE_CONFIG_SAVE: ['SYSTEM_INIT'],
  INVOICE_CANCELLATION: ['SALE', 'PAYMENT'],
  CASH_VERIFICATION: ['SESSION_OPENED'],
};

@Injectable({ providedIn: 'root' })
export class CausalLinkService {
  private readonly intents = new Map<string, IntentRecord>();

  record(kind: string, correlationId: string): void {
    this.intents.set(kind, { kind, correlationId, timestamp: Date.now() });
  }

  consumeParents(kind: string): string[] {
    const dependentKinds = CAUSAL_MAP[kind];
    if (!dependentKinds || dependentKinds.length === 0) return [];

    const parents: string[] = [];
    for (const parentKind of dependentKinds) {
      const record = this.intents.get(parentKind);
      if (record) {
        parents.push(record.correlationId);
      }
    }
    return parents;
  }

  clear(): void {
    this.intents.clear();
  }
}
