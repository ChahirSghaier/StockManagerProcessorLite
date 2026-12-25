import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import {
  CreatePurchaseOrderRequest, CreateSupplierRequest,
  PurchaseOrderResponse, ReceiveRequest, ReceiveResponse, SupplierResponse,
} from '../models/receiving.model';
import { ReceivingListQuery } from '../models/receiving-list-query.model';
import { SupplierListQuery } from '../models/supplier-list-query.model';

@Injectable({ providedIn: 'root' })
export class ReceivingService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  private poBase(): string {
    return '/admin/procurement/purchase-orders';
  }

  private supplierBase(): string {
    return '/admin/procurement/suppliers';
  }

  private receiveBase(): string {
    return '/admin/procurement/receiving';
  }

  listPurchaseOrders(query?: ReceivingListQuery): Observable<PagedResponse<PurchaseOrderResponse>> {
    const params = QueryParamsBuilder.from(query ?? { page: 0, pageSize: 20 }, {
      status: query?.status,
      supplierId: query?.supplierId,
      fromDate: query?.fromDate,
      toDate: query?.toDate,
    });
    return this.http.get<PagedResponse<PurchaseOrderResponse>>(this.api.url(this.poBase()), { params });
  }

  getPurchaseOrder(id: string): Observable<PurchaseOrderResponse> {
    return this.http.get<PurchaseOrderResponse>(this.api.url(`${this.poBase()}/${encodeURIComponent(id)}`));
  }

  createPurchaseOrder(request: CreatePurchaseOrderRequest): Observable<PurchaseOrderResponse> {
    return this.http.post<PurchaseOrderResponse>(this.api.url(this.poBase()), request);
  }

  submitPurchaseOrder(id: string): Observable<void> {
    return this.http.post<void>(this.api.url(`${this.poBase()}/${encodeURIComponent(id)}/submit`), {});
  }

  approvePurchaseOrder(id: string): Observable<void> {
    return this.http.post<void>(this.api.url(`${this.poBase()}/${encodeURIComponent(id)}/approve`), {});
  }

  cancelPurchaseOrder(id: string): Observable<void> {
    return this.http.post<void>(this.api.url(`${this.poBase()}/${encodeURIComponent(id)}/cancel`), {});
  }

  listSuppliers(query?: SupplierListQuery): Observable<PagedResponse<SupplierResponse>> {
    const params = QueryParamsBuilder.from(query ?? { page: 0, pageSize: 20 }, {
      active: query?.active != null ? String(query.active) : undefined,
    });
    return this.http.get<PagedResponse<SupplierResponse>>(this.api.url(this.supplierBase()), { params });
  }

  getSupplier(id: string): Observable<SupplierResponse> {
    return this.http.get<SupplierResponse>(this.api.url(`${this.supplierBase()}/${encodeURIComponent(id)}`));
  }

  createSupplier(request: CreateSupplierRequest): Observable<SupplierResponse> {
    return this.http.post<SupplierResponse>(this.api.url(this.supplierBase()), request);
  }

  updateSupplier(id: string, request: CreateSupplierRequest): Observable<SupplierResponse> {
    return this.http.put<SupplierResponse>(
      this.api.url(`${this.supplierBase()}/${encodeURIComponent(id)}`), request);
  }

  activateSupplier(id: string, active: boolean): Observable<SupplierResponse> {
    return this.http.patch<SupplierResponse>(
      this.api.url(`${this.supplierBase()}/${encodeURIComponent(id)}/activation`),
      { active });
  }

  receiveLine(orderId: string, request: ReceiveRequest): Observable<ReceiveResponse> {
    return this.http.post<ReceiveResponse>(
      this.api.url(`${this.receiveBase()}/${encodeURIComponent(orderId)}/receive-line`),
      request,
    );
  }
}
