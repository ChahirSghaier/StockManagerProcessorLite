export interface CanonicalFormError {
  code: ErrorCode;
  messageKey: string;
  /** Original backend detail, when supplied, for actionable operation-specific feedback. */
  detail?: string;
  field?: string;
  params?: Record<string, unknown>;
  severity: 'error' | 'warning';
}

export type ErrorCode =
  | 'FORM_REQUIRED'
  | 'FORM_INVALID'
  | 'FORM_POSITIVE_REQUIRED'
  | 'FORM_NON_NEGATIVE'
  | 'FORM_INTEGER_REQUIRED'
  | 'FORM_INVALID_FORMAT'
  | 'LOCATION_NOT_FOUND'
  | 'LOCATION_INACTIVE'
  | 'LOCATION_INVALID_TYPE'
  | 'LOCATION_INVALID_HIERARCHY'
  | 'PRODUCT_NOT_FOUND'
  | 'PRODUCT_INACTIVE'
  | 'PRODUCT_BASE_UNIT_LOCKED'
  | 'PRODUCT_SKU_EXISTS'
  | 'PRODUCT_SKU_USED_HISTORY'
  | 'UNIT_INVALID'
  | 'UNIT_NOT_FOUND'
  | 'UNIT_AMBIGUOUS'
  | 'UNIT_CONVERSION_FAILED'
  | 'STOCK_INSUFFICIENT'
  | 'STOCK_CONFLICT'
  | 'STOCK_NO_BALANCE'
  | 'STOCK_UNKNOWN_PRODUCT'
  | 'STOCK_INVALID_ADJUSTMENT'
  | 'INVOICE_SESSION_INVALID'
  | 'SECURITY_FORBIDDEN'
  | 'UNKNOWN';

export const ERROR_FIELDS: Record<ErrorCode, string | undefined> = {
  FORM_REQUIRED: undefined,
  FORM_INVALID: undefined,
  FORM_POSITIVE_REQUIRED: undefined,
  FORM_NON_NEGATIVE: undefined,
  FORM_INTEGER_REQUIRED: undefined,
  FORM_INVALID_FORMAT: undefined,
  LOCATION_NOT_FOUND: 'locationCode',
  LOCATION_INACTIVE: 'locationCode',
  LOCATION_INVALID_TYPE: 'locationCode',
  LOCATION_INVALID_HIERARCHY: 'locationCode',
  PRODUCT_NOT_FOUND: 'productId',
  PRODUCT_INACTIVE: 'productId',
  PRODUCT_BASE_UNIT_LOCKED: undefined,
  PRODUCT_SKU_EXISTS: 'sku',
  PRODUCT_SKU_USED_HISTORY: 'sku',
  UNIT_INVALID: 'unit',
  UNIT_NOT_FOUND: 'unit',
  UNIT_AMBIGUOUS: 'unit',
  UNIT_CONVERSION_FAILED: 'unit',
  STOCK_INSUFFICIENT: 'quantity',
  STOCK_CONFLICT: undefined,
  STOCK_NO_BALANCE: undefined,
  STOCK_UNKNOWN_PRODUCT: 'productId',
  STOCK_INVALID_ADJUSTMENT: 'quantity',
  INVOICE_SESSION_INVALID: undefined,
  SECURITY_FORBIDDEN: undefined,
  UNKNOWN: undefined,
};
