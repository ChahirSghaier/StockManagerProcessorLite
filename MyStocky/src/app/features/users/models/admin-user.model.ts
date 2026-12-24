import { SmpRole } from '../../../core/models/smp.types';

export type AdminUserStatus = 'active' | 'inactive' | 'suspended' | 'disabled' | string;

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: SmpRole | string;
  status: AdminUserStatus;
  createdAt?: string;
  lastLogin?: string;
  gender?: string;
  preferredLanguage?: string;
}

export interface AdminUserListFilter {
  q?: string;
  role?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminUserUpsertRequest {
  username: string;
  email: string;
  fullName: string;
  password?: string;
  role: SmpRole | string;
  status: AdminUserStatus;
  gender?: string;
  preferredLanguage?: string;
}
