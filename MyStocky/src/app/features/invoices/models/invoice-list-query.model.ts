import { ListQuery } from '../../../core/models/list-query.model';

export interface InvoiceListQuery extends ListQuery {
  status?: string;
  type?: string;
  nature?: string;
  source?: string;
  dateFrom?: string;
  dateTo?: string;
}
