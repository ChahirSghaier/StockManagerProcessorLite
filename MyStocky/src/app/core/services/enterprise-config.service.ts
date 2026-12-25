import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { ApiUrlService } from './api-url.service';

export type EnterpriseProfileKey = 'QUINCAILLERIE' | 'AUTOMOTIVE' | 'INDUSTRIAL' | 'CONSTRUCTION';

export type EnterpriseModuleKey =
  | 'UNIVERSAL_CATALOG'
  | 'UNIT_COMPOSITION'
  | 'BRANDS_AND_REFERENCES'
  | 'TECHNICAL_ATTRIBUTES'
  | 'WAREHOUSES'
  | 'QUOTATIONS'
  | 'PROFESSIONAL_PRICING'
  | 'VEHICLE_COMPATIBILITY'
  | 'INDUSTRIAL_TRACEABILITY'
  | 'PROJECT_MANAGEMENT';

export interface EnterpriseProfile {
  key: EnterpriseProfileKey;
  label: string;
  description: string;
  active: boolean;
  recommendedModules: EnterpriseModuleKey[];
}

export interface EnterpriseModule {
  key: EnterpriseModuleKey;
  layer: 'CORE' | 'BUSINESS' | 'EXTENSION';
  label: string;
  description: string;
  dependsOn: EnterpriseModuleKey[];
  enabled: boolean;
  coreLocked: boolean;
  preservedRecordCount: number;
  blockingActiveDependents: EnterpriseModuleKey[];
}

export interface EnterprisePermission {
  key: string;
  label: string;
  roles: string[];
}

export interface EnterpriseLayer {
  key: string;
  label: string;
  description: string;
}

export interface EnterpriseConfigPayload {
  profiles: EnterpriseProfile[];
  modules: EnterpriseModule[];
  permissionsMatrix: EnterprisePermission[];
  effectivePermissions: string[];
  layers: EnterpriseLayer[];
}

export interface CatalogBrand {
  id: string;
  code: string;
  name: string;
  country: string;
  sector: string;
  active: boolean;
  productCount?: number;
}

export interface AttributeDefinition {
  id: string;
  code: string;
  label: string;
  type: 'TEXT' | 'NUMBER' | 'SELECT' | 'BOOLEAN';
  unit: string;
  sector: string;
  options: string[];
}

export interface ProductReferenceEntry {
  id: string;
  type: 'OEM' | 'AFTERMARKET' | 'EAN' | 'INTERNAL' | 'SUPPLIER' | 'CROSS_REF';
  code: string;
  brandOrSource: string;
  isPrimary: boolean;
  notes: string;
}

export interface ProductTechnicalAttribute {
  code: string;
  label: string;
  type: 'TEXT' | 'NUMBER' | 'SELECT' | 'BOOLEAN';
  unit: string;
  sector: string;
  value: string | number | boolean;
}

export interface VehicleCompatibilityEntry {
  id: string;
  make: string;
  model: string;
  engine: string;
  yearFrom: number | null;
  yearTo: number | null;
  notes: string;
}

export interface UniversalProductExtension {
  brandId: string | null;
  brandName: string | null;
  brandCode: string | null;
  sectors: string[];
  references: ProductReferenceEntry[];
  referenceCount: number;
  primaryReference: string | null;
  technicalAttributes: ProductTechnicalAttribute[];
  attributeMap: Record<string, string | number | boolean>;
  attributeCount: number;
  compatibilities: VehicleCompatibilityEntry[];
  compatibilityCount: number;
}

export interface UniversalProductRecord {
  id: string;
  sku: string;
  nom: string;
  description: string;
  categorie: string;
  categorieId: string;
  prixVente: number;
  stockTotal: number;
  statut: string;
  codeBarres: string;
  images?: string[];
  conditioningSummary?: string;
  enterprise: UniversalProductExtension;
}

