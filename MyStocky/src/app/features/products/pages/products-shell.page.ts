import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ChangeDetectorRef, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { BusinessSearchToolbarComponent } from '../../../shared/business-search/business-search-toolbar.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { PriceDisplayComponent } from '../../../shared/ui/price-display.component';
import { ProductLocationStock, ProductSummary, toUiUnit, unitKey } from '../models/product.model';
import { ProductFacadeService } from '../services/product-facade.service';
import { ProductImageService } from '../services/product-image.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProductsStore } from '../stores/products.store';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { UiFormatterService } from '../../../core/services/ui-formatter.service';

@Component({
  selector: 'app-products-shell-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    BusinessSearchToolbarComponent,
    KpiCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonListComponent,
    PriceDisplayComponent,
    SmpEnumPipe,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [eyebrow]="productsEyebrow()"
      [title]="productsTitle()"
      [description]="productsDescription()"
    >
      <a *ngIf="isAdmin()" class="smp-action-secondary" routerLink="/app/products/categories">{{ 'products.shell.categories_btn' | translate }}</a>
      <a *ngIf="isAdmin()" class="smp-action-primary" routerLink="/app/products/create">{{ 'products.shell.new_product_btn' | translate }}</a>
      <a *ngIf="isAgent()" class="smp-action-primary" routerLink="/app/invoices/sale">{{ 'products.shell.quick_sale_btn' | translate }}</a>
    </app-page-header>

    <div class="smp-card" *ngIf="facade.error() as err">
      <app-error-state [title]="'error.default_title' | translate" [description]="err" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <section class="smp-grid-cols-3">
      <app-kpi-card [label]="'products.shell.kpi_products' | translate" [value]="productsCount()" [hint]="'products.shell.kpi_products_hint' | translate" [trend]="totalLabel()" tone="primary" />
      <app-kpi-card [label]="'products.shell.kpi_stock' | translate" [value]="stockTotal()" [hint]="'products.shell.kpi_stock_hint' | translate" trend="visible" tone="success" />
      <app-kpi-card [label]="selectedKpiLabel()" [value]="selected?.unit ?? ('products.shell.kpi_none' | translate)" [hint]="selectedHint()" [trend]="isAdmin() ? 'pricing' : 'vente/stock'" tone="violet" />
    </section>

    <section class="role-workflow smp-card smp-grid-auto-1fr-auto">
      <img [src]="userContext.rolePersona().icon" class="workflow-icon" alt="" />
      <div>
        <strong>{{ roleWorkflowTitle() }}</strong>
        <span>{{ roleWorkflowDescription() }}</span>
      </div>
      <a class="smp-action-secondary" *ngIf="isAgent()" routerLink="/app/invoices/sale">{{ 'products.shell.open_sale_btn' | translate }}</a>
      <a class="smp-action-secondary" *ngIf="isAdmin()" routerLink="/app/stock/dashboard">{{ 'products.shell.stock_audit_btn' | translate }}</a>
    </section>

    <section class="grid">
      <aside class="smp-card list">
        <!-- TOOLBAR & FILTERS -->
        <div class="list-toolbar">
          <app-business-search-toolbar
            [searchTerm]="searchTerm()"
            [totalElements]="facade.totalElements()"
            [totalPages]="facade.totalPages()"
            [page]="facade.page()"
            [pageSize]="facade.pageSize()"
            (searchChange)="onSearch($event)"
            (pageChange)="changePage($event)"
          />

          <!-- SCAN + FILTERS ROW -->
          <div class="filters-row">
            <div class="scan-line">
              <button type="button" (click)="scanOrSelect()">{{ 'products.shell.scan_btn' | translate }}</button>
              <small class="scan-feedback" [ngClass]="scanState()">{{ scanFeedback() }}</small>
            </div>
            <div class="filter-group">
              <select name="categoryFilter" [ngModel]="selectedCategory()" (ngModelChange)="onCategoryChange($event)">
                <option value="">{{ 'products.shell.categories_all' | translate }}</option>
                <option *ngFor="let category of productsStore.categories(); trackBy: trackByIndex" [value]="category.id || category.name">{{ category.name }}</option>
              </select>
            </div>
            <div class="status-pills">
              <button type="button" [class.active]="selectedStockStatus() === 'all'" (click)="onStockStatusChange('all')">{{ 'products.shell.status_all' | translate }}</button>
              <button type="button" [class.active]="selectedStockStatus() === 'instock'" (click)="onStockStatusChange('instock')">{{ 'products.shell.status_instock' | translate }}</button>
              <button type="button" [class.active]="selectedStockStatus() === 'low'" (click)="onStockStatusChange('low')">{{ 'products.shell.status_low' | translate }}</button>
              <button type="button" [class.active]="selectedStockStatus() === 'out'" (click)="onStockStatusChange('out')">{{ 'products.shell.status_out' | translate }}</button>
            </div>
            <button *ngIf="hasActiveFilters()" type="button" class="reset-filters-btn" (click)="clearSearch()">{{ 'products.shell.reset_filters' | translate }}</button>
          </div>
        </div>

        <!-- SCROLLABLE LISTING AREA -->
        <div class="list-scroll-area" role="listbox" [attr.aria-label]="'products.shell.product_list_label' | translate">
          <app-skeleton-list *ngIf="facade.loading()" [rows]="5" />

          <ng-container *ngIf="!facade.loading()">
            <button
              *ngFor="let product of facade.products(); trackBy: trackById"
              [attr.data-product]="product.reference || product.barcode || product.designation"
              type="button"
              role="option"
              [attr.aria-selected]="selected?.id === product.id"
              [class.active]="selected?.id === product.id"
              (click)="select(product)"
              (dblclick)="navigateToDetail(product)"
            >
              <div class="product-avatar">
                <div class="initials-fallback">{{ initials(product) }}</div>
                <img
                  *ngIf="productImage.thumbnail$(product, 96) | async as imageSrc"
                  [src]="imageSrc"
                  [alt]="product.designation"
                  (load)="onImgLoad($event)"
                  class="smooth-image"
                  loading="lazy"
                />
              </div>
              <div class="product-info">
                <strong>{{ product.designation }}</strong>
                <span class="meta">
                  <i *ngFor="let item of productMeta(product); trackBy: trackByIndex">{{ item }}</i>
                </span>
              </div>
              <div class="product-quick-facts">
                <span class="product-stock" [attr.aria-label]="'products.shell.stock_total' | translate:{ total: product.stockTotal ?? 0, unit: unitLabel(product.unit) }">
                  <b [class.low]="(product.stockTotal ?? 0) <= 0">{{ product.stockTotal ?? 0 }}</b>
                </span>
                <span class="product-price-label">{{ 'products.shell.pricing_sale' | translate }}</span>
                <app-price-display [value]="product.salePriceAmount" [showTaxBasis]="true" />
              </div>
            </button>
          </ng-container>

          <app-empty-state
            *ngIf="!facade.loading() && facade.products().length === 0"
            icon="PR"
            [title]="'products.shell.empty_title' | translate"
            [description]="'products.shell.empty_desc' | translate"
          />
        </div>
      </aside>

      <!-- DETAIL VIEW IN CONTEXT -->
      <section class="details">
        <div class="details-workspace" *ngIf="selected; else noSelection">
          <!-- HERO CARD -->
          <article class="smp-card hero">
            <div class="selected-visual">
              <div class="initials-fallback">{{ initials(selected) }}</div>
              <img
                *ngIf="productImage.thumbnail$(selected, 240) | async as imageSrc"
                [src]="imageSrc"
                [alt]="selected.designation"
                (load)="onImgLoad($event)"
                class="smooth-image"
                loading="lazy"
              />
            </div>
            <div class="hero-copy">
              <span class="smp-pill">{{ ('products.unit.' + toUiUnit(selected.unit ?? 'PIECE')) | translate }}</span>
              <h3>{{ selected.designation }}</h3>
              <p class="sku-category">{{ selected.reference || ('products.shell.no_ref' | translate) }} — {{ selected.category || ('products.shell.no_category' | translate) }}</p>
            </div>
            <div class="hero-actions">
              <span class="shortcut-hint">{{ 'products.shell.dblclick_hint' | translate }}</span>
            </div>
          </article>

          <!-- PRODUCT LIFECYCLE TRACKER -->
          <div class="smp-lifecycle-tracker" style="margin-bottom:8px">
            <div class="smp-lifecycle-step" [class.active]="lifecycle().created">
              <div class="smp-step-icon">✓</div>
              <span>{{ 'products.shell.lifecycle_created' | translate }}</span>
            </div>
            <div class="smp-lifecycle-line" [class.active]="lifecycle().provisioned"></div>
            <div class="smp-lifecycle-step" [class.active]="lifecycle().provisioned">
              <div class="smp-step-icon" *ngIf="lifecycle().provisioned">✓</div>
              <div class="smp-step-icon" *ngIf="!lifecycle().provisioned">➔</div>
              <span>{{ 'products.shell.lifecycle_provisioned' | translate }}</span>
            </div>
            <div class="smp-lifecycle-line" [class.active]="lifecycle().priced"></div>
            <div class="smp-lifecycle-step" [class.active]="lifecycle().priced">
              <div class="smp-step-icon" *ngIf="lifecycle().priced">✓</div>
              <div class="smp-step-icon" *ngIf="!lifecycle().priced">➔</div>
              <span>{{ 'products.shell.lifecycle_priced' | translate }}</span>
            </div>
            <div class="smp-lifecycle-line" [class.active]="lifecycle().sold"></div>
            <div class="smp-lifecycle-step" [class.active]="lifecycle().sold">
              <div class="smp-step-icon" *ngIf="lifecycle().sold">✓</div>
              <div class="smp-step-icon" *ngIf="!lifecycle().sold">➔</div>
              <span>{{ 'products.shell.lifecycle_sold' | translate }}</span>
            </div>
            <div class="smp-lifecycle-line" [class.active]="lifecycle().analyzed"></div>
            <div class="smp-lifecycle-step" [class.active]="lifecycle().analyzed">
              <div class="smp-step-icon" *ngIf="lifecycle().analyzed">✓</div>
              <div class="smp-step-icon" *ngIf="!lifecycle().analyzed">➔</div>
              <span>{{ 'products.shell.lifecycle_analyzed' | translate }}</span>
            </div>
          </div>

          <!-- SPECIALIZED WORKFLOW ACTIONS STRIP -->
          <div class="workspace-actions">
            <a class="smp-action-primary" [routerLink]="['/app/invoices/sale']" [queryParams]="{ productId: selected.id }">
              {{ 'products.shell.action_sell' | translate }}
            </a>
            <a class="smp-action-secondary" *ngIf="isAdmin()" [routerLink]="['/app/stock/transfers']" [queryParams]="{ productId: selected.id }">
              {{ 'products.shell.action_transfer' | translate }}
            </a>
            <a class="smp-action-secondary" *ngIf="isAdmin()" [routerLink]="['/app/products', selected.id, 'pricing']">
              {{ 'products.shell.action_pricing' | translate }}
            </a>
            <a class="smp-action-secondary" *ngIf="isAdmin()" [routerLink]="['/app/stock/entry']" [queryParams]="{ productId: selected.id, operation: 'init' }">
              {{ 'products.shell.action_init_stock' | translate }}
            </a>
            <a class="smp-action-secondary shadow-btn" [routerLink]="['/app/products', selected.id]">
              {{ 'products.shell.action_full_detail' | translate }}
            </a>
          </div>

          <!-- DETAILED SECTIONS GRID -->
          <div class="smp-grid-cols-2">
            <!-- GENERAL INFO CARD -->
            <section class="smp-card info-card">
              <div class="card-header">
                <h4>{{ 'products.shell.info_general' | translate }}</h4>
              </div>
              <div class="info-list">
                <div class="info-item"><span>{{ 'products.shell.info_product_name' | translate }}</span><strong>{{ selected.designation }}</strong></div>
                <div class="info-item"><span>{{ 'products.shell.info_sku' | translate }}</span><strong>{{ selected.reference || ('products.shell.no_ref' | translate) }}</strong></div>
                <div class="info-item"><span>{{ 'products.shell.info_barcode' | translate }}</span><strong>{{ selected.barcode || ('products.shell.no_ref' | translate) }}</strong></div>
                <div class="info-item"><span>{{ 'products.create.brand_label' | translate }}</span><strong>{{ productBrand(selected) || ('products.shell.no_ref' | translate) }}</strong></div>
                <div class="info-item"><span>{{ 'products.shell.info_category' | translate }}</span><strong>{{ selected.category || ('products.shell.no_category' | translate) }}</strong></div>
                <div class="info-item wide"><span>{{ 'products.shell.info_description' | translate }}</span><p>{{ selected.description || ('products.shell.no_description' | translate) }}</p></div>
              </div>
            </section>

            <!-- PRICING CARD -->
            <section class="smp-card info-card">
              <div class="card-header">
                <h4>{{ 'products.shell.info_pricing' | translate }}</h4>
              </div>
              <div class="info-list">
                <div class="info-item"><span>{{ 'products.shell.pricing_purchase' | translate }}</span><strong><app-price-display [value]="selected.purchasePriceAmount" [showTaxBasis]="true" /></strong><small *ngIf="selected.purchasePriceDisplayStatus === 'LEGACY_BASIS_UNKNOWN'">{{ 'products.detail.purchase_price_legacy_unavailable' | translate }}</small><small *ngIf="selected.purchasePriceDisplayStatus === 'TAX_CONFIGURATION_UNAVAILABLE'">{{ 'products.detail.purchase_price_tax_unavailable' | translate }}</small></div>
                <div class="info-item"><span>{{ 'products.shell.pricing_sale' | translate }}</span><strong><app-price-display [value]="selected.salePriceAmount" [showTaxBasis]="true" /></strong></div>
                <div class="info-item"><span>{{ 'products.shell.pricing_vat' | translate }}</span><strong>{{ selected.pricing?.tax?.vatEnabled ? (selected.pricing?.tax?.vatRate ?? 0) + '%' : ('products.shell.no_vat' | translate) }}</strong></div>
                <div class="info-item margin"><span>{{ 'products.shell.pricing_margin' | translate }}</span><strong>{{ selected.pricing?.marginRate ?? 0 | number: '1.0-1' }}%</strong></div>
                <div class="info-item"><span>{{ 'products.shell.pricing_currency' | translate }}</span><strong>{{ selected.pricing?.currency || '—' }}</strong></div>
              </div>
            </section>

            <!-- STOCK & LOCATIONS CARD -->
            <section class="smp-card info-card stock-card">
              <div class="card-header">
                <h4>{{ 'products.shell.stock_by_location' | translate }}</h4>
                <strong class="total-stock-pill" [class.low]="bestStockTotal <= 0">{{ 'products.shell.stock_total' | translate:{ total: bestStockTotal, unit: unitLabel(bestStockUnit) } }}</strong>
              </div>
              <ng-container *ngIf="stockByUnitKeys().length; else noLocations">
                <div class="unit-group" *ngFor="let unitKey of stockByUnitKeys(); trackBy: trackByIndex">
                  <h5 class="unit-heading">{{ unitLabel(unitKey) }}</h5>
                  <div class="location-list">
                    <div class="location-item" *ngFor="let loc of stockByUnitLocations(unitKey); trackBy: trackByIndex">
                      <div class="loc-details">
                        <span class="loc-dot"></span>
                        <strong>{{ loc.label }}</strong>
                        <small class="loc-code">{{ loc.code }}</small>
                      </div>
                      <b class="loc-qty">{{ loc.quantity }}</b>
                    </div>
                  </div>
                </div>
              </ng-container>
              <ng-template #noLocations>
                <div class="no-locations-fallback">
                  <p>{{ 'products.shell.no_stock_locations' | translate }}</p>
                  <small>{{ 'products.shell.no_stock_locations_hint' | translate }}</small>
                </div>
              </ng-template>
            </section>

            <!-- RECENT ACTIVITY CARD -->
            <section class="smp-card info-card activity-card">
              <div class="card-header">
                <h4>{{ 'products.shell.recent_activity' | translate }}</h4>
                <div class="loading-spinner-inline" *ngIf="productsStore.selectedMovementsLoading()">...</div>
              </div>

              <div class="activity-list" *ngIf="!productsStore.selectedMovementsLoading() && productsStore.selectedMovements().length; else noActivity">
                <div class="activity-item" *ngFor="let mov of productsStore.selectedMovements(); trackBy: trackByIndex">
                  <div class="act-badge" [class]="mov.type?.toLowerCase() || 'other'">
                    {{ mov.type | smpEnum:'movement' }}
                  </div>
                  <div class="act-info">
                    <strong>{{ mov.quantite }} {{ ('products.unit.' + toUiUnit(mov.unite ?? 'PIECE')) | translate }}</strong>
                    <span>{{ mov.localisationSource ? mov.localisationSource : ('products.shell.ext_source' | translate) }} ➔ {{ mov.localisationDestination ? mov.localisationDestination : ('products.shell.ext_dest' | translate) }}</span>
                    <small>{{ mov.createdAt | date: 'short' }} <i *ngIf="mov.referenceNumber">({{ 'products.shell.ref_prefix' | translate:{ ref: mov.referenceNumber } }})</i></small>
                  </div>
                </div>
              </div>
              <ng-template #noActivity>
                <div class="no-activity-fallback" *ngIf="!productsStore.selectedMovementsLoading()">
                  <p>{{ 'products.shell.no_activity' | translate }}</p>
                </div>
              </ng-template>
            </section>
          </div>
        </div>

        <ng-template #noSelection>
          <app-empty-state
            icon="SEL"
            [title]="'products.shell.no_selection_title' | translate"
            [description]="'products.shell.no_selection_desc' | translate"
          />
        </ng-template>
      </section>
    </section>
  `,
  styles: [
    `
      .role-workflow { padding:14px 16px; margin-bottom:16px; border-color:var(--smp-role-border,var(--smp-border)); background-image:var(--smp-role-gradient); }
      .role-workflow>.workflow-icon { width:42px; height:42px; object-fit:contain; }
      .role-workflow span { display:block; color:var(--smp-muted); margin-top:4px; line-height:1.35; }
      
      .grid { display:grid; grid-template-columns: 380px 1fr; gap:18px; height:calc(100dvh - 220px); min-height: 600px; align-items:stretch; }
      
      .list { padding:14px; display:flex; flex-direction:column; overflow:hidden; height:100%; border:1px solid var(--smp-border); border-radius:var(--smp-radius-lg); background:var(--smp-surface-raised); }
      .list-toolbar { display:flex; flex-direction:column; gap:10px; margin-bottom:12px; flex-shrink:0; }
      .counts-label { justify-self:end; color:var(--smp-muted); font-weight:850; font-size:var(--smp-text-sm); align-self: flex-end; }
      
      .search-box { display:grid; gap:var(--smp-space-2); padding:11px; border:1px solid var(--smp-border); border-radius:16px; background:var(--smp-surface-soft); }
      .search-box label { color:var(--smp-muted); font-weight:800; font-size:.82rem; }
      .search-line { display:grid; grid-template-columns:minmax(0,1fr) auto auto; gap:var(--smp-space-2); align-items:center }
      .search-box input { min-width:0; border:0; outline:0; background:transparent; color:var(--smp-text); font-weight:650; }
      .search-box button { border:1px solid var(--smp-border); border-radius:12px; padding:8px 10px; background:var(--smp-surface); color:var(--smp-text); font-weight:850; cursor:pointer }
      .search-box button:not(.ghost) { background:var(--smp-primary); border-color:var(--smp-primary); color:white }
      .scan-feedback { color:var(--smp-muted); font-weight:750; line-height:1.35 }
      .scan-feedback.found { color:var(--smp-success) }
      .scan-feedback.missing { color:var(--smp-warning) }
      
      .filters-row { display:flex; flex-direction:column; gap:var(--smp-space-2); background:var(--smp-surface-soft); padding:10px; border-radius:14px; border:1px solid var(--smp-border); }
      .filter-group select { width:100%; padding:8px 10px; border-radius:10px; border:1px solid var(--smp-border); background:var(--smp-surface); color:var(--smp-text); font-weight:600; outline:none; font-size:0.82rem; }
      .status-pills { display:grid; grid-template-columns:repeat(4,1fr); gap:var(--smp-space-1); }
      .status-pills button { padding:6px 2px; font-size:var(--smp-text-xs); font-weight:750; border-radius:8px; border:1px solid var(--smp-border); background:var(--smp-surface); color:var(--smp-muted); cursor:pointer; text-align:center; transition:all 0.2s; }
      .status-pills button.active { background:var(--smp-primary); border-color:var(--smp-primary); color:white; }
      .reset-filters-btn { width:100%; padding:6px 10px; font-size:var(--smp-text-xs); font-weight:750; border-radius:8px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); color:var(--smp-muted); cursor:pointer; transition:all 0.2s; }
      .reset-filters-btn:hover { background:var(--smp-danger-soft); border-color:var(--smp-danger); color:var(--smp-danger); }
      
      .list-scroll-area { flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:var(--smp-space-2); padding-inline-end:var(--smp-space-1); }
      .list-scroll-area>button { display:grid; grid-template-columns:auto minmax(0,1fr) minmax(86px,auto); gap:10px; align-items:center; text-align:start; border:1px solid var(--smp-border); background:var(--smp-surface-soft); color:var(--smp-text); border-radius:16px; padding:10px; cursor:pointer; }
      .list-scroll-area>button.active { border-color: var(--smp-primary); background:var(--smp-primary-soft); box-shadow:var(--smp-shadow-soft); }
      .list-scroll-area span { color: var(--smp-muted); display:block; margin-top:3px; font-size:.82rem; }
      .product-quick-facts{display:flex;flex-direction:column;align-items:flex-end;gap:2px;min-width:0;}
      .product-stock{margin:0!important;}
      .product-price-label{font-size:.875rem!important;line-height:1.2;}
      .product-quick-facts app-price-display{font-size:.875rem;color:var(--smp-text);}
      
      .meta { display:flex!important; flex-wrap:wrap; gap:5px; margin-top:6px!important }
      .meta i { font-style:normal; border:1px solid var(--smp-border); border-radius:999px; padding:3px 7px; background:var(--smp-surface); font-size:.875rem }
      
      .product-avatar, .selected-visual { position:relative; background:var(--smp-surface-soft); border:1px solid var(--smp-border); overflow:hidden; }
      .product-avatar { width:42px; height:42px; border-radius:12px; flex-shrink:0; }
      .selected-visual { width:80px; height:80px; border-radius:18px; flex-shrink:0; }
      .initials-fallback { position:absolute; inset:0; display:grid; place-items:center; color:var(--smp-primary); background:var(--smp-primary-soft); font-weight:900; z-index:1; }
      .smooth-image { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0; transition:opacity 0.25s ease-in-out; z-index:2; }
      .smooth-image.loaded { opacity: 1; }
      
      .list-scroll-area b { padding:7px 9px; border-radius:999px; background:var(--smp-success-soft); color:var(--smp-success); font-size:var(--smp-text-sm); }
      .list-scroll-area b.low { background:var(--smp-danger-soft); color:var(--smp-danger) }
      
      .list-pager { display:flex; justify-content:space-between; align-items:center; padding-top:10px; border-top:1px solid var(--smp-border); margin-top:10px; flex-shrink:0; }
      .list-pager span { text-align:center; margin:0; color:var(--smp-muted); font-weight:900 }
      .list-pager button { border:1px solid var(--smp-border); border-radius:12px; padding:8px 10px; background:var(--smp-surface); color:var(--smp-text); font-weight:900; cursor:pointer }
      .list-pager button:disabled { opacity:.5; cursor:not-allowed }
      
      .details { height:100%; overflow:hidden; }
      .details-workspace { display:flex; flex-direction:column; gap:var(--smp-space-4); height:100%; overflow-y:auto; padding-inline-end:var(--smp-space-1); }
      
      .hero { display:flex; align-items:center; gap:18px; padding:var(--smp-space-4); background:var(--smp-surface-raised); border-radius:var(--smp-radius-lg); border:1px solid var(--smp-border); }
      .hero h3 { margin:4px 0; font-size:1.5rem; letter-spacing:-0.04em; }
      .sku-category { color:var(--smp-muted); font-size:var(--smp-text-base); margin:0; }
      .shortcut-hint { font-size:0.75rem; color:var(--smp-muted); background:var(--smp-surface-soft); padding:var(--smp-space-1) var(--smp-space-2); border-radius:8px; border:1px solid var(--smp-border); }
      
      .workspace-actions { display:flex; flex-wrap:wrap; gap:var(--smp-space-2); }
      .workspace-actions a { text-decoration:none; font-size:0.85rem; font-weight:800; display:flex; align-items:center; gap:6px; padding:10px 14px; border-radius:12px; transition:all 0.2s; }
      
      .info-card { padding:var(--smp-space-4); display:flex; flex-direction:column; gap:var(--smp-space-3); border:1px solid var(--smp-border); background:var(--smp-surface-raised); border-radius:var(--smp-radius-lg); }
      
      .card-header { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--smp-border); padding-bottom:8px; margin-bottom:4px; }
      .card-header h4 { margin:0; font-size:0.95rem; font-weight:850; color:var(--smp-text); }
      
      .total-stock-pill { font-size:var(--smp-text-sm); background:var(--smp-success-soft); color:var(--smp-success); padding:var(--smp-space-1) var(--smp-space-2); border-radius:999px; }
      .total-stock-pill.low { background:var(--smp-danger-soft); color:var(--smp-danger); }
      
      .info-list { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-3) var(--smp-space-4); }
      .info-item { display:flex; flex-direction:column; gap:var(--smp-space-1); }
      .info-item.wide { grid-column:1 / -1; }
      .info-item span { font-size:var(--smp-text-xs); color:var(--smp-muted); font-weight:800; text-transform:uppercase; }
      .info-item strong { font-size:var(--smp-text-base); color:var(--smp-text); }
      .info-item p { margin:0; font-size:0.85rem; line-height:1.45; color:var(--smp-text); }
      
      .location-list { display:flex; flex-direction:column; gap:var(--smp-space-2); }
      .location-item { display:flex; justify-content:space-between; align-items:center; padding:var(--smp-space-2) var(--smp-space-3); border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:12px; }
      .loc-details { display:flex; align-items:center; gap:var(--smp-space-2); }
      .loc-dot { width:8px; height:8px; border-radius:50px; background:var(--smp-primary); }
      .loc-code { background:var(--smp-surface); padding:2px 6px; border-radius:6px; border:1px solid var(--smp-border); font-size:0.7rem; font-weight:800; }
      .loc-qty { font-size:0.95rem; color:var(--smp-primary); }
      
      .no-locations-fallback, .no-activity-fallback { padding:var(--smp-space-5); text-align:center; color:var(--smp-muted); background:var(--smp-surface-soft); border:1px dashed var(--smp-border); border-radius:12px; width: 100%; }
      .no-locations-fallback p, .no-activity-fallback p { margin:0; font-size:0.82rem; }
      
      .activity-list { display:flex; flex-direction:column; gap:var(--smp-space-2); }
      .activity-item { display:flex; gap:10px; align-items:flex-start; padding:var(--smp-space-2); border-bottom:1px solid var(--smp-border); }
      .act-badge { padding:var(--smp-space-1) var(--smp-space-2); border-radius:8px; font-size:0.7rem; font-weight:900; text-transform:uppercase; text-align:center; min-width:65px; }
      .act-badge.in, .act-badge.initialization, .act-badge.initialisation { background:var(--smp-success-soft); color:var(--smp-success); }
      .act-badge.out { background:var(--smp-danger-soft); color:var(--smp-danger); }
      .act-badge.transfer, .act-badge.transfert { background:var(--smp-primary-soft); color:var(--smp-primary); }
      .act-info { display:flex; flex-direction:column; gap:2px; }
      .act-info strong { font-size:0.85rem; }
      .act-info span { font-size:var(--smp-text-sm); color:var(--smp-text); }
      .act-info small { font-size:var(--smp-text-xs); color:var(--smp-muted); }
      
      .loading-spinner-inline { font-size: 0.75rem; color: var(--smp-primary); font-weight: bold; }
      
      
      @media(max-width:1180px) {
        .grid { grid-template-columns:1fr; height:auto; }
      }
      @media(max-width:820px) {
        .smp-grid-cols-3 { grid-template-columns:1fr; }
        .role-workflow { grid-template-columns:1fr; display:grid; }
        .workspace-actions { flex-direction: column; width: 100%; }
        .workspace-actions a { width: 100%; text-align: center; justify-content: center; }
      }
      @media(max-width:760px) {
        .status-pills { grid-template-columns:repeat(2,1fr); }
        .hero { flex-direction:column; align-items:flex-start; }
        .info-list { grid-template-columns:1fr; }
        .list-scroll-area>button { padding:12px; }
        .product-avatar { width:36px; height:36px; }
      }
      :focus-visible { outline:2px solid var(--smp-primary); outline-offset:2px; border-radius:4px; }
    `,
  ],
})
export class ProductsShellPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly formatter = inject(UiFormatterService);
  readonly trackByIndex = (i: number) => i;
  readonly trackById = (_: number, product: { id: string }) => product.id;
  readonly toUiUnit = toUiUnit;

  unitLabel(unit?: string): string {
    return this.translate.instant(unitKey(unit));
  }
  private readonly cdr = inject(ChangeDetectorRef);
  get unitFallback(): string { return this.translate.instant('products.units.option_piece'); }
  readonly facade = inject(ProductFacadeService);
  private readonly session = inject(AuthSessionService);
  readonly userContext = inject(UserContextService);
  readonly productImage = inject(ProductImageService);
  readonly productsStore = inject(ProductsStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  selected: ProductSummary | null = null;

  readonly searchTerm = signal('');
  readonly selectedCategory = signal<string>('');
  readonly selectedStockStatus = signal<'all' | 'instock' | 'low' | 'out'>('all');
  readonly scanFeedback = signal(this.translate.instant('products.shell.scan_feedback_idle'));
  readonly scanState = signal<'idle' | 'found' | 'missing'>('idle');
  readonly isAdmin = computed(() => (this.session.role() ?? 'ADMIN') === 'ADMIN');
  readonly isAgent = computed(() => this.session.role() === 'AGENT');
  readonly hasActiveFilters = computed(() =>
    this.searchTerm() !== '' || this.selectedCategory() !== '' || this.selectedStockStatus() !== 'all'
  );



  readonly lifecycle = computed(() => {
    const prod = this.selected;
    if (!prod) return { created: false, provisioned: false, priced: false, sold: false, analyzed: false };

    const stock = prod.stockTotal ?? 0;
    const hasPrice = prod.salePrice != null && prod.purchasePrice != null;
    const movements = this.productsStore.selectedMovements();
    const hasIn = movements.some(m => ['IN', 'ENTREE', 'INITIALIZATION', 'INITIALISATION'].includes(String(m.type).toUpperCase())) || stock > 0;
    const hasOut = movements.some(m => ['OUT', 'SORTIE'].includes(String(m.type).toUpperCase()));

    const created = true;
    const provisioned = hasIn;
    const priced = hasPrice;
    const sold = hasOut;
    const analyzed = priced && (stock > 0 || sold);

    return { created, provisioned, priced, sold, analyzed };
  });

  ngOnInit(): void {
    this.loadCategories();
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.scanFeedback.set(this.translate.instant('products.shell.scan_feedback_idle'));
      this.cdr.detectChanges();
    });

    this.facade.updateQuery({ page: 0, pageSize: 12 });
    this.facade.reload();
  }

  private loadCategories(): void {
    this.productsStore.loadCategories();
  }

  onSearch(term: string): void {
    this.searchTerm.set(term);
    this.syncQueryAndLoad(0);
  }

  changePage(page: number): void {
    this.syncQueryAndLoad(page);
  }

  load(): void {
    this.syncQueryAndLoad(this.facade.page());
    this.loadCategories();
  }

  private syncQueryAndLoad(page: number): void {
    this.facade.updateQuery({
      page,
      search: this.searchTerm() || undefined,
      categoryId: this.selectedCategory() || undefined,
      stockStatus: this.selectedStockStatus(),
    });
    this.facade.reload();
  }

  onCategoryChange(categoryId: string): void {
    this.selectedCategory.set(categoryId);
    this.syncQueryAndLoad(0);
  }

  onStockStatusChange(status: 'all' | 'instock' | 'low' | 'out'): void {
    this.selectedStockStatus.set(status);
    this.syncQueryAndLoad(0);
  }

  scanOrSelect(): void {
    const term = this.searchTerm().trim();
    if (!term) return;

    this.facade.search(term, 0, this.facade.pageSize()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((page) => {
      const exact = this.findExactMatch(page.content, term);
      const selected = exact ?? (page.content.length === 1 ? page.content[0] : null);

      if (selected) {
        this.select(selected);
        this.scanState.set('found');
        this.scanFeedback.set(this.translate.instant('products.shell.scan_found', { designation: selected.designation }));
        return;
      }

      this.scanState.set('missing');
      this.scanFeedback.set(page.content.length
        ? this.translate.instant('products.shell.scan_proposals', { count: page.content.length })
        : this.translate.instant('products.shell.scan_not_found'));
    });
  }

  clearSearch(): void {
    this.selected = null;
    this.scanState.set('idle');
    this.scanFeedback.set(this.translate.instant('products.shell.scan_feedback_idle'));
    this.searchTerm.set('');
    this.selectedCategory.set('');
    this.selectedStockStatus.set('all');
    this.syncQueryAndLoad(0);
  }

  productsEyebrow(): string {
    return this.translate.instant(this.isAdmin() ? 'products.shell.eyebrow_admin' : 'products.shell.eyebrow_agent');
  }

  productsTitle(): string {
    return this.translate.instant(this.isAdmin() ? 'products.shell.title_admin' : 'products.shell.title_agent');
  }

  productsDescription(): string {
    return this.translate.instant(this.isAdmin() ? 'products.shell.desc_admin' : 'products.shell.desc_agent');
  }

  selectedHint(): string {
    return this.translate.instant(this.isAdmin() ? 'products.shell.hint_admin' : 'products.shell.hint_agent');
  }

  selectedKpiLabel(): string {
    return this.translate.instant(this.isAdmin() ? 'products.shell.kpi_config' : 'products.shell.kpi_action');
  }

  roleWorkflowTitle(): string {
    return this.translate.instant(this.isAdmin() ? 'products.shell.workflow_title_admin' : 'products.shell.workflow_title_agent');
  }

  roleWorkflowDescription(): string {
    return this.translate.instant(this.isAdmin() ? 'products.shell.workflow_desc_admin' : 'products.shell.workflow_desc_agent');
  }

  select(product: ProductSummary): void {
    this.selected = {
      ...product,
      category: this.resolveCategoryName(product.category, product.categoryId),
    };
    if (product?.id) {
      this.loadSelectedMovements(product.id);
    } else {
      this.productsStore.selectedMovements.set([]);
    }
  }

  private resolveCategoryName(cat?: string, catId?: string): string | undefined {
    const name = cat || catId;
    if (!name) return undefined;
    const found = this.productsStore.categories().find((c) => c.id === name || c.name === name);
    return found?.name ?? name;
  }

  get bestStockTotal(): number {
    const p = this.selected;
    if (!p) return 0;
    if (p.unitHierarchy && p.stockByUnit) {
      const units = [...(p.unitHierarchy.availableUnits ?? [p.unitHierarchy.baseUnit])].reverse();
      for (const u of units) {
        const ui = this.toUiUnit(u);
        const stock = p.stockByUnit[ui];
        if (stock && stock.totalQuantity > 0) return stock.totalQuantity;
      }
    }
    return p.stockTotal ?? 0;
  }

  get bestStockUnit(): string {
    const p = this.selected;
    if (!p) return 'PIECE';
    if (p.unitHierarchy && p.stockByUnit) {
      const units = [...(p.unitHierarchy.availableUnits ?? [p.unitHierarchy.baseUnit])].reverse();
      for (const u of units) {
        const ui = this.toUiUnit(u);
        const stock = p.stockByUnit[ui];
        if (stock && stock.totalQuantity > 0) return ui;
      }
    }
    return p.unit ?? 'PIECE';
  }

  stockByUnitKeys(): string[] {
    const p = this.selected;
    if (!p?.stockByUnit) return [];
    return Object.keys(p.stockByUnit).filter((k) => {
      const locs = p.stockByUnit![k]?.locations;
      return locs && locs.length > 0;
    });
  }

  stockByUnitLocations(unitKey: string): ProductLocationStock[] {
    return this.selected?.stockByUnit?.[unitKey]?.locations ?? [];
  }

  private loadSelectedMovements(productId: string): void {
    this.productsStore.loadSelectedMovements(productId);
  }

  navigateToDetail(product: ProductSummary): void {
    this.router.navigate(['/app/products', product.id]);
  }

  onImgLoad(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.classList.add('loaded');
  }

  productsCount(): string {
    return String(this.facade.products().length);
  }

  totalLabel(): string {
    return this.formatter.total(this.facade.totalElements());
  }

  stockTotal(): string {
    const total = this.facade.products().reduce((sum, product) => sum + (product.stockTotal ?? 0), 0);
    return String(total);
  }

  initials(product: ProductSummary): string {
    return product.designation
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }

  productMeta(product: ProductSummary): string[] {
    return [
      product.reference ? this.formatter.productSku(product.reference) : this.translate.instant('products.shell.meta_no_sku'),
      product.barcode ? this.formatter.barcode(product.barcode) : '',
      this.productBrand(product),
      product.category || this.translate.instant('products.shell.no_category'),
    ].filter(Boolean);
  }

  productBrand(product: ProductSummary): string {
    const value = product.attributs?.['brand'] ?? product.attributs?.['marque'];
    return typeof value === 'string' ? value.trim() : '';
  }

  private findExactMatch(products: ProductSummary[], term: string): ProductSummary | undefined {
    const normalized = this.normalize(term);
    return products.find((product) =>
      [product.barcode, product.reference, product.designation]
        .map((value) => this.normalize(value))
        .some((value) => value === normalized),
    );
  }

  private normalize(value?: string): string {
    return (value ?? '').trim().toLowerCase();
  }
}
