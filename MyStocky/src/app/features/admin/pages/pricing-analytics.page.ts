import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PricingAnalyticsRepository } from '../services/pricing-analytics.repository';
import type { PricingDashboardResponse } from '../services/pricing-analytics.models';

@Component({
  selector: 'app-pricing-analytics-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'admin.pricing_analytics.eyebrow' | translate"
      [title]="'admin.pricing_analytics.title' | translate"
      [description]="'admin.pricing_analytics.description' | translate"
    />

    <ng-container *ngIf="!loading(); else loadingState">
      <section class="kpi-row">
        <app-kpi-card
          [label]="'admin.pricing_analytics.kpi_divergence' | translate"
          [value]="divergenceRate()"
          [hint]="'admin.pricing_analytics.kpi_divergence_hint' | translate"
          [tone]="divergenceTone()"
        />
        <app-kpi-card
          [label]="'admin.pricing_analytics.kpi_revenue_at_risk' | translate"
          [value]="revenueAtRisk()"
          [hint]="'admin.pricing_analytics.kpi_revenue_hint' | translate"
          tone="danger"
        />
        <app-kpi-card
          [label]="'admin.pricing_analytics.kpi_positive_drift' | translate"
          [value]="positiveDrift()"
          [hint]="'admin.pricing_analytics.kpi_drift_hint' | translate"
          tone="success"
        />
        <app-kpi-card
          [label]="'admin.pricing_analytics.kpi_negative_drift' | translate"
          [value]="negativeDrift()"
          [hint]="'admin.pricing_analytics.kpi_drift_hint' | translate"
          tone="warning"
        />
      </section>

      <section class="analytics-grid">
        <article class="smp-card">
          <h3 class="section-title">{{ 'admin.pricing_analytics.top_products_title' | translate }}</h3>
          <table class="divergent-table" *ngIf="dashboard()?.products?.length; else emptyProducts">
            <thead>
              <tr>
                <th scope="col">{{ 'admin.pricing_analytics.col_item' | translate }}</th>
                <th scope="col">{{ 'admin.pricing_analytics.col_count' | translate }}</th>
                <th scope="col">{{ 'admin.pricing_analytics.col_drift' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let p of dashboard()!.products">
                <td class="item-label">{{ p.label }}</td>
                <td>{{ p.count }}</td>
                <td class="drift-cell">{{ p.totalDrift | number:'1.2-2' }}</td>
              </tr>
            </tbody>
          </table>
          <ng-template #emptyProducts>
            <app-empty-state
              icon="SV"
              [title]="'admin.pricing_analytics.empty_title' | translate"
              [description]="'admin.pricing_analytics.empty_desc' | translate"
            />
          </ng-template>
        </article>

        <article class="smp-card">
          <h3 class="section-title">{{ 'admin.pricing_analytics.top_services_title' | translate }}</h3>
          <table class="divergent-table" *ngIf="dashboard()?.services?.length; else emptyServices">
            <thead>
              <tr>
                <th scope="col">{{ 'admin.pricing_analytics.col_item' | translate }}</th>
                <th scope="col">{{ 'admin.pricing_analytics.col_count' | translate }}</th>
                <th scope="col">{{ 'admin.pricing_analytics.col_drift' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let s of dashboard()!.services">
                <td class="item-label">{{ s.label }}</td>
                <td>{{ s.count }}</td>
                <td class="drift-cell">{{ s.totalDrift | number:'1.2-2' }}</td>
              </tr>
            </tbody>
          </table>
          <ng-template #emptyServices>
            <app-empty-state
              icon="SV"
              [title]="'admin.pricing_analytics.empty_title' | translate"
              [description]="'admin.pricing_analytics.empty_desc' | translate"
            />
          </ng-template>
        </article>
      </section>
    </ng-container>

    <ng-template #loadingState>
      <app-empty-state
        icon="SV"
        [title]="'admin.pricing_analytics.loading_title' | translate"
        [description]="'admin.pricing_analytics.loading_desc' | translate"
      />
    </ng-template>
  `,
  styles: [`
    .kpi-row { display: flex; gap: 1rem; margin-bottom: 1.5rem; flex-wrap: wrap; }
    .kpi-row app-kpi-card { flex: 1; min-width: 200px; }
    .analytics-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
    .section-title { font-size: 1.05rem; margin: 0 0 1rem; color: var(--smp-text-primary, #F1F5F9); }
    .divergent-table { width: 100%; border-collapse: collapse; }
    .divergent-table th, .divergent-table td { padding: 0.6rem 0.75rem; text-align: start; }
    .divergent-table th { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--smp-text-secondary, #94A3B8); border-bottom: 1px solid var(--smp-border, #334155); }
    .divergent-table td { font-size: 0.9rem; border-bottom: 1px solid var(--smp-border-soft, #1E293B); }
    .item-label { font-weight: 500; }
    .drift-cell { font-family: 'Courier New', monospace; text-align: end; }
    .divergent-table tbody tr:last-child td { border-bottom: none; }
    @media(max-width:860px) { .analytics-grid { grid-template-columns: 1fr; } .kpi-row { flex-direction: column; } }
  `],
})
export class PricingAnalyticsPage implements OnInit {
  private readonly repo = inject(PricingAnalyticsRepository);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly dashboard = signal<PricingDashboardResponse | null>(null);

  readonly divergenceRate = computed(() => {
    const d = this.dashboard();
    if (!d) return '—';
    const pct = d.metrics.divergenceRate * 100;
    return `${pct.toFixed(2)}%`;
  });

  readonly divergenceTone = computed(() => {
    const d = this.dashboard();
    if (!d) return 'primary';
    const rate = d.metrics.divergenceRate;
    if (rate < 0.05) return 'success';
    if (rate < 0.15) return 'warning';
    return 'danger';
  });

  readonly revenueAtRisk = computed(() => {
    const d = this.dashboard();
    if (!d) return '—';
    return d.metrics.revenueAtRisk.toLocaleString('fr-FR', { style: 'currency', currency: d.currencyCode });
  });

  readonly positiveDrift = computed(() => {
    const d = this.dashboard();
    if (!d) return '—';
    return `+${d.metrics.totalPositiveDrift.toFixed(3)}`;
  });

  readonly negativeDrift = computed(() => {
    const d = this.dashboard();
    if (!d) return '—';
    return d.metrics.totalNegativeDrift.toFixed(3);
  });

  ngOnInit(): void {
    this.loading.set(true);
    this.repo.getDashboard().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        this.dashboard.set(data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
