import { ChangeDetectorRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { NEVER, of } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { AgentDailySessionRepository } from '../../pos-management/data/agent-daily-session.repository';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceIntentFactory } from '../services/invoice-intent.factory';
import { InvoiceDetailResponse } from '../models/invoice.model';
import { SalesInvoiceDetailPage } from './sales-invoice-detail.page';
import { ToastService } from '../../../core/services/toast.service';
import { MoneyDecimal } from '../../../core/utils/money-decimal';

const SALE: InvoiceDetailResponse = {
  id: 'inv-1',
  numeroFacture: 'V-001',
  type: 'VENTE',
  statut: 'VALIDEE',
  montantTTC: 1000,
  montantPaye: 0,
  resteAPayer: 1000,
};

const SALE_PAID: InvoiceDetailResponse = {
  ...SALE,
  statut: 'PARTIELLEMENT_PAYEE',
  montantPaye: 400,
  resteAPayer: 600,
  historiquePaiements: [{ id: 'pay-1', modePaiement: 'ESPECES', montant: 400 }],
};

function createPage(invoice: InvoiceDetailResponse, role: 'ADMIN' | 'AGENT' = 'ADMIN', currentSession: { id: string; status: string } | null = null) {
  const repository = jasmine.createSpyObj<InvoiceRepository>('InvoiceRepository', ['cancel', 'validate']);
  repository.cancel.and.returnValue(of({ ...invoice, statut: 'ANNULEE' }));
  repository.validate.and.returnValue(of({ ...invoice, statut: 'VALIDEE', sessionId: currentSession?.id }));

  const intentFactory = jasmine.createSpyObj<InvoiceIntentFactory>('InvoiceIntentFactory', ['cancelInvoice']);
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info', 'dismiss']);

  TestBed.configureTestingModule({
    providers: [
      { provide: InvoiceRepository, useValue: repository },
      { provide: AuthSessionService, useValue: { role: () => role } },
      { provide: AgentDailySessionRepository, useValue: { getCurrentSession: () => of(currentSession) } },
      { provide: InvoiceIntentFactory, useValue: intentFactory },
      { provide: ToastService, useValue: toast },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: () => null } } },
      },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: of(null),
          instant: (key: string, params?: Record<string, string>) =>
            params ? `${key}` : key,
        },
      },
      { provide: CurrencyService, useValue: { format: (v?: number | string | MoneyDecimal | null) => v == null ? '—' : v instanceof MoneyDecimal ? v.toString() : String(v) } },
      { provide: ChangeDetectorRef, useValue: { markForCheck: () => undefined } },
    ],
  });

  const page = TestBed.runInInjectionContext(() => new SalesInvoiceDetailPage());
  page.invoice.set(invoice);
  return { page, repository, intentFactory, toast };
}

