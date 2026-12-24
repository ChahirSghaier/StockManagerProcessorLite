import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { CausalProjectionService } from '../data/causal-projection.service';
import type { CausalWarehouseSummary } from '../causal.model';
import { locationTypeIcon, locationNameKey } from '../../stock/models/stock.model';

@Component({
  selector: 'app-causal-warehouse-list-page',
  standalone: true,
  imports: [CommonModule, RouterLink, PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [eyebrow]="'causal.warehouses.eyebrow' | translate"
      [title]="'causal.warehouses.title' | translate"
      [description]="'causal.warehouses.desc' | translate"
    />

    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <app-skeleton-list *ngIf="loading()" [rows]="5" />

    <div class="warehouse-grid" *ngIf="!loading() && !error() && warehouses().length; else empty">
      <a class="warehouse-card" *ngFor="let wh of warehouses(); trackBy: trackByIndex"
         [routerLink]="['/app/causal/warehouses', wh.code]"
         [class.inactive]="!wh.active"
         [class.audit]="!wh.configured">
        <img [src]="locationTypeIcon(wh.type)" class="wh-icon" alt="" />
        <div class="wh-body">
          <strong>{{ warehouseDisplayName(wh) }}</strong>
          <span>{{ wh.description || wh.code }}</span>
        </div>
        <div class="wh-metrics">
          <div>
            <span>{{ 'causal.warehouses.products_label' | translate }}</span>
            <b>{{ wh.productCount }}</b>
          </div>
          <div>
            <span>{{ 'causal.warehouses.qty_label' | translate }}</span>
            <b>{{ wh.quantityDisplay || wh.totalQuantity }}</b>
          </div>
        </div>
        <div class="wh-status">
          <span class="status-dot" [class.active]="wh.active && wh.configured" [class.audit]="!wh.configured"></span>
        </div>
      </a>
    </div>

    <ng-template #empty>
      <app-empty-state *ngIf="!loading() && !error()" icon="LOC" [title]="'causal.warehouses.empty_title' | translate" [description]="'causal.warehouses.empty_desc' | translate" />
    </ng-template>
  `,
  styles: [`
    .warehouse-grid { display: grid; gap: var(--smp-space-3); }
    .warehouse-card { display: grid; grid-template-columns: auto 1fr auto auto; gap: 14px; align-items: center; padding: 16px 18px; border: 1px solid var(--smp-border); border-radius: 16px; background: var(--smp-surface-soft); text-decoration: none; color: var(--smp-text); transition: background .15s; }
    .warehouse-card:hover { background: var(--smp-surface-raised); }
    .warehouse-card.inactive { opacity: .5; }
    .warehouse-card.audit { border-color: var(--smp-warning); }
    .wh-icon { width: 40px; height: 40px; border-radius: 12px; object-fit: cover; background: var(--smp-surface); }
    .wh-body { display: grid; gap: 2px; min-width: 0; }
    .wh-body strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wh-body span { font-size: .8rem; color: var(--smp-muted); }
    .wh-metrics { display: flex; gap: 16px; }
    .wh-metrics div { text-align: center; }
    .wh-metrics span { display: block; font-size: .7rem; color: var(--smp-muted); }
    .wh-metrics b { font-size: 1rem; }
    .status-dot { display: block; width: 10px; height: 10px; border-radius: 50%; background: var(--smp-border); }
    .status-dot.active { background: var(--smp-success); }
    .status-dot.audit { background: var(--smp-warning); }
  `],
})
export class CausalWarehouseListPage implements OnInit {
  readonly trackByIndex = (i: number) => i;

  private readonly destroyRef = inject(DestroyRef);
  private readonly projection = inject(CausalProjectionService);
  private readonly translate = inject(TranslateService);

  readonly warehouses = signal<CausalWarehouseSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.projection.getWarehouseSummary().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (wh) => { this.warehouses.set(wh); this.loading.set(false); },
      error: (err) => { this.error.set(err?.message ?? 'Error loading warehouses'); this.loading.set(false); },
    });
  }

  protected readonly locationTypeIcon = locationTypeIcon;

  warehouseDisplayName(wh: CausalWarehouseSummary): string {
    const key = locationNameKey(wh.type);
    if (key) return this.translate.instant(key);
    return wh.label || wh.code;
  }
}
