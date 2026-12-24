import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, computed, inject } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ProductSummary, toUiUnit } from '../models/product.model';
import { TimelineStepperComponent } from '../../../shared/ui/timeline-stepper.component';

export type StockStatusType = 'instock' | 'lowstock' | 'outofstock';

@Component({
  selector: 'app-stock-status-tracker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, TimelineStepperComponent],
  template: `
    <article class="stock-tracker-card">
      <div class="tracker-header">
        <div class="header-content">
          <div class="status-row">
            <img [src]="statusIcon()" class="status-icon" alt="" />
            <div>
              <span class="tracker-label">{{ 'products.stock_tracker.status_label' | translate }}</span>
              <h4>{{ statusLabel() }}</h4>
            </div>
          </div>
          <p class="tracker-description">{{ statusDescription() }}</p>
        </div>
        <div class="stock-badge" [class]="'badge-' + computedStatus()">
          <strong>{{ currentQuantity }}</strong>
          <small>{{ ('products.unit.' + toUiUnit(product?.unit ?? 'PIECE')) | translate }}</small>
        </div>
      </div>

      <app-timeline-stepper [steps]="timelineSteps()" accent="warning"></app-timeline-stepper>

      <div class="stock-distribution" *ngIf="product?.stockByUnit && showDistribution">
        <div class="distribution-header">
          <span>{{ 'products.stock_tracker.distribution_label' | translate }}</span>
        </div>
        <div class="unit-list">
          <div class="unit-item" *ngFor="let unit of unitEntries(); trackBy: trackByIndex">
            <div class="unit-info">
              <span class="unit-name">{{ ('products.unit.' + toUiUnit(unit.key)) | translate }}</span>
              <strong class="unit-qty">{{ unit.value.totalQuantity || 0 }}</strong>
            </div>
            <div class="unit-bar">
              <div class="bar-fill" [style.width.%]="getUnitPercentage(unit.value.totalQuantity)"></div>
            </div>
            <small class="unit-locations">{{ unit.value.locations.length || 0 }} {{ 'products.stock_tracker.locations_suffix' | translate }}</small>
          </div>
        </div>
      </div>

      <div class="stock-metrics" *ngIf="showMetrics">
        <div class="metric-row">
          <span>{{ 'products.stock_tracker.total_qty' | translate }}</span>
          <strong>{{ currentQuantity }} {{ ('products.unit.' + toUiUnit(product?.unit ?? 'PIECE')) | translate }}</strong>
        </div>
        <div class="metric-row" *ngIf="product && product.stockConfig && product.stockConfig.minimumStock !== undefined && product.stockConfig.minimumStock !== null">
          <span>{{ 'products.stock_tracker.min_stock' | translate }}</span>
          <strong>{{ product.stockConfig.minimumStock }} {{ ('products.unit.' + toUiUnit(product?.unit ?? 'PIECE')) | translate }}</strong>
        </div>
        <div class="metric-row" *ngIf="product && product.stockConfig && product.stockConfig.alertStock !== undefined && product.stockConfig.alertStock !== null">
          <span>{{ 'products.stock_tracker.alert_threshold' | translate }}</span>
          <strong>{{ product.stockConfig.alertStock }} {{ ('products.unit.' + toUiUnit(product?.unit ?? 'PIECE')) | translate }}</strong>
        </div>
        <div class="metric-row" *ngIf="product && product.stockConfig && product.stockConfig.reorderQuantity !== undefined && product.stockConfig.reorderQuantity !== null">
          <span>{{ 'products.stock_tracker.reorder_qty' | translate }}</span>
          <strong>{{ product.stockConfig.reorderQuantity }} {{ ('products.unit.' + toUiUnit(product?.unit ?? 'PIECE')) | translate }}</strong>
        </div>
      </div>
    </article>
  `,
  styles: [`
    .stock-tracker-card {
      display: grid;
      gap: 18px;
      padding: 18px;
      border: 1px solid var(--smp-border);
      border-radius: 18px;
      background: var(--smp-surface-raised);
      box-shadow: var(--smp-shadow-soft);
    }

    .tracker-header {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--smp-space-4);
      align-items: start;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--smp-border);
    }

    .header-content {
      display: grid;
      gap: 6px;
    }

    .status-row {
      display: flex;
      gap: var(--smp-space-3);
      align-items: center;
    }

    .status-icon {
      width: 40px;
      height: 40px;
      object-fit: contain;
      flex-shrink: 0;
    }

    .tracker-label {
      font-size: 0.75rem;
      font-weight: 900;
      color: var(--smp-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    h4 {
      margin: 0;
      font-size: 1.28rem;
      letter-spacing: -0.04em;
      color: var(--smp-text);
    }

    .tracker-description {
      margin: 0;
      font-size: 0.82rem;
      color: var(--smp-muted);
      line-height: 1.4;
    }

    .stock-badge {
      display: grid;
      gap: var(--smp-space-1);
      text-align: center;
      padding: var(--smp-space-3) var(--smp-space-4);
      border-radius: 14px;
      background: var(--smp-surface-soft);
      border: 2px solid var(--smp-border);
      transition: all 0.25s ease;
    }

    .stock-badge strong {
      font-size: 1.5rem;
      letter-spacing: -0.05em;
    }

    .stock-badge small {
      font-size: 0.75rem;
      font-weight: 850;
      color: var(--smp-muted);
      text-transform: uppercase;
    }

    .badge-instock {
      border-color: var(--smp-success);
      background: var(--smp-success-soft);
    }

    .badge-instock strong {
      color: var(--smp-success);
    }

    .badge-lowstock {
      border-color: var(--smp-warning);
      background: var(--smp-warning-soft);
    }

    .badge-lowstock strong {
      color: var(--smp-warning);
    }

    .badge-onorder {
      border-color: var(--smp-primary);
      background: var(--smp-primary-soft);
    }

    .badge-onorder strong {
      color: var(--smp-primary);
    }

    .badge-outofstock {
      border-color: var(--smp-danger);
      background: var(--smp-danger-soft);
    }

    .badge-outofstock strong {
      color: var(--smp-danger);
    }

    .stock-distribution {
      display: grid;
      gap: var(--smp-space-3);
      padding: 14px;
      border-radius: 14px;
      background: var(--smp-surface-soft);
    }

    .distribution-header {
      font-size: 0.82rem;
      font-weight: 850;
      color: var(--smp-muted);
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .unit-list {
      display: grid;
      gap: 10px;
    }

    .unit-item {
      display: grid;
      gap: 6px;
      padding: 10px;
      border-radius: 10px;
      background: var(--smp-surface-raised);
      border: 1px solid var(--smp-border);
    }

    .unit-info {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--smp-space-2);
      align-items: center;
    }

    .unit-name {
      font-size: 0.82rem;
      font-weight: 850;
      color: var(--smp-muted);
    }

    .unit-qty {
      font-size: 0.95rem;
      color: var(--smp-text);
    }

    .unit-bar {
      height: 6px;
      background: var(--smp-surface-soft);
      border-radius: 999px;
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      background: linear-gradient(90deg, var(--smp-primary), var(--smp-success));
      transition: width 0.3s ease;
    }
    :host-context(html[dir="rtl"]) .bar-fill { background: linear-gradient(-90deg, var(--smp-primary), var(--smp-success)); }

    .unit-locations {
      font-size: var(--smp-text-xs);
      color: var(--smp-muted);
      font-weight: 800;
    }

    .stock-metrics {
      display: grid;
      gap: 10px;
      padding-top: 12px;
      border-top: 1px solid var(--smp-border);
    }

    .metric-row {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--smp-space-3);
      align-items: center;
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--smp-surface-soft);
      font-size: var(--smp-text-base);
    }

    .metric-row span {
      color: var(--smp-muted);
      font-weight: 800;
    }

    .metric-row strong {
      font-weight: 900;
      letter-spacing: -0.03em;
    }

    @media (max-width: 900px) {
      .tracker-header {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 640px) {
      .metric-row {
        font-size: 0.82rem;
        padding: 8px 10px;
      }
    }
  `],
})
export class StockStatusTrackerComponent {
  readonly trackByIndex = (i: number) => i;
  readonly toUiUnit = toUiUnit;
  private readonly translate = inject(TranslateService);

