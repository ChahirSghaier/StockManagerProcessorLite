import { ListQuery } from '../../../core/models/list-query.model';

export interface ProductListQuery extends ListQuery {
  categoryId?: string;
  stockStatus?: 'all' | 'instock' | 'low' | 'out';
  brand?: string;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}
