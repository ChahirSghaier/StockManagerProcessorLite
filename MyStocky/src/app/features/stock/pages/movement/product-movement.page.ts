import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ProductStore } from '../../../products/stores/product.store';
import { unitKey } from '../../../products/models/product.model';
import { MovementContext, ProductMovementsViewComponent } from '../../components/product-movements-view/product-movements-view.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';

@Component({
  selector: 'app-product-movement-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    ProductMovementsViewComponent, PageHeaderComponent,
    ErrorStateComponent, SkeletonListComponent],
  template: `
    <app-page-header
      [eyebrow]="'stock.movement.eyebrow' | translate"
      [title]="titleLabel()"
      [description]="'stock.movement.description' | translate"
    >
      <a class="smp-action-secondary" *ngIf="productId()" [routerLink]="['/app/products', productId()]">
        {{ 'stock.movement.back_btn' | translate }}
      </a>
    </app-page-header>

    <div class="context-banner" *ngIf="contextLabel()">
      <div class="context-chip">
        <span class="context-dot"></span>
        <span>{{ contextLabel() }}</span>
      </div>
      <button type="button" class="smp-action-secondary smp-action-sm" (click)="resetContext()">
        {{ 'stock.movement.context_reset' | translate }}
      </button>
    </div>

    <app-skeleton-list *ngIf="productStore.loading()" [rows]="3" />

    <app-error-state
      *ngIf="!productStore.loading() && productStore.error()"
      [title]="'stock.movement.missing_product' | translate"
      [description]="productStore.error()!"
    />

    <ng-container *ngIf="!productStore.loading() && productStore.product() as p">
      <div class="product-context">
        <strong>{{ p.designation }}</strong>
        <span class="stock-badge">{{ 'products.detail.stock_label' | translate }}: {{ p.stockTotal ?? 0 }} {{ baseUnitLabel() }}</span>
      </div>

      <section class="timeline-section">
        <app-product-movements-view [productId]="productId()" [context]="movementContext()" />
      </section>
    </ng-container>
  `,
  styles: [`
    .product-context { display:flex; align-items:center; gap:16px; flex-wrap:wrap; margin-bottom:12px; padding:var(--smp-space-3) var(--smp-space-5); background:var(--smp-surface); border-radius:12px; border:1px solid var(--smp-border-soft) }
    .product-context strong { font-size:1.1rem }
    .stock-badge { font-size:.82rem; color:var(--smp-muted); margin-inline-start:auto }
    .timeline-section { margin-top:0 }
    .context-banner { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:12px; padding:10px 14px; background:var(--smp-surface); border:1px solid var(--smp-border-soft); border-radius:10px }
    .context-chip { display:flex; align-items:center; gap:8px; font-size:.85rem; font-weight:600 }
    .context-dot { width:8px; height:8px; border-radius:50%; background:var(--smp-primary) }
  `],
})
export class ProductMovementPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly productStore = inject(ProductStore);
  private readonly translate = inject(TranslateService);

  readonly productId = signal<string>('');
  readonly movementContext = signal<MovementContext | undefined>(undefined);

  readonly baseUnit = computed(() => {
    const p = this.productStore.product();
    if (p?.unitHierarchy?.baseUnit) return p.unitHierarchy.baseUnit;
    return p?.unit ?? 'piece';
  });

  readonly baseUnitLabel = computed(() => this.translate.instant(unitKey(this.baseUnit())));

  readonly titleLabel = computed(() => {
    const p = this.productStore.product();
    return p ? p.designation : (this.translate.instant('stock.movement.title_default'));
  });

  readonly contextLabel = computed(() => {
    const ctx = this.movementContext();
    if (!ctx) return '';
    const parts: string[] = [];
    if (ctx.location) parts.push(this.translate.instant('stock.movement.context_location', { location: ctx.location }));
    if (ctx.period && ctx.period !== 'all') {
      parts.push(this.translate.instant('stock.movement.context_period', {
        period: this.translate.instant(`shared.context_period_${ctx.period}`),
      }));
    }
    if (ctx.source && ctx.source !== 'all') {
      parts.push(this.translate.instant('stock.movement.context_source', {
        source: this.translate.instant(`stock.location_detail.source_${ctx.source}`),
      }));
    }
    return parts.join(' · ');
  });

  ngOnInit(): void {
    const pid = this.route.snapshot.paramMap.get('productId') || '';
    if (pid) {
      this.productId.set(pid);
      this.productStore.getById(pid);
    }
    const qp = this.route.snapshot.queryParamMap;
    const location = qp.get('location') || undefined;
    const period = qp.get('period') || undefined;
    const source = qp.get('source') || undefined;
    if (location || period || source) {
      this.movementContext.set({ location, period, source });
    }
  }

  resetContext(): void {
    this.movementContext.set(undefined);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { location: null, period: null, source: null },
      queryParamsHandling: 'merge',
    });
  }
}
