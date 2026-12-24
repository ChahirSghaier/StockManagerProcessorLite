import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY, of } from 'rxjs';
import { CurrencyService } from '../../../../core/services/currency.service';
import { PurchaseOrderResponse } from '../../models/receiving.model';
import { ReceivingStore } from '../../stores/receiving.store';
import { ReceivingDetailPage } from './receiving-detail.page';

const PO: PurchaseOrderResponse = {
  id: 'PO-001',
  supplierId: 'SUP-1',
  locationCode: 'DEFAULT',
  currency: 'TND',
  status: 'DRAFT',
  lines: [{
    productId: 'PROD-1',
    unit: 'piece',
    orderedQuantity: 10,
    receivedQuantity: 0,
    unitPriceHT: 5,
    grossHT: 50,
    discountType: null,
    discountValue: null,
    discountAmount: 0,
    netHT: 50,
    vatApplicable: true,
    vatRate: 19,
    vatAmount: 9.5,
    totalTTC: 59.5,
    status: 'PENDING',
    remainingQuantity: 10,
    receivable: false,
  }],
  createdAt: '2026-08-10T10:00:00Z',
  approvedAt: null,
  closedAt: null,
  createdBy: 'admin',
};

function createStore() {
  const store = {
    selectedPurchaseOrder: signal<PurchaseOrderResponse | null>(PO),
    selectedSupplier: signal({ id: 'SUP-1', name: 'Supplier One', code: 'SUP-1' }),
    loading: signal(false),
    error: signal<string | null>(null),
    actionError: signal<string | null>(null),
    refreshError: signal<string | null>(null),
    refreshingPurchaseOrder: signal(false),
    saving: signal(false),
    loadPurchaseOrder: jasmine.createSpy('loadPurchaseOrder'),
    reloadPurchaseOrder: jasmine.createSpy('reloadPurchaseOrder'),
    submitPurchaseOrder: jasmine.createSpy('submitPurchaseOrder'),
    approvePurchaseOrder: jasmine.createSpy('approvePurchaseOrder'),
    cancelPurchaseOrder: jasmine.createSpy('cancelPurchaseOrder'),
    receiveLine: jasmine.createSpy('receiveLine'),
  };
  store.submitPurchaseOrder.and.returnValue(of(true));
  store.approvePurchaseOrder.and.returnValue(of(true));
  store.cancelPurchaseOrder.and.returnValue(of(true));
  store.receiveLine.and.returnValue(of(true));
  return store;
}

function createFixture() {
  const store = createStore();

  TestBed.configureTestingModule({
    imports: [ReceivingDetailPage],
    providers: [
      { provide: ReceivingStore, useValue: store },
      { provide: CurrencyService, useValue: { formatInCurrency: (amount: number | null | undefined, code?: string | null) => amount == null ? '—' : `${amount}${code ? ` ${code}` : ''}` } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: () => 'PO-001' } } },
      },
      {
        provide: Router,
        useValue: { url: '/app/stock/receiving', events: EMPTY, serializeUrl: () => '/app/stock/receiving', createUrlTree: () => ({} as never), navigateByUrl: () => Promise.resolve(true) },
      },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: of(null),
          onTranslationChange: of(null),
          onFallbackLangChange: of(null),
          get: (key: string) => of(key),
          instant: (key: string) => key,
        },
      },
    ],
  });

  const fixture: ComponentFixture<ReceivingDetailPage> = TestBed.createComponent(ReceivingDetailPage);
  fixture.detectChanges();
  return { fixture, store };
}

function errorBanner(fixture: ComponentFixture<ReceivingDetailPage>): HTMLElement | null {
  return fixture.nativeElement.querySelector('.error-state') as HTMLElement | null;
}

