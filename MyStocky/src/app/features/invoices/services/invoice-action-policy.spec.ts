import { getInvoiceActionPolicy } from '../domain/invoice-action-policy';

describe('getInvoiceActionPolicy', () => {
  it('lets Admin pay a pending invoice directly', () => {
    const policy = getInvoiceActionPolicy({ role: 'ADMIN', status: 'EN_ATTENTE', remainingAmount: 120 });
    expect(policy.canPay).toBeTrue();
    expect(policy.canValidate).toBeTrue();
    expect(policy.canApplyDiscount).toBeTrue();
  });

  it('blocks Agent validation without an open session', () => {
    const policy = getInvoiceActionPolicy({ role: 'AGENT', status: 'EN_ATTENTE' });
    expect(policy.canValidate).toBeFalse();
    expect(policy.canPay).toBeFalse();
    expect(policy.validationBlockedReason).toBe('SESSION_REQUIRED');
  });

  it('allows Agent validation in an open session but not payment before validation', () => {
    const policy = getInvoiceActionPolicy({
      role: 'AGENT', status: 'EN_ATTENTE', sessionOpen: true, currentSessionId: 'session-1', remainingAmount: 120,
    });
    expect(policy.canValidate).toBeTrue();
    expect(policy.canPay).toBeFalse();
    expect(policy.paymentBlockedReason).toBe('INVOICE_PENDING');
  });

  it('allows Agent payment only from the same open linked session', () => {
    const policy = getInvoiceActionPolicy({
      role: 'AGENT', status: 'VALIDEE', sessionOpen: true,
      invoiceSessionId: 'session-1', currentSessionId: 'session-1', remainingAmount: 120,
    });
    expect(policy.canPay).toBeTrue();
    expect(policy.canApplyDiscount).toBeTrue();
  });

  it('blocks a validated Agent invoice if its session is no longer current/open', () => {
    const policy = getInvoiceActionPolicy({
      role: 'AGENT', status: 'VALIDEE', sessionOpen: false,
      invoiceSessionId: 'session-1', currentSessionId: null, remainingAmount: 120,
    });
    expect(policy.canPay).toBeFalse();
    expect(policy.canApplyDiscount).toBeFalse();
    expect(policy.paymentBlockedReason).toBe('SESSION_REQUIRED');
  });

  it('blocks a validated Agent invoice linked to a different session', () => {
    const policy = getInvoiceActionPolicy({
      role: 'AGENT', status: 'VALIDEE', sessionOpen: true,
      invoiceSessionId: 'session-old', currentSessionId: 'session-new', remainingAmount: 120,
    });
    expect(policy.canPay).toBeFalse();
    expect(policy.paymentBlockedReason).toBe('SESSION_MISMATCH');
  });

  it('hides payment and discount actions once fully paid', () => {
    const policy = getInvoiceActionPolicy({ role: 'ADMIN', status: 'PAYEE', remainingAmount: 0, amountPaid: 120 });
    expect(policy.canPay).toBeFalse();
    expect(policy.canApplyDiscount).toBeFalse();
  });
});
