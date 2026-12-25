export type CommercialUnit = 'PIECE' | 'PAQUET' | 'PACKET' | 'CARTON' | 'PALETTE' | 'KILOGRAMME' | 'GRAMME' | 'LITRE' | 'MILLILITRE' | (string & {});

export { STOCK_UNITS, StockUnit, normalizeUnit, toUiUnit, toBackendUnit, unitKey } from '../../../core/models/stock-unit.enum';
import { toUiUnit } from '../../../core/models/stock-unit.enum';
import { MoneyAmount } from '../../../core/models/money.model';
import { resolveUnitFactors } from '../../../core/utils/unit-conversion';

export interface UnitConversionRule {
  fromUnit: string;
  fromUnitLabel?: string;
  toUnit: string;
  toUnitLabel?: string;
  factor: number;
  factorToBase?: number;
}

export interface ProductUnitHierarchy {
  baseUnit: string;
  baseUnitLabel?: string;
  rules: UnitConversionRule[];
  availableUnits: string[];
  salePrices: Record<string, number>;
  purchasePrices: Record<string, number>;
  unitPricingSchemaVersion?: number;
  currencyCode?: string;
  salePricesExact?: Record<string, string>;
  salePriceAmountsByUnit?: Record<string, MoneyAmount>;
  purchasePricesExact?: Record<string, string>;
  purchasePricesStatus?: 'AVAILABLE' | 'ABSENT' | 'LEGACY_UNKNOWN' | 'TAX_CONFIGURATION_UNAVAILABLE' | string;
  conditioningSummary?: string[];
  salesAllowedUnits?: string[];
  defaultSaleUnit?: string;
}

export interface UnitStockView {
  unit: string;
  label: string;
  quantity: number;
  factorToBase?: number;
}

export interface StockAvailability {
  produitId: string;
  baseUnit: string;
  baseUnitLabel?: string;
  quantityInBase: number;
  localisation?: string;
  views: UnitStockView[];
  displaySummary: string;
}

export interface PackagingTier {
  unit: string;
  label?: string;
  enabled: boolean;
  parentUnit: string;
  factor: number;
  factorToBase?: number;
}

export interface ProductComposition {
  baseUnit: string;
  carton: {
    enabled: boolean;
    quantityInBase: number;
  };
  palette: {
    enabled: boolean;
    quantityInCartons: number;
    quantityInBase?: number;
  };
  customTiers?: PackagingTier[];
}

export interface CompositionValidationIssue {
  field: string;
  rule: string;
  messageKey: string;
  params?: Record<string, string | number>;
}

export interface CompositionValidationResult {
  valid: boolean;
  issues: CompositionValidationIssue[];
  fieldErrors: Record<string, string>;
}

export interface IndicativePriceCalculation {
  unit: string;
  factorToBase: number;
  basePrice: number;
  indicativePrice: number;
  formula: string;
  isOverridden: boolean;
  configuredPrice?: number;
}

export interface UpdateProductUnitHierarchyRequest {
  baseUnit: string;
  rules: Array<{ fromUnit: string; toUnit: string; factor: number }>;
  salePrices?: Record<string, number | string>;
  purchasePrices?: Record<string, number | string>;
  qualifyLegacyPrices?: boolean;
}

export function unitLabel(unit?: string): string {
  const ui = toUiUnit(unit);
  return (
    {
      PIECE: 'Pièce',
      PAQUET: 'Paquet',
      PACKET: 'Paquet',
      CARTON: 'Carton',
      PALETTE: 'Palette',
      KILOGRAMME: 'Kg',
      GRAMME: 'Gramme',
      LITRE: 'Litre',
      MILLILITRE: 'Millilitre',
    } as Record<string, string>
  )[String(ui)] ?? String(ui);
}

