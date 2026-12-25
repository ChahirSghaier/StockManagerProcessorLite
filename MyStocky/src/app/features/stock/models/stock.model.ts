import { PagedResponse } from '../../../core/models/paged-response.model';

export type StockMovementType = 'IN' | 'OUT' | 'TRANSFER' | 'ADJUSTMENT' | 'INITIALIZATION' | 'ENTREE' | 'SORTIE' | 'TRANSFERT' | 'INITIALISATION' | string;

export interface SpringPage<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first?: boolean;
  last?: boolean;
  empty?: boolean;
}

export interface DefaultLocationResponse {
  code: string;
  label: string;
  type: string;
  displayOrder?: number;
}

export interface StockLocationSummary {
  code: string;
  label: string;
  description?: string;
  totalQuantity?: number;
  quantitySummary?: string;
  quantityByBaseUnit?: Record<string, number>;
  productCount: number;
  movementCount: number;
  configured: boolean;
  active: boolean;
  type?: string;
  kind?: string;
  parentCode?: string;
  displayOrder: number;
  childrenCount: number;
}

export interface StockLocationUpdateRequest {
  label?: string;
  code?: string;
  description?: string;
  active?: boolean;
  parentCode?: string;
  displayOrder?: number;
}

export interface CommercialUnitPriceReference {
  unit?: string;
  label?: string;
  priceHt?: number;
  priceTtc?: number;
  vatRate?: number;
}

export interface StockLocationProductQuantity {
  locationCode: string;
  locationLabel: string;
  productId: string;
  sku?: string;
  codeBarres?: string;
  productName: string;
  categorieId?: string;
  unite: string;
  quantity: number;
  baseUnit?: string;
  quantityInBaseUnit?: number;
  quantityDisplay?: string;
  purchaseReferences?: CommercialUnitPriceReference[];
  saleReferences?: CommercialUnitPriceReference[];
  conditioningSummary?: string[];
  lastUpdate?: string;
}

export interface StockMovement {
  id: string;
  produitId?: string;
  sku?: string;
  unite?: string;
  quantite?: number;
  type?: StockMovementType;
  localisationSource?: string;
  localisationDestination?: string;
  origin?: string;
  referenceId?: string;
  referenceNumber?: string;
  factureType?: string;
  factureNature?: string;
  tvaApplicable?: boolean;
  tauxTva?: number;
  notes?: string;
  userId?: string;
  performedBy?: string;
  createdAt?: string;
  uniteSaisie?: string;
  quantiteSaisie?: number;
  quantiteConvertie?: number;
}

export interface StockEntryRequest {
  productId: string;
  locationCode: string;
  quantity: number;
  unit: string;
  reason: string;
  sourceReference?: string;
  supplierId?: string;
  notes?: string;
  idempotencyKey?: string;
}

export interface StockExitRequest {
  productId: string;
  locationCode: string;
  quantity: number;
  unit: string;
  reason: string;
  destinationReference?: string;
  notes?: string;
  idempotencyKey?: string;
}

export interface StockAdjustmentRequest {
  productId: string;
  locationCode: string;
  correctedQuantity?: number;
  quantity?: number;
  unit: string;
  reason: string;
  referenceNumber?: string;
  notes?: string;
  idempotencyKey?: string;
}

export interface StockInitializeRequest {
  productId: string;
  locationCode: string;
  quantity: number;
  unit: string;
  reason?: string;
  notes?: string;
  idempotencyKey?: string;
}

export interface StockAuditMovement {
  id: string;
  produitId?: string;
  productName: string;
  sku?: string;
  categoryId?: string;
  categoryName?: string;
  unite?: string;
  quantite?: number;
  enteredUnit?: string;
  enteredQuantity?: number;
  conversionFactor?: number;
  previousBalance: number | null;
  newBalance: number | null;
  isHistoricalPartial: boolean;
  type?: StockMovementType;
  localisationSource?: string;
  localisationDestination?: string;
  origin?: string;
  reason?: string | null;
  referenceNumber?: string | null;
  sourceReference?: string | null;
  destinationReference?: string | null;
  supplierId?: string | null;
  supplierName?: string | null;
  notes?: string;
  userId?: string;
  performedBy?: string;
  performedByRole?: string | null;
  createdAt?: string;
}

export interface StockAuditSummary {
  totalMovements: number;
  entriesCount: number;
  exitsCount: number;
  adjustmentsCount: number;
  transfersCount: number;
  totalInQty: number;
  totalOutQty: number;
  netAdjustmentQty: number;
  partialRecordsCount: number;
}

export interface StockAuditFacets {
  types: string[];
  origins: string[];
  users: string[];
  locations: Array<{ code: string; label: string }>;
  categories: Array<{ id: string; name: string }>;
  products: Array<{ id: string; name: string; sku: string }>;
}

