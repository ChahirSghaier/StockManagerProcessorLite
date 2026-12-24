import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of, Subject } from 'rxjs';
import { InvoiceRepository } from '../data/invoice.repository';
import { ToastService } from '../../../core/services/toast.service';
import { ProductRepository } from '../../products/data/product.repository';
import { ProductSummary, ProductUnitHierarchy } from '../../products/models/product.model';
import { PurchaseInvoiceCreatePage } from './purchase-invoice-create.page';

function createPage() {
  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  const invoiceRepo = jasmine.createSpyObj<InvoiceRepository>('InvoiceRepository', ['create']);
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);
  invoiceRepo.create.and.returnValue(of({ id: 'invoice-1' }));
  const productRepo = jasmine.createSpyObj<ProductRepository>('ProductRepository', ['getUnitHierarchy']);
  productRepo.getUnitHierarchy.and.returnValue(of(null as any));
  router.navigate.and.returnValue(Promise.resolve(true));

  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: router },
      { provide: InvoiceRepository, useValue: invoiceRepo },
      { provide: ProductRepository, useValue: productRepo },
      { provide: ToastService, useValue: toast },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
    ],
  });

  const page = TestBed.runInInjectionContext(() => new PurchaseInvoiceCreatePage());
  return { page, invoiceRepo, productRepo };
}

function product(id: string, hierarchy: ProductUnitHierarchy): ProductSummary {
  return { id, designation: `Product ${id}`, sku: id, unit: hierarchy.baseUnit, unitHierarchy: hierarchy } as ProductSummary;
}

const cartonHierarchy = (purchasePrices: Record<string, number> = { piece: 2, carton: 48 }): ProductUnitHierarchy => ({
  baseUnit: 'piece',
  rules: [{ fromUnit: 'carton', toUnit: 'piece', factor: 24 }],
  availableUnits: ['piece', 'carton'],
  salePrices: {},
  purchasePrices,
});

