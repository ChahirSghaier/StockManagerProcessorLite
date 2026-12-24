import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { ProductRepository } from '../data/product.repository';
import { CompanyService } from '../../../core/services/company.service';
import { ToastService } from '../../../core/services/toast.service';
import { ProductUnitConfigComponent } from './product-unit-config.component';
import { ProductSummary } from '../models/product.model';
import { ProductCompositionService } from '../services/product-composition.service';

function createComponent() {
  const repository = {
    updateUnitHierarchy: jasmine.createSpy('updateUnitHierarchy'),
    getUnitHierarchy: jasmine.createSpy('getUnitHierarchy').and.returnValue(of(null)),
    getStockAvailability: jasmine.createSpy('getStockAvailability').and.returnValue(of(null)),
  } as unknown as ProductRepository;
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);

  TestBed.configureTestingModule({
    providers: [
      { provide: ProductRepository, useValue: repository },
      { provide: CompanyService, useValue: { format: (v: number) => `${v.toFixed(3)} DT` } },
      { provide: TranslateService, useValue: { instant: (k: string) => k } },
      { provide: ToastService, useValue: toast },
      ProductCompositionService,
    ],
  });

  const component: ProductUnitConfigComponent = TestBed.runInInjectionContext(() => new ProductUnitConfigComponent());
  return { component, repository, toast };
}

const product = {
  id: 'p-1',
  salePrice: 5.0,
  pricing: { saleTtc: 5.0, purchaseHt: 3.5 },
} as unknown as ProductSummary;

