import { CommonModule, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import {
  BackupRecord,
  DataExchangeHistoryRecord,
  WorkspaceHubService,
} from '../../../core/services/workspace-hub.service';

@Component({
  selector: 'app-data-database-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, DatePipe, TranslatePipe, PageHeaderComponent],
  template: `
    <app-page-header
      [eyebrow]="'workspaces.dataExchange.title' | translate"
      [title]="(view() === 'backups' ? 'workspaces.dataExchange.nav.backups' : 'workspaces.dataExchange.nav.database') | translate"
      [description]="'workspaces.dataExchange.db_desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/data-exchange/export">
        {{ 'workspaces.dataExchange.nav.export' | translate }}
      </a>
    </app-page-header>

    <section class="pillars-grid">
      <article class="pillar-card safe">
        <strong>1. {{ 'workspaces.dataExchange.pillar_backup' | translate }}</strong>
        <p>{{ 'workspaces.dataExchange.pillar_backup_desc' | translate }}</p>
      </article>
      <article class="pillar-card warn">
        <strong>2. {{ 'workspaces.dataExchange.pillar_restore' | translate }}</strong>
        <p>{{ 'workspaces.dataExchange.pillar_restore_desc' | translate }}</p>
      </article>
      <article class="pillar-card info">
        <strong>3. {{ 'workspaces.dataExchange.pillar_export' | translate }}</strong>
        <p>{{ 'workspaces.dataExchange.pillar_export_desc' | translate }}</p>
      </article>
    </section>

    <div class="feedback ok" *ngIf="successMsg() as msg">{{ msg }}</div>
    <div class="feedback err" *ngIf="errorMsg() as msg">{{ msg }}</div>

    <section class="panel-card">
      <h3>{{ 'workspaces.dataExchange.create_backup_title' | translate }}</h3>
      <div class="create-row">
        <input
          type="text"
          [(ngModel)]="backupLabel"
          [placeholder]="'workspaces.dataExchange.backup_label_ph' | translate"
        />
        <button type="button" class="smp-action-primary" [disabled]="busy()" (click)="createBackup()">
          {{ busy() ? ('common.loading' | translate) : ('workspaces.dataExchange.create_backup_btn' | translate) }}
        </button>
      </div>
    </section>

    <section class="panel-card">
      <h3>{{ 'workspaces.dataExchange.backups_list_title' | translate }}</h3>
      <div class="table-wrap" *ngIf="backups().length; else emptyBkp">
        <table>
          <thead>
            <tr>
              <th>{{ 'workspaces.dataExchange.col_label' | translate }}</th>
              <th>{{ 'workspaces.dataExchange.col_type' | translate }}</th>
              <th>{{ 'workspaces.dataExchange.col_date' | translate }}</th>
              <th>{{ 'workspaces.dataExchange.col_size' | translate }}</th>
              <th>{{ 'workspaces.dataExchange.col_actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let b of backups()">
              <td>
                <strong>{{ b.label }}</strong>
                <div class="meta">{{ b.counts.products }} produits &bull; {{ b.counts.invoices }} factures &bull; {{ b.counts.customers }} clients</div>
              </td>
              <td>
                <span class="type-pill" [class.safety]="b.type === 'SAFETY_PRE_RESTORE'">
                  {{ b.type === 'SAFETY_PRE_RESTORE' ? 'Securite pre-restauration' : 'Complete' }}
                </span>
              </td>
              <td>{{ b.createdAt | date:'short' }}</td>
              <td>{{ formatBytes(b.sizeBytes) }}</td>
              <td class="actions-cell">
                <a class="link-btn" [href]="hub.backupDownloadUrl(b.id)" target="_self">{{ 'workspaces.dataExchange.download' | translate }}</a>
                <button type="button" class="link-btn danger" [disabled]="busy()" (click)="pendingRestore.set(b)">
                  {{ 'workspaces.dataExchange.restore' | translate }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ng-template #emptyBkp><p class="empty-msg">{{ 'workspaces.dataExchange.no_backups' | translate }}</p></ng-template>
    </section>

    <section class="panel-card">
      <h3>{{ 'workspaces.dataExchange.history_title' | translate }}</h3>
      <div class="table-wrap" *ngIf="history().length; else emptyHist">
        <table>
          <thead>
            <tr>
              <th>{{ 'workspaces.dataExchange.col_date' | translate }}</th>
              <th>{{ 'workspaces.dataExchange.col_type' | translate }}</th>
              <th>{{ 'workspaces.dataExchange.col_summary' | translate }}</th>
              <th>{{ 'workspaces.dataExchange.col_status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let h of history()">
              <td>{{ h.createdAt | date:'short' }}</td>
              <td><span class="type-pill">{{ h.type }}</span></td>
              <td>{{ h.summary }}</td>
              <td><span class="status-pill" [ngClass]="'st-' + h.status">{{ h.status }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <ng-template #emptyHist><p class="empty-msg">{{ 'workspaces.dataExchange.no_history' | translate }}</p></ng-template>
    </section>

    <!-- Safe restore confirmation modal -->
    <div class="modal-backdrop" *ngIf="pendingRestore() as bkp" (click)="pendingRestore.set(null)">
      <div class="modal-box" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
        <h3>{{ 'workspaces.dataExchange.confirm_restore_title' | translate }}</h3>
        <p>{{ 'workspaces.dataExchange.confirm_restore_body' | translate: { label: bkp.label } }}</p>
        <div class="modal-actions">
          <button type="button" class="smp-action-secondary" (click)="pendingRestore.set(null)">{{ 'common.cancel' | translate }}</button>
          <button type="button" class="smp-action-primary" [disabled]="busy()" (click)="confirmRestore(bkp)">
            {{ 'workspaces.dataExchange.confirm_restore_btn' | translate }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .pillars-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .pillar-card { padding: 14px 16px; border-radius: 14px; background: var(--smp-surface); border: 1px solid var(--smp-border); border-top: 3px solid var(--smp-primary); display: grid; gap: 4px; }
    .pillar-card.safe { border-top-color: #10b981; }
    .pillar-card.warn { border-top-color: #f59e0b; }
    .pillar-card.info { border-top-color: #1d4ed8; }
    .pillar-card strong { font-size: 0.92rem; color: var(--smp-text); }
    .pillar-card p { margin: 0; font-size: 0.8rem; color: var(--smp-text-secondary); line-height: 1.4; }

    .feedback { padding: 12px 16px; border-radius: 12px; margin-bottom: 14px; font-weight: 700; font-size: 0.86rem; }
    .feedback.ok { background: var(--smp-success-soft); color: var(--smp-success-deep); }
    .feedback.err { background: var(--smp-danger-soft); color: var(--smp-danger-deep); }

    .panel-card { padding: 18px; border-radius: 16px; background: var(--smp-surface); border: 1px solid var(--smp-border); margin-bottom: 14px; }
    .panel-card h3 { margin: 0 0 12px; font-size: 1.02rem; font-weight: 800; color: var(--smp-text); }
    .create-row { display: flex; gap: 10px; flex-wrap: wrap; }
    .create-row input { flex: 1; min-width: 220px; min-height: 40px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--smp-border); background: var(--smp-surface-soft); color: var(--smp-text); }

    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
    th, td { text-align: start; padding: 10px 8px; border-bottom: 1px solid var(--smp-border-soft, var(--smp-border)); vertical-align: middle; }
    th { font-size: 0.72rem; color: var(--smp-muted); text-transform: uppercase; }
    .meta { font-size: 0.74rem; color: var(--smp-muted); margin-top: 2px; }
    .actions-cell { display: flex; gap: 8px; align-items: center; }
    .link-btn { background: none; border: 1px solid var(--smp-border); border-radius: 8px; padding: 4px 10px; font-size: 0.78rem; font-weight: 700; color: var(--smp-primary); text-decoration: none; cursor: pointer; }
    .link-btn.danger { color: var(--smp-danger-deep); border-color: var(--smp-danger-border); }
    .type-pill { display: inline-flex; padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 800; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); }
    .type-pill.safety { background: var(--smp-warning-soft); color: var(--smp-warning-deep); border-color: transparent; }
    .status-pill { display: inline-flex; padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 800; }
    .st-SUCCESS { background: var(--smp-success-soft); color: var(--smp-success-deep); }
    .st-PARTIAL { background: var(--smp-warning-soft); color: var(--smp-warning-deep); }
    .st-FAILED { background: var(--smp-danger-soft); color: var(--smp-danger-deep); }
    .empty-msg { color: var(--smp-muted); font-size: 0.86rem; margin: 0; }

    .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.5); display: grid; place-items: center; z-index: 1000; padding: 16px; }
    .modal-box { background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 18px; padding: 20px; max-width: 460px; width: 100%; display: grid; gap: 12px; box-shadow: var(--smp-shadow-lg); }
    .modal-box h3 { margin: 0; }
    .modal-box p { margin: 0; font-size: 0.88rem; color: var(--smp-text-secondary); line-height: 1.5; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; }

    @media (max-width: 900px) { .pillars-grid { grid-template-columns: 1fr; } }
  `],
})
export class DataDatabasePage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly hub = inject(WorkspaceHubService);
  private readonly destroyRef = inject(DestroyRef);

  readonly view = signal<'overview' | 'backups'>('overview');
  readonly backups = signal<BackupRecord[]>([]);
  readonly history = signal<DataExchangeHistoryRecord[]>([]);
  readonly busy = signal(false);
  readonly successMsg = signal<string | null>(null);
  readonly errorMsg = signal<string | null>(null);
  readonly pendingRestore = signal<BackupRecord | null>(null);
  backupLabel = '';

  ngOnInit(): void {
    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.view.set((data['view'] as 'overview' | 'backups') || 'overview');
    });
    this.refresh();
  }

  refresh(): void {
    this.hub.listBackups().pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef)).subscribe((list) => this.backups.set(list));
    this.hub.listExchangeHistory().pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef)).subscribe((list) => this.history.set(list));
  }

  createBackup(): void {
    this.busy.set(true);
    this.successMsg.set(null);
    this.errorMsg.set(null);
    this.hub.createBackup(this.backupLabel.trim() || undefined)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.busy.set(false);
        if (res) {
          this.backupLabel = '';
          this.successMsg.set(`Sauvegarde creee : ${res.label}`);
          this.refresh();
        } else {
          this.errorMsg.set('Impossible de creer la sauvegarde.');
        }
      });
  }

  confirmRestore(bkp: BackupRecord): void {
    this.busy.set(true);
    this.successMsg.set(null);
    this.errorMsg.set(null);
    this.pendingRestore.set(null);
    this.hub.restoreBackup(bkp.id)
      .pipe(catchError((err) => {
        this.errorMsg.set(err?.error?.message || 'Restauration impossible pour cette sauvegarde.');
        return of(null);
      }), takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.busy.set(false);
        if (res) {
          this.successMsg.set(`Restauration reussie. Une sauvegarde de securite (${res.safetyBackup.label}) a ete creee automatiquement.`);
          this.refresh();
        }
      });
  }

  formatBytes(bytes: number): string {
    if (!bytes) return '0 o';
    if (bytes < 1024) return `${bytes} o`;
    return `${(bytes / 1024).toFixed(1)} Ko`;
  }
}
