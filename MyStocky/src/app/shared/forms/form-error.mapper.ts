import { CanonicalFormError, ErrorCode, ERROR_FIELDS } from './canonical-form-error';
export { CanonicalFormError, ErrorCode } from './canonical-form-error';

interface BackendError {
  status?: number;
  message?: string;
  code?: string | null;
  field?: string | null;
}

interface ApiErrorResponse {
  error?: BackendError;
  message?: string;
  status?: number;
  code?: string | null;
  field?: string | null;
}

const CODE_MAP: Record<string, ErrorCode> = {
  PRODUCT_SKU_ALREADY_EXISTS: 'PRODUCT_SKU_EXISTS',
  PRODUCT_SKU_ALREADY_USED_HISTORY: 'PRODUCT_SKU_USED_HISTORY',
};

const TEXT_PATTERNS: Array<{ pattern: RegExp; code: ErrorCode }> = [
  { pattern: /Location inactive/i, code: 'LOCATION_INACTIVE' },
  { pattern: /Location non op[ée]rationnelle/i, code: 'LOCATION_INVALID_TYPE' },
  { pattern: /Location introuvable/i, code: 'LOCATION_NOT_FOUND' },
  { pattern: /Unknown (source |destination )?location/i, code: 'LOCATION_NOT_FOUND' },
  { pattern: /Invalid.*hierarchy|hiérarchie.*invalide/i, code: 'LOCATION_INVALID_HIERARCHY' },
  { pattern: /Unknown product/i, code: 'PRODUCT_NOT_FOUND' },
  { pattern: /Impossible de modifier l.unite de base|Cannot change (?:the )?base unit/i, code: 'PRODUCT_BASE_UNIT_LOCKED' },
  { pattern: /produit.*inactif|product.*inactive/i, code: 'PRODUCT_INACTIVE' },
  { pattern: /Insufficient stock|Stock insuffisant/i, code: 'STOCK_INSUFFICIENT' },
  { pattern: /Unknown stock balance/i, code: 'STOCK_NO_BALANCE' },
  { pattern: /Conversion invalide|non valide pour l.unite/i, code: 'UNIT_CONVERSION_FAILED' },
  { pattern: /Unite non trouvee|Unit[eé] non trouv[ée]/i, code: 'UNIT_NOT_FOUND' },
  { pattern: /Unite ambigue/i, code: 'UNIT_AMBIGUOUS' },
  { pattern: /quantite enti[èe]re requise/i, code: 'FORM_INTEGER_REQUIRED' },
  { pattern: /Invalid adjustment/i, code: 'STOCK_INVALID_ADJUSTMENT' },
  { pattern: /no active session|session.*(not open|closed|ferm[ée]e|ouverte|active)|facture.*autre session/i, code: 'INVOICE_SESSION_INVALID' },
  { pattern: /forbidden|acc[eè]s refus[eé]/i, code: 'SECURITY_FORBIDDEN' },
];

const ERROR_MESSAGE_KEYS: Record<ErrorCode, string> = {
  FORM_REQUIRED: 'form.error.required',
  FORM_INVALID: 'form.error.invalid',
  FORM_POSITIVE_REQUIRED: 'form.error.positive_required',
  FORM_NON_NEGATIVE: 'form.error.non_negative',
  FORM_INTEGER_REQUIRED: 'form.error.integer_required',
  FORM_INVALID_FORMAT: 'form.error.invalid_format',
  LOCATION_NOT_FOUND: 'form.error.location_not_found',
  LOCATION_INACTIVE: 'form.error.location_inactive',
  LOCATION_INVALID_TYPE: 'form.error.location_invalid_type',
  LOCATION_INVALID_HIERARCHY: 'form.error.location_invalid_hierarchy',
  PRODUCT_NOT_FOUND: 'form.error.product_not_found',
  PRODUCT_INACTIVE: 'form.error.product_inactive',
  PRODUCT_BASE_UNIT_LOCKED: 'products.unit_config.base_change_restricted',
  PRODUCT_SKU_EXISTS: 'form.error.sku_exists',
  PRODUCT_SKU_USED_HISTORY: 'form.error.sku_used_history',
  UNIT_INVALID: 'form.error.unit_invalid',
  UNIT_NOT_FOUND: 'form.error.unit_not_found',
  UNIT_AMBIGUOUS: 'form.error.unit_ambiguous',
  UNIT_CONVERSION_FAILED: 'form.error.unit_conversion_failed',
  STOCK_INSUFFICIENT: 'form.error.insufficient_stock',
  STOCK_CONFLICT: 'form.error.stock_conflict',
  STOCK_NO_BALANCE: 'form.error.no_balance',
  STOCK_UNKNOWN_PRODUCT: 'form.error.unknown_product',
  STOCK_INVALID_ADJUSTMENT: 'form.error.invalid_adjustment',
  INVOICE_SESSION_INVALID: 'invoices.detail_page.session_invalid',
  SECURITY_FORBIDDEN: 'form.error.forbidden',
  UNKNOWN: 'form.error.generic',
};

export function mapBackendError(err: unknown, fallback = 'form.error.generic'): CanonicalFormError {
  const raw = extractBackendError(err);
  if (!raw) {
    return makeError('UNKNOWN', fallback);
  }

  if (raw.code && CODE_MAP[raw.code]) {
    const code = CODE_MAP[raw.code];
    return makeError(code, ERROR_MESSAGE_KEYS[code], raw.field ?? undefined, raw.message);
  }

  if (raw.message) {
    for (const { pattern, code } of TEXT_PATTERNS) {
      if (pattern.test(raw.message)) {
        return makeError(code, ERROR_MESSAGE_KEYS[code], raw.field ?? undefined, raw.message);
      }
    }
  }

  return makeError('UNKNOWN', fallback, undefined, raw.message);
}

export function mapBackendErrors(err: unknown, fallback = 'form.error.generic'): CanonicalFormError[] {
  const single = mapBackendError(err, fallback);
  return [single];
}

export function mapFieldError(
  err: unknown,
  field: string,
  fallback = 'form.error.invalid',
): CanonicalFormError {
  const base = mapBackendError(err, fallback);
  return { ...base, field };
}

export function getErrorMessage(error: CanonicalFormError): string {
  return error.messageKey;
}

export function getFieldForError(error: CanonicalFormError): string | undefined {
  return error.field ?? ERROR_FIELDS[error.code];
}

function extractBackendError(err: unknown): BackendError | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as Record<string, unknown>;

  const errorBody = obj['error'];
  if (errorBody && typeof errorBody === 'object') {
    const body = errorBody as Record<string, unknown>;
    const message = body['message'] ?? body['detail'] ?? obj['message'] ?? obj['detail'];
    return {
      status: body['status'] as number | undefined,
      message: typeof message === 'string' ? message : undefined,
      code: (body['code'] ?? obj['code']) as string | null | undefined,
      field: (body['field'] ?? obj['field']) as string | null | undefined,
    };
  }

  if (obj['status'] || obj['message']) {
    return {
      status: obj['status'] as number | undefined,
      message: typeof (obj['message'] ?? obj['detail']) === 'string' ? (obj['message'] ?? obj['detail']) as string : undefined,
      code: (obj['code'] as string | null | undefined) ?? null,
      field: (obj['field'] as string | null | undefined) ?? null,
    };
  }

  return null;
}

function makeError(code: ErrorCode, messageKey: string, field?: string, detail?: string): CanonicalFormError {
  return {
    code,
    messageKey,
    ...(detail ? { detail } : {}),
    field: field ?? ERROR_FIELDS[code],
    severity: 'error',
  };
}
