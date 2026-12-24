import { ListQuery } from '../../../core/models/list-query.model';

export interface AdminUserListQuery extends ListQuery {
  role?: string;
  status?: string;
}
