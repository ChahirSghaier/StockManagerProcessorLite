import { Injectable, inject, signal, computed, DestroyRef } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { Observable, catchError, finalize, of, switchMap, throwError, timeout } from 'rxjs';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { CartDraftStorageService } from '../../../../core/services/cart-draft-storage.service';
import { CurrencyService } from '../../../../core/services/currency.service';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';
import { ReceiptActionService } from '../../../../core/services/receipt-action.service';
import { isFinalPaidSale } from '../../utils/receipt-eligibility.util';
import { ToastService } from '../../../../core/services/toast.service';
import { ProductSummary, toBackendUnit } from '../../../products/models/product.model';
import { resolveProductSalePrice } from '../../../products/models/product-sale-price.util';
import { Customer } from '../../models/customer.model';
import { CustomerRepository } from '../../../admin/services/customer.repository';
import { InvoiceRepository } from '../../data/invoice.repository';
import { InvoiceIntentFactory } from '../invoice-intent.factory';
import {
  InvoiceCreateRequest,
  InvoiceDetailResponse,
  InvoiceLineDraft,
  InvoicePaymentMode,
  InvoicePaymentRequest,
  InvoiceTransactionState,
} from '../../models/invoice.model';
import { ServiceType } from '../../models/service-definition.model';
import { InvoiceInventoryLineService, InvoiceLocationMap } from '../invoice-inventory-line.service';
import { StockResolver } from '../stock-resolver.service';
import { ServiceRegistry } from '../service-registry.service';
import { InvoiceDomainService } from './invoice-domain.service';

type PaymentFailureStage = 'creation' | 'validation' | 'payment';
type RequestErrorKind = 'network' | 'business' | 'server' | 'unknown';