describe('PurchaseInvoiceCreatePage steps', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('requires supplier and date before entering the line step', () => {
    const { page } = createPage();

    page.nextStep();
    expect(page.currentStep()).toBe(0);

    page.form.patchValue({ fournisseurId: 'supplier-1', dateEmission: '2026-10-01' });
    page.nextStep();
    expect(page.currentStep()).toBe(1);
  });

  it('returns to supplier details without resetting the draft', () => {
    const { page } = createPage();
    page.form.patchValue({ fournisseurId: 'supplier-1', dateEmission: '2026-10-01' });
    page.nextStep();
    page.previousStep();

    expect(page.currentStep()).toBe(0);
    expect(page.form.get('fournisseurId')?.value).toBe('supplier-1');
    expect(page.form.get('dateEmission')?.value).toBe('2026-10-01');
    expect(page.getLignesArray().length).toBe(1);
  });

  it('replaces product-dependent unit, price and quantity and sends the new product tariff', () => {
    const { page, invoiceRepo } = createPage();
    const line = page.getLignesArray().at(0);
    page.onProductSelected(0, product('A', cartonHierarchy()));
    page.onUnitSelected(0, 'carton');
    line.patchValue({ quantite: 3 });

    const productB = product('B', {
      baseUnit: 'piece', rules: [], availableUnits: ['piece'], salePrices: {}, purchasePrices: { piece: 7 },
    });
    page.onProductSelected(0, productB);
    line.patchValue({ quantite: 2 });
    page.form.patchValue({ fournisseurId: 'supplier-1', dateEmission: '2026-10-01' });

    expect(line.value).toEqual(jasmine.objectContaining({
      productId: 'B', unit: 'PIECE', prixUnitaire: 7, quantite: 2,
    }));
    expect(page.isValid()).toBeTrue();
    page.submit();

    expect(invoiceRepo.create).toHaveBeenCalledWith(jasmine.objectContaining({
      lignes: [jasmine.objectContaining({ produitId: 'B', unite: 'PIECE', quantite: 2, prixUnitaire: 7 })],
    }));
  });

  it('blocks a changed unit with no exact price and never reuses the previous unit price', () => {
    const { page, invoiceRepo } = createPage();
    const line = page.getLignesArray().at(0);
    page.onProductSelected(0, product('A', cartonHierarchy({ piece: 2 })));
    page.onUnitSelected(0, 'carton');
    expect(line.get('prixUnitaire')?.value).toBeNull();

    line.patchValue({ quantite: 1 });
    page.form.patchValue({ fournisseurId: 'supplier-1', dateEmission: '2026-10-01' });
    expect(page.isValid()).toBeFalse();
    page.submit();
    expect(invoiceRepo.create).not.toHaveBeenCalled();
  });

  it('preserves configured zero as a valid unit tariff in the outgoing payload', () => {
    const { page, invoiceRepo } = createPage();
    const line = page.getLignesArray().at(0);
    page.onProductSelected(0, product('ZERO', {
      baseUnit: 'piece', rules: [], availableUnits: ['piece'], salePrices: {}, purchasePrices: { piece: 0 },
    }));
    line.patchValue({ quantite: 1 });
    page.form.patchValue({ fournisseurId: 'supplier-1', dateEmission: '2026-10-01' });

    expect(page.isValid()).toBeTrue();
    page.submit();

    expect(invoiceRepo.create).toHaveBeenCalledWith(jasmine.objectContaining({
      lignes: [jasmine.objectContaining({ unite: 'PIECE', prixUnitaire: 0 })],
    }));
  });

  it('keeps an absent or null price unavailable in line and invoice previews', () => {
    const { page } = createPage();
    const line = page.getLignesArray().at(0);
    line.patchValue({ quantite: 1, prixUnitaire: null, prixUnitaireExact: null });

    expect(page.lineTotal(0)).toBeNull();
    expect(page.totalHT()).toBeNull();

    line.get('prixUnitaire')!.setValue(undefined);
    expect(page.lineTotal(0)).toBeNull();
    expect(page.totalHT()).toBeNull();
  });

  it('shows an explicitly configured zero as a known exact amount', () => {
    const { page } = createPage();
    const line = page.getLignesArray().at(0);
    line.patchValue({ quantite: 1, prixUnitaire: 0, prixUnitaireExact: '0' });

    expect(page.lineTotal(0)?.toString()).toBe('0');
    expect(page.totalHT()?.toString()).toBe('0');
  });

  it('uses the exact Money v2 unit price for line and invoice previews', () => {
    const { page } = createPage();
    const line = page.getLignesArray().at(0);
    page.onProductSelected(0, product('EXACT', {
      baseUnit: 'piece', rules: [], availableUnits: ['piece'], salePrices: {},
      purchasePrices: { piece: 10.001 }, purchasePricesExact: { piece: '10.001' },
    }));
    line.get('quantite')!.setValue(3);

    expect(line.get('prixUnitaireExact')?.value).toBe('10.001');
    expect(page.lineTotal(0)?.toString()).toBe('30.003');
    expect(page.totalHT()?.toString()).toBe('30.003');
  });

  it('makes the invoice total unavailable when any line has no price, then includes explicit zero', () => {
    const { page } = createPage();
    const first = page.getLignesArray().at(0);
    first.patchValue({ quantite: 2, prixUnitaire: 1.25, prixUnitaireExact: '1.25' });
    page.addLine();
    const second = page.getLignesArray().at(1);
    second.patchValue({ quantite: 1, prixUnitaire: null, prixUnitaireExact: null });

    expect(page.totalHT()).toBeNull();

    second.patchValue({ prixUnitaire: 0, prixUnitaireExact: '0' });
    expect(page.totalHT()?.toString()).toBe('2.50');
  });

  it('preserves the decimal text entered for the preview calculation', () => {
    const { page } = createPage();
    const line = page.getLignesArray().at(0);
    line.patchValue({ quantite: 3, prixUnitaire: 10.001 });
    page.onPriceInput(0, { target: { value: '10.001' } } as unknown as Event);

    expect(page.lineTotal(0)?.toString()).toBe('30.003');
    expect(page.totalHT()?.toString()).toBe('30.003');
  });

  it('ignores a delayed hierarchy response from the previously selected product', () => {
    const { page, productRepo } = createPage();
    const responseA = new Subject<ProductUnitHierarchy>();
    const responseB = new Subject<ProductUnitHierarchy>();
    productRepo.getUnitHierarchy.and.callFake((id: string) => id === 'A' ? responseA : responseB);
    const productA = { id: 'A', designation: 'A', sku: 'A' } as ProductSummary;
    const productB = { id: 'B', designation: 'B', sku: 'B' } as ProductSummary;

    page.onProductSelected(0, productA);
    page.onProductSelected(0, productB);
    responseB.next({ baseUnit: 'piece', rules: [], availableUnits: ['piece'], salePrices: {}, purchasePrices: { piece: 8 } });
    responseA.next({ baseUnit: 'carton', rules: [], availableUnits: ['carton'], salePrices: {}, purchasePrices: { carton: 90 } });

    expect(page.getLignesArray().at(0).value).toEqual(jasmine.objectContaining({ productId: 'B', unit: 'PIECE', prixUnitaire: 8 }));
  });

  it('shows quantity and price validation errors only after interaction', () => {
    const { page } = createPage();
    const line = page.getLignesArray().at(0);
    const quantity = line.get('quantite')!;
    const price = line.get('prixUnitaire')!;

    expect(page.lineFieldError(0, 'quantite')).toBeNull();
    quantity.markAsTouched();
    expect(page.lineFieldError(0, 'quantite')).toBe('form.error.required');

    quantity.setValue(0);
    expect(page.lineFieldError(0, 'quantite')).toBe('form.error.positive_required');
    quantity.setValue(1.5);
    expect(page.lineFieldError(0, 'quantite')).toBe('form.error.integer_required');

    line.get('unit')!.setValue('PIECE');
    price.markAsTouched();
    expect(page.lineFieldError(0, 'prixUnitaire')).toBe('invoices.purchase.unit_price_missing');
    price.setValue(-1);
    expect(page.lineFieldError(0, 'prixUnitaire')).toBe('form.error.non_negative');
  });

  it('provides stable IDs for field error descriptions', () => {
    const { page } = createPage();

    expect(page.dateErrorId).toBe('purchase-invoice-date-error');
    expect(page.lineFieldErrorId(2, 'prixUnitaire')).toBe('purchase-line-2-prixUnitaire-error');
    expect(page.lineUnitErrorId(2)).toBe('purchase-line-2-unit-error');
  });
});
