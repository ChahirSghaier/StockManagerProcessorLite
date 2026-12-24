import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { CartDraftStorageService } from '../../../../core/services/cart-draft-storage.service';
import { CurrencyService } from '../../../../core/services/currency.service';
import { ReceiptActionService } from '../../../../core/services/receipt-action.service';
import { ToastService } from '../../../../core/services/toast.service';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';
import { CustomerRepository } from '../../../admin/services/customer.repository';
import { InvoiceCreateRequest, InvoiceDetailResponse } from '../../models/invoice.model';
import { InvoiceRepository } from '../../data/invoice.repository';
import { InvoiceIntentFactory } from '../invoice-intent.factory';
import { InvoiceInventoryLineService } from '../invoice-inventory-line.service';
import { ServiceRegistry } from '../service-registry.service';
import { StockResolver } from '../stock-resolver.service';
import { InvoiceDomainService } from './invoice-domain.service';
import { InvoiceFacade } from './invoice-facade.service';

const PARTIALLY_PAID_INVOICE: InvoiceDetailResponse = {
  id: 'sale-1',
  type: 'VENTE',
  statut: 'PARTIELLEMENT_PAYEE',
  montantTTC: 100,
  netAEncaisser: 100,
  montantPaye: 40,
  resteAPayer: 60,
  lignes: [{
    produitId: 'product-1',
    nomProduit: 'Produit test',
    quantite: 2,
    unite: 'PIECE',
    prixUnitaire: 50,
    totalTTC: 100,
  }],
};

