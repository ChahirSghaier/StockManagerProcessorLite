import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import {
  AuditExportCriteria,
  ProductsExportCriteria,
  ReportPreviewCriteria,
  ReportPreviewResponse,
  SalesExportCriteria,
} from '../models/report.model';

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

  downloadSalesPdf(criteria: SalesExportCriteria): Observable<Blob> {
    return this.http.post(this.api.url('/export/factures?format=PDF'), criteria, {
      responseType: 'blob',
    });
  }

  downloadProductsPdf(criteria: ProductsExportCriteria): Observable<Blob> {
    return this.http.post(this.api.url('/export/produits?format=PDF'), criteria, {
      responseType: 'blob',
    });
  }

  downloadAuditPdf(criteria: AuditExportCriteria): Observable<Blob> {
    return this.http.post(this.api.url('/export/audits?format=PDF'), criteria, {
      responseType: 'blob',
    });
  }
}
