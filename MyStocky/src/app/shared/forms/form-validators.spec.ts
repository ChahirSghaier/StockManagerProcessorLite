import {
  required,
  positive,
  nonNegative,
  integerRequired,
  skuFormat,
  quantityValid,
  validateAll,
  firstError,
} from './form-validators';

describe('FormValidators', () => {
  describe('required', () => {
    it('rejects null', () => {
      expect(required(null).valid).toBeFalse();
    });

    it('rejects undefined', () => {
      expect(required(undefined).valid).toBeFalse();
    });

    it('rejects empty string', () => {
      expect(required('').valid).toBeFalse();
    });

    it('accepts non-empty string', () => {
      expect(required('hello').valid).toBeTrue();
    });

    it('accepts zero', () => {
      expect(required(0).valid).toBeTrue();
    });

    it('accepts false', () => {
      expect(required(false).valid).toBeTrue();
    });

    it('includes field label in params when provided', () => {
      const result = required(null, 'Nom');
      expect(result.params).toEqual({ field: 'Nom' });
    });
  });

  describe('positive', () => {
    it('rejects 0', () => {
      expect(positive(0).valid).toBeFalse();
    });

    it('rejects negative', () => {
      expect(positive(-5).valid).toBeFalse();
    });

    it('accepts positive number', () => {
      expect(positive(1).valid).toBeTrue();
    });

    it('accepts positive string', () => {
      expect(positive('10').valid).toBeTrue();
    });

    it('rejects NaN string', () => {
      expect(positive('abc').valid).toBeFalse();
    });
  });

  describe('nonNegative', () => {
    it('rejects negative', () => {
      expect(nonNegative(-1).valid).toBeFalse();
    });

    it('accepts zero', () => {
      expect(nonNegative(0).valid).toBeTrue();
    });

    it('accepts positive', () => {
      expect(nonNegative(5).valid).toBeTrue();
    });
  });

  describe('integerRequired', () => {
    it('rejects 0', () => {
      expect(integerRequired(0).valid).toBeFalse();
    });

    it('rejects decimal', () => {
      expect(integerRequired(1.5).valid).toBeFalse();
    });

    it('accepts positive integer', () => {
      expect(integerRequired(5).valid).toBeTrue();
    });

    it('accepts positive integer string', () => {
      expect(integerRequired('10').valid).toBeTrue();
    });
  });

  describe('skuFormat', () => {
    it('accepts empty (optional field)', () => {
      expect(skuFormat('').valid).toBeTrue();
    });

    it('accepts valid SKU', () => {
      expect(skuFormat('SMPL-001').valid).toBeTrue();
    });

    it('rejects SKU with spaces', () => {
      expect(skuFormat('SMPL 001').valid).toBeFalse();
    });

    it('rejects very long SKU', () => {
      expect(skuFormat('A'.repeat(51)).valid).toBeFalse();
    });
  });

  describe('quantityValid', () => {
    it('rejects 0', () => {
      expect(quantityValid(0).valid).toBeFalse();
    });

    it('rejects negative', () => {
      expect(quantityValid(-5).valid).toBeFalse();
    });

    it('accepts positive decimal', () => {
      expect(quantityValid(1.5).valid).toBeTrue();
    });

    it('rejects decimal when integers only', () => {
      expect(quantityValid(1.5, false).valid).toBeFalse();
    });

    it('accepts integer when integers only', () => {
      expect(quantityValid(5, false).valid).toBeTrue();
    });

    it('rejects non-numeric', () => {
      expect(quantityValid('abc').valid).toBeFalse();
    });
  });

  describe('validateAll', () => {
    it('returns empty array when all valid', () => {
      const errors = validateAll(5, [required, (v) => positive(v)]);
      expect(errors.length).toBe(0);
    });

    it('returns all failing constraints', () => {
      const errors = validateAll(null, [required, positive]);
      expect(errors.length).toBe(2);
    });
  });

  describe('firstError', () => {
    it('returns null for empty array', () => {
      expect(firstError([])).toBeNull();
    });

    it('returns first error messageKey', () => {
      const errors = [
        { key: 'a', valid: false, messageKey: 'error.a' },
        { key: 'b', valid: false, messageKey: 'error.b' },
      ];
      expect(firstError(errors)).toBe('error.a');
    });
  });
});
