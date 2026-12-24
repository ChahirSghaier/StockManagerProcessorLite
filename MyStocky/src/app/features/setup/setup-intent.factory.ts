import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../core/kernel/intent-kernel.service';

export interface SetupIntentCommand {
  readonly kind: 'SYSTEM_INIT' | 'COMPANY_INIT' | 'MODULE_INIT';
  readonly correlationId: string;
  readonly source: 'SETUP_WIZARD' | 'SETUP_EDIT';
  readonly resourceKey: 'system:bootstrap';
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class SetupIntentFactory {

  private readonly kernel = inject(IntentKernelService);

  systemInit(): void {
    this.emit({
      kind: 'SYSTEM_INIT',
      correlationId: 'bootstrap:system-init:' + Date.now(),
      source: 'SETUP_WIZARD',
      resourceKey: 'system:bootstrap',
      payload: { event: 'system_bootstrap' },
    });
  }

  companyInit(data: {
    companyName: string;
    storeName?: string;
    address?: string;
    phone?: string;
    country?: string;
    currency?: string;
    language?: string;
    vatRate?: number;
  }): void {
    this.emit({
      kind: 'COMPANY_INIT',
      correlationId: 'bootstrap:company:' + Date.now(),
      source: 'SETUP_WIZARD',
      resourceKey: 'system:bootstrap',
      payload: { ...data, event: 'company_setup' },
    });
  }

  adminInit(data: {
    username: string;
    fullName?: string;
    email?: string;
    preferredLanguage?: string;
  }): void {
    this.emit({
      kind: 'COMPANY_INIT',
      correlationId: 'bootstrap:admin:' + data.username,
      source: 'SETUP_WIZARD',
      resourceKey: 'system:bootstrap',
      payload: { ...data, event: 'admin_created' },
    });
  }

  locationInit(data: { locationType: string; customLabel?: string }): void {
    this.emit({
      kind: 'COMPANY_INIT',
      correlationId: 'bootstrap:location:' + data.locationType,
      source: 'SETUP_WIZARD',
      resourceKey: 'system:bootstrap',
      payload: { ...data, event: 'location_created' },
    });
  }

  businessInit(data: {
    currency?: string;
    defaultTaxRate?: number;
    invoiceNumberingSeed?: string;
  }): void {
    this.emit({
      kind: 'COMPANY_INIT',
      correlationId: 'bootstrap:business:' + Date.now(),
      source: 'SETUP_WIZARD',
      resourceKey: 'system:bootstrap',
      payload: { ...data, event: 'business_configured' },
    });
  }

  operationsInit(data: {
    invoiceReminderDelayDays?: number;
    paymentGracePeriodDays?: number;
    stockAlertThreshold?: number;
    offlineFirst?: boolean;
    multiLocation?: boolean;
  }): void {
    this.emit({
      kind: 'MODULE_INIT',
      correlationId: 'bootstrap:operations:' + Date.now(),
      source: 'SETUP_WIZARD',
      resourceKey: 'system:bootstrap',
      payload: { ...data, event: 'operations_configured' },
    });
  }

  printerInit(data: {
    defaultPrinter?: string;
    receiptFormat?: string;
    paperSize?: string;
  }): void {
    this.emit({
      kind: 'MODULE_INIT',
      correlationId: 'bootstrap:printer:' + Date.now(),
      source: 'SETUP_WIZARD',
      resourceKey: 'system:bootstrap',
      payload: { ...data, event: 'printer_configured' },
    });
  }

  finalize(): void {
    this.emit({
      kind: 'SYSTEM_INIT',
      correlationId: 'bootstrap:finalize:' + Date.now(),
      source: 'SETUP_WIZARD',
      resourceKey: 'system:bootstrap',
      payload: { event: 'system_ready' },
    });
  }

  private emit(cmd: SetupIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[SetupIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
