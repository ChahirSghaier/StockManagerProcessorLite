import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { EMPTY_PAGE } from '../../../core/models/paged-response.model';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ProductImageService } from '../services/product-image.service';
import { ProductDetailStore } from '../stores/product-detail.store';
import { ProductSummary } from '../models/product.model';
import { StockMovement } from '../../stock/models/stock.model';
import { ProductDetailPage } from './product-detail.page';
import { qualifiedMoney, legacyUnknownMoney } from '../../../core/models/money.model';
import { MoneyDecimal } from '../../../core/utils/money-decimal';

const PRODUCT: ProductSummary = {
  id: 'prod-1',
  designation: 'Cafe soluble',
  reference: 'SKU-001',
  categoryId: 'cat-1',
  purchasePrice: 8,
  salePrice: 12,
  stockTotal: 4,
  active: true,
  attributs: {
    brand: 'North Roast',
    unitSystem: { baseUnit: 'PIECE' },
  },
};

function createStore() {
  return {
    product: signal<ProductSummary | null>(PRODUCT),
    categories: signal([{ id: 'cat-1', name: 'Epicerie' }]),
    movements: signal({ ...EMPTY_PAGE, content: [] as StockMovement[] }),
    loading: signal(false),
    error: signal<string | null>(null),
    movementsLoading: signal(false),
    loadCategories: jasmine.createSpy('loadCategories'),
    loadProduct: jasmine.createSpy('loadProduct'),
    loadProductMovements: jasmine.createSpy('loadProductMovements'),
    update: jasmine.createSpy('update').and.returnValue(of(PRODUCT)),
    archive: jasmine.createSpy('archive').and.returnValue(of(undefined)),
  };
}

function createPage(store = createStore(), productId: string | null = PRODUCT.id) {
  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  TestBed.configureTestingModule({
    providers: [
      { provide: ProductDetailStore, useValue: store },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: (key: string) => key === 'productId' ? productId : null } } },
      },
      { provide: Router, useValue: router },
      {
        provide: TranslateService,
        useValue: { currentLang: 'fr', instant: (key: string) => key },
      },
      {
        provide: AuthSessionService,
        useValue: {
          role: signal('ADMIN').asReadonly(),
          user: signal({ id: 'admin-1' }).asReadonly(),
        },
      },
      { provide: ProductImageService, useValue: {} },
      {
        provide: CurrencyService,
        useValue: { currency: 'TND', format: (value: number) => `${value}` },
      },
    ],
  });

  return {
    page: TestBed.runInInjectionContext(() => new ProductDetailPage()),
    store,
    router,
  };
}

