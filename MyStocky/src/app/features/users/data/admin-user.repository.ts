import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import { AdminUser, AdminUserStatus, AdminUserUpsertRequest } from '../models/admin-user.model';
import { AdminUserListQuery } from '../models/admin-user-list-query.model';
import { PagedResponse } from '../../../core/models/paged-response.model';

@Injectable({ providedIn: 'root' })
export class AdminUserRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  listByQuery(query: AdminUserListQuery): Observable<PagedResponse<AdminUser>> {
    return this.list(query);
  }

  list(query?: AdminUserListQuery): Observable<PagedResponse<AdminUser>> {
    const params = QueryParamsBuilder.from(query ?? { page: 0, pageSize: 20 }, {
      role: query?.role,
      status: query?.status,
    });
    return this.http.get<PagedResponse<any>>(this.api.url('/admin/users'), { params }).pipe(
      map((response) => ({
        content: (response.content ?? []).map((u) => this.mapUser(u)),
        totalElements: response.totalElements ?? 0,
        totalPages: response.totalPages ?? 1,
        page: response.page ?? 0,
        pageSize: response.pageSize ?? (query?.pageSize ?? 20),
        hasNext: response.hasNext ?? false,
        hasPrevious: response.hasPrevious ?? false,
      })),
    );
  }

  getById(userId: string): Observable<AdminUser | null> {
    return this.http.get<AdminUser>(this.api.url(`/admin/users/${userId}`)).pipe(
      map((u: any) => this.mapUser(u)),
    );
  }

  create(request: AdminUserUpsertRequest): Observable<AdminUser> {
    return this.http.post<AdminUser>(this.api.url('/admin/users'), request);
  }

  update(userId: string, request: AdminUserUpsertRequest): Observable<AdminUser> {
    return this.http.put<AdminUser>(this.api.url(`/admin/users/${userId}`), request);
  }

  updateStatus(userId: string, status: AdminUserStatus | boolean): Observable<AdminUser> {
    const payload = typeof status === 'boolean' ? { active: status } : { status };
    return this.http.patch<AdminUser>(this.api.url(`/admin/users/${userId}/status`), payload);
  }

  delete(userId: string): Observable<void> {
    return this.http.delete<void>(this.api.url(`/admin/users/${userId}`));
  }

  private mapUser(u: any): AdminUser {
    return {
      id: u.id ?? '',
      username: u.username ?? '',
      email: u.email ?? '',
      fullName: u.fullName ?? u.fullname ?? '',
      role: u.role ?? '',
      status: u.status ?? '',
      createdAt: u.createdAt ?? undefined,
      lastLogin: u.lastLogin ?? undefined,
      gender: u.gender ?? undefined,
      preferredLanguage: u.preferredLanguage ?? undefined,
    };
  }
}
