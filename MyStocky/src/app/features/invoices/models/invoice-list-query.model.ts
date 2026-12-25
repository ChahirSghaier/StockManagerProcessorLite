import { ListQuery } from '../../../core/models/list-query.model';

export interface InvoiceListQuery extends ListQuery {
  status?: string;
  type?: string;
  nature?: string;
  source?: string;
  origin?: string;
  sessionId?: string;
  agentId?: string;
  dateFrom?: string;
  dateTo?: string;
  customerId?: number | string;
  supplierId?: string;
}