export function unitIcon(unit?: string): string {
  const normalized = String(unit || 'piece').trim().toLowerCase();
  const map: Record<string, string> = {
    piece: 'assets/files/piece.svg',
    paquet: 'icon_paquet.ico',
    packet: 'icon_paquet.ico',
    carton: 'assets/files/carton.svg',
    palette: 'assets/files/palette.svg',
    kg: 'icon_kg.ico',
    g: 'icon_g.ico',
    l: 'icon_l.ico',
    ml: 'icon_ml.ico',
  };
  const icon = map[normalized];
  return icon?.startsWith('assets/') ? icon : 'assets/unities/' + (icon ?? 'icon_piece.ico');
}

export function getProductBaseUnit(product?: ProductSummary | null): string {
  if (!product) return 'PIECE';
  if (product.unitHierarchy?.baseUnit) return toUiUnit(product.unitHierarchy.baseUnit);
  return toUiUnit(product.unit);
}

export function getProductAvailableUnits(product?: ProductSummary | null): string[] {
  const units = new Set<string>();
  if (!product) return ['PIECE'];
  const addUnit = (unit?: string | null) => {
    if (!unit) return;
    units.add(toUiUnit(unit));
  };

  addUnit(product.unit);
  addUnit(product.unitHierarchy?.baseUnit);
  product.unitHierarchy?.availableUnits?.forEach(addUnit);
  Object.keys(product.stockByUnit ?? {}).forEach(addUnit);

  if (units.size === 0) units.add('PIECE');
  return Array.from(units);
}

export function getProductUnitFactorMap(product?: ProductSummary | null): Record<string, number> {
  if (!product?.unitHierarchy) return {};
  const hierarchy = product.unitHierarchy;
  const factors = resolveUnitFactors(hierarchy.rules, hierarchy.baseUnit);
  return factors ? Object.fromEntries(factors) : {};
}

export function findProductUnitStock(product: ProductSummary | null, unit: string): ProductUnitStock | null {
  if (!product?.stockByUnit) return null;
  const normalized = toUiUnit(unit);
  return product.stockByUnit[normalized]
    ?? Object.entries(product.stockByUnit).find(([key]) => toUiUnit(key) === normalized)?.[1]
    ?? null;
}

export function getProductStockForUnit(product: ProductSummary | null, unit: string): ProductUnitStock | null {
  const normalizedUnit = toUiUnit(unit);
  const directStock = findProductUnitStock(product, normalizedUnit);
  if (directStock) return directStock;
  const baseUnit = getProductBaseUnit(product);
  const baseStock = findProductUnitStock(product, baseUnit);
  const factorMap = getProductUnitFactorMap(product);
  const factor = factorMap[normalizedUnit];
  if (!baseStock || factor == null || factor <= 0) return null;

  return {
    ...baseStock,
    unit: normalizedUnit,
    totalQuantity: baseStock.totalQuantity / factor,
    locations: baseStock.locations.map((location) => ({
      ...location,
      quantity: location.quantity / factor,
    })),
  };
}

export interface ProductUnitRatios {
  piecesPerPacket?: number;
  packetsPerCarton?: number;
  piecesPerCarton?: number;
  cartonsPerPalette?: number;
}

export interface ProductTaxConfig {
  vatEnabled: boolean;
  vatRate: number;
  purchaseVatIncluded?: boolean;
}

export interface ProductPricingConfig {
  /** Explicit backend HT projection; never reconstructed from prixAchat in the UI. */
  purchaseHt?: number;
  /** Backend prixVente, whose historical API semantics are HT. */
  saleHt?: number;
  /** Available only when the backend supplies a trustworthy TTC value. */
  purchaseTtc?: number | null;
  saleTtc?: number | null;
  marginRate?: number;
  currency?: string | null;
  lastUpdatedAt?: string;
  tax?: ProductTaxConfig;
  ratios?: ProductUnitRatios;
  pricingSchemaVersion?: 1 | 2;
  purchaseReferenceHt?: ProductMoneyV2Price | null;
  saleReferenceTtc?: ProductMoneyV2Price | null;
  historicalLegacy?: ProductHistoricalPricingSnapshot | null;
  saleHtProjection?: ProductSaleHtProjection | null;
  purchaseAgentTtc?: ProductMoneyV2Price | null;
  purchaseAgentTtcStatus?: ProductAgentPurchasePriceStatus;
  purchaseTaxProjection?: ProductPurchaseTaxProjection | null;
}

