import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalLinkService } from '../../../core/kernel/causal-link.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { InvoiceCreateRequest, InvoicePaymentRequest, InvoiceReturnRequest } from '../models/invoice.model';

export interface InvoiceIntentCommand {
  readonly kind: 'SALE' | 'PAYMENT' | 'RETURN' | 'RETURN_CANCELLATION' | 'DRAFT_SAVE' | 'INVOICE_CANCELLATION';
  readonly correlationId: string;
  readonly source: 'SALES_INVOICE' | 'QUICK_SALE' | 'INVOICE_RETURN';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class InvoiceIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  sale(request: InvoiceCreateRequest, payment: InvoicePaymentRequest, source: 'SALES_INVOICE' | 'QUICK_SALE' = 'SALES_INVOICE'): void {
    const correlationId = `sale:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('SALE', correlationId);
    this.emit({
      kind: 'SALE',
      correlationId,
      source,
      resourceKey: `invoice:sale`,
      payload: {
        invoiceCreateRequest: request,
        paymentRequest: payment,
        userId: this.userId,
        event: 'sale_completed',
      },
    });
  }

  return(invoiceId: string, returnRequest: InvoiceReturnRequest): void {
    const correlationId = `return:${invoiceId}:${Date.now()}`;
    this.causalLink.record('RETURN', correlationId);
    this.emit({
      kind: 'RETURN',
      correlationId,
      source: 'INVOICE_RETURN',
      resourceKey: `invoice:return:${invoiceId}`,
      payload: {
        invoiceId,
        returnRequest,
        userId: this.userId,
        event: 'return_registered',
      },
    });
  }

  returnCancellation(invoiceId: string, returnId: string, reason?: string): void {
    const correlationId = `return:cancel:${invoiceId}:${returnId}:${Date.now()}`;
    this.emit({
      kind: 'RETURN_CANCELLATION',
      correlationId,
      source: 'INVOICE_RETURN',
      resourceKey: `invoice:return:${invoiceId}:${returnId}`,
      payload: {
        invoiceId,
        returnId,
        reason: reason ?? 'Cancelled by user',
        userId: this.userId,
        event: 'return_cancelled',
      },
    });
  }

  payment(invoiceId: string, payment: InvoicePaymentRequest): void {
    const correlationId = `payment:${invoiceId}:${Date.now()}`;
    this.causalLink.record('PAYMENT', correlationId);
    this.emit({
      kind: 'PAYMENT',
      correlationId,
      source: 'SALES_INVOICE',
      resourceKey: `invoice:payment:${invoiceId}`,
      payload: {
        invoiceId,
        paymentRequest: payment,
        userId: this.userId,
        event: 'payment_recorded',
      },
    });
  }

  draftSave(request: InvoiceCreateRequest, draftId?: string): void {
    const correlationId = `draft:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.emit({
      kind: 'DRAFT_SAVE',
      correlationId,
      source: 'SALES_INVOICE',
      resourceKey: `invoice:draft:${draftId ?? 'new'}`,
      payload: {
        draftId,
        invoiceCreateRequest: request,
        userId: this.userId,
        event: 'draft_saved',
      },
    });
  }

  cancelInvoice(invoiceId: string, reason?: string): void {
    const correlationId = `invoice:cancel:${invoiceId}:${Date.now()}`;
    this.causalLink.record('INVOICE_CANCELLATION', correlationId);
    this.emit({
      kind: 'INVOICE_CANCELLATION',
      correlationId,
      source: 'SALES_INVOICE',
      resourceKey: `invoice:cancel:${invoiceId}`,
      payload: { invoiceId, reason: reason ?? 'Cancelled by user', userId: this.userId, event: 'invoice_cancelled' },
    });
  }

  private emit(cmd: InvoiceIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[InvoiceIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
