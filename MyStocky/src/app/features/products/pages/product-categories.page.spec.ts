import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { CategoryRepository } from '../data/category.repository';
import { ProductRepository } from '../data/product.repository';
import { CategoryIntentFactory } from '../services/category-intent.factory';
import { ProductImageService } from '../services/product-image.service';
import { ProductCategoriesPage } from './product-categories.page';
import { ToastService } from '../../../core/services/toast.service';

function createPage(sessionRole: 'ADMIN' | 'AGENT' | null = 'ADMIN') {
  const emptyCategoriesPage = { content: [], totalElements: 0, totalPages: 1, page: 0, pageSize: 12, hasNext: false, hasPrevious: false };
  const categoryRepository = {
    list: jasmine.createSpy('list').and.returnValue(of(emptyCategoriesPage)),
    all: jasmine.createSpy('all').and.returnValue(of([])),
    create: jasmine.createSpy('create'),
    update: jasmine.createSpy('update'),
    delete: jasmine.createSpy('delete'),
    assignProducts: jasmine.createSpy('assignProducts').and.returnValue(of(undefined)),
  };
  const productRepository = {
    byCategory: jasmine.createSpy('byCategory').and.returnValue(of({ content: [], totalElements: 0, totalPages: 1, number: 0, size: 8 })),
    listByQuery: jasmine.createSpy('listByQuery').and.returnValue(of({ content: [], totalElements: 0, totalPages: 1, number: 0, size: 8 })),
    getById: jasmine.createSpy('getById').and.returnValue(of({ id: 'product-1', active: true, categoryId: 'category-1' })),
  };
  const categoryIntentFactory = {
    create: jasmine.createSpy('create'),
    update: jasmine.createSpy('update'),
    delete: jasmine.createSpy('delete'),
  };
  const toast = jasmine.createSpyObj('ToastService', ['success', 'error']);
  const languageChanges = new Subject<any>();
  let currentLanguage = 'fr';
  TestBed.configureTestingModule({
    providers: [
      { provide: CategoryRepository, useValue: categoryRepository },
      { provide: CategoryIntentFactory, useValue: categoryIntentFactory },
      { provide: ProductRepository, useValue: productRepository },
      { provide: ProductImageService, useValue: {} },
      { provide: CurrencyService, useValue: {
        format: (v: number) => String(v),
        formatInCurrency: (v: number | null | undefined, code: string | null) => v == null ? '—' : `${v}${code ? ` ${code}` : ''}`,
      } },
      { provide: AuthSessionService, useValue: { role: signal(sessionRole) } },
      {
        provide: UserContextService,
        useValue: { rolePersona: () => ({ icon: '', headlineKey: 'k', descriptionKey: 'd', tone: '', labelKey: '' }) },
      },
      {
        provide: TranslateService,
        useValue: {
          get currentLang() { return currentLanguage; },
          defaultLang: 'fr',
          onLangChange: languageChanges.asObservable(),
          instant: (key: string) => key === 'k' || key === 'd' ? `${currentLanguage}:${key}` : key,
        },
      },
      { provide: ToastService, useValue: toast },
    ],
  });

  const page: ProductCategoriesPage = TestBed.runInInjectionContext(() => new ProductCategoriesPage());
  return {
    page,
    productRepository,
    categoryRepository,
    categoryIntentFactory,
    toast,
    changeLanguage: (lang: string) => {
      currentLanguage = lang;
      languageChanges.next({ lang, translations: {} });
    },
  };
}