export interface StockAuditFilter {
  dateFrom?: string;
  dateTo?: string;
  productId?: string;
  categoryId?: string;
  user?: string;
  type?: string;
  locationCode?: string;
  origin?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface StockAuditResponse {
  content: StockAuditMovement[];
  page: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
  summary: StockAuditSummary;
  facets: StockAuditFacets;
}

export interface BalanceInfo {
  previousBalance: number;
  newBalance: number;
  version: number;
}

export interface StockBalanceInfo {
  previousBalance: number;
  newBalance: number;
  version: number;
}

export interface StockMutationBaseResponse {
  success: boolean;
  requestId: string;
  productId: string;
  quantity: number;
  unit: string;
  timestamp: string;
  executedBy: string;
  intentLogId: string;
}

export interface StockEntryResponse extends StockMutationBaseResponse {
  movementId: string;
  locationCode: string;
  previousBalance: number;
  newBalance: number;
  reason: string;
  sourceReference: string | null;
  balance: BalanceInfo;
}

export interface StockExitResponse extends StockMutationBaseResponse {
  movementId: string;
  locationCode: string;
  previousBalance: number;
  newBalance: number;
  reason: string;
  destinationReference: string | null;
  balance: BalanceInfo;
}

export interface StockInitializeResponse extends StockMutationBaseResponse {
  movementId: string;
  locationCode: string;
  balance: BalanceInfo;
}

export interface StockTransferResponse extends StockMutationBaseResponse {
  transferId: string;
  outMovementId: string;
  inMovementId: string;
  sourceLocation: string;
  destinationLocation: string;
  sourceBalanceBefore: number;
  sourceBalanceAfter: number;
  destBalanceBefore: number;
  destBalanceAfter: number;
}

export interface StockMovementResult {
  success: boolean;
  requestId?: string;
  movementId?: string;
  productId?: string;
  locationCode?: string;
  quantity?: number;
  unit?: string;
  previousBalance?: number;
  newBalance?: number;
  reason?: string;
  sourceReference?: string;
  destinationReference?: string;
  balance?: BalanceInfo;
  timestamp?: string;
  executedBy?: string;
  intentLogId?: string;
}

export interface StockMovementFilter {
  page?: number;
  size?: number;
  source?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface LocationProductsFilter {
  page?: number;
  size?: number;
  sku?: string;
  categorie?: string;
  minQuantity?: number;
  sortBy?: 'sku' | 'categorie' | 'quantite';
  sortOrder?: 'asc' | 'desc';
}

export function locationTypeIcon(type?: string, kind?: string): string {
  if (kind === 'DEPARTMENT') return 'assets/files/rayon.svg';
  if (kind === 'STORAGE_AREA') return 'assets/files/sous_zone.svg';
  switch (String(type || '').toUpperCase()) {
    case 'STORE':
    case 'MAGASIN':
      return 'assets/files/magasin.svg';
    case 'HOME':
    case 'DOMICILE':
      return 'assets/files/domicile.svg';
    case 'RESERVE':
    case 'DEPOT':
    case 'WAREHOUSE':
    case 'ENTREPOT':
      return 'assets/files/entrepot.svg';
    case 'AISLE':
    case 'RAYON':
      return 'assets/files/rayon.svg';
    case 'SUB_ZONE':
    case 'SOUS_ZONE':
      return 'assets/files/sous_zone.svg';
    case 'VEHICLE': return 'assets/files/palette.svg';
    case 'CUSTOM': return 'assets/files/domicile.svg';
    default: return 'assets/files/magasin.svg';
  }
}

export function locationNodeIcon(type?: string, kind?: string, depth?: number): string | null {
  if (kind === 'DEPARTMENT' || kind === 'STORAGE_AREA') {
    return locationTypeIcon(type, kind);
  }
  if (depth === 0 || ['STORE', 'MAGASIN', 'HOME', 'DOMICILE', 'RESERVE', 'DEPOT', 'WAREHOUSE', 'ENTREPOT', 'AISLE', 'RAYON', 'SUB_ZONE', 'SOUS_ZONE'].includes(String(type || '').toUpperCase())) {
    return locationTypeIcon(type, kind);
  }
  if (depth === 1) return 'assets/files/rayon.svg';
  if (depth === 2) return 'assets/files/sous_zone.svg';
  return null;
}

export function locationNameKey(type?: string): string {
  switch (String(type || '').toUpperCase()) {
    case 'STORE':
    case 'MAGASIN':
      return 'stock.location_names.store';
    case 'RESERVE':
    case 'DEPOT':
      return 'stock.location_names.reserve';
    case 'VEHICLE':
    case 'TRANSIT':
      return 'stock.location_names.vehicle';
    case 'CUSTOM':
      return 'stock.location_names.custom';
    case 'HOME':
    case 'DOMICILE':
      return 'stock.location_names.home';
    case 'AISLE':
    case 'RAYON':
      return 'stock.location_names.aisle';
    case 'SHELF':
      return 'stock.location_names.shelf';
    case 'WAREHOUSE':
    case 'SAV':
      return 'stock.location_names.warehouse';
    default:
      return '';
  }
}

export function springPageToPagedResponse<T>(page: SpringPage<T> | null | undefined): PagedResponse<T> {
  const safePage = page?.number ?? 0;
  const safeSize = page?.size ?? 20;
  const totalElements = page?.totalElements ?? 0;
  const totalPages = page?.totalPages ?? 0;
  return {
    content: page?.content ?? [],
    page: safePage,
    pageSize: safeSize,
    totalElements,
    totalPages,
    hasNext: safePage + 1 < totalPages,
    hasPrevious: safePage > 0,
  };
}
