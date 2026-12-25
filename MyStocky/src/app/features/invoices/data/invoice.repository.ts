import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { TranslationService, SupportedLanguage } from '../../../core/services/translation.service';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import { InvoiceListQuery } from '../models/invoice-list-query.model';
import {
  InvoiceCreateRequest,
  InvoiceDetailResponse,
  InvoiceListSummary,
  InvoicePaymentRequest,
  InvoiceReturnRequest,
  InvoiceSummary,
  InvoiceType,
} from '../models/invoice.model';
import { normalizePaymentStatus } from '../utils/payment-status.util';

export type InvoicePage = PagedResponse<InvoiceSummary> & { summary?: InvoiceListSummary };
type InvoiceBackendPage = PagedResponse<InvoiceDetailResponse> & { summary?: InvoiceListSummary };

export interface ReceiptExportOptions {
  includeQr?: boolean;
  notes?: string;
  language: SupportedLanguage;
}

export interface ThermalReceiptExportOptions {
  language: SupportedLanguage;
  paperWidthMm: 58 | 80;
}

export interface InvoiceListFilter {
  statut?: string;
  type?: string;
  nature?: string;
  source?: string;
  origin?: string;
  sessionId?: string;
  agentId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  customerId?: number | string;
  supplierId?: string;
}

