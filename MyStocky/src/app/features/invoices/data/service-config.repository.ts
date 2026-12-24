import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import { ServiceConfig } from '../models/service-config.model';
import { ServiceConfigListQuery } from '../models/service-config-list-query.model';

export interface BackendServiceDefinition {
  id?: string;
  code: string;
  label: string;
  defaultUnitPrice: number;
  unit: string;
  taxable: boolean;
  active: boolean;
  billable: boolean;
  mandatory: boolean;
  sortOrder: number;
  estimatedDurationMinutes?: number;
  defaultCost?: number;
}

const FALLBACK_CONFIGS: ServiceConfig[] = [
  { serviceType: 'MAINTENANCE', isActive: true, isBillable: true, taxApplicable: true, mandatory: false, defaultUnitPrice: 0, sortOrder: 1 },
  { serviceType: 'LIVRAISON',  isActive: true, isBillable: true, taxApplicable: true, mandatory: false, defaultUnitPrice: 0, sortOrder: 2 },
  { serviceType: 'INSTALLATION', isActive: true, isBillable: true, taxApplicable: true, mandatory: false, defaultUnitPrice: 0, sortOrder: 3 },
  { serviceType: 'SERVICE',    isActive: true, isBillable: true, taxApplicable: true, mandatory: false, defaultUnitPrice: 0, sortOrder: 4 },
];

@Injectable({ providedIn: 'root' })
export class ServiceConfigRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private cachedDefs: BackendServiceDefinition[] = [];

  list(): Observable<ServiceConfig[]> {
    return this.listByQuery({ page: 0, pageSize: 100 }).pipe(
      map((page) => page.content),
      catchError(() => of(FALLBACK_CONFIGS)),
    );
  }

  listByQuery(query: ServiceConfigListQuery): Observable<PagedResponse<ServiceConfig>> {
    const params = QueryParamsBuilder.from(query);
    return this.http.get<PagedResponse<BackendServiceDefinition>>(this.api.url('/admin/services/definitions'), { params }).pipe(
      map((page) => {
        this.cachedDefs = page.content ?? [];
        return {
          content: (page.content ?? []).map(toServiceConfig),
          page: page.page ?? 0,
          pageSize: page.pageSize ?? 20,
          totalElements: page.totalElements ?? 0,
          totalPages: page.totalPages ?? 0,
          hasNext: page.hasNext ?? false,
          hasPrevious: page.hasPrevious ?? false,
        };
      }),
    );
  }

  get(serviceType: string): Observable<ServiceConfig> {
    return this.http.get<BackendServiceDefinition>(this.api.url(`/admin/services/definitions/${serviceType}`)).pipe(
      map(toServiceConfig),
      catchError(() => of(FALLBACK_CONFIGS.find((c) => c.serviceType === serviceType) ?? FALLBACK_CONFIGS[0])),
    );
  }

  getActive(): Observable<ServiceConfig[]> {
    return this.http.get<PagedResponse<BackendServiceDefinition>>(this.api.url('/admin/services/definitions/active')).pipe(
      map((page) => (page.content ?? []).map(toServiceConfig)),
      catchError(() => of([])),
    );
  }

  update(id: string, config: ServiceConfig): Observable<ServiceConfig> {
    const def = this.toBackendDef(config);
    return this.http.put<BackendServiceDefinition>(this.api.url(`/admin/services/definitions/${id}`), def).pipe(
      map(toServiceConfig),
    );
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(this.api.url(`/admin/services/definitions/${id}`));
  }

  save(configs: ServiceConfig[]): Observable<ServiceConfig[]> {
    const defs = configs.map((c) => this.toBackendDef(c));
    return this.http.put<BackendServiceDefinition[]>(this.api.url('/admin/services/definitions/bulk'), defs).pipe(
      map((savedDefs) => {
        this.cachedDefs = savedDefs;
        return savedDefs.map(toServiceConfig);
      }),
    );
  }

  private toBackendDef(config: ServiceConfig): BackendServiceDefinition {
    const existing = this.cachedDefs.find((d) => d.code === config.serviceType);
    return {
      id: existing?.id,
      code: config.serviceType,
      label: existing?.label ?? config.serviceType,
      defaultUnitPrice: config.defaultUnitPrice ?? existing?.defaultUnitPrice ?? 0,
      unit: existing?.unit ?? 'PRESTATION',
      taxable: config.taxApplicable,
      active: config.isActive,
      billable: config.isBillable,
      mandatory: config.mandatory,
      sortOrder: config.sortOrder ?? existing?.sortOrder ?? 0,
      estimatedDurationMinutes: existing?.estimatedDurationMinutes,
      defaultCost: config.defaultCost ?? existing?.defaultCost ?? 0,
    };
  }
}

function toServiceConfig(def: BackendServiceDefinition): ServiceConfig {
  return {
    serviceType: def.code,
    isActive: def.active,
    isBillable: def.billable,
    taxApplicable: def.taxable,
    mandatory: def.mandatory,
    defaultUnitPrice: def.defaultUnitPrice,
    sortOrder: def.sortOrder,
  };
}