describe('ProductCategoriesPage (F R-33)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('notifies category creation only after the repository confirms it', () => {
    const { page, categoryRepository, toast } = createPage();
    const created$ = new Subject<any>();
    const category = { id: 'category-new', name: 'Snacks', productsCount: 0 };
    categoryRepository.create.and.returnValue(created$);
    page.form = { nom: 'Snacks', description: '' };

    page.saveCategory();
    expect(toast.success).not.toHaveBeenCalled();

    created$.next(category);
    created$.complete();

    expect(toast.success).toHaveBeenCalledOnceWith('products.categories.create_success');
  });

  it('reports a category save error through one toast', () => {
    const { page, categoryRepository, toast } = createPage();
    categoryRepository.create.and.returnValue(throwError(() => new Error('failed')));
    page.form = { nom: 'Snacks', description: '' };

    page.saveCategory();

    expect(toast.error).toHaveBeenCalledOnceWith('products.categories.saveBackendError');
    expect(page.error()).toBeNull();
  });

  it('keeps the create/edit/delete workflow available to the ADMIN role', () => {
    const { page } = createPage('ADMIN');
    expect(page.isAdmin()).toBeTrue();
  });

  it('hides the create/edit/delete workflow from AGENT (F R-33 D1)', () => {
    const { page } = createPage('AGENT');
    expect(page.isAdmin()).toBeFalse();
  });

  it('formats product sale price only with its explicit currency', () => {
    const { page } = createPage();
    const product = { salePrice: 0, pricing: { currency: null } } as any;

    expect(page.productSalePrice(product)).toBe('0');
    expect(page.productSalePrice({ ...product, salePrice: null, pricing: { saleTtc: null, saleHt: 8 } })).toBe('—');
  });

  it('refreshes the role workflow banner when the language changes', () => {
    const { page, changeLanguage } = createPage();

    expect(page.workflowTitle()).toBe('fr:k');
    expect(page.workflowDescription()).toBe('fr:d');

    changeLanguage('ar');

    expect(page.workflowTitle()).toBe('ar:k');
    expect(page.workflowDescription()).toBe('ar:d');
  });

  it('selects and deselects an individual product', () => {
    const { page } = createPage();

    page.setProductSelected('product-1', true);
    expect(page.isProductSelected('product-1')).toBeTrue();
    expect(page.selectedProductCount()).toBe(1);

    page.setProductSelected('product-1', false);
    expect(page.isProductSelected('product-1')).toBeFalse();
    expect(page.selectedProductCount()).toBe(0);
  });

  it('selects a blank row click but leaves explicit actions alone', () => {
    const { page } = createPage();

    page.onProductRowClick('product-1', { target: document.createElement('div') } as unknown as MouseEvent);
    expect(page.isProductSelected('product-1')).toBeTrue();

    const detailsLink = document.createElement('a');
    page.onProductRowClick('product-2', { target: detailsLink } as unknown as MouseEvent);
    expect(page.isProductSelected('product-2')).toBeFalse();
  });

  it('selects only visible products and preserves selections from another page', () => {
    const { page } = createPage();
    page.products.set([{ id: 'visible-1' }, { id: 'visible-2' }] as any);
    page.setProductSelected('other-page', true);

    page.setVisibleProductsSelected(true);
    expect(page.selectedProductIds()).toEqual(['other-page', 'visible-1', 'visible-2']);
    expect(page.areAllVisibleProductsSelected()).toBeTrue();

    page.setProductSelected('visible-1', false);
    expect(page.areAllVisibleProductsSelected()).toBeFalse();
    expect(page.areSomeVisibleProductsSelected()).toBeTrue();

    page.setVisibleProductsSelected(false);
    expect(page.selectedProductIds()).toEqual(['other-page']);
  });

  it('keeps the selection while loading another page in the same category', () => {
    const { page, productRepository } = createPage();
    page.selectedCategory.set({ id: 'category-1' } as any);
    page.setProductSelected('product-1', true);

    page.changeProductPage(1);

    expect(page.productPageIndex()).toBe(1);
    expect(page.isProductSelected('product-1')).toBeTrue();
    expect(productRepository.listByQuery).toHaveBeenCalledWith({
      page: 1, pageSize: 8, categoryId: 'category-1', search: undefined, stockStatus: 'all', sort: 'dateCreation', direction: 'DESC',
    });
  });

  it('searches within the selected category and resets pagination', () => {
    const { page, productRepository } = createPage();
    page.selectedCategory.set({ id: 'category-1' } as any);
    page.productPageIndex.set(2);
    page.onProductSearch('  tea  ');
    page.setProductSort('name-asc');

    expect(productRepository.listByQuery).toHaveBeenCalledWith({
      page: 0, pageSize: 8, categoryId: 'category-1', search: 'tea', stockStatus: 'all', sort: 'nom', direction: 'ASC',
    });
  });

  it('applies stock filters and name sorting to the current category', () => {
    const { page, productRepository } = createPage();
    page.selectedCategory.set({ id: 'category-1' } as any);
    page.productPageIndex.set(1);

    page.setProductSort('name-desc');
    expect(productRepository.listByQuery).toHaveBeenCalledWith({
      page: 0, pageSize: 8, categoryId: 'category-1', search: undefined, stockStatus: 'all', sort: 'nom', direction: 'DESC',
    });

    productRepository.listByQuery.calls.reset();
    page.productPageIndex.set(1);
    page.setProductStockFilter('out');
    expect(productRepository.listByQuery).toHaveBeenCalledWith({
      page: 0, pageSize: 8, categoryId: 'category-1', search: undefined, stockStatus: 'out', sort: 'nom', direction: 'DESC',
    });
  });

  it('clears the selection when switching to a different category', () => {
    const { page } = createPage();
    page.selectedCategory.set({ id: 'category-1' } as any);
    page.setProductSelected('product-1', true);

    page.selectCategory({ id: 'category-2' } as any);

    expect(page.selectedProductIds()).toEqual([]);
  });

  it('revalidates and moves one active product to its chosen category', () => {
    const { page, productRepository, categoryRepository } = createPage();
    const source = { id: 'category-1', name: 'Source' };
    const destination = { id: 'category-2', name: 'Destination' };
    categoryRepository.list.and.returnValue(of({
      content: [source, destination], totalElements: 2, totalPages: 1, page: 0, pageSize: 12, hasNext: false, hasPrevious: false,
    }));
    productRepository.getById.and.returnValue(of({ id: 'product-1', active: true, categoryId: source.id } as any));
    page.selectedCategory.set(source as any);
    page.availableCategories.set([source, destination] as any);
    page.setIndividualCategoryTarget('product-1', destination.id);
    page.products.set([{ id: 'product-1', designation: 'Tea', categoryId: source.id } as any]);

    page.assignProductToCategory(page.products()[0]);

    expect(productRepository.getById).toHaveBeenCalledWith('product-1');
    expect(categoryRepository.assignProducts).toHaveBeenCalledWith(destination.id, ['product-1']);
    expect(page.isProductSelected('product-1')).toBeFalse();
    expect(page.individualCategoryTarget('product-1')).toBe('');
    expect(categoryRepository.list).toHaveBeenCalled();
    expect(productRepository.listByQuery).toHaveBeenCalledWith({
      page: 0, pageSize: 8, categoryId: source.id, search: undefined, stockStatus: 'all', sort: 'dateCreation', direction: 'DESC',
    });
  });

  it('refuses an individual move when the product is no longer active', () => {
    const { page, productRepository, categoryRepository } = createPage();
    const source = { id: 'category-1', name: 'Source' };
    const destination = { id: 'category-2', name: 'Destination' };
    productRepository.getById.and.returnValue(of({ id: 'product-1', active: false, categoryId: source.id } as any));
    page.selectedCategory.set(source as any);
    page.availableCategories.set([source, destination] as any);
    page.setIndividualCategoryTarget('product-1', destination.id);
    page.products.set([{ id: 'product-1', designation: 'Tea', categoryId: source.id } as any]);

    page.assignProductToCategory(page.products()[0]);

    expect(categoryRepository.assignProducts).not.toHaveBeenCalled();
    expect(page.error()).toBe('products.categories.productChanged');
  });

  it('opens and cancels bulk confirmation without changing selection', () => {
    const { page, categoryRepository } = createPage();
    page.selectedCategory.set({ id: 'category-1', name: 'Source' } as any);
    page.availableCategories.set([
      { id: 'category-1', name: 'Source' },
      { id: 'category-2', name: 'Destination' },
    ] as any);
    page.setProductSelected('product-1', true);
    page.bulkCategoryTarget.set('category-2');

    page.requestBulkCategoryChange();
    expect(page.bulkAssignConfirmOpen()).toBeTrue();
    expect(page.bulkPendingProductIds()).toEqual(['product-1']);

    page.cancelBulkCategoryChange();
    expect(page.bulkAssignConfirmOpen()).toBeFalse();
    expect(page.isProductSelected('product-1')).toBeTrue();
    expect(categoryRepository.assignProducts).not.toHaveBeenCalled();
  });

  it('revalidates and moves all selected products in one bulk operation', () => {
    const { page, productRepository, categoryRepository } = createPage();
    const source = { id: 'category-1', name: 'Source' };
    const destination = { id: 'category-2', name: 'Destination' };
    categoryRepository.list.and.returnValue(of({
      content: [source, destination], totalElements: 2, totalPages: 1, page: 0, pageSize: 12, hasNext: false, hasPrevious: false,
    }));
    productRepository.getById.and.callFake((id: string) => of({ id, active: true, categoryId: source.id } as any));
    page.selectedCategory.set(source as any);
    page.availableCategories.set([source, destination] as any);
    page.setProductSelected('product-1', true);
    page.setProductSelected('product-2', true);
    page.bulkCategoryTarget.set(destination.id);

    page.requestBulkCategoryChange();
    page.confirmBulkCategoryChange();

    expect(productRepository.getById).toHaveBeenCalledWith('product-1');
    expect(productRepository.getById).toHaveBeenCalledWith('product-2');
    expect(categoryRepository.assignProducts).toHaveBeenCalledOnceWith(destination.id, ['product-1', 'product-2']);
    expect(page.selectedProductIds()).toEqual([]);
    expect(page.bulkCategoryTarget()).toBe('');
    expect(page.bulkAssignConfirmOpen()).toBeFalse();
    expect(categoryRepository.list).toHaveBeenCalled();
    expect(productRepository.listByQuery).toHaveBeenCalledWith({
      page: 0, pageSize: 8, categoryId: source.id, search: undefined, stockStatus: 'all', sort: 'dateCreation', direction: 'DESC',
    });
  });

  it('does not move stale products and removes only stale ids from selection', () => {
    const { page, productRepository, categoryRepository } = createPage();
    const source = { id: 'category-1', name: 'Source' };
    const destination = { id: 'category-2', name: 'Destination' };
    categoryRepository.list.and.returnValue(of({
      content: [source, destination], totalElements: 2, totalPages: 1, page: 0, pageSize: 12, hasNext: false, hasPrevious: false,
    }));
    productRepository.getById.and.callFake((id: string) => of({
      id,
      active: id !== 'product-2',
      categoryId: source.id,
    } as any));
    page.selectedCategory.set(source as any);
    page.availableCategories.set([source, destination] as any);
    page.setProductSelected('product-1', true);
    page.setProductSelected('product-2', true);
    page.bulkCategoryTarget.set(destination.id);

    page.requestBulkCategoryChange();
    page.confirmBulkCategoryChange();

    expect(categoryRepository.assignProducts).not.toHaveBeenCalled();
    expect(page.selectedProductIds()).toEqual(['product-1']);
    expect(page.error()).toBe('products.categories.bulkProductChanged');
    expect(categoryRepository.list).toHaveBeenCalled();
    expect(productRepository.listByQuery).toHaveBeenCalledWith({
      page: 0, pageSize: 8, categoryId: source.id, search: undefined, stockStatus: 'all', sort: 'dateCreation', direction: 'DESC',
    });
  });

  it('handles unavailable products and bulk backend failures without reporting success', () => {
    const { page, productRepository, categoryRepository } = createPage();
    const source = { id: 'category-1', name: 'Source' };
    const destination = { id: 'category-2', name: 'Destination' };
    categoryRepository.list.and.returnValue(of({
      content: [source, destination], totalElements: 2, totalPages: 1, page: 0, pageSize: 12, hasNext: false, hasPrevious: false,
    }));
    productRepository.getById.and.returnValue(throwError(() => new Error('not found')));
    page.selectedCategory.set(source as any);
    page.availableCategories.set([source, destination] as any);
    page.setProductSelected('product-1', true);
    page.bulkCategoryTarget.set(destination.id);

    page.requestBulkCategoryChange();
    page.confirmBulkCategoryChange();
    expect(categoryRepository.assignProducts).not.toHaveBeenCalled();
    expect(page.error()).toBe('products.categories.bulkProductUnavailable');

    productRepository.getById.and.returnValue(of({ id: 'product-1', active: true, categoryId: source.id } as any));
    categoryRepository.assignProducts.and.returnValue(throwError(() => new Error('backend')));
    page.setProductSelected('product-1', true);
    page.bulkCategoryTarget.set(destination.id);
    page.requestBulkCategoryChange();
    page.confirmBulkCategoryChange();

    expect(categoryRepository.assignProducts).toHaveBeenCalledWith(destination.id, ['product-1']);
    expect(page.error()).toBe('products.categories.bulkBackendError');
    expect(page.isProductSelected('product-1')).toBeTrue();
  });

  it('treats a null role as not authorized, never defaulting to ADMIN (F R-48 D4)', () => {
    const { page } = createPage(null);
    expect(page.isAdmin()).toBeFalse();
  });
});
