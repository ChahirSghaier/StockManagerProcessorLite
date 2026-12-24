import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Customer, CustomerInsights, CustomerSegmentResponse } from './customer.models';
import { CustomerListQuery } from '../models/customer-list-query.model';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import { ApiUrlService } from '../../../core/services/api-url.service';

@Injectable({ providedIn: 'root' })
export class CustomerRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  listByQuery(query: CustomerListQuery): Observable<PagedResponse<Customer>> {
    const params = QueryParamsBuilder.from(query, { q: query.search });
    return this.http.get<PagedResponse<Customer>>(this.api.url('/customers/search'), { params });
  }

  getById(id: number): Observable<Customer> {
    return this.http.get<Customer>(this.api.url(`/customers/${id}`));
  }

  create(customer: Customer): Observable<Customer> {
    return this.http.post<Customer>(this.api.url('/customers'), customer);
  }

  update(id: number, customer: Customer): Observable<Customer> {
    return this.http.put<Customer>(this.api.url(`/customers/${id}`), customer);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(this.api.url(`/customers/${id}`));
  }

  getInsights(id: number): Observable<CustomerInsights> {
    return this.http.get<CustomerInsights>(this.api.url(`/customers/${id}/insights`));
  }

  getSegment(id: number): Observable<CustomerSegmentResponse> {
    return this.http.get<CustomerSegmentResponse>(this.api.url(`/customers/${id}/segment`));
  }
}
