import { PaymentStatus } from '../models/invoice.model';

/** Maps backend FactureStatus (French) to PaymentStatus (English) */
export function normalizePaymentStatus(statut?: string, backendPaymentStatus?: string): PaymentStatus {
  // If backend returns the canonical PaymentStatus (English), use it directly
  if (backendPaymentStatus) {
    const upper = backendPaymentStatus.toUpperCase();
    if (['UNPAID', 'PARTIALLY_PAID', 'PAID', 'CANCELLED', 'UNKNOWN'].includes(upper)) {
      return upper as PaymentStatus;
    }
  }
  // Fallback: map FactureStatus (French) to PaymentStatus
  switch ((statut || '').toUpperCase()) {
    case 'PAYEE':
      return 'PAID';
    case 'PARTIELLEMENT_PAYEE':
      return 'PARTIALLY_PAID';
    case 'VALIDEE':
    case 'EN_ATTENTE':
      return 'UNPAID';
    case 'ANNULEE':
      return 'CANCELLED';
    default:
      return 'UNPAID';
  }
}

export function getPaymentStatusTone(status: PaymentStatus): string {
  switch (status) {
    case 'PAID':
      return 'success';
    case 'PARTIALLY_PAID':
      return 'warning';
    case 'UNPAID':
      return 'danger';
    case 'CANCELLED':
      return 'danger';
    default:
      return 'primary';
  }
}

/** Business-invoice status badge tone (C16): label comes from `invoice_status` i18n, tone from the same business status. */
export function getInvoiceStatusTone(statut?: string): string {
  switch ((statut || '').toUpperCase()) {
    case 'EN_ATTENTE':
      return 'neutral';
    case 'VALIDEE':
      return 'primary';
    case 'PAYEE':
      return 'success';
    case 'PARTIELLEMENT_PAYEE':
      return 'warning';
    case 'ANNULEE':
      return 'danger';
    default:
      return 'neutral';
  }
}
