import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ChangeDetectorRef, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { parseError } from '../../../core/utils/store-error.util';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { UiFormatterService } from '../../../core/services/ui-formatter.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { AbcAnalysisResponse, AbcItemDTO, DeadStockDTO, ProductHealthScoreDTO, ProductProfitabilityDTO, ProductRotationDTO, RecommendationResponse } from '../../stock/models/stock-kpi.model';
import { CausalProjectionService } from '../data/causal-projection.service';
import type { CausalWarehouseSummary, MovementProjection } from '../causal.model';
import { locationTypeIcon, locationNameKey } from '../../stock/models/stock.model';

@Component({
  selector: 'app-causal-timeline-page',
  standalone: true,
  imports: [CommonModule, RouterLink, PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, TranslatePipe, SmpEnumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [eyebrow]="'causal.timeline.eyebrow' | translate"
      [title]="'causal.timeline.title' | translate"
      [description]="'causal.timeline.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/dashboard">{{ 'common.back' | translate }}</a>
    </app-page-header>

    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <section class="causal-workspace">
      <article class="smp-card warehouse-panel">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'causal.timeline.warehouse_pill' | translate }}</span>
            <h3>{{ 'causal.timeline.warehouse_title' | translate }}</h3>
          </div>
          <button class="smp-action-secondary" type="button" (click)="load()">{{ 'causal.timeline.refresh' | translate }}</button>
        </div>

        <app-skeleton-list *ngIf="loading()" [rows]="3" />

        <div class="summary-strip" *ngIf="!loading() && warehouses().length; else emptyWarehouses">
          <div>
            <span>{{ 'causal.timeline.summary_products' | translate }}</span>
            <strong>{{ totalProducts() }}</strong>
          </div>
          <div>
            <span>{{ 'causal.timeline.summary_locations' | translate }}</span>
            <strong>{{ warehouses().length }}</strong>
          </div>
          <div>
            <span>{{ 'causal.timeline.summary_movements' | translate }}</span>
            <strong>{{ movements().totalElements }}</strong>
          </div>
        </div>

        <div class="warehouse-list" *ngIf="!loading() && warehouses().length; else emptyWarehouses">
          <a class="warehouse-card" *ngFor="let wh of warehouses(); trackBy: trackByIndex"
             [routerLink]="['/app/causal/locations', wh.code]"
             [class.inactive]="!wh.active"
             [class.audit]="!wh.configured">
            <img [src]="locationTypeIcon(wh.type)" class="loc-icon-sm" alt="" />
            <div class="wh-info">
              <strong>{{ warehouseDisplayName(wh) }}</strong>
              <span>{{ warehouseTypeHint(wh) }} — {{ wh.productCount }} {{ 'causal.timeline.products_suffix' | translate }}</span>
            </div>
            <b class="wh-qty">{{ wh.quantityDisplay || (wh.totalQuantity | number:'1.0-0') }}</b>
          </a>
        </div>

        <ng-template #emptyWarehouses>
          <app-empty-state *ngIf="!loading()" icon="LOC" [title]="'causal.timeline.empty_wh_title' | translate" [description]="'causal.timeline.empty_wh_desc' | translate" />
        </ng-template>
      </article>

      <article class="smp-card movement-panel">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'causal.timeline.movement_pill' | translate }}</span>
            <h3>{{ 'causal.timeline.movement_title' | translate }}</h3>
            <button class="filter-chip" type="button" *ngIf="productFilter()" (click)="clearProductFilter()">
              {{ 'causal.timeline.product_linked' | translate }}: {{ productFilter() | slice:0:8 }} ×
            </button>
          </div>
          <div class="panel-head-right">
            <small class="page-label">{{ 'causal.timeline.movement_count' | translate:{ shown: movements().content.length, total: movements().totalElements } }}</small>
            <button class="smp-action-secondary btn-sm" type="button" (click)="load()">{{ 'causal.timeline.refresh' | translate }}</button>
          </div>
        </div>

        <app-skeleton-list *ngIf="loading()" [rows]="5" />

        <div class="movement-grid" *ngIf="!loading() && movements().content.length; else emptyMovements">
          <div class="movement-row head" aria-hidden="true">
            <span>{{ 'causal.timeline.col_type' | translate }}</span>
            <span>{{ 'causal.timeline.col_product' | translate }}</span>
            <span>{{ 'causal.timeline.col_location' | translate }}</span>
            <span>{{ 'causal.timeline.col_qty' | translate }}</span>
            <span>{{ 'causal.timeline.col_date' | translate }}</span>
            <span>{{ 'causal.timeline.col_reference' | translate }}</span>
            <span></span>
          </div>

          <div class="movement-row" *ngFor="let movement of movements().content; trackBy: trackByIndex">
            <b [class]="movementTone(movement.direction)">
              {{ movement.direction === 'IN' ? ('causal.timeline.dir_in' | translate) : movement.direction === 'OUT' ? ('causal.timeline.dir_out' | translate) : ('causal.timeline.dir_transfer' | translate) }}
            </b>

            <a [routerLink]="movement.productId ? ['/app/products', movement.productId] : null"
               class="product-link" [title]="movement.productSku || ('causal.timeline.product_linked' | translate)">
              {{ movement.productSku || ('causal.timeline.product_linked' | translate) }}
            </a>

            <span class="location-cell">{{ projection.movementLocation(movement) }}</span>

            <strong class="qty-cell">{{ movement.quantity }} <small>{{ movement.unit }}</small></strong>

            <span class="date-cell">{{ movement.timestamp | date: 'dd/MM/yy HH:mm' }}</span>

            <span class="ref-cell">{{ movement.originNumber || movement.originId | slice:0:14 || '—' }}</span>

            <a class="chain-link" [routerLink]="['/app/causal/movements', movement.id]"
               [title]="'causal.timeline.view_chain' | translate">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </a>
          </div>
        </div>

        <div class="pager" *ngIf="!loading() && movements().totalPages > 1">
          <small>{{ 'causal.timeline.page_label' | translate:{ page: movements().page + 1, total: Math.max(movements().totalPages, 1) } }}</small>
          <button class="smp-action-secondary btn-sm" type="button" [disabled]="!movements().hasPrevious" (click)="loadMovements(movements().page - 1)">{{ 'causal.timeline.prev' | translate }}</button>
          <button class="smp-action-secondary btn-sm" type="button" [disabled]="!movements().hasNext" (click)="loadMovements(movements().page + 1)">{{ 'causal.timeline.next' | translate }}</button>
        </div>

        <ng-template #emptyMovements>
          <app-empty-state *ngIf="!loading()" icon="STK" [title]="'causal.timeline.empty_mvt_title' | translate" [description]="'causal.timeline.empty_mvt_desc' | translate" />
        </ng-template>
      </article>

      <details class="smp-card analytics-section" [open]="analyticsOpen()" (toggle)="onToggleAnalytics($event)">
        <summary class="panel-head">
          <div>
            <span class="smp-pill">ABC</span>
            <h3>{{ 'causal.timeline.analytics_title' | translate }}</h3>
          </div>
        </summary>

        <div class="kpi-grid">
          <article class="kpi-panel">
            <div class="panel-head">
              <span class="smp-pill">Rotation</span>
              <h4>{{ 'causal.timeline.rotation_title' | translate }}</h4>
            </div>
            <app-skeleton-list *ngIf="loading()" [rows]="3" />
            <div class="kpi-list" *ngIf="!loading() && analytics()?.rotation?.length; else emptyRotation">
              <div class="kpi-row" *ngFor="let item of analytics()?.rotation?.slice(0, 10); trackBy: trackByIndex">
                <div class="kpi-main">
                  <strong>{{ item.productName }}</strong>
                  <span>{{ item.sku }}</span>
                </div>
                <span class="kpi-metric">{{ item.rotationScore | number:'1.0-0' }}j</span>
                <span class="kpi-badge" [class.high]="item.rotationLevel === 'HIGH'" [class.medium]="item.rotationLevel === 'MEDIUM'" [class.low]="item.rotationLevel === 'LOW'">{{ rotationLevelLabel(item.rotationLevel) }}</span>
              </div>
            </div>
            <ng-template #emptyRotation>
              <app-empty-state *ngIf="!loading()" icon="STK" [title]="'causal.timeline.empty_rotation_title' | translate" [description]="'causal.timeline.empty_rotation_desc' | translate" />
            </ng-template>
          </article>

          <article class="kpi-panel">
            <div class="panel-head">
              <span class="smp-pill">Dead</span>
              <h4>{{ 'causal.timeline.dead_title' | translate }}</h4>
            </div>
            <app-skeleton-list *ngIf="loading()" [rows]="3" />
            <div class="kpi-list" *ngIf="!loading() && analytics()?.deadStock?.length; else emptyDead">
              <div class="kpi-summary">
                <span>{{ analytics()?.deadStock?.length }} {{ 'causal.timeline.dead_count' | translate }}</span>
                <strong>{{ deadStockValue() }} {{ currencySvc.symbol() }}</strong>
              </div>
              <div class="kpi-row" *ngFor="let item of analytics()?.deadStock?.slice(0, 10); trackBy: trackByIndex">
                <div class="kpi-main">
                  <strong>{{ item.productName }}</strong>
                  <span>{{ item.sku }}</span>
                </div>
                <span class="kpi-metric">{{ item.currentStock }} {{ 'causal.timeline.dead_units' | translate }}</span>
                <span class="kpi-badge low">{{ item.daysSinceLastSale }}j</span>
              </div>
            </div>
            <ng-template #emptyDead>
              <app-empty-state *ngIf="!loading()" icon="STK" [title]="'causal.timeline.empty_dead_title' | translate" [description]="'causal.timeline.empty_dead_desc' | translate" />
            </ng-template>
          </article>

          <article class="kpi-panel">
            <div class="panel-head">
              <span class="smp-pill">ABC</span>
              <h4>{{ 'causal.timeline.abc_title' | translate }}</h4>
            </div>
            <app-skeleton-list *ngIf="loading()" [rows]="3" />
            <div class="kpi-list" *ngIf="!loading() && analytics()?.abc; else emptyAbc">
              <div class="abc-strip">
                <div class="abc-class">
                  <span class="abc-badge a">A</span>
                  <strong>{{ analytics()!.abc!.summary.classACount }}</strong>
                  <small>{{ analytics()!.abc!.summary.classAPercentOfCatalog | number:'1.0-0' }}%</small>
                  <span>{{ analytics()!.abc!.summary.classARevenue | number:'1.2-2' }} {{ currencySvc.symbol() }}</span>
                </div>
                <div class="abc-class">
                  <span class="abc-badge b">B</span>
                  <strong>{{ analytics()!.abc!.summary.classBCount }}</strong>
                  <small>{{ analytics()!.abc!.summary.classBPercentOfCatalog | number:'1.0-0' }}%</small>
                  <span>{{ analytics()!.abc!.summary.classBRevenue | number:'1.2-2' }} {{ currencySvc.symbol() }}</span>
                </div>
                <div class="abc-class">
                  <span class="abc-badge c">C</span>
                  <strong>{{ analytics()!.abc!.summary.classCCount }}</strong>
                  <small>{{ analytics()!.abc!.summary.classCPercentOfCatalog | number:'1.0-0' }}%</small>
                  <span>{{ analytics()!.abc!.summary.classCRevenue | number:'1.2-2' }} {{ currencySvc.symbol() }}</span>
                </div>
              </div>
            </div>
            <ng-template #emptyAbc>
              <app-empty-state *ngIf="!loading()" icon="STK" [title]="'causal.timeline.empty_abc_title' | translate" [description]="'causal.timeline.empty_abc_desc' | translate" />
            </ng-template>
          </article>

          <article class="kpi-panel">
            <div class="panel-head">
              <span class="smp-pill">Profit</span>
              <h4>{{ 'causal.timeline.profitability_title' | translate }}</h4>
            </div>
            <app-skeleton-list *ngIf="loading()" [rows]="3" />
            <div class="kpi-list" *ngIf="!loading() && analytics()?.profitability?.length; else emptyProfit">
              <div class="kpi-row" *ngFor="let item of analytics()?.profitability?.slice(0, 10); trackBy: trackByIndex">
                <div class="kpi-main">
                  <strong>{{ item.productName }}</strong>
                  <span>{{ item.sku }} · {{ item.qtySold || 0 }} ventes</span>
                </div>
                <span *ngIf="item.marginPercent != null" class="kpi-metric" [class.negative]="item.marginPercent < 0">{{ item.marginPercent | number:'1.1-2' }}%</span>
                <span *ngIf="item.marginPercent == null" class="kpi-unavailable" title="Marge indisponible — coût historique non enregistré">—</span>
              </div>
            </div>
            <ng-template #emptyProfit>
              <app-empty-state *ngIf="!loading()" icon="STK" [title]="'causal.timeline.empty_profitability_title' | translate" [description]="'causal.timeline.empty_profitability_desc' | translate" />
            </ng-template>
          </article>

          <article class="kpi-panel">
            <div class="panel-head">
              <span class="smp-pill">Health</span>
              <h4>{{ 'causal.timeline.health_title' | translate }}</h4>
            </div>
            <app-skeleton-list *ngIf="loading()" [rows]="3" />
            <div class="kpi-list" *ngIf="!loading() && analytics()?.health?.length; else emptyHealth">
              <div class="kpi-row" *ngFor="let item of analytics()?.health?.slice(0, 10); trackBy: trackByIndex">
                <div class="kpi-main">
                  <strong>{{ item.productName }}</strong>
                  <span>{{ item.sku }} · {{ item.abcClass }} · {{ item.rotationLevel | lowercase }}</span>
                </div>
                <span class="kpi-metric">{{ item.healthScore }}/100</span>
                <span class="kpi-badge" [class.high]="item.healthLevel === 'STAR'" [class.medium]="item.healthLevel === 'HEALTHY'" [class.low]="item.healthLevel === 'WATCH' || item.healthLevel === 'CRITICAL'">{{ item.healthLevel }}</span>
              </div>
            </div>
            <ng-template #emptyHealth>
              <app-empty-state *ngIf="!loading()" icon="STK" [title]="'causal.timeline.empty_health_title' | translate" [description]="'causal.timeline.empty_health_desc' | translate" />
            </ng-template>
          </article>

          <article class="kpi-panel">
            <div class="panel-head">
              <span class="smp-pill">IA</span>
              <h4>{{ 'causal.timeline.reco_title' | translate }}</h4>
            </div>
            <app-skeleton-list *ngIf="loading()" [rows]="3" />
            <div class="reco-strip" *ngIf="!loading() && analytics()?.recommendations">
              <span *ngIf="analytics()!.recommendations!.summary.reorder" class="reco-chip reorder">{{ analytics()!.recommendations!.summary.reorder }} à réappro</span>
              <span *ngIf="analytics()!.recommendations!.summary.liquidate" class="reco-chip liquidate">{{ analytics()!.recommendations!.summary.liquidate }} à liquider</span>
              <span *ngIf="analytics()!.recommendations!.summary.discontinue" class="reco-chip discontinue">{{ analytics()!.recommendations!.summary.discontinue }} à arrêter</span>
              <span *ngIf="analytics()!.recommendations!.summary.promote" class="reco-chip promote">{{ analytics()!.recommendations!.summary.promote }} à promouvoir</span>
              <span *ngIf="analytics()!.recommendations!.summary.monitor" class="reco-chip monitor">{{ analytics()!.recommendations!.summary.monitor }} à surveiller</span>
              <span *ngIf="analytics()!.recommendations!.summary.star" class="reco-chip star">{{ analytics()!.recommendations!.summary.star }} star</span>
            </div>
          </article>
        </div>
      </details>
    </section>
  `,
  styles: [`
    .causal-workspace { display: grid; gap: var(--smp-space-4); }
    .summary-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--smp-space-3); padding: var(--smp-space-4) var(--smp-space-4) 0; }
    .summary-strip div { padding: 12px 16px; border: 1px solid var(--smp-border); border-radius: 14px; background: var(--smp-surface-soft); }
    .summary-strip span { display: block; font-size: .8rem; color: var(--smp-muted); }
    .summary-strip strong { font-size: 1.3rem; }
    .warehouse-list { display: grid; gap: 6px; padding: var(--smp-space-3); }
    .warehouse-card { display: grid; grid-template-columns: auto 1fr auto; gap: 12px; align-items: center; padding: 12px 16px; border: 1px solid var(--smp-border); border-radius: 14px; background: var(--smp-surface-soft); text-decoration: none; color: var(--smp-text); transition: background .15s; }
    .warehouse-card:hover { background: var(--smp-surface-raised); }
    .warehouse-card.inactive { opacity: .55; }
    .warehouse-card.audit { border-color: var(--smp-warning); }
    .wh-info { display: grid; gap: 2px; min-width: 0; }
    .wh-info strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wh-info span { font-size: .78rem; color: var(--smp-muted); }
    .wh-qty { font-size: 1rem; font-weight: 700; white-space: nowrap; }
    .movement-row { display: grid; grid-template-columns: auto minmax(130px,1fr) minmax(120px,.8fr) 90px minmax(110px,.6fr) minmax(120px,.7fr) auto; gap: var(--smp-space-3); align-items: center; padding: var(--smp-space-3); border: 1px solid var(--smp-border); border-radius: 16px; background: var(--smp-surface-soft); }
    .movement-row.head { background: var(--smp-surface); font-size: .78rem; color: var(--smp-muted); border-color: transparent; }
    .movement-row.head span { padding: 0; }
    :host-context(html.rtl) .movement-row { direction: rtl; }
    .product-link { color: var(--smp-primary); text-decoration: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .product-link:hover { text-decoration: underline; }
    .location-cell { font-size: .85rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .qty-cell { white-space: nowrap; text-align: right; }
    .qty-cell small { font-weight: 400; color: var(--smp-muted); }
    .date-cell { font-size: .8rem; color: var(--smp-muted); }
    .ref-cell { font-size: .8rem; color: var(--smp-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chain-link { display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; color: var(--smp-primary); background: var(--smp-primary-soft); transition: background .15s; }
    .chain-link:hover { background: var(--smp-primary); color: white; }
    .tone-in { color: var(--smp-success); background: var(--smp-success-soft); padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 600; white-space: nowrap; }
    .tone-out { color: var(--smp-danger); background: var(--smp-danger-soft); padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 600; white-space: nowrap; }
    .tone-transfer { color: var(--smp-warning); background: var(--smp-warning-soft); padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 600; white-space: nowrap; }
    .loc-icon-sm { width: 32px; height: 32px; border-radius: 10px; object-fit: cover; background: var(--smp-surface); }
    .pager { display: flex; align-items: center; justify-content: center; gap: var(--smp-space-3); padding: var(--smp-space-3); }
    .btn-sm { padding: 6px 14px; font-size: .8rem; }
    .page-label { color: var(--smp-muted); }
    .filter-chip { margin: 6px 0 0; padding: 4px 12px; border: 1px solid var(--smp-primary-soft); background: var(--smp-primary-soft); color: var(--smp-primary); border-radius: 999px; font-size: .78rem; font-weight: 700; cursor: pointer; }
    .filter-chip:hover { background: var(--smp-primary); color: white; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: var(--smp-space-4); }
    .panel-head h3 { margin: 4px 0 0; font-size: 1rem; }
    .panel-head-right { display: flex; align-items: center; gap: 12px; }
    .analytics-section { border: 1px solid var(--smp-border); border-radius: 16px; padding: 0; background: var(--smp-surface); }
    .analytics-section summary { padding: var(--smp-space-4); cursor: pointer; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); gap: var(--smp-space-4); padding: var(--smp-space-4); }
    .kpi-panel { border: 1px solid var(--smp-border); border-radius: 14px; background: var(--smp-surface-soft); padding: var(--smp-space-4); }
    .kpi-panel .panel-head { padding: 0 0 12px; }
    .kpi-panel .panel-head h4 { margin: 0; font-size: .95rem; }
    .kpi-list { display: grid; gap: 6px; }
    .kpi-row { display: grid; grid-template-columns: 1fr auto auto; gap: 12px; align-items: center; padding: 10px 14px; border: 1px solid var(--smp-border); border-radius: 12px; background: var(--smp-surface-soft); }
    .kpi-main { display: grid; gap: 2px; min-width: 0; }
    .kpi-main strong { font-size: .9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .kpi-main span { font-size: .75rem; color: var(--smp-muted); }
    .kpi-metric { font-weight: 700; font-size: .95rem; white-space: nowrap; text-align: right; min-width: 60px; }
    .kpi-badge { font-size: .75rem; font-weight: 600; padding: 3px 10px; border-radius: 99px; white-space: nowrap; }
    .kpi-badge.high { background: #dcfce7; color: #16a34a; }
    .kpi-badge.medium { background: #fef9c3; color: #ca8a04; }
    .kpi-badge.low { background: #fee2e2; color: #dc2626; }
    .kpi-unavailable { font-size: .82rem; color: var(--smp-muted); font-style: italic; padding: 3px 8px; }
    .kpi-summary { display: flex; justify-content: space-between; align-items: center; padding: 0 4px 8px; font-size: .9rem; }
    .kpi-summary strong { font-size: 1.1rem; }
    .abc-strip { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
    .abc-class { display: grid; gap: 2px; text-align: center; padding: 12px; border-radius: 12px; background: var(--smp-surface-soft); }
    .abc-class strong { font-size: 1.4rem; }
    .abc-class small { font-size: .7rem; color: var(--smp-muted); }
    .abc-class span:last-child { font-weight: 600; }
    .abc-badge { display: inline-block; width: 28px; height: 28px; line-height: 28px; border-radius: 50%; font-weight: 700; font-size: .85rem; margin: 0 auto; }
    .abc-badge.a { background: #dcfce7; color: #16a34a; }
    .abc-badge.b { background: #fef9c3; color: #ca8a04; }
    .abc-badge.c { background: #fee2e2; color: #dc2626; }
    .reco-strip { display: flex; flex-wrap: wrap; gap: 6px; }
    .reco-chip { font-size: .75rem; font-weight: 600; padding: 3px 10px; border-radius: 99px; white-space: nowrap; }
    .reco-chip.reorder { background: #dcfce7; color: #16a34a; }
    .reco-chip.liquidate { background: #fee2e2; color: #dc2626; }
    .reco-chip.discontinue { background: #fecaca; color: #991b1b; }
    .reco-chip.promote { background: #fef9c3; color: #ca8a04; }
    .reco-chip.monitor { background: #e0e7ff; color: #4338ca; }
    .reco-chip.star { background: #f3e8ff; color: #7c3aed; }
  `],
})
export class CausalTimelinePage implements OnInit {
  readonly trackByIndex = (i: number) => i;

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  readonly projection = inject(CausalProjectionService);
  readonly session = inject(AuthSessionService);
  readonly currencySvc = inject(CurrencyService);
  private readonly translate = inject(TranslateService);
  readonly formatter = inject(UiFormatterService);

  readonly warehouses = signal<CausalWarehouseSummary[]>([]);
  readonly movements = signal<PagedResponse<MovementProjection>>(EMPTY_PAGE as PagedResponse<MovementProjection>);
  readonly analytics = signal<import('../causal.model').CausalAnalytics | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly analyticsOpen = signal(true);
  readonly productFilter = signal<string>('');

  readonly Math = Math;

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.detectChanges());
  }

  ngOnInit(): void {
    const pid = this.route.snapshot.queryParamMap.get('productId') || '';
    this.productFilter.set(pid);
    this.load();
  }

  onToggleAnalytics(event: Event): void {
    this.analyticsOpen.set((event.target as HTMLDetailsElement).open);
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.projection.getWarehouseSummary().pipe(
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load warehouses'));
        return of([]);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((wh) => this.warehouses.set(wh));
    this.loadMovements(0);
    this.projection.getAnalytics().pipe(
      catchError(() => of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((a) => this.analytics.set(a));
  }

  loadMovements(page: number): void {
    if (page < 0) return;
    const productId = this.productFilter() || undefined;
    this.projection.getTimeline({ page, size: 10, productId }).pipe(
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load timeline'));
        this.loading.set(false);
        return of(EMPTY_PAGE as PagedResponse<MovementProjection>);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((m) => {
      this.movements.set(m);
      this.loading.set(false);
    });
  }

  clearProductFilter(): void {
    this.productFilter.set('');
    this.loadMovements(0);
  }

  totalProducts(): string {
    return this.warehouses().reduce((s, w) => s + w.productCount, 0).toLocaleString();
  }

  movementTone(direction: string): string {
    return `tone-${direction.toLowerCase()}`;
  }

  rotationLevelLabel(level: 'HIGH' | 'MEDIUM' | 'LOW'): string {
    switch (level) {
      case 'HIGH': return this.translate.instant('causal.timeline.rotation_high');
      case 'MEDIUM': return this.translate.instant('causal.timeline.rotation_medium');
      case 'LOW': return this.translate.instant('causal.timeline.rotation_low');
    }
  }

  deadStockValue(): string {
    const total = (this.analytics()?.deadStock ?? []).reduce((s, item) => s + item.stockValueTtc, 0);
    return total.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  warehouseDisplayName(wh: CausalWarehouseSummary): string {
    const key = locationNameKey(wh.type);
    if (key) return this.translate.instant(key);
    return wh.label || wh.code;
  }

  warehouseTypeHint(wh: CausalWarehouseSummary): string {
    const type = (wh.type ?? '').toUpperCase();
    const code = wh.code ? ` - ${wh.code}` : '';
    if (type === 'STORE') return `${this.translate.instant('causal.timeline.wh_type_shop')}${code}`;
    if (type === 'CUSTOM') return `${this.translate.instant('causal.timeline.wh_type_home')}${code}`;
    return `${type}${code}`;
  }

  protected readonly locationTypeIcon = locationTypeIcon;
}
