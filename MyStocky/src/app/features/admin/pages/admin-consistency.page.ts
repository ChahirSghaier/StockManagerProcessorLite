import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { StatusBadgeComponent, type StatusTone } from '../../../shared/ui/status-badge.component';
import type { KpiTone } from '../../../shared/ui/kpi-card.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { ConsistencyRepository } from '../services/consistency.repository';
import type { ConsistencyIssue, ConsistencyDrift, ConsistencyReport, ConsistencyStatus, RebuildReport } from '../services/consistency.models';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';

@Component({
  selector: 'app-admin-consistency-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, PageHeaderComponent, StatusBadgeComponent, KpiCardComponent, ConfirmModalComponent, SkeletonListComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'admin.consistency.eyebrow' | translate"
      [title]="'admin.consistency.title' | translate"
      [description]="'admin.consistency.description' | translate"
    />

    <app-skeleton-list *ngIf="loading()" />

    <div *ngIf="error()" class="error-banner">
      <span>{{ translatedErrorKey() ? (translatedErrorKey() | translate) : error() }}</span>
    </div>

    <!-- Status Card -->
    <section class="status-card" *ngIf="report() as r">
      <div class="score-section">
        <svg class="score-ring" viewBox="0 0 120 120">
          <circle class="ring-bg" cx="60" cy="60" r="52" fill="none" stroke-width="10" />
          <circle class="ring-fg" [style.stroke-dasharray]="326.7" [style.stroke-dashoffset]="326.7 - (r.integrityScore / 100) * 326.7"
            cx="60" cy="60" r="52" fill="none" stroke-width="10" stroke-linecap="round"
            [style.stroke]="scoreColor(r.integrityScore)" [style.transform]="'rotate(-90deg)'" [style.transform-origin]="'60px 60px'" />
          <text x="60" y="56" text-anchor="middle" class="score-value">{{ r.integrityScore }}</text>
          <text x="60" y="74" text-anchor="middle" class="score-max">/ 100</text>
        </svg>
      </div>
      <div class="status-meta">
        <div class="meta-row">
          <app-status-badge [label]="statusLabel(r.status) | translate" [tone]="statusTone(r.status)" />
        </div>
        <div class="meta-row muted">{{ 'admin.consistency.checked_at' | translate }}: {{ r.checkedAt | date:'medium' }}</div>
        <div class="meta-row muted">{{ 'admin.consistency.total_balances' | translate }}: {{ r.totalBalances }}</div>
      </div>
      <div class="status-actions">
        <button class="smp-action-primary" type="button" (click)="doCheck()" [disabled]="running()">
          {{ 'admin.consistency.check_btn' | translate }}
        </button>
        <button class="smp-action-secondary" type="button" (click)="doDryRun()" [disabled]="running()">
          {{ 'admin.consistency.dry_run_btn' | translate }}
        </button>
        <button class="smp-action-danger" type="button" (click)="confirmRebuildAll()" [disabled]="running()">
          {{ 'admin.consistency.rebuild_btn' | translate }}
        </button>
      </div>
    </section>

    <!-- Initial state (no report yet) -->
    <div class="empty-state" *ngIf="!report() && !loading()">
      <p>{{ 'admin.consistency.no_report' | translate }}</p>
      <button class="smp-action-primary" type="button" (click)="doCheck()" [disabled]="running()">
        {{ 'admin.consistency.check_btn' | translate }}
      </button>
    </div>

    <!-- Rebuild by product/location -->
    <section class="smp-card rebuild-forms" *ngIf="report()">
      <h3>{{ 'admin.consistency.targeted_rebuild_title' | translate }}</h3>
      <div class="form-row">
        <div class="input-group">
          <label>{{ 'admin.consistency.product_id' | translate }}</label>
          <input type="text" [(ngModel)]="productIdInput" (keyup.enter)="doRebuildProduct()" [placeholder]="'admin.consistency.product_id_placeholder' | translate" />
          <button class="smp-action-secondary" type="button" (click)="doRebuildProduct()" [disabled]="running() || !productIdInput">
            {{ 'admin.consistency.rebuild_product_btn' | translate }}
          </button>
        </div>
        <div class="input-group">
          <label>{{ 'admin.consistency.location_code' | translate }}</label>
          <input type="text" [(ngModel)]="locationInput" (keyup.enter)="doRebuildLocation()" [placeholder]="'admin.consistency.location_code_placeholder' | translate" />
          <button class="smp-action-secondary" type="button" (click)="doRebuildLocation()" [disabled]="running() || !locationInput">
            {{ 'admin.consistency.rebuild_location_btn' | translate }}
          </button>
        </div>
      </div>
    </section>

    <!-- Metrics Grid -->
    <div class="metrics-grid" *ngIf="report() as r">
      <app-kpi-card [label]="'admin.consistency.total_issues' | translate" [value]="'' + totalIssues(r)" [tone]="totalIssuesTone(r)" hint="" />
      <app-kpi-card [label]="'admin.consistency.errors' | translate" [value]="'' + errorCount(r)" [tone]="errorCount(r) > 0 ? 'danger' : 'success'" hint="" />
      <app-kpi-card [label]="'admin.consistency.warnings' | translate" [value]="'' + warningCount(r)" [tone]="warningCount(r) > 0 ? 'warning' : 'success'" hint="" />
      <app-kpi-card [label]="'admin.consistency.total_gap' | translate" [value]="'' + r.totalGap" [tone]="r.totalGap !== 0 ? 'danger' : 'success'" hint="" />
      <app-kpi-card [label]="'admin.consistency.drifts' | translate" [value]="'' + r.quantityDrifts" [tone]="r.quantityDrifts > 0 ? 'warning' : 'success'" hint="" />
      <app-kpi-card *ngIf="r.dryRunBalancesToCreate !== undefined" [label]="'admin.consistency.dry_create' | translate" [value]="'' + r.dryRunBalancesToCreate" tone="primary" hint="" />
      <app-kpi-card *ngIf="r.dryRunBalancesToUpdate !== undefined" [label]="'admin.consistency.dry_update' | translate" [value]="'' + r.dryRunBalancesToUpdate" tone="primary" hint="" />
      <app-kpi-card *ngIf="r.dryRunBalancesToDelete !== undefined" [label]="'admin.consistency.dry_delete' | translate" [value]="'' + r.dryRunBalancesToDelete" tone="primary" hint="" />
    </div>

    <!-- Issues Section -->
    <section class="smp-card" *ngIf="report() as r">
      <div class="card-title-row">
        <h3>{{ 'admin.consistency.issues_title' | translate }}</h3>
        <span class="metric-chip">{{ r.issues.length }}</span>
      </div>
      <div *ngIf="r.issues.length === 0" class="empty-line">{{ 'admin.consistency.no_issues' | translate }}</div>
      <ng-container *ngIf="r.issues.length > 0">
        <div class="issue-row head">
          <span>{{ 'admin.consistency.type' | translate }}</span>
          <span>{{ 'admin.consistency.severity' | translate }}</span>
          <span>{{ 'admin.consistency.product' | translate }}</span>
          <span>{{ 'admin.consistency.location' | translate }}</span>
          <span>{{ 'admin.consistency.gap' | translate }}</span>
        </div>
        <div class="issue-row" *ngFor="let issue of topIssues(r)">
          <span class="type-cell">{{ issueTypeLabel(issue.type) | translate }}</span>
          <app-status-badge [label]="severityLabel(issue.severity) | translate" [tone]="severityTone(issue.severity)" />
          <span>{{ issue.productLabel || issue.productId || '-' }}</span>
          <span>{{ issue.locationCode || '-' }}</span>
          <span class="gap-cell" [class.negative]="(issue.gap ?? 0) < 0">{{ formatGap(issue.gap) }}</span>
        </div>
        <details class="issue-details" *ngIf="r.issues.length > 10">
          <summary>{{ 'admin.consistency.show_all' | translate }} ({{ r.issues.length }})</summary>
          <div class="issue-row" *ngFor="let issue of r.issues.slice(10)">
            <span class="type-cell">{{ issueTypeLabel(issue.type) | translate }}</span>
            <app-status-badge [label]="severityLabel(issue.severity) | translate" [tone]="severityTone(issue.severity)" />
            <span>{{ issue.productLabel || issue.productId || '-' }}</span>
            <span>{{ issue.locationCode || '-' }}</span>
            <span class="gap-cell" [class.negative]="(issue.gap ?? 0) < 0">{{ formatGap(issue.gap) }}</span>
          </div>
        </details>
      </ng-container>
    </section>

    <!-- Drifts Table (Diff Viewer) -->
    <section class="smp-card" *ngIf="report() as r">
      <div class="card-title-row">
        <h3>{{ 'admin.consistency.drifts_title' | translate }}</h3>
        <span class="metric-chip">{{ r.drifts.length }}</span>
      </div>
      <div *ngIf="r.drifts.length === 0" class="empty-line">{{ 'admin.consistency.no_drifts' | translate }}</div>
      <div class="drift-table" *ngIf="r.drifts.length > 0">
        <div class="drift-row head">
          <span>{{ 'admin.consistency.product' | translate }}</span>
          <span>{{ 'admin.consistency.location' | translate }}</span>
          <span>{{ 'admin.consistency.unit' | translate }}</span>
          <span>{{ 'admin.consistency.current' | translate }}</span>
          <span>{{ 'admin.consistency.expected' | translate }}</span>
          <span>{{ 'admin.consistency.gap' | translate }}</span>
          <span>{{ 'admin.consistency.action' | translate }}</span>
        </div>
        <div class="drift-row" *ngFor="let d of topDrifts(r)">
          <span>{{ d.productLabel || d.productId }}</span>
          <span>{{ d.locationCode }}</span>
          <span>{{ d.unitLabel }}</span>
          <span class="num">{{ d.currentBalance }}</span>
          <span class="num">{{ d.expectedBalance }}</span>
          <span class="num gap-cell" [class.negative]="d.gap < 0" [class.positive]="d.gap > 0">{{ d.gap > 0 ? '+' : '' }}{{ d.gap }}</span>
          <span class="action-cell">{{ driftAction(d) | translate }}</span>
        </div>
        <details *ngIf="r.drifts.length > 20">
          <summary>{{ 'admin.consistency.show_all' | translate }} ({{ r.drifts.length }})</summary>
          <div class="drift-row" *ngFor="let d of r.drifts.slice(20)">
            <span>{{ d.productLabel || d.productId }}</span>
            <span>{{ d.locationCode }}</span>
            <span>{{ d.unitLabel }}</span>
            <span class="num">{{ d.currentBalance }}</span>
            <span class="num">{{ d.expectedBalance }}</span>
            <span class="num gap-cell" [class.negative]="d.gap < 0" [class.positive]="d.gap > 0">{{ d.gap > 0 ? '+' : '' }}{{ d.gap }}</span>
            <span class="action-cell">{{ driftAction(d) | translate }}</span>
          </div>
        </details>
      </div>
    </section>

    <!-- Rebuild Report -->
    <section class="smp-card" *ngIf="rebuildReport() as rr">
      <div class="card-title-row">
        <h3>{{ 'admin.consistency.rebuild_report_title' | translate }}</h3>
      </div>
      <div class="rebuild-metrics">
        <app-kpi-card [label]="'admin.consistency.pre_score' | translate" [value]="'' + rr.preScore" [tone]="scoreTone(rr.preScore)" hint="" />
        <app-kpi-card [label]="'admin.consistency.post_score' | translate" [value]="'' + rr.postScore" [tone]="scoreTone(rr.postScore)" hint="" />
        <app-kpi-card [label]="'admin.consistency.created' | translate" [value]="'' + rr.balancesCreated" tone="success" hint="" />
        <app-kpi-card [label]="'admin.consistency.updated' | translate" [value]="'' + rr.balancesUpdated" tone="primary" hint="" />
        <app-kpi-card [label]="'admin.consistency.deleted' | translate" [value]="'' + rr.balancesDeleted" tone="warning" hint="" />
        <app-kpi-card [label]="'admin.consistency.duration' | translate" [value]="rr.durationMs + 'ms'" tone="primary" hint="" />
      </div>
      <details *ngIf="rr.unresolvedIssues.length > 0">
        <summary class="unresolved-summary">{{ 'admin.consistency.unresolved' | translate }} ({{ rr.unresolvedIssues.length }})</summary>
        <div class="issue-row head">
          <span>{{ 'admin.consistency.product' | translate }}</span>
          <span>{{ 'admin.consistency.message' | translate }}</span>
        </div>
        <div class="issue-row" *ngFor="let issue of rr.unresolvedIssues">
          <span>{{ issue.productId || '-' }}</span>
          <span>{{ issue.message }}</span>
        </div>
      </details>
    </section>

    <!-- Confirm Modal -->
    <app-confirm-modal
      [isOpen]="confirmOpen()"
      tone="danger"
      [title]="'admin.consistency.confirm_rebuild_title' | translate"
      [message]="'admin.consistency.confirm_rebuild_message' | translate"
      [confirmLabel]="'admin.consistency.rebuild_btn' | translate"
      [processing]="running()"
      (confirm)="doRebuildAll()"
      (cancel)="confirmOpen.set(false)"
    />

    <app-confirm-modal
      [isOpen]="confirmRebuildReport()"
      tone="success"
      [title]="'admin.consistency.rebuild_complete_title' | translate"
      [message]="'admin.consistency.rebuild_done_message' | translate: { pre: rebuildReport()?.preScore, post: rebuildReport()?.postScore, created: rebuildReport()?.balancesCreated, updated: rebuildReport()?.balancesUpdated, deleted: rebuildReport()?.balancesDeleted }"
      [confirmLabel]="'admin.consistency.ok_btn' | translate"
      (confirm)="confirmRebuildReport.set(false)"
      (cancel)="confirmRebuildReport.set(false)"
    />
  `,
  styles: [`
    .loading-text{padding:var(--smp-space-4);text-align:center;color:var(--smp-muted)}
    .error-banner{padding:14px 20px;border-radius:16px;margin-bottom:20px;background:var(--smp-danger-soft,#fbe9e7);color:var(--smp-danger,#bf360c);font-weight:600}
    .empty-state{text-align:center;padding:var(--smp-space-8);color:var(--smp-muted);display:grid;gap:16px;justify-items:center}
    .status-card{display:grid;grid-template-columns:140px 1fr auto;gap:20px;align-items:center;padding:20px;border:1px solid var(--smp-border);border-radius:20px;background:var(--smp-surface-raised);margin-bottom:20px}
    .score-ring{width:120px;height:120px}
    .ring-bg{stroke:var(--smp-border-soft,#edf2f7)}
    .ring-fg{transition:stroke-dashoffset .6s ease,stroke .3s}
    .score-value{font-size:2rem;font-weight:800;fill:var(--smp-text)}
    .score-max{font-size:.7rem;fill:var(--smp-muted)}
    .status-meta{display:grid;gap:8px}
    .meta-row{font-size:.875rem;line-height:1.35}
    .meta-row.muted{color:var(--smp-muted)}
    .status-actions{display:flex;flex-direction:column;gap:8px}
    .metrics-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-bottom:20px}
    .smp-card h3{font-size:.9rem;margin:0 0 12px;text-transform:uppercase;letter-spacing:.3px;color:var(--smp-muted)}
    .card-title-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
    .card-title-row h3{margin:0}
    .metric-chip{border:1px solid var(--smp-border,#d9e2ef);border-radius:999px;padding:4px 10px;color:var(--smp-muted);font-size:.76rem;font-weight:800}
    .empty-line{margin:0;color:var(--smp-muted);font-size:.875rem;padding:12px 0}
    .rebuild-forms{margin-bottom:20px}
    .form-row{display:flex;gap:16px;flex-wrap:wrap}
    .input-group{display:flex;align-items:center;gap:8px;flex:1;min-width:280px}
    .input-group label{font-size:.875rem;color:var(--smp-muted);white-space:nowrap}
    .input-group input{flex:1;min-height:40px;padding:7px 10px;border:1px solid var(--smp-border,#d9e2ef);border-radius:10px;font-size:.875rem;background:var(--smp-surface);color:var(--smp-text);outline:none}
    .input-group input:focus{border-color:var(--smp-primary,#2563eb);box-shadow:0 0 0 3px rgba(37,99,235,.15)}
    .issue-row{display:grid;grid-template-columns:minmax(120px,1fr) 80px minmax(120px,1fr) 100px 70px;gap:10px;align-items:center;padding:8px 10px;border-bottom:1px solid var(--smp-border-soft,#edf2f7);font-size:.875rem;line-height:1.35}
    .issue-row.head{color:var(--smp-muted);font-weight:850;text-transform:uppercase;font-size:.72rem;border-bottom:2px solid var(--smp-border)}
    .issue-details{margin-top:8px}
    .type-cell{font-family:'Courier New',monospace;font-size:.875rem;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .gap-cell{font-family:'Courier New',monospace;font-weight:700}
    .gap-cell.negative{color:var(--smp-danger,#ef4444)}
    .gap-cell.positive{color:var(--smp-success,#15803d)}
    .drift-table{display:grid;gap:2px}
    .drift-row{display:grid;grid-template-columns:minmax(120px,1fr) 80px 70px 60px 60px 60px 80px;gap:8px;align-items:center;padding:6px 8px;font-size:.875rem;line-height:1.35;border-bottom:1px solid var(--smp-border-soft,#edf2f7)}
    .drift-row.head{color:var(--smp-muted);font-weight:850;text-transform:uppercase;font-size:.72rem;border-bottom:2px solid var(--smp-border)}
    .drift-row .num{font-family:'Courier New',monospace;text-align:right}
    .drift-row .action-cell{font-size:.875rem;font-weight:700}
    .rebuild-metrics{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
    .unresolved-summary{cursor:pointer;font-weight:700;color:var(--smp-warning,#f59e0b);padding:8px 0}
    details summary{cursor:pointer;font-size:.82rem;font-weight:700;color:var(--smp-primary,#2563eb);padding:8px 0}
    @media(max-width:860px){.status-card{grid-template-columns:1fr;text-align:center;justify-items:center}.status-actions{flex-direction:row;flex-wrap:wrap;justify-content:center}.status-actions button{min-height:44px}.issue-row{grid-template-columns:1fr 70px}.issue-row.head{display:none}.drift-row{grid-template-columns:1fr 1fr 60px 60px 60px}.drift-row.head{display:none}.form-row{flex-direction:column}.input-group input{min-height:44px}}
  `],
})
export class AdminConsistencyPage implements OnInit {
  private readonly repo = inject(ConsistencyRepository);
  private readonly destroyRef = inject(DestroyRef);

  readonly report = signal<ConsistencyReport | null>(null);
  readonly rebuildReport = signal<RebuildReport | null>(null);
  readonly loading = signal(false);
  readonly running = signal(false);
  readonly error = signal<string | null>(null);
  readonly confirmOpen = signal(false);
  readonly confirmRebuildReport = signal(false);

  readonly productIdInput = signal('');
  readonly locationInput = signal('');

  translatedErrorKey(): string | null {
    const value = this.error();
    return value?.startsWith('admin.consistency.') ? value : null;
  }

  ngOnInit(): void {
    this.doCheck();
  }

  doCheck(): void {
    this.loading.set(true);
    this.error.set(null);
    this.rebuildReport.set(null);
    this.repo.check().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (data) => this.report.set(data),
      error: (err) => this.error.set(err?.message ?? 'admin.consistency.check_failed'),
    });
  }

  doDryRun(): void {
    this.running.set(true);
    this.error.set(null);
    this.rebuildReport.set(null);
    this.repo.dryRun().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.running.set(false)),
    ).subscribe({
      next: (data) => this.report.set(data),
      error: (err) => this.error.set(err?.message ?? 'admin.consistency.dry_run_failed'),
    });
  }

  confirmRebuildAll(): void {
    this.confirmOpen.set(true);
  }

  doRebuildAll(): void {
    this.confirmOpen.set(false);
    this.running.set(true);
    this.error.set(null);
    this.repo.rebuildAll().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.running.set(false)),
    ).subscribe({
      next: (rr) => {
        this.rebuildReport.set(rr);
        this.confirmRebuildReport.set(true);
        this.report.set(null);
      },
      error: (err) => this.error.set(err?.message ?? 'admin.consistency.rebuild_failed'),
    });
  }

  doRebuildProduct(): void {
    const id = this.productIdInput().trim();
    if (!id) return;
    this.running.set(true);
    this.error.set(null);
    this.repo.rebuildProduct(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.running.set(false)),
    ).subscribe({
      next: (rr) => {
        this.rebuildReport.set(rr);
        this.confirmRebuildReport.set(true);
      },
      error: (err) => this.error.set(err?.message ?? 'admin.consistency.rebuild_failed'),
    });
  }

  doRebuildLocation(): void {
    const code = this.locationInput().trim();
    if (!code) return;
    this.running.set(true);
    this.error.set(null);
    this.repo.rebuildLocation(code).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.running.set(false)),
    ).subscribe({
      next: (rr) => {
        this.rebuildReport.set(rr);
        this.confirmRebuildReport.set(true);
      },
      error: (err) => this.error.set(err?.message ?? 'admin.consistency.rebuild_failed'),
    });
  }

  totalIssues(r: ConsistencyReport): number {
    return r.issues.length;
  }

  errorCount(r: ConsistencyReport): number {
    return r.issues.filter((i) => i.severity === 'ERROR').length;
  }

  warningCount(r: ConsistencyReport): number {
    return r.issues.filter((i) => i.severity === 'WARNING').length;
  }

  totalIssuesTone(r: ConsistencyReport): KpiTone {
    const e = this.errorCount(r);
    if (e > 0) return 'danger';
    if (this.warningCount(r) > 0) return 'warning';
    return 'success';
  }

  topIssues(r: ConsistencyReport): ConsistencyIssue[] {
    return r.issues.slice(0, 10);
  }

  topDrifts(r: ConsistencyReport): ConsistencyDrift[] {
    return r.drifts.slice(0, 20);
  }

  formatGap(gap: number | undefined): string {
    if (gap == null) return '-';
    return gap > 0 ? `+${gap}` : `${gap}`;
  }

  statusLabel(status: ConsistencyStatus): string {
    return `admin.consistency.status_${status.toLowerCase()}`;
  }

  severityLabel(severity: string): string {
    const normalized = severity.toUpperCase();
    return ['ERROR', 'WARNING', 'INFO'].includes(normalized)
      ? `admin.consistency.severity_${normalized.toLowerCase()}`
      : severity;
  }

  issueTypeLabel(type: string): string {
    const normalized = type.toUpperCase();
    return ['UNKNOWN_PRODUCT', 'UNKNOWN_LOCATION', 'NEGATIVE_BALANCE'].includes(normalized)
      ? `admin.consistency.issue_type_${normalized.toLowerCase()}`
      : type;
  }

  driftAction(d: ConsistencyDrift): string {
    if (d.currentBalance === 0 && d.expectedBalance !== 0) return 'admin.consistency.action_create';
    if (d.currentBalance !== d.expectedBalance) return 'admin.consistency.action_update';
    return 'admin.consistency.action_none';
  }

  statusTone(s: ConsistencyStatus): StatusTone {
    switch (s) {
      case 'HEALTHY': return 'success';
      case 'WARNING': return 'warning';
      case 'CRITICAL': return 'danger';
      default: return 'primary';
    }
  }

  severityTone(s: string): StatusTone {
    switch (s) {
      case 'ERROR': return 'danger';
      case 'WARNING': return 'warning';
      case 'INFO': return 'primary';
      default: return 'primary';
    }
  }

  scoreColor(score: number): string {
    if (score >= 90) return '#15803d';
    if (score >= 60) return '#f59e0b';
    return '#ef4444';
  }

  scoreTone(score: number): KpiTone {
    if (score >= 90) return 'success';
    if (score >= 60) return 'warning';
    return 'danger';
  }
}