describe('ReceivingDetailPage (Lot A - R-01 no silent failure)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('submit confirmed dispatches submitPurchaseOrder and closes the modal', () => {
    const { fixture, store } = createFixture();
    const page = fixture.componentInstance;

    page.confirmAction.set('submit');
    page.executeAction();

    expect(store.submitPurchaseOrder).toHaveBeenCalledWith('PO-001');
    expect(page.confirmAction()).toBeNull();
  });

  it('approve and cancel dispatch their own store actions (no cross-call)', () => {
    const { fixture, store } = createFixture();
    const page = fixture.componentInstance;

    page.confirmAction.set('approve');
    page.executeAction();
    expect(store.approvePurchaseOrder).toHaveBeenCalledWith('PO-001');
    expect(store.submitPurchaseOrder).not.toHaveBeenCalled();
    expect(store.cancelPurchaseOrder).not.toHaveBeenCalled();
    expect(page.confirmAction()).toBeNull();

    page.confirmAction.set('cancel');
    page.executeAction();
    expect(store.cancelPurchaseOrder).toHaveBeenCalledWith('PO-001');
    expect(page.confirmAction()).toBeNull();
  });

  it('on failure the modal closes but the store error stays exposed (never swallowed)', () => {
    const { fixture, store } = createFixture();
    const page = fixture.componentInstance;

    store.actionError.set('Stock insuffisant');
    store.submitPurchaseOrder.and.returnValue(of(false));

    page.confirmAction.set('submit');
    page.executeAction();

    expect(page.confirmAction()).toBeNull();
    expect(store.actionError()).toBe('Stock insuffisant');
  });

  it('shows no error banner when no action error', () => {
    const { fixture } = createFixture();
    expect(errorBanner(fixture)).toBeNull();
  });

  it('renders the action error banner with the exploitable message (R-01)', () => {
    const { fixture, store } = createFixture();
    store.actionError.set('Emplacement inconnu : XYZ');

    fixture.detectChanges();

    const banner = errorBanner(fixture);
    expect(banner).not.toBeNull();
    expect(banner!.textContent).toContain('Emplacement inconnu : XYZ');
  });

  it('cancel confirmation uses the warning tone, submit/approve the primary tone', () => {
    const { fixture } = createFixture();
    const page = fixture.componentInstance;

    page.confirmAction.set('cancel');
    expect(page.confirmTone()).toBe('warning');
    page.confirmAction.set('submit');
    expect(page.confirmTone()).toBe('primary');
    page.confirmAction.set('approve');
    expect(page.confirmTone()).toBe('primary');
  });
});

describe('ReceivingDetailPage (L-D R14 no over-receipt)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('shows no validation message when quantity fits the remaining amount', () => {
    const { fixture } = createFixture();
    const page = fixture.componentInstance;
    page.receiveRemaining.set(10);
    page.receiveQuantity.set(8);

    expect(page.receiveValidationMessage()).toBeNull();
  });

  it('exposes the exceed message when quantity is above the remaining amount', () => {
    const { fixture } = createFixture();
    const page = fixture.componentInstance;
    page.receiveRemaining.set(10);
    page.receiveQuantity.set(12);

    expect(page.receiveValidationMessage()).toBe('stock.receiving.detail.receive_qty_exceeds');
  });

  it('blocks the receive action when quantity exceeds the remaining amount', () => {
    const { fixture, store } = createFixture();
    const page = fixture.componentInstance;
    page.receiveLineIndex.set(0);
    page.receiveRemaining.set(10);
    page.receiveQuantity.set(12);

    page.confirmReceive();

    expect(store.receiveLine).not.toHaveBeenCalled();
  });

  it('dispatches the receive when quantity fits the remaining amount', () => {
    const { fixture, store } = createFixture();
    const page = fixture.componentInstance;
    page.receiveLineIndex.set(0);
    page.receiveRemaining.set(10);
    page.receiveQuantity.set(8);

    page.confirmReceive();

    expect(store.receiveLine).toHaveBeenCalledWith('PO-001', { lineIndex: 0, quantity: 8 });
  });

  it('keeps the confirmed receipt success visible and retries only the purchase-order read', () => {
    const { fixture, store } = createFixture();
    const page = fixture.componentInstance;
    page.receiveLineIndex.set(0);
    page.receiveRemaining.set(10);
    page.receiveQuantity.set(2);
    store.receiveLine.and.callFake(() => {
      store.refreshError.set('Network unavailable');
      return of(true);
    });

    page.confirmReceive();
    fixture.detectChanges();

    const refreshAlert = fixture.nativeElement.querySelector('[data-testid="receipt-refresh-error"]') as HTMLElement;
    expect(refreshAlert).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.receive-result.success')).not.toBeNull();
    expect(page.receiveResult()?.success).toBeTrue();

    const reloadButton = refreshAlert.querySelector('button') as HTMLButtonElement;
    const receiptCallsBeforeReload = store.receiveLine.calls.count();
    reloadButton.click();

    expect(store.reloadPurchaseOrder).toHaveBeenCalledWith('PO-001');
    expect(store.receiveLine.calls.count()).toBe(receiptCallsBeforeReload);
  });

  it('does not show receipt success when the receive request fails', () => {
    const { fixture, store } = createFixture();
    const page = fixture.componentInstance;
    store.receiveLine.and.returnValue(of(false));
    store.actionError.set('Stock write failed');
    page.receiveLineIndex.set(0);
    page.receiveRemaining.set(10);
    page.receiveQuantity.set(2);

    page.confirmReceive();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.receive-result.failed')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.receive-result.success')).toBeNull();
    expect(store.reloadPurchaseOrder).not.toHaveBeenCalled();
  });
});
