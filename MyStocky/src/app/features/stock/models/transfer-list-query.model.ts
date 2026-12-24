import { ListQuery } from '../../../core/models/list-query.model';

export interface TransferListQuery extends ListQuery {
  status?: string;
  sourceLocation?: string;
  destinationLocation?: string;
  dateFrom?: string;
  dateTo?: string;
}
