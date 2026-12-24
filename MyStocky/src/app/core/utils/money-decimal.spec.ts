import {
  MoneyDecimal,
  ExcessScaleError,
  InexactDivisionError,
  InvalidDecimalFormatError,
} from './money-decimal';

describe('MoneyDecimal (FE-1 Exact Math Engine)', () => {

  describe('Parsing and Scale Validation', () => {
    it('parses and preserves exact scale for 10.001 TND', () => {
      const dec = MoneyDecimal.fromString('10.001');
      expect(dec.unscaled).toBe(10001n);
      expect(dec.scale).toBe(3);
      expect(dec.toString()).toBe('10.001');
      expect(dec.isZero()).toBeFalse();
    });

    it('parses zero with explicit scale', () => {
      const dec = MoneyDecimal.fromString('0.000');
      expect(dec.unscaled).toBe(0n);
      expect(dec.scale).toBe(3);
      expect(dec.toString()).toBe('0.000');
      expect(dec.isZero()).toBeTrue();
    });

    it('rejects excess precision (10.0015 for scale 3) without silent rounding', () => {
      expect(() => MoneyDecimal.fromString('10.0015', 3)).toThrowError(ExcessScaleError);
      try {
        MoneyDecimal.fromString('10.0015', 3);
        fail('Should have thrown ExcessScaleError');
      } catch (err: any) {
        expect(err.code).toBe('EXCESS_SCALE');
        expect(err.actualScale).toBe(4);
        expect(err.maxScale).toBe(3);
      }
    });

    it('accepts exact scale or lower scale when maxScale is specified', () => {
      const dec1 = MoneyDecimal.fromString('10.001', 3);
      expect(dec1.toString()).toBe('10.001');

      const dec2 = MoneyDecimal.fromString('10.5', 3);
      expect(dec2.scale).toBe(1);
      expect(dec2.toString()).toBe('10.5');

      const dec3 = MoneyDecimal.fromString('10', 3);
      expect(dec3.scale).toBe(0);
      expect(dec3.toString()).toBe('10');
    });

    it('rejects scientific notation', () => {
      expect(() => MoneyDecimal.fromString('1e5')).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromString('1E-3')).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromString('2.5e+2')).toThrowError(InvalidDecimalFormatError);
    });

    it('rejects invalid characters, multiple dots, and empty inputs', () => {
      expect(() => MoneyDecimal.fromString('')).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromString('   ')).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromString('abc')).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromString('10.20.30')).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromString('10,5')).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromString('+')).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromString('-')).toThrowError(InvalidDecimalFormatError);
    });

    it('parses negative amounts correctly', () => {
      const dec = MoneyDecimal.fromString('-15.250');
      expect(dec.unscaled).toBe(-15250n);
      expect(dec.scale).toBe(3);
      expect(dec.isNegative()).toBeTrue();
      expect(dec.toString()).toBe('-15.250');
    });

    it('parses amounts starting with a dot', () => {
      const dec = MoneyDecimal.fromString('.75');
      expect(dec.unscaled).toBe(75n);
      expect(dec.scale).toBe(2);
      expect(dec.toString()).toBe('0.75');
    });

    it('validates scale boundaries in constructor', () => {
      expect(() => new MoneyDecimal(100n, -1)).toThrowError(/non-negative integer/);
      expect(() => new MoneyDecimal(100n, 1.5)).toThrowError(/non-negative integer/);
      expect(() => new MoneyDecimal(100n, MoneyDecimal.MAX_SCALE + 1)).toThrowError(ExcessScaleError);
    });
  });

  describe('Uniform Technical Enforcement of MAX_SCALE = 20 (Reserve B)', () => {
    it('applies MAX_SCALE uniformly in fromString parsing without silent truncation', () => {
      const twentyDecimals = '0.' + '1'.repeat(20);
      const dec20 = MoneyDecimal.fromString(twentyDecimals);
      expect(dec20.scale).toBe(20);

      const twentyOneDecimals = '0.' + '1'.repeat(21);
      expect(() => MoneyDecimal.fromString(twentyOneDecimals)).toThrowError(ExcessScaleError);
    });

    it('applies MAX_SCALE uniformly in multiplication without silent truncation', () => {
      const dec10a = MoneyDecimal.fromString('1.' + '1'.repeat(10));
      const dec11b = MoneyDecimal.fromString('1.' + '1'.repeat(11));
      // 10 + 11 = 21 > MAX_SCALE (20)
      expect(() => dec10a.multiply(dec11b)).toThrowError(ExcessScaleError);
    });

    it('applies MAX_SCALE uniformly in divide() without silent truncation', () => {
      const ten = MoneyDecimal.fromString('10');
      const three = MoneyDecimal.fromString('3');
      expect(() => ten.divide(three, 21, 'HALF_UP')).toThrowError(ExcessScaleError);
    });

    it('applies MAX_SCALE uniformly in rescale() without silent truncation', () => {
      const val = MoneyDecimal.fromString('10.5');
      expect(() => val.rescale(21, 'UNNECESSARY')).toThrowError(ExcessScaleError);
    });
  });

  describe('fromNumber() and toNumber() Interop Bridge', () => {
    it('creates MoneyDecimal from finite numbers', () => {
      const dec = MoneyDecimal.fromNumber(10.001);
      expect(dec.toString()).toBe('10.001');
    });

    it('rejects NaN, Infinity and -Infinity in fromNumber()', () => {
      expect(() => MoneyDecimal.fromNumber(NaN)).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromNumber(Infinity)).toThrowError(InvalidDecimalFormatError);
      expect(() => MoneyDecimal.fromNumber(-Infinity)).toThrowError(InvalidDecimalFormatError);
    });

    it('documents that toNumber() is an approximate projection into double float', () => {
      const dec = MoneyDecimal.fromString('10.001');
      const num = dec.toNumber();
      expect(typeof num).toBe('number');
      expect(num).toBeCloseTo(10.001, 3);
    });
  });

  describe('Exact Addition & Subtraction (No IEEE 754 float drift)', () => {
    it('computes 0.1 + 0.2 = 0.3 exactly without binary float imprecision', () => {
      const a = MoneyDecimal.fromString('0.1');
      const b = MoneyDecimal.fromString('0.2');
      const sum = a.add(b);
      expect(sum.toString()).toBe('0.3');
      expect(sum.scale).toBe(1);
      expect(sum.unscaled).toBe(3n);
    });

    it('aligns different scales during addition', () => {
      const a = MoneyDecimal.fromString('10.001'); // scale 3
      const b = MoneyDecimal.fromString('2.5');    // scale 1
      const sum = a.add(b);
      expect(sum.toString()).toBe('12.501');
      expect(sum.scale).toBe(3);
      expect(sum.unscaled).toBe(12501n);
    });

    it('aligns different scales during subtraction', () => {
      const a = MoneyDecimal.fromString('20');      // scale 0
      const b = MoneyDecimal.fromString('0.001');   // scale 3
      const diff = a.subtract(b);
      expect(diff.toString()).toBe('19.999');
      expect(diff.scale).toBe(3);
    });
  });

  describe('Exact Multiplication', () => {
    it('multiplies decimals and accumulates scale exactly', () => {
      const price = MoneyDecimal.fromString('10.001'); // scale 3
      const rate = MoneyDecimal.fromString('0.19');    // scale 2
      const vat = price.multiply(rate);
      expect(vat.scale).toBe(5);
      expect(vat.unscaled).toBe(190019n);
      expect(vat.toString()).toBe('1.90019');
    });
  });

  describe('Division, divideExact() and Periodic Fractions', () => {
    it('throws Division by zero when dividing by zero', () => {
      const val = MoneyDecimal.fromString('10.001');
      expect(() => val.divide(MoneyDecimal.ZERO, 3)).toThrowError(/Division by zero/);
      expect(() => val.divideExact(MoneyDecimal.ZERO)).toThrowError(/Division by zero/);
    });

    it('computes exact terminating division in divideExact() without arbitrary scale', () => {
      // 1 / 4 = 0.25 (exact finite decimal)
      const one = MoneyDecimal.fromString('1');
      const four = MoneyDecimal.fromString('4');
      const q1 = one.divideExact(four);
      expect(q1.toString()).toBe('0.25');
      expect(q1.scale).toBe(2);

      // 1 / 2 = 0.5
      const two = MoneyDecimal.fromString('2');
      const q2 = one.divideExact(two);
      expect(q2.toString()).toBe('0.5');

      // 11.90 / 1.19 = 10
      const ttc = MoneyDecimal.fromString('11.90');
      const factor = MoneyDecimal.fromString('1.19');
      const q3 = ttc.divideExact(factor);
      expect(q3.toString()).toBe('10');
    });

    it('rejects non-terminating periodic fractions in divideExact() with InexactDivisionError', () => {
      const ten = MoneyDecimal.fromString('10');
      const three = MoneyDecimal.fromString('3');
      expect(() => ten.divideExact(three)).toThrowError(InexactDivisionError);

      const ttc = MoneyDecimal.fromString('10.00');
      const factor = MoneyDecimal.fromString('1.19'); // factor 119 has prime factor 17
      expect(() => ttc.divideExact(factor)).toThrowError(InexactDivisionError);
    });

    it('divides with explicit scale and explicit rounding mode', () => {
      const ten = MoneyDecimal.fromString('10');
      const three = MoneyDecimal.fromString('3');

      // UNNECESSARY throws on remainder
      expect(() => ten.divide(three, 3, 'UNNECESSARY')).toThrowError(InexactDivisionError);

      // HALF_UP rounds deterministically
      const q = ten.divide(three, 3, 'HALF_UP');
      expect(q.toString()).toBe('3.333');
    });

    it('rounds half-up correctly at 0.5 boundary', () => {
      const five = MoneyDecimal.fromString('5');
      const two = MoneyDecimal.fromString('2');
      expect(five.divide(two, 0, 'HALF_UP').toString()).toBe('3');

      const nine = MoneyDecimal.fromString('9');
      const four = MoneyDecimal.fromString('4');
      // 9 / 4 = 2.25 -> rounded to 1 decimal = 2.3
      expect(nine.divide(four, 1, 'HALF_UP').toString()).toBe('2.3');
    });
  });

  describe('Rescaling and Scale Limits', () => {
    it('scales up exact decimals with added trailing zeros', () => {
      const dec = MoneyDecimal.fromString('10.5'); // scale 1
      const rescaled = dec.rescale(3);
      expect(rescaled.scale).toBe(3);
      expect(rescaled.unscaled).toBe(10500n);
      expect(rescaled.toString()).toBe('10.500');
    });

    it('scales down exact trailing zeros with UNNECESSARY', () => {
      const dec = MoneyDecimal.fromString('10.500'); // scale 3
      const rescaled = dec.rescale(1, 'UNNECESSARY');
      expect(rescaled.scale).toBe(1);
      expect(rescaled.unscaled).toBe(105n);
      expect(rescaled.toString()).toBe('10.5');
    });

    it('throws ExcessScaleError when truncating non-zero digits with UNNECESSARY', () => {
      const dec = MoneyDecimal.fromString('10.501'); // scale 3
      expect(() => dec.rescale(2, 'UNNECESSARY')).toThrowError(ExcessScaleError);
    });

    it('rounds half-up when truncating with HALF_UP', () => {
      const dec1 = MoneyDecimal.fromString('10.505');
      expect(dec1.rescale(2, 'HALF_UP').toString()).toBe('10.51');

      const dec2 = MoneyDecimal.fromString('10.504');
      expect(dec2.rescale(2, 'HALF_UP').toString()).toBe('10.50');
    });

    it('validates rescale boundaries', () => {
      const dec = MoneyDecimal.fromString('10.5');
      expect(() => dec.rescale(-1)).toThrowError(/non-negative integer/);
      expect(() => dec.rescale(MoneyDecimal.MAX_SCALE + 1)).toThrowError(ExcessScaleError);
    });
  });

  describe('Capacity and Boundary Limits (No arbitrary ceiling)', () => {
    it('handles large monetary amounts beyond 10^15 without overflow or exponent notation', () => {
      const largeStr = '999999999999999.999';
      const dec = MoneyDecimal.fromString(largeStr);
      expect(dec.toString()).toBe(largeStr);

      const doubled = dec.add(dec);
      expect(doubled.toString()).toBe('1999999999999999.998');
    });
  });

  describe('Immutability', () => {
    it('never mutates original instances during arithmetic operations', () => {
      const original = MoneyDecimal.fromString('10.001');
      const addend = MoneyDecimal.fromString('5.000');

      original.add(addend);
      expect(original.toString()).toBe('10.001');
      expect(original.unscaled).toBe(10001n);

      original.subtract(addend);
      expect(original.toString()).toBe('10.001');

      original.multiply(addend);
      expect(original.toString()).toBe('10.001');

      original.divide(addend, 3, 'HALF_UP');
      expect(original.toString()).toBe('10.001');

      original.rescale(5);
      expect(original.toString()).toBe('10.001');
      expect(original.scale).toBe(3);
    });
  });

  describe('Comparisons', () => {
    it('compares amounts with different scales accurately', () => {
      const a = MoneyDecimal.fromString('10.5');
      const b = MoneyDecimal.fromString('10.500');
      expect(a.equals(b)).toBeTrue();
      expect(a.compareTo(b)).toBe(0);

      const c = MoneyDecimal.fromString('10.501');
      expect(c.gt(a)).toBeTrue();
      expect(a.lt(c)).toBeTrue();
    });
  });
});
