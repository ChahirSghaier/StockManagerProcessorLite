import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ActivatedRoute, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProductDetailStore } from '../stores/product-detail.store';
import { ProductEditPage } from './product-edit.page';
import { ProductSummary } from '../models/product.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';

function createPage(overrides?: { product?: ProductSummary | null; loading?: boolean; error?: string | null }) {
  const product = overrides?.product ?? null;
  const store = {
    loading: signal(overrides?.loading ?? false),
    error: signal(overrides?.error ?? null),
    product: signal(product),
    categories: signal([{ id: 'cat-1', name: 'Boissons' }]),
    loadProduct: jasmine.createSpy('loadProduct'),
    loadCategories: jasmine.createSpy('loadCategories'),
    loadProductMovements: jasmine.createSpy('loadProductMovements'),
    update: jasmine.createSpy('update'),
  };
  const toast = jasmine.createSpyObj('ToastService', ['success', 'error']);

  TestBed.configureTestingModule({
    providers: [
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: () => 'p-1' } } },
      },
      { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      { provide: ProductDetailStore, useValue: store },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
      { provide: ToastService, useValue: toast },
      { provide: CurrencyService, useValue: { currency: 'TND' } },
    ],
  });

  const page: ProductEditPage = TestBed.runInInjectionContext(() => new ProductEditPage());
  return { page, store, toast };
}

