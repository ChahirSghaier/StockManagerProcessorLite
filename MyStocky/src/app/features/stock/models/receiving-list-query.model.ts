import { ListQuery } from '../../../core/models/list-query.model';

export interface ReceivingListQuery extends ListQuery {
  status?: string;
  supplierId?: string;
  fromDate?: string;
  toDate?: string;
}
