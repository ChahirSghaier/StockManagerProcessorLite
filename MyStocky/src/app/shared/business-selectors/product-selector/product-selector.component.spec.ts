import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProductSelectorComponent } from './product-selector.component';
import { ProductRepository } from '../../../features/products/data/product.repository';
import { CurrencyService } from '../../../core/services/currency.service';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of, Observable } from 'rxjs';
import { ProductPage } from '../../../features/products/data/product.repository';
import { ProductSummary } from '../../../features/products/models/product.model';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { qualifiedMoney } from '../../../core/models/money.model';
import { ProductImageService } from '../../../features/products/services/product-image.service';
import { ProductSuggestionCardComponent } from '../../../features/products/components/product-suggestion-card.component';
import { By } from '@angular/platform-browser';
import { SmpPaginationComponent } from '../../ui/smp-pagination.component';
import { Subject } from 'rxjs';

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) { return of({}); }
}

describe('ProductSelectorComponent', () => {
  let component: ProductSelectorComponent;
  let fixture: ComponentFixture<ProductSelectorComponent>;
  let mockRepo: jasmine.SpyObj<ProductRepository>;

  const mockProduct = (id: string): ProductSummary => ({
    id,
    designation: 'Coca Cola 33cl',
    reference: 'CC33',
    barcode: '590123456',
    salePrice: 1.5,
    unit: 'PIECE',
    stockTotal: 120,
    active: true,
  });

  const mockProducts = (term: string): ProductPage => ({
    content: term === 'coca' ? [mockProduct('1')] : term === '590123456' ? [mockProduct('2')] : [],
    totalElements: 1,
    totalPages: 1,
    number: 0,
    size: 6,
  });

  beforeEach(async () => {
    mockRepo = jasmine.createSpyObj('ProductRepository', ['search']);
    mockRepo.search.and.callFake((term?: string) => of(mockProducts(term ?? '')));

    await TestBed.configureTestingModule({
      imports: [
        ProductSelectorComponent,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [
        { provide: ProductRepository, useValue: mockRepo },
        { provide: ProductImageService, useValue: { thumbnail$: () => of(null) } },
        { provide: CurrencyService, useValue: {
          currency: 'TND',
          formatInCurrency: (v: any, code: string | null) => `${v?.value?.toString?.() ?? v}${code ? ` ${code}` : ''}`,
        } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductSelectorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('uses a context-specific accessible label when provided', () => {
    fixture.componentRef.setInput('ariaLabel', 'Produit du retour');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.ps-input-row input').getAttribute('aria-label'))
      .toBe('Produit du retour');
  });

  it('does not label a product price with the company currency when its currency is absent', () => {
    expect(component.priceLabel(mockProduct('unconfigured'))).toBe('1.5');
  });

  it('searches by designation', (done) => {
    component.query = 'coca';
    component.onInput();
    setTimeout(() => {
      expect(mockRepo.search).toHaveBeenCalledWith('coca', 0, 6);
      expect(component.suggestions().length).toBe(1);
      expect(component.suggestions()[0].designation).toBe('Coca Cola 33cl');
      done();
    }, 300);
  });

  it('searches by barcode', (done) => {
    component.query = '590123456';
    component.onInput();
    setTimeout(() => {
      expect(mockRepo.search).toHaveBeenCalledWith('590123456', 0, 6);
      expect(component.suggestions().length).toBe(1);
      done();
    }, 300);
  });

  it('loads a paged catalogue and allows manual product selection', () => {
    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.componentRef.setInput('showCatalogPrice', true);
    catalogFixture.componentRef.setInput('maxResults', 12);
    const catalog = catalogFixture.componentInstance;
    spyOn(catalog.productSelected, 'emit');
    mockRepo.search.and.returnValue(of({
      content: [mockProduct('catalog-1')],
      totalElements: 25,
      totalPages: 3,
      number: 0,
      size: 12,
    }));
    catalogFixture.detectChanges();

    expect(mockRepo.search).toHaveBeenCalledWith('', 0, 12);
    expect(catalog.suggestions().length).toBe(1);
    expect(catalog.catalogTotalElements()).toBe(25);
    expect(catalog.catalogTotalPages()).toBe(3);
    const card = catalogFixture.debugElement.query(By.directive(ProductSuggestionCardComponent)).componentInstance as ProductSuggestionCardComponent;
    expect(card.showPrice).toBeTrue();
    expect(card.actionLabel).toBe('invoices.sale_page.add_to_cart');
    expect(catalogFixture.debugElement.query(By.directive(SmpPaginationComponent))).not.toBeNull();

    catalog.select(catalog.suggestions()[0]);
    expect(catalog.productSelected.emit).toHaveBeenCalledWith(mockProduct('catalog-1'));
    expect(catalog.suggestions().length).toBe(1);

    catalog.query = 'soda';
    catalog.changeCatalogPage(1);
    expect(mockRepo.search).toHaveBeenCalledWith('soda', 1, 12);
    expect(catalog.catalogPage()).toBe(1);
    catalog.changeCatalogPage(3);
    expect(mockRepo.search).toHaveBeenCalledTimes(2);
    catalogFixture.destroy();
  });

  it('focuses the search field for keyboard-first catalogue use', () => {
    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.detectChanges();

    catalogFixture.componentInstance.focusInput();

    expect(document.activeElement).toBe(catalogFixture.nativeElement.querySelector('.ps-input-row input'));
    catalogFixture.destroy();
  });

  it('announces catalogue loading, empty and error states and offers a retry', () => {
    const first = new Subject<ProductPage>();
    const retry = new Subject<ProductPage>();
    mockRepo.search.and.returnValues(first, retry);
    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.componentRef.setInput('maxResults', 12);
    catalogFixture.detectChanges();
    const catalog = catalogFixture.componentInstance;
    const status = catalogFixture.nativeElement.querySelector('.catalog-status');

    expect(catalog.catalogLoading()).toBeTrue();
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.getAttribute('aria-busy')).toBe('true');

    first.next({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 });
    catalogFixture.detectChanges();
    expect(catalog.catalogLoading()).toBeFalse();
    expect(catalogFixture.nativeElement.querySelector('.catalog-status').textContent).toContain('invoices.sale_page.catalog_empty');

    catalog.retryCatalog();
    retry.error(new Error('offline'));
    catalogFixture.detectChanges();
    expect(catalog.catalogError()).toBeTrue();
    expect(catalogFixture.nativeElement.querySelector('.catalog-status [role="alert"]')).not.toBeNull();
    expect(catalogFixture.nativeElement.querySelector('.catalog-status button')).not.toBeNull();
    catalogFixture.destroy();
  });

  it('offers only sellable units and uses exact configured prices for the selected unit', () => {
    const catalogProduct: ProductSummary = {
      ...mockProduct('catalog-units'),
      salePrice: 8,
      unitHierarchy: {
        baseUnit: 'PIECE',
        rules: [
          { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
          { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 10 },
        ],
        availableUnits: ['PIECE', 'CARTON', 'PALETTE'],
        salesAllowedUnits: ['PIECE', 'PALETTE'],
        defaultSaleUnit: 'PIECE',
        salePrices: {},
        purchasePrices: {},
      },
    };
    mockRepo.search.and.returnValue(of({
      content: [catalogProduct],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 12,
    }));
    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.componentRef.setInput('showCatalogPrice', true);
    catalogFixture.componentRef.setInput('maxResults', 12);
    catalogFixture.detectChanges();

    const card = catalogFixture.debugElement.query(By.directive(ProductSuggestionCardComponent)).componentInstance as ProductSuggestionCardComponent;
    expect(card.catalogUnitOptions.map((option) => option.unit)).toEqual(['PIECE', 'PALETTE']);
    expect(card.catalogUnitOptions[0]).toEqual(jasmine.objectContaining({ available: true, priceLabel: '8' }));
    expect(card.catalogUnitOptions[1].available).toBeFalse();
    expect(card.canAddToCart()).toBeTrue();

    card.selectedCatalogUnit = 'PALETTE';
    expect(card.canAddToCart()).toBeFalse();
    expect(catalogFixture.nativeElement.querySelector('option[value="PALETTE"]').disabled).toBeTrue();
    catalogFixture.destroy();
  });

  it('shows the exact Money v2 TTC value on the product card and disables incompatible currency', () => {
    const exactProduct: ProductSummary = {
      ...mockProduct('money-v2-card'),
      salePrice: undefined,
      pricingSchemaVersion: 2,
      salePriceAmount: qualifiedMoney(MoneyDecimal.fromString('10.001'), 'TND', 'TTC'),
      unitHierarchy: {
        baseUnit: 'PIECE', rules: [], availableUnits: ['PIECE'], salesAllowedUnits: ['PIECE'],
        salePrices: {}, purchasePrices: {},
      },
    };

    expect(component.priceLabel(exactProduct)).toBe('10.001 TND');
    expect(component.catalogSaleUnitOptions(exactProduct)[0]).toEqual(jasmine.objectContaining({
      available: true,
      priceLabel: '10.001 TND',
    }));
    expect(component.catalogSaleUnitOptions({
      ...exactProduct,
      salePriceAmount: qualifiedMoney(MoneyDecimal.fromString('10.001'), 'EUR', 'TTC'),
    })[0].available).toBeFalse();
  });

  it('shows and emits the same exact Money v2 price for a catalogue addition', () => {
    const amount = qualifiedMoney(MoneyDecimal.fromString('10.001'), 'TND', 'TTC');
    const product: ProductSummary = {
      ...mockProduct('money-v2-add'),
      salePrice: undefined,
      pricingSchemaVersion: 2,
      salePriceAmount: amount,
      unitHierarchy: {
        baseUnit: 'PIECE', rules: [], availableUnits: ['PIECE'], salesAllowedUnits: ['PIECE'],
        defaultSaleUnit: 'PIECE', salePrices: {}, purchasePrices: {},
        salePriceAmountsByUnit: { PIECE: amount }, currencyCode: 'TND', unitPricingSchemaVersion: 2,
      },
    };
    mockRepo.search.and.returnValue(of({
      content: [product], totalElements: 1, totalPages: 1, number: 0, size: 12,
    }));
    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.componentRef.setInput('showCatalogPrice', true);
    catalogFixture.componentRef.setInput('maxResults', 12);
    const catalog = catalogFixture.componentInstance;
    spyOn(catalog.catalogProductAdded, 'emit');
    catalogFixture.detectChanges();

    const card = catalogFixture.debugElement.query(By.directive(ProductSuggestionCardComponent)).componentInstance as ProductSuggestionCardComponent;
    expect(card.selectedCatalogPriceLabel()).toBe('10.001 TND');
    catalogFixture.nativeElement.querySelector('.select-action').click();

    expect(catalog.catalogProductAdded.emit).toHaveBeenCalledWith({ product, unit: 'PIECE', quantity: 1 });
    catalogFixture.destroy();
  });

  it('adds a catalogue product with the chosen unit and quantity', () => {
    const catalogProduct: ProductSummary = {
      ...mockProduct('catalog-add'),
      salePrice: 8,
      unitHierarchy: {
        baseUnit: 'PIECE',
        rules: [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 }],
        availableUnits: ['PIECE', 'CARTON'],
        salesAllowedUnits: ['PIECE', 'CARTON'],
        defaultSaleUnit: 'PIECE',
        salePrices: { CARTON: 80 },
        purchasePrices: {},
      },
    };
    mockRepo.search.and.returnValue(of({
      content: [catalogProduct],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 12,
    }));
    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.componentRef.setInput('showCatalogPrice', true);
    catalogFixture.componentRef.setInput('maxResults', 12);
    const catalog = catalogFixture.componentInstance;
    spyOn(catalog.catalogProductAdded, 'emit');
    catalogFixture.detectChanges();

    const card = catalogFixture.debugElement.query(By.directive(ProductSuggestionCardComponent)).componentInstance as ProductSuggestionCardComponent;
    card.selectedCatalogUnit = 'CARTON';
    card.catalogQuantity = 2.5;
    expect(card.selectedCatalogPriceLabel()).toBe('80');
    catalogFixture.detectChanges();
    catalogFixture.nativeElement.querySelector('.select-action').click();

    expect(catalog.catalogProductAdded.emit).toHaveBeenCalledWith({
      product: catalogProduct,
      unit: 'CARTON',
      quantity: 2.5,
    });
    catalogFixture.destroy();
  });

  it('ignores catalogue responses made obsolete by a newer search', (done) => {
    const firstResponse = new Subject<ProductPage>();
    const latestResponse = new Subject<ProductPage>();
    mockRepo.search.and.returnValues(firstResponse, latestResponse);

    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.componentRef.setInput('maxResults', 12);
    const catalog = catalogFixture.componentInstance;
    catalogFixture.detectChanges();
    catalog.query = 'latest';
    catalog.onInput();

    setTimeout(() => {
      expect(mockRepo.search).toHaveBeenCalledWith('latest', 0, 12);
      firstResponse.next({ content: [mockProduct('obsolete')], totalElements: 1, totalPages: 1, number: 0, size: 12 });
      expect(catalog.suggestions()).toEqual([]);

      latestResponse.next({ content: [mockProduct('latest')], totalElements: 1, totalPages: 1, number: 0, size: 12 });
      expect(catalog.suggestions().map((product) => product.id)).toEqual(['latest']);
      catalogFixture.destroy();
      done();
    }, 300);
  });

  it('retains the search term and resets to page zero on a new catalogue search', (done) => {
    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.componentRef.setInput('maxResults', 12);
    const catalog = catalogFixture.componentInstance;
    catalogFixture.detectChanges();
    catalog.catalogPage.set(2);
    catalog.query = 'tea';
    catalog.onInput();

    setTimeout(() => {
      expect(mockRepo.search).toHaveBeenCalledWith('tea', 0, 12);
      expect(catalog.catalogPage()).toBe(0);
      catalogFixture.destroy();
      done();
    }, 300);
  });

  it('keeps arrow-key navigation available while searching the catalogue', () => {
    const catalogFixture = TestBed.createComponent(ProductSelectorComponent);
    catalogFixture.componentRef.setInput('catalogMode', true);
    catalogFixture.detectChanges();
    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });

    catalogFixture.componentInstance.onKeydown(event);

    expect(event.defaultPrevented).toBeFalse();
    catalogFixture.destroy();
  });

  it('emits barcode and catalogue selections through the same product event', () => {
    spyOn(component.productSelected, 'emit');

    component.select(mockProduct('manual'));
    component.query = '590123456';
    component.confirmScan();

    expect(component.productSelected.emit).toHaveBeenCalledTimes(2);
    expect(component.productSelected.emit).toHaveBeenCalledWith(mockProduct('2'));
  });

  it('selects product on enter with matching suggestion', (done) => {
    spyOn(component.productSelected, 'emit');
    component.query = 'coca';
    component.onInput();
    setTimeout(() => {
      component.highlightedIndex = 0;
      component.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(component.productSelected.emit).toHaveBeenCalledWith(jasmine.objectContaining({ designation: 'Coca Cola 33cl' }));
      done();
    }, 300);
  });

  it('clears suggestions on Escape', () => {
    component.suggestions.set([{ id: '1', designation: 'Test' } as any]);
    component.suggestionsVisible = true;
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.suggestionsVisible).toBeFalse();
  });

  it('navigates with ArrowDown/ArrowUp', () => {
    component.suggestions.set([
      { id: '1', designation: 'A' } as any,
      { id: '2', designation: 'B' } as any,
    ]);
    component.highlightedIndex = -1;
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(component.highlightedIndex).toBe(0);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(component.highlightedIndex).toBe(1);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(component.highlightedIndex).toBe(0);
  });

  it('shows empty state when no results', (done) => {
    component.query = 'zzzzzz';
    component.onInput();
    setTimeout(() => {
      expect(component.suggestions().length).toBe(0);
      done();
    }, 300);
  });
});
