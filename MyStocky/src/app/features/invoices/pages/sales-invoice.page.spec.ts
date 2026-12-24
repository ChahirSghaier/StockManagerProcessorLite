import { TestBed } from '@angular/core/testing';
import { signal, WritableSignal } from '@angular/core';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CartDraftStorageService } from '../../../core/services/cart-draft-storage.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { InvoiceFacade } from '../services/domain/invoice-facade.service';
import { InvoiceKeyboardShortcutsService } from '../services/invoice-keyboard-shortcuts.service';
import { InvoiceDetailResponse, InvoiceLineDraft } from '../models/invoice.model';
import { SalesInvoicePage } from './sales-invoice.page';

describe('SalesInvoicePage mobile payment action', () => {
  let page: SalesInvoicePage;
  let facade: jasmine.SpyObj<InvoiceFacade>;
  let cartLines: WritableSignal<InvoiceLineDraft[]>;
  let createdInvoice: WritableSignal<InvoiceDetailResponse | null>;
  let router: Router;
  let navigateByUrl: jasmine.Spy;
  let role: string;
  let cashStatus: string;

  beforeEach(async () => {
    role = 'ADMIN';
    cashStatus = 'OUVERTE';
    cartLines = signal<InvoiceLineDraft[]>([{ clientLineId: 'line-1', designation: 'Produit', unit: 'PIECE', quantity: 1, unitPrice: 10 }]);
    createdInvoice = signal<InvoiceDetailResponse | null>(null);
    facade = jasmine.createSpyObj<InvoiceFacade>(
      'InvoiceFacade',
      [
        'init',
        'paymentDisabled',
        'hasStockIssues',
        'canOverrideStock',
        'validatePayment',
        'canCreatePendingInvoice',
        'createPendingInvoice',
        'totalTTC',
        'paymentTotal',
        'newSale',
        'downloadReceipt',
      ],
      {
        lines: cartLines,
        createdInvoice,
        saving: signal(false),
        draftSaving: signal(false),
        draftLoading: signal(false),
        selectedCustomer: signal<any>({ id: 'customer-1', name: 'Client test' }),
        draftSaved: signal<any>({ id: 'draft-1' }),
        transactionState: signal('idle'),
        receiptDownloaded: signal(false),
        currencySvc: { format: (amount: unknown) => String(amount) } as InvoiceFacade['currencySvc'],
      },
    );
    facade.paymentDisabled.and.returnValue(false);
    facade.hasStockIssues.and.returnValue(false);
    facade.canOverrideStock.and.returnValue(false);
    facade.canCreatePendingInvoice.and.returnValue(true);
    facade.totalTTC.and.returnValue(10);
    facade.paymentTotal.and.returnValue(10);

    await TestBed.configureTestingModule({
      imports: [SalesInvoicePage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } },
        { provide: InvoiceFacade, useValue: facade },
        { provide: InvoiceKeyboardShortcutsService, useValue: { register: jasmine.createSpy('register') } },
        { provide: CartDraftStorageService, useValue: { load: () => null } },
        {
          provide: UserContextService,
          useValue: { context: () => ({ cash: { status: cashStatus, sessionId: cashStatus === 'OUVERTE' ? 'session-1' : null } }) },
        },
        { provide: AuthSessionService, useValue: { role: () => role } },
        { provide: TranslateService, useValue: { onLangChange: of(null), instant: (key: string) => key } },
      ],
    })
      .overrideComponent(SalesInvoicePage, { set: { template: '' } })
      .compileComponents();

    router = TestBed.inject(Router);
    navigateByUrl = spyOn(router, 'navigateByUrl').and.returnValue(Promise.resolve(true));
    page = TestBed.createComponent(SalesInvoicePage).componentInstance;
  });

  it('shows the dock only when an unpersisted cart exists and the primary action is off-screen', () => {
    page.mainPaymentActionVisible.set(false);
    expect(page.showMobilePaymentDock()).toBeTrue();

    page.mainPaymentActionVisible.set(true);
    expect(page.showMobilePaymentDock()).toBeFalse();

    page.mainPaymentActionVisible.set(false);
    cartLines.set([]);
    expect(page.showMobilePaymentDock()).toBeFalse();

    cartLines.set([{ clientLineId: 'line-1', designation: 'Produit', unit: 'PIECE', quantity: 1, unitPrice: 10 }]);
    createdInvoice.set({
      id: 'invoice-1',
      type: 'VENTE',
      statut: 'EN_ATTENTE',
      montantTTC: 10,
      lignes: [],
    });
    expect(page.showMobilePaymentDock()).toBeFalse();
  });

  it('uses the pending-invoice action when the agent has no open cash session', () => {
    role = 'AGENT';
    cashStatus = 'FERMEE';

    expect(page.mobilePaymentActionDisabled()).toBeFalse();
    page.activateMobilePaymentAction();

    expect(facade.createPendingInvoice).toHaveBeenCalledTimes(1);
    expect(facade.validatePayment).not.toHaveBeenCalled();
  });

  it('uses the standard payment flow for an administrator', () => {
    page.activateMobilePaymentAction();

    expect(facade.validatePayment).toHaveBeenCalledTimes(1);
    expect(facade.createPendingInvoice).not.toHaveBeenCalled();
  });

  it('shows an unavailable total instead of a zero fallback when a line has no price', () => {
    facade.totalTTC.and.returnValue(null);
    facade.paymentTotal.and.returnValue(0);

    expect(page.displayPaymentAmount()).toBe('');
    expect(page.displayPaymentAmountLabel()).toBe('financial_breakdown.amount_unavailable');
  });

  it('keeps an explicit zero as a known total', () => {
    facade.totalTTC.and.returnValue(0);
    facade.paymentTotal.and.returnValue(0);

    expect(page.displayPaymentAmount()).toBe(0);
    expect(page.displayPaymentAmountLabel()).toBe('0');
  });

  it('starts a new sale immediately when the cart is empty and ignores a rapid duplicate click', async () => {
    cartLines.set([]);

    page.onNewSale();
    page.onNewSale();

    expect(page.newSaleConfirm.isOpen).toBeFalse();
    expect(facade.newSale).toHaveBeenCalledTimes(1);
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/app/invoices/sale');
    await Promise.resolve();
  });

  it('asks before abandoning a non-empty cart and cancellation preserves cart state', () => {
    const lines = cartLines();
    const selectedCustomer = facade.selectedCustomer();
    const savedDraft = facade.draftSaved();
    facade.totalTTC.and.returnValue(10.001);
    page.activeClientLineId.set('line-1');

    page.onNewSale();
    page.onNewSale();

    expect(page.newSaleConfirm.isOpen).toBeTrue();
    expect(page.newSaleConfirm.action).toBe('discard_unsaved');
    expect(page.newSaleConfirm.title).toBe('invoices.sale_page.confirm_abandon_cart_title');
    expect(facade.newSale).not.toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();

    page.onCancelNewSale();

    expect(page.newSaleConfirm.isOpen).toBeFalse();
    expect(cartLines()).toBe(lines);
    expect(facade.selectedCustomer()).toBe(selectedCustomer);
    expect(facade.draftSaved()).toBe(savedDraft);
    expect(facade.totalTTC()).toBe(10.001);
    expect(page.activeClientLineId()).toBe('line-1');
    expect(facade.newSale).not.toHaveBeenCalled();
  });

  it('clears the cart only after explicit confirmation and ignores duplicate confirmation', async () => {
    page.onNewSale();
    expect(facade.newSale).not.toHaveBeenCalled();

    page.onConfirmNewSale();
    page.onConfirmNewSale();

    expect(page.newSaleConfirm.isOpen).toBeFalse();
    expect(facade.newSale).toHaveBeenCalledTimes(1);
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/app/invoices/sale');
    await Promise.resolve();
  });

  it('does not open or confirm abandonment while a save is in progress', () => {
    facade.saving.set(true);
    page.onNewSale();
    expect(page.newSaleConfirm.isOpen).toBeFalse();
    expect(facade.newSale).not.toHaveBeenCalled();

    facade.saving.set(false);
    page.onNewSale();
    expect(page.newSaleConfirm.isOpen).toBeTrue();

    facade.draftSaving.set(true);
    page.onConfirmNewSale();
    expect(page.newSaleConfirm.isOpen).toBeTrue();
    expect(facade.newSale).not.toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('preserves the existing confirmation flow for an already created invoice', async () => {
    createdInvoice.set({ id: 'invoice-1', type: 'VENTE', statut: 'EN_ATTENTE', montantTTC: 10, lignes: [] });
    page.onNewSale();

    expect(page.newSaleConfirm.isOpen).toBeTrue();
    expect(page.newSaleConfirm.action).toBe('direct');
    expect(page.newSaleConfirm.title).toBe('invoices.sale_page.confirm_new_sale_title');
    page.onConfirmNewSale();

    expect(facade.newSale).toHaveBeenCalledTimes(1);
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/app/invoices/sale');
    await Promise.resolve();
  });

  it('preserves the receipt confirmation before starting a new sale after payment', async () => {
    createdInvoice.set({ id: 'invoice-paid', type: 'VENTE', statut: 'PAYEE', montantTTC: 10, lignes: [] });
    facade.transactionState.set('paid');
    page.onNewSale();

    expect(page.newSaleConfirm.action).toBe('download_then_new');
    expect(page.newSaleConfirm.title).toBe('invoices.sale_page.confirm_new_sale_paid_title');
    page.onConfirmNewSale();

    expect(facade.downloadReceipt).toHaveBeenCalledOnceWith('invoice-paid');
    expect(facade.newSale).toHaveBeenCalledTimes(1);
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/app/invoices/sale');
    await Promise.resolve();
  });
});
