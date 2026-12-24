import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of, switchMap } from 'rxjs';
import { InvoiceRepository } from '../../../features/invoices/data/invoice.repository';
import type { InvoiceDetailResponse } from '../../../features/invoices/models/invoice.model';
import { TranslationService } from '../translation.service';
import { ThermalPrinterConfig, ThermalPrintResult } from './thermal-printer.model';

const PRINTER_BACKEND_UNAVAILABLE = 'Direct thermal printing is available only in the SMP Lite desktop app.';

@Injectable({ providedIn: 'root' })
export class ThermalPrinterService {
  private readonly invoices = inject(InvoiceRepository);
  private readonly translation = inject(TranslationService);

  printTicket(invoiceId: string, config: ThermalPrinterConfig): Observable<ThermalPrintResult> {
    if (!this.validConfig(config)) return of(this.failure('Printer host and port are required.'));
    return this.invoices.exportThermalReceiptEscPos(invoiceId, {
      language: this.translation.getCurrentLanguage(),
      paperWidthMm: config.paperWidthMm === 58 ? 58 : 80,
    }).pipe(
      switchMap((blob) => from(blob.arrayBuffer())),
      switchMap((buffer) => this.printEscPosTicket(new Uint8Array(buffer), config)),
      catchError((error: unknown) => of(this.failure(this.errorMessage(error)))),
    );
  }

  printDirectTicket(invoiceData: InvoiceDetailResponse, config: ThermalPrinterConfig): Observable<ThermalPrintResult> {
    if (!invoiceData.id) return of(this.failure('Invoice identifier is missing.'));
    return this.printTicket(invoiceData.id, config);
  }

  printEscPosTicket(bytes: Uint8Array, config: ThermalPrinterConfig): Observable<ThermalPrintResult> {
    const bridge = window.electronAPI?.printEscPosTicket;
    if (!bridge) return of(this.failure(PRINTER_BACKEND_UNAVAILABLE));
    if (!this.validConfig(config) || !bytes.length) return of(this.failure('Printer host, port and ticket are required.'));

    return from(bridge({
      host: config.host.trim(),
      port: Number(config.port),
      timeout: Number(config.timeout),
      copies: Math.max(1, Math.min(5, Number(config.copies) || 1)),
      base64: this.toBase64(bytes),
    })).pipe(
      map((result) => result.success
        ? { success: true, message: 'Ticket sent to printer.' }
        : this.failure(result.error || 'Printer is unavailable.')),
      catchError((error: unknown) => of(this.failure(this.errorMessage(error)))),
    );
  }

  testPrinter(config: ThermalPrinterConfig): Observable<boolean> {
    const bridge = window.electronAPI?.testThermalPrinter;
    if (!bridge || !this.validConfig(config)) return of(false);
    return from(bridge({ host: config.host.trim(), port: Number(config.port), timeout: Number(config.timeout) }))
      .pipe(map((result) => result.online), catchError(() => of(false)));
  }

  getPrinterStatus(config: ThermalPrinterConfig): Observable<{ online: boolean; paper: 'ok' | 'low' | 'empty'; error?: string }> {
    return this.testPrinter(config).pipe(map((online) => ({
      online,
      paper: 'ok' as const,
      ...(!online ? { error: PRINTER_BACKEND_UNAVAILABLE } : {}),
    })));
  }

  private validConfig(config: ThermalPrinterConfig): boolean {
    return !!config.host?.trim() && Number.isInteger(Number(config.port))
      && Number(config.port) >= 1 && Number(config.port) <= 65535;
  }

  private toBase64(bytes: Uint8Array): string {
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return btoa(binary);
  }

  private failure(error: string): ThermalPrintResult {
    return { message: 'Print unavailable', success: false, error };
  }

  private errorMessage(error: unknown): string {
    if (error instanceof Error && error.message) return error.message;
    return 'Thermal ticket could not be generated or sent.';
  }
}
