import { canReturnInvoiceByRawStatus } from './return-eligibility.util';

describe('canReturnInvoiceByRawStatus', () => {
  it('authorise le retour sur une facture VALIDEE', () => {
    expect(canReturnInvoiceByRawStatus('VALIDEE')).toBe(true);
  });

  it('authorise le retour sur une facture PAYEE', () => {
    expect(canReturnInvoiceByRawStatus('PAYEE')).toBe(true);
  });

  it('authorise le retour sur une facture PARTIELLEMENT_PAYEE', () => {
    expect(canReturnInvoiceByRawStatus('PARTIELLEMENT_PAYEE')).toBe(true);
  });

  it('refuse le retour sur une facture EN_ATTENTE (brouillon)', () => {
    expect(canReturnInvoiceByRawStatus('EN_ATTENTE')).toBe(false);
  });

  it('refuse le retour sur une facture ANNULEE', () => {
    expect(canReturnInvoiceByRawStatus('ANNULEE')).toBe(false);
  });

  it('est insensible a la casse', () => {
    expect(canReturnInvoiceByRawStatus('en_attente')).toBe(false);
    expect(canReturnInvoiceByRawStatus('annulee')).toBe(false);
    expect(canReturnInvoiceByRawStatus('validee')).toBe(true);
  });

  it('autorise par defaut lorsque le statut est absent ou inconnu', () => {
    expect(canReturnInvoiceByRawStatus(undefined)).toBe(true);
    expect(canReturnInvoiceByRawStatus(null)).toBe(true);
    expect(canReturnInvoiceByRawStatus('')).toBe(true);
  });
});