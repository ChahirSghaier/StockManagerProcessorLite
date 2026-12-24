import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { CategoryRepository } from '../data/category.repository';
import { ProductRepository } from '../data/product.repository';
import { ProductImageService } from '../services/product-image.service';
import { ProductPricingPage } from './product-pricing.page';
import { legacyUnknownMoney, qualifiedMoney } from '../../../core/models/money.model';
import { MoneyDecimal } from '../../../core/utils/money-decimal';

function createPage(sessionRole: 'ADMIN' | 'AGENT' | null = 'ADMIN') {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: () => 'p-1' } } },
      },
      { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      { provide: ProductRepository, useValue: { getById: jasmine.createSpy('getById') } },
      { provide: CategoryRepository, useValue: { all: jasmine.createSpy('all') } },
      { provide: ProductImageService, useValue: {} },
      { provide: CurrencyService, useValue: { formatInCurrency: (v: number, code: string | null) => `${v}${code ? ` ${code}` : ''}` } },
      { provide: AuthSessionService, useValue: { role: signal(sessionRole) } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
    ],
  });

  const page: ProductPricingPage = TestBed.runInInjectionContext(() => new ProductPricingPage());
  return { page };
}

describe('ProductPricingPage (F R-33)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('offers configuration only to the ADMIN role', () => {
    const { page } = createPage('ADMIN');
    expect(page.isAdmin()).toBeTrue();
  });

  it('denies pricing configuration to AGENT (F R-33 D1)', () => {
    const { page } = createPage('AGENT');
    expect(page.isAdmin()).toBeFalse();
  });

  it('treats a null role as not authorized, never defaulting to ADMIN (F R-48 D4)', () => {
    const { page } = createPage(null);
    expect(page.isAdmin()).toBeFalse();
  });

  it('shows an explicit unconfigured label for an absent price but preserves zero', () => {
    const { page } = createPage();
    expect(page.money(undefined)).toBe('products.pricing.notConfigured');
    expect(page.money(0, 'TND')).toBe('0 TND');
  });

  it('keeps historical prices visibly unqualified instead of calling them unconfigured', () => {
    const { page } = createPage();
    const amount = legacyUnknownMoney(MoneyDecimal.fromString('12.345'), null);

    expect(page.moneyAmount(amount)).toContain('LEGACY_UNKNOWN');
    expect(page.moneyAmount(amount)).not.toContain('TND');
  });

  it('labels qualified references with their explicit basis', () => {
    const { page } = createPage();
    const amount = qualifiedMoney(MoneyDecimal.fromString('12.345'), 'TND', 'HT');

    expect(page.moneyAmount(amount)).toBe('12.345 TND HT');
  });

  it('formats exact TND purchase HT and sale TTC references with three decimals', () => {
    const { page } = createPage();
    const purchase = qualifiedMoney(MoneyDecimal.fromString('9007199254740.993'), 'TND', 'HT');
    const sale = qualifiedMoney(MoneyDecimal.fromString('10.000'), 'TND', 'TTC');

    expect(page.moneyAmount(purchase)).toBe('9007199254740.993 TND HT');
    expect(page.moneyAmount(sale)).toBe('10.000 TND TTC');
  });

  it('does not substitute HT or a company currency for a missing product price currency', () => {
    const { page } = createPage();
    const product = {
      salePrice: null,
      pricing: { saleTtc: null, saleHt: 8, currency: null },
    } as unknown as import('../models/product.model').ProductSummary;

    expect(page.moneyAmount(product.salePriceAmount)).toBe('products.pricing.notConfigured');
  });

  it('does not present a margin when either configured price is absent', () => {
    const { page } = createPage();
    const product = {
      id: 'p-absent',
      purchasePrice: 10,
      salePrice: undefined,
      pricing: { purchaseHt: 10, saleHt: undefined, marginRate: 0 },
    } as unknown as import('../models/product.model').ProductSummary;

    expect(page.hasConfiguredMargin(product)).toBeFalse();
    expect(page.marginLabel(product)).toBe('products.pricing.marginUnavailable');
  });

  it('does not claim a purchase reference when its backend tax basis is unqualified', () => {
    const { page } = createPage();
    const product = {
      id: 'p-ref',
      salePrice: 23.8,
      purchasePriceAmount: legacyUnknownMoney(MoneyDecimal.fromString('10'), 'TND'),
      salePriceAmount: qualifiedMoney(MoneyDecimal.fromString('23.8'), 'TND', 'TTC'),
      pricing: {
        saleHt: 20,
        saleTtc: 23.8,
        currency: 'TND',
      },
    } as unknown as import('../models/product.model').ProductSummary;

    expect(page.moneyAmount(product.purchasePriceAmount)).toContain('LEGACY_UNKNOWN');
    expect(page.moneyAmount(product.salePriceAmount)).toBe('23.8 TND TTC');
    expect(page.hasConfiguredMargin(product)).toBeFalse();
  });
});
