import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';
import { ProductRepository } from '../../../products/data/product.repository';
import { ProductSummary, ProductUnitHierarchy } from '../../../products/models/product.model';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { ReceivingCreatePage } from './receiving-create.page';
import { ReceivingStore } from '../../stores/receiving.store';
import { ToastService } from '../../../../core/services/toast.service';
import { SupplierResponse } from '../../models/receiving.model';

function productSummary(overrides: Partial<ProductSummary> = {}): ProductSummary {
  return { id: 'prod-cola', designation: 'Cola 1L', sku: 'COLA-1L', ...overrides } as ProductSummary;
}

const cartonHierarchy = (): ProductUnitHierarchy => ({
  baseUnit: 'piece',
  rules: [{ fromUnit: 'carton', toUnit: 'piece', factor: 24 }],
  availableUnits: ['piece', 'carton'],
  salePrices: { piece: 30 },
  purchasePrices: { piece: 25, carton: 600 },
});

function createPage(hierarchyResponse?: ProductUnitHierarchy | null) {
  const store = jasmine.createSpyObj<ReceivingStore>('ReceivingStore', ['loadSuppliers', 'createPurchaseOrder', 'createSupplier']) as any;
  store.suppliers = signal<any[]>([]);
  store.supplierLoading = signal(false);
  store.supplierError = signal<string | null>(null);
  store.supplierTotalElements = signal(0);
  store.saving = signal(false);
  store.actionError = signal<string | null>(null);
  store.loadSuppliers.and.stub();
  store.createPurchaseOrder.and.returnValue(of({ id: 'po-1' }));

  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  const repository = {
    getUnitHierarchy: jasmine.createSpy('getUnitHierarchy').and.returnValue(of(hierarchyResponse ?? null)),
  } as unknown as ProductRepository;
  store.createSupplier.and.returnValue(of({
    id: 'supplier-1', name: 'Supplier', code: 'SUP-1', matriculeFiscal: 'MF-1',
    contactEmail: '', phone: '', active: true,
  }));
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

  TestBed.configureTestingModule({
    providers: [
      { provide: ReceivingStore, useValue: store },
      { provide: Router, useValue: router },
      { provide: AuthSessionService, useValue: {} },
      { provide: TranslateService, useValue: { currentLang: 'fr', instant: (k: string, p?: Record<string, unknown>) => (p ? `${k}:${JSON.stringify(p)}` : k) } },
      { provide: ProductRepository, useValue: repository },
      { provide: ToastService, useValue: toast },
    ],
  });

  const page: ReceivingCreatePage = TestBed.runInInjectionContext(() => new ReceivingCreatePage());
  page.selectedSupplierId.set('sup-1');
  page.locationCode.set('MAGASIN');
  return { page, store, repository, receivingService: store, toast };
}