describe('InvoiceFacade payment continuation', () => {
  let facade: InvoiceFacade;
  let repository: jasmine.SpyObj<InvoiceRepository>;
  let domainService: jasmine.SpyObj<InvoiceDomainService>;
  let toast: jasmine.SpyObj<ToastService>;
  let cartStorage: { clear: jasmine.Spy; save: jasmine.Spy };
  let activeCurrency: string | null;
  let activeCurrencyScale: number | null;

  beforeEach(() => {
    activeCurrency = 'TND';
    activeCurrencyScale = 3;
    repository = jasmine.createSpyObj<InvoiceRepository>('InvoiceRepository', ['getById', 'create', 'update', 'pay', 'validate', 'applyGlobalDiscount']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info', 'dismiss']);
    domainService = jasmine.createSpyObj<InvoiceDomainService>('InvoiceDomainService', ['validate', 'totalTTC', 'createBillingRequest']);
    domainService.validate.and.returnValue({ valid: false, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.callFake((lines) => lines.reduce(
      (sum, line) => sum + line.quantity * Number(line.unitPrice ?? 0),
      0,
    ));
    const intentFactory = jasmine.createSpyObj<InvoiceIntentFactory>('InvoiceIntentFactory', ['sale', 'payment', 'draftSave']);
    cartStorage = {
      clear: jasmine.createSpy('clear').and.returnValue(true),
      save: jasmine.createSpy('save').and.returnValue(true),
    };

    TestBed.configureTestingModule({
      providers: [
        InvoiceFacade,
        { provide: InvoiceRepository, useValue: repository },
        { provide: InvoiceDomainService, useValue: domainService },
        { provide: InvoiceIntentFactory, useValue: intentFactory },
        { provide: InvoiceInventoryLineService, useValue: { stockIssue: () => null } },
        { provide: StockResolver, useValue: {} },
        { provide: ServiceRegistry, useValue: {} },
        { provide: AuthSessionService, useValue: { role: () => 'ADMIN' } },
        { provide: TranslateService, useValue: { onLangChange: of(null), instant: (key: string) => key } },
        {
          provide: CurrencyService,
          useValue: {
            format: (amount: unknown) => String(amount),
            decimals: () => activeCurrencyScale,
            get currency() { return activeCurrency; },
            isSupported: (currency: string | null) => currency === 'TND' || currency === 'EUR',
          },
        },
        { provide: ToastService, useValue: toast },
        { provide: CartDraftStorageService, useValue: cartStorage },
        { provide: ReceiptActionService, useValue: {} },
        { provide: CustomerRepository, useValue: {} },
      ],
    });

    facade = TestBed.inject(InvoiceFacade);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('loads an existing partially paid invoice without validating an empty cart', () => {
    repository.getById.and.returnValue(of(PARTIALLY_PAID_INVOICE));

    facade.loadDraft(PARTIALLY_PAID_INVOICE.id);

    expect(facade.createdInvoice()).toEqual(PARTIALLY_PAID_INVOICE);
    expect(facade.createdInvoice()?.lignes).toEqual(PARTIALLY_PAID_INVOICE.lignes);
    expect(facade.lines()).toEqual([]);
    expect(facade.receivedAmount).toBe(60);
    expect(facade.paymentDisabled()).toBeFalse();
    expect(facade.paymentTotal()).toBe(100);
    expect(facade.balanceBeforePayment()).toBe(60);
    expect(facade.paymentLineCount()).toBe(1);
    expect(domainService.validate).not.toHaveBeenCalled();
  });

  it('accepts a smaller follow-up payment and recalculates the remaining balance', () => {
    repository.getById.and.returnValue(of(PARTIALLY_PAID_INVOICE));
    facade.loadDraft(PARTIALLY_PAID_INVOICE.id);
    facade.paymentMode = 'CARTE_BANCAIRE';

    facade.setReceivedAmount(25);

    expect(facade.paymentDisabled()).toBeFalse();
    expect(facade.amountSentToBackend()).toBe(25);
    expect(facade.remaining()).toBe(35);
  });

  it('keeps numeric exact-payment totals compatible with the existing number flow', () => {
    domainService.totalTTC.and.returnValue(10.001);
    facade.receivedAmount = 2;

    facade.setExactPayment();

    expect(facade.receivedAmount).toBe(10.001);
    expect(facade.exactReceivedAmount).toBeNull();
    expect(facade.amountSentToBackend()).toBe(10.001);
  });

  it('sets a MoneyDecimal exact payment without converting it to number', () => {
    const total = MoneyDecimal.fromString('10.001');
    domainService.totalTTC.and.returnValue(total);

    facade.setExactPayment();

    expect(facade.exactReceivedAmount?.equals(total)).toBeTrue();
    expect(facade.exactReceivedAmount?.scale).toBe(3);
    expect(facade.exactReceivedCurrency).toBe('TND');
    expect(facade.amountSentToBackend()).toBe('10.001');

    facade.setExactPayment();
    expect(facade.amountSentToBackend()).toBe('10.001', 'une répétition du clic reste idempotente');
  });

  it('preserves exact payment amounts above the JavaScript safe integer limit', () => {
    const total = MoneyDecimal.fromString('9007199254740993.001');
    domainService.totalTTC.and.returnValue(total);

    facade.setExactPayment();

    expect(facade.exactReceivedAmount?.toString()).toBe('9007199254740993.001');
    expect(facade.amountSentToBackend()).toBe('9007199254740993.001');
  });

  it('sends an exact MoneyDecimal payment string in the existing payment request', () => {
    const total = MoneyDecimal.fromString('9007199254740993.001');
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const invoice = {
      id: 'exact-sale', type: 'VENTE', statut: 'VALIDEE',
      montantTTC: total, netAEncaisser: total, resteAPayer: total,
      lignes: [],
    } as unknown as InvoiceDetailResponse;
    repository.create.and.returnValue(of(invoice));
    repository.pay.and.returnValue(of({ ...invoice, statut: 'PAYEE', resteAPayer: MoneyDecimal.ZERO } as unknown as InvoiceDetailResponse));
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(total);
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.paymentMode = 'CARTE_BANCAIRE';
    facade.setExactPayment();

    facade.validatePayment();

    expect(repository.pay).toHaveBeenCalledWith(
      'exact-sale',
      jasmine.objectContaining({ montant: '9007199254740993.001' }),
      jasmine.any(String),
    );
    expect(facade.transactionState()).toBe('paid');
    expect((facade.paymentTotal() as MoneyDecimal).equals(total)).toBeTrue();
    expect((facade.balanceBeforePayment() as MoneyDecimal).isZero()).toBeTrue();
    expect((facade.remaining() as MoneyDecimal).isZero()).toBeTrue();
  });

  it('keeps pending invoice totals and balances exactly as returned by the API', () => {
    const total = MoneyDecimal.fromString('10.001');
    const pendingInvoice = {
      id: 'pending-exact', type: 'VENTE', statut: 'EN_ATTENTE',
      montantTTC: total, netAEncaisser: total, montantPaye: MoneyDecimal.ZERO, resteAPayer: total,
      lignes: [],
    } as unknown as InvoiceDetailResponse;
    repository.create.and.returnValue(of(pendingInvoice));
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(total);
    domainService.createBillingRequest.and.returnValue({
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    });
    facade.lines.set([{ productId: 'product-1', designation: 'Produit', unit: 'PIECE', quantity: 1, unitPrice: 10.001 }]);

    facade.createPendingInvoice();

    expect(facade.transactionState()).toBe('pending');
    expect((facade.paymentTotal() as MoneyDecimal).equals(total)).toBeTrue();
    expect((facade.balanceBeforePayment() as MoneyDecimal).equals(total)).toBeTrue();
    expect((facade.remaining() as MoneyDecimal).equals(total)).toBeTrue();
  });

  it('does not infer paid state or zero amounts from an incomplete payment response', () => {
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const persistedInvoice: InvoiceDetailResponse = {
      id: 'incomplete-response', type: 'VENTE', statut: 'VALIDEE',
      montantTTC: 20, netAEncaisser: 20, resteAPayer: 20, lignes: [],
    };
    const incompletePaymentResponse = {
      id: persistedInvoice.id,
      type: 'VENTE',
      statut: 'VALIDEE',
    } as InvoiceDetailResponse;
    repository.create.and.returnValue(of(persistedInvoice));
    repository.pay.and.returnValue(of(incompletePaymentResponse));
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(20);
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.lines.set([{ productId: 'product-1', designation: 'Produit', unit: 'PIECE', quantity: 2, unitPrice: 10 }]);
    facade.setReceivedAmount(20);

    facade.validatePayment();

    expect(facade.createdInvoice()).toBe(incompletePaymentResponse);
    expect(facade.transactionState()).toBe('failed');
    expect(facade.error()).toBe('invoices.sale_page.err_payment_response_incomplete');
    expect(toast.success).not.toHaveBeenCalled();
    expect(facade.paymentTotal()).toBeNull();
    expect(facade.balanceBeforePayment()).toBeNull();
    expect(facade.remaining()).toBeNull();
    expect(facade.amountSentToBackend()).toBeNull();
    expect(facade.paymentDisabled()).toBeTrue();
  });

  it('keeps explicit zero distinct from an unavailable total', () => {
    domainService.totalTTC.and.returnValue(MoneyDecimal.ZERO);
    facade.setExactPayment();
    expect(facade.exactReceivedAmount?.isZero()).toBeTrue();
    expect(facade.amountSentToBackend()).toBe(0);

    facade.exactReceivedAmount = null;
    facade.receivedAmount = 7;
    domainService.totalTTC.and.returnValue(null);
    facade.lines.update(lines => [...lines]);
    facade.setExactPayment();
    expect(facade.exactReceivedAmount).toBeNull();
    expect(facade.receivedAmount).toBe(7, 'un total indisponible ne remplace pas la saisie en cours');
  });

  it('rejects an exact amount whose scale exceeds the configured currency policy', () => {
    activeCurrencyScale = 2;
    domainService.totalTTC.and.returnValue(MoneyDecimal.fromString('10.001'));
    facade.receivedAmount = 4;

    facade.setExactPayment();

    expect(facade.exactReceivedAmount).toBeNull();
    expect(facade.exactReceivedCurrency).toBeNull();
    expect(facade.receivedAmount).toBe(4);
    expect(facade.error()).toBe('invoices.sale_page.err_exact_payment_incompatible');
    expect(facade.paymentDisabled()).toBeTrue();
    expect(facade.validationMessage()).toBe('invoices.sale_page.err_exact_payment_incompatible');
  });

  it('blocks an exact amount if the configured currency changes instead of relabelling it', () => {
    domainService.totalTTC.and.returnValue(MoneyDecimal.fromString('10.001'));
    facade.setExactPayment();
    activeCurrency = 'EUR';

    expect(facade.amountSentToBackend()).toBe(0);
    expect(facade.paymentDisabled()).toBeTrue();
    expect(facade.exactReceivedAmount?.toString()).toBe('10.001');
    expect(facade.exactReceivedCurrency).toBe('TND');
  });

  it('invalidates an exact selection when the payable total changes before submission', () => {
    domainService.totalTTC.and.returnValue(MoneyDecimal.fromString('10.001'));
    facade.setExactPayment();
    expect(facade.amountSentToBackend()).toBe('10.001');

    facade.setRemise(1);

    expect(facade.exactReceivedAmount).toBeNull();
    expect(facade.amountSentToBackend()).toBe(0);
  });

  it('does not pay a stale exact amount if the created invoice has a different balance', () => {
    const selectedTotal = MoneyDecimal.fromString('10.001');
    const persistedTotal = MoneyDecimal.fromString('11.001');
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const persistedInvoice = {
      id: 'changed-sale', type: 'VENTE', statut: 'VALIDEE',
      montantTTC: persistedTotal, netAEncaisser: persistedTotal, resteAPayer: persistedTotal,
      lignes: [],
    } as unknown as InvoiceDetailResponse;
    repository.create.and.returnValue(of(persistedInvoice));
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(selectedTotal);
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.paymentMode = 'CARTE_BANCAIRE';
    facade.setExactPayment();

    facade.validatePayment();

    expect(repository.pay).not.toHaveBeenCalled();
    expect(facade.createdInvoice()?.id).toBe('changed-sale');
    expect(facade.transactionState()).toBe('failed');
  });

  it('blocks exact payment when the persisted invoice currency differs from the selected currency', () => {
    const total = MoneyDecimal.fromString('10.001');
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const persistedInvoice = {
      id: 'currency-mismatch-sale', type: 'VENTE', statut: 'VALIDEE', currencyCode: 'EUR',
      montantTTC: total, netAEncaisser: total, resteAPayer: total,
      lignes: [],
    } as unknown as InvoiceDetailResponse;
    repository.create.and.returnValue(of(persistedInvoice));
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(total);
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.paymentMode = 'CARTE_BANCAIRE';
    facade.setExactPayment();

    facade.validatePayment();

    expect(repository.pay).not.toHaveBeenCalled();
    expect(facade.transactionState()).toBe('failed');
  });

  it('keeps the Quick Sale number path unchanged when the total is a MoneyDecimal', () => {
    facade.mode.set('QUICK');
    facade.receivedAmount = 5;
    domainService.totalTTC.and.returnValue(MoneyDecimal.fromString('10.001'));

    facade.setExactPayment();

    expect(facade.receivedAmount).toBe(5);
    expect(facade.exactReceivedAmount).toBeNull();
  });

  it('uses the exact remaining balance for a partial follow-up payment', () => {
    const exactRemainder = MoneyDecimal.fromString('60.001');
    facade.createdInvoice.set({
      ...PARTIALLY_PAID_INVOICE,
      resteAPayer: exactRemainder,
    } as unknown as InvoiceDetailResponse);
    facade.paymentMode = 'CARTE_BANCAIRE';
    facade.transactionState.set('partial');

    facade.continuePayment();

    facade.setExactPayment();

    expect(facade.exactReceivedAmount).toBe(exactRemainder);
    expect(facade.amountSentToBackend()).toBe('60.001');
    expect(facade.remaining()?.toString()).toBe('0.000');
  });

  it('submits a partial follow-up payment and displays the backend remainder without subtracting twice', () => {
    const updatedInvoice = { ...PARTIALLY_PAID_INVOICE, montantPaye: 65, resteAPayer: 35 };
    repository.getById.and.returnValue(of(PARTIALLY_PAID_INVOICE));
    repository.pay.and.returnValue(of(updatedInvoice));
    facade.loadDraft(PARTIALLY_PAID_INVOICE.id);
    facade.paymentMode = 'CARTE_BANCAIRE';
    facade.setReceivedAmount(25);

    facade.validatePayment();

    expect(repository.pay).toHaveBeenCalledWith(
      PARTIALLY_PAID_INVOICE.id,
      jasmine.objectContaining({ montant: 25 }),
      jasmine.any(String),
    );
    expect(facade.transactionState()).toBe('partial');
    expect(toast.success).toHaveBeenCalledOnceWith('invoices.sale_page.partial_payment_success');
    expect(facade.amountSentToBackend()).toBe(25);
    expect(facade.remaining()).toBe(35);
  });

  it('blocks a non-cash payment above the remaining balance with a clear message', () => {
    repository.getById.and.returnValue(of(PARTIALLY_PAID_INVOICE));
    facade.loadDraft(PARTIALLY_PAID_INVOICE.id);
    facade.paymentMode = 'CARTE_BANCAIRE';
    facade.setReceivedAmount(61);

    expect(facade.paymentDisabled()).toBeTrue();
    expect(facade.validationMessage()).toBe('invoices.sale_page.msg_payment_exceeds_balance');
  });

  it('keeps an unavailable cart total unavailable and blocks payment', () => {
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(null);
    facade.lines.set([{ designation: 'Missing price', unit: 'PIECE', quantity: 1, unitPrice: null }]);

    expect(facade.totalTTC()).toBeNull();
    expect(facade.paymentDisabled()).toBeTrue();
  });

  it('returns to the payment form when collecting a later partial installment', () => {
    repository.getById.and.returnValue(of(PARTIALLY_PAID_INVOICE));
    facade.loadDraft(PARTIALLY_PAID_INVOICE.id);
    facade.transactionState.set('partial');

    facade.continuePayment();

    expect(facade.receivedAmount).toBe(60);
    expect(facade.transactionState()).toBe('idle');
  });

  it('refreshes computed cart totals after a line is edited in place', () => {
    facade.lines.set([{ designation: 'Article test', unit: 'PIECE', quantity: 1, unitPrice: 25.5 }]);
    expect(facade.totalTTC()).toBe(25.5);

    facade.lines()[0].unitPrice = 40;
    facade.touchCart();

    expect(facade.totalTTC()).toBe(40);
  });

  it('refreshes the cart total after removing a line', () => {
    facade.lines.set([
      { clientLineId: 'line-1', designation: 'One', unit: 'PIECE', quantity: 1, unitPrice: 25 },
      { clientLineId: 'line-2', designation: 'Two', unit: 'PIECE', quantity: 1, unitPrice: 15 },
    ]);
    expect(facade.totalTTC()).toBe(40);

    facade.removeLine(0);

    expect(facade.lines().length).toBe(1);
    expect(facade.totalTTC()).toBe(15);
  });

  it('keeps persistent lineId distinct while restoring legacy client line ids', () => {
    facade.restoreCart({
      lines: [
        { lineId: 73, designation: 'Persisted', unit: 'PIECE', quantity: 1, unitPrice: 5 },
        { lineId: 'client-line-old', designation: 'Legacy draft', unit: 'PIECE', quantity: 1, unitPrice: 7 },
      ],
      paymentMode: 'ESPECES',
      receivedAmount: 0,
    } as any);

    expect(facade.lines()[0].lineId).toBe(73);
    expect(facade.lines()[0].clientLineId).toBeTruthy();
    expect(facade.lines()[1].lineId).toBeUndefined();
    expect(facade.lines()[1].clientLineId).toBe('client-line-old');
  });

  it('blocks a second submit while invoice creation is still in flight', () => {
    const pendingCreate = new Subject<InvoiceDetailResponse>();
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    repository.create.and.returnValue(pendingCreate);
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(20);
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.lines.set([{ productId: 'product-1', designation: 'Draft product', unit: 'PIECE', quantity: 2, unitPrice: 10 }]);
    facade.setReceivedAmount(20);

    facade.validatePayment();
    facade.validatePayment();

    expect(facade.saving()).toBeTrue();
    expect(repository.create).toHaveBeenCalledTimes(1);
    pendingCreate.complete();
  });

  it('blocks overlapping draft saves and invoice actions while a draft save is pending', () => {
    const pendingSave = new Subject<InvoiceDetailResponse>();
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    repository.create.and.returnValue(pendingSave);
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(20);
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.lines.set([{ productId: 'product-1', designation: 'Draft product', unit: 'PIECE', quantity: 2, unitPrice: 10 }]);
    facade.selectedCustomer.set({ id: 1, fullName: 'Client test' } as never);
    facade.setReceivedAmount(20);

    expect(facade.paymentDisabled()).toBeFalse();
    expect(facade.canCreatePendingInvoice()).toBeTrue();
    facade.saveDraft();

    expect(facade.draftSaving()).toBeTrue();
    expect(facade.paymentDisabled()).toBeTrue();
    expect(facade.canCreatePendingInvoice()).toBeFalse();
    facade.saveDraft();
    facade.createPendingInvoice();
    facade.validatePayment();

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(domainService.createBillingRequest).toHaveBeenCalledTimes(1);
    pendingSave.complete();
    expect(facade.draftSaving()).toBeFalse();
  });

  it('keeps the cart and customer and exposes a draft save error', () => {
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const draftLine = { productId: 'product-1', designation: 'Draft product', unit: 'PIECE', quantity: 2, unitPrice: 10 };
    const customer = { id: 1, fullName: 'Client test' } as never;
    repository.create.and.returnValue(throwError(() => new Error('draft save failed')));
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.lines.set([draftLine]);
    facade.selectedCustomer.set(customer);
    facade.customerName = 'Client test';

    facade.saveDraft();

    expect(facade.error()).toBe('invoices.sale_page.draft_save_error');
    expect(facade.lines()).toEqual([draftLine]);
    expect(facade.selectedCustomer()).toBe(customer);
    expect(facade.customerName).toBe('Client test');
    expect(facade.draftSaved()).toBeNull();
    expect(facade.draftSaving()).toBeFalse();
    expect(toast.error).toHaveBeenCalledOnceWith('invoices.sale_page.draft_save_error');
  });

  it('marks a draft as saved and reports success', () => {
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const savedDraft = { ...PARTIALLY_PAID_INVOICE, id: 'draft-1', statut: 'BROUILLON' };
    repository.create.and.returnValue(of(savedDraft));
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.lines.set([{ productId: 'product-1', designation: 'Draft product', unit: 'PIECE', quantity: 1, unitPrice: 10 }]);
    facade.selectedCustomer.set({ id: 1, fullName: 'Client test' } as never);

    facade.saveDraft();

    expect(facade.draftSaved()).toEqual(savedDraft);
    expect(facade.error()).toBeNull();
    expect(facade.draftSaving()).toBeFalse();
    expect(toast.success).toHaveBeenCalledOnceWith('invoices.sale_page.draft_saved');
  });

  it('reports a business error on creation and retries with the same idempotency key', () => {
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const invoice: InvoiceDetailResponse = {
      id: 'created-after-retry', type: 'VENTE', statut: 'VALIDEE',
      montantTTC: 20, netAEncaisser: 20, resteAPayer: 20, lignes: [],
    };
    const paidInvoice = { ...invoice, statut: 'PAYEE', montantPaye: 20, resteAPayer: 0 };
    repository.create.and.returnValues(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'internal validation detail' } })),
      of(invoice),
    );
    repository.pay.and.returnValue(of(paidInvoice));
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(20);
    domainService.createBillingRequest.and.returnValue(createRequest);
    const draftLine = { productId: 'product-1', designation: 'Draft product', unit: 'PIECE', quantity: 2, unitPrice: 10 };
    const customer = { id: 1, fullName: 'Client test' } as never;
    facade.lines.set([draftLine]);
    facade.selectedCustomer.set(customer);
    facade.customerName = 'Client test';
    facade.setReceivedAmount(20);

    facade.validatePayment();

    expect(facade.createdInvoice()).toBeNull();
    expect(facade.lines()).toEqual([draftLine]);
    expect(facade.selectedCustomer()).toBe(customer);
    expect(facade.customerName).toBe('Client test');
    expect(toast.error).toHaveBeenCalledOnceWith('invoices.sale_page.err_creation_business');
    expect(facade.error()).toBe('invoices.sale_page.err_creation_business');
    expect(facade.saving()).toBeFalse();

    const firstIdempotencyKey = repository.create.calls.first().args[1];
    facade.validatePayment();

    expect(repository.create).toHaveBeenCalledTimes(2);
    expect(repository.create.calls.mostRecent().args[1]).toBe(firstIdempotencyKey);
    expect(repository.pay).toHaveBeenCalledTimes(1);
    expect(repository.pay.calls.mostRecent().args[2]).toBe(firstIdempotencyKey);
    expect(facade.createdInvoice()?.id).toBe('created-after-retry');
    expect(facade.transactionState()).toBe('paid');
  });

  it('retains a created invoice after validation network failure and retries validation without recreating', () => {
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const pendingInvoice: InvoiceDetailResponse = {
      id: 'pending-validation', type: 'VENTE', statut: 'EN_ATTENTE',
      montantTTC: 20, netAEncaisser: 20, resteAPayer: 20, lignes: [],
    };
    const validatedInvoice = { ...pendingInvoice, statut: 'VALIDEE' };
    const paidInvoice = { ...validatedInvoice, statut: 'PAYEE', montantPaye: 20, resteAPayer: 0 };
    repository.create.and.returnValue(of(pendingInvoice));
    repository.validate.and.returnValues(
      throwError(() => new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') })),
      of(validatedInvoice),
    );
    repository.pay.and.returnValue(of(paidInvoice));
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(20);
    domainService.createBillingRequest.and.returnValue(createRequest);
    const draftLine = { productId: 'product-1', designation: 'Draft product', unit: 'PIECE', quantity: 2, unitPrice: 10 };
    const customer = { id: 1, fullName: 'Client test' } as never;
    facade.lines.set([draftLine]);
    facade.selectedCustomer.set(customer);
    facade.setReceivedAmount(20);

    facade.validatePayment();

    expect(facade.createdInvoice()?.id).toBe('pending-validation');
    expect(facade.lines()).toEqual([draftLine]);
    expect(facade.selectedCustomer()).toBe(customer);
    expect(facade.transactionState()).toBe('failed');
    expect(facade.error()).toBe('invoices.sale_page.err_validation_network');
    expect(toast.error).toHaveBeenCalledOnceWith('invoices.sale_page.err_validation_network');
    expect(repository.pay).not.toHaveBeenCalled();

    const idempotencyKey = repository.create.calls.first().args[1];
    facade.validatePayment();

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(repository.validate).toHaveBeenCalledTimes(2);
    expect(repository.pay).toHaveBeenCalledTimes(1);
    expect(repository.pay.calls.mostRecent().args[2]).toBe(idempotencyKey);
    expect(facade.transactionState()).toBe('paid');
  });

  it('keeps an invoice after payment server failure and retries with the same idempotency key', () => {
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const invoice: InvoiceDetailResponse = {
      id: 'payment-retry', type: 'VENTE', statut: 'VALIDEE',
      montantTTC: 20, netAEncaisser: 20, resteAPayer: 20, lignes: [],
    };
    const paidInvoice = { ...invoice, statut: 'PAYEE', montantPaye: 20, resteAPayer: 0 };
    repository.create.and.returnValue(of(invoice));
    repository.pay.and.returnValues(
      throwError(() => new HttpErrorResponse({ status: 503, error: { message: 'internal server detail' } })),
      of(paidInvoice),
    );
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(20);
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.lines.set([{ productId: 'product-1', designation: 'Draft product', unit: 'PIECE', quantity: 2, unitPrice: 10 }]);
    facade.selectedCustomer.set({ id: 1, fullName: 'Client test' } as never);
    facade.setReceivedAmount(20);

    facade.validatePayment();

    expect(facade.createdInvoice()?.id).toBe('payment-retry');
    expect(facade.createdInvoice()?.statut).toBe('VALIDEE');
    expect(facade.transactionState()).toBe('failed');
    expect(facade.error()).toBe('invoices.sale_page.err_payment_server');
    expect(toast.error).toHaveBeenCalledOnceWith('invoices.sale_page.err_payment_server');
    expect(toast.success).not.toHaveBeenCalled();

    const idempotencyKey = repository.create.calls.first().args[1];
    facade.validatePayment();

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(repository.pay).toHaveBeenCalledTimes(2);
    expect(repository.pay.calls.allArgs().map((args) => args[2])).toEqual([idempotencyKey, idempotencyKey]);
    expect(facade.createdInvoice()?.statut).toBe('PAYEE');
    expect(facade.transactionState()).toBe('paid');
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('uses persisted API lines after successful invoice creation and payment', () => {
    const createRequest: InvoiceCreateRequest = {
      typeFacture: 'VENTE', numeroFacture: '', dateEmission: '2026-10-21', lignes: [],
    };
    const persistedInvoice: InvoiceDetailResponse = {
      id: 'persisted-sale',
      type: 'VENTE',
      statut: 'VALIDEE',
      montantTTC: 20,
      netAEncaisser: 20,
      lignes: [{
        produitId: 'product-1',
        nomProduit: 'Persisted product label',
        quantite: 2,
        unite: 'PIECE',
        prixUnitaire: 10,
        totalTTC: 20,
      }],
    };
    const paidInvoice = { ...persistedInvoice, statut: 'PAYEE', montantPaye: 20, resteAPayer: 0 };
    repository.create.and.returnValue(of(persistedInvoice));
    repository.pay.and.returnValue(of(paidInvoice));
    domainService.validate.and.returnValue({ valid: true, composition: 'PRODUCT_ONLY', errors: [] });
    domainService.totalTTC.and.returnValue(20);
    domainService.createBillingRequest.and.returnValue(createRequest);
    facade.lines.set([{ productId: 'product-1', designation: 'Draft product label', unit: 'PIECE', quantity: 2, unitPrice: 10 }]);
    facade.setReceivedAmount(20);

    facade.validatePayment();

    expect(facade.createdInvoice()?.lignes).toEqual(paidInvoice.lignes);
    expect(facade.createdInvoice()?.lignes?.[0].nomProduit).toBe('Persisted product label');
    expect(facade.lines()[0].designation).toBe('Draft product label');
    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledOnceWith('invoices.sale_page.payment_success');
  });

  it('flushes the latest pending cart state before the tab is hidden', () => {
    facade.lines.set([{ clientLineId: 'line-1', designation: 'Product', unit: 'PIECE', quantity: 1, unitPrice: 2 }]);
    facade.touchCart();
    facade.lines.set([{ clientLineId: 'line-1', designation: 'Product', unit: 'PIECE', quantity: 3, unitPrice: 2 }]);
    facade.touchCart();

    window.dispatchEvent(new Event('pagehide'));

    expect(cartStorage.save).toHaveBeenCalledTimes(1);
    expect(cartStorage.save).toHaveBeenCalledWith(jasmine.objectContaining({
      lines: [jasmine.objectContaining({ quantity: 3 })],
    }));
  });

  it('reports a failed cart recovery write and clears the warning after a later successful save', () => {
    cartStorage.save.and.returnValue(false);
    facade.lines.set([{ clientLineId: 'line-1', designation: 'Product', unit: 'PIECE', quantity: 1, unitPrice: 2 }]);
    facade.touchCart();
    window.dispatchEvent(new Event('pagehide'));
    expect(facade.cartRecoveryUnavailable()).toBeTrue();

    cartStorage.save.and.returnValue(true);
    facade.touchCart();
    window.dispatchEvent(new Event('pagehide'));
    expect(facade.cartRecoveryUnavailable()).toBeFalse();
  });

  it('reports when it cannot clear a stale cart after all lines are removed', () => {
    facade.lines.set([{ clientLineId: 'line-1', designation: 'Product', unit: 'PIECE', quantity: 1, unitPrice: 2 }]);
    facade.touchCart();
    window.dispatchEvent(new Event('pagehide'));

    cartStorage.clear.and.returnValue(false);
    facade.lines.set([]);
    facade.touchCart();
    window.dispatchEvent(new Event('pagehide'));
    expect(facade.cartRecoveryUnavailable()).toBeTrue();

    cartStorage.clear.and.returnValue(true);
    facade.touchCart();
    window.dispatchEvent(new Event('pagehide'));
    expect(facade.cartRecoveryUnavailable()).toBeFalse();
  });
});
