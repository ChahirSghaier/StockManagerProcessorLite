import { Injectable } from '@angular/core';
import { InvoiceLineDraft } from '../../features/invoices/models/invoice.model';
import { Customer } from '../../features/invoices/models/customer.model';
import { MoneyAmount } from '../models/money.model';
import { MoneyDecimal } from '../utils/money-decimal';

export interface CartRecoverySnapshot {
  timestamp: number;
  lines: InvoiceLineDraft[];
  customer: {
    id?: number;
    code: string;
    fullName: string;
    phone?: string;
    email?: string;
    segment?: string;
    loyaltyLevel?: string;
  } | null;
  paymentMode: string;
  receivedAmount: number;
}

const STORAGE_KEY = 'SMP_LITE_ACTIVE_CART';

@Injectable({ providedIn: 'root' })
export class CartDraftStorageService {

  save(snapshot: CartRecoverySnapshot): boolean {
    try {
      const serializable = {
        ...snapshot,
        lines: snapshot.lines.map((line) => ({
          ...line,
          unitPriceAmount: this.serializeMoney(line.unitPriceAmount),
          baseSalePriceAmount: this.serializeMoney(line.baseSalePriceAmount),
          salePriceAmountsByUnit: Object.fromEntries(Object.entries(line.salePriceAmountsByUnit ?? {})
            .map(([unit, amount]) => [unit, this.serializeMoney(amount)])),
        })),
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
      return true;
    } catch {
      // sessionStorage full or unavailable.
      return false;
    }
  }

  load(): CartRecoverySnapshot | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const snapshot = JSON.parse(raw) as CartRecoverySnapshot & { lines?: Array<Record<string, unknown>> };
      if (!Array.isArray(snapshot.lines)) return null;
      return {
        ...snapshot,
        lines: snapshot.lines.map((stored) => ({
          ...stored,
          unitPriceAmount: this.deserializeMoney(stored['unitPriceAmount']),
          baseSalePriceAmount: this.deserializeMoney(stored['baseSalePriceAmount']),
          salePriceAmountsByUnit: this.deserializeMoneyMap(stored['salePriceAmountsByUnit']),
        }) as unknown as InvoiceLineDraft),
      };
    } catch {
      return null;
    }
  }

  clear(): boolean {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
      return true;
    } catch {
      try {
        // Replace stale contents with an empty recovery record if removal is blocked.
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
          timestamp: Date.now(),
          lines: [],
          customer: null,
          paymentMode: 'ESPECES',
          receivedAmount: 0,
        } satisfies CartRecoverySnapshot));
        return true;
      } catch {
        return false;
      }
    }
  }

  private serializeMoney(amount: MoneyAmount | null | undefined): Record<string, unknown> | null | undefined {
    if (amount == null) return amount;
    return {
      currency: amount.currency,
      basis: amount.basis,
      state: amount.state,
      value: amount.value?.toString() ?? null,
    };
  }

  private deserializeMoney(value: unknown): MoneyAmount | null | undefined {
    if (value == null) return value as null | undefined;
    if (typeof value !== 'object') return undefined;
    const stored = value as Record<string, unknown>;
    if (typeof stored['basis'] !== 'string' || typeof stored['state'] !== 'string') return undefined;
    if (stored['currency'] != null && typeof stored['currency'] !== 'string') return undefined;
    let decimal: MoneyDecimal | null = null;
    if (stored['value'] != null) {
      if (typeof stored['value'] !== 'string') return undefined;
      try { decimal = MoneyDecimal.fromString(stored['value']); } catch { return undefined; }
    }
    if (!['HT', 'TTC', 'LEGACY_UNKNOWN'].includes(stored['basis'] as string)
      || !['ABSENT', 'CONFIGURED_ZERO', 'QUALIFIED', 'LEGACY_UNKNOWN'].includes(stored['state'] as string)) return undefined;
    return {
      currency: (stored['currency'] as string | null | undefined) ?? null,
      basis: stored['basis'] as MoneyAmount['basis'],
      state: stored['state'] as MoneyAmount['state'],
      value: decimal,
    };
  }

  private deserializeMoneyMap(value: unknown): Record<string, MoneyAmount> {
    if (value == null || typeof value !== 'object' || Array.isArray(value)) return {};
    const result: Record<string, MoneyAmount> = {};
    for (const [unit, stored] of Object.entries(value as Record<string, unknown>)) {
      const amount = this.deserializeMoney(stored);
      if (amount) result[unit] = amount;
    }
    return result;
  }
}
