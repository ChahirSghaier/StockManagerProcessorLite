import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { HealthRepository } from '../services/health.repository';
import { QueueStatusService } from '../services/queue-status.service';
import type { DecisionMetricBucket, DecisionMetricsDetail, HealthResponse } from '../services/health.models';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';

@Component({
  selector: 'app-admin-health-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, PageHeaderComponent, KpiCardComponent, SkeletonListComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'admin.health.eyebrow' | translate"
      [title]="'admin.health.title' | translate"
      [description]="'admin.health.description' | translate"
    />

    <app-skeleton-list *ngIf="loading()" />

    <ng-container *ngIf="health() as h">
      <section class="status-banner" [class]="'banner-' + h.status.toLowerCase()">
        <span class="status-badge">{{ h.status }}</span>
        <span>{{ 'admin.health.status_' + h.status.toLowerCase() | translate }}</span>
      </section>

      <div class="metrics-grid">
        <section class="smp-card">
          <h3>{{ 'admin.health.system_title' | translate }}</h3>
          <div class="metric-group">
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.uptime' | translate }}</span>
              <span class="metric-value">{{ formatUptime(h.system.uptime) }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.memory' | translate }}</span>
              <span class="metric-value">{{ h.system.memory }}%</span>
            </div>
          </div>
        </section>

        <section class="smp-card">
          <h3>{{ 'admin.health.invoice_title' | translate }}</h3>
          <div class="metric-group">
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.processed' | translate }}</span>
              <span class="metric-value">{{ h.invoice.totalProcessed }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.success_rate' | translate }}</span>
              <span class="metric-value" [class.text-danger]="h.invoice.failureRate > 0.01">
                {{ h.invoice.successRate | percent:'1.1-1' }}
              </span>
            </div>
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.duplicates' | translate }}</span>
              <span class="metric-value">{{ h.invoice.duplicateBlockedCount }}</span>
            </div>
          </div>
        </section>

        <section class="smp-card">
          <div class="card-title-row">
            <h3>{{ 'admin.health.decision_title' | translate }}</h3>
            <a class="inline-link" routerLink="/app/admin/decisions">{{ 'admin.health.decision_open' | translate }}</a>
          </div>
          <div class="metric-group">
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.evaluations' | translate }}</span>
              <span class="metric-value">{{ h.decision.evaluations }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.alerts' | translate }}</span>
              <span class="metric-value" [class.text-warning]="h.decision.alerts > 0">{{ h.decision.alerts }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.recommendations' | translate }}</span>
              <span class="metric-value">{{ h.decision.recommendations }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.insights' | translate }}</span>
              <span class="metric-value">{{ h.decision.insights }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">{{ 'admin.health.latency' | translate }}</span>
              <span class="metric-value" [class.text-danger]="h.decision.avgLatencyMs > 50">
                {{ h.decision.avgLatencyMs }}ms
              </span>
            </div>
          </div>
        </section>
      </div>
    </ng-container>

    <section class="smp-card decision-detail" *ngIf="decisionMetrics() as dm">
      <div class="card-title-row">
        <h3>{{ 'admin.health.decision_breakdown_title' | translate }}</h3>
        <span class="metric-chip">{{ dm.total.evaluations }} {{ 'admin.health.evaluations' | translate }}</span>
      </div>

      <div class="breakdown-grid">
        <div class="breakdown-panel">
          <strong>{{ 'admin.health.by_entity_type' | translate }}</strong>
          <div class="breakdown-row" *ngFor="let row of bucketRows(dm.byEntityType)">
            <span>{{ row.key }}</span>
            <b>{{ row.value.evaluations }}</b>
            <small>{{ row.value.signals }} {{ 'admin.health.signals' | translate }}</small>
          </div>
          <p class="empty-line" *ngIf="bucketRows(dm.byEntityType).length === 0">{{ 'admin.health.no_decision_metrics' | translate }}</p>
        </div>

        <div class="breakdown-panel">
          <strong>{{ 'admin.health.by_rule' | translate }}</strong>
          <div class="breakdown-row" *ngFor="let row of bucketRows(dm.byRule)">
            <span>{{ row.key }}</span>
            <b>{{ row.value.evaluations }}</b>
            <small>{{ row.value.avgLatencyMs }}ms</small>
          </div>
          <p class="empty-line" *ngIf="bucketRows(dm.byRule).length === 0">{{ 'admin.health.no_decision_metrics' | translate }}</p>
        </div>

        <div class="breakdown-panel">
          <strong>{{ 'admin.health.by_risk' | translate }}</strong>
          <div class="risk-row" *ngFor="let row of riskRows(dm.byRiskLevel)" [class]="'risk-' + row.key.toLowerCase()">
            <span>{{ row.key }}</span>
            <b>{{ row.value }}</b>
          </div>
        </div>
      </div>

      <div class="recent-evaluations">
        <div class="card-title-row compact">
          <h3>{{ 'admin.health.recent_decisions' | translate }}</h3>
        </div>
        <div class="recent-row head" *ngIf="dm.recentEvaluations.length > 0">
          <span>{{ 'admin.health.entity' | translate }}</span>
          <span>{{ 'admin.health.signals' | translate }}</span>
          <span>{{ 'admin.health.rules' | translate }}</span>
          <span>{{ 'admin.health.latency' | translate }}</span>
        </div>
        <div class="recent-row" *ngFor="let sample of recentRows(dm)">
          <span class="entity-cell"><b>{{ sample.entityType }}</b><small>{{ sample.entityId }}</small></span>
          <span>{{ sample.signalCount }}</span>
          <span>{{ sample.evaluatedRules.length }}</span>
          <span>{{ sample.latencyMs }}ms</span>
        </div>
        <p class="empty-line" *ngIf="dm.recentEvaluations.length === 0">{{ 'admin.health.no_decision_metrics' | translate }}</p>
      </div>
    </section>

    <section class="smp-card queue-section">
      <h3>{{ 'admin.health.queue_title' | translate }}</h3>
      <ng-container *ngIf="queueSignal() as q">
        <div class="queue-grid">
          <app-kpi-card [label]="'admin.health.queue_pending' | translate" [value]="'' + q.pending" [tone]="q.pending > 0 ? 'warning' : 'success'" hint="" />
          <app-kpi-card [label]="'admin.health.queue_retrying' | translate" [value]="'' + q.retrying" [tone]="q.retrying > 0 ? 'warning' : 'success'" hint="" />
          <app-kpi-card [label]="'admin.health.queue_poisoned' | translate" [value]="'' + q.poisoned" [tone]="q.poisoned > 0 ? 'danger' : 'success'" hint="" />
        </div>
        <div class="queue-detail" *ngIf="q.oldestAgeSec > 0">
          <span>{{ 'admin.health.oldest_entry' | translate }}: {{ formatAge(q.oldestAgeSec) }}</span>
          <span>{{ 'admin.health.avg_retries' | translate }}: {{ q.avgRetryCount }}</span>
        </div>
      </ng-container>
      <div *ngIf="!queueSignal()" class="unavailable-text">{{ 'admin.health.queue_unavailable' | translate }}</div>
    </section>
  `,
  styles: [`
    .unavailable-text{padding:var(--smp-space-4);text-align:center;color:var(--smp-muted)}
    .status-banner{display:flex;align-items:center;gap:12px;padding:14px 20px;border-radius:16px;margin-bottom:20px;font-weight:600}
    .banner-ok{background:var(--smp-success-soft,#e8f5e9);color:var(--smp-success,#2e7d32)}
    .banner-warning{background:var(--smp-warning-soft,#fff8e1);color:var(--smp-warning,#f57f17)}
    .banner-degraded{background:var(--smp-danger-soft,#fbe9e7);color:var(--smp-danger,#bf360c)}
    .status-badge{background:rgba(0,0,0,.1);padding:2px 12px;border-radius:999px;font-size:.75rem;text-transform:uppercase;letter-spacing:.5px}
    .metrics-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;margin-bottom:20px}
    .smp-card h3{font-size:.9rem;margin:0 0 12px;text-transform:uppercase;letter-spacing:.3px;color:var(--smp-muted)}
    .card-title-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
    .card-title-row h3{margin:0}
    .card-title-row.compact{margin-top:18px}
    .inline-link{font-size:.78rem;font-weight:800;color:var(--smp-primary,#2563eb);text-decoration:none}
    .inline-link:hover{text-decoration:underline}
    .metric-chip{border:1px solid var(--smp-border,#d9e2ef);border-radius:999px;padding:4px 10px;color:var(--smp-muted);font-size:.76rem;font-weight:800}
    .metric-group{display:grid;gap:10px}
    .metric{display:flex;justify-content:space-between;align-items:center;padding:4px 0}
    .metric-label{font-size:.82rem;color:var(--smp-muted)}
    .metric-value{font-family:'Courier New',monospace;font-weight:700}
    .text-danger{color:var(--smp-danger,#ef4444)}
    .text-warning{color:var(--smp-warning,#f59e0b)}
    .decision-detail{margin-bottom:20px}
    .breakdown-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
    .breakdown-panel{display:grid;gap:8px;align-content:start;border:1px solid var(--smp-border,#d9e2ef);border-radius:14px;padding:12px;background:var(--smp-surface-soft,#f8fafc)}
    .breakdown-panel>strong{font-size:.8rem;color:var(--smp-muted);text-transform:uppercase;letter-spacing:.3px}
    .breakdown-row,.risk-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:10px;min-height:28px;font-size:.82rem}
    .breakdown-row span,.entity-cell small{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .breakdown-row b,.risk-row b{font-family:'Courier New',monospace}
    .breakdown-row small{color:var(--smp-muted)}
    .risk-row{grid-template-columns:minmax(0,1fr) auto;border-radius:10px;padding:6px 9px}
    .risk-low{background:var(--smp-success-soft,#dcfce7);color:var(--smp-success,#15803d)}
    .risk-medium{background:var(--smp-warning-soft,#fef3c7);color:var(--smp-warning,#b45309)}
    .risk-high{background:var(--smp-danger-soft,#fee2e2);color:var(--smp-danger,#b91c1c)}
    .recent-evaluations{margin-top:16px}
    .recent-row{display:grid;grid-template-columns:minmax(170px,1fr) 90px 90px 90px;gap:12px;align-items:center;padding:9px 10px;border-bottom:1px solid var(--smp-border-soft,#edf2f7);font-size:.82rem}
    .recent-row.head{color:var(--smp-muted);font-weight:850;text-transform:uppercase;font-size:.72rem}
    .entity-cell{display:grid;gap:2px;min-width:0}
    .entity-cell small{color:var(--smp-muted)}
    .empty-line{margin:0;color:var(--smp-muted);font-size:.82rem}
    .queue-section{margin-top:4px}
    .queue-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px}
    .queue-detail{display:flex;gap:20px;margin-top:12px;font-size:.8rem;color:var(--smp-muted)}
    @media(max-width:900px){.breakdown-grid{grid-template-columns:1fr}.recent-row{grid-template-columns:1fr 60px 60px 70px}}
    @media(max-width:600px){.metrics-grid{grid-template-columns:1fr}.queue-grid{grid-template-columns:1fr 1fr}.recent-row{grid-template-columns:1fr 1fr}.recent-row.head{display:none}}
  `],
})
export class AdminHealthPage implements OnInit {
  private readonly healthRepo = inject(HealthRepository);
  private readonly queueSvc = inject(QueueStatusService);
  private readonly destroyRef = inject(DestroyRef);

  readonly health = signal<HealthResponse | null>(null);
  readonly decisionMetrics = signal<DecisionMetricsDetail | null>(null);
  readonly loading = signal(true);
  readonly queueSignal = signal<QueueStatus | null>(null);

  ngOnInit(): void {
    this.loadQueueStatus();
    this.healthRepo.getHealth().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => { this.health.set(data); this.loading.set(false); },
      error: () => this.loading.set(false),
    });
    this.healthRepo.getDecisionMetrics().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.decisionMetrics.set(data),
      error: () => this.decisionMetrics.set(null),
    });
  }

  private loadQueueStatus(): void {
    this.queueSvc.status$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((s: QueueStatus) => {
      this.queueSignal.set(s);
    });
    this.queueSvc.refreshStatus();
  }

  formatUptime(sec: number): string {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return d > 0 ? `${d}d ${h}h` : `${h}h ${m}m`;
  }

  formatAge(sec: number): string {
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    if (m < 60) return `${m}m`;
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  }

  bucketRows(source: Record<string, DecisionMetricBucket>) {
    return Object.entries(source)
      .map(([key, value]) => ({ key, value }))
      .sort((a, b) => b.value.evaluations - a.value.evaluations)
      .slice(0, 5);
  }

  riskRows(source: Record<string, number>) {
    return ['HIGH', 'MEDIUM', 'LOW']
      .filter((key) => key in source)
      .map((key) => ({ key, value: source[key] }));
  }

  recentRows(metrics: DecisionMetricsDetail) {
    return metrics.recentEvaluations.slice(0, 6);
  }
}
