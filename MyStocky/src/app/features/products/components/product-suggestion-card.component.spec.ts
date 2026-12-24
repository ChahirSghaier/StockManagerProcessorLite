import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateLoader, TranslateModule, TranslateService, TranslationObject } from '@ngx-translate/core';
import { Observable, of } from 'rxjs';
import { ProductSummary } from '../models/product.model';
import { ProductImageService } from '../services/product-image.service';
import { ProductSuggestionCardComponent, CatalogSaleUnitOption } from './product-suggestion-card.component';

class CardTranslateLoader implements TranslateLoader {
  getTranslation(_lang: string): Observable<TranslationObject> {
    return of({
      products: {
        business_search: {
          stock_available: 'Available',
          stock_low: 'Low stock',
          stock_out: 'Out of stock',
          stock_unknown: 'Stock unknown',
        },
      },
    });
  }
}

describe('ProductSuggestionCardComponent catalogue card', () => {
  let fixture: ComponentFixture<ProductSuggestionCardComponent>;
  let imageService: jasmine.SpyObj<ProductImageService>;
  let translate: TranslateService;

  const unitOptions: CatalogSaleUnitOption[] = [{
    unit: 'PIECE', label: 'Piece', priceLabel: '10.001 TND', available: true, isDefault: true,
  }];

  async function createCard(overrides: Partial<ProductSummary> = {}, image: string | null = 'blob:product-thumbnail') {
    imageService.thumbnail$.and.returnValue(of(image));
    fixture = TestBed.createComponent(ProductSuggestionCardComponent);
    fixture.componentRef.setInput('product', {
      id: 'product-1',
      designation: 'Green Tea',
      imageIds: ['image-1'],
      unit: 'PIECE',
      unitHierarchy: {
        baseUnit: 'PIECE', rules: [], availableUnits: ['PIECE'], salePrices: {}, purchasePrices: {},
      },
      ...overrides,
    } as ProductSummary);
    fixture.componentRef.setInput('actionLabel', 'Add to cart');
    fixture.componentRef.setInput('catalogUnitOptions', unitOptions);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(async () => {
    imageService = jasmine.createSpyObj<ProductImageService>('ProductImageService', ['thumbnail$']);
    await TestBed.configureTestingModule({
      imports: [
        ProductSuggestionCardComponent,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: CardTranslateLoader } }),
      ],
      providers: [{ provide: ProductImageService, useValue: imageService }],
    }).compileComponents();
    translate = TestBed.inject(TranslateService);
    await translate.use('en').toPromise();
  });

  it('loads the product thumbnail and falls back to initials if the image element fails', async () => {
    const product = {
      id: 'product-1', designation: 'Green Tea', imageIds: ['image-1'], unit: 'PIECE',
      unitHierarchy: { baseUnit: 'PIECE', rules: [], availableUnits: ['PIECE'], salePrices: {}, purchasePrices: {} },
    } as ProductSummary;
    const component = await createCard(product);
    expect(imageService.thumbnail$).toHaveBeenCalledWith(product);
    expect(fixture.nativeElement.querySelector('.product-photo')?.getAttribute('src')).toBe('blob:product-thumbnail');

    fixture.nativeElement.querySelector('.product-photo').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.product-photo')).toBeNull();
    expect(fixture.nativeElement.querySelector('.avatar')?.textContent.trim()).toBe('GT');
    expect(component.selectedCatalogPriceLabel()).toBe('10.001 TND');
  });

  it('shows the initials fallback when no thumbnail is available', async () => {
    await createCard({}, null);
    expect(fixture.nativeElement.querySelector('.product-photo')).toBeNull();
    expect(fixture.nativeElement.querySelector('.avatar')?.textContent.trim()).toBe('GT');
  });

  it('labels available, low, zero and unknown stock distinctly', async () => {
    const cases: Array<{ overrides: Partial<ProductSummary>; expected: string }> = [
      { overrides: { stockTotal: 7 }, expected: 'Available' },
      { overrides: { stockByUnit: { PIECE: { unit: 'PIECE', totalQuantity: 2, status: 'BAS', locations: [] } } }, expected: 'Low stock' },
      { overrides: { stockTotal: 0 }, expected: 'Out of stock' },
      { overrides: {}, expected: 'Stock unknown' },
    ];

    for (const testCase of cases) {
      if (fixture) fixture.destroy();
      await createCard(testCase.overrides);
      const text = fixture.nativeElement.querySelector('.stock-badge').textContent as string;
      expect(text).toContain(testCase.expected);
    }
  });
});