describe('ReceivingCreatePage (S2 receiving aligned on product model)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('offers only active suppliers and identifies when supplier management is required', () => {
    const { page, store } = createPage();
    store.suppliers.set([
      { id: 'active', name: 'Active supplier', code: 'A', active: true },
      { id: 'inactive', name: 'Inactive supplier', code: 'I', active: false },
    ]);
    store.supplierTotalElements.set(1);

    expect(page.activeSuppliers().map((supplier: SupplierResponse) => supplier.id)).toEqual(['active']);
    expect(page.noActiveSuppliers()).toBeFalse();

    store.suppliers.set([]);
    store.supplierTotalElements.set(0);
    expect(page.noActiveSuppliers()).toBeTrue();

    store.supplierLoading.set(true);
    expect(page.noActiveSuppliers()).toBeFalse();
    store.supplierLoading.set(false);
    store.supplierError.set('Suppliers unavailable');
    expect(page.noActiveSuppliers()).toBeFalse();
  });

  it('loads the product hierarchy, proposes its units and prefills the base purchase price', () => {
    const { page, repository } = createPage(cartonHierarchy());

    page.onProductSelected(0, productSummary());

    expect(repository.getUnitHierarchy).toHaveBeenCalledWith('prod-cola');
    const line = page.lines()[0];
    expect(line.designation).toBe('Cola 1L');
    expect(line.unit).toBe('PIECE');
    expect(line.unitPrice).toBe(25);
    expect(page.hierarchyUnits(line)).toEqual(['PIECE', 'CARTON']);
  });

  it('moves between supplier/location and line steps without discarding the draft', () => {
    const { page } = createPage(cartonHierarchy());
    page.lines()[0].designation = 'Cola 1L';

    page.nextStep();
    expect(page.currentStep()).toBe(1);
    expect(page.lines()[0].designation).toBe('Cola 1L');

    page.previousStep();
    expect(page.currentStep()).toBe(0);
    expect(page.selectedSupplierId()).toBe('sup-1');
    expect(page.locationCode()).toBe('MAGASIN');
  });

  it('keeps the details step active when supplier or location is missing', () => {
    const { page } = createPage();
    page.selectedSupplierId.set('');

    page.nextStep();

    expect(page.currentStep()).toBe(0);
  });

  it('shows the stock equivalent before validation: 2 cartons at 24 pieces per carton = 48 pieces', () => {
    const { page } = createPage(cartonHierarchy());
    page.onProductSelected(0, productSummary());

    page.onUnitChange(0, 'CARTON');
    page.updateLineNumber(0, 'quantity', 2);

    expect(page.lines()[0].unitPrice).toBe(600);
    expect(page.equivalentQuantityInBase(0)).toBe(48);
    const equivalence = page.lineEquivalence(0)!;
    expect(equivalence).toContain('stock.receiving.create.equivalent_stock');
    expect(equivalence).toContain('"value":48');
    expect(equivalence).toContain('"unit":"products.unit.PIECE"');
  });

  it('recalculates price and equivalence immediately when the unit changes back to the base unit', () => {
    const { page } = createPage(cartonHierarchy());
    page.onProductSelected(0, productSummary());

    page.onUnitChange(0, 'CARTON');
    page.updateLineNumber(0, 'quantity', 2);
    page.onUnitChange(0, 'PIECE');

    expect(page.lines()[0].unitPrice).toBe(25);
    expect(page.equivalentQuantityInBase(0)).toBe(2);
    expect(page.lineEquivalence(0)).toBeNull();
  });

  it('accepts and submits an explicitly configured zero purchase price', () => {
    const zeroPriceHierarchy: ProductUnitHierarchy = {
      ...cartonHierarchy(),
      purchasePrices: { piece: 0 },
    };
    const { page, store } = createPage(zeroPriceHierarchy);
    page.onProductSelected(0, productSummary());
    page.updateLineNumber(0, 'quantity', 1);

    expect(page.lines()[0].unitPrice).toBe(0);
    expect(page.isValid()).toBeTrue();
    page.submit();

    expect(store.createPurchaseOrder).toHaveBeenCalledWith(jasmine.objectContaining({
      lines: [jasmine.objectContaining({ unit: 'piece', quantity: 1, unitPrice: 0 })],
    }));
  });

  it('allows a complete purchase order line alongside an untouched extra draft row', () => {
    const { page, store } = createPage(cartonHierarchy());
    page.onProductSelected(0, productSummary());
    expect(page.validationMessage()).toContain('stock.receiving.create.quantity_invalid');

    page.updateLineNumber(0, 'quantity', 2);
    expect(page.validationMessage()).toBe('');
    page.addLine();

    expect(page.isValid()).toBeTrue();
    page.submit();

    const request = (store.createPurchaseOrder as jasmine.Spy).calls.mostRecent().args[0];
    expect(request.lines.length).toBe(1);
    expect(request.lines[0]).toEqual(jasmine.objectContaining({
      productId: 'prod-cola',
      quantity: 2,
      unitPrice: 25,
    }));
  });

  it('reports the specific missing or invalid purchase-order line field', () => {
    const { page } = createPage(cartonHierarchy());
    expect(page.validationMessage()).toContain('stock.receiving.create.line_required');

    page.updateLineNumber(0, 'quantity', 1);
    expect(page.validationMessage()).toContain('stock.receiving.create.product_required');

    page.onProductSelected(0, productSummary());
    expect(page.validationMessage()).toContain('stock.receiving.create.quantity_invalid');

    page.updateLineNumber(0, 'quantity', 1);
    page.updateLineNumber(0, 'unitPrice', -1);
    expect(page.validationMessage()).toContain('stock.receiving.create.price_invalid');
  });

  it('clears a previous unit tariff when the selected unit has no exact tariff', () => {
    const hierarchy: ProductUnitHierarchy = {
      ...cartonHierarchy(),
      purchasePrices: { piece: 25 },
    };
    const { page, store } = createPage(hierarchy);
    page.onProductSelected(0, productSummary());
    expect(page.lines()[0].unitPrice).toBe(25);

    page.onUnitChange(0, 'CARTON');

    expect(page.lines()[0].unit).toBe('CARTON');
    expect(page.lines()[0].unitPrice).toBeNull();
    page.updateLineNumber(0, 'quantity', 1);
    expect(page.validationMessage()).toContain('stock.receiving.create.purchase_price_missing');
    page.submit();
    expect(page.validationAttempted()).toBeTrue();
    expect(page.validationErrors()).toContain('stock.receiving.create.purchase_price_missing');
    expect(store.createPurchaseOrder).not.toHaveBeenCalled();
  });

  it('resets unit, price, quantity and hierarchy when replacing a product', () => {
    const { page } = createPage(cartonHierarchy());
    page.onProductSelected(0, productSummary({ id: 'product-a' }));
    page.onUnitChange(0, 'CARTON');
    page.updateLineNumber(0, 'quantity', 3);

    page.onProductSelected(0, productSummary({ id: 'product-b', unitHierarchy: {
      baseUnit: 'piece', rules: [], availableUnits: ['piece'], salePrices: {}, purchasePrices: {},
    } }));

    expect(page.lines()[0]).toEqual(jasmine.objectContaining({
      productId: 'product-b', unit: 'PIECE', unitPrice: null, quantity: null, productChanged: true,
    }));
    expect(page.hierarchyUnits(page.lines()[0])).toEqual(['PIECE']);
  });

  it('does not allow a unit outside the product hierarchy allow-list', () => {
    const { page } = createPage({
      baseUnit: 'piece', rules: [], availableUnits: ['piece'], salePrices: {}, purchasePrices: { piece: 0 },
    });
    page.onProductSelected(0, productSummary());
    const before = page.lines()[0];

    page.onUnitChange(0, 'CARTON');

    expect(page.lines()[0]).toBe(before);
  });

  it('keeps an adjusted unit price as the historical snapshot when submitting', () => {
    const { page, store } = createPage(cartonHierarchy());
    page.onProductSelected(0, productSummary());
    page.onUnitChange(0, 'CARTON');

    page.updateLineNumber(0, 'quantity', 2);
    page.updateLineNumber(0, 'unitPrice', 610);

    expect(page.isValid()).toBeTrue();
    page.submit();

    expect(store.createPurchaseOrder).toHaveBeenCalled();
    const request = (store.createPurchaseOrder as jasmine.Spy).calls.mostRecent().args[0];
    expect(request.lines[0]).toEqual(jasmine.objectContaining({
      productId: 'prod-cola',
      unit: 'carton',
      quantity: 2,
      unitPrice: 610,
    }));
  });

  it('blocks submission of an unknown or mistyped unit like "cartn"', () => {
    const { page, store } = createPage(cartonHierarchy());
    page.onProductSelected(0, productSummary());
    page.onUnitChange(0, 'CARTON');

    page.lines()[0].unit = 'CARTN';

    expect(page.validationMessage()).not.toBe('');
    expect(page.isValid()).toBeFalse();
    page.submit();
    expect(store.createPurchaseOrder).not.toHaveBeenCalled();
  });

  it('offers only the base unit for a product without composition and applies no artificial conversion', () => {
    const { page } = createPage({
      baseUnit: 'piece',
      rules: [],
      availableUnits: ['piece'],
      salePrices: {},
      purchasePrices: { piece: 25 },
    });
    page.onProductSelected(0, productSummary());

    const line = page.lines()[0];
    expect(line.unit).toBe('PIECE');
    expect(page.hierarchyUnits(line)).toEqual(['PIECE']);

    page.updateLineNumber(0, 'quantity', 2);
    expect(page.equivalentQuantityInBase(0)).toBe(2);
    expect(page.lineEquivalence(0)).toBeNull();
  });

  it('blocks submission while product units are unavailable (hierarchy load failed)', () => {
    const { page, store } = createPage(null);
    page.onProductSelected(0, productSummary());

    expect(page.validationMessage()).toContain('stock.receiving.create.units_unavailable');
    expect(page.isValid()).toBeFalse();
    page.submit();
    expect(store.createPurchaseOrder).not.toHaveBeenCalled();
  });

  it('prevents duplicate supplier requests and resets loading after success so the form can be used again', () => {
    const { page, receivingService } = createPage();
    const pending = new Subject<SupplierResponse>();
    receivingService.createSupplier.and.returnValues(
      pending,
      of({
        id: 'supplier-2', name: 'Second Supplier', code: 'SUP-2', matriculeFiscal: 'MF-2',
        contactEmail: '', phone: '', active: true,
      }),
    );
    page.newSupplierName.set(' First Supplier ');
    page.newSupplierCode.set(' SUP-1 ');
    page.newSupplierMf.set(' MF-1 ');

    page.createSupplier();
    page.createSupplier();
    expect(receivingService.createSupplier).toHaveBeenCalledTimes(1);
    expect(receivingService.createSupplier).toHaveBeenCalledWith(jasmine.objectContaining({
      name: 'First Supplier', code: 'SUP-1', matriculeFiscal: 'MF-1',
    }));
    expect(page.creatingSupplier()).toBeTrue();

    pending.next({
      id: 'supplier-1', name: 'First Supplier', code: 'SUP-1', matriculeFiscal: 'MF-1',
      contactEmail: '', phone: '', active: true,
    });
    pending.complete();
    expect(page.creatingSupplier()).toBeFalse();

    page.newSupplierName.set('Second Supplier');
    page.newSupplierCode.set('SUP-2');
    page.newSupplierMf.set('MF-2');
    page.createSupplier();
    expect(receivingService.createSupplier).toHaveBeenCalledTimes(2);
    expect(page.creatingSupplier()).toBeFalse();
  });

  it('does not send a supplier request when required values are blank after trimming', () => {
    const { page, receivingService } = createPage();
    page.newSupplierName.set('   ');
    page.newSupplierCode.set('SUP-1');
    page.newSupplierMf.set('MF-1');

    page.createSupplier();

    expect(receivingService.createSupplier).not.toHaveBeenCalled();
    expect(page.creatingSupplier()).toBeFalse();
  });
});
