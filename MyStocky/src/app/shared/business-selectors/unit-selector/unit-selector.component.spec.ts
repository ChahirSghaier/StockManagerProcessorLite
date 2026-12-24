import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { UnitSelectorComponent } from './unit-selector.component';
import { ProductSummary } from '../../../features/products/models/product.model';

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

describe('UnitSelectorComponent', () => {
  let fixture: ComponentFixture<UnitSelectorComponent>;
  let component: UnitSelectorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UnitSelectorComponent, TranslateModule.forRoot()],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', {
      products: {
        unit: { PIECE: 'Pièce', CARTON: 'Carton' },
        unit_plural: { PIECE: 'pièces', CARTON: 'cartons' },
        unit_selector: {
          option_relation: '{{unit}} · {{factor}} {{child}}',
          conversion_hint: '1 {{unit}} = {{factor}} {{base}}',
          placeholder: 'Sélectionner une unité',
        },
        unit_config: { conversion_unavailable: 'Conversion indisponible' },
      },
    });
    translate.use('fr').subscribe();

    fixture = TestBed.createComponent(UnitSelectorComponent);
    component = fixture.componentInstance;
  });

  it('creates', () => {
    expect(component).toBeTruthy();
  });

  it('defaults to base unit when product is set', () => {
    component.product = makeProduct();
    component.ngOnChanges({ product: { currentValue: component.product } } as any);
    fixture.detectChanges();

    expect(component.selectedUnit).toBe('PIECE');
  });

  it('lists available units from product hierarchy', () => {
    component.product = makeProduct();
    fixture.detectChanges();

    const units = component.units();
    expect(units).toContain('PIECE');
    expect(units).toContain('CARTON');
  });

  it('uses the prefiltered invoice units instead of the product hierarchy', () => {
    component.product = makeProduct();
    component.allowedUnits = ['PIECE'];
    fixture.detectChanges();
    expect(component.units()).toEqual(['PIECE']);
  });

  it('returns only PIECE when product is null', () => {
    component.product = null;
    fixture.detectChanges();

    expect(component.units()).toEqual(['PIECE']);
  });

  it('emits selectedUnitChange on unit change', () => {
    spyOn(component.selectedUnitChange, 'emit');
    component.product = makeProduct();
    fixture.detectChanges();

    component.onUnitChange('CARTON');

    expect(component.selectedUnitChange.emit).toHaveBeenCalledWith('CARTON');
  });

  it('does not emit a unit that is outside the supplied allow-list', () => {
    spyOn(component.selectedUnitChange, 'emit');
    component.allowedUnits = ['PIECE'];
    component.onUnitChange('CARTON');
    expect(component.selectedUnitChange.emit).not.toHaveBeenCalled();
  });

  it('renders a single allowed unit read-only when requested', () => {
    component.allowedUnits = ['PIECE'];
    component.readonly = true;
    component.selectedUnit = 'PIECE';
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select');
    expect(select.disabled).withContext(`readonly=${component.readonly}; units=${JSON.stringify(component.units())}; html=${select.outerHTML}`).toBeTrue();
    expect(component.units()).toEqual(['PIECE']);
  });

  it('shows conversion hint when non-base unit is selected', () => {
    component.product = makeProduct();
    component.selectedUnit = 'CARTON';
    fixture.detectChanges();

    expect(component.conversionHint()).toBe('1 Carton = 24 pièces');
  });

  it('shows empty hint when base unit is selected', () => {
    component.product = makeProduct();
    component.selectedUnit = 'PIECE';
    fixture.detectChanges();

    expect(component.conversionHint()).toBe('');
  });

  it('shows conversion unavailable when a selected unit has no configured relation', () => {
    const product = makeProduct({ unitHierarchy: undefined });
    component.product = product;
    component.selectedUnit = 'CARTON';
    fixture.detectChanges();

    expect(component.conversionHint()).toBe('Conversion indisponible');
  });

  it('shows conversion unavailable instead of implying a factor when the selected unit has no route', () => {
    component.product = makeProduct({
      unitHierarchy: { baseUnit: 'PIECE', rules: [], availableUnits: ['PIECE', 'CARTON'], salePrices: {}, purchasePrices: {} },
    });
    component.selectedUnit = 'CARTON';
    fixture.detectChanges();

    expect(component.conversionHint()).toBe('Conversion indisponible');
  });

  it('does not render units outside the supplied allow-list', () => {
    component.product = makeProduct();
    component.allowedUnits = ['PIECE'];
    component.selectedUnit = 'PIECE';
    fixture.detectChanges();

    const options = Array.from(fixture.nativeElement.querySelectorAll('option')) as HTMLOptionElement[];
    expect(options.map((option) => option.value)).toEqual(['PIECE']);
  });

  it('does not show empty option when a unit is already selected', () => {
    component.product = makeProduct();
    component.selectedUnit = 'CARTON';
    fixture.detectChanges();

    const options = fixture.nativeElement.querySelectorAll('option');
    const emptyOptions = Array.from(options).filter((o: any) => o.value === '');
    expect(emptyOptions.length).toBe(0);
  });
});
