/**
 * Matricule fiscal validation rules.
 *
 * Mirror of the backend pattern in InvoiceCommandService.java:
 *   Pattern.compile("^[A-Z0-9][A-Z0-9./-]{2,31}$")
 *
 * IMPORTANT: Keep this file in sync with the backend.
 */
export const CUSTOMER_TAX_ID_PATTERN = /^[A-Z0-9][A-Z0-9./-]{2,31}$/;
export const CUSTOMER_TAX_ID_MIN_LENGTH = 3;
export const CUSTOMER_TAX_ID_MAX_LENGTH = 32;

export function normalizeTaxId(value: string | undefined | null): string {
  return (value ?? '').trim().toUpperCase();
}

export function isValidTaxId(value: string | undefined | null): boolean {
  const normalized = normalizeTaxId(value);
  if (!normalized) {
    return false;
  }
  return CUSTOMER_TAX_ID_PATTERN.test(normalized);
}

export function taxIdErrorKey(value: string | undefined | null): string | null {
  const normalized = normalizeTaxId(value);
  if (!normalized) {
    return 'admin.customers.tax_id_required';
  }
  if (normalized.length < CUSTOMER_TAX_ID_MIN_LENGTH) {
    return 'admin.customers.tax_id_too_short';
  }
  if (normalized.length > CUSTOMER_TAX_ID_MAX_LENGTH) {
    return 'admin.customers.tax_id_too_long';
  }
  if (!CUSTOMER_TAX_ID_PATTERN.test(normalized)) {
    return 'admin.customers.tax_id_invalid_chars';
  }
  return null;
}
