import { Injectable, inject } from '@angular/core';
import { InvoiceRepository } from '../../features/invoices/data/invoice.repository';
import { ThermalPrinterService } from './thermal-printer/thermal-printer.service';
import { ThermalPrinterConfigService } from './thermal-printer/thermal-printer-config.service';
import { ToastService } from './toast.service';
import { TranslateService } from '@ngx-translate/core';
import { InvoiceDetailResponse } from '../../features/invoices/models/invoice.model';

@Injectable({ providedIn: 'root' })
export class ReceiptActionService {
  private readonly repository = inject(InvoiceRepository);
  private readonly printerService = inject(ThermalPrinterService);
  private readonly printerConfig = inject(ThermalPrinterConfigService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  get isPrinterConfigured(): boolean {
    const config = this.printerConfig.getConfig();
    return !!config.host && config.host.trim() !== '';
  }

  downloadPdf(invoiceId: string): void {
    this.downloadBlob(invoiceId);
  }

  printThermal(invoiceId: string): void {
    if (!this.isPrinterConfigured) {
      this.toast.warning(this.translate.instant('receipt.toast.printer_not_configured'));
      return;
    }
    const config = this.printerConfig.getConfig();
    this.printerService.printTicket(invoiceId, config).subscribe({
      next: (result) => {
        if (result.success) {
          this.toast.success(this.translate.instant('receipt.toast.print_success'));
        } else {
          this.toast.error(result.error || this.translate.instant('receipt.toast.print_failed'));
        }
      },
      error: () => {
        this.toast.error(this.translate.instant('receipt.toast.print_failed'));
      },
    });
  }

  tryAutoPrint(invoiceId: string): void {
    if (this.isPrinterConfigured) {
      this.printThermal(invoiceId);
    }
  }

  private downloadBlob(invoiceId: string): void {
    this.repository.exportReceipt(invoiceId, this.translate.instant('invoices.sale_page.pdf_receipt_desc')).subscribe({
      next: (blob) => {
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
}
