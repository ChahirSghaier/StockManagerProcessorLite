import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { InventoryStore } from '../../stores/inventory.store';
import { normalizeUnit } from '../../../products/models/product.model';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal.component';
import { ToastService } from '../../../../core/services/toast.service';
import { SyncStatusComponent } from '../../../../shared/ui/sync-status.component';

@Component({
  selector: 'app-count-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, TranslatePipe,
    PageHeaderComponent, SkeletonListComponent,
    ErrorStateComponent, EmptyStateComponent,
    ConfirmModalComponent, SyncStatusComponent,
  ],
  template: `
    <app-page-header
      [title]="'stock.dashboard.count.title' | translate"
      [subtitle]="'stock.dashboard.count.subtitle' | translate"
      [description]="'stock.dashboard.count.desc' | translate"
    >
      <app-sync-status />
    </app-page-header>

    <div class="controls">
      <div class="form-group">
        <label class="smp-label" for="count-location-select">{{ 'stock.dashboard.count.location_label' | translate }}</label>
        <select id="count-location-select" class="smp-input" [ngModel]="selectedLocation()" (ngModelChange)="onLocationChange($event)">
          <option value="" disabled>{{ 'stock.dashboard.count.select_location' | translate }}</option>
          @for (loc of store.activeLocations(); track loc.code) {
            <option [value]="loc.code">{{ loc.label || loc.code }}</option>
          }
        </select>
      </div>
    </div>

    @if (store.loading()) {
      <app-skeleton-list variant="table-row" [rows]="6" />
    } @else if (store.error()) {
      <app-error-state [title]="'stock.dashboard.count.error_title' | translate" [description]="store.error()!" [retryLabel]="'stock.dashboard.count.retry' | translate" (retry)="retry()" />
    } @else if (selectedLocation()) {
      @if (store.lines().length === 0) {
        <app-empty-state [title]="'stock.dashboard.count.empty_title' | translate" [description]="'stock.dashboard.count.empty_desc' | translate" />
      } @else {
        <p class="count-summary" aria-live="polite">
          {{ 'stock.dashboard.count.products_to_count' | translate: { count: store.lines().length } }}
        </p>
        <form (ngSubmit)="showConfirmModal.set(true)" novalidate>
        <div class="count-grid" aria-live="polite">
          <div class="count-header">
            <span>{{ 'stock.dashboard.count.col_product' | translate }}</span>
            <span>{{ 'stock.dashboard.count.col_expected' | translate }}</span>
            <span>{{ 'stock.dashboard.count.col_counted' | translate }}</span>
            <span>{{ 'stock.dashboard.count.col_diff' | translate }}</span>
          </div>
          @for (line of store.lines(); track line.productId) {
            <div class="count-row">
              <div class="prod-info">
                <strong>{{ line.sku || line.productId }}</strong>
                <span class="prod-label">{{ line.label }}</span>
              </div>
              <span class="expected">{{ line.expectedQuantity | number }} {{ ('products.unit.' + normalizeUnit(line.unit)) | translate }}</span>
              <input class="smp-input counted-input" type="number"
                name="counted-{{ line.productId }}"
                [attr.aria-label]="('stock.dashboard.count.col_counted' | translate) + ': ' + (line.label || line.sku || line.productId)"
                [placeholder]="line.expectedQuantity.toString()"
                [ngModel]="countedMap()[line.productId] ?? line.expectedQuantity"
                (ngModelChange)="setCounted(line.productId, $event)"
                min="0" step="0.01" />
              <span class="diff" [class.over]="getDiff(line.productId) > 0" [class.under]="getDiff(line.productId) < 0">
                {{ getDiff(line.productId) > 0 ? '+' : '' }}{{ getDiff(line.productId) | number }} {{ ('products.unit.' + normalizeUnit(line.unit)) | translate }}
              </span>
            </div>
          }
        </div>

        <div class="form-actions">
          <button class="smp-action-primary" type="submit" [disabled]="!hasChanges() || store.loading()">
            {{ store.loading() ? ('stock.dashboard.count.submitting' | translate) : ('stock.dashboard.count.submit_btn' | translate) }}
          </button>
        </div>
        </form>

        <app-confirm-modal
          [isOpen]="showConfirmModal()"
          [title]="'stock.dashboard.count.confirm_title' | translate"
          [message]="'stock.dashboard.count.confirm_msg' | translate"
          tone="warning"
          [processing]="store.loading()"
          (confirm)="submitCount()"
          (cancel)="showConfirmModal.set(false)"
        />
      }
    }
  `,
  styles: [`
    .controls { max-width: 340px; margin-bottom: var(--smp-space-4); }
    .form-group { display: flex; flex-direction: column; gap: var(--smp-space-2); }
    .count-summary { margin: 0 0 var(--smp-space-3); color: var(--smp-muted); font-size: 0.9rem; }
    .count-grid { border: 1px solid var(--smp-border); border-radius: var(--smp-radius-lg); overflow: hidden; }
    .count-header, .count-row { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: var(--smp-space-3); padding: var(--smp-space-3) var(--smp-space-4); align-items: center; }
    .count-header { background: var(--smp-surface-soft); font-weight: 600; font-size: 0.85rem; color: var(--smp-muted); }
    .count-row { border-top: 1px solid var(--smp-border-soft); }
    .count-row:nth-child(even) { background: var(--smp-surface-soft); }
    .prod-info { display: flex; flex-direction: column; gap: 2px; }
    .prod-label { font-size: 0.8rem; color: var(--smp-muted); }
    .counted-input { max-width: 100px; }
    .diff { font-weight: 600; }
    .diff.over { color: var(--smp-success); }
    .diff.under { color: var(--smp-danger); }
    .form-actions { margin-top: var(--smp-space-4); }
    @media (max-width: 640px) {
      .count-header, .count-row { grid-template-columns: 1fr 1fr; }
      .count-header span:nth-child(2), .count-row .expected,
      .count-header span:nth-child(4), .count-row .diff { display: none; }
    }
  `],
})
export class CountPage {
  readonly store = inject(InventoryStore);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  readonly normalizeUnit = normalizeUnit;