describe('SalesInvoiceDetailPage (C16 + S3)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('n autorise pas l annulation d une facture ANNULEE', () => {
    const { page } = createPage({ ...SALE, statut: 'ANNULEE' });
    expect(page.canCancel(page.invoice()!)).toBe(false);
  });

  it('autorise l annulation d une vente VALIDEE', () => {
    const { page } = createPage(SALE);
    expect(page.canCancel(page.invoice()!)).toBe(true);
  });

  it('sans paiement : confirmation simple puis annulation directe', () => {
    const { page, repository } = createPage(SALE);

    expect(page.cancelMessage()).toBe('invoices.detail_page.cancel_message');
    expect(page.cancelTitle()).toBe('invoices.detail_page.cancel_title');
    expect(page.cancelConfirmLabel()).toBe('invoices.detail_page.cancel_confirm');

    page.promptCancel(page.invoice()!);
    page.confirmCancel();

    expect(repository.cancel).toHaveBeenCalledWith('inv-1');
  });

  it('avec paiements : premier pas d avertissement sans appel API', () => {
    const { page, repository } = createPage(SALE_PAID);

    page.promptCancel(page.invoice()!);
    page.confirmCancel();

    expect(page.cancelStep()).toBe(2);
    expect(page.cancelMessage()).toBe('invoices.detail_page.cancel_message_paid_confirm');
    expect(page.cancelConfirmLabel()).toBe('invoices.detail_page.cancel_confirm');
    expect(repository.cancel).not.toHaveBeenCalled();

    page.confirmCancel();
    expect(repository.cancel).toHaveBeenCalledWith('inv-1');
  });

  it('avec paiements : le premier message mentionne la consequence (suppression historique)', () => {
    const { page } = createPage(SALE_PAID);

    page.promptCancel(page.invoice()!);
    expect(page.cancelMessage()).toBe('invoices.detail_page.cancel_message_paid');
    expect(page.cancelConfirmLabel()).toBe('invoices.detail_page.cancel_continue');
  });

  it('fermer la modale remet l annulation a l etape initiale', () => {
    const { page, repository } = createPage(SALE_PAID);

    page.promptCancel(page.invoice()!);
    page.confirmCancel();
    page.dismissCancel();

    expect(page.cancelStep()).toBe(1);
    expect(page.showCancelModal()).toBe(false);
    expect(repository.cancel).not.toHaveBeenCalled();
  });

  it('un paiement encaisse sans historique est aussi traite comme facture payee', () => {
    const { page } = createPage({ ...SALE, statut: 'VALIDEE', montantPaye: 1000, resteAPayer: 0 });

    page.promptCancel(page.invoice()!);
    expect(page.cancelMessage()).toBe('invoices.detail_page.cancel_message_paid');
  });

  it('keeps the sales lines available on a partially paid invoice', () => {
    const lines: InvoiceDetailResponse['lignes'] = [{
      produitId: 'product-1',
      nomProduit: 'Produit partiellement payé',
      quantite: 2,
      unite: 'PIECE',
      prixUnitaire: 50,
      totalTTC: 100,
    }];
    const { page } = createPage({ ...SALE_PAID, lignes: lines });

    expect(page.invoice()?.lignes).toEqual(lines);
    expect(page.allExpanded(page.invoice()!)).toBeFalse();
  });

  it('exposes historical cost, profit, and margin in financial summary for new invoice', () => {
    const { page } = createPage({
      ...SALE,
      montantHT: 1000,
      totalCostHT: 750,
      profitHT: 250,
      margePct: 25.0,
    });

    const summary = page.financialSummary();
    expect(summary).not.toBeNull();
    expect(summary?.costHT).toBe(750);
    expect(summary?.profitHT).toBe(250);
    expect(summary?.marginPct).toBe(25.0);
  });

  it('leaves cost and margin undefined for legacy invoice without historical snapshot', () => {
    const { page } = createPage({
      ...SALE,
      montantHT: 1000,
      totalCostHT: undefined,
      profitHT: undefined,
      margePct: undefined,
    });

    const summary = page.financialSummary();
    expect(summary).not.toBeNull();
    expect(summary?.costHT).toBeUndefined();
    expect(summary?.profitHT).toBeUndefined();
    expect(summary?.marginPct).toBeUndefined();
  });

  it('formats exact decimal text from invoice responses and keeps missing amount separate from zero', () => {
    const { page } = createPage(SALE);

    expect(page.money('10.001')).toBe('10.001');
    expect(page.money(10.001)).toBe('10.001');
    expect(page.money(0)).toBe('0');
    expect(page.money(null)).toBe('—');
  });

  it('uses backend totals and tax treatment groups without recomputing summary amounts', () => {
    const { page } = createPage({
      ...SALE,
      montantHT: 100,
      tva: 19,
      montantTTC: 119,
      taxSummary: [
        { taxCode: 'TVA_19', taxName: 'TVA standard', taxRate: 0.19, taxableBase: 50, taxAmount: 9.5, lineCount: 2, taxTreatment: 'TAXABLE' },
        { taxCode: 'EXO_0', taxName: 'Exonération', taxRate: 0, taxableBase: 25, taxAmount: 0, lineCount: 1, taxTreatment: 'EXEMPT' },
        { taxCode: 'NA_0', taxName: 'Non applicable', taxRate: 0, taxableBase: 25, taxAmount: 0, lineCount: 3, taxTreatment: 'NOT_APPLICABLE' },
      ],
    });

    const summary = page.financialSummary();
    expect(summary?.totalHT).toBe(100);
    expect(summary?.vatAmount).toBe(19);
    expect(summary?.totalTTC).toBe(119);
    expect(summary?.taxSummary?.map((group) => group.taxTreatment))
      .toEqual(['TAXABLE', 'EXEMPT', 'NOT_APPLICABLE']);
    expect(summary?.grossHT).toBeUndefined();
    expect(summary?.netHT).toBeUndefined();
  });

  it('labels line tax treatment from the backend and leaves missing treatment unknown', () => {
    const { page } = createPage(SALE);
    expect(page.taxTreatmentLabel('EXEMPT')).toBe('financial_breakdown.treatment.exempt');
    expect(page.taxTreatmentLabel('NOT_APPLICABLE')).toBe('financial_breakdown.treatment.not_applicable');
    expect(page.taxTreatmentLabel(undefined)).toBe('financial_breakdown.treatment.unknown');
  });

  it('localizes known line tax names by backend tax code and preserves custom names', () => {
    const { page } = createPage(SALE);
    expect(page.lineTaxNameLabel('TVA Normale 19%', 'TVA_19')).toBe('financial_breakdown.tax_codes.TVA_19');
    expect(page.lineTaxNameLabel('Exonéré 0%', 'EXO_0')).toBe('financial_breakdown.tax_codes.EXO_0');
    expect(page.lineTaxNameLabel('Legacy custom name', 'CUSTOM_0')).toBe('Legacy custom name');
  });

  it('allows Admin direct payment of a pending sale', () => {
    const { page } = createPage({ ...SALE, statut: 'EN_ATTENTE' });
    expect(page.canPay(page.invoice()!)).toBeTrue();
  });

  it('requires an open session before an Agent can validate a pending sale', () => {
    const { page } = createPage({ ...SALE, statut: 'EN_ATTENTE' }, 'AGENT');
    expect(page.canValidate(page.invoice()!)).toBeFalse();
    expect(page.canPay(page.invoice()!)).toBeFalse();
    expect(page.actionMessageKey(page.invoice()!)).toBe('invoices.detail_page.session_required');
  });

  it('Agent validates first and can then pay only inside the same open session', () => {
    const session = { id: 'session-1', status: 'OPEN' };
    const { page, repository, toast } = createPage({ ...SALE, statut: 'EN_ATTENTE' }, 'AGENT', session);
    page.currentSession.set(session);
    expect(page.canValidate(page.invoice()!)).toBeTrue();
    expect(page.canPay(page.invoice()!)).toBeFalse();

    page.validatePendingInvoice(page.invoice()!);
    expect(repository.validate).toHaveBeenCalledWith('inv-1');
    expect(page.canPay(page.invoice()!)).toBeTrue();
    expect(toast.success).toHaveBeenCalledOnceWith('invoices.detail_page.validate_action_success');
  });

  it('blocks Agent payment after the linked session is closed or changed', () => {
    const { page } = createPage({ ...SALE, sessionId: 'session-old' }, 'AGENT', null);
    expect(page.canPay(page.invoice()!)).toBeFalse();
    expect(page.paymentMessageKey(page.invoice()!)).toBe('invoices.detail_page.session_closed');
  });
});

