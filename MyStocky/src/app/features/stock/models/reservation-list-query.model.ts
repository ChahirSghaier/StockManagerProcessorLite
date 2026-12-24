import { ListQuery } from '../../../core/models/list-query.model';

export interface ReservationListQuery extends ListQuery {
  status?: string;
  productId?: string;
  locationCode?: string;
  dateFrom?: string;
  dateTo?: string;
}