  readonly selectedLocation = signal<string>('');
  readonly countedMap = signal<Record<string, number | undefined>>({});
  readonly showConfirmModal = signal(false);

  readonly hasChanges = computed(() => this.store.lines().some((line) => {
    const counted = this.countedMap()[line.productId];
    return counted !== undefined && counted !== line.expectedQuantity;
  }));

  constructor() {
    this.store.loadLocations();
  }

  onLocationChange(code: string): void {
    this.selectedLocation.set(code);
    this.countedMap.set({});
    this.store.loadInventory(code);
  }

  setCounted(productId: string, value: number): void {
    const num = Number(value);
    this.countedMap.update((m) => ({ ...m, [productId]: Number.isNaN(num) || num < 0 ? 0 : num }));
  }

  getDiff(productId: string): number {
    const line = this.store.lines().find((l) => l.productId === productId);
    if (!line) return 0;
    const counted = this.countedMap()[productId] ?? line.expectedQuantity;
    return counted - line.expectedQuantity;
  }

  retry(): void {
    const loc = this.selectedLocation();
    if (loc) {
      this.store.loadInventory(loc);
    }
  }

  submitCount(): void {
    const locationId = this.selectedLocation();
    if (!locationId) return;

    const items = this.store.lines()
      .filter((l) => {
        const counted = this.countedMap()[l.productId];
        return counted !== undefined && counted !== l.expectedQuantity;
      })
      .map((l) => ({ productId: l.productId, countedQuantity: this.countedMap()[l.productId] ?? l.expectedQuantity }));

    if (items.length === 0) {
      this.showConfirmModal.set(false);
      this.toast.info(this.translate.instant('stock.dashboard.count.no_changes'));
      return;
    }
    if (items.some((i) => i.countedQuantity < 0)) {
      this.toast.error(this.translate.instant('stock.dashboard.count.negative_error'));
      return;
    }

    this.showConfirmModal.set(false);
    this.store.adjust({ locationId, items, idempotencyKey: crypto.randomUUID() }).subscribe({
      next: () => {
        this.toast.success(this.translate.instant('stock.dashboard.count.success_msg'));
        this.countedMap.set({});
        this.store.loadInventory(locationId);
      },
      error: () => this.toast.error(this.store.error() ?? this.translate.instant('stock.dashboard.count.submit_error')),
    });
  }
}
