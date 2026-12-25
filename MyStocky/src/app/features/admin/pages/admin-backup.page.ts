import { CommonModule, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';

@Component({
  selector: 'app-admin-backup',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, PageHeaderComponent, DatePipe, TranslatePipe, ConfirmModalComponent],
  template: `
    <app-page-header
      [title]="'admin.backup.title' | translate"
      [subtitle]="'admin.backup.subtitle' | translate"
      [description]="'admin.backup.description' | translate"
    />

    <div class="success-banner" role="status" *ngIf="successMessage() as msg">
      <span>&#10003;</span> <span>{{ msg }}</span>
    </div>
    <div class="error-banner" role="alert" *ngIf="errorMessage() as msg">
      <span>&#10007;</span> <span>{{ msg }}</span>
    </div>

    <div class="info-banner" role="status" *ngIf="!electronAvailable">
      {{ 'admin.backup.electron_required' | translate }}
    </div>

    <div class="action-row">
      <button type="button" class="smp-action-primary" (click)="createBackup()" [disabled]="!electronAvailable || busy() || loading()">
        {{ busy() ? ('admin.backup.processing' | translate) : ('admin.backup.create_now' | translate) }}
      </button>
      <button type="button" class="smp-action-secondary" (click)="openBackupFolder()" [disabled]="!electronAvailable || busy()">
        {{ 'admin.backup.open_folder' | translate }}
      </button>
      <button type="button" class="smp-action-secondary" (click)="refresh()" [disabled]="!electronAvailable || loading() || busy()">
        {{ 'admin.backup.refresh' | translate }}
      </button>
    </div>

    <section class="smp-card" *ngIf="busy()">
      <p class="busy-text" role="status">{{ 'admin.backup.processing_description' | translate }}</p>
    </section>

    <section class="smp-card" *ngIf="loading()" role="status" aria-live="polite">
      <p class="busy-text">{{ 'common.loading' | translate }}</p>
    </section>

    <section class="smp-card" *ngIf="electronAvailable && !loading() && !errorMessage() && backups().length === 0 && !busy()">
      <p class="empty-text">{{ 'admin.backup.empty' | translate }}</p>
    </section>

    <ng-container *ngIf="backups() as list">
      <section class="smp-card" *ngFor="let b of list">
        <div class="backup-header">
          <strong>{{ b.date }}</strong>
          <span class="badge">{{ 'admin.backup.file_count' | translate: { count: b.files.length } }}</span>
        </div>
        <div class="backup-files">
          @for (f of b.files; track f.name) {
            <div class="file-row">
              <span class="file-name">{{ f.name }}</span>
              <span class="file-size">{{ formatBytes(f.size) }}</span>
              <span class="file-date">{{ f.mtime | date:'short' }}</span>
            </div>
          }
        </div>
        <div class="backup-actions">
          <button type="button" class="smp-action-secondary sm" (click)="restore(b.path)" [disabled]="busy()">
            {{ 'admin.backup.restore' | translate }}
          </button>
        </div>
      </section>
    </ng-container>

    <app-confirm-modal
      [isOpen]="pendingRestorePath() !== null"
      tone="warning"
      [title]="'admin.backup.restore' | translate"
      [message]="'admin.backup.restore_confirmation' | translate"
      [confirmLabel]="'admin.backup.restore' | translate"
      [cancelLabel]="'common.cancel' | translate"
      [processing]="busy()"
      (confirm)="confirmRestore()"
      (cancel)="cancelRestore()"
    />
  `,
  styles: [`
    .action-row { display:flex; gap:10px; margin-bottom:20px; flex-wrap:wrap; }
    .success-banner { display:flex; align-items:center; gap:8px; padding:12px 16px; border-radius:12px; background:#1a3a1a; color:#66bb6a; margin-bottom:16px; font-weight:600; }
    .error-banner { display:flex; align-items:center; gap:8px; padding:12px 16px; border-radius:12px; background:#3a1a1a; color:#ef5350; margin-bottom:16px; font-weight:600; }
    .info-banner { padding:12px 16px; border-radius:12px; background:var(--smp-bg-card); color:var(--smp-text-muted,#999); margin-bottom:16px; }
    .busy-text { text-align:center; color:var(--smp-text-muted,#999); padding:16px; }
    .empty-text { text-align:center; color:var(--smp-text-muted,#999); padding:32px; }
    .backup-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; }
    .badge { background:var(--smp-bg-card); padding:2px 10px; border-radius:999px; font-size:11px; font-weight:600; }
    .backup-files { margin-bottom:8px; }
    .file-row { display:flex; gap:12px; padding:4px 0; font-size:13px; border-bottom:1px solid var(--smp-border,#2a2a2a); }
    .file-name { flex:1; min-width:0; overflow-wrap:anywhere; font-family:monospace; font-size:12px; }
    .file-size { width:80px; flex-shrink:0; text-align:end; color:var(--smp-text-muted,#999); }
    .file-date { width:140px; flex-shrink:0; text-align:end; color:var(--smp-text-muted,#999); font-size:12px; }
    .backup-actions { display:flex; gap:8px; }
    .smp-action-primary, .smp-action-secondary { cursor:pointer; }
    .smp-action-primary:disabled, .smp-action-secondary:disabled { opacity:.5; cursor:not-allowed; }
    @media (max-width: 560px) {
      .file-row { flex-wrap:wrap; }
      .file-name { flex-basis:100%; }
      .file-date { width:auto; }
    }
  `],
})
export class AdminBackupPage {
  private readonly translate = inject(TranslateService);
  private readonly api = () => window.electronAPI;

