import { ListQuery } from '../../../core/models/list-query.model';

export interface ServiceExecutionListQuery extends ListQuery {
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  technician?: string;
  customer?: string;
  locationCode?: string;
}