describe('ProductUnitConfigComponent (S13.2 UX & L-D R29)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('renders only an exact configured carton tariff, not a factor-derived price', async () => {
    const repository = {
      updateUnitHierarchy: jasmine.createSpy('updateUnitHierarchy'),
      getUnitHierarchy: jasmine.createSpy('getUnitHierarchy').and.returnValue(of(null)),
      getStockAvailability: jasmine.createSpy('getStockAvailability').and.returnValue(of(null)),
    } as unknown as ProductRepository;
    const translate = {
      currentLang: 'fr',
      onLangChange: of({ lang: 'fr' }),
      onTranslationChange: of({}),
      onDefaultLangChange: of({}),
      onFallbackLangChange: of({}),
      getCurrentLang: () => 'fr',
      getFallbackLang: () => 'en',
      instant: (key: string) => key,
      get: (key: string) => of(key),
      stream: (key: string) => of(key),
    };
    const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);

    await TestBed.configureTestingModule({
      imports: [ProductUnitConfigComponent],
      providers: [
        { provide: ProductRepository, useValue: repository },
        { provide: CompanyService, useValue: { format: (value: number) => `${value.toFixed(3)} DT` } },
        { provide: TranslateService, useValue: translate },
        { provide: ToastService, useValue: toast },
        ProductCompositionService,
      ],
    }).compileComponents();

    const render = async (salePrices: Record<string, number>, autoEdit = false) => {
      const fixture: ComponentFixture<ProductUnitConfigComponent> = TestBed.createComponent(ProductUnitConfigComponent);
      fixture.componentRef.setInput('canConfigure', true);
      fixture.componentRef.setInput('autoEdit', autoEdit);
      fixture.componentRef.setInput('product', {
        ...product,
        unitHierarchy: {
          baseUnit: 'piece',
          availableUnits: ['piece', 'carton'],
          rules: [{ fromUnit: 'carton', toUnit: 'piece', factor: 12 }],
          salePrices,
          purchasePrices: {},
        },
      } as ProductSummary);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    };

    const missingTariff = await render({});
    expect(missingTariff.nativeElement.querySelectorAll('.tier-card').length).toBe(2);
    expect(missingTariff.nativeElement.querySelector('.tier-configured-price')).toBeNull();

    const zeroTariff = await render({ carton: 0 });
    expect(zeroTariff.componentInstance.configuredSalePrice('CARTON')).toBe(0);
    expect(zeroTariff.nativeElement.querySelector('.tier-configured-price')?.textContent).toContain('0.000 DT');

    const editing = await render({ carton: 0 }, true);
    expect(editing.componentInstance.editing()).toBeTrue();
    expect(editing.componentInstance.configuredSalePrice('CARTON')).toBe(0);
    expect(editing.nativeElement.querySelector('.tier-configured-price')).toBeNull();
    expect(editing.nativeElement.querySelector('.pricing-accordion')).not.toBeNull();
    expect(editing.nativeElement.querySelectorAll('.pricing-content input[type="text"][inputmode="decimal"]').length).toBeGreaterThan(0);
  });

  it('builds the carton relation without presenting a derived price as a configured tariff', () => {
    const { component } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.composition.carton.enabled = true;
    component.composition.carton.quantityInBase = 12;

    component.onCompositionChanged();

    expect(component.form.rules.length).toBe(1);
    expect(component.form.rules[0]).toEqual(jasmine.objectContaining({ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 }));
    expect(component.configuredSalePrice('CARTON')).toBeNull();
    expect(component.compositionSummaries().length).toBeGreaterThanOrEqual(1);
  });

  it('computes palette packaging chaining without inventing a palette tariff', () => {
    const { component } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.composition.carton.enabled = true;
    component.composition.carton.quantityInBase = 12;
    component.composition.palette.enabled = true;
    component.composition.palette.quantityInCartons = 40;

    component.onCompositionChanged();

    expect(component.totalPaletteInBase()).toBe(480);
    expect(component.configuredSalePrice('PALETTE')).toBeNull();
    expect(component.form.rules.length).toBe(2);
  });

  it('keeps exact configured unit tariffs, including a configured zero', () => {
    const { component } = createComponent();
    component.form.salePrices = { carton: '0', palette: '18.5' };

    expect(component.configuredSalePrice('CARTON')).toBe(0);
    expect(component.configuredSalePrice('PALETTE')).toBe(18.5);
    expect(component.configuredSalePrice('PACKET')).toBeNull();
  });

  it('treats the base sale price as product pricing and exposes overrides only for non-base units', () => {
    const { component } = createComponent();
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 24 }];

    expect(component.salePriceUnits()).toEqual(['carton']);
    expect(component.purchasePriceUnits()).toContain('PIECE');
  });

  it('adds an empty rule without inventing a packaging factor', () => {
    const { component } = createComponent();
    component.form.baseUnit = 'PIECE';

    component.addRule();

    expect(component.form.rules.length).toBe(1);
    expect(component.form.rules[0]).toEqual({ fromUnit: '', toUnit: '', factor: 0 });
  });

  it('keeps adding an empty draft instead of deriving a duplicate from defaults', () => {
    const { component } = createComponent();
    component.form.baseUnit = 'PIECE';

    component.addRule();
    component.addRule();

    expect(component.form.rules.length).toBe(2);
    expect(component.form.rules.every((rule) => !rule.fromUnit && !rule.toUnit && rule.factor === 0)).toBeTrue();
  });

  it('rejects a rule linking the same unit at save time', () => {
    const { component } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PACKET';
    component.form.rules = [{ fromUnit: 'PACKET', toUnit: 'PACKET', factor: 1 }];
    component.save();

    expect(component.ruleErrors(0).row).toBe('products.unit_config.rule_same_units');
  });

  it('rejects a cyclic rule graph at save time', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.rules = [
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40 },
      { fromUnit: 'PIECE', toUnit: 'PALETTE', factor: 1 },
    ];
    component.form.baseUnit = 'PALETTE';

    component.save();

    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
    expect(component.validationSummary()).toBe('products.unit_config.rules_invalid');
  });

  it('rejects a configured unit path disconnected from the base unit', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
      { fromUnit: 'PALETTE', toUnit: 'PACKET', factor: 40 },
    ];

    component.save();

    expect(component.ruleErrors(1).row).toBe('products.unit_config.rule_path_invalid');
    expect(component.isFormValid()).toBeFalse();
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
  });

  it('rejects parent-child edges that violate unit family or packaging direction', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'PIECE', toUnit: 'CARTON', factor: 12 }];

    component.save();

    expect(component.ruleErrors(0).row).toBe('products.unit_config.rule_incompatible');
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
  });

  it('reports a cycle in the conversion chain instead of truncating silently', () => {
    const { component } = createComponent();
    component.form.baseUnit = 'PIECE';
    component.form.rules = [
      { fromUnit: 'PIECE', toUnit: 'PALETTE', factor: 1 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40 },
    ];

    expect(component.chainHints().cycle).toBeTrue();
  });

  it('builds the chain in dependency order for valid rules', () => {
    const { component } = createComponent();
    component.form.baseUnit = 'PIECE';
    component.form.rules = [
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40 },
    ];

    const chain = component.chainHints();
    expect(chain.cycle).toBeFalse();
    expect(chain.units.map((u) => u.unit)).toEqual(['palette', 'carton', 'packet', 'piece']);
  });

  it('blocks saving when a rule is incomplete or invalid', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.rules = [{ fromUnit: '', toUnit: 'PIECE', factor: 6 }];

    component.save();

    expect(component.error()).toBe('products.unit_config.rules_invalid');
    expect(component.validationSummary()).toBe('products.unit_config.rules_invalid');
    expect(component.ruleErrors(0).fromUnit).toBe('products.unit_config.unit_required');
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
  });

  it('rejects a decimal factor at save', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'PACKET', toUnit: 'PIECE', factor: 2.5 }];

    component.save();

    expect(component.error()).toBe('products.unit_config.rules_invalid');
    expect(component.ruleErrors(0).factor).toBe('products.unit_config.factor_invalid');
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
  });

  it('maps duplicate rules to the affected row instead of exposing raw data', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 12 },
    ];

    component.save();

    expect(component.ruleErrors(1).row).toBe('products.unit_config.rule_duplicate');
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
  });

  it('maps negative non-base unit prices to field errors before submit', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 6 }];
    component.form.salePrices = { carton: '-1' };

    component.save();

    expect(component.priceErrors('CARTON').sale).toBe('products.unit_config.price_invalid');
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
  });

  it('accepts factor 1 as a valid composition', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'PACKET', toUnit: 'PIECE', factor: 1 }];
    (repository.updateUnitHierarchy as jasmine.Spy).and.returnValue(of(null));

    component.save();

    expect(component.error()).toBeNull();
    expect(repository.updateUnitHierarchy).toHaveBeenCalledWith('p-1', jasmine.objectContaining({
      rules: jasmine.arrayContaining([
        jasmine.objectContaining({ fromUnit: 'packet', toUnit: 'piece', factor: 1 }),
      ]),
    }));
  });

  it('saves valid rules without silent filtering', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
    ];
    (repository.updateUnitHierarchy as jasmine.Spy).and.returnValue(of(null));

    component.save();

    expect(repository.updateUnitHierarchy).toHaveBeenCalledWith('p-1', jasmine.objectContaining({
      baseUnit: 'piece',
      rules: jasmine.arrayContaining([
        jasmine.objectContaining({ fromUnit: 'packet', toUnit: 'piece', factor: 6 }),
        jasmine.objectContaining({ fromUnit: 'carton', toUnit: 'packet', factor: 24 }),
      ]),
    }));
  });

  it('omits base-unit sale overrides from the hierarchy payload', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 24 }];
    component.form.salePrices = { piece: '99', carton: '25' };
    (repository.updateUnitHierarchy as jasmine.Spy).and.returnValue(of(null));

    component.save();

    const payload = (repository.updateUnitHierarchy as jasmine.Spy).calls.mostRecent().args[1];
    expect(payload.salePrices).toEqual({ carton: '25' });
  });

  it('round-trips every multi-level relation unchanged even when server order is shuffled', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 20 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
    ];
    (repository.updateUnitHierarchy as jasmine.Spy).and.returnValue(of({ baseUnit: 'piece', rules: component.form.rules }));

    expect(component.orderedRules().map((rule) => rule.fromUnit)).toEqual(['PALETTE', 'CARTON', 'PACKET']);
    component.save();

    expect(repository.updateUnitHierarchy).toHaveBeenCalledWith('p-1', jasmine.objectContaining({
      baseUnit: 'piece',
      rules: [
        { fromUnit: 'carton', toUnit: 'packet', factor: 24 },
        { fromUnit: 'palette', toUnit: 'carton', factor: 20 },
        { fromUnit: 'packet', toUnit: 'piece', factor: 6 },
      ],
    }));
  });

  it('announces the successful save with a toast (Lot E R31)', () => {
    const { component, repository, toast } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 }];
    (repository.updateUnitHierarchy as jasmine.Spy).and.returnValue(of({ baseUnit: 'piece', rules: [] }));

    component.save();

    expect(toast.success).toHaveBeenCalledWith('products.unit_config.save_success');
  });

  it('prevents duplicate submissions while saving', () => {
    const { component, repository } = createComponent();
    const pending = new Subject<any>();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 }];
    (repository.updateUnitHierarchy as jasmine.Spy).and.returnValue(pending.asObservable());

    component.save();
    component.save();

    expect(repository.updateUnitHierarchy).toHaveBeenCalledTimes(1);
    expect(component.saving()).toBeTrue();

    pending.next({ baseUnit: 'piece', rules: [] });
    pending.complete();
  });

  it('preserves backend validation detail without replaying submitted values', () => {
    const { component, repository, toast } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 }];
    (repository.updateUnitHierarchy as jasmine.Spy).and.returnValue(throwError(() => ({
      error: { message: 'factor PACKET 6 rejected for p-1' },
    })));

    component.save();

    expect(component.error()).toBe('factor PACKET 6 rejected for p-1');
    expect(toast.error).toHaveBeenCalledWith('factor PACKET 6 rejected for p-1');
  });

  it('maps base-unit history rejection to a localized actionable message', () => {
    const { component, repository } = createComponent();
    component.product = product;
    component.form.baseUnit = 'KILOGRAMME';
    (repository.updateUnitHierarchy as jasmine.Spy).and.returnValue(throwError(() => ({
      error: { message: "Impossible de modifier l'unite de base ('piece' vers 'kg') : historique de mouvements." },
    })));

    component.save();

    expect(component.error()).toBe('products.unit_config.base_change_restricted');
  });

  it('requires confirmation before resetting edited values', () => {
    const { component } = createComponent();
    component.product = product;
    component.form.baseUnit = 'PIECE';
    component.form.rules = [{ fromUnit: 'PACKET', toUnit: 'PIECE', factor: 99 }];

    component.requestReset();

    expect(component.showResetConfirm()).toBeTrue();
    expect(component.form.rules[0].factor).toBe(99);

    component.confirmReset();

    expect(component.showResetConfirm()).toBeFalse();
    expect(component.form.rules).toEqual([]);
  });
});
