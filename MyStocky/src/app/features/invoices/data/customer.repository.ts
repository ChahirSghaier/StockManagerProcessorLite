import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '@core/models/paged-response.model';
import { ListQuery } from '@core/models/list-query.model';
import { Customer } from '../models/customer.model';

@Injectable({ providedIn: 'root' })
export class CustomerRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  listByQuery(query: ListQuery): Observable<PagedResponse<Customer>> {
    const params = new HttpParams()
      .set('q', query.search ?? '')
      .set('page', query.page ?? 0)
      .set('pageSize', query.pageSize ?? 10);
    return this.http.get<PagedResponse<Customer>>(this.api.url('/customers/search-paged'), { params });
  }

  getById(id: number): Observable<Customer> {
    return this.http.get<Customer>(this.api.url(`/customers/${id}`));
  }
}