describe('ProductDetailPage', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('loads product identity and movement history on startup', () => {
    const { page, store } = createPage();

    page.ngOnInit();

    expect(store.loadCategories).toHaveBeenCalled();
    expect(store.loadProduct).toHaveBeenCalledWith(PRODUCT.id);
    expect(store.loadProductMovements).toHaveBeenCalledWith(PRODUCT.id);
  });

  it('shows an explicit unavailable state when the route has no product id (Lot E R32)', () => {
    const store = createStore();
    const { page } = createPage(store, null);

    page.ngOnInit();

    expect(page.missingProductId).toBeTrue();
    expect(store.loadCategories).not.toHaveBeenCalled();
    expect(store.loadProduct).not.toHaveBeenCalled();
    expect(store.loadProductMovements).not.toHaveBeenCalled();
  });

  it('does not flag a missing product id when the route provides one (Lot E R32)', () => {
    const { page } = createPage();

    expect(page.missingProductId).toBeFalse();
  });

  it('routes catalogue stock actions to the current stock workflow pages', () => {
    const { page, router } = createPage();

    page.onInitialize();
    page.onEntry();
    page.onExit();
    page.onTransfer();
    page.onInventory();
    page.onHistory();

    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/entry'], { queryParams: { productId: PRODUCT.id, operation: 'init' } });
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/entry'], { queryParams: { productId: PRODUCT.id, operation: 'entry' } });
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/exit'], { queryParams: { productId: PRODUCT.id } });
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/transfers'], { queryParams: { productId: PRODUCT.id } });
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/inventory/new']);
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', PRODUCT.id, 'audit']);
  });

  it('keeps brand in product attributes without changing the backend DTO shape', () => {
    const { page } = createPage();

    expect(page.productBrand(PRODUCT)).toBe('North Roast');
    expect(page.productBrand({ ...PRODUCT, attributs: { marque: 'Maison' } })).toBe('Maison');
  });

  it('displays recorded movement quantities without applying the current hierarchy', () => {
    const store = createStore();
    store.product.set({
      ...PRODUCT,
      unit: 'PIECE',
      unitHierarchy: {
        baseUnit: 'PIECE',
        availableUnits: ['PIECE', 'PACKET', 'CARTON', 'PALETTE'],
        salePrices: {},
        purchasePrices: {},
        rules: [
          { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 20 },
          { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
          { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
        ],
      },
    });
    store.movements.set({
      ...EMPTY_PAGE,
      content: [
        { id: 'movement-1', type: 'OUT', unite: 'PALETTE', quantite: 1 },
        { id: 'movement-2', type: 'OUT', unite: 'CARTON', quantite: 3 },
      ],
    });
    const { page } = createPage(store);

    expect(page.traceability().outQty).toEqual({ PALETTE: 1, CARTON: 3 });
    expect(page.traceDisplay(page.traceability().outQty)).toBe('1 PALETTE · 3 CARTON');
  });

  it('keeps recorded quantities visible for unknown movement units', () => {
    const store = createStore();
    store.product.set({
      ...PRODUCT,
      unit: 'PIECE',
      unitHierarchy: {
        baseUnit: 'PIECE',
        availableUnits: ['PIECE'],
        salePrices: {},
        purchasePrices: {},
        rules: [],
      },
    });
    store.movements.set({
      ...EMPTY_PAGE,
      content: [{ id: 'movement-unknown', type: 'OUT', unite: 'UNKNOWN', quantite: 7 }],
    });
    const { page } = createPage(store);

    expect(page.traceability().outQty).toEqual({ UNKNOWN: 7 });
    expect(page.traceDisplay(page.traceability().outQty)).toBe('7 UNKNOWN');
  });

  it('preserves configured fractional quantities in the product trace display', () => {
    const store = createStore();
    store.product.set({ ...PRODUCT, unit: 'GRAMME' });
    const { page } = createPage(store);

    const displayed = page.traceDisplay({ GRAMME: 0.001 }).split(' ')[0];
    expect(Number(displayed.replace(',', '.'))).toBeCloseTo(0.001, 6);
  });

  it('treats explicitly configured zero prices as configured in the lifecycle', () => {
    const store = createStore();
    store.product.set({
      ...PRODUCT,
      purchasePrice: 0,
      salePrice: 0,
      purchasePriceAmount: qualifiedMoney(MoneyDecimal.ZERO, 'TND', 'HT'),
      salePriceAmount: qualifiedMoney(MoneyDecimal.ZERO, 'TND', 'TTC'),
    });
    const { page } = createPage(store);

    expect(page.lifecycle().priced).toBeTrue();
  });

  it('preserves historical price status without qualifying either reference', () => {
    const store = createStore();
    store.product.set({
      ...PRODUCT,
      purchasePrice: undefined,
      salePrice: undefined,
      purchasePriceAmount: legacyUnknownMoney(MoneyDecimal.fromString('8'), 'TND'),
      salePriceAmount: legacyUnknownMoney(MoneyDecimal.fromString('12'), 'TND'),
    });
    const { page } = createPage(store);

    expect(page.lifecycle().priced).toBeTrue();
    expect(page.product()?.purchasePriceAmount?.basis).toBe('LEGACY_UNKNOWN');
    expect(page.product()?.salePriceAmount?.basis).toBe('LEGACY_UNKNOWN');
  });

  it('archives through the confirmation modal and returns to the catalogue', () => {
    const { page, store, router } = createPage();

    page.archiveProduct(PRODUCT);
    expect(page.archiveConfirmOpen()).toBeTrue();
    expect(store.archive).not.toHaveBeenCalled();

    page.onArchiveConfirm();

    expect(store.archive).toHaveBeenCalledWith(PRODUCT.id);
    expect(router.navigate).toHaveBeenCalledWith(['/app/products'], { queryParams: { archived: PRODUCT.id } });
  });

  it('exposes stock value, commercial value and product pricing currency correctly for header display', () => {
    const store = createStore();
    store.product.set({
      ...PRODUCT,
      valeurStock: 1200,
      valeurCommerciale: 1800,
      pricing: { currency: 'TND' },
    });
    const { page } = createPage(store);

    expect(page.stockValue()).toBe(1200);
    expect(page.commercialValue()).toBe(1800);
    expect(page.product()?.pricing?.currency).toBe('TND');
  });

  it('provides qualified purchase HT and sale TTC amounts for detail display', () => {
    const store = createStore();
    store.product.set({
      ...PRODUCT,
      purchasePrice: 10,
      salePrice: 23.8,
      purchasePriceAmount: qualifiedMoney(MoneyDecimal.fromString('10'), 'TND', 'HT'),
      salePriceAmount: qualifiedMoney(MoneyDecimal.fromString('23.8'), 'TND', 'TTC'),
      pricing: {
        purchaseHt: 10,
        purchaseTtc: 11.9,
        saleHt: 20,
        saleTtc: 23.8,
        currency: 'TND',
      },
    });
    const { page } = createPage(store);

    expect(page.product()?.purchasePrice).toBe(10);
    expect(page.product()?.pricing?.purchaseHt).toBe(10);
    expect(page.product()?.salePrice).toBe(23.8);
    expect(page.product()?.pricing?.saleTtc).toBe(23.8);
  });
});