  readonly backups = signal<BackupEntry[]>([]);
  readonly electronAvailable = !!window.electronAPI;
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly pendingRestorePath = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    const api = this.api();
    this.clearMessages();
    if (!api) {
      this.backups.set([]);
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    try {
      await this.loadBackups(api);
    } catch (error: unknown) {
      this.backups.set([]);
      this.errorMessage.set(this.errorText(error, 'admin.backup.errors.load'));
    } finally {
      this.loading.set(false);
    }
  }

  async createBackup(): Promise<void> {
    const api = this.api();
    if (!api || this.busy() || this.loading()) return;
    this.busy.set(true);
    this.clearMessages();
    try {
      const result = await api.createBackup();
      if (result.created) {
        const createdMessage = this.translate.instant('admin.backup.messages.created');
        this.successMessage.set(result.files?.length
          ? `${createdMessage} ${result.files.join(', ')}`
          : createdMessage);
        try {
          await this.loadBackups(api);
        } catch (error: unknown) {
          this.errorMessage.set(this.errorText(error, 'admin.backup.errors.refresh'));
        }
      }
      if (!result.ok) {
        this.errorMessage.set(result.error || this.translate.instant('admin.backup.errors.create'));
      }
    } catch (e: unknown) {
      this.errorMessage.set(this.errorText(e, 'admin.backup.errors.create'));
    } finally {
      this.busy.set(false);
    }
  }

  restore(backupPath: string): void {
    const api = this.api();
    if (!api || this.busy()) return;
    this.pendingRestorePath.set(backupPath);
  }

  cancelRestore(): void {
    if (this.busy()) return;
    this.pendingRestorePath.set(null);
  }

  async confirmRestore(): Promise<void> {
    const backupPath = this.pendingRestorePath();
    const api = this.api();
    if (!backupPath || !api || this.busy()) return;
    this.pendingRestorePath.set(null);
    this.busy.set(true);
    this.clearMessages();
    try {
      const result = await api.restoreBackup(backupPath);
      if (result.ok) {
        this.successMessage.set(this.translate.instant('admin.backup.messages.restored'));
        setTimeout(() => window.location.reload(), 1500);
      } else {
        this.errorMessage.set(result.error || this.translate.instant('admin.backup.errors.restore'));
      }
    } catch (e: unknown) {
      this.errorMessage.set(this.errorText(e, 'admin.backup.errors.restore'));
    } finally {
      this.busy.set(false);
    }
  }

  async openBackupFolder(): Promise<void> {
    const api = this.api();
    if (!api || this.busy()) return;
    this.clearMessages();
    try {
      const result = await api.openBackupFolder();
      if (!result.ok) this.errorMessage.set(result.error || this.translate.instant('admin.backup.errors.open_folder'));
    } catch (error: unknown) {
      this.errorMessage.set(this.errorText(error, 'admin.backup.errors.open_folder'));
    }
  }

  formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  private clearMessages(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }

  private async loadBackups(api: ElectronApi): Promise<void> {
    this.backups.set(await api.listBackups());
  }

  private errorText(error: unknown, fallbackKey: string): string {
    if (error instanceof Error && error.message) return error.message;
    return this.translate.instant(fallbackKey);
  }
}
