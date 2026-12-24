import { CURRENCIES, COUNTRY_CURRENCY_MAP, getCurrency } from './geo-currency.registry';

describe('geo currency registry', () => {
  it('matches the backend Money v1 supported currency set', () => {
    const backendCodes = [
      'TND', 'EUR', 'USD', 'GBP', 'CHF', 'CAD', 'MAD', 'DZD', 'LYD', 'KWD',
      'EGP', 'SAR', 'AED', 'QAR', 'XOF', 'XAF', 'NGN', 'ZAR', 'MRU',
    ];
    expect(CURRENCIES.map(({ code }) => code).sort()).toEqual(backendCodes.sort());
  });

  it('maps countries only to currencies present in the supported catalog', () => {
    for (const code of Object.values(COUNTRY_CURRENCY_MAP)) {
      expect(getCurrency(code)).toBeDefined();
    }
    expect(COUNTRY_CURRENCY_MAP['TR']).toBeUndefined();
    expect(COUNTRY_CURRENCY_MAP['BH']).toBeUndefined();
    expect(COUNTRY_CURRENCY_MAP['OM']).toBeUndefined();
  });

  it('does not silently substitute TND for an absent or unsupported code', () => {
    expect(getCurrency(null)).toBeUndefined();
    expect(getCurrency('TRY')).toBeUndefined();
  });
});
