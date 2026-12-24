import { ListQuery } from '../../../core/models/list-query.model';

export interface ReturnListQuery extends ListQuery {
  status?: string;
  /** Business filter: 'inbound' | 'outbound' — NOT sort direction */
  returnDirection?: string;
  locationCode?: string;
}
