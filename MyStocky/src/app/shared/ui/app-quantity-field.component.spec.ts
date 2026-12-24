import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AppQuantityFieldComponent } from './app-quantity-field.component';
import { ProductSummary } from '../../features/products/models/product.model';

function makeProduct(overrides: Partial<ProductSummary> = {}): ProductSummary {
  return {
    id: '1', libelle: 'Test', sku: 'T1', description: '',
    prixAchat: 10, prixVente: 15, stockTotal: 100,
    unit: 'PIECE',
    unitHierarchy: {
      baseUnit: 'PIECE',
      rules: [
        { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 24, factorToBase: 24 },
      ],
      availableUnits: ['PIECE', 'CARTON'],
      salePrices: {}, purchasePrices: {},
    },
    ...overrides,
  } as ProductSummary;
}

describe('AppQuantityFieldComponent', () => {
  let fixture: ComponentFixture<AppQuantityFieldComponent>;
  let component: AppQuantityFieldComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppQuantityFieldComponent, TranslateModule.forRoot()],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', {
      products: {
        unit: { PIECE: 'Pièce', CARTON: 'Carton' },
        unit_plural: { PIECE: 'pièces', CARTON: 'cartons' },
        unit_config: { conversion_unavailable: 'Conversion indisponible' },
        unit_selector: { quantity_conversion: '{{quantity}} {{unit}} = {{baseQuantity}} {{base}}' },
        quantity_field: {
          available: 'Disponible : {{quantity}} {{unit}}',
          after_operation: 'Après opération : {{quantity}} {{unit}}',
        },
      },
    });
    translate.use('fr').subscribe();

    fixture = TestBed.createComponent(AppQuantityFieldComponent);
    component = fixture.componentInstance;
  });

  it('creates', () => {
    expect(component).toBeTruthy();
  });

  it('defaults to base unit when product is set', () => {
    component.product = makeProduct();
    component.ngOnChanges({ product: { currentValue: component.product } } as any);
    fixture.detectChanges();

    expect(component.unit).toBe('PIECE');
  });

  it('shows conversion line for non-base unit', () => {
    component.product = makeProduct();
    component.unit = 'CARTON';
    component.quantity = 5;
    fixture.detectChanges();

    expect(component.conversionLine()).toBe('5 cartons = 120 pièces');
  });

  it('uses a singular unit name when the entered quantity is one', () => {
    component.product = makeProduct();
    component.unit = 'CARTON';
    component.quantity = 1;
    fixture.detectChanges();

    expect(component.conversionLine()).toBe('1 Carton = 24 pièces');
  });

  it('shows empty conversion line when quantity is 0', () => {
    component.product = makeProduct();
    component.unit = 'CARTON';
    component.quantity = 0;
    fixture.detectChanges();

    expect(component.conversionLine()).toBe('');
  });

  it('shows empty conversion line when base unit is selected', () => {
    component.product = makeProduct();
    component.unit = 'PIECE';
    component.quantity = 5;
    fixture.detectChanges();

    expect(component.conversionLine()).toBe('');
  });

  it('computes availableStock in selected unit from base quantity', () => {
    component.product = makeProduct();
    component.unit = 'CARTON';
    component.availableQuantityInBase = 240;
    fixture.detectChanges();

    expect(component.availableStock()).toBe(10);
  });

  it('returns base quantity when unit is base unit', () => {
    component.product = makeProduct();
    component.unit = 'PIECE';
    component.availableQuantityInBase = 240;
    fixture.detectChanges();

    expect(component.availableStock()).toBe(240);
  });

  it('returns null when availableQuantityInBase is null', () => {
    component.product = makeProduct();
    component.unit = 'CARTON';
    component.availableQuantityInBase = null;
    fixture.detectChanges();

    expect(component.availableStock()).toBeNull();
  });

  it('does not show a base-unit stock estimate when the selected unit has no configured conversion', () => {
    component.product = makeProduct({
      unitHierarchy: { baseUnit: 'PIECE', rules: [], availableUnits: ['PIECE', 'CARTON'], salePrices: {}, purchasePrices: {} },
    });
    component.unit = 'CARTON';
    component.quantity = 2;
    component.availableQuantityInBase = 24;
    fixture.detectChanges();

    expect(component.conversionLine()).toBe('Conversion indisponible');
    expect(component.availableStock()).toBeNull();
    expect(component.afterOperation()).toBeNull();
  });

  it('computes afterOperation', () => {
    component.product = makeProduct();
    component.unit = 'CARTON';
    component.availableQuantityInBase = 240;
    component.quantity = 3;
    fixture.detectChanges();

    expect(component.afterOperation()).toBe(7);
  });

  it('emits quantityChange on quantity change', () => {
    spyOn(component.quantityChange, 'emit');
    component.onQuantityChange(10);

    expect(component.quantityChange.emit).toHaveBeenCalledWith(10);
  });

  it('emits unitChange on unit change', () => {
    spyOn(component.unitChange, 'emit');
    component.onUnitChange('CARTON');

    expect(component.unitChange.emit).toHaveBeenCalledWith('CARTON');
  });
});
