import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Observable } from 'rxjs';
import { TranslationService } from '../../../core/services/translation.service';
import { InvoiceRepository } from '../data/invoice.repository';

export interface InvoicePdfPreviewResource {
  objectUrl: string;
  resourceUrl: SafeResourceUrl;
}

@Injectable({ providedIn: 'root' })
export class InvoiceDocumentService {
  private readonly document = inject(DOCUMENT);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly invoices = inject(InvoiceRepository);
  private readonly translation = inject(TranslationService);

  exportA4(invoiceId: string, notes?: string): Observable<Blob> {
    return this.invoices.exportReceipt(invoiceId, {
      includeQr: true,
      notes,
      language: this.translation.getCurrentLanguage(),
    });
  }

  exportThermalPdf(invoiceId: string, paperWidthMm: 58 | 80): Observable<Blob> {
    return this.invoices.exportThermalReceiptPdf(invoiceId, {
      language: this.translation.getCurrentLanguage(),
      paperWidthMm,
    });
  }

  exportEscPos(invoiceId: string, paperWidthMm: 58 | 80): Observable<Blob> {
    return this.invoices.exportThermalReceiptEscPos(invoiceId, {
      language: this.translation.getCurrentLanguage(),
      paperWidthMm,
    });
  }

  createPdfPreview(blob: Blob): InvoicePdfPreviewResource {
    const objectUrl = URL.createObjectURL(blob);
    return {
      objectUrl,
      resourceUrl: this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl),
    };
  }

  releasePdfPreview(objectUrl: string | null): void {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }

  download(blob: Blob, filename: string): void {
    const objectUrl = URL.createObjectURL(blob);
    const link = this.document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
  }

  printPdf(blob: Blob): Promise<void> {
    const objectUrl = URL.createObjectURL(blob);
    const frame = this.document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.title = 'Invoice PDF print document';
    frame.style.position = 'fixed';
    frame.style.width = '1px';
    frame.style.height = '1px';
    frame.style.opacity = '0';
    frame.style.pointerEvents = 'none';

    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(loadTimeout);
        frame.remove();
        URL.revokeObjectURL(objectUrl);
      };
      const loadTimeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('PDF document did not load for printing.'));
      }, 30_000);

      frame.onload = () => {
        if (settled) return;
        settled = true;
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
          resolve();
          setTimeout(cleanup, 60_000);
        } catch (error) {
          cleanup();
          reject(error);
        }
      };
      frame.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('PDF document failed to load for printing.'));
      };
      frame.src = objectUrl;
      this.document.body.appendChild(frame);
    });
  }
}
