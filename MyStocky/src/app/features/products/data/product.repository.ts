import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { ProductListQuery } from '../models/product-list-query.model';
import { InvoiceProductContext, ProductAgentPurchasePriceStatus, ProductContext, ProductCreateRequest, ProductHistoricalPricingSnapshot, ProductMoneyV2Basis, ProductMoneyV2Price, ProductMoneyV2PricingResponse, ProductPricingUpdateRequest, ProductPurchaseTaxProjection, ProductSummary, ProductUnitHierarchy, ProductUnitStock, ProductLocationStock, ProductSaleHtProjection, PRODUCT_MONEY_V2_CURRENCY_SCALES, StockAvailability, TaxDefinitionResponse, UnitContextRequest, UpdateProductUnitHierarchyRequest, toUiUnit } from '../models/product.model';
import { MoneyAmount, qualifiedMoney, legacyUnknownMoney, absentMoney } from '../../../core/models/money.model';
import { MoneyDecimal } from '../../../core/utils/money-decimal';

export interface ProductPage {
  content: ProductSummary[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

interface BackendProductPage<T> {
  content?: T[];
  page?: number;
  pageSize?: number;
  totalElements?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
  number?: number;
  size?: number;
}

interface BackendProductSummary {
  id?: string;
  sku?: string;
  nom?: string;
  description?: string;
  categorie?: string;
  categorieId?: string;
  prixVente?: number | string;
  stockTotal?: number;
  valeurStock?: number | string;
  valeurCommerciale?: number | string;
  statut?: string;
  actif?: boolean;
  codeBarres?: string;
  images?: string[];
  attributs?: Record<string, unknown>;
  brandId?: string;
  brandName?: string;
  references?: Array<{ id?: string; type?: string; code?: string; brandOrSource?: string; isPrimary?: boolean; notes?: string }>;
  fournisseurs?: Array<{ name?: string; code?: string; leadTimeDays?: number; lastPurchasePrice?: number }>;
  compatibilities?: Array<{ id?: string; label?: string; target?: string; notes?: string }>;
  sectors?: string[];
  conditioningSummary?: string[];
  unitHierarchy?: BackendUnitHierarchy;
  stock?: Record<string, BackendStockInfo>;
  taxCode?: string;
  taxName?: string;
  pricing?: {
    prixAchat?: number | string;
    prixAchatHt?: number | string;
    prixVente?: number | string;
    prixVenteTaxe?: number | string;
    margePercentage?: number;
    tvaInclusePrixAchat?: boolean;
    tvaApplicable?: boolean;
    tauxTva?: number;
    taxCode?: string;
    taxName?: string;
    devise?: string;
    dateLastUpdate?: string;
    pricingSchemaVersion?: number;
    purchaseAgentTtc?: ProductMoneyV2Price | null;
    purchaseAgentTtcStatus?: ProductAgentPurchasePriceStatus;
    purchaseTaxProjection?: ProductPurchaseTaxProjection | null;
    purchaseReferenceHt?: ProductMoneyV2Price | null;
    saleReferenceTtc?: ProductMoneyV2Price | null;
    historicalLegacy?: ProductHistoricalPricingSnapshot | null;
    saleHtProjection?: ProductSaleHtProjection | null;
  };
}

const INT64_MIN = -9223372036854775808n;
const INT64_MAX = 9223372036854775807n;

interface BackendStockInfo {
  unite?: string;
  quantiteActuelle?: number | string;
  statut?: string;
  localisation?: string;
  quantitesParLocalisation?: Record<string, number | string>;
}

interface BackendUnitHierarchy {
  baseUnit?: string;
  baseUnitLabel?: string;
  rules?: Array<{
    fromUnit?: string;
    fromUnitLabel?: string;
    toUnit?: string;
    toUnitLabel?: string;
    factor?: number | string;
    factorToBase?: number | string;
  }>;
  availableUnits?: string[];
  salePrices?: Record<string, number | string | null>;
  purchasePrices?: Record<string, number | string | null>;
  unitPricingSchemaVersion?: number;
  currencyCode?: string;
  salePriceMoneyByUnit?: Record<string, BackendUnitMoney>;
  purchasePriceMoneyByUnit?: Record<string, BackendUnitMoney>;
  purchasePricesStatus?: string;
  conditioningSummary?: string[];
  salesAllowedUnits?: string[];
  defaultSaleUnit?: string;
}

interface BackendUnitMoney {
  amountMinor?: string;
  currencyCode?: string;
  currencyScale?: number;
  priceBasis?: string;
  scalePolicyVersion?: string;
}

interface BackendLocationStockInfo {
  code?: string;
  label?: string;
  unit?: string;
  quantity?: number;
}

interface BackendInvoiceProductContext {
  id?: string;
  sku?: string;
  nom?: string;
  description?: string;
  codeBarres?: string;
  categorie?: string;
  categorieId?: string;
  pricing?: BackendProductSummary['pricing'];
  stock?: BackendProductSummary['stock'];
  stockTotal?: number;
  unitHierarchy?: BackendUnitHierarchy;
  images?: string[];
  attributs?: Record<string, unknown>;
  statut?: string;
  actif?: boolean;
  conditioningSummary?: string[];
  availableLocations?: BackendLocationStockInfo[];
  defaultLocation?: string;
}

interface BackendStockAvailability {
  produitId?: string;
  baseUnit?: string;
  baseUnitLabel?: string;
  quantityInBase?: number | string;
  localisation?: string;
  views?: Array<{
    unit?: string;
    label?: string;
    quantity?: number | string;
    factorToBase?: number | string;
  }>;
  displaySummary?: string;
}

@Injectable({ providedIn: 'root' })
export class ProductRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  search(query = '', page = 0, size = 20): Observable<ProductPage> {
    const normalizedQuery = query.trim();
    if (normalizedQuery) {
      const params = new HttpParams().set('q', normalizedQuery).set('page', page).set('pageSize', size);
      return this.http
        .get<BackendProductPage<BackendProductSummary>>(this.api.url('/produits/search'), { params })
        .pipe(map((response) => this.mapPage(response, size)));
    }

    const params = new HttpParams().set('page', page).set('pageSize', size).set('sortBy', 'dateCreation').set('sortOrder', 'DESC');
    return this.http
      .get<BackendProductPage<BackendProductSummary>>(this.api.url('/produits'), { params })
      .pipe(map((response) => this.mapPage(response, size)));
  }

  listByQuery(query: ProductListQuery): Observable<ProductPage> {
    const statut = query.stockStatus && query.stockStatus !== 'all'
      ? this.mapStockStatus(query.stockStatus) : undefined;
    const params = QueryParamsBuilder.from(query, {
      categoryId: query.categoryId,
      statut,
      brand: query.brand,
      sortBy: query.sortBy ?? query.sort,
      sortOrder: query.sortOrder ?? query.direction,
    });
    return this.http
      .get<BackendProductPage<BackendProductSummary>>(this.api.url('/produits'), { params })
      .pipe(map((response) => this.mapPage(response, query.pageSize)));
  }


  getById(productId: string): Observable<ProductSummary> {
    return this.http
      .get<BackendProductSummary>(this.api.url(`/produits/${productId}`))
      .pipe(map((product) => this.mapProduct(product)));
  }

  getPricingV2(productId: string): Observable<ProductMoneyV2PricingResponse> {
    return this.http
      .get<unknown>(this.api.url(`/produits/${encodeURIComponent(productId)}/pricing-v2`))
      .pipe(map((response) => this.validatePricingV2Response(response)));
  }

  replacePricingV2(
    productId: string,
    request: Pick<ProductMoneyV2PricingResponse, 'purchaseReferenceHt' | 'saleReferenceTtc'>,
  ): Observable<ProductMoneyV2PricingResponse> {
    const purchaseReferenceHt = this.validateMoneyV2Price(request.purchaseReferenceHt, 'HT');
    const saleReferenceTtc = this.validateMoneyV2Price(request.saleReferenceTtc, 'TTC');
    return this.http
      .put<unknown>(this.api.url(`/produits/${encodeURIComponent(productId)}/pricing-v2`), {
        purchaseReferenceHt,
        saleReferenceTtc,
      })
      .pipe(map((response) => this.validatePricingV2Response(response)));
  }

  applyPricingV2(product: ProductSummary, response: ProductMoneyV2PricingResponse): ProductSummary {
    const pricing = this.validatePricingV2Response(response);
    const purchaseReference = pricing.purchaseAgentTtc ?? pricing.purchaseReferenceHt;
    const saleReference = pricing.saleReferenceTtc;
    const purchaseAmount = purchaseReference
      ? this.moneyAmountFromV2(purchaseReference)
      : pricing.schemaVersion === 1 && pricing.historicalLegacy?.purchaseAmount != null
        ? legacyUnknownMoney(
          MoneyDecimal.fromString(pricing.historicalLegacy.purchaseAmount),
          pricing.historicalLegacy.currencyCode,
        )
        : absentMoney(null, pricing.purchaseAgentTtcStatus === 'LEGACY_BASIS_UNKNOWN' ? 'LEGACY_UNKNOWN' : 'HT');
    const saleAmount = saleReference
      ? this.moneyAmountFromV2(saleReference)
      : pricing.schemaVersion === 1 && pricing.historicalLegacy?.saleAmount != null
        ? legacyUnknownMoney(
          MoneyDecimal.fromString(pricing.historicalLegacy.saleAmount),
          pricing.historicalLegacy.currencyCode,
        )
        : absentMoney(null, 'TTC');

    return {
      ...product,
      pricingSchemaVersion: pricing.schemaVersion,
      moneyV2Pricing: pricing,
      purchasePrice: undefined,
      salePrice: undefined,
      purchasePriceAmount: purchaseAmount,
      purchasePriceDisplayStatus: pricing.purchaseAgentTtcStatus,
      salePriceAmount: saleAmount,
      pricing: {
        ...product.pricing,
        pricingSchemaVersion: pricing.schemaVersion,
        purchaseReferenceHt: pricing.purchaseReferenceHt,
        purchaseAgentTtc: pricing.purchaseAgentTtc ?? null,
        purchaseAgentTtcStatus: pricing.purchaseAgentTtcStatus,
        saleReferenceTtc: saleReference,
        historicalLegacy: pricing.historicalLegacy,
        saleHtProjection: pricing.saleHtProjection,
        purchaseHt: undefined,
        purchaseTtc: undefined,
        saleHt: undefined,
        saleTtc: undefined,
        currency: null,
      },
    };
  }

  checkSkuAvailability(sku: string): Observable<{ sku: string; available: boolean; archived: boolean }> {
    const params = new HttpParams().set('sku', sku.trim());
    return this.http.get<{ sku: string; available: boolean; archived: boolean }>(
      this.api.url('/produits/check-sku'),
      { params }
    );
  }

  create(request: ProductCreateRequest): Observable<ProductSummary> {
    return this.http
      .post<BackendProductSummary>(this.api.url('/produits'), request)
      .pipe(map((product) => this.mapProduct(product)));
  }

  update(productId: string, request: ProductCreateRequest): Observable<ProductSummary> {
    return this.http
      .put<BackendProductSummary>(this.api.url(`/produits/${productId}`), request)
      .pipe(map((product) => this.mapProduct(product)));
  }

  updatePricing(productId: string, request: ProductPricingUpdateRequest): Observable<ProductSummary> {
    return this.http
      .patch<BackendProductSummary>(this.api.url(`/produits/${productId}/pricing`), { ...request, produitId: productId })
      .pipe(map((product) => this.mapProduct(product)));
  }

  getUnitHierarchy(productId: string): Observable<ProductUnitHierarchy> {
    return this.http
      .get<BackendUnitHierarchy>(this.api.url(`/produits/${productId}/unit-hierarchy`))
      .pipe(map((response) => this.mapUnitHierarchy(response)));
  }

  updateUnitHierarchy(productId: string, request: UpdateProductUnitHierarchyRequest): Observable<ProductUnitHierarchy> {
    return this.http
      .put<BackendUnitHierarchy>(this.api.url(`/produits/${productId}/unit-hierarchy`), request)
      .pipe(map((response) => this.mapUnitHierarchy(response)));
  }

  getStockAvailability(productId: string, localisation?: string): Observable<StockAvailability> {
    let params = new HttpParams();
    if (localisation?.trim()) {
      params = params.set('localisation', localisation.trim());
    }
    return this.http
      .get<BackendStockAvailability>(this.api.url(`/produits/${productId}/stock-availability`), { params })
      .pipe(map((response) => this.mapStockAvailability(response, productId)));
  }

  getProductContext(productId: string, request?: UnitContextRequest): Observable<ProductContext> {
    return this.http
      .post<ProductContext>(this.api.url(`/produits/${productId}/context`), request ?? {});
  }

  getInvoiceContext(productId: string): Observable<InvoiceProductContext> {
    return this.http
      .get<BackendInvoiceProductContext>(this.api.url(`/produits/${productId}/invoice-context`))
      .pipe(
        map((response) => ({
          product: this.mapProduct({
            id: response.id,
            sku: response.sku,
            nom: response.nom,
            description: response.description,
            codeBarres: response.codeBarres,
            attributs: response.attributs,
            categorie: response.categorie,
            categorieId: response.categorieId,
            prixVente: response.pricing?.prixVente,
            stockTotal: response.stockTotal,
            statut: response.statut,
            actif: response.actif,
            images: response.images,
            conditioningSummary: response.conditioningSummary ?? response.unitHierarchy?.conditioningSummary,
            unitHierarchy: response.unitHierarchy,
            stock: response.stock,
            pricing: response.pricing,
          }),
          availableLocations: (response.availableLocations ?? []).map((loc) => ({
            code: loc.code ?? '',
            label: loc.label ?? '',
            unit: loc.unit ?? '',
            quantity: Number(loc.quantity ?? 0),
          })),
          defaultLocation: response.defaultLocation,
        })),
      );
  }

  deleteProduct(id: string): Observable<void> {
    return this.http.delete<void>(this.api.url(`/produits/${id}`));
  }

  getTaxDefinitions(fiscalCountry?: string): Observable<TaxDefinitionResponse[]> {
    const params = fiscalCountry ? new HttpParams().set('fiscalCountry', fiscalCountry) : new HttpParams();
    return this.http.get<TaxDefinitionResponse[]>(this.api.url('/produits/tax-definitions'), { params });
  }

  byCategory(categoryId: string, page = 0, size = 10): Observable<ProductPage> {
    const params = new HttpParams().set('page', page).set('pageSize', size);
    return this.http
      .get<BackendProductPage<BackendProductSummary>>(this.api.url(`/categories/${categoryId}/produits`), { params })
      .pipe(map((response) => this.mapPage(response, size)));
  }

  private mapPage(response: BackendProductPage<BackendProductSummary>, fallbackSize: number): ProductPage {
    const content = response.content ?? [];
    return {
      content: content.map((product) => this.mapProduct(product)),
      totalElements: response.totalElements ?? content.length,
      totalPages: response.totalPages ?? 1,
      number: response.page ?? response.number ?? 0,
      size: response.pageSize ?? response.size ?? fallbackSize,
    };
  }

  private mapProduct(product: BackendProductSummary): ProductSummary {
    const pricing = product.pricing;
    const isMoneyV2 = pricing?.pricingSchemaVersion === 2;
    const rawVatRate = Number(pricing?.tauxTva ?? 0);
    const currency = pricing?.devise ? pricing.devise.trim().toUpperCase() : undefined;

    const rawPurchase = isMoneyV2 ? undefined : this.toOptionalFiniteNumber(pricing?.prixAchat);
    const rawPurchaseProjectionHt = isMoneyV2 ? undefined : this.toOptionalFiniteNumber(pricing?.prixAchatHt);
    // Current backend response generation passes a hard-coded false for
    // tvaInclusePrixAchat, so the projection cannot qualify historical input.
    const purchaseHt = undefined;
    const purchaseTtc = undefined;
    const saleHt = isMoneyV2 ? undefined : this.toOptionalFiniteNumber(pricing?.prixVente);
    const saleTtc = isMoneyV2 ? undefined : this.toOptionalFiniteNumber(pricing?.prixVenteTaxe);
    const rawLegacySale = isMoneyV2 ? undefined : this.toOptionalFiniteNumber(
      pricing ? pricing.prixVente : product.prixVente,
    );
    const purchasePrice = undefined;
    const salePrice = saleTtc != null && currency ? saleTtc : undefined;

    let purchasePriceAmount: MoneyAmount;
    if (rawPurchase != null) {
      purchasePriceAmount = legacyUnknownMoney(this.toMoneyDecimal(pricing?.prixAchat), currency ?? null);
    } else if (rawPurchaseProjectionHt != null) {
      purchasePriceAmount = legacyUnknownMoney(this.toMoneyDecimal(pricing?.prixAchatHt), currency ?? null);
    } else {
      purchasePriceAmount = absentMoney(currency ?? null,
        pricing?.purchaseAgentTtcStatus === 'LEGACY_BASIS_UNKNOWN' ? 'LEGACY_UNKNOWN' : 'HT');
    }

    let salePriceAmount: MoneyAmount;
    if (saleTtc != null && currency) {
      salePriceAmount = qualifiedMoney(this.toMoneyDecimal(pricing?.prixVenteTaxe), currency, 'TTC');
    } else if (saleTtc != null) {
      salePriceAmount = legacyUnknownMoney(this.toMoneyDecimal(pricing?.prixVenteTaxe));
    } else if (rawLegacySale != null) {
      salePriceAmount = legacyUnknownMoney(
        this.toMoneyDecimal(pricing?.prixVente ?? product.prixVente),
        currency ?? null,
      );
    } else {
      salePriceAmount = absentMoney(currency ?? null, 'TTC');
    }

    const unitHierarchy = product.unitHierarchy ? this.mapUnitHierarchy(product.unitHierarchy) : undefined;
    const ratios = this.extractRatios(unitHierarchy);

    const mapped: ProductSummary = {
      id: product.id ?? '',
      designation: product.nom ?? product.sku ?? 'Unnamed product',
      reference: product.sku,
      category: product.categorie,
      categoryId: product.categorieId,
      unit: (toUiUnit(unitHierarchy?.baseUnit ?? 'piece') as ProductSummary['unit']) ?? 'PIECE',
      salePrice,
      purchasePrice,
      purchasePriceAmount,
      purchasePriceDisplayStatus: pricing?.purchaseAgentTtcStatus,
      salePriceAmount,
      stockTotal: product.stockTotal != null
        ? this.toNumber(product.stockTotal)
        : product.stock && Object.keys(product.stock).length > 0
          ? this.computeStockTotal(product.stock)
          : undefined,
      valeurStock: this.toOptionalAmount(product.valeurStock),
      valeurCommerciale: this.toOptionalAmount(product.valeurCommerciale),
      status: product.statut,
      active: product.actif,
      description: product.description,
      barcode: product.codeBarres,
      brandId: product.brandId,
      brandName: product.brandName ?? (typeof product.attributs?.['brand'] === 'string' ? product.attributs['brand'] : undefined),
      attributs: product.attributs,
      references: (product.references ?? []).filter((r) => Boolean(r?.code)).map((r) => ({
        id: r.id,
        type: r.type ?? 'INTERNAL',
        code: r.code ?? '',
        brandOrSource: r.brandOrSource,
        isPrimary: r.isPrimary,
        notes: r.notes,
      })),
      fournisseurs: (product.fournisseurs ?? []).filter((f) => Boolean(f?.name)).map((f) => ({
        name: f.name ?? '',
        code: f.code,
        leadTimeDays: f.leadTimeDays,
        lastPurchasePrice: f.lastPurchasePrice,
      })),
      compatibilities: product.compatibilities ?? [],
      sectors: product.sectors ?? [],
      imageIds: product.images ?? [],
      imageUrl: this.asDirectImageUrl(product.images?.[0]),
      stockByUnit: this.mapStockByUnit(product.stock),
      conditioningSummary: product.conditioningSummary ?? unitHierarchy?.conditioningSummary ?? [],
      unitHierarchy,
      pricing: {
        purchaseHt,
        purchaseTtc,
        saleHt,
        saleTtc,
        marginRate: this.toNumber(pricing?.margePercentage),
        currency: pricing?.devise,
        lastUpdatedAt: pricing?.dateLastUpdate,
        tax: {
          vatEnabled: pricing?.tvaApplicable ?? true,
          vatRate: rawVatRate <= 1 ? rawVatRate * 100 : rawVatRate,
          purchaseVatIncluded: pricing?.tvaInclusePrixAchat ?? false,
        },
        ratios,
      },
      taxCode: product.taxCode ?? pricing?.taxCode,
      taxName: product.taxName ?? pricing?.taxName,
    };

    if (
      pricing?.pricingSchemaVersion === 2
      || (pricing?.pricingSchemaVersion === 1
        && (pricing.historicalLegacy != null || pricing.purchaseAgentTtcStatus != null))
    ) {
      const moneyV2 = this.validatePricingV2Response({
        schemaVersion: pricing.pricingSchemaVersion,
        purchaseReferenceHt: pricing.purchaseReferenceHt ?? null,
        purchaseAgentTtc: pricing.purchaseAgentTtc ?? null,
        purchaseAgentTtcStatus: pricing.purchaseAgentTtcStatus,
        saleReferenceTtc: pricing.saleReferenceTtc ?? null,
        historicalLegacy: pricing.historicalLegacy ?? null,
        saleHtProjection: pricing.saleHtProjection ?? null,
      });
      return this.applyPricingV2(mapped, moneyV2);
    }
    if (pricing?.pricingSchemaVersion === 1) {
      return {
        ...mapped,
        pricingSchemaVersion: 1,
        pricing: { ...mapped.pricing, pricingSchemaVersion: 1 },
      };
    }
    return mapped;
  }

  private validatePricingV2Response(value: unknown): ProductMoneyV2PricingResponse {
    if (!this.isRecord(value) || (value['schemaVersion'] !== 1 && value['schemaVersion'] !== 2)) {
      throw new Error('Invalid Money v2 pricing response: schemaVersion must be 1 or 2');
    }
    const schemaVersion = value['schemaVersion'];
    const historicalRaw = value['historicalLegacy'];
    let historicalLegacy: ProductHistoricalPricingSnapshot | null = null;
    if (historicalRaw != null) {
      if (!this.isRecord(historicalRaw)
        || !this.isNullableDecimalText(historicalRaw['purchaseAmount'])
        || historicalRaw['purchaseBasis'] !== 'LEGACY_UNKNOWN'
        || !this.isNullableDecimalText(historicalRaw['saleAmount'])
        || historicalRaw['saleBasis'] !== 'HT'
        || !this.isNullableCurrencyCode(historicalRaw['currencyCode'])) {
        throw new Error('Invalid Money v2 pricing response: malformed historicalLegacy metadata');
      }
      historicalLegacy = {
        purchaseAmount: historicalRaw['purchaseAmount'] as string | null,
        purchaseBasis: 'LEGACY_UNKNOWN',
        saleAmount: historicalRaw['saleAmount'] as string | null,
        saleBasis: 'HT',
        currencyCode: historicalRaw['currencyCode'] as string | null,
      };
    }
    const status = value['purchaseAgentTtcStatus'];
    if (status != null && !this.isProductAgentPurchasePriceStatus(status)) {
      throw new Error('Invalid Money v2 pricing response: unsupported agent purchase price status');
    }
    const purchaseReferenceHt = this.validateNullableMoneyV2Price(value['purchaseReferenceHt'], 'HT');
    const purchaseAgentTtc = this.validateNullableMoneyV2Price(value['purchaseAgentTtc'], 'TTC');
    const saleReferenceTtc = this.validateNullableMoneyV2Price(value['saleReferenceTtc'], 'TTC');
    const purchaseTaxProjection = value['purchaseTaxProjection'] == null
      ? null
      : this.validatePurchaseTaxProjection(value['purchaseTaxProjection']);
    if (purchaseReferenceHt != null && purchaseAgentTtc != null) {
      throw new Error('Invalid Money v2 pricing response: cannot expose purchase HT and TTC together');
    }
    if ((status === 'AVAILABLE') !== (purchaseAgentTtc != null)) {
      throw new Error('Invalid Money v2 pricing response: agent TTC status does not match the TTC value');
    }
    if (schemaVersion === 1
      && (purchaseReferenceHt != null || purchaseAgentTtc != null || saleReferenceTtc != null)) {
      throw new Error('Invalid Money v2 pricing response: schema 1 cannot contain V2 references');
    }
    if (schemaVersion === 1 && historicalLegacy == null && status == null) {
      throw new Error('Invalid Money v2 pricing response: schema 1 requires legacy metadata or an agent status');
    }
    const saleHtProjection = value['saleHtProjection'] == null
      ? null
      : this.validateSaleHtProjection(value['saleHtProjection']);
    if (saleHtProjection && saleReferenceTtc == null) {
      throw new Error('Invalid Money v2 pricing response: a tax projection requires a TTC reference');
    }
    if (saleHtProjection && saleReferenceTtc
      && (saleHtProjection.saleHt.currencyCode !== saleReferenceTtc.currencyCode
        || saleHtProjection.saleHt.currencyScale !== saleReferenceTtc.currencyScale)) {
      throw new Error('Invalid Money v2 pricing response: tax projection currency must match the TTC reference');
    }
    return {
      schemaVersion,
      purchaseReferenceHt,
      purchaseAgentTtc,
      purchaseAgentTtcStatus: status as ProductAgentPurchasePriceStatus | undefined,
      purchaseTaxProjection,
      saleReferenceTtc,
      historicalLegacy,
      saleHtProjection,
    };
  }

  private validatePurchaseTaxProjection(value: unknown): ProductPurchaseTaxProjection {
    if (!this.isRecord(value)
      || typeof value['taxCode'] !== 'string'
      || typeof value['appliedTaxRate'] !== 'string'
      || !this.isDecimalText(value['appliedTaxRate'])
      || typeof value['fiscalProfileId'] !== 'string'
      || (value['effectiveFrom'] != null && typeof value['effectiveFrom'] !== 'string')
      || (value['effectiveTo'] != null && typeof value['effectiveTo'] !== 'string')
      || value['roundingMode'] !== 'EXACT') {
      throw new Error('Invalid Money v2 pricing response: malformed purchase tax projection');
    }
    return {
      taxCode: value['taxCode'],
      appliedTaxRate: value['appliedTaxRate'],
      fiscalProfileId: value['fiscalProfileId'],
      effectiveFrom: value['effectiveFrom'] as string | null,
      effectiveTo: value['effectiveTo'] as string | null,
      roundingMode: 'EXACT',
    };
  }

  private isProductAgentPurchasePriceStatus(value: unknown): value is ProductAgentPurchasePriceStatus {
    return value === 'AVAILABLE'
      || value === 'ABSENT'
      || value === 'LEGACY_BASIS_UNKNOWN'
      || value === 'TAX_CONFIGURATION_UNAVAILABLE';
  }

  private validateSaleHtProjection(value: unknown): ProductSaleHtProjection {
    if (!this.isRecord(value)) {
      throw new Error('Invalid Money v2 pricing response: malformed saleHtProjection');
    }
    const saleHt = this.validateMoneyV2Price(value['saleHt'], 'HT');
    if (
      typeof value['appliedTaxRate'] !== 'string'
      || !this.isDecimalText(value['appliedTaxRate'])
      || value['roundingMode'] !== 'HALF_UP'
      || typeof value['recalculatedTtcAmount'] !== 'string'
      || !this.isDecimalText(value['recalculatedTtcAmount'])
      || typeof value['reproducesReferenceTtc'] !== 'boolean'
    ) {
      throw new Error('Invalid Money v2 pricing response: malformed saleHtProjection metadata');
    }
    return {
      saleHt,
      appliedTaxRate: value['appliedTaxRate'],
      roundingMode: 'HALF_UP',
      recalculatedTtcAmount: value['recalculatedTtcAmount'],
      reproducesReferenceTtc: value['reproducesReferenceTtc'],
    };
  }

  private validateNullableMoneyV2Price(value: unknown, basis: ProductMoneyV2Basis): ProductMoneyV2Price | null {
    return value == null ? null : this.validateMoneyV2Price(value, basis);
  }

  private validateMoneyV2Price(value: unknown, basis: ProductMoneyV2Basis): ProductMoneyV2Price {
    if (!this.isRecord(value)) {
      throw new Error(`Invalid Money v2 price: ${basis} reference is required`);
    }
    const amountMinor = value['amountMinor'];
    if (typeof amountMinor !== 'string' || !/^(0|-?[1-9][0-9]*)$/.test(amountMinor)) {
      throw new Error('Invalid Money v2 price: amountMinor must be a canonical integer string');
    }
    const minor = BigInt(amountMinor);
    if (minor < 0n || minor > INT64_MAX) {
      throw new Error('Invalid Money v2 price: amountMinor is outside signed int64 range');
    }
    if (typeof value['currencyCode'] !== 'string' || !/^[A-Z]{3}$/.test(value['currencyCode'])) {
      throw new Error('Invalid Money v2 price: currencyCode must be an uppercase ISO code');
    }
    const expectedScale = PRODUCT_MONEY_V2_CURRENCY_SCALES[value['currencyCode']];
    if (expectedScale == null || value['currencyScale'] !== expectedScale) {
      throw new Error(`Invalid Money v2 price: unsupported currency scale for ${value['currencyCode']}`);
    }
    if (value['priceBasis'] !== basis || value['scalePolicyVersion'] !== 'money-scale-v1') {
      throw new Error(`Invalid Money v2 price: expected ${basis} and money-scale-v1 metadata`);
    }
    return {
      amountMinor,
      currencyCode: value['currencyCode'],
      currencyScale: expectedScale,
      priceBasis: basis,
      scalePolicyVersion: 'money-scale-v1',
    };
  }

  private moneyAmountFromV2(price: ProductMoneyV2Price): MoneyAmount {
    return qualifiedMoney(
      MoneyDecimal.fromString(this.minorUnitsToDecimal(price.amountMinor, price.currencyScale)),
      price.currencyCode,
      price.priceBasis,
    );
  }

  private minorUnitsToDecimal(amountMinor: string, scale: number): string {
    const minor = BigInt(amountMinor);
    const negative = minor < 0n;
    const digits = (negative ? -minor : minor).toString().padStart(scale + 1, '0');
    if (scale === 0) return `${negative ? '-' : ''}${digits}`;
    const split = digits.length - scale;
    return `${negative ? '-' : ''}${digits.slice(0, split)}.${digits.slice(split)}`;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private isDecimalText(value: unknown): value is string {
    return typeof value === 'string' && /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(value);
  }

  private isNullableDecimalText(value: unknown): value is string | null {
    return value == null || this.isDecimalText(value);
  }

  private isNullableCurrencyCode(value: unknown): value is string | null {
    return value == null || (typeof value === 'string' && /^[A-Z]{3}$/.test(value));
  }

  private mapUnitHierarchy(raw: BackendUnitHierarchy): ProductUnitHierarchy {
    return {
      baseUnit: raw.baseUnit ?? 'piece',
      baseUnitLabel: raw.baseUnitLabel,
      rules: (raw.rules ?? []).map((rule) => {
        const factorToBase = this.toOptionalPositiveNumber(rule.factorToBase);
        return {
          fromUnit: rule.fromUnit ?? '',
          fromUnitLabel: rule.fromUnitLabel,
          toUnit: rule.toUnit ?? '',
          toUnitLabel: rule.toUnitLabel,
          factor: this.toNumber(rule.factor),
          ...(factorToBase == null ? {} : { factorToBase }),
        };
      }),
      availableUnits: raw.availableUnits ?? [raw.baseUnit ?? 'piece'],
      salePrices: this.mapPriceRecord(raw.salePrices),
      purchasePrices: this.mapPriceRecord(raw.purchasePrices),
      unitPricingSchemaVersion: raw.unitPricingSchemaVersion,
      currencyCode: raw.currencyCode,
      salePricesExact: this.mapExactMoneyRecord(raw.salePriceMoneyByUnit),
      salePriceAmountsByUnit: this.mapExactMoneyAmounts(raw.salePriceMoneyByUnit),
      purchasePricesExact: this.mapExactMoneyRecord(raw.purchasePriceMoneyByUnit),
      purchasePricesStatus: raw.purchasePricesStatus,
      conditioningSummary: raw.conditioningSummary ?? [],
      salesAllowedUnits: raw.salesAllowedUnits ?? raw.availableUnits ?? [raw.baseUnit ?? 'piece'],
      defaultSaleUnit: raw.defaultSaleUnit ?? raw.baseUnit ?? 'piece',
    };
  }

  private mapStockAvailability(raw: BackendStockAvailability, productId: string): StockAvailability {
    return {
      produitId: raw.produitId ?? productId,
      baseUnit: raw.baseUnit ?? 'piece',
      baseUnitLabel: raw.baseUnitLabel,
      quantityInBase: this.toNumber(raw.quantityInBase),
      localisation: raw.localisation,
      views: (raw.views ?? []).map((view) => ({
        unit: view.unit ?? '',
        label: view.label ?? view.unit ?? '',
        quantity: this.toNumber(view.quantity),
        factorToBase: this.toNumber(view.factorToBase),
      })),
      displaySummary: raw.displaySummary ?? '',
    };
  }

  private mapPriceRecord(raw?: Record<string, number | string | null>): Record<string, number> {
    if (!raw) {
      return {};
    }
    return Object.entries(raw).reduce<Record<string, number>>((acc, [unit, value]) => {
      if (value == null || value === '') return acc;
      const parsed = Number(value);
      if (Number.isFinite(parsed) && parsed >= 0) acc[unit] = parsed;
      return acc;
    }, {});
  }

  private mapExactMoneyRecord(raw?: Record<string, BackendUnitMoney>): Record<string, string> {
    if (!raw) return {};
    const result: Record<string, string> = {};
    for (const [unit, money] of Object.entries(raw)) {
      if (!money || typeof money.amountMinor !== 'string' || !Number.isInteger(money.currencyScale)
        || money.currencyScale! < 0 || money.currencyScale! > 6) continue;
      result[unit] = this.minorToMajor(money.amountMinor, money.currencyScale!);
    }
    return result;
  }

  private mapExactMoneyAmounts(raw?: Record<string, BackendUnitMoney>): Record<string, MoneyAmount> {
    if (!raw) return {};
    const result: Record<string, MoneyAmount> = {};
    for (const [unit, money] of Object.entries(raw)) {
      if (!money || typeof money.amountMinor !== 'string' || !/^-?(0|[1-9][0-9]*)$/.test(money.amountMinor)
        || typeof money.currencyCode !== 'string' || !/^[A-Z]{3}$/.test(money.currencyCode)
        || money.priceBasis !== 'TTC' || money.scalePolicyVersion !== 'money-scale-v1') continue;
      const amountMinor = BigInt(money.amountMinor);
      if (amountMinor < 0n || amountMinor > INT64_MAX) continue;
      const expectedScale = PRODUCT_MONEY_V2_CURRENCY_SCALES[money.currencyCode];
      if (expectedScale == null || money.currencyScale !== expectedScale) continue;
      try {
        result[unit] = qualifiedMoney(
          MoneyDecimal.fromString(this.minorToMajor(money.amountMinor, expectedScale)),
          money.currencyCode,
          'TTC',
        );
      } catch {
        // Invalid or unqualified unit tariffs remain unavailable to the sale flow.
      }
    }
    return result;
  }

  private minorToMajor(minor: string, scale: number): string {
    const negative = minor.startsWith('-');
    const digits = negative ? minor.slice(1) : minor;
    if (scale === 0) return `${negative ? '-' : ''}${digits}`;
    const padded = digits.padStart(scale + 1, '0');
    return `${negative ? '-' : ''}${padded.slice(0, -scale)}.${padded.slice(-scale)}`;
  }

  private extractRatios(hierarchy?: ProductUnitHierarchy): { piecesPerPacket?: number; packetsPerCarton?: number; piecesPerCarton?: number; cartonsPerPalette?: number } {
    if (!hierarchy?.rules?.length) {
      return {};
    }
    const packetRule = hierarchy.rules.find((rule) => toUiUnit(rule.fromUnit) === 'PACKET' && toUiUnit(rule.toUnit) === 'PIECE');
    const cartonRule = hierarchy.rules.find((rule) => toUiUnit(rule.fromUnit) === 'CARTON' && toUiUnit(rule.toUnit) === 'PACKET');
    const cartonDirectRule = hierarchy.rules.find((rule) => toUiUnit(rule.fromUnit) === 'CARTON' && toUiUnit(rule.toUnit) === 'PIECE');
    const paletteRule = hierarchy.rules.find((rule) => toUiUnit(rule.fromUnit) === 'PALETTE' && toUiUnit(rule.toUnit) === 'CARTON');
    return {
      piecesPerPacket: packetRule?.factor,
      packetsPerCarton: cartonRule?.factor,
      piecesPerCarton: cartonDirectRule?.factor,
      cartonsPerPalette: paletteRule?.factor,
    };
  }

  private toNumber(value: number | string | undefined | null): number {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private toOptionalFiniteNumber(value: number | string | undefined | null): number | undefined {
    if (value == null || value === '') return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private toMoneyDecimal(value: number | string | undefined): MoneyDecimal {
    return MoneyDecimal.fromString(String(value));
  }

  private toOptionalAmount(value: number | string | undefined): number | string | undefined {
    if (value == null || value === '') return undefined;
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    const trimmed = value.trim();
    return trimmed && Number.isFinite(Number(trimmed)) ? trimmed : undefined;
  }

  private toOptionalPositiveNumber(value: number | string | undefined | null): number | undefined {
    if (value == null || value === '') return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }

  private computeStockTotal(stock?: Record<string, BackendStockInfo>): number {
    if (!stock) {
      return 0;
    }

    return Object.values(stock).reduce((total, stockInfo) => total + this.toNumber(stockInfo?.quantiteActuelle), 0);
  }

  private mapStockByUnit(stock?: Record<string, BackendStockInfo>): Record<string, ProductUnitStock> | undefined {
    if (!stock || !Object.keys(stock).length) {
      return undefined;
    }

    return Object.entries(stock).reduce<Record<string, ProductUnitStock>>((acc, [unitKey, info]) => {
      const unit = (info?.unite || unitKey || 'PIECE').toUpperCase();
      const locations = this.mapLocationStocks(info?.quantitesParLocalisation, info?.localisation, info?.quantiteActuelle);
      acc[unit] = {
        unit,
        totalQuantity: this.toNumber(info?.quantiteActuelle ?? locations.reduce((sum, item) => sum + item.quantity, 0)),
        status: info?.statut,
        primaryLocation: info?.localisation,
        locations,
      };
      return acc;
    }, {});
  }

  private mapLocationStocks(
    distribution?: Record<string, number | string>,
    primaryLocation?: string,
    totalQuantity?: number | string,
  ): ProductLocationStock[] {
    const entries = Object.entries(distribution ?? {})
      .map(([code, quantity]) => ({
        code: this.normalizeLocationCode(code),
        label: this.locationLabel(code),
        quantity: this.toNumber(quantity),
      }))
      .filter((location) => location.code && location.quantity > 0);

    if (entries.length) {
      return entries.sort((a, b) => b.quantity - a.quantity || a.label.localeCompare(b.label));
    }

    const fallback = this.normalizeLocationCode(primaryLocation);
    const quantity = this.toNumber(totalQuantity);
    return fallback && quantity > 0
      ? [{ code: fallback, label: this.locationLabel(fallback), quantity }]
      : [];
  }

  private normalizeLocationCode(value?: string): string {
    return (value ?? '').trim().toUpperCase();
  }

  private locationLabel(value?: string): string {
    const normalized = this.normalizeLocationCode(value);
    if (!normalized) {
      return 'Emplacement non defini';
    }
    return normalized
      .toLowerCase()
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  private mapStockStatus(stockStatus: 'all' | 'instock' | 'low' | 'out'): string | undefined {
    switch (stockStatus) {
      case 'instock': return 'EN_STOCK';
      case 'out': return 'RUPTURE';
      case 'low': return 'STOCK_FAIBLE';
      default: return undefined;
    }
  }

  private asDirectImageUrl(value?: string): string | undefined {
    if (!value) {
      return undefined;
    }
    return value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:') || value.startsWith('blob:')
      ? value
      : undefined;
  }
}