@Injectable({ providedIn: 'root' })
export class InvoiceFacade {
  private readonly domainService = inject(InvoiceDomainService);
  private readonly repository = inject(InvoiceRepository);
  private readonly intentFactory = inject(InvoiceIntentFactory);
  private readonly inventory = inject(InvoiceInventoryLineService);
  private readonly stockResolver = inject(StockResolver);
  private readonly serviceRegistry = inject(ServiceRegistry);
  readonly session = inject(AuthSessionService);
  private readonly translate = inject(TranslateService);
  private readonly languageChange = toSignal(this.translate.onLangChange, { initialValue: null });
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);
  private readonly toast = inject(ToastService);
  private readonly cartStorage = inject(CartDraftStorageService);
  private readonly receiptActions = inject(ReceiptActionService);
  readonly receiptStatus = signal<'idle' | 'printing' | 'printed' | 'failed'>('idle');
  readonly mode = signal<'FULL' | 'QUICK'>('FULL');
  private readonly AUTO_PRINT_KEY = 'smp.auto_print_receipt';
  private readAutoPrintPref(): boolean { try { return localStorage.getItem(this.AUTO_PRINT_KEY) === 'true'; } catch { return false; } }
  get autoPrintReceipt(): boolean { return this.readAutoPrintPref(); }
  set autoPrintReceipt(val: boolean) { try { if (val) localStorage.setItem(this.AUTO_PRINT_KEY, 'true'); else localStorage.removeItem(this.AUTO_PRINT_KEY); } catch {} }
  private readonly customerRepo = inject(CustomerRepository);

  constructor() {
    if (typeof window === 'undefined') return;
    const flushPendingCartSave = () => {
      if (!this.cartSaveTimer) return;
      clearTimeout(this.cartSaveTimer);
      this.cartSaveTimer = null;
      this.performCartSave();
    };
    window.addEventListener('pagehide', flushPendingCartSave);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('pagehide', flushPendingCartSave);
      if (this.cartSaveTimer) clearTimeout(this.cartSaveTimer);
    });
  }

  readonly lines = signal<InvoiceLineDraft[]>([]);
  readonly createdInvoice = signal<InvoiceDetailResponse | null>(null);
  readonly draftSaved = signal<InvoiceDetailResponse | null>(null);
  readonly cartRecoveryUnavailable = signal(false);
  readonly draftSaving = signal(false);
  readonly draftLoading = signal(false);
  readonly saving = signal(false);
  readonly receiptDownloaded = signal(false);
  readonly stockOverrideEnabled = signal(false);
  readonly stockOverrideReason = signal<string | null>(null);
  private cartSaveTimer: ReturnType<typeof setTimeout> | null = null;
  readonly error = signal<string | null>(null);
  readonly activeStep = signal(1);
  readonly transactionState = signal<InvoiceTransactionState>('idle');
  private idempotencyKey = '';
  private lastPaymentAmount: number | string = 0;
  readonly lineSuggestions = signal<Record<number, ProductSummary[]>>({});
  readonly activeLocationMap = signal<InvoiceLocationMap>({});
  readonly locationsLoaded = signal(false);
  readonly loading = computed(() => this.servicesLoading() || !this.locationsLoaded() || this.draftLoading());
  readonly mainPaymentActionVisible = signal(true);
  readonly remise = signal<number>(0);

  readonly totalTTC = computed(() => {
    const total = this.domainService.totalTTC(this.lines());
    return total instanceof MoneyDecimal || total == null ? total : this.roundMoney(total);
  });
  readonly totalAfterRemise = computed(() => this.subtractRemise(this.totalTTC()));
  readonly invoiceComposition = computed(() => this.domainService.composition(this.lines()));
  readonly serviceDefinitions = computed(() => this.serviceRegistry.getBillable());
  readonly servicesLoading = computed(() => !this.serviceRegistry.loaded());
  readonly canOverrideStock = computed(() => this.session.role() === 'ADMIN');

  paymentDisabled(): boolean {
    const invoice = this.createdInvoice();
    if (this.hasExactPaymentError(invoice ?? undefined)) return true;
    if (invoice) {
      return this.saving()
        || this.draftSaving()
        || !this.isPositiveAmount(this.amountSentToBackend(invoice))
        || this.paymentExceedsBalance(invoice)
        || (this.isTicketRestaurant() && this.ticketTotal() <= 0)
        || (this.requiresReference() && !this.paymentReference.trim());
    }

    const validation = this.domainService.validate(this.lines());
    if (!validation.valid) return true;
    return this.saving()
      || this.draftSaving()
      || this.hasInvalidCustomerSelection()
      || (this.hasStockIssues() && !this.stockOverrideEnabled())
      || !this.isPositiveAmount(this.totalTTC())
      || !this.isPositiveAmount(this.amountSentToBackend())
      || this.paymentExceedsBalance()
      || (this.requiresReference() && !this.paymentReference.trim());
  }

  canCreatePendingInvoice(): boolean {
    return !this.createdInvoice()
      && !this.saving()
      && !this.draftSaving()
      && !this.hasInvalidCustomerSelection()
      && this.isPositiveAmount(this.totalTTC())
      && this.domainService.validate(this.lines()).valid
      && !this.hasStockIssues();
  }

  createPendingInvoice(): void {
    if (this.hasInvalidCustomerSelection()) {
      this.error.set(this.translate.instant('invoices.sale_page.err_customer_selection'));
      return;
    }
    if (!this.canCreatePendingInvoice()) return;
    this.error.set(null);
    this.saving.set(true);
    this.transactionState.set('creating');
    const request = { ...this.buildCreateRequest(), creationEnAttente: true };
    if (!this.idempotencyKey) this.idempotencyKey = crypto.randomUUID();
    this.repository.create(request, this.idempotencyKey).pipe(
      finalize(() => this.saving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (invoice) => {
        this.createdInvoice.set(invoice);
        this.transactionState.set(invoice.statut === 'EN_ATTENTE' ? 'pending' : 'failed');
        this.clearCartDraft();
        this.idempotencyKey = '';
        if (this.transactionState() === 'pending') {
          this.toast.success(this.translate.instant('invoices.sale_page.pending_create_success'));
        } else {
          this.toast.error(this.translate.instant('invoices.sale_page.pending_create_error'));
        }
      },
      error: () => {
        this.transactionState.set('failed');
        this.toast.error(this.translate.instant('invoices.sale_page.pending_create_error'));
      },
    });
  }

  validationMessage(): string {
    const invoice = this.createdInvoice();
    if (this.hasExactPaymentError(invoice ?? undefined)) {
      return this.translate.instant('invoices.sale_page.err_exact_payment_incompatible');
    }
    if (!invoice && this.hasInvalidCustomerSelection()) {
      return this.translate.instant('invoices.sale_page.err_customer_selection');
    }
    if (invoice) {
      if (this.paymentExceedsBalance(invoice)) {
        return this.translate.instant('invoices.sale_page.msg_payment_exceeds_balance');
      }
      if (!this.isPositiveAmount(this.amountSentToBackend(invoice))) {
        return this.translate.instant('invoices.sale_page.msg_amount_zero');
      }
      if (this.isTicketRestaurant() && this.ticketTotal() <= 0) {
        return this.translate.instant('invoices.sale_page.msg_ticket');
      }
      if (this.requiresReference() && !this.paymentReference.trim()) {
        return this.translate.instant('invoices.sale_page.msg_ref');
      }
      return this.translate.instant('invoices.sale_page.msg_impossible');
    }

    const validation = this.domainService.validate(this.lines());
    const firstError = validation.errors[0];
    if (firstError) return this.translate.instant(firstError.message);
    const stockIssue = this.lines().map((line) => this.stockIssue(line)).find((issue): issue is string => !!issue);
    if (stockIssue) return this.translate.instant(stockIssue);
    if (!this.isPositiveAmount(this.totalTTC())) return this.translate.instant('invoices.sale_page.msg_total_zero');
    if (!this.isPositiveAmount(this.amountSentToBackend(this.createdInvoice() ?? undefined))) return this.translate.instant('invoices.sale_page.msg_amount_zero');
    if (this.isTicketRestaurant() && this.ticketTotal() <= 0) return this.translate.instant('invoices.sale_page.msg_ticket');
    if (this.requiresReference() && !this.paymentReference.trim()) return this.translate.instant('invoices.sale_page.msg_ref');
    return this.translate.instant('invoices.sale_page.msg_impossible');
  }

  invoiceDate = this.today();
  customerName = '';
  readonly selectedCustomer = signal<Customer | null>(null);
  readonly customers = signal<Customer[]>([]);

  loadCustomers(q: string): void {
    const term = q?.trim() || '';
    this.customerRepo.listByQuery({ page: 0, pageSize: 10, search: term || undefined }).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (page) => this.customers.set(page.content), error: () => this.customers.set([]) });
  }

  selectCustomer(customer: Customer | null): void {
    this.selectedCustomer.set(customer);
    this.customerName = customer ? customer.fullName : '';
    this.triggerCartSave();
  }

  customerLabel = computed(() => {
    this.languageChange();
    const c = this.selectedCustomer();
    if (!c) return this.translate.instant('invoices.sale_page.meta_customer_ph');
    let label = c.fullName;
    if (c.loyaltyLevel && c.loyaltyLevel !== 'BRONZE') {
      label += ` (${c.loyaltyLevel})`;
    }
    if (c.segment) {
      label += ` [${c.segment}]`;
    }
    return label;
  });

  receivedAmount = 0;
  exactReceivedAmount: MoneyDecimal | null = null;
  exactReceivedCurrency: string | null = null;
  private exactPaymentBlocked = false;
  paymentMode: InvoicePaymentMode = 'ESPECES';
  paymentReference = '';
  selectedTicketValue = 10;
  ticketQuantity = 1;
  ticketIdentifiers = '';

  init(): void {
    this.serviceRegistry.load();
    this.loadActiveLocations();
  }

  private loadActiveLocations(): void {
    this.inventory.loadActiveLocationMap().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((locations) => {
      this.activeLocationMap.set(locations);
      this.locationsLoaded.set(true);
    });
  }

  private nextId = 1;

  private generateClientLineId(): string {
    return `line_${this.nextId++}_${Date.now()}`;
  }

  private ensureClientLineIds(lines: InvoiceLineDraft[]): InvoiceLineDraft[] {
    return lines.map((line) => {
      const persistedOrLegacyId = (line as InvoiceLineDraft & { lineId?: number | string | null }).lineId;
      const legacyClientLineId = typeof persistedOrLegacyId === 'string' ? persistedOrLegacyId : undefined;
      const persistentLineId = typeof persistedOrLegacyId === 'number' && Number.isSafeInteger(persistedOrLegacyId)
        ? persistedOrLegacyId
        : undefined;

      return {
        ...line,
        lineId: persistentLineId,
        clientLineId: line.clientLineId ?? legacyClientLineId ?? this.generateClientLineId(),
      };
    });
  }

  addProductLine(product: ProductSummary, unit?: string, quantity = 1): boolean {
    if (this.saving()) return false;
    if (this.createdInvoice()) {
      this.error.set(this.translate.instant('invoices.sale_page.err_already_created'));
      return false;
    }
    const saleUnit = this.domainService.resolveProductSaleUnit(product, unit);
    if (!saleUnit || !Number.isFinite(quantity) || quantity <= 0) {
      this.error.set(this.translate.instant('invoices.sale_page.catalog_selection_unavailable'));
      return false;
    }
    const salePrice = resolveProductSalePrice(product, saleUnit);
    const configuredCurrency = this.currencySvc.currency;
    if (salePrice?.kind === 'MONEY_V2'
      && (!configuredCurrency || salePrice.amount.currency !== configuredCurrency)) {
      this.error.set(this.translate.instant('invoices.business_item.currency_mismatch'));
      return false;
    }
    if (salePrice?.kind === 'LEGACY_V1' && product.pricing?.currency && configuredCurrency
      && product.pricing.currency.toUpperCase() !== configuredCurrency) {
      this.error.set(this.translate.instant('invoices.business_item.currency_mismatch'));
      return false;
    }
    if (!this.domainService.hasSalePrice(product, saleUnit)) {
      this.error.set(this.translate.instant('invoices.business_item.price_unavailable'));
      return false;
    }
    this.error.set(null);
    let clientLineId: string | undefined;
    this.lines.update((current) => {
      const existing = current.find((line) =>
        line.productId === product.id
        && toBackendUnit(line.unit) === toBackendUnit(saleUnit),
      );
      if (existing) {
        existing.clientLineId = existing.clientLineId ?? this.generateClientLineId();
        clientLineId = existing.clientLineId;
      }
      const idx = this.domainService.addProductLine(current, product, this.activeLocationMap(), quantity, saleUnit);
      if (idx != null) {
        const line = current[idx];
        line.clientLineId = line.clientLineId ?? this.generateClientLineId();
        clientLineId = line.clientLineId;
      }
      return [...current];
    });
    if (clientLineId) {
      this.domainService.hydrateLineStock(this.lines(), clientLineId, product, this.activeLocationMap())
        ?.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (updated) => updated && updated.clientLineId && this.replaceLineByClientId(updated.clientLineId, updated),
          error: () => { if (!clientLineId) return; const fallback = this.lines().find((l) => l.clientLineId === clientLineId); if (fallback) this.replaceLineByClientId(clientLineId, { ...fallback, stockLoading: false, stockError: 'invoices.stock_error.loading' }); },
      });
    }
    this.touchCart();
    return true;
  }

  addManualLine(): void {
    if (this.createdInvoice()) return;
    let clientLineId: string | undefined;
    this.lines.update((current) => {
      this.domainService.addManualLine(current, this.activeLocationMap());
      const last = current[current.length - 1];
      if (last) {
        last.clientLineId = last.clientLineId ?? this.generateClientLineId();
        clientLineId = last.clientLineId;
      }
      return [...current];
    });
    this.touchCart();
  }

  addServiceLine(type: ServiceType, unitPrice?: number): void {
    if (this.createdInvoice()) return;
    let clientLineId: string | undefined;
    this.lines.update((current) => {
      this.domainService.addServiceLine(current, type, unitPrice);
      const last = current[current.length - 1];
      if (last) {
        last.clientLineId = last.clientLineId ?? this.generateClientLineId();
        clientLineId = last.clientLineId;
      }
      return [...current];
    });
    this.touchCart();
  }

  removeLine(index: number): void {
    if (this.createdInvoice()) return;
    const line = this.lines()[index];
    if (line?.clientLineId) this.removeLineByClientId(line.clientLineId);
    this.lineSuggestions.set({});
    this.touchCart();
  }

  duplicateLine(index: number): string | null {
    if (this.createdInvoice() || this.saving()) return null;
    const source = this.lines()[index];
    if (!source) return null;
    const newClientLineId = this.generateClientLineId();
    const cloned: InvoiceLineDraft = {
      ...source,
      lineId: undefined,
      clientLineId: newClientLineId,
      stockByUnit: source.stockByUnit ? { ...source.stockByUnit } : undefined,
      availableUnits: source.availableUnits ? [...source.availableUnits] : undefined,
      salesAllowedUnits: source.salesAllowedUnits ? [...source.salesAllowedUnits] : undefined,
      salePricesByUnit: source.salePricesByUnit ? { ...source.salePricesByUnit } : undefined,
      salePriceAmountsByUnit: source.salePriceAmountsByUnit ? { ...source.salePriceAmountsByUnit } : undefined,
      factorToBaseByUnit: source.factorToBaseByUnit ? { ...source.factorToBaseByUnit } : undefined,
      unitLabelsByCode: source.unitLabelsByCode ? { ...source.unitLabelsByCode } : undefined,
      conditioningSummary: source.conditioningSummary ? [...source.conditioningSummary] : undefined,
    };
    this.stockResolver.refreshLineStockState(cloned, this.activeLocationMap());
    this.lines.update((current) => {
      const next = [...current];
      next.splice(index + 1, 0, cloned);
      return next;
    });
    this.touchCart();
    return newClientLineId;
  }

  incrementLineQuantity(index: number): void {
    if (this.createdInvoice()) return;
    const line = this.lines()[index];
    if (!line?.clientLineId) return;
    const updated = { ...line, quantity: Number(line.quantity || 0) + 1 };
    this.stockResolver.refreshLineStockState(updated, this.activeLocationMap());
    this.replaceLineByClientId(line.clientLineId, updated);
    this.touchCart();
  }

  decrementLineQuantity(index: number): void {
    if (this.createdInvoice()) return;
    const line = this.lines()[index];
    if (!line?.clientLineId || Number(line.quantity || 0) <= 1) return;
    const updated = { ...line, quantity: Number(line.quantity || 0) - 1 };
    this.stockResolver.refreshLineStockState(updated, this.activeLocationMap());
    this.replaceLineByClientId(line.clientLineId, updated);
    this.touchCart();
  }

  searchLineProduct(index: number): void {
    this.domainService.searchLineProduct(this.lines(), index)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((results) => {
        this.lineSuggestions.update((prev) => ({ ...prev, [index]: results }));
      });
  }

  linkLineToProduct(index: number, product: ProductSummary): void {
    let clientLineId: string | undefined;
    this.lines.update((current) => {
      const linkedIndex = this.domainService.linkLineToProduct(current, index, product, this.activeLocationMap());
      if (linkedIndex != null) {
        const line = current[linkedIndex];
        line.clientLineId = line.clientLineId ?? this.generateClientLineId();
        clientLineId = line.clientLineId;
      }
      return [...current];
    });
    if (clientLineId) {
      this.domainService.hydrateLineStock(this.lines(), clientLineId, product, this.activeLocationMap())
        ?.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (updated) => updated && updated.clientLineId && this.replaceLineByClientId(updated.clientLineId, updated),
          error: () => { if (!clientLineId) return; const fallback = this.lines().find((l) => l.clientLineId === clientLineId); if (fallback) this.replaceLineByClientId(clientLineId, { ...fallback, stockLoading: false, stockError: 'invoices.stock_error.loading' }); },
        });
    }
    this.lineSuggestions.update((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
    this.touchCart();
  }

  onLineUnitChanged(index: number): void {
    const line = this.lines()[index];
    if (!line?.clientLineId) return;
    this.domainService.onLineUnitChanged(this.lines(), index, this.activeLocationMap())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        if (updated?.clientLineId) this.replaceLineByClientId(updated.clientLineId, updated);
        this.touchCart();
      });
  }

  private replaceLineByClientId(clientLineId: string, line: InvoiceLineDraft): void {
    this.lines.update((lines) =>
      lines.map((l) => (l.clientLineId === clientLineId ? { ...line } : l)),
    );
  }

  private removeLineByClientId(clientLineId: string): void {
    this.lines.update((lines) =>
      lines.filter((l) => l.clientLineId !== clientLineId),
    );
  }

  onLineDesignationChanged(index: number): void {
    this.touchCart();
    this.clearLineSuggestions(index);
  }

  clearLineSuggestions(index: number): void {
    this.lineSuggestions.update((prev) => this.domainService.clearLineSuggestions(prev, index));
  }

  clearLines(): void {
    if (this.createdInvoice()) return;
    this.lines.set([]);
    this.draftSaved.set(null);
    this.lineSuggestions.set({});
    this.receivedAmount = 0;
    this.error.set(null);
    this.activeStep.set(1);
    this.clearStockOverride();
    this.remise.set(0);
  }

  setRemise(value: number): void {
    const maxRemise = this.totalTTC();
    const candidate = Number.isFinite(value) ? Math.max(0, value) : 0;
    if (candidate !== this.remise()) this.clearExactReceivedAmount();
    if (maxRemise instanceof MoneyDecimal) {
      const candidateExact = MoneyDecimal.fromNumber(candidate);
      if (candidateExact.gt(maxRemise)) {
        const clampedNumber = Number(maxRemise.toString());
        if (!Number.isFinite(clampedNumber) || !MoneyDecimal.fromNumber(clampedNumber).equals(maxRemise)) return;
        this.remise.set(clampedNumber);
      } else {
        this.remise.set(candidate);
      }
    } else {
      this.remise.set(this.roundMoney(Math.min(candidate, maxRemise ?? 0)));
    }
    this.error.set(null);
  }

  touchCart(): void {
    this.clearExactReceivedAmount();
    this.lines.update((lines) => [...lines]);
    this.error.set(null);
    if (!this.createdInvoice()) this.activeStep.set(1);
    this.triggerCartSave();
  }

  validatePayment(): void {
    if (this.saving() || this.draftSaving()) return;
    if (this.paymentDisabled()) {
      this.error.set(this.validationMessage());
      return;
    }

    this.error.set(null);
    this.activeStep.set(2);

    const currentInvoice = this.createdInvoice();
    const submittedAmount = this.amountSentToBackend(currentInvoice ?? undefined);
    if (submittedAmount == null) return;
    let failureStage: PaymentFailureStage = currentInvoice ? 'validation' : 'creation';
    if (!this.idempotencyKey) {
      this.idempotencyKey = crypto.randomUUID();
    }
    let source$: Observable<InvoiceDetailResponse>;
    if (currentInvoice) {
      source$ = of(currentInvoice);
    } else {
      const createRequest = this.buildCreateRequest();
      source$ = this.repository.create(createRequest, this.idempotencyKey);
      this.intentFactory.sale(
        createRequest,
        this.buildPaymentRequest(),
        this.mode() === 'QUICK' ? 'QUICK_SALE' : 'SALES_INVOICE',
      );
    }
    this.saving.set(true);
    this.transactionState.set('creating');

    source$
      .pipe(
        switchMap((invoice) => {
          this.createdInvoice.set(invoice);
          this.transactionState.set('paying');
          if (invoice.statut !== 'EN_ATTENTE') return of(invoice);
          failureStage = 'validation';
          return this.repository.validate(invoice.id);
        }),
        switchMap((validatedInvoice) => {
          failureStage = 'validation';
          this.createdInvoice.set(validatedInvoice);
          const discountChanged = this.roundMoney(Number(validatedInvoice.remiseGlobale ?? 0))
            !== this.roundMoney(this.remise());
          return Number(validatedInvoice.montantPaye ?? 0) <= 0 && discountChanged
            ? this.repository.applyGlobalDiscount(validatedInvoice.id, this.remise())
            : of(validatedInvoice);
        }),
        switchMap((invoice) => {
          if (this.exactReceivedAmount && this.mode() === 'FULL' && !this.isExactReceivedAmountCompatible(invoice)) {
            return throwError(() => new Error(this.translate.instant('invoices.sale_page.err_exact_payment_incompatible')));
          }
          failureStage = 'payment';
          const paymentRequest = this.buildPaymentRequest(invoice);
          this.intentFactory.payment(invoice.id, paymentRequest);
          return this.repository.pay(invoice.id, paymentRequest, this.idempotencyKey).pipe(timeout(30000));
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (invoice) => {
          this.createdInvoice.set(invoice);
          const outcome = this.confirmedPaymentOutcome(invoice);
          if (!outcome) {
            this.transactionState.set('failed');
            this.activeStep.set(2);
            const message = this.translate.instant('invoices.sale_page.err_payment_response_incomplete');
            this.error.set(message);
            this.toast.error(message);
            return;
          }
          this.transactionState.set(outcome);
          this.toast.success(this.translate.instant(outcome === 'partial'
            ? 'invoices.sale_page.partial_payment_success'
            : 'invoices.sale_page.payment_success'));
          this.lastPaymentAmount = submittedAmount;
          this.activeStep.set(outcome === 'partial' ? 2 : 3);
          this.clearCartDraft();
          this.idempotencyKey = '';
          if (typeof submittedAmount === 'number') this.receivedAmount = submittedAmount;
          if (outcome === 'paid' && this.autoPrintReceipt) {
            this.receiptStatus.set('printing');
            this.receiptActions.tryAutoPrint(invoice.id);
          }
        },
        error: (error: unknown) => {
          this.transactionState.set('failed');
          this.activeStep.set(2);
          const message = this.extractError(error, failureStage);
          this.error.set(message);
          this.toast.error(message);
        },
      });
  }

  rollbackPayment(): void {
    const invoice = this.createdInvoice();
    if (!invoice || this.transactionState() !== 'failed') return;
    this.error.set(null);
    this.repository.cancel(invoice.id, 'Paiement abandonné - rollback automatique')
      .pipe(
        catchError(() => this.repository.delete(invoice.id).pipe(catchError(() => of(undefined)))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.createdInvoice.set(null);
          this.transactionState.set('idle');
          this.clearStockOverride();
          this.idempotencyKey = '';
        },
        error: () => {
          this.createdInvoice.set(null);
          this.transactionState.set('idle');
          this.clearStockOverride();
          this.idempotencyKey = '';
        },
      });
  }

  enableStockOverride(): void {
    const issues = this.lines()
      .map((line, i) => {
        const issue = this.stockIssue(line);
        return issue ? `[${i + 1}] ${line.designation || '—'} (stock: ${line.stockTotalForUnit ?? 0}, qte: ${line.quantity})` : null;
      })
      .filter((s): s is string => !!s);
    this.stockOverrideReason.set(issues.join(' | '));
    this.stockOverrideEnabled.set(true);
  }

  clearStockOverride(): void {
    this.stockOverrideEnabled.set(false);
    this.stockOverrideReason.set(null);
  }

  private triggerCartSave(): void {
    if (this.cartSaveTimer) clearTimeout(this.cartSaveTimer);
    this.cartSaveTimer = setTimeout(() => {
      this.cartSaveTimer = null;
      this.performCartSave();
    }, 500);
  }

  private performCartSave(): void {
    if (this.createdInvoice() || this.lines().length === 0) {
      this.cartRecoveryUnavailable.set(!this.cartStorage.clear());
      return;
    }
    const customer = this.selectedCustomer();
    const saved = this.cartStorage.save({
      timestamp: Date.now(),
      lines: this.lines(),
      customer: customer ? {
        id: customer.id,
        code: customer.code,
        fullName: customer.fullName,
        phone: customer.phone,
        email: customer.email,
        segment: customer.segment,
        loyaltyLevel: customer.loyaltyLevel,
      } : null,
      paymentMode: this.paymentMode,
      receivedAmount: this.receivedAmount,
    });
    this.cartRecoveryUnavailable.set(!saved);
  }

  private clearCartDraft(): void {
    this.cartRecoveryUnavailable.set(!this.cartStorage.clear());
  }

  restoreCart(snapshot: import('../../../../core/services/cart-draft-storage.service').CartRecoverySnapshot): void {
    this.clearExactReceivedAmount();
    this.exactPaymentBlocked = false;
    this.lines.set(this.ensureClientLineIds(snapshot.lines));
    if (snapshot.customer) {
      this.selectedCustomer.set(snapshot.customer as unknown as Customer);
      this.customerName = snapshot.customer.fullName;
    }
    this.paymentMode = snapshot.paymentMode as InvoicePaymentMode;
    this.receivedAmount = snapshot.receivedAmount;
    this.clearCartDraft();
    this.activeStep.set(1);
  }

  setExactPayment(): void {
    const payable = this.createdInvoice()?.resteAPayer ?? this.createdInvoice()?.netAEncaisser ?? this.totalAfterRemise();
    if (payable == null) return;
    if (payable instanceof MoneyDecimal && this.mode() === 'QUICK') {
      this.error.set(null);
      this.activeStep.set(2);
      return;
    }
    this.activeStep.set(2);
    if (!this.assignExactPaymentAmount(payable)) return;
    this.error.set(null);
    this.activeStep.set(2);
  }

  newSale(): void {
    this.inventory.clearCache();
    this.lines.set([]);
    this.createdInvoice.set(null);
    this.draftSaved.set(null);
    this.draftSaving.set(false);
    this.draftLoading.set(false);
    this.lineSuggestions.set({});
    this.receivedAmount = 0;
    this.clearExactReceivedAmount();
    this.exactPaymentBlocked = false;
    this.paymentReference = '';
    this.customerName = '';
    this.invoiceDate = this.today();
    this.error.set(null);
    this.selectedCustomer.set(null);
    this.customers.set([]);
    this.activeStep.set(1);
    this.transactionState.set('idle');
    this.receiptDownloaded.set(false);
    this.clearStockOverride();
    this.clearCartDraft();
    this.receiptStatus.set('idle');
    this.idempotencyKey = '';
    this.lastPaymentAmount = 0;
    this.remise.set(0);
  }

  continuePayment(): void {
    const invoice = this.createdInvoice();
    if (!invoice) return;
    const payable = invoice.resteAPayer ?? invoice.netAEncaisser ?? this.totalAfterRemise();
    if (payable != null) this.assignExactPaymentAmount(payable);
    this.activeStep.set(2);
    this.transactionState.set('idle');
  }

  saveDraft(): void {
    if (this.createdInvoice() || this.saving() || this.draftSaving() || this.lines().length === 0) return;
    if (!this.selectedCustomer()) {
      this.error.set(this.translate.instant('invoices.save_draft.require_customer'));
      return;
    }
    if (this.hasInvalidCustomerSelection()) {
      this.error.set(this.translate.instant('invoices.sale_page.err_customer_selection'));
      return;
    }
    const existingDraft = this.draftSaved();
    const request = this.buildCreateRequest();
    this.intentFactory.draftSave(request, existingDraft?.id);
    this.draftSaving.set(true);
    this.error.set(null);
    const source$ = existingDraft
      ? this.repository.update(existingDraft.id, request)
      : this.repository.create(request);
    source$.pipe(
      finalize(() => this.draftSaving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (invoice) => {
        this.draftSaved.set(invoice);
        this.toast.success(this.translate.instant('invoices.sale_page.draft_saved'));
      },
      error: () => {
        const message = this.translate.instant('invoices.sale_page.draft_save_error');
        this.error.set(message);
        this.toast.error(message);
      },
    });
  }

  loadDraft(invoiceId: string): void {
    this.clearExactReceivedAmount();
    this.exactPaymentBlocked = false;
    this.draftLoading.set(true);
    this.error.set(null);
    this.repository.getById(invoiceId).pipe(
      finalize(() => this.draftLoading.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (invoice) => {
        this.createdInvoice.set(invoice);
        this.receivedAmount = Number(invoice.resteAPayer ?? invoice.netAEncaisser ?? invoice.montantTTC ?? 0);
        this.remise.set(Number(invoice.remiseGlobale ?? 0));
        this.lastPaymentAmount = 0;
        this.transactionState.set('idle');
        this.activeStep.set(2);
      },
      error: (error: unknown) => {
        this.error.set(this.extractError(error));
      },
    });
  }

  dismissDraftSaved(): void {
    this.draftSaved.set(null);
  }

  selectPaymentMode(value: InvoicePaymentMode): void {
    this.paymentMode = value;
    this.error.set(null);
    this.paymentReference = '';
    this.triggerCartSave();
    if (value === 'TICKET_RESTAURANT') {
      this.syncTicketAmount();
    } else if (value === 'CARTE_BANCAIRE' || value === 'CHEQUE') {
      this.setExactPayment();
    }
  }

  selectTicketValue(value: number): void {
    this.selectedTicketValue = value;
    this.syncTicketAmount();
  }

  syncTicketAmount(): void {
    this.ticketQuantity = Math.max(1, Math.floor(Number(this.ticketQuantity || 1)));
    this.clearExactReceivedAmount();
    this.exactPaymentBlocked = false;
    this.receivedAmount = this.ticketTotal();
    this.activeStep.set(2);
    this.error.set(null);
  }

  setReceivedAmount(value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    this.clearExactReceivedAmount();
    this.exactPaymentBlocked = false;
    this.receivedAmount = value;
    this.activeStep.set(2);
    this.error.set(null);
  }

  downloadReceipt(invoiceId: string): void {
    this.downloadBlob(invoiceId);
  }

  printReceipt(invoiceId: string): void {
    this.receiptActions.printThermal(invoiceId);
  }

  private downloadBlob(invoiceId: string): void {
    this.repository.exportReceipt(invoiceId, this.translate.instant('invoices.sale_page.pdf_receipt_desc')).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        this.receiptDownloaded.set(true);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `recu-${invoiceId}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
        this.toast.success(this.translate.instant('receipt.toast.download_success'));
      },
      error: () => {
        this.toast.error(this.translate.instant('receipt.toast.download_failed'));
      },
    });
  }

  lineTotal(line: InvoiceLineDraft): number | MoneyDecimal | null {
    if (line.unitPriceAmount) return this.domainService.lineTotalDecimal(line);
    if (line.unitPrice == null || line.unitPriceUnavailable) return null;
    return this.roundMoney(Number(line.quantity || 0) * line.unitPrice);
  }

  remaining(invoice: InvoiceDetailResponse | undefined = this.createdInvoice() ?? undefined): number | MoneyDecimal | null {
    if (invoice && ['paid', 'partial', 'pending', 'failed'].includes(this.transactionState())) {
      return invoice.resteAPayer ?? null;
    }
    const balance = this.paymentBalance(invoice);
    if (balance == null) return null;
    const sent = this.amountSentToBackend(invoice);
    if (sent == null) return null;
    if (balance instanceof MoneyDecimal || typeof sent === 'string') {
      const balanceExact = this.asDecimal(balance);
      const sentExact = this.asDecimal(sent);
      if (!balanceExact || !sentExact) return null;
      const remaining = balanceExact.subtract(sentExact);
      return remaining.isNegative() ? MoneyDecimal.ZERO : remaining;
    }
    return Math.max(balance - sent, 0);
  }

  changeDue(): number | MoneyDecimal | null {
    if (this.paymentMode !== 'ESPECES') return 0;
    const balance = this.paymentBalance(this.createdInvoice() ?? undefined);
    if (balance == null) return null;
    if (this.exactReceivedAmount && this.mode() === 'FULL') {
      if (!this.isExactReceivedAmountCompatible(this.createdInvoice() ?? undefined)) return 0;
      const balanceExact = this.asDecimal(balance);
      if (!balanceExact) return 0;
      const due = this.exactReceivedAmount.subtract(balanceExact);
      return due.isNegative() ? MoneyDecimal.ZERO : due;
    }
    if (balance instanceof MoneyDecimal) {
      const due = MoneyDecimal.fromNumber(Number(this.receivedAmount || 0)).subtract(balance);
      return due.isNegative() ? MoneyDecimal.ZERO : due;
    }
    return Math.max(Number(this.receivedAmount || 0) - balance, 0);
  }

  ticketSurplus(): number | MoneyDecimal | null {
    if (!this.isTicketRestaurant()) return 0;
    const balance = this.paymentBalance(this.createdInvoice() ?? undefined);
    if (balance == null) return null;
    if (this.exactReceivedAmount && this.mode() === 'FULL') {
      if (!this.isExactReceivedAmountCompatible(this.createdInvoice() ?? undefined)) return 0;
      const balanceExact = this.asDecimal(balance);
      if (!balanceExact) return 0;
      const surplus = this.exactReceivedAmount.subtract(balanceExact);
      return surplus.isNegative() ? MoneyDecimal.ZERO : surplus;
    }
    if (balance instanceof MoneyDecimal) {
      const surplus = MoneyDecimal.fromNumber(Number(this.receivedAmount || 0)).subtract(balance);
      return surplus.isNegative() ? MoneyDecimal.ZERO : surplus;
    }
    return Math.max(Number(this.receivedAmount || 0) - balance, 0);
  }

  ticketTotal(): number {
    return this.roundMoney(Number(this.selectedTicketValue || 0) * Math.max(1, Math.floor(Number(this.ticketQuantity || 1))));
  }

  amountSentToBackend(invoice: InvoiceDetailResponse | undefined = this.createdInvoice() ?? undefined): number | string | null {
    if (this.transactionState() === 'partial') return this.lastPaymentAmount;
    const remaining = this.paymentBalance(invoice);
    if (remaining == null) return null;
    if (this.exactReceivedAmount && this.mode() === 'FULL') {
      if (!this.isExactReceivedAmountCompatible(invoice) || !this.isPositiveAmount(remaining)) return 0;
      const remainingExact = this.asDecimal(remaining);
      if (!remainingExact || !this.exactReceivedAmount.isPositive()) return 0;
      const amount = this.allowsTenderSurplus() && this.exactReceivedAmount.gt(remainingExact)
        ? remainingExact
        : this.exactReceivedAmount;
      return amount.toString();
    }
    const received = Number(this.receivedAmount || 0);
    if (received <= 0 || !this.isPositiveAmount(remaining)) return 0;
    if (remaining instanceof MoneyDecimal) {
      const receivedExact = MoneyDecimal.fromNumber(received);
      return (this.allowsTenderSurplus() && receivedExact.gt(remaining) ? remaining : receivedExact).toString();
    }
    return this.roundMoney(this.allowsTenderSurplus() ? Math.min(received, remaining) : received);
  }

  paymentTotal(invoice: InvoiceDetailResponse | undefined = this.createdInvoice() ?? undefined): number | MoneyDecimal | null {
    return invoice
      ? invoice.netAEncaisser ?? invoice.montantTTC ?? null
      : this.totalAfterRemise();
  }

  balanceBeforePayment(invoice: InvoiceDetailResponse | undefined = this.createdInvoice() ?? undefined): number | MoneyDecimal | null {
    return this.paymentBalance(invoice);
  }

  paymentLineCount(): number {
    return this.createdInvoice()?.lignes?.length ?? this.lines().length;
  }

  private paymentBalance(invoice?: InvoiceDetailResponse): number | MoneyDecimal | null {
    if (!invoice) return this.totalAfterRemise();
    if (invoice.resteAPayer != null) return invoice.resteAPayer;
    if (['paid', 'partial', 'pending', 'failed'].includes(this.transactionState())) return null;
    const paidAmount = this.asDecimal(invoice.montantPaye);
    if (paidAmount?.isPositive()) return null;
    return invoice.netAEncaisser ?? invoice.montantTTC ?? null;
  }

  private confirmedPaymentOutcome(invoice: InvoiceDetailResponse): 'paid' | 'partial' | null {
    const statuses = [invoice.statut, invoice.paymentStatus]
      .filter((status): status is string => typeof status === 'string')
      .map((status) => status.trim().toUpperCase());
    const explicitlyPaid = statuses.some((status) => status === 'PAYEE' || status === 'PAID');
    const explicitlyPartial = statuses.some((status) => status === 'PARTIALLY_PAID' || status.includes('PARTIEL'));
    const hasRemainder = invoice.resteAPayer != null;
    const remainder = hasRemainder ? this.asDecimal(invoice.resteAPayer) : null;
    if ((hasRemainder && !remainder) || remainder?.isNegative()) return null;

    if (explicitlyPartial) return remainder?.isZero() ? null : 'partial';
    if (explicitlyPaid) return remainder?.isPositive() ? null : 'paid';

    const hasPaidAmount = invoice.montantPaye != null;
    const paidAmount = hasPaidAmount ? this.asDecimal(invoice.montantPaye) : null;
    if (remainder?.isPositive() && paidAmount?.isPositive()) return 'partial';
    return null;
  }

  private paymentExceedsBalance(invoice?: InvoiceDetailResponse): boolean {
    if (this.exactReceivedAmount && this.mode() === 'FULL' && !this.isExactReceivedAmountCompatible(invoice)) return true;
    const balance = this.paymentBalance(invoice);
    if (balance == null) return true;
    if (this.allowsTenderSurplus()) return false;
    if (this.exactReceivedAmount && this.mode() === 'FULL') {
      const balanceExact = this.asDecimal(balance);
      return !balanceExact || this.exactReceivedAmount.gt(balanceExact);
    }
    if (balance instanceof MoneyDecimal) return MoneyDecimal.fromNumber(Number(this.receivedAmount || 0)).gt(balance);
    return Number(this.receivedAmount || 0) > balance;
  }

  private assignExactPaymentAmount(payable: number | MoneyDecimal): boolean {
    if (payable instanceof MoneyDecimal) {
      const currency = this.currencySvc.currency;
      const currencyScale = this.currencySvc.decimals();
      if (!currency || !this.currencySvc.isSupported(currency) || currencyScale == null || payable.scale > currencyScale) {
        this.clearExactReceivedAmount();
        this.exactPaymentBlocked = true;
        this.error.set(this.translate.instant('invoices.sale_page.err_exact_payment_incompatible'));
        return false;
      }
      this.exactReceivedAmount = payable;
      this.exactReceivedCurrency = currency;
      this.exactPaymentBlocked = false;
      return true;
    }

    this.clearExactReceivedAmount();
    this.exactPaymentBlocked = false;
    this.receivedAmount = payable;
    return true;
  }

  private isExactReceivedAmountCompatible(invoice?: InvoiceDetailResponse): boolean {
    if (!this.exactReceivedAmount || !this.exactReceivedCurrency) return false;
    const invoiceCurrency = invoice?.currencyCode?.trim().toUpperCase();
    if (invoiceCurrency && invoiceCurrency !== this.exactReceivedCurrency) return false;
    const currencyScale = this.currencySvc.decimals();
    if (!(this.currencySvc.currency === this.exactReceivedCurrency
      && this.currencySvc.isSupported(this.exactReceivedCurrency)
      && currencyScale != null
      && this.exactReceivedAmount.scale <= currencyScale)) return false;
    const currentPayable = this.asDecimal(this.paymentBalance(invoice));
    return currentPayable?.equals(this.exactReceivedAmount) ?? false;
  }

  private clearExactReceivedAmount(): void {
    this.exactReceivedAmount = null;
    this.exactReceivedCurrency = null;
  }

  private hasExactPaymentError(invoice?: InvoiceDetailResponse): boolean {
    return this.mode() === 'FULL' && (
      this.exactPaymentBlocked
      || (!!this.exactReceivedAmount && !this.isExactReceivedAmountCompatible(invoice))
    );
  }

  private subtractRemise(total: number | MoneyDecimal | null): number | MoneyDecimal | null {
    if (total == null) return null;
    if (total instanceof MoneyDecimal) {
      const net = total.subtract(MoneyDecimal.fromNumber(this.remise()));
      return net.isNegative() ? MoneyDecimal.ZERO : net;
    }
    return Math.max(0, total - this.remise());
  }

  private asDecimal(value: number | string | MoneyDecimal | null | undefined): MoneyDecimal | null {
    if (value == null) return null;
    if (value instanceof MoneyDecimal) return value;
    try {
      return typeof value === 'number' ? MoneyDecimal.fromNumber(value) : MoneyDecimal.fromString(value);
    } catch {
      return null;
    }
  }

  private isPositiveAmount(value: number | string | MoneyDecimal | null): boolean {
    if (value == null) return false;
    if (value instanceof MoneyDecimal) return value.gt(MoneyDecimal.ZERO);
    if (typeof value === 'number') return Number.isFinite(value) && value > 0;
    const decimal = this.asDecimal(value);
    return decimal?.gt(MoneyDecimal.ZERO) ?? false;
  }

  private allowsTenderSurplus(): boolean {
    return this.paymentMode === 'ESPECES' || this.isTicketRestaurant();
  }

  hasStockIssues(): boolean {
    return this.lines().some((line) => !line.isService && this.stockIssue(line) !== null);
  }

  stockIssue(line: InvoiceLineDraft): string | null {
    return this.inventory.stockIssue(line, 'sale');
  }

  requiresReference(): boolean {
    return this.paymentMode === 'TICKET_RESTAURANT' || this.paymentMode === 'CHEQUE';
  }

  isTicketRestaurant(): boolean {
    return this.paymentMode === 'TICKET_RESTAURANT';
  }

  isPartiallyPaid(invoice: InvoiceDetailResponse): boolean {
    const status = String(invoice.statut || '').toUpperCase();
    return status.includes('PARTIEL') || (Number(invoice.montantPaye ?? 0) > 0 && Number(invoice.resteAPayer ?? 0) > 0);
  }

  isInvoicePaid(invoice: InvoiceDetailResponse): boolean {
    const status = String(invoice.statut || '').toUpperCase();
    return status === 'PAYEE';
  }

  canDownloadReceipt(invoice: InvoiceDetailResponse): boolean {
    return isFinalPaidSale(invoice.type, invoice.statut);
  }

  paymentPercent(invoice: InvoiceDetailResponse): number {
    const total = Number(invoice.netAEncaisser ?? invoice.montantTTC ?? 0);
    if (total <= 0) return 0;
    const paid = Number(invoice.montantPaye ?? 0);
    return Math.round((paid / total) * 100);
  }

  invoiceStatusLabel(invoice: InvoiceDetailResponse): string {
    if (this.isInvoicePaid(invoice)) return this.translate.instant('invoices.sale_page.paid_badge');
    if (this.isPartiallyPaid(invoice)) return this.translate.instant('invoices.sale_page.partial_badge');
    return this.translate.instant('invoices.sale_page.not_paid_badge');
  }

  private buildCreateRequest(): InvoiceCreateRequest {
    return this.domainService.createBillingRequest(
      this.lines(),
      this.invoiceDate || this.today(),
      this.selectedCustomer() ?? undefined,
    );
  }

  private buildPaymentRequest(invoice?: InvoiceDetailResponse): InvoicePaymentRequest {
    const amount = this.amountSentToBackend(invoice);
    if (amount == null) throw new Error(this.translate.instant('invoices.sale_page.err_payment_response_incomplete'));
    return {
      modePaiement: this.paymentMode,
      montant: amount,
      reference: this.paymentReference.trim() || this.ticketIdentifiers.trim() || undefined,
    };
  }

  private extractError(error: unknown, stage?: PaymentFailureStage): string {
    const exactPaymentError = this.translate.instant('invoices.sale_page.err_exact_payment_incompatible');
    if (error instanceof Error && error.message === exactPaymentError) return exactPaymentError;

    let kind: RequestErrorKind = 'unknown';
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) kind = 'network';
      else if (error.status >= 400 && error.status < 500) kind = 'business';
      else if (error.status >= 500) kind = 'server';
    }

    const messageKey = stage
      ? `invoices.sale_page.err_${stage}_${kind}`
      : `invoices.sale_page.err_request_${kind}`;
    return this.translate.instant(messageKey);
  }

  private hasInvalidCustomerSelection(): boolean {
    const customer = this.selectedCustomer();
    return !!customer && (typeof customer.id !== 'number'
      || !Number.isSafeInteger(customer.id)
      || customer.id <= 0);
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  roundMoney(value: number): number {
    const scale = this.currencySvc.decimals();
    return scale == null ? value : Number(Number(value || 0).toFixed(scale));
  }
}
