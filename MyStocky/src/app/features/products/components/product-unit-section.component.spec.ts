import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { ProductUnitSectionComponent } from './product-unit-section.component';
import { ProductCompositionService } from '../services/product-composition.service';
import { ProductSummary } from '../models/product.model';

describe('ProductUnitSectionComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProductUnitSectionComponent, TranslateModule.forRoot()],
      providers: [ProductCompositionService],
    });
  });

  it('renders simple base unit when product has no unitHierarchy', () => {
    const fixture = TestBed.createComponent(ProductUnitSectionComponent);
    const comp = fixture.componentInstance;
    comp.product = {
      id: 'prod-1',
      reference: 'SKU-001',
      designation: 'Produit Simple',
      unit: 'PIECE',
    } as unknown as ProductSummary;
    fixture.detectChanges();

    expect(comp.hasPackaging()).toBeFalse();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.base-unit-row')).toBeTruthy();
    expect(el.querySelector('.composition-badge')?.textContent).toContain('products.unit_section.base_only');
  });

  it('renders hierarchy in parent-to-base order and ignores stale summary text', () => {
    const fixture = TestBed.createComponent(ProductUnitSectionComponent);
    const comp = fixture.componentInstance;
    comp.product = {
      id: 'prod-2',
      reference: 'SKU-002',
      designation: 'Produit Pack',
      unit: 'PIECE',
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [
          { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12, factorToBase: 12 },
          { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40, factorToBase: 480 },
        ],
        availableUnits: ['PIECE', 'CARTON', 'PALETTE'],
        salePrices: {},
        purchasePrices: {},
      },
      conditioningSummary: ['1 Carton = 12 Pièces', '1 Palette = 40 Cartons (480 Pièces)'],
    } as unknown as ProductSummary;
    fixture.detectChanges();

    expect(comp.hasPackaging()).toBeTrue();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.composition-badge')?.textContent).toContain('products.unit_config.composition_coherent');
    const relations = Array.from(el.querySelectorAll('.packaging-relation')) as HTMLElement[];
    expect(relations.length).toBe(2);
    expect(relations.map((relation) => relation.querySelector('.relation-parent strong')?.textContent?.trim())).toEqual([
      '1 products.unit.PALETTE',
      '1 products.unit.CARTON',
    ]);
    expect(relations[0].textContent).toContain('40 products.unit_plural.CARTON');
    expect(relations[1].textContent).toContain('12 products.unit_plural.PIECE');
    expect(el.querySelector('.conditioning-summary')).toBeNull();
  });

  it('renders no-packaging hint when hierarchy exists but has no active carton/palette rules', () => {
    const fixture = TestBed.createComponent(ProductUnitSectionComponent);
    const comp = fixture.componentInstance;
    comp.product = {
      id: 'prod-3',
      reference: 'SKU-003',
      designation: 'Produit Sans Règle',
      unit: 'PIECE',
      unitHierarchy: {
        baseUnit: 'PIECE',
        rules: [],
        availableUnits: ['PIECE'],
        salePrices: {},
        purchasePrices: {},
      },
    } as unknown as ProductSummary;
    fixture.detectChanges();

    expect(comp.hasPackaging()).toBeFalse();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.composition-badge')?.textContent).toContain('products.unit_section.base_only');
  });
});
