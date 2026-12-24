import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { movementTone, invoiceRoute } from '../../stock/utils/stock-utils';
import { StockInfoStore } from '../stores/stock-info.store';
import { StockMovement, locationTypeIcon } from '../../stock/models/stock.model';
import { StockProduct } from '../models/stock-info.model';

import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { UiFormatterService } from '../../../core/services/ui-formatter.service';

@Component({
  selector: 'app-stock-info-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, SmpEnumPipe],
  template: `
    <app-page-header
      [eyebrow]="(isAdmin() ? 'stockInfo.page.eyebrow_admin' : 'stockInfo.page.eyebrow_agent') | translate"
      [title]="'stockInfo.page.title' | translate"
      [description]="'stockInfo.page.description' | translate"
    >
      <a class="smp-action-primary" routerLink="/app/stock/dashboard">{{ 'stockInfo.page.back_stock' | translate }}</a>
    </app-page-header>

    <div class="smp-card" *ngIf="store.error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="store.error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <section class="kpi-row" *ngIf="kpiList() as items">
      <article class="kpi-card" *ngFor="let kpi of items; trackBy: trackByIndex" [style.--kpi-color]="kpi.borderColor">
        <div class="kpi-top">
          <span>{{ kpi.label }}</span>
          <img [src]="kpi.icon" class="kpi-icon" alt="" />
        </div>
        <strong>{{ kpi.value }}</strong>
        <p>{{ kpi.hint }}</p>
      </article>
    </section>

    <section class="workspace">
      <article class="smp-card locations-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'stockInfo.locations.pill' | translate }}</span>
            <h3>{{ 'stockInfo.locations.title' | translate }}</h3>
            <p>{{ 'stockInfo.locations.desc' | translate }}</p>
          </div>
          <button class="smp-action-secondary" type="button" (click)="load()">{{ 'stockInfo.locations.refresh' | translate }}</button>
        </div>

        <app-skeleton-list *ngIf="store.loadingLocations()" [rows]="3" />

        <div class="location-hierarchy" *ngIf="!store.loadingLocations() && store.locations().length; else emptyLocations">
          <div class="hierarchy-group">
            <div class="hierarchy-head">
              <img src="assets/files/magasin.svg" class="hierarchy-icon" alt="" aria-hidden="true" />
              <strong>{{ 'stockInfo.locations.main_shop' | translate }}</strong>
              <span class="hierarchy-count">{{ shopLocations().length }}</span>
            </div>
            <a *ngFor="let loc of shopLocations(); trackBy: trackByIndex" class="hierarchy-item" [routerLink]="['/app/stock/locations', loc.code]">
              <img [src]="locationTypeIcon(loc.type)" class="loc-icon-sm" alt="" />
              <div>
                <strong>{{ loc.label || loc.code }}</strong>
                <span>{{ loc.code }} — {{ loc.productCount }} {{ 'stockInfo.locations.products_suffix' | translate }}</span>
              </div>
              <b>{{ loc.quantitySummary || (loc.totalQuantity ?? 0) }}</b>
            </a>
          </div>

          <div class="hierarchy-group">
            <div class="hierarchy-head">
              <img src="assets/files/rayon.svg" class="hierarchy-icon" alt="" aria-hidden="true" />
              <strong>{{ 'stockInfo.locations.sections' | translate }}</strong>
              <span class="hierarchy-count">{{ sectionLocations().length }}</span>
            </div>
            <a *ngFor="let loc of sectionLocations(); trackBy: trackByIndex" class="hierarchy-item" [routerLink]="['/app/stock/locations', loc.code]">
              <img [src]="locationTypeIcon(loc.type)" class="loc-icon-sm" alt="" />
              <div>
                <strong>{{ loc.label || loc.code }}</strong>
                <span>{{ loc.code }} — {{ loc.productCount }} {{ 'stockInfo.locations.products_suffix' | translate }}</span>
              </div>
              <b>{{ loc.quantitySummary || (loc.totalQuantity ?? 0) }}</b>
            </a>
          </div>

          <div class="hierarchy-group">
            <div class="hierarchy-head">
              <img src="assets/files/domicile.svg" class="hierarchy-icon" alt="" aria-hidden="true" />
              <strong>{{ 'stockInfo.locations.home_delivery' | translate }}</strong>
              <span class="hierarchy-count">{{ homeLocations().length }}</span>
            </div>
            <a *ngFor="let loc of homeLocations(); trackBy: trackByIndex" class="hierarchy-item" [routerLink]="['/app/stock/locations', loc.code]">
              <img src="assets/files/domicile.svg" class="loc-icon-sm" alt="" aria-hidden="true" />
              <div>
                <strong>{{ loc.label || loc.code }}</strong>
                <span>{{ loc.code }} — {{ loc.productCount }} {{ 'stockInfo.locations.products_suffix' | translate }}</span>
              </div>
              <b>{{ loc.quantitySummary || (loc.totalQuantity ?? 0) }}</b>
            </a>
          </div>
        </div>

        <ng-template #emptyLocations>
          <app-empty-state icon="LOC" [title]="'stockInfo.locations.empty_title' | translate" [description]="'stockInfo.locations.empty_desc' | translate" />
        </ng-template>
      </article>

      <article class="smp-card movements-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'stockInfo.movements.pill' | translate }}</span>
            <h3>{{ 'stockInfo.movements.title' | translate }}</h3>
          </div>
          <div class="panel-head-right">
            <small>{{ 'stockInfo.movements.count' | translate:{ shown: store.movements().content.length, total: store.movements().totalElements } }}</small>
            <button class="smp-action-secondary btn-sm" type="button" (click)="loadMovements(0)" [disabled]="store.loadingMovements()">{{ 'stockInfo.movements.refresh' | translate }}</button>
          </div>
        </div>

        <app-skeleton-list *ngIf="store.loadingMovements()" [rows]="5" />

        <div class="movement-grid" *ngIf="!store.loadingMovements() && store.movements().content.length; else emptyMovements">
          <div class="movement-row head">
            <span>{{ 'stockInfo.movements.col_type' | translate }}</span>
            <span>{{ 'stockInfo.movements.col_product' | translate }}</span>
            <span>{{ 'stockInfo.movements.col_location' | translate }}</span>
            <span>{{ 'stockInfo.movements.col_qty' | translate }}</span>
            <span>{{ 'stockInfo.movements.col_date' | translate }}</span>
            <span>{{ 'stockInfo.movements.col_ref' | translate }}</span>
          </div>
          <div class="movement-row" *ngFor="let movement of store.movements().content; trackBy: trackByIndex">
            <b [class]="movementTone(movement.type)">{{ movement.type | smpEnum:'movement' }}</b>
            <a [routerLink]="movement.produitId ? ['/app/products', movement.produitId] : ['/app/causal/timeline']" class="product-link">
              {{ movement.sku || ('stockInfo.movements.product_linked' | translate) }}
            </a>
            <span class="location-cell">{{ movementLocation(movement) }}</span>
            <strong class="qty-cell">{{ movement.quantite ?? 0 }} <small>{{ movement.unite || '' }}</small></strong>
            <span class="date-cell">{{ movement.createdAt | date: 'dd/MM/yy HH:mm' }}</span>
            <a *ngIf="movement.referenceId; else noRef" [routerLink]="invoiceRoute(movement)" class="ref-link">
              {{ movement.referenceNumber || movement.referenceId | slice:0:12 }}
            </a>
            <ng-template #noRef><span class="ref-none">{{ movement.referenceNumber || '—' }}</span></ng-template>
          </div>
        </div>

        <div class="pager" *ngIf="!store.loadingMovements() && store.movements().totalPages > 1">
          <small>{{ 'stockInfo.movements.page_label' | translate:{ page: store.movements().page + 1, total: maxPageLabel() } }}</small>
          <button class="smp-action-secondary btn-sm" type="button" [disabled]="!store.movements().hasPrevious" (click)="loadMovements(store.movements().page - 1)">{{ 'stockInfo.movements.prev' | translate }}</button>
          <button class="smp-action-secondary btn-sm" type="button" [disabled]="!store.movements().hasNext" (click)="loadMovements(store.movements().page + 1)">{{ 'stockInfo.movements.next' | translate }}</button>
        </div>

        <ng-template #emptyMovements>
          <app-empty-state icon="MVT" [title]="'stockInfo.movements.empty_title' | translate" [description]="'stockInfo.movements.empty_desc' | translate" />
        </ng-template>
      </article>

      <article class="smp-card analytics-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'stockInfo.analytics.pill' | translate }}</span>
            <h3>{{ 'stockInfo.analytics.title' | translate }}</h3>
            <p>{{ 'stockInfo.analytics.desc' | translate }}</p>
          </div>
          <button class="smp-action-secondary btn-sm" type="button" (click)="showAnalytics.set(!showAnalytics())">
            {{ (showAnalytics() ? 'stockInfo.analytics.hide' : 'stockInfo.analytics.show') | translate }}
          </button>
        </div>

        <ng-container *ngIf="showAnalytics()">
          <app-skeleton-list *ngIf="store.loadingProducts()" [rows]="3" />

          <div class="product-grid" *ngIf="!store.loadingProducts() && store.products().length; else emptyAnalytics">
            <div class="product-card" *ngFor="let product of store.products(); trackBy: trackByIndex">
              <div class="product-card-header">
                <img [src]="product.image || 'assets/smp_lite_icons/01_croissance.ico'" class="product-thumb" alt="" />
                <div class="product-meta">
                  <strong>{{ product.name }}</strong>
                  <small>{{ product.sku }} · {{ product.category }}</small>
                </div>
                <span class="status-badge" [class.active]="product.status === 'active'" [class.alert]="product.status === 'alert'" [class.rupture]="product.status === 'rupture'">{{ product.status }}</span>
              </div>

              <div class="charts-row">
                <!-- Gauge: stock level -->
                <div class="chart-box">
                  <small class="chart-label">{{ 'stockInfo.analytics.stock_gauge' | translate }}</small>
                  <svg viewBox="0 0 100 60" class="gauge-svg">
                    <path d="M5 50 A 40 40 0 0 1 95 50" fill="none" stroke="var(--smp-border)" stroke-width="6" stroke-linecap="round" />
                    <path d="M5 50 A 40 40 0 0 1 95 50" fill="none" stroke="var(--smp-primary)" stroke-width="6" stroke-linecap="round" [attr.stroke-dasharray]="gaugeDash(product.stockLevel / (product.threshold || 1) * 100)" />
                  </svg>
                </div>

                <!-- Donut: sales by channel -->
                <div class="chart-box">
                  <small class="chart-label">{{ 'stockInfo.analytics.donut_label' | translate }}</small>
                  <svg viewBox="0 0 80 80" class="donut-svg">
                    <circle cx="40" cy="40" r="32" fill="none" stroke="var(--smp-border)" stroke-width="6" />
                    <circle cx="40" cy="40" r="32" fill="none" stroke-width="6" stroke-linecap="round" *ngFor="let seg of donutSegments(product); trackBy: trackByIndex" [attr.stroke]="seg.color" [attr.stroke-dasharray]="seg.length" [attr.stroke-dashoffset]="seg.offset" transform="rotate(-90 40 40)" />
                  </svg>
                </div>

                <!-- Trend: monthly sales -->
                <div class="chart-box chart-box-wide">
                  <small class="chart-label">{{ 'stockInfo.analytics.trend_label' | translate }}</small>
                  <svg viewBox="0 0 200 50" class="trend-svg">
                    <path [attr.d]="trendArea(product.monthlySales)" fill="var(--smp-primary)" opacity=".15" />
                    <path [attr.d]="trendLine(product.monthlySales)" fill="none" stroke="var(--smp-primary)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                    <circle *ngFor="let pt of trendPoints(product.monthlySales); trackBy: trackByIndex" [attr.cx]="pt.cx" [attr.cy]="pt.cy" r="2.5" fill="var(--smp-primary)" stroke="#fff" stroke-width="1" />
                  </svg>
                </div>

                <!-- Bar: returns by reason -->
                <div class="chart-box" *ngIf="product.returnsByReason?.length">
                  <small class="chart-label">{{ 'stockInfo.analytics.returns_label' | translate }}</small>
                  <svg viewBox="0 0 200 90" class="bar-svg">
                    <rect *ngFor="let b of barData(product); trackBy: trackByIndex" [attr.x]="b.x" [attr.y]="b.y" [attr.height]="b.h" width="35" rx="4" fill="var(--smp-danger)" opacity=".7" />
                  </svg>
                </div>
              </div>

              <div class="product-stats">
                <span><small>{{ 'stockInfo.analytics.revenue_label' | translate }}</small> <b>{{ product.totalRevenue | number }}</b></span>
                <span><small>{{ 'stockInfo.analytics.quota_label' | translate }}</small> <b>{{ product.agentQuota }}%</b></span>
              </div>
            </div>
          </div>

          <ng-template #emptyAnalytics>
            <app-empty-state icon="CHART" [title]="'stockInfo.analytics.empty_title' | translate" [description]="'stockInfo.analytics.empty_desc' | translate" />
          </ng-template>
        </ng-container>
      </article>
    </section>
  `,
  styles: [`
    :host { display:block; padding-bottom:40px; }
    .kpi-row { display:grid; grid-template-columns:repeat(4,1fr); gap:14px; margin-bottom:18px; }
    .kpi-card { position:relative; padding:18px 18px 18px 22px; border:0.5px solid var(--smp-border); border-radius:12px; background:var(--smp-surface); display:grid; gap:6px; overflow:hidden; }
    .kpi-card::before { content:''; position:absolute; inset-block:0; inset-inline-start:0; width:4px; background:var(--kpi-color, var(--smp-primary)); border-start-end-radius:4px; border-end-end-radius:4px; }
    .kpi-top { display:flex; justify-content:space-between; align-items:flex-start; }
    .kpi-top span { color:var(--smp-muted); font-size:.82rem; font-weight:700; }
    .kpi-icon { width:36px; height:36px; object-fit:contain; flex-shrink:0; }
    .kpi-card strong { font-size:clamp(1.3rem,2vw,1.8rem); letter-spacing:-.04em; line-height:1.2; color:var(--smp-text); }
    .kpi-card p { margin:0; color:var(--smp-muted); font-size:var(--smp-text-sm); }
    .workspace { display:grid; gap:var(--smp-space-4); }
    .smp-card { padding:var(--smp-space-5); }
    .panel-head { display:flex; justify-content:space-between; align-items:start; gap:14px; margin-bottom:14px; }
    .panel-head-right { display:flex; align-items:center; gap:10px; }
    h3 { margin:10px 0 6px; letter-spacing:-.04em; font-size:var(--smp-text-xl); }
    p { margin:0; color:var(--smp-muted); line-height:1.55; }
    .location-hierarchy { display:grid; gap:14px; }
    .hierarchy-group { border:1px solid var(--smp-border); border-radius:16px; padding:14px; background:var(--smp-surface-soft); display:grid; gap:8px; }
    .hierarchy-head { display:flex; align-items:center; gap:10px; }
    .hierarchy-icon { width:28px; height:28px; object-fit:contain; }
    .hierarchy-count { margin-inline-start:auto; border-radius:999px; padding:2px 10px; background:var(--smp-primary-soft); color:var(--smp-primary); font-weight:800; font-size:.78rem; }
    .hierarchy-item { display:grid; grid-template-columns:auto 1fr auto; gap:var(--smp-space-3); align-items:center; border:1px solid var(--smp-border); border-radius:14px; padding:11px; background:var(--smp-surface); color:var(--smp-text); text-decoration:none; }
    .hierarchy-item:hover { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); }
    .hierarchy-item span { color:var(--smp-muted); font-size:.8rem; }
    .hierarchy-item b { border-radius:999px; padding:5px 9px; background:var(--smp-surface); color:var(--smp-primary); font-size:.85rem; }
    .loc-icon-sm { width:20px; height:20px; object-fit:contain; }
    .movement-grid { display:grid; gap:var(--smp-space-2); margin-top:10px; }
    .movement-row { display:grid; grid-template-columns:auto minmax(150px,1fr) minmax(140px,.9fr) 90px minmax(130px,.7fr) minmax(150px,.75fr); gap:var(--smp-space-3); align-items:center; padding:var(--smp-space-3); border:1px solid var(--smp-border); border-radius:16px; background:var(--smp-surface-soft); }
    :host-context(html.rtl) .movement-row { direction:rtl; }
    .product-link { color:var(--smp-text); font-weight:900; text-decoration:none; }
    .ref-link { color:var(--smp-primary); font-weight:900; text-decoration:none; font-size:.85rem; }
    .ref-none { color:var(--smp-muted); }
    .pager { display:flex; justify-content:flex-end; align-items:center; gap:10px; margin-top:12px; }
    .btn-sm { font-size:.8rem!important; padding:6px 14px!important; }
    .analytics-card { margin-top:var(--smp-space-4); }
    .product-grid { display:grid; gap:var(--smp-space-4); }
    .product-card { border:1px solid var(--smp-border); border-radius:16px; padding:var(--smp-space-4); background:var(--smp-surface-soft); display:grid; gap:14px; }
    .product-card-header { display:flex; align-items:center; gap:var(--smp-space-3); }
    .product-thumb { width:40px; height:40px; object-fit:cover; border-radius:8px; flex-shrink:0; }
    .product-meta { flex:1; }
    .product-meta strong { display:block; font-size:var(--smp-text-sm); }
    .product-meta small { color:var(--smp-muted); font-size:.78rem; }
    .status-badge { font-size:.7rem; font-weight:800; text-transform:uppercase; padding:2px 10px; border-radius:999px; }
    .status-badge.active { background:#E8F5E9; color:#2E7D32; }
    .status-badge.alert { background:#FFF3E0; color:#E65100; }
    .status-badge.rupture { background:#FFEBEE; color:#C62828; }
    .charts-row { display:grid; grid-template-columns:1fr 1fr 2fr 1fr; gap:var(--smp-space-3); align-items:start; }
    .chart-box { display:grid; gap:4px; }
    .chart-box-wide { grid-column:span 2; }
    .chart-label { color:var(--smp-muted); font-size:.72rem; font-weight:700; text-transform:uppercase; letter-spacing:.04em; }
    .gauge-svg, .donut-svg, .trend-svg, .bar-svg { width:100%; height:auto; }
    .product-stats { display:flex; gap:var(--smp-space-5); padding-top:8px; border-top:1px solid var(--smp-border); }
    .product-stats span small { display:block; color:var(--smp-muted); font-size:.72rem; }
    @media(max-width:1180px) { .kpi-row { grid-template-columns:repeat(2,1fr); } .movement-row { grid-template-columns:1fr 1fr; } .movement-row.head { display:none; } .charts-row { grid-template-columns:1fr 1fr; } .chart-box-wide { grid-column:span 1; } }
    @media(max-width:700px) { .kpi-row { grid-template-columns:1fr; } .charts-row { grid-template-columns:1fr; } .chart-box-wide { grid-column:span 1; } }
  `],
})
export class StockInfoPage implements OnInit {
  private readonly session = inject(AuthSessionService);
  readonly store = inject(StockInfoStore);
  private readonly translate = inject(TranslateService);
  private readonly formatter = inject(UiFormatterService);