@Injectable({ providedIn: 'root' })
export class EnterpriseConfigService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  private readonly state = signal<EnterpriseConfigPayload | null>(null);
  readonly config = this.state.asReadonly();
  readonly loading = signal(false);
  readonly loaded = computed(() => this.state() !== null);

  readonly profiles = computed(() => this.state()?.profiles ?? []);
  readonly modules = computed(() => this.state()?.modules ?? []);
  readonly permissionsMatrix = computed(() => this.state()?.permissionsMatrix ?? []);
  readonly effectivePermissions = computed(() => new Set(this.state()?.effectivePermissions ?? []));
  readonly layers = computed(() => this.state()?.layers ?? []);
  readonly activeProfiles = computed(() => this.profiles().filter((p) => p.active));

  ensureLoaded(force = false): void {
    if (this.loading() || (!force && this.loaded())) return;
    this.loading.set(true);
    this.http.get<EnterpriseConfigPayload>(this.api.url('/enterprise/config')).pipe(
      catchError(() => of(null)),
    ).subscribe((payload) => {
      if (payload) this.state.set(payload);
      this.loading.set(false);
    });
  }

  hasModule(moduleKey?: string): boolean {
    if (!moduleKey) return true;
    const cfg = this.state();
    // Before config loads, keep default nav visible so shell never flickers empty
    if (!cfg) return true;
    return cfg.modules.some((m) => m.key === moduleKey && m.enabled);
  }

  hasProfile(profileKey: EnterpriseProfileKey): boolean {
    return this.profiles().some((p) => p.key === profileKey && p.active);
  }

  hasPermission(permissionKey: string): boolean {
    return this.effectivePermissions().has(permissionKey);
  }

  saveProfiles(activeProfiles: EnterpriseProfileKey[], applyRecommended: boolean): Observable<EnterpriseConfigPayload> {
    return this.http.put<EnterpriseConfigPayload>(
      this.api.url('/enterprise/config/profiles'),
      { activeProfiles, applyRecommended },
    ).pipe(tap((payload) => this.state.set(payload)));
  }

  toggleModule(moduleKey: EnterpriseModuleKey, enabled: boolean): Observable<EnterpriseConfigPayload> {
    return this.http.patch<EnterpriseConfigPayload>(
      this.api.url(`/enterprise/config/modules/${moduleKey}`),
      { enabled },
    ).pipe(tap((payload) => this.state.set(payload)));
  }

  // ── Universal Catalogue APIs ──────────────────────────────────────────────
  listUniversalProducts(params: { search?: string; sector?: string; brandId?: string }): Observable<UniversalProductRecord[]> {
    const query = new URLSearchParams({ page: '0', pageSize: '100' });
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.sector && params.sector !== 'ALL') query.set('sector', params.sector);
    if (params.brandId && params.brandId !== 'ALL') query.set('brandId', params.brandId);
    return this.http
      .get<{ content?: UniversalProductRecord[] }>(this.api.url(`/produits?${query.toString()}`))
      .pipe(map((res) => res.content ?? []));
  }

  listBrands(): Observable<CatalogBrand[]> {
    return this.http.get<CatalogBrand[]>(this.api.url('/catalog/brands'));
  }

  createBrand(payload: { name: string; code: string; country: string; sector: string }): Observable<CatalogBrand> {
    return this.http.post<CatalogBrand>(this.api.url('/catalog/brands'), payload);
  }

  listAttributes(): Observable<AttributeDefinition[]> {
    return this.http.get<AttributeDefinition[]>(this.api.url('/catalog/attributes'));
  }

  createAttribute(payload: {
    label: string;
    code: string;
    type: 'TEXT' | 'NUMBER' | 'SELECT' | 'BOOLEAN';
    unit: string;
    sector: string;
    options: string[];
  }): Observable<AttributeDefinition> {
    return this.http.post<AttributeDefinition>(this.api.url('/catalog/attributes'), payload);
  }

  updateProductBrandAndSectors(productId: string, brandId: string, sectors: string[]): Observable<UniversalProductRecord> {
    return this.http.put<UniversalProductRecord>(
      this.api.url(`/produits/${productId}/brand`),
      { brandId, sectors },
    );
  }

  addReference(
    productId: string,
    payload: { type: ProductReferenceEntry['type']; code: string; brandOrSource: string; isPrimary: boolean; notes: string },
  ): Observable<UniversalProductRecord> {
    return this.http.post<UniversalProductRecord>(
      this.api.url(`/produits/${productId}/references`),
      payload,
    );
  }

  deleteReference(productId: string, refId: string): Observable<UniversalProductRecord> {
    return this.http.delete<UniversalProductRecord>(
      this.api.url(`/produits/${productId}/references/${refId}`),
    );
  }

  saveAttributes(
    productId: string,
    attributes: Record<string, string | number | boolean>,
  ): Observable<UniversalProductRecord> {
    return this.http.put<UniversalProductRecord>(
      this.api.url(`/produits/${productId}/attributes`),
      { attributes },
    );
  }

  addCompatibility(
    productId: string,
    payload: { make: string; model: string; engine: string; yearFrom: number | null; yearTo: number | null; notes: string },
  ): Observable<UniversalProductRecord> {
    return this.http.post<UniversalProductRecord>(
      this.api.url(`/produits/${productId}/compatibilities`),
      payload,
    );
  }

  deleteCompatibility(productId: string, compId: string): Observable<UniversalProductRecord> {
    return this.http.delete<UniversalProductRecord>(
      this.api.url(`/produits/${productId}/compatibilities/${compId}`),
    );
  }
}
