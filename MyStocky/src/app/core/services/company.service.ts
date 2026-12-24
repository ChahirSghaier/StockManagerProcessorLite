import { Injectable, inject } from '@angular/core';
import { LocalConfigService } from './local-config.service';
import { CurrencyService } from './currency.service';

@Injectable({ providedIn: 'root' })
export class CompanyService {
  private readonly config = inject(LocalConfigService);
  private readonly currencySvc = inject(CurrencyService);

  get currency(): string | null {
    return this.currencySvc.currency;
  }

  get currencySymbol(): string {
    return this.currencySvc.symbol();
  }

  get currencyDecimals(): number | null {
    return this.currencySvc.decimals();
  }

  get vatRate(): number {
    return this.config.config()?.vatRate ?? 19;
  }

  get vatRateDecimal(): number {
    return this.vatRate / 100;
  }

  get country(): string {
    return this.config.config()?.country ?? 'TN';
  }

  format(amount: number | null | undefined): string {
    return this.currencySvc.format(amount);
  }

  formatShort(amount: number | null | undefined): string {
    return this.currencySvc.formatShort(amount);
  }

  formatRaw(amount: number | null | undefined): string {
    return this.currencySvc.formatRaw(amount);
  }

  roundMoney(value: number): number {
    const decimals = this.currencyDecimals;
    return decimals == null ? value : Number(Number(value).toFixed(decimals));
  }
}
