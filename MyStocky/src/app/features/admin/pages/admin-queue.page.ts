import { CommonModule, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { QueueStatusService } from '../services/queue-status.service';

@Component({
  selector: 'app-admin-queue-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, PageHeaderComponent, KpiCardComponent, TranslatePipe, EmptyStateComponent, DatePipe],
  template: `
    <app-page-header
      [eyebrow]="'admin.queue.eyebrow' | translate"
      [title]="'admin.queue.title' | translate"
      [description]="'admin.queue.description' | translate"
    >
      <button type="button" class="smp-action-secondary" (click)="refresh()" [disabled]="loading()">
        {{ 'admin.queue.refresh' | translate }}
      </button>
      <button type="button" class="smp-action-primary" (click)="flushAll()" [disabled]="loading() || total() === 0">
        {{ 'admin.queue.flush_all' | translate }}
      </button>
    </app-page-header>

    <div class="success-banner" *ngIf="successMessage()" role="status">
      <span class="success-icon">&#10003;</span>
      <div><strong>{{ successMessage() }}</strong></div>
      <button type="button" class="dismiss-btn" (click)="successMessage.set(null)">&times;</button>
    </div>

    <section class="kpi-row">
      <app-kpi-card [label]="'admin.queue.pending' | translate" [value]="pending() + ''" hint="" tone="primary" />
      <app-kpi-card [label]="'admin.queue.retrying' | translate" [value]="retrying() + ''" hint="" tone="warning" />
      <app-kpi-card [label]="'admin.queue.poisoned' | translate" [value]="poisoned() + ''" hint="" tone="danger" />
      <app-kpi-card [label]="'admin.queue.total' | translate" [value]="total() + ''" hint="" tone="violet" />
      <app-kpi-card [label]="'admin.queue.today' | translate" [value]="today() + ''" hint="" tone="success" />
      <app-kpi-card [label]="'admin.queue.archived' | translate" [value]="archived() + ''" hint="" tone="violet" />
    </section>

    <section class="smp-card" *ngIf="error() as msg">
      <p class="error-text">{{ msg }}</p>
    </section>

    <ng-container *ngIf="loading() && entries().length === 0; else loaded">
      <div class="smp-card loading-state">{{ 'admin.queue.loading' | translate }}</div>
    </ng-container>

    <ng-template #loaded>
      <app-empty-state
        *ngIf="entries().length === 0 && !loading()"
        icon="inbox"
        [title]="'admin.queue.empty' | translate"
      />

      <div class="queue-table smp-card" *ngIf="entries().length > 0">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ 'admin.queue.col_id' | translate }}</th>
              <th scope="col">{{ 'admin.queue.col_method' | translate }}</th>
              <th scope="col">{{ 'admin.queue.col_path' | translate }}</th>
              <th scope="col">{{ 'admin.queue.col_status' | translate }}</th>
              <th scope="col">{{ 'admin.queue.col_retries' | translate }}</th>
              <th scope="col">{{ 'admin.queue.col_age' | translate }}</th>
              <th scope="col">{{ 'admin.queue.col_actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let entry of entries(); let i = index" [class.expanded]="expandedId() === entry.id">
              <td class="cell-id">{{ entry.id.slice(0, 8) }}...</td>
              <td><span class="method-badge" [class.get]="entry.method === 'GET'" [class.post]="entry.method === 'POST'" [class.put]="entry.method === 'PUT'" [class.delete]="entry.method === 'DELETE'">{{ entry.method }}</span></td>
              <td class="cell-path" [title]="entry.path">{{ entry.path }}</td>
              <td>
                <span class="status-badge" [class.pending]="entry.retries === 0" [class.retrying]="entry.retries > 0">
                  {{ entry.retries === 0 ? ('admin.queue.status_pending' | translate) : ('admin.queue.status_retrying' | translate) }}
                </span>
              </td>
              <td>{{ entry.retries }} / 10</td>
              <td>{{ age(entry.timestamp) }}</td>
              <td class="cell-actions">
                <button type="button" class="btn-icon" (click)="toggleExpand(entry.id)" [title]="'admin.queue.detail' | translate">&#9654;</button>
                <button type="button" class="btn-icon retry" (click)="retry(entry.id)" [title]="'admin.queue.retry' | translate">&#8635;</button>
                <button type="button" class="btn-icon discard" (click)="discard(entry.id)" [title]="'admin.queue.discard' | translate">&times;</button>
              </td>
            </tr>
            <tr *ngIf="expandedId()" class="detail-row">
              <td colspan="7">
                <div class="entry-detail" *ngIf="expandedEntry() as e">
                  <div class="detail-section">
                    <strong>{{ 'admin.queue.detail_headers' | translate }}</strong>
                    <pre>{{ formatHeaders(e.headers) }}</pre>
                  </div>
                  <div class="detail-section" *ngIf="e.body">
                    <strong>{{ 'admin.queue.detail_payload' | translate }}</strong>
                    <pre>{{ formatBody(e.body) }}</pre>
                  </div>
                  <div class="detail-section" *ngIf="e.lastError">
                    <strong>{{ 'admin.queue.detail_error' | translate }}</strong>
                    <pre class="error-text">{{ e.lastError }}</pre>
                  </div>
                  <div class="detail-section" *ngIf="e.idempotencyKey">
                    <strong>{{ 'admin.queue.detail_idempotency' | translate }}:</strong>
                    <code>{{ e.idempotencyKey }}</code>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </ng-template>
  `,
  styles: [`
    .kpi-row { display: flex; gap: 12px; margin-bottom: 16px; }
    .kpi-row app-kpi-card { flex: 1; min-width: 0; }
    .queue-table { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 12px; text-align: start; border-bottom: 1px solid var(--smp-border, #2a2a2a); }
    th { font-weight: 600; color: var(--smp-text-muted, #999); text-transform: uppercase; font-size: 11px; letter-spacing: 0.5px; }
    .cell-id { font-family: monospace; font-size: 12px; color: var(--smp-text-muted, #999); }
    .cell-path { max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: monospace; font-size: 12px; }
    .method-badge { display: inline-block; padding: 2px 6px; border-radius: 3px; font-weight: 600; font-size: 11px; background: var(--smp-bg-card, #1a1a1a); }
    .method-badge.post { color: #4caf50; }
    .method-badge.put { color: #ff9800; }
    .method-badge.delete { color: #f44336; }
    .method-badge.get { color: #2196f3; }
    .status-badge { display: inline-block; padding: 2px 8px; border-radius: 8px; font-size: 11px; font-weight: 600; }
    .status-badge.pending { background: #1a3a1a; color: #66bb6a; }
    .status-badge.retrying { background: #3a2a1a; color: #ffb74d; }
    .cell-actions { display: flex; gap: 4px; }
    .btn-icon { background: none; border: 1px solid var(--smp-border, #333); border-radius: 4px; padding: 4px 8px; cursor: pointer; color: var(--smp-text, #ccc); font-size: 14px; line-height: 1; }
    .btn-icon:hover { background: var(--smp-bg-hover, #2a2a2a); }
    .btn-icon.retry:hover { color: #4caf50; border-color: #4caf50; }
    .btn-icon.discard:hover { color: #f44336; border-color: #f44336; }
    .detail-row td { padding: 0; }
    .entry-detail { padding: 16px 24px; background: var(--smp-bg-input, #111); border-top: 1px solid var(--smp-border, #2a2a2a); }
    .detail-section { margin-bottom: 12px; }
    .detail-section strong { display: block; margin-bottom: 4px; font-size: 12px; color: var(--smp-text-muted, #999); text-transform: uppercase; letter-spacing: 0.5px; }
    .detail-section pre { margin: 0; padding: 8px; background: #0a0a0a; border-radius: 4px; font-size: 11px; overflow-x: auto; max-height: 200px; white-space: pre-wrap; word-break: break-all; }
    .detail-section code { font-size: 12px; color: var(--smp-text, #ccc); }
    .error-text { color: #f44336; font-size: 13px; }
    .loading-state { padding: 32px; text-align: center; color: var(--smp-text-muted, #999); }
  `],
})
export class AdminQueuePageComponent implements OnInit {
  private readonly queueStatus = inject(QueueStatusService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pending = signal(0);
  readonly retrying = signal(0);
  readonly poisoned = signal(0);
  readonly total = signal(0);
  readonly today = signal(0);
  readonly archived = signal(0);
  readonly entries = signal<QueueEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly expandedId = signal<string | null>(null);
  readonly expandedEntry = signal<QueueEntry | null>(null);

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    this.loading.set(true);
    this.error.set(null);
    this.queueStatus.status$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((s) => {
      this.pending.set(s.pending);
      this.retrying.set(s.retrying);
      this.poisoned.set(s.poisoned);
      this.total.set(s.total);
      this.today.set(s.totalToday);
      this.archived.set(s.archived);
    });
    this.queueStatus.entries$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((e) => {
      this.entries.set(e);
    });
    this.queueStatus.loading$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((l) => this.loading.set(l));
    this.queueStatus.error$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((e) => this.error.set(e));
    this.queueStatus.refreshStatus();
  }

  toggleExpand(id: string): void {
    if (this.expandedId() === id) {
      this.expandedId.set(null);
      this.expandedEntry.set(null);
    } else {
      this.expandedId.set(id);
      const entry = this.entries().find((e) => e.id === id) || null;
      this.expandedEntry.set(entry);
    }
  }

  async retry(id: string): Promise<void> {
    await this.queueStatus.retrySingle(id);
    this.showSuccess('admin.queue.retried');
  }

  async discard(id: string): Promise<void> {
    await this.queueStatus.discard(id);
    this.showSuccess('admin.queue.discarded');
  }

  async flushAll(): Promise<void> {
    await this.queueStatus.flushAll();
    this.showSuccess('admin.queue.flushed');
  }

  private showSuccess(key: string): void {
    this.successMessage.set(key);
    setTimeout(() => this.successMessage.set(null), 4000);
  }

  age(timestamp: string): string {
    const ms = Date.now() - new Date(timestamp).getTime();
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return '<1m';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ${mins % 60}m`;
    return `${Math.floor(hrs / 24)}d`;
  }

  formatHeaders(headers: Record<string, string>): string {
    const sanitized = { ...headers };
    delete sanitized['Authorization'];
    return JSON.stringify(sanitized, null, 2);
  }

  formatBody(body: unknown): string {
    try {
      return JSON.stringify(body, null, 2);
    } catch {
      return String(body);
    }
  }
}
