import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of, switchMap } from 'rxjs';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { CausalProjectionService } from '../data/causal-projection.service';
import type { CausalProductBalance, CausalWarehouseSummary, MovementProjection } from '../causal.model';
import { locationNameKey } from '../../stock/models/stock.model';
import { locationPathLabel } from '../../stock/utils/location-path';
import { parseError } from '../../../core/utils/store-error.util';

@Component({
  selector: 'app-causal-location-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink, PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [eyebrow]="'causal.warehouse_detail.eyebrow' | translate"
      [title]="warehousePathLabel()"
      [description]="'causal.warehouse_detail.desc' | translate"
    />

    <app-skeleton-list *ngIf="loading()" [rows]="5" />

    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <ng-container *ngIf="!loading() && !error()">
      <div class="summary-strip">
        <div>
          <span>{{ 'causal.warehouse_detail.products' | translate }}</span>
          <strong>{{ warehouseSummary()?.productCount ?? 0 }}</strong>
        </div>
        <div>
          <span>{{ 'causal.warehouse_detail.quantity' | translate }}</span>
          <strong>{{ warehouseSummary()?.quantityDisplay || (warehouseSummary()?.totalQuantity ?? 0) }}</strong>
        </div>
        <div>
          <span>{{ 'causal.warehouse_detail.movements' | translate }}</span>
          <strong>{{ warehouseSummary()?.movementCount ?? 0 }}</strong>
        </div>
      </div>

      <article class="smp-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'causal.warehouse_detail.balance_pill' | translate }}</span>
            <h3>{{ 'causal.warehouse_detail.balance_title' | translate }}</h3>
          </div>
        </div>

        <div class="balance-list" *ngIf="balances().length; else emptyBalance">
          <div class="balance-row head" aria-hidden="true">
            <span>{{ 'causal.warehouse_detail.col_product' | translate }}</span>
            <span>{{ 'causal.warehouse_detail.col_qty' | translate }}</span>
            <span>{{ 'causal.warehouse_detail.col_last_mvt' | translate }}</span>
            <span></span>
          </div>
          <div class="balance-row" *ngFor="let b of balances(); trackBy: trackByIndex">
            <span class="product-cell">{{ b.productName || b.productId }}</span>
            <strong class="qty-cell">{{ b.quantity }} <small>{{ b.unit }}</small></strong>
            <span class="date-cell">{{ (b.lastMovementTimestamp | date: 'dd/MM/yy') || '—' }}</span>
            <a class="smp-action-secondary btn-xs" [routerLink]="['/app/causal/timeline']" [queryParams]="{ productId: b.productId }">{{ 'causal.warehouse_detail.view_mvts' | translate }}</a>
          </div>
        </div>

        <ng-template #emptyBalance>
          <app-empty-state icon="STK" [title]="'causal.warehouse_detail.empty_balance_title' | translate" [description]="'causal.warehouse_detail.empty_balance_desc' | translate" />
        </ng-template>
      </article>

      <article class="smp-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'causal.warehouse_detail.movement_pill' | translate }}</span>
            <h3>{{ 'causal.warehouse_detail.movement_title' | translate }}</h3>
          </div>
          <button class="smp-action-secondary btn-sm" type="button" (click)="loadMovements()">{{ 'causal.warehouse_detail.refresh' | translate }}</button>
        </div>

        <app-skeleton-list *ngIf="movementsLoading()" [rows]="3" />

        <div class="movement-list" *ngIf="!movementsLoading() && movements().content.length; else emptyMovements">
          <div class="movement-row" *ngFor="let m of movements().content; trackBy: trackByIndex">
            <b [class]="movementTone(m.direction)">{{ directionLabel(m.direction) }}</b>
            <a [routerLink]="['/app/products', m.productId]" class="product-link">{{ m.productSku || m.productId }}</a>
            <strong class="qty-cell">{{ m.quantity }} <small>{{ m.unit }}</small></strong>
            <span class="date-cell">{{ m.timestamp | date: 'dd/MM/yy HH:mm' }}</span>
            <a class="chain-link" [routerLink]="['/app/causal/movements', m.id]">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </a>
          </div>
        </div>

        <ng-template #emptyMovements>
          <app-empty-state icon="STK" [title]="'causal.warehouse_detail.empty_mvt_title' | translate" [description]="'causal.warehouse_detail.empty_mvt_desc' | translate" />
        </ng-template>
      </article>
    </ng-container>
  `,
  styles: [`
    .summary-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--smp-space-3); margin-bottom: var(--smp-space-4); }
    .summary-strip div { padding: 14px 18px; border: 1px solid var(--smp-border); border-radius: 14px; background: var(--smp-surface-soft); }
    .summary-strip span { display: block; font-size: .8rem; color: var(--smp-muted); }
    .summary-strip strong { font-size: 1.2rem; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: var(--smp-space-4); }
    .panel-head h3 { margin: 4px 0 0; font-size: 1rem; }
    .balance-list, .movement-list { padding: 0 var(--smp-space-4) var(--smp-space-4); display: grid; gap: 6px; }
    .balance-row, .movement-row { display: grid; grid-template-columns: 1fr auto auto auto; gap: 12px; align-items: center; padding: 10px 14px; border: 1px solid var(--smp-border); border-radius: 12px; background: var(--smp-surface-soft); }
    .balance-row.head, .movement-row.head { background: transparent; border-color: transparent; font-size: .78rem; color: var(--smp-muted); }
    .product-cell { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .qty-cell { white-space: nowrap; text-align: right; }
    .qty-cell small { font-weight: 400; color: var(--smp-muted); }
    .date-cell { font-size: .8rem; color: var(--smp-muted); }
    .product-link { color: var(--smp-primary); text-decoration: none; }
    .product-link:hover { text-decoration: underline; }
    .chain-link { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 6px; color: var(--smp-primary); background: var(--smp-primary-soft); }
    .btn-xs { padding: 4px 10px; font-size: .75rem; }
    .btn-sm { padding: 6px 14px; font-size: .8rem; }
    .tone-in { color: var(--smp-success); background: var(--smp-success-soft); padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 600; }
    .tone-out { color: var(--smp-danger); background: var(--smp-danger-soft); padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 600; }
    .tone-transfer { color: var(--smp-warning); background: var(--smp-warning-soft); padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 600; }
  `],
})
export class CausalLocationDetailPage implements OnInit {
  readonly trackByIndex = (i: number) => i;

  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly projection = inject(CausalProjectionService);
  private readonly translate = inject(TranslateService);

  readonly warehouseSummary = signal<CausalWarehouseSummary | null>(null);
  readonly balances = signal<CausalProductBalance[]>([]);
  readonly movements = signal<PagedResponse<MovementProjection>>(EMPTY_PAGE as PagedResponse<MovementProjection>);
  readonly loading = signal(true);
  readonly movementsLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly warehouseLabel = signal('');
  readonly warehouses = signal<CausalWarehouseSummary[]>([]);

  private warehouseCode = '';

  readonly warehousePathLabel = computed(() => {
    const path = locationPathLabel(this.warehouseCode, this.warehouses());
    return path || this.warehouseLabel() || this.warehouseCode;
  });

  ngOnInit(): void {
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.warehouseCode = params['locationCode'];
      this.warehouseLabel.set(this.warehouseCode);
      this.load();
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.projection.getWarehouseSummary().pipe(
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load warehouse summary'));
        this.loading.set(false);
        return of([]);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((whList) => {
      this.warehouses.set(whList);
      const wh = whList.find((w) => w.code === this.warehouseCode) ?? null;
      this.warehouseSummary.set(wh);
      if (wh) {
        const key = locationNameKey(wh.type);
        this.warehouseLabel.set(key ? this.translate.instant(key) : (wh.label || wh.code));
      }
      this.loading.set(false);
    });
    this.projection.getWarehouseBalance(this.warehouseCode).pipe(
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load product balances'));
        return of([]);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((b) => this.balances.set(b));
    this.loadMovements();
  }

  loadMovements(): void {
    this.movementsLoading.set(true);
    this.projection.getLocationMovements(this.warehouseCode).pipe(
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load movements'));
        this.movementsLoading.set(false);
        return of(EMPTY_PAGE as PagedResponse<MovementProjection>);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((m) => {
      this.movements.set(m);
      this.movementsLoading.set(false);
    });
  }

  movementTone(dir: string): string {
    return `tone-${dir.toLowerCase()}`;
  }

  directionLabel(dir: string): string {
    switch (dir) {
      case 'IN': return 'Entrée';
      case 'OUT': return 'Sortie';
      case 'TRANSFER': return 'Transfert';
      default: return dir;
    }
  }
}
