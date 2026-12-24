/**
 * SMP Lite — Geo-Currency Registry
 * ──────────────────────────────────────────────────
 * Frontend display metadata aligned with the backend CurrencyRegistry and
 * Money scale policy. Only backend-supported currencies may be configured.
 *
 * To add a new currency:  add an entry to CURRENCIES.
 * Country defaults must reference a currency supported by the backend.
 */

// ─── Currency Definition ─────────────────────────
export interface CurrencyDefinition {
  /** ISO 4217 code (e.g. "TND") */
  readonly code: string;
  /** Short local symbol shown next to amounts (e.g. "DT") */
  readonly symbol: string;
  /** Native symbol used in forms / unicode display (e.g. "د.ت") */
  readonly nativeSymbol: string;
  /** Full name for display in selectors */
  readonly label: string;
  /** BCP-47 locale for Intl.NumberFormat (e.g. "fr-TN") */
  readonly locale: string;
  /** Number of decimal digits (3 for TND/LYD, 2 for most others) */
  readonly decimals: number;
}

// ─── Currency Registry ───────────────────────────
export const CURRENCIES: ReadonlyArray<CurrencyDefinition> = [
  { code: 'TND', symbol: 'DT',  nativeSymbol: 'د.ت',  label: 'Dinar tunisien',     locale: 'fr-TN', decimals: 3 },
  { code: 'DZD', symbol: 'DA',  nativeSymbol: 'د.ج',  label: 'Dinar algérien',     locale: 'fr-DZ', decimals: 2 },
  { code: 'MAD', symbol: 'DH',  nativeSymbol: 'د.م.', label: 'Dirham marocain',    locale: 'fr-MA', decimals: 2 },
  { code: 'LYD', symbol: 'LD',  nativeSymbol: 'د.ل',  label: 'Dinar libyen',       locale: 'ar-LY', decimals: 3 },
  { code: 'EGP', symbol: 'E£',  nativeSymbol: 'ج.م',  label: 'Livre égyptienne',   locale: 'ar-EG', decimals: 2 },
  { code: 'MRU', symbol: 'UM',  nativeSymbol: 'أ.م',  label: 'Ouguiya mauritanien', locale: 'ar-MR', decimals: 2 },
  { code: 'EUR', symbol: '€',   nativeSymbol: '€',    label: 'Euro',               locale: 'fr-FR', decimals: 2 },
  { code: 'USD', symbol: '$',   nativeSymbol: '$',    label: 'Dollar américain',   locale: 'en-US', decimals: 2 },
  { code: 'GBP', symbol: '£',   nativeSymbol: '£',    label: 'Livre sterling',     locale: 'en-GB', decimals: 2 },
  { code: 'SAR', symbol: 'SR',  nativeSymbol: 'ر.س',  label: 'Riyal saoudien',     locale: 'ar-SA', decimals: 2 },
  { code: 'AED', symbol: 'AED', nativeSymbol: 'د.إ',  label: 'Dirham émirati',     locale: 'ar-AE', decimals: 2 },
  { code: 'QAR', symbol: 'QR',  nativeSymbol: 'ر.ق',  label: 'Riyal qatari',       locale: 'ar-QA', decimals: 2 },
  { code: 'XOF', symbol: 'CFA', nativeSymbol: 'CFA',  label: 'Franc CFA (BCEAO)',  locale: 'fr-SN', decimals: 0 },
  { code: 'XAF', symbol: 'FCFA',nativeSymbol: 'FCFA', label: 'Franc CFA (BEAC)',   locale: 'fr-CM', decimals: 0 },
  { code: 'CHF', symbol: 'Fr.', nativeSymbol: 'CHF',  label: 'Franc suisse',       locale: 'fr-CH', decimals: 2 },
  { code: 'CAD', symbol: 'CA$', nativeSymbol: '$CA',  label: 'Dollar canadien',    locale: 'en-CA', decimals: 2 },
  { code: 'KWD', symbol: 'KD',  nativeSymbol: 'د.ك',  label: 'Dinar koweïtien',    locale: 'ar-KW', decimals: 3 },
  { code: 'NGN', symbol: '₦',   nativeSymbol: '₦',    label: 'Naira nigérian',     locale: 'en-NG', decimals: 2 },
  { code: 'ZAR', symbol: 'R',   nativeSymbol: 'R',    label: 'Rand sud-africain',  locale: 'en-ZA', decimals: 2 },
];

