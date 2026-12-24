import { LocalConfigService } from './local-config.service';
import { currencyForCountry } from '../config/geo-currency.registry';

/**
 * FE-2.2.1 — Tests for LocalConfigService currency initialization.
 *
 * Verifies that markSetupCompleted derives currency from country
 * when no explicit currency is provided, and respects explicit overrides.
 */
describe('LocalConfigService (FE-2.2.1 currency init)', () => {
  let service: LocalConfigService;

  beforeEach(() => {
    // Clear any leftover config from previous tests
    localStorage.removeItem('smp.local.config.v1');
    service = new LocalConfigService();
  });

  afterEach(() => {
    localStorage.removeItem('smp.local.config.v1');
  });

  it('derives TND currency when country is TN and no explicit currency is given', () => {
    service.markSetupCompleted({ country: 'TN' });
    const config = service.config();
    expect(config).toBeTruthy();
    expect(config!.country).toBe('TN');
    expect(config!.currency).toBe('TND');
  });

  it('derives EUR currency when country is FR and no explicit currency is given', () => {
    service.markSetupCompleted({ country: 'FR' });
    const config = service.config();
    expect(config!.country).toBe('FR');
    expect(config!.currency).toBe('EUR');
  });

  it('derives DZD currency when country is DZ and no explicit currency is given', () => {
    service.markSetupCompleted({ country: 'DZ' });
    const config = service.config();
    expect(config!.country).toBe('DZ');
    expect(config!.currency).toBe('DZD');
  });

  it('derives USD currency when country is US and no explicit currency is given', () => {
    service.markSetupCompleted({ country: 'US' });
    const config = service.config();
    expect(config!.country).toBe('US');
    expect(config!.currency).toBe('USD');
  });

  it('respects an explicit currency override even when country has a default', () => {
    service.markSetupCompleted({ country: 'TN', currency: 'EUR' });
    const config = service.config();
    expect(config!.country).toBe('TN');
    expect(config!.currency).toBe('EUR');
  });

  it('defaults to TN when no country is given and derives TND', () => {
    service.markSetupCompleted({});
    const config = service.config();
    expect(config!.country).toBe('TN');
    expect(config!.currency).toBe('TND');
  });

  it('defaults to TN/TND when called with no arguments', () => {
    service.markSetupCompleted();
    const config = service.config();
    expect(config!.country).toBe('TN');
    expect(config!.currency).toBe('TND');
  });

  it('currencyForCountry returns undefined for unknown country codes', () => {
    expect(currencyForCountry('XX')).toBeUndefined();
  });

  it('stores currency as undefined (not silently TND) when country is unknown and no explicit currency', () => {
    service.markSetupCompleted({ country: 'XX' });
    const config = service.config();
    expect(config!.country).toBe('XX');
    // currencyForCountry('XX') returns undefined, so currency should be undefined
    expect(config!.currency).toBeUndefined();
  });
});