describe('SalesInvoiceDetailPage rendered sales lines', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renders the backend lines for a partially paid sale', () => {
    const line = {
      produitId: 'product-1',
      nomProduit: 'Produit partiellement payé',
      quantite: 2,
      unite: 'PIECE',
      prixUnitaire: 50,
      totalTTC: 100,
      coutTotalHT: null as unknown as number,
      profitHT: null as unknown as number,
      margePct: null as unknown as number,
    };
    const invoice = { ...SALE_PAID, lignes: [line] };
    const repository = jasmine.createSpyObj<InvoiceRepository>('InvoiceRepository', ['getById']);
    repository.getById.and.returnValue(of(invoice));

    TestBed.configureTestingModule({
      imports: [SalesInvoiceDetailPage],
      providers: [
        { provide: InvoiceRepository, useValue: repository },
        { provide: AuthSessionService, useValue: { role: () => 'ADMIN' } },
        { provide: AgentDailySessionRepository, useValue: { getCurrentSession: () => of(null) } },
        { provide: InvoiceIntentFactory, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'inv-1' } } } },
        {
          provide: TranslateService,
          useValue: {
            currentLang: 'fr',
            onLangChange: NEVER,
            onTranslationChange: NEVER,
            onFallbackLangChange: NEVER,
            get: (key: string) => of(key),
            instant: (key: string) => key,
            getCurrentLang: () => 'fr',
            getFallbackLang: () => 'en',
            },
        },
        {
          provide: CurrencyService,
          useValue: {
            format: (value?: number) => String(value ?? 0),
            formatInCurrency: (value?: number) => String(value ?? 0),
            decimals: () => 3,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(SalesInvoiceDetailPage);
    fixture.detectChanges();
    fixture.componentInstance.toggleLineDetails(0);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.sales-table')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Produit partiellement payé');
    expect(fixture.nativeElement.textContent).toContain('financial_breakdown.amount_unavailable');
  });
});