@Injectable({ providedIn: 'root' })
export class InvoiceRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly translation = inject(TranslationService);

  list(page = 0, pageSize = 20, filter: InvoiceListFilter = {}): Observable<InvoicePage> {
    const params = this.toParams({ page, pageSize, ...filter });
    return this.http.get<InvoiceBackendPage>(this.api.url('/factures'), { params }).pipe(
      map((response) => ({
        ...response,
        content: (response.content ?? []).map((invoice) => this.toSummary(invoice)),
      })),
    );
  }

  listByQuery(query: InvoiceListQuery): Observable<InvoicePage> {
    const { status, ...rest } = query;
    const params = QueryParamsBuilder.from(query, {
      ...rest,
      ...(status ? { statut: status } : {}),
    });
    return this.http.get<InvoiceBackendPage>(this.api.url('/factures'), { params }).pipe(
      map((response) => ({
        ...response,
        content: (response.content ?? []).map((invoice) => this.toSummary(invoice)),
      })),
    );
  }

  private toParams(source: Record<string, string | number | undefined | null>): HttpParams {
    return Object.entries(source).reduce((params, [key, value]) => {
      if (value === undefined || value === null || value === '' || value === 'all') {
        return params;
      }
      return params.set(key, String(value));
    }, new HttpParams());
  }

  getById(invoiceId: string): Observable<InvoiceDetailResponse> {
    return this.http.get<InvoiceDetailResponse>(this.api.url(`/factures/${invoiceId}`));
  }

  create(request: InvoiceCreateRequest, idempotencyKey?: string): Observable<InvoiceDetailResponse> {
    let headers = new HttpHeaders();
    if (idempotencyKey) {
      headers = headers.set('Idempotency-Key', idempotencyKey);
    }
    return this.http.post<InvoiceDetailResponse>(this.api.url('/factures'), request, { headers });
  }

  update(invoiceId: string, request: InvoiceCreateRequest): Observable<InvoiceDetailResponse> {
    return this.http.put<InvoiceDetailResponse>(this.api.url(`/factures/${invoiceId}`), request);
  }

  cancel(invoiceId: string, motif?: string): Observable<InvoiceDetailResponse> {
    return this.http.patch<InvoiceDetailResponse>(this.api.url(`/factures/${invoiceId}/annulation`), { motif });
  }

  delete(invoiceId: string): Observable<void> {
    return this.http.delete<void>(this.api.url(`/factures/${invoiceId}`));
  }

  validate(invoiceId: string): Observable<InvoiceDetailResponse> {
    return this.http.patch<InvoiceDetailResponse>(this.api.url(`/factures/${invoiceId}/validation`), {});
  }

  applyGlobalDiscount(invoiceId: string, remiseGlobale: number): Observable<InvoiceDetailResponse> {
    return this.http.patch<InvoiceDetailResponse>(this.api.url(`/factures/${invoiceId}/remise-globale`), { remiseGlobale });
  }

  pay(invoiceId: string, request: InvoicePaymentRequest, idempotencyKey?: string): Observable<InvoiceDetailResponse> {
    let headers = new HttpHeaders();
    if (idempotencyKey) {
      headers = headers.set('Idempotency-Key', idempotencyKey);
    }
    return this.http.patch<InvoiceDetailResponse>(this.api.url(`/factures/${invoiceId}/paiement`), request, { headers });
  }

  registerReturn(invoiceId: string, request: InvoiceReturnRequest): Observable<InvoiceDetailResponse> {
    return this.http.post<InvoiceDetailResponse>(this.api.url(`/factures/${invoiceId}/retours`), request);
  }

  cancelReturn(invoiceId: string, returnId: string, motif?: string): Observable<InvoiceDetailResponse> {
    return this.http.patch<InvoiceDetailResponse>(this.api.url(`/factures/${invoiceId}/retours/${returnId}/annulation`), { motif });
  }

  exportReceipt(invoiceId: string): Observable<Blob>;
  exportReceipt(invoiceId: string, notes: string): Observable<Blob>;
  exportReceipt(invoiceId: string, options: ReceiptExportOptions): Observable<Blob>;
  exportReceipt(invoiceId: string, request: string | ReceiptExportOptions = ''): Observable<Blob> {
    const options = typeof request === 'string'
      ? { includeQr: true, notes: request, language: this.translation.getCurrentLanguage() }
      : request;
    const payload = {
      includeQr: options.includeQr ?? true,
      notes: options.notes ?? '',
      language: options.language,
    };
    return this.http.post(this.api.url(`/export/factures/${invoiceId}/receipt`), payload, { responseType: 'blob' });
  }

  exportThermalReceiptPdf(invoiceId: string, options: ThermalReceiptExportOptions): Observable<Blob> {
    return this.http.post(this.api.url(`/export/factures/${invoiceId}/receipt/thermal.pdf`), options, { responseType: 'blob' });
  }

  exportThermalReceiptEscPos(invoiceId: string, options: ThermalReceiptExportOptions): Observable<Blob> {
    return this.http.post(this.api.url(`/export/factures/${invoiceId}/receipt/thermal.escpos`), options, { responseType: 'blob' });
  }

  private toSummary(invoice: InvoiceDetailResponse): InvoiceSummary {
    const type = this.normalizeType(invoice.type);
    const activeReturns = (invoice.historiqueRetours ?? []).filter((item) => item.actif !== false);
    return {
      id: invoice.id,
      numeroFacture: invoice.numeroFacture,
      typeFacture: type,
      dateFacture: invoice.dateEmission || invoice.dateCreation,
      clientOrSupplier: this.partyLabel(invoice, type),
      totalTtc: invoice.montantTTC,
      remiseGlobale: invoice.remiseGlobale,
      netAEncaisser: invoice.netAEncaisser,
      montantPaye: invoice.montantPaye,
      resteAPayer: invoice.resteAPayer,
      paymentStatus: normalizePaymentStatus(invoice.statut, invoice.paymentStatus),
      rawStatus: invoice.statut,
      lignesCount: invoice.lignes?.length ?? 0,
      retoursActifsCount: activeReturns.length,
      retoursTotalTtc: activeReturns.reduce((sum, item) => sum + Number(item.montantTtcRetour ?? item.montantAvoir ?? 0), 0),
      stockImpacting: invoice.stockImpacting !== false && invoice.horsStock !== true,
      hasDocument: invoice.hasDocument,
      tvaApplicable: invoice.tvaApplicable,
      sessionId: invoice.sessionId ?? null,
      agentId: invoice.agentId ?? null,
      agentName: invoice.agentName ?? null,
      origin: invoice.origin ?? (invoice.sessionId ? 'SESSION' : 'OUT_OF_SESSION'),
      legacyUnassigned: Boolean(invoice.legacyUnassigned),
    };
  }

  private normalizeType(type?: string): InvoiceType {
    if (type === 'ACHAT') return 'ACHAT';
    return 'VENTE';
  }

  private partyLabel(invoice: InvoiceDetailResponse, type: InvoiceType): string {
    if (type === 'ACHAT') return invoice.fournisseur || 'Fournisseur';
    return invoice.acheteur?.nom || 'Counter client';
  }


}
