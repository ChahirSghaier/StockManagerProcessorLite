import { mapBackendError, mapBackendErrors, mapFieldError, getFieldForError } from './form-error.mapper';

describe('FormErrorMapper', () => {
  describe('mapBackendError', () => {
    it('returns UNKNOWN for null input', () => {
      const result = mapBackendError(null);
      expect(result.code).toBe('UNKNOWN');
    });

    it('returns UNKNOWN for non-object input', () => {
      const result = mapBackendError('string error');
      expect(result.code).toBe('UNKNOWN');
    });

    it('maps backend code PRODUCT_SKU_ALREADY_EXISTS', () => {
      const err = { error: { status: 409, message: 'SKU exists', code: 'PRODUCT_SKU_ALREADY_EXISTS', field: 'sku' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('PRODUCT_SKU_EXISTS');
      expect(result.field).toBe('sku');
    });

    it('maps backend code PRODUCT_SKU_ALREADY_USED_HISTORY', () => {
      const err = { error: { status: 409, message: 'SKU used', code: 'PRODUCT_SKU_ALREADY_USED_HISTORY', field: 'sku' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('PRODUCT_SKU_USED_HISTORY');
      expect(result.field).toBe('sku');
    });

    it('maps text: Location inactive', () => {
      const err = { error: { status: 400, message: 'Location inactive' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('LOCATION_INACTIVE');
      expect(result.field).toBe('locationCode');
    });

    it('maps text: Location non opérationnelle', () => {
      const err = { error: { status: 400, message: 'Location non opérationnelle' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('LOCATION_INVALID_TYPE');
    });

    it('maps text: Location introuvable', () => {
      const err = { error: { status: 404, message: 'Location introuvable' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('LOCATION_NOT_FOUND');
    });

    it('maps text: Unknown source location', () => {
      const err = { error: { status: 400, message: 'Unknown source location' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('LOCATION_NOT_FOUND');
    });

    it('maps text: Insufficient stock', () => {
      const err = { error: { status: 400, message: 'Insufficient stock' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('STOCK_INSUFFICIENT');
      expect(result.field).toBe('quantity');
    });

    it('maps a closed or missing invoice cash session to a user-facing business error', () => {
      const err = { error: { status: 400, message: 'Aucune session de caisse ouverte' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('INVOICE_SESSION_INVALID');
      expect(result.messageKey).toBe('invoices.detail_page.session_invalid');
    });

    it('maps text: Stock insuffisant', () => {
      const err = { error: { status: 400, message: 'Stock insuffisant' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('STOCK_INSUFFICIENT');
    });

    it('maps text: Unknown product', () => {
      const err = { error: { status: 400, message: 'Unknown product' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('PRODUCT_NOT_FOUND');
    });

    it('maps text: Conversion invalide', () => {
      const err = { error: { status: 400, message: 'Conversion invalide pour l\'unite' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('UNIT_CONVERSION_FAILED');
    });

    it('maps text: Unité non trouvée', () => {
      const err = { error: { status: 400, message: 'Unite non trouvee' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('UNIT_NOT_FOUND');
    });

    it('maps text: Unité ambiguë', () => {
      const err = { error: { status: 400, message: 'Unite ambigue' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('UNIT_AMBIGUOUS');
    });

    it('maps text: quantité entière requise', () => {
      const err = { error: { status: 400, message: 'quantite entiere requise pour cette unite' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('FORM_INTEGER_REQUIRED');
    });

    it('maps text: Unknown stock balance', () => {
      const err = { error: { status: 400, message: 'Unknown stock balance' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('STOCK_NO_BALANCE');
    });

    it('maps text: Invalid adjustment', () => {
      const err = { error: { status: 400, message: 'Invalid adjustment' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('STOCK_INVALID_ADJUSTMENT');
    });

    it('preserves backend detail when a message is unrecognized', () => {
      const err = { error: { status: 500, message: 'Hierarchy path was rejected' } };
      const result = mapBackendError(err);
      expect(result.code).toBe('UNKNOWN');
      expect(result.detail).toBe('Hierarchy path was rejected');
    });

    it('maps base-unit history rejection to the product hierarchy message', () => {
      const err = { error: { status: 409, message: `Impossible de modifier l'unite de base ('piece' vers 'kg')` } };
      const result = mapBackendError(err);
      expect(result.code).toBe('PRODUCT_BASE_UNIT_LOCKED');
      expect(result.messageKey).toBe('products.unit_config.base_change_restricted');
    });

    it('handles flat error object (no nested error)', () => {
      const err = { status: 400, message: 'Location inactive' };
      const result = mapBackendError(err);
      expect(result.code).toBe('LOCATION_INACTIVE');
    });

    it('uses custom fallback message key', () => {
      const result = mapBackendError(null, 'custom.fallback');
      expect(result.messageKey).toBe('custom.fallback');
    });
  });

  describe('mapBackendErrors', () => {
    it('returns array with single error', () => {
      const err = { error: { status: 400, message: 'Location inactive' } };
      const results = mapBackendErrors(err);
      expect(results.length).toBe(1);
      expect(results[0].code).toBe('LOCATION_INACTIVE');
    });
  });

  describe('mapFieldError', () => {
    it('overrides field on mapped error', () => {
      const err = { error: { status: 400, message: 'Insufficient stock' } };
      const result = mapFieldError(err, 'requestedQuantity');
      expect(result.field).toBe('requestedQuantity');
      expect(result.code).toBe('STOCK_INSUFFICIENT');
    });
  });

  describe('getFieldForError', () => {
    it('returns explicit field if set', () => {
      const error = { code: 'UNKNOWN' as const, messageKey: 'x', field: 'custom', severity: 'error' as const };
      expect(getFieldForError(error)).toBe('custom');
    });

    it('returns default field from ERROR_FIELDS', () => {
      const error = { code: 'STOCK_INSUFFICIENT' as const, messageKey: 'x', severity: 'error' as const };
      expect(getFieldForError(error)).toBe('quantity');
    });

    it('returns undefined for UNKNOWN', () => {
      const error = { code: 'UNKNOWN' as const, messageKey: 'x', severity: 'error' as const };
      expect(getFieldForError(error)).toBeUndefined();
    });
  });
});
