export interface ListQuery {
  page: number;
  pageSize: number;
  search?: string;
  sort?: string;
  direction?: 'ASC' | 'DESC';
}
