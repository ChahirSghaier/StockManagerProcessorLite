import { dataTableResultsTranslationKey } from './data-table-results-key';
import ar from '../../../assets/i18n/ar.json';

describe('dataTableResultsTranslationKey', () => {
  it('uses the singular and plural forms for French and English', () => {
    expect(dataTableResultsTranslationKey('fr', 1)).toBe('shared.data_table_results_one');
    expect(dataTableResultsTranslationKey('fr', 2)).toBe('shared.data_table_results_other');
    expect(dataTableResultsTranslationKey('en', 1)).toBe('shared.data_table_results_one');
    expect(dataTableResultsTranslationKey('en', 0)).toBe('shared.data_table_results_other');
  });

  it('uses all Arabic cardinal plural categories', () => {
    expect(dataTableResultsTranslationKey('ar', 0)).toBe('shared.data_table_results_zero');
    expect(dataTableResultsTranslationKey('ar', 1)).toBe('shared.data_table_results_one');
    expect(dataTableResultsTranslationKey('ar', 2)).toBe('shared.data_table_results_two');
    expect(dataTableResultsTranslationKey('ar', 5)).toBe('shared.data_table_results_few');
    expect(dataTableResultsTranslationKey('ar', 10)).toBe('shared.data_table_results_few');
    expect(dataTableResultsTranslationKey('ar', 18)).toBe('shared.data_table_results_many');
    expect(dataTableResultsTranslationKey('ar', 100)).toBe('shared.data_table_results_other');
  });

  it('renders Arabic result labels without a Latin plural suffix', () => {
    const counts = [0, 1, 2, 5, 10];
    for (const count of counts) {
      const key = dataTableResultsTranslationKey('ar', count).replace('shared.', '') as keyof typeof ar.shared;
      const label = ar.shared[key].replace('{{count}}', String(count));
      expect(label).not.toContain('s');
    }
  });

  it('falls back to the default language when the locale is invalid', () => {
    expect(dataTableResultsTranslationKey('not_a_locale', 1)).toBe('shared.data_table_results_one');
  });
});
