import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ProductSummary } from '../models/product.model';
import { CurrencyService } from '../../../core/services/currency.service';

@Component({
  selector: 'app-product-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <section class="product-header">
      <div class="header-badges">
        <span class="state-badge" [class]="state.toLowerCase()">{{ 'products.state.' + state | translate }}</span>
        <span class="stock-value">{{ 'product_metric.stock_value_unknown_basis' | translate }}: {{ formatMetric(stockValue) }}</span>
        <span class="stock-value" *ngIf="commercialValue != null">{{ 'product_metric.commercial_value_ht' | translate }}: {{ formatMetric(commercialValue) }}</span>
      </div>

      <div class="header-stats">
        <div class="stat" *ngIf="lastMovement as mv">
          <small>{{ 'products.detail.last_movement' | translate }}</small>
          <span>{{ mv.createdAt | date:'short' }}</span>
        </div>
        <div class="stat" *ngIf="lastSale as sale">
          <small>{{ 'products.detail.last_sale' | translate }}</small>
          <span>{{ sale.createdAt | date:'short' }}</span>
        </div>
      </div>

      <div class="header-actions" *ngIf="lifecycle as lc">
        <button class="smp-action-primary" *ngIf="canInitialize && !lc.provisioned" (click)="initialize.emit()">
          {{ 'products.detail.initialize' | translate }}
        </button>
        <button class="smp-action-primary" *ngIf="canEntry" (click)="entry.emit()">
          {{ 'products.detail.entry' | translate }}
        </button>
        <button class="smp-action-danger" *ngIf="canExit" (click)="exit.emit()">
          {{ 'products.detail.exit' | translate }}
        </button>
        <button class="smp-action-secondary" *ngIf="canTransfer" (click)="transfer.emit()">
          {{ 'products.detail.transfer' | translate }}
        </button>
        <button class="smp-action-secondary" *ngIf="canInventory" (click)="inventory.emit()">
          {{ 'products.detail.inventory' | translate }}
        </button>
        <button class="smp-action-secondary" type="button" (click)="history.emit()">
          {{ 'products.detail.traceability_full_btn' | translate }}
        </button>
      </div>
    </section>
  `,
  styles: [`
    .product-header { display: grid; gap: 16px; padding: 16px 18px; border: 1px solid var(--smp-border-soft); border-radius: var(--smp-radius-lg); background: var(--smp-surface-raised); margin-bottom: 24px; }
    .header-badges { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
    .state-badge { font-size: var(--smp-text-xs); font-weight: 900; padding: 4px 10px; border-radius: 999px; text-transform: uppercase; letter-spacing: .03em; }
    .state-badge.in_stock { background: var(--smp-success-soft); color: var(--smp-success); }
    .state-badge.low_stock { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .state-badge.out_of_stock { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .state-badge.created { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .state-badge.archived { background: var(--smp-border); color: var(--smp-muted); }
    .state-badge.unknown { background: var(--smp-surface-soft); color: var(--smp-muted); }
    .stock-value { font-size: var(--smp-text-sm); font-weight: 800; color: var(--smp-primary); }
    .header-stats { display: flex; gap: 24px; flex-wrap: wrap; }
    .stat { display: flex; flex-direction: column; gap: 2px; }
    .stat small { font-size: var(--smp-text-xs); color: var(--smp-muted); text-transform: uppercase; letter-spacing: .5px; }
    .stat span { font-size: var(--smp-text-sm); font-weight: 600; }
    .header-actions { display: flex; gap: 10px; flex-wrap: wrap; }
  `],
})
export class ProductHeaderComponent {
  private readonly currencyService = inject(CurrencyService);

  @Input({ required: true }) product!: ProductSummary;
  @Input() state = 'UNKNOWN';
  @Input() stockValue: number | string | null = null;
  @Input() commercialValue: number | string | null = null;
  @Input() currency: string | null = null;

  get resolvedCurrency(): string | null {
    return this.currency ?? this.product?.pricing?.currency ?? null;
  }

  formatMetric(value: number | string | null | undefined): string {
    return value == null ? '—' : this.currencyService.formatInCurrency(value, this.resolvedCurrency);
  }

  @Input() canInitialize = false;
  @Input() canEntry = false;
  @Input() canExit = false;
  @Input() canTransfer = false;
  @Input() canInventory = false;
  @Input() lifecycle: { created: boolean; provisioned: boolean; priced: boolean; sold: boolean; analyzed: boolean } | null = null;
  @Input() lastMovement: { createdAt?: string } | null = null;
  @Input() lastSale: { createdAt?: string } | null = null;

  @Output() initialize = new EventEmitter<void>();
  @Output() entry = new EventEmitter<void>();
  @Output() exit = new EventEmitter<void>();
  @Output() transfer = new EventEmitter<void>();
  @Output() inventory = new EventEmitter<void>();
  @Output() history = new EventEmitter<void>();
}
