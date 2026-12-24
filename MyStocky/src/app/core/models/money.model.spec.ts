import {
  absentMoney,
  zeroMoney,
  qualifiedMoney,
  legacyUnknownMoney,
  MoneyAmount,
  isMoneyAmount,
} from './money.model';
import { MoneyDecimal } from '../utils/money-decimal';

describe('MoneyModel (FE-1 Domain Contract)', () => {

  it('preserves absent value distinctly from zero', () => {
    const absent = absentMoney('TND', 'HT');
    expect(absent.state).toBe('ABSENT');
    expect(absent.value).toBeNull();
    expect(absent.currency).toBe('TND');
    expect(absent.basis).toBe('HT');

    const zero = zeroMoney('TND', 'HT');
    expect(zero.state).toBe('CONFIGURED_ZERO');
    expect(zero.value).not.toBeNull();
    expect(zero.value!.isZero()).toBeTrue();
    expect(zero.value!.toString()).toBe('0');
    expect(zero.currency).toBe('TND');
    expect(zero.basis).toBe('HT');

    expect(absent.state).not.toBe(zero.state);
  });

  it('creates qualified money with explicit basis and currency', () => {
    const val = MoneyDecimal.fromString('10.001');
    const money = qualifiedMoney(val, 'TND', 'HT');
    expect(money.state).toBe('QUALIFIED');
    expect(money.value!.toString()).toBe('10.001');
    expect(money.currency).toBe('TND');
    expect(money.basis).toBe('HT');
  });

  it('qualifies zero amount with CONFIGURED_ZERO state', () => {
    const zeroVal = MoneyDecimal.fromString('0.000');
    const money = qualifiedMoney(zeroVal, 'TND', 'TTC');
    expect(money.state).toBe('CONFIGURED_ZERO');
    expect(money.basis).toBe('TTC');
  });

  it('prohibits LEGACY_UNKNOWN basis for qualified money', () => {
    const val = MoneyDecimal.fromString('10.000');
    expect(() => qualifiedMoney(val, 'TND', 'LEGACY_UNKNOWN')).toThrowError(
      /Qualified money cannot have LEGACY_UNKNOWN tax basis/
    );
  });

  it('creates legacy unknown money without tax basis assumption', () => {
    const val = MoneyDecimal.fromString('25.500');
    const money = legacyUnknownMoney(val, 'TND');
    expect(money.state).toBe('LEGACY_UNKNOWN');
    expect(money.basis).toBe('LEGACY_UNKNOWN');
    expect(money.value!.toString()).toBe('25.500');
  });

  it('enforces immutability on MoneyAmount instances', () => {
    const money = qualifiedMoney(MoneyDecimal.fromString('10.001'), 'TND', 'HT');
    expect(Object.isFrozen(money)).toBeTrue();
  });

  it('correctly identifies MoneyAmount with isMoneyAmount', () => {
    expect(isMoneyAmount(absentMoney('TND'))).toBeTrue();
    expect(isMoneyAmount(zeroMoney('TND'))).toBeTrue();
    expect(isMoneyAmount(qualifiedMoney(MoneyDecimal.fromString('1'), 'TND', 'HT'))).toBeTrue();
    expect(isMoneyAmount(null)).toBeFalse();
    expect(isMoneyAmount(undefined)).toBeFalse();
    expect(isMoneyAmount(123)).toBeFalse();
    expect(isMoneyAmount('123')).toBeFalse();
    expect(isMoneyAmount({ amount: 100 })).toBeFalse();
  });
});

