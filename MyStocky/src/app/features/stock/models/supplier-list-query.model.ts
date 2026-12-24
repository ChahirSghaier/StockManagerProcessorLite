import { ListQuery } from '../../../core/models/list-query.model';

export interface SupplierListQuery extends ListQuery {
  active?: boolean;
}
