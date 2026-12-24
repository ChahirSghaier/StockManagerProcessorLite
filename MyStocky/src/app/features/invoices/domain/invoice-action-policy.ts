export interface InvoiceActionPolicyInput {
  role?: string | null;
  status?: string | null;
  sessionOpen?: boolean;
  invoiceSessionId?: string | null;
  currentSessionId?: string | null;
  remainingAmount?: number | null;
  amountPaid?: number | null;
}

export type InvoiceActionBlockReason =
  | 'SESSION_REQUIRED'
  | 'SESSION_MISMATCH'
  | 'SESSION_UNAVAILABLE'
  | 'INVOICE_PENDING'
  | 'NOT_PAYABLE';

export interface InvoiceActionPolicy {
  canValidate: boolean;
  canPay: boolean;
  canApplyDiscount: boolean;
  validationBlockedReason?: InvoiceActionBlockReason;
  paymentBlockedReason?: InvoiceActionBlockReason;
  sessionMatches: boolean;
}

const PAYABLE_STATUSES = new Set(['EN_ATTENTE', 'VALIDEE', 'PARTIELLEMENT_PAYEE', 'PARTIELLE']);
const PARTIAL_STATUSES = new Set(['PARTIELLEMENT_PAYEE', 'PARTIELLE']);

export function getInvoiceActionPolicy(input: InvoiceActionPolicyInput): InvoiceActionPolicy {
  const role = (input.role ?? '').toUpperCase();
  const status = (input.status ?? '').toUpperCase();
  const isAdmin = role === 'ADMIN';
  const isAgent = role === 'AGENT';
  const isPending = status === 'EN_ATTENTE';
  const isValidated = status === 'VALIDEE' || PARTIAL_STATUSES.has(status);
  const remaining = Number(input.remainingAmount ?? Number.POSITIVE_INFINITY);
  const hasBalance = remaining > 0 && PAYABLE_STATUSES.has(status);
  const sessionMatches = Boolean(
    input.sessionOpen && input.invoiceSessionId && input.currentSessionId
      && input.invoiceSessionId === input.currentSessionId,
  );

  let validationBlockedReason: InvoiceActionBlockReason | undefined;
  if (isPending && isAgent) {
    if (!input.sessionOpen) validationBlockedReason = 'SESSION_REQUIRED';
    else if (input.invoiceSessionId && input.currentSessionId && input.invoiceSessionId !== input.currentSessionId) {
      validationBlockedReason = 'SESSION_MISMATCH';
    }
  } else if (!isPending) {
    validationBlockedReason = 'NOT_PAYABLE';
  }

  let paymentBlockedReason: InvoiceActionBlockReason | undefined;
  if (!hasBalance) {
    paymentBlockedReason = 'NOT_PAYABLE';
  } else if (isAgent && isPending) {
    paymentBlockedReason = 'INVOICE_PENDING';
  } else if (isAgent && !input.sessionOpen) {
    paymentBlockedReason = 'SESSION_REQUIRED';
  } else if (isAgent && !input.invoiceSessionId) {
    paymentBlockedReason = 'SESSION_UNAVAILABLE';
  } else if (isAgent && !sessionMatches) {
    paymentBlockedReason = 'SESSION_MISMATCH';
  }

  const canValidate = isPending && (isAdmin || (isAgent && !validationBlockedReason));
  const canPay = hasBalance && (isAdmin || (isAgent && isValidated && sessionMatches));
  const canApplyDiscount = (isValidated || (isAdmin && isPending))
    && Number(input.amountPaid ?? 0) <= 0
    && (isAdmin || (isAgent && sessionMatches));

  return {
    canValidate,
    canPay,
    canApplyDiscount,
    validationBlockedReason,
    paymentBlockedReason,
    sessionMatches,
  };
}
