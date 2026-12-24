import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { ProductHeaderComponent } from './product-header.component';
import { CurrencyService } from '../../../core/services/currency.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { ProductSummary } from '../models/product.model';

function createComponent(currencyCode: string | null = 'TND') {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LocalConfigService,
        useValue: { config: () => (currencyCode ? { currency: currencyCode } : {}) },
      },
      CurrencyService,
      { provide: TranslateService, useValue: { instant: (k: string) => k } },
    ],
  });

  const component: ProductHeaderComponent = TestBed.runInInjectionContext(
    () => new ProductHeaderComponent(),
  );
  const currencySvc = TestBed.inject(CurrencyService);
  return { component, currencySvc };
}

const PRODUCT: ProductSummary = {
  id: 'p-1',
  designation: 'Test Product',
  purchasePrice: 10,
  salePrice: 15,
  stockTotal: 5,
  active: true,
};

describe('ProductHeaderComponent', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('formats per-product metric values using their explicit currency', () => {
    const { component } = createComponent('TND');
    component.stockValue = 1500;
    component.product = { ...PRODUCT, pricing: { currency: 'EUR' } };

    expect(component.formatMetric(component.stockValue)).toContain('€');
  });

  it('does not assign company currency to a product metric whose currency is unknown', () => {
    const { component } = createComponent('TND');
    component.product = PRODUCT;

    const formatted = component.formatMetric(1500);
    expect(formatted).not.toContain('DT');
    expect(formatted).not.toContain('$');
  });

  it('preserves exact string amounts, negative values and three TND decimals', () => {
    const { component } = createComponent('TND');
    component.product = { ...PRODUCT, pricing: { currency: 'TND' } };

    const formatted = component.formatMetric('-12345678901234567890.125');
    expect(formatted).toContain('DT');
    expect(formatted).toContain(',125');
    expect(formatted.startsWith('-')).toBeTrue();
  });

  it('formats stock values using the configured TND currency', () => {
    const { currencySvc } = createComponent('TND');
    // Verify CurrencyService resolves TND correctly
    expect(currencySvc.currency).toBe('TND');
    expect(currencySvc.symbol()).toBe('DT');
    // Verify formatting produces DT suffix, not $
    const formatted = currencySvc.format(1500);
    expect(formatted).toContain('DT');
    expect(formatted).not.toContain('$');
  });

  it('formats stock values using EUR when configured as EUR', () => {
    const { currencySvc } = createComponent('EUR');
    expect(currencySvc.currency).toBe('EUR');
    expect(currencySvc.symbol()).toBe('€');
    const formatted = currencySvc.format(1500);
    expect(formatted).toContain('€');
    expect(formatted).not.toContain('$');
  });

  it('formats stock values using USD symbol only when explicitly configured as USD', () => {
    const { currencySvc } = createComponent('USD');
    expect(currencySvc.currency).toBe('USD');
    expect(currencySvc.symbol()).toBe('$');
    const formatted = currencySvc.format(1500);
    expect(formatted).toContain('$');
  });

  it('does not silently substitute a currency when none is configured', () => {
    const { currencySvc } = createComponent(null);
    expect(currencySvc.currency).toBeNull();
    // Formatting should still work without injecting USD
    const formatted = currencySvc.format(1500);
    expect(formatted).not.toContain('$');
    expect(formatted).not.toContain('DT');
  });

  describe('FE-2.2.2 currency resolution for stock valuation', () => {
    it('uses the product own currency when defined on pricing', () => {
      const { component } = createComponent('TND');
      component.product = {
        ...PRODUCT,
        pricing: { currency: 'EUR' },
      };
      expect(component.resolvedCurrency).toBe('EUR');
    });

    it('uses explicit currency input override over product currency', () => {
      const { component } = createComponent('TND');
      component.product = {
        ...PRODUCT,
        pricing: { currency: 'EUR' },
      };
      component.currency = 'USD';
      expect(component.resolvedCurrency).toBe('USD');
    });

    it('keeps currency unknown when the product has no pricing currency', () => {
      const { component } = createComponent('TND');
      component.product = PRODUCT;
      expect(component.resolvedCurrency).toBeNull();
    });
  });
});