export type ProductMoneyV2Basis = 'HT' | 'TTC';

export const PRODUCT_MONEY_V2_CURRENCY_SCALES: Readonly<Record<string, number>> = Object.freeze({
  TND: 3, LYD: 3, KWD: 3,
  EUR: 2, USD: 2, GBP: 2, CHF: 2, CAD: 2, MAD: 2, DZD: 2, EGP: 2,
  SAR: 2, AED: 2, QAR: 2, NGN: 2, ZAR: 2, MRU: 2,
  XOF: 0, XAF: 0,
});

export interface ProductMoneyV2Price {
  amountMinor: string;
  currencyCode: string;
  currencyScale: number;
  priceBasis: ProductMoneyV2Basis;
  scalePolicyVersion: 'money-scale-v1';
}

export interface ProductHistoricalPricingSnapshot {
  purchaseAmount: string | null;
  purchaseBasis: 'LEGACY_UNKNOWN';
  saleAmount: string | null;
  saleBasis: 'HT';
  currencyCode: string | null;
}

export interface ProductSaleHtProjection {
  saleHt: ProductMoneyV2Price;
  appliedTaxRate: string;
  roundingMode: 'HALF_UP';
  recalculatedTtcAmount: string;
  reproducesReferenceTtc: boolean;
}

export interface ProductMoneyV2PricingResponse {
  schemaVersion: 1 | 2;
  purchaseReferenceHt: ProductMoneyV2Price | null;
  purchaseAgentTtc?: ProductMoneyV2Price | null;
  purchaseAgentTtcStatus?: ProductAgentPurchasePriceStatus;
  purchaseTaxProjection?: ProductPurchaseTaxProjection | null;
  saleReferenceTtc: ProductMoneyV2Price | null;
  historicalLegacy: ProductHistoricalPricingSnapshot | null;
  saleHtProjection: ProductSaleHtProjection | null;
}

export type ProductAgentPurchasePriceStatus =
  | 'AVAILABLE'
  | 'ABSENT'
  | 'LEGACY_BASIS_UNKNOWN'
  | 'TAX_CONFIGURATION_UNAVAILABLE';

export interface ProductPurchaseTaxProjection {
  taxCode: string;
  appliedTaxRate: string;
  fiscalProfileId: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  roundingMode: 'EXACT';
}

export interface ProductStockConfig {
  minimumStock?: number;
  alertStock?: number;
  reorderQuantity?: number;
}

export interface ProductInitialStockRequest {
  unite?: string;
  quantiteDelta: number;
  quantiteMin?: number;
  quantiteMax?: number;
  localisation?: string;
  operationType?: 'INITIALIZATION' | 'INITIALISATION' | 'INIT' | string;
  notes?: string;
}

export interface ProductLocationStock {
  code: string;
  label: string;
  quantity: number;
}

export interface ProductUnitStock {
  unit: CommercialUnit | string;
  totalQuantity: number;
  status?: string;
  primaryLocation?: string;
  locations: ProductLocationStock[];
}

export interface ProductReferenceSummary {
  id?: string;
  type: string;
  code: string;
  brandOrSource?: string;
  isPrimary?: boolean;
  notes?: string;
}

export interface ProductSupplierSummary {
  name: string;
  code?: string;
  leadTimeDays?: number;
  lastPurchasePrice?: number;
}

export interface ProductCompatibilitySummary {
  id?: string;
  label?: string;
  target?: string;
  notes?: string;
}

