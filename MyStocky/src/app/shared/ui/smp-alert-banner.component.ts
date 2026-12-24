import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

type AlertSeverity = 'ok' | 'info' | 'warning' | 'danger';

interface AlertItem {
  severity: AlertSeverity;
  message: string;
  action?: { label: string; route: string | unknown[] };
  count?: number;
}

@Component({
  selector: 'app-smp-alert-banner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <section class="alert-banner" *ngIf="visibleAlerts() as alerts" [class]="'severity-' + topSeverity()">
      <div class="alert-icon">
        <svg *ngIf="topSeverity() === 'ok'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="20" height="20"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        <svg *ngIf="topSeverity() === 'warning'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="20" height="20"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        <svg *ngIf="topSeverity() === 'danger'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="20" height="20"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
        <svg *ngIf="topSeverity() === 'info'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="20" height="20"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
      </div>
      <div class="alert-body">
        <div class="alert-items">
          <span *ngFor="let alert of alerts" class="alert-item">
            <span class="alert-dot" [class]="alert.severity"></span>
            <span>{{ alert.message }}</span>
            <a *ngIf="alert.count" class="alert-count">{{ alert.count }}</a>
          </span>
        </div>
        <a *ngIf="primaryAction() as action" class="alert-action" [routerLink]="action.route">{{ action.label }}</a>
      </div>
    </section>
  `,
  styles: [`
    .alert-banner{display:flex;align-items:flex-start;gap:12px;padding:12px 16px;border-radius:14px;margin-bottom:20px;border:1px solid;font-size:.85rem;transition:all .2s}
    .alert-banner.severity-ok{background:var(--smp-success-soft);border-color:color-mix(in srgb,var(--smp-success) 20%,var(--smp-border));color:var(--smp-success)}
    .alert-banner.severity-info{background:var(--smp-primary-soft);border-color:color-mix(in srgb,var(--smp-primary) 20%,var(--smp-border));color:var(--smp-primary)}
    .alert-banner.severity-warning{background:var(--smp-warning-soft);border-color:color-mix(in srgb,var(--smp-warning) 24%,var(--smp-border));color:var(--smp-warning)}
    .alert-banner.severity-danger{background:var(--smp-danger-soft);border-color:color-mix(in srgb,var(--smp-danger) 24%,var(--smp-border));color:var(--smp-danger)}
    .alert-icon{flex-shrink:0;width:36px;height:36px;display:grid;place-items:center;border-radius:10px;background:color-mix(in srgb,currentColor 12%,transparent)}
    .alert-body{flex:1;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .alert-items{display:flex;flex-wrap:wrap;gap:6px 16px}
    .alert-item{display:inline-flex;align-items:center;gap:6px;color:var(--smp-text);font-weight:600}
    .alert-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
    .alert-dot.ok{background:var(--smp-success)}
    .alert-dot.info{background:var(--smp-primary)}
    .alert-dot.warning{background:var(--smp-warning)}
    .alert-dot.danger{background:var(--smp-danger)}
    .alert-count{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;font-size:.72rem;font-weight:900;background:color-mix(in srgb,currentColor 14%,transparent);color:var(--smp-text)}
    .alert-action{padding:7px 14px;border-radius:10px;background:currentColor;color:white;text-decoration:none;font-weight:800;font-size:.82rem;white-space:nowrap;transition:transform .15s;flex-shrink:0}
    .alert-action:hover{transform:translateY(-1px)}
    :host-context(html.rtl) .alert-body{flex-direction:row-reverse}
  `],
})
export class SmpAlertBannerComponent implements OnChanges {
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refreshVersion = signal(0);

  @Input() alerts: { productName: string; status: string }[] = [];
  @Input() priorities: { label: string; value: string; route: string | unknown[] }[] = [];

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.refreshVersion.update((version) => version + 1);
    });
  }

  ngOnChanges(): void {
    this.refreshVersion.update((version) => version + 1);
  }

  private readonly stockAlertItems = computed<AlertItem | null>(() => {
    this.refreshVersion();
    const items = this.alerts;
    const critical = items.filter(a => a.status === 'critical').length;
    const warning = items.filter(a => a.status === 'warning').length;
    const total = critical + warning;
    if (total === 0) return null;
    return {
      severity: critical > 0 ? 'danger' as const : 'warning' as const,
      message: this.translate.instant('dashboard.alerts.stock_alerts', { count: total }),
      count: total,
      action: { label: this.translate.instant('dashboard.admin.view_stock'), route: '/app/stock/dashboard' },
    };
  });

  private readonly priorityItems = computed<AlertItem | null>(() => {
    this.refreshVersion();
    const items = this.priorities;
    if (items.length === 0) return null;
    return {
      severity: 'warning' as const,
      message: items[0].label,
      count: items.length,
      action: { label: this.translate.instant('dashboard.page.config'), route: items[0].route },
    };
  });

  readonly visibleAlerts = computed(() => {
    this.refreshVersion();
    const items: AlertItem[] = [];
    const stock = this.stockAlertItems();
    const prio = this.priorityItems();
    if (stock) items.push(stock);
    if (prio) items.push(prio);
    if (items.length === 0) {
      items.push({
        severity: 'ok',
        message: this.translate.instant('dashboard.alerts.all_ok'),
      });
    }
    return items;
  });

  readonly topSeverity = computed(() => {
    const order: AlertSeverity[] = ['danger', 'warning', 'info', 'ok'];
    for (const s of order) {
      if (this.visibleAlerts().some(a => a.severity === s)) return s;
    }
    return 'ok';
  });

  readonly primaryAction = computed(() => {
    const alerts = this.visibleAlerts();
    for (const a of alerts) {
      if (a.action && a.severity !== 'ok') return a.action;
    }
    return null;
  });
}
