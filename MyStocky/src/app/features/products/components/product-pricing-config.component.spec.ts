import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { CompanyService } from '../../../core/services/company.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ProductRepository } from '../data/product.repository';
import { ProductPricingConfigComponent } from './product-pricing-config.component';
import { ProductMoneyV2PricingResponse, ProductSummary } from '../models/product.model';
import { absentMoney, qualifiedMoney } from '../../../core/models/money.model';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { of, Subject, throwError } from 'rxjs';

const response: ProductMoneyV2PricingResponse = {
  schemaVersion: 2,
  purchaseReferenceHt: {
    amountMinor: '9007199254740993', currencyCode: 'TND', currencyScale: 3,
    priceBasis: 'HT', scalePolicyVersion: 'money-scale-v1',
  },
  saleReferenceTtc: {
    amountMinor: '1', currencyCode: 'TND', currencyScale: 3,
    priceBasis: 'TTC', scalePolicyVersion: 'money-scale-v1',
  },
  historicalLegacy: {
    purchaseAmount: '10.000', purchaseBasis: 'LEGACY_UNKNOWN',
    saleAmount: '20.000', saleBasis: 'HT', currencyCode: 'TND',
  },
  saleHtProjection: {
    saleHt: {
      amountMinor: '1', currencyCode: 'TND', currencyScale: 3,
      priceBasis: 'HT', scalePolicyVersion: 'money-scale-v1',
    },
    appliedTaxRate: '0.19', roundingMode: 'HALF_UP',
    recalculatedTtcAmount: '0.001', reproducesReferenceTtc: true,
  },
};

function createComponent() {
  const repository = {
    replacePricingV2: jasmine.createSpy('replacePricingV2').and.returnValue(of(response)),
    applyPricingV2: jasmine.createSpy('applyPricingV2')
      .and.callFake((value: ProductSummary) => ({ ...value, moneyV2Pricing: response })),
    updatePricing: jasmine.createSpy('updatePricing'),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: CompanyService, useValue: { vatRate: 20, vatRateDecimal: 0.2, format: (v: number) => String(v) } },
      { provide: CurrencyService, useValue: {
        currency: 'DZD',
        symbol: () => 'DA',
        formatInCurrency: (value: number | null | undefined, currency: string | null) => value == null ? '—' : `${value}${currency ? ` ${currency}` : ''}`,
      } },
      { provide: TranslateService, useValue: {
        instant: (k: string) => k,
        get: (k: string) => of(k),
        onTranslationChange: new Subject(),
        onLangChange: new Subject(),
        onFallbackLangChange: new Subject(),
        getCurrentLang: () => 'fr',
        getFallbackLang: () => 'en',
      } },
      { provide: ProductRepository, useValue: repository },
    ],
  });

  const component: ProductPricingConfigComponent = TestBed.runInInjectionContext(() => new ProductPricingConfigComponent());
  return { component, repository };
}

const product = { id: 'p-1' } as unknown as ProductSummary;

