import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { DefaultLocationService } from '../../../core/services/default-location.service';
import { LocationTreeNode } from '../models/location.model';
import { StockLocationSummary, locationNameKey, locationTypeIcon } from '../models/stock.model';
import { LocationStore } from '../stores/location.store';
import { resolveLocationPath } from '../utils/location-path';

@Component({
  selector: 'app-stock-location-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, EmptyStateComponent, ErrorStateComponent, PageHeaderComponent, SkeletonListComponent, SmpButtonComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'stock.location_config.list_pill' | translate"
      [title]="'stock.location_config.list_title' | translate"
      [description]="'stock.location_config.page_desc_list' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/dashboard">{{ 'stock.location_config.back_stock' | translate }}</a>
    </app-page-header>

    <app-skeleton-list *ngIf="locationStore.loading()" [rows]="5" />

    <section class="locations-list-page" *ngIf="!locationStore.loading()">
      <article class="smp-card locations-list-card">
        <div class="list-toolbar">
          <p class="stock-scope-note" role="note">
            <span class="scope-icon" aria-hidden="true">i</span>
            <span>{{ 'stock.location_config.stock_scope_hint' | translate }}</span>
          </p>
          <div class="head-actions">
            <a class="smp-action-primary" routerLink="/app/stock/locations/new">{{ 'stock.location_config.new_btn' | translate }}</a>
            <button smpButton variant="secondary" type="button" (click)="load()">{{ 'stock.location_config.refresh' | translate }}</button>
          </div>
        </div>

        <p class="success" *ngIf="success()">{{ success() }}</p>

        <div class="default-location-state missing" *ngIf="defaultLocation.status() === 'not-configured'" role="status">
          <div>
            <strong>{{ 'stock.location_config.default_location_missing_title' | translate }}</strong>
            <p>{{ 'stock.location_config.default_location_missing_desc' | translate }}</p>
          </div>
        </div>
        <div class="default-location-state error" *ngIf="defaultLocation.status() === 'error'" role="alert">
          <div>
            <strong>{{ 'stock.location_config.default_location_error_title' | translate }}</strong>
            <p>{{ 'stock.location_config.default_location_error_desc' | translate }}</p>
          </div>
          <button smpButton variant="secondary" type="button" (click)="defaultLocation.load()">{{ 'common.retry' | translate }}</button>
        </div>

        <app-error-state *ngIf="locationStore.error() as loadError" [title]="'common.error' | translate" [description]="loadError" [retryLabel]="'common.retry' | translate" (retry)="load()" />
        @if (!locationStore.error() && treeRoots().length) {
          <div class="location-tree">
            @for (root of treeRoots(); track root.code) {
              <ng-container *ngTemplateOutlet="locBranch; context: { $implicit: root, level: 0 }"></ng-container>
            }
          </div>
        } @else if (!locationStore.error()) {
          <app-empty-state icon="LOC" [title]="'stock.location_config.empty_title' | translate" [description]="'stock.location_config.empty_desc' | translate" />
          <div class="empty-cta">
            <a class="smp-action-primary" routerLink="/app/stock/locations/new">{{ 'stock.location_config.new_btn' | translate }}</a>
          </div>
        }
      </article>
    </section>

    <ng-template #locBranch let-node let-level="level">
      <div class="loc-row" [class.child]="level > 0" [class.root]="level === 0" [style.--lvl]="level" [attr.data-kind]="node.kind || 'UNKNOWN'" [ngClass]="rowTone(node)">
        <a class="loc-main" [routerLink]="['/app/stock/locations', node.code]">
          <img [src]="locationTypeIcon(node.type)" class="type-icon-sm" alt="" />
          <span class="loc-name">
            <span class="loc-label">{{ displayLabel(node) }}</span>
            <span class="loc-meta">
              <span class="loc-path" *ngIf="locationPathDisplay(node.code)">{{ locationPathDisplay(node.code) }}</span>
              <span class="tier-chip" [attr.data-kind]="node.kind || 'UNKNOWN'">{{ tierLabel(node) }}</span>
              <span class="type-chip">{{ typeLabel(node.type) }}</span>
              <span class="status-chip" [class.on]="node.active">{{ (node.active ? 'stock.location_config.status_active' : 'stock.location_config.status_inactive') | translate }}</span>
              <span class="system-chip" *ngIf="node.type === 'STORE' || node.type === 'HOME'">{{ 'stock.location_config.system_badge' | translate }}</span>
            </span>
          </span>
        </a>
        <div class="loc-stock" *ngIf="nodeQty(node) as qty">
          <span class="loc-stock-label">{{ 'stock.location_config.stock_own_label' | translate }}</span>
          <strong class="loc-stock-value">{{ qty }}</strong>
        </div>
        <details class="loc-actions">
          <summary [attr.aria-label]="'stock.location_config.actions_aria' | translate:{label: displayLabel(node)}"><span aria-hidden="true">•••</span></summary>
          <div class="loc-action-menu">
            <a [routerLink]="['/app/stock/locations', node.code]">{{ 'stock.location_config.view_btn' | translate }}</a>
            <a [routerLink]="['/app/stock/locations', node.code, 'config']">{{ 'stock.location_config.edit_btn' | translate }}</a>
          </div>
        </details>
      </div>
      @if (node.children.length) {
        @for (child of node.children; track child.code) {
          <ng-container *ngTemplateOutlet="locBranch; context: { $implicit: child, level: level + 1 }"></ng-container>
        }
      }
    </ng-template>
  `,
  styles: [`
    :host { display:block; width:100%; }
    .locations-list-page { display:grid; grid-template-columns:minmax(0,1fr); gap:var(--smp-space-4); align-items:start; }
    .smp-card { padding:var(--smp-space-5); border-radius:8px; }
    .list-toolbar { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:var(--smp-space-3); margin-bottom:14px; }
    p { margin:0; color:var(--smp-muted); line-height:1.55; }
    .head-actions { display:flex; flex-wrap:wrap; gap:8px; justify-content:flex-end; }
    .stock-scope-note { display:flex; align-items:flex-start; gap:9px; padding:9px 12px; border-inline-start:3px solid var(--smp-primary); border-radius:8px; background:var(--smp-primary-soft); font-size:.82rem; }
    .scope-icon { flex:0 0 18px; width:18px; height:18px; display:grid; place-items:center; border-radius:50%; color:var(--smp-primary); background:var(--smp-surface); font-size:.76rem; font-weight:900; }
    .smp-action-primary { display:inline-flex; align-items:center; gap:7px; border-radius:8px; padding:11px 16px; background:var(--smp-primary,#1D4ED8); color:#fff; border:1px solid var(--smp-primary,#1D4ED8); font-weight:800; font-size:.88rem; text-decoration:none; cursor:pointer; transition:background .15s ease,border-color .15s ease,box-shadow .15s ease; }
    .smp-action-primary::before { content:'+'; font-size:1.05rem; line-height:1; }
    .smp-action-primary:hover { filter:brightness(1.1); box-shadow:var(--smp-shadow-soft); }
    .empty-cta { display:flex; justify-content:center; padding-top:14px; }
    .location-tree { display:grid; gap:8px; }
    .loc-row { position:relative; display:grid; grid-template-columns:minmax(0,1fr) minmax(116px,auto) auto; grid-template-areas:'main stock actions'; gap:var(--smp-space-3); align-items:center; min-width:0; border:1px solid var(--smp-border); border-radius:12px; padding:10px 12px; background:var(--smp-surface-soft); transition:border-color .15s ease,background .15s ease,box-shadow .15s ease; }
    .loc-row.child { margin-inline-start:calc(var(--lvl, 0) * var(--tree-indent, 26px)); }
    .loc-row.child::before { content:''; position:absolute; top:-9px; bottom:50%; inset-inline-start:calc(var(--lvl, 0) * var(--tree-indent, 26px) - 15px); width:1px; background:var(--smp-border); }
    .loc-row:hover { border-color:var(--smp-primary); box-shadow:var(--smp-shadow-soft); }
    .loc-row.root { background:var(--smp-surface); border-inline-start:4px solid var(--smp-primary); box-shadow:var(--smp-shadow-soft); }
    .loc-row[data-kind="DEPARTMENT"] { border-inline-start:3px solid var(--smp-success); }
    .loc-row[data-kind="STORAGE_AREA"] { border-inline-start:3px solid var(--smp-violet); }
    .loc-row.root .loc-label { font-size:1rem; }
    .loc-main { grid-area:main; display:grid; grid-template-columns:auto minmax(0,1fr); gap:10px; align-items:center; min-width:0; color:inherit; text-decoration:none; }
    .loc-name { display:grid; gap:3px; min-width:0; }
    .loc-label { font-weight:800; letter-spacing:0; overflow-wrap:anywhere; }
    .loc-meta { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
    .loc-path { font-size:.72rem; color:var(--smp-muted); }
    .tier-chip, .type-chip, .status-chip, .system-chip { display:inline-flex; align-items:center; min-height:22px; padding:3px 8px; font-size:.68rem; font-weight:800; border-radius:999px; white-space:nowrap; }
    .tier-chip { color:var(--smp-primary); background:var(--smp-primary-soft); }
    .tier-chip[data-kind="DEPARTMENT"] { color:var(--smp-success); background:var(--smp-success-soft); }
    .tier-chip[data-kind="STORAGE_AREA"] { color:var(--smp-violet); background:var(--smp-violet-soft); }
    .type-chip { color:var(--smp-muted); background:var(--smp-surface); border:1px solid var(--smp-border); }
    .status-chip { color:var(--smp-danger); background:var(--smp-danger-soft); }
    .status-chip.on { color:var(--smp-success); background:var(--smp-success-soft); }
    .system-chip { color:#fff; background:var(--smp-primary); text-transform:uppercase; letter-spacing:.04em; }
    .type-icon-sm { width:22px; height:22px; object-fit:contain; }
    .loc-stock { grid-area:stock; display:grid; justify-items:end; gap:2px; min-width:116px; max-width:220px; padding:6px 10px; border:1px solid var(--smp-border); border-radius:9px; background:var(--smp-surface); }
    .loc-stock-label { color:var(--smp-muted); font-size:.64rem; font-weight:800; line-height:1.2; text-align:end; }
    .loc-stock-value { color:var(--smp-primary); font-size:.82rem; line-height:1.35; font-variant-numeric:tabular-nums; text-align:end; overflow-wrap:anywhere; }
    .loc-row[data-kind="DEPARTMENT"] .loc-stock-value { color:var(--smp-success); }
    .loc-row[data-kind="STORAGE_AREA"] .loc-stock-value { color:var(--smp-violet); }
    .loc-row.inactive .loc-label { color:var(--smp-muted); }
    .loc-actions { grid-area:actions; position:relative; justify-self:end; }
    .loc-actions summary { list-style:none; display:grid; place-items:center; width:38px; height:38px; border:1px solid var(--smp-border); border-radius:9px; background:var(--smp-surface); color:var(--smp-text); cursor:pointer; font-size:.8rem; font-weight:900; letter-spacing:.08em; }
    .loc-actions summary::-webkit-details-marker { display:none; }
    .loc-actions summary:hover, .loc-actions[open] summary { border-color:var(--smp-primary); background:var(--smp-primary-soft); color:var(--smp-primary); }
    .loc-action-menu { position:absolute; z-index:5; inset-block-start:calc(100% + 5px); inset-inline-end:0; display:grid; min-width:148px; padding:5px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface); box-shadow:var(--smp-shadow-soft); }
    .loc-action-menu a { display:flex; align-items:center; min-height:40px; padding:8px 10px; border-radius:7px; color:var(--smp-text); font-size:.8rem; font-weight:700; text-decoration:none; }
    .loc-action-menu a:hover { color:var(--smp-primary); background:var(--smp-primary-soft); }
    .loc-row:focus-within { border-color:var(--smp-primary); box-shadow:0 0 0 2px var(--smp-primary-soft); }
    .success { color:var(--smp-success); font-weight:900; margin:0 0 12px; }
    .default-location-state { display:flex; align-items:center; justify-content:space-between; gap:12px; margin:0 0 12px; padding:12px 14px; border:1px solid var(--smp-warning); border-radius:8px; background:var(--smp-warning-soft); color:var(--smp-text); }
    .default-location-state.error { border-color:var(--smp-danger); background:var(--smp-danger-soft); }
    .default-location-state strong { display:block; font-size:.86rem; }
    .default-location-state p { margin:3px 0 0; font-size:.8rem; }
    @media(max-width:760px) {
      .list-toolbar { grid-template-columns:minmax(0,1fr); }
      .head-actions { justify-content:flex-start; }
    }
    @media(max-width:640px) {
      :host { --tree-indent: 14px; }
      .loc-row { grid-template-columns:minmax(0,1fr) minmax(100px,auto); grid-template-areas:'main stock' 'main actions'; align-items:start; gap:8px; padding:10px; }
      .loc-main { align-self:stretch; }
      .loc-stock { min-width:100px; max-width:150px; justify-self:end; }
      .loc-actions { justify-self:end; }
      .loc-path { overflow-wrap:anywhere; }
      .loc-label { white-space:normal; }
    }
    :focus-visible { outline:2px solid var(--smp-primary); outline-offset:2px; border-radius:4px; }
  `],
})
export class StockLocationListPage implements OnInit {
  readonly locationStore = inject(LocationStore);
  readonly defaultLocation = inject(DefaultLocationService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  readonly success = signal<string | null>(null);
  protected readonly locationTypeIcon = locationTypeIcon;
  readonly treeRoots = computed(() => this.locationStore.tree());
  readonly metaByCode = computed(() => {
    const map = new Map<string, StockLocationSummary>();
    for (const location of this.locationStore.activeLocations()) {
      map.set((location.code || '').trim().toUpperCase(), location);
    }
    return map;
  });

  ngOnInit(): void {
    const routerWithNavigation = this.router as Router & {
      getCurrentNavigation?: () => { extras?: { state?: { locationCreatedMessage?: string } } } | null;
    };
    const navigationState = routerWithNavigation.getCurrentNavigation?.()?.extras?.state;
    const state = history.state as { locationCreatedMessage?: string } | null;
    const message = navigationState?.['locationCreatedMessage'] ?? state?.locationCreatedMessage;
    if (message) this.success.set(message);
    this.load();
  }

  load(): void {
    this.locationStore.loadActive();
    this.locationStore.loadTree();
  }

  typeLabel(type?: string): string {
    const key = locationNameKey(type);
    return key ? this.translate.instant(key) : '';
  }

  tierLabel(node: LocationTreeNode): string {
    if (node.kind === 'ROOT' || node.type === 'STORE') {
      return node.type === 'STORE' ? this.translate.instant('stock.location_config.tier_site') : this.typeLabel(node.type);
    }
    if (node.kind === 'DEPARTMENT') return this.translate.instant('stock.location_config.tier_zone');
    if (node.kind === 'STORAGE_AREA') return this.translate.instant('stock.location_config.tier_storage_area');
    return this.typeLabel(node.type);
  }

  locationDisplayName(location: StockLocationSummary | null | undefined): string {
    if (!location) return '';
    if (location.label?.trim()) return location.label;
    const key = locationNameKey(location.type);
    return key ? this.translate.instant(key) : this.translate.instant('stock.location_config.location_unknown_label');
  }

  displayLabel(node: LocationTreeNode): string {
    if (node.label?.trim()) return node.label;
    const key = locationNameKey(node.type);
    return key ? this.translate.instant(key) : this.translate.instant('stock.location_config.location_unknown_label');
  }

  locationPathDisplay(code: string): string {
    const path = resolveLocationPath(code, this.locationStore.activeLocations());
    if (path.length <= 1) return '';
    return path.map((location) => this.locationDisplayName(location as StockLocationSummary)).join(' / ');
  }

  nodeQty(node: LocationTreeNode): string | null {
    const meta = this.metaByCode().get((node.code || '').trim().toUpperCase());
    const quantity = meta?.quantitySummary ?? meta?.totalQuantity;
    return quantity != null ? String(quantity) : null;
  }

  rowTone(node: LocationTreeNode): string {
    if (!node.active) return 'inactive';
    const meta = this.metaByCode().get((node.code || '').trim().toUpperCase());
    if (meta && !meta.configured) return 'audit';
    return 'active';
  }
}