describe('ProductEditPage (S18.5)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('loads product and categories on init', () => {
    const { page, store } = createPage();
    page.ngOnInit();
    expect(store.loadProduct).toHaveBeenCalledWith('p-1');
    expect(store.loadCategories).toHaveBeenCalled();
  });

  it('populates form from product', () => {
    const product = {
      id: 'p-1',
      purchasePrice: 5,
      salePrice: 10,
      reference: 'SKU-001',
      designation: 'Test Product',
      categoryId: 'cat-1',
      barcode: '123456',
      attributs: { brand: 'BrandX' },
      description: 'A test product',
    } as ProductSummary;
    const { page } = createPage({ product });
    page.ngOnInit();
    expect(page.form.sku).toBe('SKU-001');
    expect(page.form.name).toBe('Test Product');
    expect(page.form.categoryId).toBe('cat-1');
    expect(page.form.barcode).toBe('123456');
    expect(page.form.brand).toBe('BrandX');
    expect(page.form.description).toBe('A test product');
  });

  it('isFormValid returns false when required fields are empty', () => {
    const { page } = createPage();
    page.form = { sku: '', name: '', categoryId: '', barcode: '', brand: '', description: '' };
    expect(page.isFormValid()).toBeFalse();
  });

  it('isFormValid returns true when required fields are filled', () => {
    const { page } = createPage();
    page.form = { sku: 'SKU-001', name: 'Product', categoryId: 'cat-1', barcode: '', brand: '', description: '' };
    expect(page.isFormValid()).toBeTrue();
  });

  it('submit marks all required fields as touched and blocks if invalid', () => {
    const { page, store } = createPage({ product: { id: 'p-1' } as ProductSummary });
    page.form = { sku: '', name: '', categoryId: '', barcode: '', brand: '', description: '' };
    page.save();
    expect(page.touchedFields().has('sku')).toBeTrue();
    expect(page.touchedFields().has('name')).toBeTrue();
    expect(page.touchedFields().has('categoryId')).toBeTrue();
    expect(store.update).not.toHaveBeenCalled();
  });

  it('submit calls store.update with correct request', () => {
    const product = {
      id: 'p-1',
      purchasePrice: 5,
      salePrice: 10,
      reference: 'SKU-001',
      designation: 'Test',
      categoryId: 'cat-1',
      pricing: { tax: { vatRate: 20, vatEnabled: true, purchaseVatIncluded: false }, currency: 'TND' },
    } as unknown as ProductSummary;
    const { page, store, toast } = createPage({ product });
    page.form = { sku: 'SKU-001', name: 'Test', categoryId: 'cat-1', barcode: '', brand: '', description: '' };
    store.update.and.returnValue(of(product));
    page.save();
    expect(store.update).toHaveBeenCalledWith('p-1', jasmine.objectContaining({
      sku: 'SKU-001',
      nom: 'Test',
      categorieId: 'cat-1',
    }));
    expect(toast.success).toHaveBeenCalledOnceWith('products.edit.update_success');
  });

  it('navigate away on successful update', () => {
    const product = {
      id: 'p-1',
      purchasePrice: 5,
      salePrice: 10,
      reference: 'SKU-001',
      designation: 'Test',
      categoryId: 'cat-1',
      pricing: { tax: { vatRate: 20, vatEnabled: true, purchaseVatIncluded: false }, currency: 'TND' },
    } as unknown as ProductSummary;
    const { page, store } = createPage({ product });
    const router = TestBed.inject(Router);
    page.form = { sku: 'SKU-001', name: 'Test', categoryId: 'cat-1', barcode: '', brand: '', description: '' };
    store.update.and.returnValue(of(product));
    page.save();
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', 'p-1']);
  });

  it('backend field error stays attached to the field without a duplicate toast', () => {
    const product = {
      id: 'p-1',
      purchasePrice: 5,
      salePrice: 10,
      reference: 'SKU-001',
      designation: 'Test',
      categoryId: 'cat-1',
      pricing: { tax: { vatRate: 20, vatEnabled: true, purchaseVatIncluded: false }, currency: 'TND' },
    } as unknown as ProductSummary;
    const { page, store, toast } = createPage({ product });
    page.form = { sku: 'SKU-001', name: 'Test', categoryId: 'cat-1', barcode: '', brand: '', description: '' };
    store.update.and.returnValue(throwError(() => ({ error: { message: 'SKU already exists', code: 'PRODUCT_SKU_ALREADY_EXISTS', field: 'sku' } })));
    page.save();
    expect(page.backendError()).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('reports a generic backend update error through a toast', () => {
    const product = {
      id: 'p-1', purchasePrice: 5, salePrice: 10, reference: 'SKU-001', designation: 'Test', categoryId: 'cat-1',
      pricing: { tax: { vatRate: 20, vatEnabled: true, purchaseVatIncluded: false }, currency: 'TND' },
    } as unknown as ProductSummary;
    const { page, store, toast } = createPage({ product });
    page.form = { sku: 'SKU-001', name: 'Test', categoryId: 'cat-1', barcode: '', brand: '', description: '' };
    store.update.and.returnValue(throwError(() => new Error('failed')));

    page.save();

    expect(toast.error).toHaveBeenCalledOnceWith('products.edit.update_rejected');
    expect(page.backendError()).toBeNull();
  });

  it('does not use an inherited HT value as TTC when the base sale price is absent', () => {
    const product = {
      id: 'p-1',
      reference: 'SKU-001',
      designation: 'Test',
      categoryId: 'cat-1',
      salePrice: undefined,
      pricing: { saleHt: 8, tax: { vatRate: 20, vatEnabled: true, purchaseVatIncluded: false }, currency: 'TND' },
    } as unknown as ProductSummary;
    const { page, store } = createPage({ product });
    page.form = { sku: 'SKU-001', name: 'Test', categoryId: 'cat-1', barcode: '', brand: '', description: '' };

    page.save();

    expect(store.update).not.toHaveBeenCalled();
  });

  it('keeps the existing TTC base price when editing another field', () => {
    const product = {
      id: 'p-1',
      purchasePrice: 5,
      salePrice: 10,
      reference: 'SKU-001',
      designation: 'Test',
      categoryId: 'cat-1',
      pricing: { saleHt: 8, tax: { vatRate: 20, vatEnabled: true, purchaseVatIncluded: false }, currency: 'TND' },
    } as unknown as ProductSummary;
    const { page, store } = createPage({ product });
    page.form = { sku: 'SKU-001', name: 'Changed name', categoryId: 'cat-1', barcode: '', brand: '', description: '' };
    store.update.and.returnValue(of(product));

    page.save();

    expect((store.update.calls.mostRecent().args[1] as any).prix.prixVente).toBe(10);
  });

  it('blocks resubmission when the configured currency is absent or unsupported', () => {
    const { page } = createPage();
    const pricedProduct = { purchasePrice: 5, salePrice: 10, pricing: { currency: 'TRY' } } as ProductSummary;

    expect(page.canResubmitPricing(pricedProduct)).toBeFalse();
    expect(page.canResubmitPricing({ ...pricedProduct, pricing: { currency: undefined } })).toBeFalse();
    expect(page.canResubmitPricing({ ...pricedProduct, pricing: { currency: 'TND' } })).toBeTrue();
  });

  it('cancel navigates back to product detail', () => {
    const { page } = createPage();
    const router = TestBed.inject(Router);
    page.onCancel();
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', 'p-1']);
  });

  it('fieldErrors shows error only for touched fields', () => {
    const { page } = createPage();
    page.form = { sku: '', name: '', categoryId: '', barcode: '', brand: '', description: '' };
    expect(page.fieldErrors()['sku']).toBeUndefined();
    page.onFieldTouched('sku');
    expect(page.fieldErrors()['sku']).toBeTruthy();
  });
});
