import { ListQuery } from '../../../core/models/list-query.model';

export interface CustomerListQuery extends ListQuery {
  status?: 'active' | 'inactive';
  segment?: string;
}
