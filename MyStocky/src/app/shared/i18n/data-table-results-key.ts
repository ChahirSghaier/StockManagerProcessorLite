/** Returns the locale-specific result-count translation key for a table. */
export function dataTableResultsTranslationKey(language: string | null | undefined, count: number): string {
  let category: Intl.LDMLPluralRule;

  try {
    category = new Intl.PluralRules(language || 'fr').select(Math.abs(count));
  } catch {
    category = count === 1 ? 'one' : 'other';
  }

  return `shared.data_table_results_${category}`;
}
