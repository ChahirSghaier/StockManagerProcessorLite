import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { PurchaseOrderResponse, ReceiveResponse } from '../models/receiving.model';
import { ReceivingService } from '../services/receiving.service';
import { ReceivingStore } from './receiving.store';

const PURCHASE_ORDER: PurchaseOrderResponse = {
  id: 'PO-001',
  supplierId: 'SUP-1',
  locationCode: 'WH-01',
  currency: 'TND',
  status: 'RECEIVING',
  lines: [],
  createdAt: '2026-10-19T00:00:00Z',
  approvedAt: '2026-10-19T00:00:00Z',
  closedAt: null,
  createdBy: 'admin',
};

const RECEIPT_RESPONSE: ReceiveResponse = {
  success: true,
  purchaseOrderId: 'PO-001',
  lineIndex: 0,
  quantity: 2,
  movementId: 'MOV-1',
};

describe('ReceivingStore receipt refresh', () => {
  let service: jasmine.SpyObj<ReceivingService>;
  let store: ReceivingStore;

  beforeEach(() => {
    service = jasmine.createSpyObj<ReceivingService>('ReceivingService', [
      'getPurchaseOrder',
      'receiveLine',
      'listSuppliers',
    ]);
    TestBed.configureTestingModule({
      providers: [
        ReceivingStore,
        { provide: ReceivingService, useValue: service },
      ],
    });
    store = TestBed.inject(ReceivingStore);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('loads active suppliers and exposes supplier loading state', () => {
    service.listSuppliers.and.returnValue(of({
      content: [{ id: 'SUP-1', name: 'Supplier', code: 'SUP-1', matriculeFiscal: 'MF-1', contactEmail: '', phone: '', active: true }],
      page: 0,
      pageSize: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    }));

    store.loadSuppliers();

    expect(service.listSuppliers).toHaveBeenCalledWith({ page: 0, pageSize: 20, active: true });
    expect(store.supplierLoading()).toBeFalse();
    expect(store.supplierError()).toBeNull();
    expect(store.supplierTotalElements()).toBe(1);
  });

  it('exposes supplier loading errors separately and allows a retry', () => {
    service.listSuppliers.and.returnValues(
      throwError(() => new Error('Suppliers unavailable')),
      of({
        content: [],
        page: 0,
        pageSize: 20,
        totalElements: 0,
        totalPages: 0,
        hasNext: false,
        hasPrevious: false,
      }),
    );

    store.loadSuppliers();

    expect(store.supplierError()).toBe('Suppliers unavailable');
    expect(store.error()).toBeNull();
    expect(store.supplierLoading()).toBeFalse();

    store.loadSuppliers();

    expect(service.listSuppliers).toHaveBeenCalledTimes(2);
    expect(store.supplierError()).toBeNull();
  });

  it('keeps the receipt successful when the follow-up read fails and retries only that read', () => {
    service.receiveLine.and.returnValue(of(RECEIPT_RESPONSE));
    service.getPurchaseOrder.and.returnValues(
      throwError(() => new Error('Network unavailable')),
      of({ ...PURCHASE_ORDER, status: 'CLOSED' }),
    );
    let receiptSucceeded: boolean | undefined;

    store.receiveLine('PO-001', { lineIndex: 0, quantity: 2 })
      .subscribe(result => receiptSucceeded = result);

    expect(receiptSucceeded).toBeTrue();
    expect(store.refreshError()).toBeTruthy();
    expect(service.receiveLine).toHaveBeenCalledTimes(1);
    expect(service.getPurchaseOrder).toHaveBeenCalledTimes(1);

    store.reloadPurchaseOrder('PO-001');

    expect(service.getPurchaseOrder).toHaveBeenCalledTimes(2);
    expect(service.receiveLine).toHaveBeenCalledTimes(1);
    expect(store.refreshError()).toBeNull();
    expect(store.selectedPurchaseOrder()?.status).toBe('CLOSED');
  });

  it('updates the selected purchase order when the receipt refresh succeeds', () => {
    service.receiveLine.and.returnValue(of(RECEIPT_RESPONSE));
    service.getPurchaseOrder.and.returnValue(of(PURCHASE_ORDER));
    let receiptSucceeded: boolean | undefined;

    store.receiveLine('PO-001', { lineIndex: 0, quantity: 2 })
      .subscribe(result => receiptSucceeded = result);

    expect(receiptSucceeded).toBeTrue();
    expect(store.refreshError()).toBeNull();
    expect(store.selectedPurchaseOrder()).toEqual(PURCHASE_ORDER);
    expect(service.receiveLine).toHaveBeenCalledTimes(1);
    expect(service.getPurchaseOrder).toHaveBeenCalledTimes(1);
  });

  it('does not reload the purchase order when the receipt request fails', () => {
    service.receiveLine.and.returnValue(of({
      ...RECEIPT_RESPONSE,
      success: false,
      error: 'Stock write failed',
    }));
    let receiptSucceeded: boolean | undefined;

    store.receiveLine('PO-001', { lineIndex: 0, quantity: 2 })
      .subscribe(result => receiptSucceeded = result);

    expect(receiptSucceeded).toBeFalse();
    expect(service.getPurchaseOrder).not.toHaveBeenCalled();
    expect(store.refreshError()).toBeNull();
    expect(store.actionError()).toBe('Failed to receive goods');
  });
});