export interface ProductSummary {
  id: string;
  designation: string;
  reference?: string;
  sku?: string;
  codeBarres?: string;
  brandId?: string;
  brandName?: string;
  attributs?: Record<string, unknown>;
  references?: ProductReferenceSummary[];
  fournisseurs?: ProductSupplierSummary[];
  compatibilities?: ProductCompatibilitySummary[];
  sectors?: string[];
  category?: string;
  categoryId?: string;
  unit?: CommercialUnit;
  /** Qualified sale TTC reference only. Raw historical values live in salePriceAmount. */
  salePrice?: number | null;
  /** Qualified purchase HT reference only. Raw historical values live in purchasePriceAmount. */
  purchasePrice?: number | null;
  purchasePriceAmount?: MoneyAmount | null;
  purchasePriceDisplayStatus?: ProductAgentPurchasePriceStatus;
  salePriceAmount?: MoneyAmount | null;
  stockTotal?: number;
  valeurStock?: number | string;
  valeurCommerciale?: number | string;
  status?: string;
  active?: boolean;
  description?: string;
  barcode?: string;
  imageIds?: string[];
  imageUrl?: string;
  stockByUnit?: Record<string, ProductUnitStock>;
  conditioningSummary?: string[];
  unitHierarchy?: ProductUnitHierarchy;
  pricingSchemaVersion?: 1 | 2;
  pricing?: ProductPricingConfig;
  moneyV2Pricing?: ProductMoneyV2PricingResponse;
  stockConfig?: ProductStockConfig;
  taxCode?: string;
  taxName?: string;
}

export interface EffectiveUnitRules {
  allowedUnits: string[];
  defaultUnit: string;
  stockLimitedMode: boolean;
  lockedUnit: boolean;
}

export interface UnitContextRequest {
  clientId?: string;
  channel?: string;
  stockByUnit?: Record<string, number>;
}

export interface PricingRules {
  unitPrices: Record<string, number>;
  defaultUnit: string;
  unitPrice: number | null;
  pricingSource: string;
}
export interface DiscountRules {
  percentDiscount: number;
  fixedDiscount: number;
  finalUnitPrice: number;
  discountSource: string;
}
export interface StockRules {
  stockByUnit: Record<string, number>;
  reservedByUnit: Record<string, number>;
  sellableByUnit: Record<string, number>;
  stockLimited: boolean;
  stockSource: string;
}

export interface ProductContext {
  hierarchy: ProductUnitHierarchy;
  unitRules: EffectiveUnitRules;
  pricingRules: PricingRules;
  discountRules: DiscountRules;
  stockRules: StockRules;
}

export interface LocationStockInfo {
  code: string;
  label: string;
  unit: string;
  quantity: number;
}

export interface InvoiceProductContext {
  product: ProductSummary;
  availableLocations?: LocationStockInfo[];
  defaultLocation?: string;
}

export interface TaxDefinitionResponse {
  code: string;
  name: string;
  rate: number;
}

export interface ProductCreateRequest {
  sku: string;
  nom: string;
  description?: string;
  categorieId: string;
  taxCode?: string;
  prix: {
    prixAchat: number;
    prixVente: number;
    tvaApplicable: boolean;
    tauxTva: number;
    tvaInclusePrixAchat?: boolean;
    devise: string;
  };
  codeBarres?: string;
  attributs?: Record<string, unknown>;
  stock?: Record<string, ProductInitialStockRequest>;
}

export interface ProductPricingUpdateRequest {
  produitId?: string;
  prixAchat?: number;
  prixVente?: number;
  devise?: string;
  tvaInclusePrixAchat?: boolean;
  motif?: string;
}

export interface ProductActivity {
  id: string;
  productId: string;
  productName: string;
  sku?: string;
  type: 'CREATED' | 'UPDATED' | 'DELETED' | 'STOCK_ADJUSTMENT' | 'MOVEMENT';
  description: string;
  timestamp: string;
  user?: string;
}
