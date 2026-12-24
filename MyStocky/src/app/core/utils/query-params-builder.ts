import { HttpParams } from '@angular/common/http';
import { ListQuery } from '../models/list-query.model';

export class QueryParamsBuilder {
  static from(query: ListQuery, extras?: Record<string, string | number | undefined | null>): HttpParams {
    let params = new HttpParams();

    if (query.page != null) {
      params = params.set('page', query.page);
    }
    if (query.pageSize != null) {
      params = params.set('pageSize', query.pageSize);
    }
    if (query.search) {
      params = params.set('search', query.search);
    }
    if (query.sort) {
      params = params.set('sortBy', query.sort);
    } else {
      params = params.set('sortBy', 'dateCreation');
    }
    if (query.direction) {
      params = params.set('sortOrder', query.direction);
    } else {
      params = params.set('sortOrder', 'DESC');
    }

    if (extras) {
      for (const [key, value] of Object.entries(extras)) {
        if (value === undefined || value === null || value === '' || value === 'all') {
          continue;
        }
        params = params.set(key, String(value));
      }
    }

    return params;
  }
}