/** Fast lookup by ISO code */
export const CURRENCY_BY_CODE: ReadonlyMap<string, CurrencyDefinition> =
  new Map(CURRENCIES.map((c) => [c.code, c]));

/** Initial selection in setup; never used to replace a missing persisted currency. */
export const DEFAULT_CURRENCY_CODE = 'TND';

// ─── Country → Currency Mapping ──────────────────
/**
 * Maps ISO 3166-1 alpha-2 country codes to ISO 4217 currency codes.
 * This is the ONLY place to maintain this mapping.
 */
export const COUNTRY_CURRENCY_MAP: Readonly<Record<string, string>> = {
  // Maghreb & North Africa
  TN: 'TND', DZ: 'DZD', MA: 'MAD', LY: 'LYD', EG: 'EGP', MR: 'MRU',
  // Gulf
  SA: 'SAR', AE: 'AED', QA: 'QAR', KW: 'KWD',
  // Eurozone
  FR: 'EUR', DE: 'EUR', IT: 'EUR', ES: 'EUR', PT: 'EUR', BE: 'EUR',
  NL: 'EUR', GR: 'EUR', AT: 'EUR', FI: 'EUR', IE: 'EUR', LU: 'EUR',
  CY: 'EUR', MT: 'EUR', SK: 'EUR', SI: 'EUR', EE: 'EUR', LV: 'EUR', LT: 'EUR',
  // Switzerland
  CH: 'CHF',
  // Americas
  US: 'USD', CA: 'CAD',
  // UK
  GB: 'GBP',
  // CFA zones (West Africa)
  SN: 'XOF', CI: 'XOF', BF: 'XOF', ML: 'XOF', NE: 'XOF', TG: 'XOF', BJ: 'XOF', GW: 'XOF',
  // CFA zones (Central Africa)
  CM: 'XAF', GA: 'XAF', TD: 'XAF', CG: 'XAF', CF: 'XAF', GQ: 'XAF',
  // West & Southern Africa
  NG: 'NGN', ZA: 'ZAR',
};

/** VAT defaults per country (most common rate) */
export const COUNTRY_VAT_MAP: Readonly<Record<string, number>> = {
  TN: 19, DZ: 19, MA: 20, LY: 0, EG: 14, MR: 16,
  SA: 15, AE: 5, QA: 0, KW: 0,
  CH: 8.1,
  FR: 20, DE: 19, IT: 22, ES: 21, PT: 23, BE: 21,
  CA: 5, US: 0, GB: 20,
  TR: 20,
  SN: 18, CI: 18, CM: 19.25,
  NG: 7.5, ZA: 15,
};

// ─── Helpers ─────────────────────────────────────
/** Returns the default currency code for a country, or undefined */
export function currencyForCountry(countryCode: string): string | undefined {
  const code = COUNTRY_CURRENCY_MAP[countryCode.trim().toUpperCase()];
  return code && CURRENCY_BY_CODE.has(code) ? code : undefined;
}

/** Returns the default VAT rate for a country, fallback 19 */
export function vatForCountry(countryCode: string): number {
  return COUNTRY_VAT_MAP[countryCode] ?? 19;
}

/** Returns metadata only for a currency explicitly supported by the frontend/backend contract. */
export function getCurrency(code: string | null | undefined): CurrencyDefinition | undefined {
  const normalized = code?.trim().toUpperCase();
  return normalized ? CURRENCY_BY_CODE.get(normalized) : undefined;
}