describe('ProductPricingConfigComponent (S18.5)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('displays a negative margin when sale is below purchase (no silent clamp)', () => {
    const { component } = createComponent();
    component.product = {
      ...product,
      purchasePriceAmount: qualifiedMoney(MoneyDecimal.fromString('20'), 'DZD', 'HT'),
      salePriceAmount: qualifiedMoney(MoneyDecimal.fromString('10'), 'DZD', 'TTC'),
      pricing: { purchaseHt: 20, saleHt: 10, currency: 'DZD' },
    };
    expect(component.marginHT().toString()).toBe('-10');
    expect(component.marginPercent()).toBe(-50);
  });

  it('renders an absent sale tariff as unconfigured instead of zero', () => {
    const { component } = createComponent();
    component.product = {
      id: 'p-absent',
      purchasePrice: 10,
      salePrice: undefined,
      purchasePriceAmount: qualifiedMoney(MoneyDecimal.fromString('10'), 'DZD', 'HT'),
      salePriceAmount: absentMoney('DZD', 'TTC'),
      pricing: { purchaseHt: 10, saleTtc: undefined },
    } as unknown as ProductSummary;

    expect(component.hasSalePriceConfigured()).toBeFalse();
    expect(component.salePriceTtc()).toBeNull();
    expect(component.hasConfiguredMargin()).toBeFalse();
  });

  it('keeps an explicitly configured zero distinct from an absent tariff', () => {
    const { component } = createComponent();
    component.product = {
      id: 'p-zero',
      purchasePrice: 0,
      salePrice: 0,
      purchasePriceAmount: qualifiedMoney(MoneyDecimal.ZERO, 'DZD', 'HT'),
      salePriceAmount: qualifiedMoney(MoneyDecimal.ZERO, 'DZD', 'TTC'),
      pricing: { purchaseHt: 0, saleHt: 0, purchaseTtc: 0, saleTtc: 0, currency: 'DZD' },
    } as unknown as ProductSummary;

    expect(component.hasSalePriceConfigured()).toBeTrue();
    expect(component.salePriceTtc()).toBe(0);
    expect(component.hasConfiguredMargin()).toBeTrue();
  });

  it('does not replace an explicit null tariff with a legacy zero field', () => {
    const { component } = createComponent();
    component.product = {
      id: 'p-null-precedence',
      purchasePrice: 0,
      salePrice: 0,
      purchasePriceAmount: qualifiedMoney(MoneyDecimal.ZERO, 'DZD', 'HT'),
      salePriceAmount: absentMoney('DZD', 'TTC'),
      pricing: { purchaseTtc: 0, saleTtc: null },
    } as unknown as ProductSummary;

    expect(component.hasSalePriceConfigured()).toBeFalse();
    expect(component.salePriceTtc()).toBeNull();
  });

  it('writes both references through Money v2 and never calls the legacy pricing endpoint', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.canConfigure = true;
    component.form.purchaseAmount = '9007199254740.993';
    component.form.purchaseCurrency = 'TND';
    component.form.saleAmount = '0.001';
    component.form.saleCurrency = 'TND';
    const saved = jasmine.createSpy('pricingSaved');
    component.pricingSaved.subscribe(saved);
    component.savePricing();
    expect(repository.replacePricingV2).toHaveBeenCalledWith('p-1', {
      purchaseReferenceHt: {
        amountMinor: '9007199254740993',
        currencyCode: 'TND',
        currencyScale: 3,
        priceBasis: 'HT',
        scalePolicyVersion: 'money-scale-v1',
      },
      saleReferenceTtc: {
        amountMinor: '1',
        currencyCode: 'TND',
        currencyScale: 3,
        priceBasis: 'TTC',
        scalePolicyVersion: 'money-scale-v1',
      },
    });
    expect(repository.updatePricing).not.toHaveBeenCalled();
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it('preserves configured zero as minor-units string and rejects missing references', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.canConfigure = true;
    component.form.purchaseAmount = '0';
    component.form.purchaseCurrency = 'EUR';
    component.form.saleAmount = null;
    component.form.saleCurrency = 'EUR';
    expect(component.isFormValid()).toBeFalse();
    component.form.saleAmount = '0';
    expect(component.isFormValid()).toBeTrue();
    component.savePricing();
    expect(repository.replacePricingV2).toHaveBeenCalledWith('p-1', {
      purchaseReferenceHt: jasmine.objectContaining({ amountMinor: '0', currencyScale: 2 }),
      saleReferenceTtc: jasmine.objectContaining({ amountMinor: '0', currencyScale: 2 }),
    });
  });

  it('rejects unsupported currency, excess scale and negative values before sending a request', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.canConfigure = true;
    component.form.purchaseAmount = '1.0000';
    component.form.purchaseCurrency = 'TND';
    component.form.saleAmount = '-1';
    component.form.saleCurrency = 'ZZZ';
    expect(component.isFormValid()).toBeFalse();
    component.savePricing();
    expect(repository.replacePricingV2).not.toHaveBeenCalled();
    expect(component.error()).toBe('products.pricing_config.pricing_v2_invalid_form');
  });

  it('does not write when the user is not authorized', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.purchaseAmount = '1';
    component.form.purchaseCurrency = 'TND';
    component.form.saleAmount = '1';
    component.form.saleCurrency = 'TND';
    component.savePricing();
    expect(repository.replacePricingV2).not.toHaveBeenCalled();
  });

  it('does not emit a saved event until the API confirms the atomic replacement', () => {
    const { component, repository } = createComponent();
    const pending = new Subject<ProductMoneyV2PricingResponse>();
    (repository.replacePricingV2 as jasmine.Spy).and.returnValue(pending);
    component.product = product;
    component.canConfigure = true;
    component.form.purchaseAmount = '1.234';
    component.form.purchaseCurrency = 'TND';
    component.form.saleAmount = '2.345';
    component.form.saleCurrency = 'TND';
    const saved = jasmine.createSpy('pricingSaved');
    component.pricingSaved.subscribe(saved);
    component.savePricing();
    expect(saved).not.toHaveBeenCalled();
    pending.next(response);
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it('keeps the form open and reports a network failure without emitting success', () => {
    const { component, repository } = createComponent();
    (repository.replacePricingV2 as jasmine.Spy).and.returnValue(
      throwError(() => new Error('network unavailable')),
    );
    component.product = product;
    component.canConfigure = true;
    component.editing.set(true);
    component.form.purchaseAmount = '1.234';
    component.form.purchaseCurrency = 'TND';
    component.form.saleAmount = '2.345';
    component.form.saleCurrency = 'TND';
    const saved = jasmine.createSpy('pricingSaved');
    component.pricingSaved.subscribe(saved);

    component.savePricing();

    expect(component.error()).toBe('products.pricing_config.pricing_v2_save_error');
    expect(component.editing()).toBeTrue();
    expect(saved).not.toHaveBeenCalled();
    expect(repository.updatePricing).not.toHaveBeenCalled();
  });

  it('does not prefill absent V2 references from a V1 historical snapshot', () => {
    const { component, repository } = createComponent();
    component.product = {
      ...product,
      pricingSchemaVersion: 1,
      moneyV2Pricing: {
        schemaVersion: 1,
        purchaseReferenceHt: null,
        saleReferenceTtc: null,
        historicalLegacy: {
          purchaseAmount: '12.345',
          purchaseBasis: 'LEGACY_UNKNOWN',
          saleAmount: '20.000',
          saleBasis: 'HT',
          currencyCode: 'TND',
        },
        saleHtProjection: null,
      },
    };
    component.canConfigure = true;

    component.toggleEdit();

    expect(component.form.purchaseAmount).toBeNull();
    expect(component.form.saleAmount).toBeNull();
    expect(component.isFormValid()).toBeFalse();
    component.savePricing();
    expect(repository.replacePricingV2).not.toHaveBeenCalled();
    expect(repository.updatePricing).not.toHaveBeenCalled();
  });

  it('treats references equal to the persisted V2 values as unchanged and avoids a redundant write', () => {
    const { component, repository } = createComponent();
    component.product = { ...product, moneyV2Pricing: response };
    component.canConfigure = true;
    component.form.purchaseAmount = '9007199254740.993';
    component.form.purchaseCurrency = 'TND';
    component.form.saleAmount = '0.001';
    component.form.saleCurrency = 'TND';

    expect(component.hasUnsavedChanges()).toBeFalse();
    expect(component.canSave()).toBeFalse();
    component.savePricing();
    expect(repository.replacePricingV2).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions while the atomic replacement request is pending', () => {
    const { component, repository } = createComponent();
    const pending = new Subject<ProductMoneyV2PricingResponse>();
    (repository.replacePricingV2 as jasmine.Spy).and.returnValue(pending);
    component.product = product;
    component.canConfigure = true;
    component.form.purchaseAmount = '1.234';
    component.form.purchaseCurrency = 'TND';
    component.form.saleAmount = '2.345';
    component.form.saleCurrency = 'TND';

    component.savePricing();
    component.savePricing();

    expect(component.saving()).toBeTrue();
    expect(component.canSave()).toBeFalse();
    expect(repository.replacePricingV2).toHaveBeenCalledTimes(1);
    pending.next(response);
    pending.complete();
    expect(component.saving()).toBeFalse();
  });

  it('keeps unsaved values open when the user declines discarding them', () => {
    const { component } = createComponent();
    component.product = product;
    component.editing.set(true);
    component.form.purchaseAmount = '12.345';
    component.form.purchaseCurrency = 'TND';
    spyOn(window, 'confirm').and.returnValue(false);

    component.closeEditor();

    expect(component.editing()).toBeTrue();
    expect(component.form.purchaseAmount).toBe('12.345');
  });

  it('closes and resets the editor only after confirming discard', () => {
    const { component } = createComponent();
    component.product = { ...product, moneyV2Pricing: response };
    component.editing.set(true);
    component.form.purchaseAmount = '1.234';
    component.form.purchaseCurrency = 'TND';
    spyOn(window, 'confirm').and.returnValue(true);

    component.closeEditor();

    expect(component.editing()).toBeFalse();
    expect(component.form.purchaseAmount).toBe('9007199254740.993');
  });

  it('keeps entered summary amounts as text with their explicit currency', () => {
    const { component } = createComponent();
    expect(component.enteredAmount('9007199254740.993', 'tnd')).toBe('9007199254740.993 TND');
    expect(component.enteredAmount('0', 'TND')).toBe('0 TND');
    expect(component.enteredAmount(null, '')).toBe('products.pricing_config.summary_missing');
  });

  it('renders separate HT purchase and TTC sale groups with an entered-amount summary', () => {
    createComponent();
    const fixture = TestBed.createComponent(ProductPricingConfigComponent);
    fixture.componentInstance.product = { ...product, moneyV2Pricing: response };
    fixture.componentInstance.canConfigure = true;
    fixture.componentInstance.editing.set(true);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.price-entry-section').length).toBe(2);
    expect(element.querySelector('[name="purchaseReferenceHt"]')).not.toBeNull();
    expect(element.querySelector('[name="saleReferenceTtc"]')).not.toBeNull();
    expect(element.querySelectorAll('.basis-badge').length).toBe(2);
    expect(element.querySelector('.entry-summary')).not.toBeNull();
    expect(getComputedStyle(element.querySelector('app-validation-summary')!).gridColumn).toBe('1 / -1');
  });

  it('isFormValid returns true for valid form', () => {
    const { component } = createComponent();
    component.form.purchaseAmount = '10';
    component.form.purchaseCurrency = 'TND';
    component.form.saleAmount = '20';
    component.form.saleCurrency = 'TND';
    expect(component.isFormValid()).toBeTrue();
  });

  it('fieldErrors shows error only for touched fields', () => {
    const { component } = createComponent();
    component.form.purchaseAmount = '-5';
    component.form.purchaseCurrency = 'TND';
    expect(component.fieldErrors()['purchaseAmount']).toBeUndefined();
    component.onFieldTouched('purchaseAmount');
    expect(component.fieldErrors()['purchaseAmount']).toBeTruthy();
  });

  it('resetForm clears form and errors', () => {
    const { component } = createComponent();
    component.product = product;
    component.canConfigure = true;
    component.form.purchaseAmount = '999';
    component.error.set('some error');
    component.backendError.set({ code: 'UNKNOWN', messageKey: 'form.error.generic', severity: 'error' });
    component.resetForm();
    expect(component.error()).toBeNull();
    expect(component.backendError()).toBeNull();
  });

  it('toggleEdit clears errors and resets form', () => {
    const { component } = createComponent();
    component.product = product;
    component.canConfigure = true;
    component.editing.set(true);
    component.error.set('old error');
    component.toggleEdit();
    expect(component.editing()).toBeFalse();
    expect(component.error()).toBeNull();
    component.toggleEdit();
    expect(component.editing()).toBeTrue();
  });
});
