import { getInvoiceStatusTone, normalizePaymentStatus } from './payment-status.util';

describe('getInvoiceStatusTone (C16)', () => {
  it('EN_ATTENTE porte la teinte neutre', () => {
    expect(getInvoiceStatusTone('EN_ATTENTE')).toBe('neutral');
  });

  it('VALIDEE porte la teinte primaire', () => {
    expect(getInvoiceStatusTone('VALIDEE')).toBe('primary');
  });

  it('PAYEE porte la teinte success', () => {
    expect(getInvoiceStatusTone('PAYEE')).toBe('success');
  });

  it('PARTIELLEMENT_PAYEE porte la teinte warning', () => {
    expect(getInvoiceStatusTone('PARTIELLEMENT_PAYEE')).toBe('warning');
  });

  it('ANNULEE porte la teinte danger', () => {
    expect(getInvoiceStatusTone('ANNULEE')).toBe('danger');
  });

  it('est insensible a la casse', () => {
    expect(getInvoiceStatusTone('payee')).toBe('success');
    expect(getInvoiceStatusTone('Annulee')).toBe('danger');
  });

  it('retombe sur neutre pour un statut absent ou inconnu', () => {
    expect(getInvoiceStatusTone(undefined)).toBe('neutral');
    expect(getInvoiceStatusTone('')).toBe('neutral');
    expect(getInvoiceStatusTone('INCONNU')).toBe('neutral');
  });

  it('ne derive jamais d un statut de paiement (regle : statut facture != statut paiement)', () => {
    expect(getInvoiceStatusTone('PAID')).toBe('neutral');
    expect(getInvoiceStatusTone('PARTIALLY_PAID')).toBe('neutral');
    expect(getInvoiceStatusTone('UNPAID')).toBe('neutral');
  });
});

describe('normalizePaymentStatus', () => {
  it('conserve la valeur canonique PaymentStatus du backend', () => {
    expect(normalizePaymentStatus('VALIDEE', 'PAID')).toBe('PAID');
    expect(normalizePaymentStatus('VALIDEE', 'PARTIALLY_PAID')).toBe('PARTIALLY_PAID');
    expect(normalizePaymentStatus('VALIDEE', 'UNPAID')).toBe('UNPAID');
  });

  it('mappe le statut metier francais vers le statut de paiement', () => {
    expect(normalizePaymentStatus('PAYEE')).toBe('PAID');
    expect(normalizePaymentStatus('PARTIELLEMENT_PAYEE')).toBe('PARTIALLY_PAID');
    expect(normalizePaymentStatus('VALIDEE')).toBe('UNPAID');
    expect(normalizePaymentStatus('EN_ATTENTE')).toBe('UNPAID');
    expect(normalizePaymentStatus('ANNULEE')).toBe('CANCELLED');
  });
});
