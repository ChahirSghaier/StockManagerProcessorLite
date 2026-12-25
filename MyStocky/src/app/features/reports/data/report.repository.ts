import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import {
  AuditExportCriteria,
  ProductsExportCriteria,
  ReportDomain,
  ReportExportFormat,
  ReportPreviewCriteria,
  ReportPreviewResponse,
  SalesExportCriteria,
} from '../models/report.model';

const DOMAIN_ENDPOINTS: Record<ReportDomain, string> = {
  sales: '/export/factures',
  finance: '/export/finance',
  purchases: '/export/purchases',
  products: '/export/produits',
  inventory: '/export/inventory',
  sessions: '/export/sessions',
  audit: '/export/audits',
};

@Injectable({ providedIn: 'root' })
export class ReportRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getPreview(criteria?: ReportPreviewCriteria): Observable<ReportPreviewResponse> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(criteria ?? {})) {
      if (value === undefined || value === null || value === '') continue;
      params = params.set(key, String(value));
    }
    return this.http.get<ReportPreviewResponse>(this.api.url('/reports/preview'), { params });
  }

  downloadReport(domain: ReportDomain, criteria: Record<string, unknown>, format: ReportExportFormat = 'PDF'): Observable<Blob> {
    const endpoint = DOMAIN_ENDPOINTS[domain];
    return this.http.post(this.api.url(`${endpoint}?format=${format}`), criteria, {
      responseType: 'blob',
    });
  }

  downloadSalesPdf(criteria: SalesExportCriteria): Observable<Blob> {
    return this.downloadReport('sales', criteria as Record<string, unknown>, 'PDF');
  }

  downloadProductsPdf(criteria: ProductsExportCriteria): Observable<Blob> {
    return this.downloadReport('products', criteria as Record<string, unknown>, 'PDF');
  }

  downloadAuditPdf(criteria: AuditExportCriteria): Observable<Blob> {
    return this.downloadReport('audit', criteria as Record<string, unknown>, 'PDF');
  }
}