  @Input() product: ProductSummary | null = null;
  @Input() currentQuantity: number = 0;
  @Input() showDistribution: boolean = true;
  @Input() showMetrics: boolean = true;

  readonly timelineSteps = computed(() => {
    const oos = this.isOutOfStock();
    const is = this.isInStock();
    const ls = !oos && !is;
    return [
      {
        number: '01',
        title: this.translate.instant('products.stock_tracker.step1_title'),
        description: this.translate.instant('products.stock_tracker.step1_desc'),
        completed: !oos,
        current: oos,
        connectorActive: ls,
      },
      {
        number: '02',
        title: this.translate.instant('products.stock_tracker.step2_title'),
        description: this.translate.instant('products.stock_tracker.step2_desc'),
        completed: ls,
        current: ls,
        connectorActive: is,
      },
      {
        number: '03',
        title: this.translate.instant('products.stock_tracker.step3_title'),
        description: this.translate.instant('products.stock_tracker.step3_desc'),
        completed: is,
        current: is,
      },
    ];
  });

  computedStatus = computed(() => {
    if (this.currentQuantity === 0 || this.currentQuantity < 0) {
      return 'outofstock';
    }

    const alertStock = this.product?.stockConfig?.alertStock ?? 0;
    const minimumStock = this.product?.stockConfig?.minimumStock ?? 0;

    if (this.currentQuantity < minimumStock) {
      return 'outofstock';
    }

    if (this.currentQuantity < alertStock) {
      return 'lowstock';
    }

    return 'instock';
  });

  statusLabel = computed(() => {
    const status = this.computedStatus();
    switch (status) {
      case 'instock':
        return this.translate.instant('products.stock_tracker.status_instock');
      case 'lowstock':
        return this.translate.instant('products.stock_tracker.status_lowstock');
      default:
        return this.translate.instant('products.stock_tracker.status_outofstock');
    }
  });

  statusDescription = computed(() => {
    const status = this.computedStatus();
    const quantity = this.currentQuantity;

    switch (status) {
      case 'instock':
        return this.translate.instant('products.stock_tracker.desc_instock', { quantity });
      case 'lowstock':
        return this.translate.instant('products.stock_tracker.desc_lowstock', { quantity });
      default:
        return this.translate.instant('products.stock_tracker.desc_outofstock');
    }
  });

  unitEntries = computed(() => {
    if (!this.product?.stockByUnit) return [];
    return Object.entries(this.product.stockByUnit).map(([key, value]) => ({
      key,
      value,
    }));
  });

  isOutOfStock = computed(() => this.computedStatus() === 'outofstock');
  isInStock = computed(() => this.computedStatus() === 'instock');

  statusIcon = computed(() => {
    switch (this.computedStatus()) {
      case 'outofstock': return 'assets/stock/stock-rupture-3d.svg';
      case 'lowstock': return 'assets/stock/stock-rupture-3d.svg';
      default: return 'assets/stock/stock-disponible-3d.svg';
    }
  });

  getUnitPercentage(quantity: number | undefined): number {
    if (!quantity || !this.currentQuantity || this.currentQuantity === 0) return 0;
    return Math.min((quantity / this.currentQuantity) * 100, 100);
  }
}
