const TAX_CODE_LABELS: Readonly<Record<string, string>> = {
  TVA_19: 'financial_breakdown.tax_codes.TVA_19',
  TVA_13: 'financial_breakdown.tax_codes.TVA_13',
  TVA_7: 'financial_breakdown.tax_codes.TVA_7',
  EXO_0: 'financial_breakdown.tax_codes.EXO_0',
  ZERO_0: 'financial_breakdown.tax_codes.ZERO_0',
  NA_0: 'financial_breakdown.tax_codes.NA_0',
};

export function taxNameLabel(taxName?: string | null, taxCode?: string | null): string {
  const localizedLabel = taxCode ? TAX_CODE_LABELS[taxCode] : undefined;
  return localizedLabel ?? taxName ?? taxCode ?? 'financial_breakdown.vat';
}
