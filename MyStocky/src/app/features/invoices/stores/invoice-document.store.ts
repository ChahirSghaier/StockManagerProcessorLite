import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { InvoiceDocumentService, InvoicePdfPreviewResource } from '../services/invoice-document.service';

@Injectable({ providedIn: 'root' })
export class InvoiceDocumentStore {
  private readonly documents = inject(InvoiceDocumentService);

  exportA4(invoiceId: string, notes?: string): Observable<Blob> {
    return this.documents.exportA4(invoiceId, notes);
  }

  exportThermalPdf(invoiceId: string, paperWidthMm: 58 | 80): Observable<Blob> {
    return this.documents.exportThermalPdf(invoiceId, paperWidthMm);
  }

  exportEscPos(invoiceId: string, paperWidthMm: 58 | 80): Observable<Blob> {
    return this.documents.exportEscPos(invoiceId, paperWidthMm);
  }

  createPdfPreview(blob: Blob): InvoicePdfPreviewResource {
    return this.documents.createPdfPreview(blob);
  }

  releasePdfPreview(objectUrl: string | null): void {
    this.documents.releasePdfPreview(objectUrl);
  }

  download(blob: Blob, filename: string): void {
    this.documents.download(blob, filename);
  }

  printPdf(blob: Blob): Promise<void> {
    return this.documents.printPdf(blob);
  }
}
