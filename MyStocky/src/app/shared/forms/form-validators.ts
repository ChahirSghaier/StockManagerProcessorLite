export interface ValidationConstraint {
  key: string;
  valid: boolean;
  messageKey: string;
  params?: Record<string, unknown>;
}

export function required(value: unknown, label?: string): ValidationConstraint {
  const valid = value !== null && value !== undefined && value !== '';
  return {
    key: 'required',
    valid,
    messageKey: 'form.error.required',
    params: label ? { field: label } : undefined,
  };
}

export function positive(value: unknown): ValidationConstraint {
  const num = typeof value === 'string' ? Number(value) : value;
  const valid = typeof num === 'number' && !isNaN(num) && num > 0;
  return {
    key: 'positive',
    valid,
    messageKey: 'form.error.positive_required',
  };
}

export function nonNegative(value: unknown): ValidationConstraint {
  const num = typeof value === 'string' ? Number(value) : value;
  const valid = typeof num === 'number' && !isNaN(num) && num >= 0;
  return {
    key: 'nonNegative',
    valid,
    messageKey: 'form.error.non_negative',
  };
}

export function integerRequired(value: unknown): ValidationConstraint {
  const num = typeof value === 'string' ? Number(value) : value;
  const valid = typeof num === 'number' && !isNaN(num) && Number.isInteger(num) && num > 0;
  return {
    key: 'integerRequired',
    valid,
    messageKey: 'form.error.integer_required',
  };
}

export function skuFormat(value: unknown): ValidationConstraint {
  if (value === null || value === undefined || value === '') {
    return { key: 'skuFormat', valid: true, messageKey: '' };
  }
  const str = String(value).trim();
  const valid = /^[A-Za-z0-9\-_]{1,50}$/.test(str);
  return {
    key: 'skuFormat',
    valid,
    messageKey: 'form.error.sku_format',
  };
}

export function quantityValid(value: unknown, allowDecimals = true): ValidationConstraint {
  const num = typeof value === 'string' ? Number(value) : value;
  if (typeof num !== 'number' || isNaN(num)) {
    return { key: 'quantityValid', valid: false, messageKey: 'form.error.invalid' };
  }
  if (num <= 0) {
    return { key: 'quantityValid', valid: false, messageKey: 'form.error.positive_required' };
  }
  if (!allowDecimals && !Number.isInteger(num)) {
    return { key: 'quantityValid', valid: false, messageKey: 'form.error.integer_required' };
  }
  return { key: 'quantityValid', valid: true, messageKey: '' };
}

export function validateAll(
  value: unknown,
  validators: Array<(v: unknown) => ValidationConstraint>,
): ValidationConstraint[] {
  return validators.map((v) => v(value)).filter((r) => !r.valid);
}

export function firstError(errors: ValidationConstraint[]): string | null {
  return errors.length > 0 ? errors[0].messageKey : null;
}