  readonly trackByIndex = (i: number) => i;
  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');

  readonly showAnalytics = signal(false);

  readonly shopLocations = computed(() =>
    this.store.locations().filter(l => l.type === 'STORE'),
  );
  readonly sectionLocations = computed(() =>
    this.store.locations().filter(l => {
      const type = String(l.type || '').toUpperCase();
      return !type || (type !== 'STORE' && type !== 'CUSTOM');
    }),
  );
  readonly homeLocations = computed(() =>
    this.store.locations().filter(l => l.type === 'CUSTOM'),
  );

  readonly kpiList = computed(() => {
    const t = (key: string) => this.translate.instant(key);
    const totalProducts = this.store.locations().reduce((s, l) => s + (l.productCount || 0), 0);
    const totalQty = this.store.locations().reduce((s, l) => s + Number(l.totalQuantity ?? 0), 0);
    return [
      { label: t('stockInfo.kpi.products'), value: String(totalProducts), hint: t('stockInfo.kpi.products_hint'), icon: 'assets/smp_lite_icons/01_croissance.ico', borderColor: '#2E6FC4' },
      { label: t('stockInfo.kpi.quantity'), value: String(totalQty), hint: t('stockInfo.kpi.quantity_hint'), icon: 'assets/smp_lite_icons/02_stock.ico', borderColor: '#4BC760' },
      { label: t('stockInfo.kpi.locations'), value: String(this.store.locations().length), hint: t('stockInfo.kpi.locations_hint'), icon: 'assets/files/magasin.svg', borderColor: '#7C3AED' },
      { label: t('stockInfo.kpi.movements'), value: String(this.store.movements().totalElements), hint: t('stockInfo.kpi.movements_hint'), icon: 'assets/smp_lite_icons/03_marge.ico', borderColor: '#F9A825' },
    ];
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.store.loadLocations();
    this.loadMovements(0);
    this.store.loadProducts();
  }

  loadMovements(page: number): void {
    this.store.loadMovements(page);
  }

  maxPageLabel(): string {
    return String(Math.max(this.store.movements().totalPages, 1));
  }

  movementLocation(movement: StockMovement): string {
    const source = movement.localisationSource || '-';
    const destination = movement.localisationDestination || '-';
    if (source !== '-' && destination !== '-' && source !== destination) {
      return this.formatter.direction(source, destination);
    }
    return destination !== '-' ? destination : source;
  }

  // SVG chart helpers
  gaugeDash(percent: number): string {
    const r = 40;
    const circ = 2 * Math.PI * r;
    const filled = (percent / 100) * circ;
    return `${filled} ${circ - filled}`;
  }

  gaugeNeedleX(percent: number): number {
    const r = 36;
    const angle = (percent / 100) * 180 - 90;
    return 50 + r * Math.cos((angle * Math.PI) / 180);
  }

  gaugeNeedleY(percent: number): number {
    const r = 36;
    const angle = (percent / 100) * 180 - 90;
    return 50 + r * Math.sin((angle * Math.PI) / 180);
  }

  gaugeThresholdX(pct: number): number {
    const angle = (pct / 100) * 180 - 90;
    return 50 + 40 * Math.cos((angle * Math.PI) / 180);
  }

  gaugeThresholdY(pct: number): number {
    const angle = (pct / 100) * 180 - 90;
    return 50 + 40 * Math.sin((angle * Math.PI) / 180);
  }

  donutSegments(product: StockProduct): { offset: number; length: number; color: string }[] {
    const total = product.salesByChannel.reduce((s, c) => s + c.value, 0) || 1;
    const circ = 2 * Math.PI * 32;
    let cum = 0;
    return product.salesByChannel.map((ch) => {
      const len = (ch.value / total) * circ;
      const seg = { offset: -cum, length: len, color: ch.color };
      cum += len;
      return seg;
    });
  }

  trendLine(monthly: number[]): string {
    if (!monthly?.length) return '';
    const w = 200;
    const h = 50;
    const max = Math.max(...monthly, 1);
    const step = w / (monthly.length - 1 || 1);
    return monthly
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${i * step} ${h - (v / max) * h}`)
      .join(' ');
  }

  trendArea(monthly: number[]): string {
    if (!monthly?.length) return '';
    const w = 200;
    const h = 50;
    const max = Math.max(...monthly, 1);
    const step = w / (monthly.length - 1 || 1);
    let d = `M 0 ${h}`;
    monthly.forEach((v, i) => {
      d += ` L ${i * step} ${h - (v / max) * h}`;
    });
    d += ` L ${(monthly.length - 1) * step} ${h} Z`;
    return d;
  }

  trendPoints(monthly: number[]): { cx: number; cy: number }[] {
    if (!monthly?.length) return [];
    const w = 200;
    const h = 50;
    const max = Math.max(...monthly, 1);
    const step = w / (monthly.length - 1 || 1);
    return monthly.map((v, i) => ({
      cx: i * step,
      cy: h - (v / max) * h,
    }));
  }

  trendDotted(monthly: number[]): string {
    if (!monthly?.length) return '';
    const w = 200;
    const h = 50;
    const max = Math.max(...monthly, 1);
    const step = w / (monthly.length - 1 || 1);
    let d = '';
    monthly.forEach((v, i) => {
      if (i % 2 === 0) {
        d += `${i > 0 ? ' ' : 'M'}${i * step},${h - (v / max) * h}`;
      }
    });
    return d;
  }

  barData(product: StockProduct): { x: number; y: number; h: number; label: string; count: number }[] {
    const max = Math.max(...product.returnsByReason.map((r) => r.count), 1);
    const bw = 40;
    const gap = 10;
    const bh = 80;
    return product.returnsByReason.map((r, i) => ({
      x: i * (bw + gap),
      y: bh - (r.count / max) * bh,
      h: (r.count / max) * bh,
      label: r.label,
      count: r.count,
    }));
  }

  loadProducts(): void {
    this.store.loadProducts();
  }

  protected readonly movementTone = movementTone;
  protected readonly invoiceRoute = invoiceRoute;
  protected readonly locationTypeIcon = locationTypeIcon;
}
