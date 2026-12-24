import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { ExplainRepository } from '../services/explain.repository';
import { ProductRepository } from '../../products/data/product.repository';
import { ExplainPage } from './explain.page';

describe('ExplainPage business search', () => {
  let page: ExplainPage;
  let products: jasmine.SpyObj<ProductRepository>;
  let explain: jasmine.SpyObj<ExplainRepository>;

  beforeEach(() => {
    products = jasmine.createSpyObj<ProductRepository>('ProductRepository', ['search']);
    explain = jasmine.createSpyObj<ExplainRepository>('ExplainRepository', ['getExplanation']);
    products.search.and.returnValue(of({ content: [{ id: 'p-1', designation: 'Coca-Cola 1L', reference: 'COCA-1L', stockTotal: 120 }], totalElements: 1, totalPages: 1, number: 0, size: 8 }));
    explain.getExplanation.and.returnValue(of({ entityType: 'STOCK', entityId: 'p-1', summary: 'Stock disponible', confidence: 'HIGH', reasons: [], relatedEvents: [] }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ProductRepository, useValue: products }, { provide: ExplainRepository, useValue: explain },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ]
    });
    page = TestBed.runInInjectionContext(() => new ExplainPage());
  });

  it('searches products by a business term', () => {
    page.searchTerm = 'Coca'; page.searchProducts();
    expect(products.search).toHaveBeenCalledWith('Coca', 0, 8);
    expect(page.searchResults()[0].designation).toBe('Coca-Cola 1L');
  });

  it('maps a selected product to the existing STOCK explanation contract', () => {
    const product = { id: 'p-1', designation: 'Coca-Cola 1L', stockTotal: 120 } as any;
    page.selectProduct(product);
    expect(explain.getExplanation).toHaveBeenCalledWith('STOCK', 'p-1');
    expect(page.selectedProduct()?.designation).toBe('Coca-Cola 1L');
  });

  it('lets the quick actions browse products through the existing paged repository', () => {
    page.quickSearch('products');
    expect(products.search).toHaveBeenCalledWith('', 0, 8);
    expect(page.searchPerformed()).toBeTrue();

    page.quickSearch('stock');
    expect(page.selectedType).toBe('STOCK');
    expect(products.search).toHaveBeenCalledWith('', 0, 8);
    expect(page.searchPerformed()).toBeTrue();
  });

  it('does not display an invented stock quantity when the product has no stock value', () => {
    expect(page.stockSummary({ id: 'p-2', designation: 'No stock projection' })).toBe('admin.explain.stock_unavailable');
    expect(page.stockSummary({ id: 'p-3', designation: 'Empty stock', stockTotal: 0 })).toBe('0');
    expect(page.stockSummary({ id: 'p-4', designation: 'Known stock', stockTotal: 12, unit: 'CARTON' })).toBe('12 CARTON');
  });

  it('keeps unknown explanation enum values readable as received', () => {
    expect(page.localizeEnum('domain', 'UNRECOGNIZED')).toBe('UNRECOGNIZED');
  });
});
