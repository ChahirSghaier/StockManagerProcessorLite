import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { WritableSignal, signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslateLoader, TranslateModule, TranslateService, TranslationObject } from '@ngx-translate/core';
import { firstValueFrom, Observable, Subject, of } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { CurrencyService } from '../../../core/services/currency.service';
import { BarcodeScannerService } from '../../../core/services/barcode-scanner.service';
import { InvoiceKeyboardShortcutsService } from '../services/invoice-keyboard-shortcuts.service';
import { InvoiceFacade } from '../services/domain/invoice-facade.service';
import { InvoiceDetailResponse, InvoiceLineDraft } from '../models/invoice.model';
import { ProductRepository } from '../../products/data/product.repository';
import { ProductSummary } from '../../products/models/product.model';
import { ProductSuggestionCardComponent } from '../../products/components/product-suggestion-card.component';
import { ProductSelectorComponent } from '../../../shared/business-selectors/product-selector/product-selector.component';
import { ProductImageService } from '../../products/services/product-image.service';
import { SalesProductCatalogPage } from './sales-product-catalog.page';

class CatalogTranslateLoader implements TranslateLoader {
  getTranslation(_lang: string): Observable<TranslationObject> {
    return of({
      invoices: {
        sale_page: {
          view_cart: 'Voir le panier ({{count}})',
          add_to_cart: 'Ajouter au panier',
        },
      },
      products: {
        business_search: {
          suggestion_code: 'Code',
          suggestion_unit: 'Unité',
          suggestion_packaging: 'Conditionnement',
          suggestion_price: 'Prix',
          suggestion_stock: 'Stock',
          feedback_idle: 'Prêt',
          feedback_product_selected: '{{name}} ajouté au panier',
          search_aria: 'Rechercher un produit',
        },
      },
    });
  }
}

describe('SalesProductCatalogPage', () => {
  let fixture: ComponentFixture<SalesProductCatalogPage>;
  let facade: jasmine.SpyObj<InvoiceFacade>;
  let lines: WritableSignal<InvoiceLineDraft[]>;
  let product: ProductSummary;

  beforeEach(async () => {
    product = {
      id: 'product-1',
      designation: 'Thé vert',
      reference: 'TEA-01',
      salePrice: 8,
      unit: 'PIECE',
      active: true,
    };
    lines = signal<InvoiceLineDraft[]>([]);
    facade = jasmine.createSpyObj<InvoiceFacade>(
      'InvoiceFacade',
      ['init', 'addProductLine', 'newSale'],
      {
        lines,
        saving: signal(false),
        createdInvoice: signal<InvoiceDetailResponse | null>(null),
        loading: signal(false),
        error: signal<string | null>(null),
      },
    );
    facade.addProductLine.and.callFake((selectedProduct, selectedUnit, quantity = 1) => {
      lines.update((current) => {
        const unit = selectedUnit ?? 'PIECE';
        const existing = current.find((line) => line.productId === selectedProduct.id && line.unit === unit);
        if (existing) {
        existing.quantity += quantity;
        return [...current];
        }
        return [...current, {
        productId: selectedProduct.id,
        designation: selectedProduct.designation,
        unit,
        quantity,
        unitPrice: selectedProduct.salePrice ?? null,
        }];
      });
      return true;
    });

    await TestBed.configureTestingModule({
      imports: [
        SalesProductCatalogPage,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: CatalogTranslateLoader } }),
      ],
      providers: [
        provideRouter([]),
        { provide: InvoiceFacade, useValue: facade },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
        { provide: ProductRepository, useValue: { search: () => of({ content: [product], totalElements: 1, totalPages: 1, number: 0, size: 12 }), getById: () => of(product) } },
        { provide: ProductImageService, useValue: { thumbnail$: () => of(null) } },
        { provide: CurrencyService, useValue: { formatInCurrency: (amount: number) => String(amount) } },
        {
          provide: BarcodeScannerService,
          useValue: { init: jasmine.createSpy('init'), activate: jasmine.createSpy('activate'), deactivate: jasmine.createSpy('deactivate'), barcodeDetected$: new Subject<string>() },
        },
        { provide: InvoiceKeyboardShortcutsService, useValue: { register: jasmine.createSpy('register') } },
      ],
    }).compileComponents();

    await firstValueFrom(TestBed.inject(TranslateService).use('fr'));
    fixture = TestBed.createComponent(SalesProductCatalogPage);
    fixture.detectChanges();
  });

  it('keeps the cart count in the catalogue action synchronized with the shared facade', () => {
    const card = fixture.debugElement.query(By.directive(ProductSuggestionCardComponent)).componentInstance as ProductSuggestionCardComponent;
    card.select.emit(product);
    fixture.detectChanges();

    const cartAction = fixture.debugElement.query(By.css('button[aria-label="Voir le panier (1)"]'));
    expect(cartAction).not.toBeNull();
    expect(facade.addProductLine).toHaveBeenCalledWith(product);
    expect(lines().length).toBe(1);
  });

  it('announces a manual catalogue addition through the polite status region', () => {
    fixture.debugElement.query(By.css('.select-action')).nativeElement.click();
    fixture.detectChanges();

    const selector = fixture.debugElement.query(By.directive(ProductSelectorComponent)).componentInstance as ProductSelectorComponent;
    const status = fixture.debugElement.query(By.css('.catalog-status'));
    expect(selector.feedbackTone()).toBe('found');
    expect(status.nativeElement.getAttribute('aria-live')).toBe('polite');
    expect(status.nativeElement.textContent).toContain('Thé vert ajouté au panier');
  });

  it('increments the existing cart line when the same catalogue product is added repeatedly', () => {
    const card = fixture.debugElement.query(By.directive(ProductSuggestionCardComponent)).componentInstance as ProductSuggestionCardComponent;

    card.select.emit(product);
    card.select.emit(product);
    fixture.detectChanges();

    expect(facade.addProductLine).toHaveBeenCalledTimes(2);
    expect(lines()).toEqual([jasmine.objectContaining({ productId: product.id, quantity: 2 })]);
    expect(fixture.debugElement.query(By.css('button[aria-label="Voir le panier (2)"]'))).not.toBeNull();
  });

  it('passes the chosen unit and quantity from the catalogue card to the shared cart facade', () => {
    const selector = fixture.debugElement.query(By.directive(ProductSelectorComponent)).componentInstance as ProductSelectorComponent;

    selector.addCatalogProduct({ product, unit: 'CARTON', quantity: 3 });
    fixture.detectChanges();

    expect(facade.addProductLine).toHaveBeenCalledWith(product, 'CARTON', 3);
    expect(lines()).toEqual([jasmine.objectContaining({ productId: product.id, unit: 'CARTON', quantity: 3 })]);
    expect(fixture.debugElement.query(By.css('button[aria-label="Voir le panier (3)"]'))).not.toBeNull();
  });

  it('retains the cart when the catalogue page is recreated', () => {
    fixture.debugElement.query(By.css('.select-action')).nativeElement.click();
    fixture.detectChanges();
    expect(lines().length).toBe(1);

    fixture.destroy();
    fixture = TestBed.createComponent(SalesProductCatalogPage);
    fixture.detectChanges();

    expect(lines().length).toBe(1);
    expect(fixture.debugElement.query(By.css('button[aria-label="Voir le panier (1)"]'))).not.toBeNull();
  });
});
