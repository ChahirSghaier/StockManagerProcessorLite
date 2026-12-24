export function parseError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const body = (err as Record<string, unknown>)['error'];
    if (body && typeof body === 'object') {
      return (body as Record<string, unknown>)['message'] as string || fallback;
    }
    return (err as Record<string, unknown>)['message'] as string || fallback;
  }
  return fallback;
}

const STOCK_ERROR_PATTERNS: Array<{ pattern: RegExp; i18nKey: string }> = [
  { pattern: /Location inactive/i, i18nKey: 'stock.error.location_inactive' },
  { pattern: /Location non op[ée]rationnelle/i, i18nKey: 'stock.error.location_not_operational' },
  { pattern: /Location introuvable/i, i18nKey: 'stock.error.location_not_found' },
  { pattern: /Insufficient stock|Stock insuffisant/i, i18nKey: 'stock.error.insufficient_stock' },
  { pattern: /Unknown stock balance/i, i18nKey: 'stock.error.no_balance' },
  { pattern: /Unknown product/i, i18nKey: 'stock.error.unknown_product' },
  { pattern: /Unknown (source |destination )?location/i, i18nKey: 'stock.error.unknown_location' },
  { pattern: /Conversion invalide|non valide pour l.unite/i, i18nKey: 'stock.error.conversion_invalid' },
  { pattern: /Unite non trouvee|Unite non trouv/i, i18nKey: 'stock.error.unit_not_found' },
  { pattern: /Unite ambigue/i, i18nKey: 'stock.error.unit_ambiguous' },
  { pattern: /quantite enti[èe]re requise/i, i18nKey: 'stock.error.integer_required' },
  { pattern: /Invalid adjustment/i, i18nKey: 'stock.error.invalid_adjustment' },
];

export function parseStockMovementError(err: unknown, fallback: string): string {
  const raw = extractRawMessage(err);
  if (!raw) return fallback;

  for (const { pattern, i18nKey } of STOCK_ERROR_PATTERNS) {
    if (pattern.test(raw)) {
      return i18nKey;
    }
  }
  return fallback;
}

function extractRawMessage(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as Record<string, unknown>;
  const body = obj['error'];
  if (body && typeof body === 'object') {
    return ((body as Record<string, unknown>)['message'] as string) || null;
  }
  return (obj['message'] as string) || null;
}
