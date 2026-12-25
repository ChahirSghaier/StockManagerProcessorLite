import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from './api-url.service';

export interface WorkspaceHubSummary {
  stats: {
    monthlyRevenue: number;
    salesInvoicesCount: number;
    auditEvents: number;
  };
  enterprise: {
    customersCount: number;
    suppliersCount: number;
    pendingInvoices: number;
    totalInvoices: number;
  };
  stock: {
    productsCount: number;
    categoriesCount: number;
    locationsCount: number;
    alertsCount: number;
  };
  sessions: {
    totalSessions: number;
    openSessions: number;
    agentsCount: number;
  };
  dataExchange: {
    backupsCount: number;
    operationsCount: number;
    lastBackupAt: string | null;
  };
}

export interface BackupRecord {
  id: string;
  label: string;
  createdAt: string;
  type: 'FULL_SNAPSHOT' | 'SAFETY_PRE_RESTORE' | string;
  sizeBytes: number;
  counts: {
    products: number;
    categories: number;
    customers: number;
    suppliers: number;
    invoices: number;
  };
}

export interface DataExchangeHistoryRecord {
  id: string;
  type: 'IMPORT_SAGE' | 'IMPORT_FILE' | 'EXPORT' | 'BACKUP' | 'RESTORE' | string;
  source: string;
  entity: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED' | string;
  summary: string;
  importedCount: number;
  skippedCount: number;
  errorCount: number;
  performedBy: string;
  createdAt: string;
}

export interface DataExchangeImportResult {
  record: DataExchangeHistoryRecord;
  importedCount: number;
  skippedCount: number;
  errorCount: number;
  errors: Array<{ line: number; reason: string }>;
}

@Injectable({ providedIn: 'root' })
export class WorkspaceHubService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getSummary(): Observable<WorkspaceHubSummary> {
    return this.http.get<WorkspaceHubSummary>(this.api.url('/workspace/summary'));
  }

  listBackups(): Observable<BackupRecord[]> {
    return this.http.get<BackupRecord[]>(this.api.url('/admin/backups'));
  }

  createBackup(label?: string): Observable<BackupRecord> {
    return this.http.post<BackupRecord>(this.api.url('/admin/backups'), { label });
  }

  restoreBackup(id: string): Observable<{ restoredFrom: string; safetyBackup: BackupRecord; restoredAt: string }> {
    return this.http.post<{ restoredFrom: string; safetyBackup: BackupRecord; restoredAt: string }>(
      this.api.url(`/admin/backups/${encodeURIComponent(id)}/restore`),
      {},
    );
  }

  backupDownloadUrl(id: string): string {
    return this.api.url(`/admin/backups/${encodeURIComponent(id)}/download`);
  }

  listExchangeHistory(): Observable<DataExchangeHistoryRecord[]> {
    return this.http.get<DataExchangeHistoryRecord[]>(this.api.url('/data-exchange/history'));
  }

  commitImport(payload: {
    entity: 'products' | 'customers' | 'suppliers';
    source: 'SAGE' | 'FILE';
    fileName: string;
    rows: Record<string, string | number>[];
    skipDuplicates: boolean;
  }): Observable<DataExchangeImportResult> {
    return this.http.post<DataExchangeImportResult>(this.api.url('/data-exchange/import'), payload);
  }

  exportUrl(entity: 'products' | 'customers' | 'suppliers' | 'invoices', format: 'csv' | 'json'): string {
    return this.api.url(`/data-exchange/export/${entity}?format=${format}`);
  }
}
