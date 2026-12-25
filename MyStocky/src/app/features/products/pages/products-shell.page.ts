import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { UiFormatterService } from '../../../core/services/ui-formatter.service';
import { SmpDetailPanelComponent } from '../../../design-system';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { PriceDisplayComponent } from '../../../shared/ui/price-display.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { ProductImageCarouselComponent } from '../components/product-image-carousel.component';
import { ProductCategory } from '../models/category.model';
import { ProductLocationStock, ProductSummary, toUiUnit, unitKey } from '../models/product.model';
import { ProductFacadeService } from '../services/product-facade.service';
import { ProductsStore } from '../stores/products.store';

interface CatalogBrandOption {
  id: string;
  code: string;
  name: string;
}

interface HierarchicalCategoryOption {
  category: ProductCategory;
  depth: number;
  label: string;
}

type CatalogViewMode = 'table' | 'grid';
type CatalogSortPreset = 'recent' | 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'stock-asc' | 'stock-desc';
type DrawerTab = 'general' | 'references' | 'attributes' | 'units' | 'pricing' | 'movements';

@Component({
  selector: 'app-products-shell-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonListComponent,
    PriceDisplayComponent,
    SmpButtonComponent,
    SmpDetailPanelComponent,
    ProductImageCarouselComponent,
    SmpEnumPipe,
  ],
  template: `
    <app-page-header
      [eyebrow]="productsEyebrow()"
      [title]="productsTitle()"
      [description]="productsDescription()"
    >
      <a smpButton variant="secondary" size="sm" routerLink="/app/products/categories">
        {{ 'products.shell.categories_btn' | translate }}
      </a>
      <a smpButton variant="secondary" size="sm" routerLink="/app/products/universal">
        {{ 'products.shell.universal_btn' | translate }}
      </a>
      <a *ngIf="isAdmin()" smpButton variant="primary" size="sm" routerLink="/app/products/create">
        + {{ 'products.shell.new_product_btn' | translate }}
      </a>
      <a *ngIf="isAgent()" smpButton variant="primary" size="sm" routerLink="/app/invoices/sale">
        {{ 'products.shell.quick_sale_btn' | translate }}
      </a>
    </app-page-header>

    <div class="preview-banner" role="status">
      <span class="preview-dot" aria-hidden="true"></span>
      <span>{{ 'products.shell.preview_notice' | translate }}</span>
      <span class="preview-count">{{ totalLabel() }}</span>
    </div>

    <div class="smp-card error-wrap" *ngIf="facade.error() as err">
      <app-error-state
        [title]="'error.default_title' | translate"
        [description]="err"
        [retryLabel]="'error.retry_btn' | translate"
        (retry)="load()"
      />
    </div>

    <!-- COMPACT KPI STRIP -->
    <section class="kpi-strip" [attr.aria-label]="'products.shell.kpi_strip_label' | translate">
      <article class="kpi-tile">
        <span class="kpi-label">{{ 'products.shell.kpi_total' | translate }}</span>
        <strong class="kpi-value tabular">{{ facade.totalElements() }}</strong>
        <small class="kpi-sub">{{ 'products.shell.kpi_total_hint' | translate:{ visible: facade.products().length } }}</small>
      </article>
      <article class="kpi-tile tone-success">
        <span class="kpi-label">{{ 'products.shell.kpi_available' | translate }}</span>
        <strong class="kpi-value tabular">{{ availableVisibleCount() }}</strong>
        <small class="kpi-sub">{{ 'products.shell.kpi_available_hint' | translate }}</small>
      </article>
      <article class="kpi-tile" [class.tone-warning]="alertVisibleCount() > 0">
        <span class="kpi-label">{{ 'products.shell.kpi_alerts' | translate }}</span>
        <strong class="kpi-value tabular">{{ alertVisibleCount() }}</strong>
        <small class="kpi-sub">{{ 'products.shell.kpi_alerts_hint' | translate:{ low: lowVisibleCount(), out: outVisibleCount() } }}</small>
      </article>
      <article class="kpi-tile tone-primary">
        <span class="kpi-label">{{ 'products.shell.kpi_categories' | translate }}</span>
        <strong class="kpi-value tabular">{{ productsStore.categories().length }}</strong>
        <small class="kpi-sub">
          <a routerLink="/app/products/categories">{{ 'products.shell.kpi_manage_categories' | translate }}</a>
        </small>
      </article>
    </section>

    <!-- UNIFIED B2B TOOLBAR -->
    <section class="catalog-surface smp-card">
      <div class="toolbar">
        <div class="search-control">
          <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            class="search-input"
            [ngModel]="searchTerm()"
            (ngModelChange)="onSearchInput($event)"
            (keydown.enter)="scanOrSelect()"
            [placeholder]="'products.shell.search_placeholder' | translate"
            [attr.aria-label]="'products.shell.search_placeholder' | translate"
          />
          <button
            type="button"
            class="scan-btn"
            (click)="scanOrSelect()"
            [title]="'products.shell.scan_btn' | translate"
          >
            {{ 'products.shell.scan_btn' | translate }}
          </button>
        </div>

        <select
          class="toolbar-select"
          [ngModel]="selectedCategory()"
          (ngModelChange)="onCategoryChange($event)"
          [attr.aria-label]="'products.shell.categories_all' | translate"
        >
          <option value="">{{ 'products.shell.categories_all' | translate }}</option>
          <option *ngFor="let item of hierarchicalCategories(); trackBy: trackByCategoryId" [value]="item.category.id">
            {{ item.label }} ({{ item.category.totalProductsCount ?? item.category.productsCount }})
          </option>
        </select>

        <select
          class="toolbar-select"
          [ngModel]="selectedBrand()"
          (ngModelChange)="onBrandChange($event)"
          [attr.aria-label]="'products.shell.brands_all' | translate"
        >
          <option value="">{{ 'products.shell.brands_all' | translate }}</option>
          <option *ngFor="let brand of brandOptions(); trackBy: trackByIndex" [value]="brand">
            {{ brand }}
          </option>
        </select>

        <select
          class="toolbar-select compact"
          [ngModel]="selectedStockStatus()"
          (ngModelChange)="onStockStatusChange($event)"
          [attr.aria-label]="'products.shell.availability_label' | translate"
        >
          <option value="all">{{ 'products.shell.status_all' | translate }}</option>
          <option value="instock">{{ 'products.shell.status_instock' | translate }}</option>
          <option value="low">{{ 'products.shell.status_low' | translate }}</option>
          <option value="out">{{ 'products.shell.status_out' | translate }}</option>
        </select>

        <select
          class="toolbar-select compact"
          [ngModel]="sortPreset()"
          (ngModelChange)="onSortChange($event)"
          [attr.aria-label]="'products.shell.sort_label' | translate"
        >
          <option value="recent">{{ 'products.shell.sort_recent' | translate }}</option>
          <option value="name-asc">{{ 'products.shell.sort_name_asc' | translate }}</option>
          <option value="name-desc">{{ 'products.shell.sort_name_desc' | translate }}</option>
          <option value="price-asc">{{ 'products.shell.sort_price_asc' | translate }}</option>
          <option value="price-desc">{{ 'products.shell.sort_price_desc' | translate }}</option>
          <option value="stock-asc">{{ 'products.shell.sort_stock_asc' | translate }}</option>
          <option value="stock-desc">{{ 'products.shell.sort_stock_desc' | translate }}</option>
        </select>

        <div class="view-toggle" role="group" [attr.aria-label]="'products.shell.view_mode_label' | translate">
          <button
            type="button"
            [class.active]="viewMode() === 'table'"
            (click)="viewMode.set('table')"
            [title]="'products.shell.view_table' | translate"
            [attr.aria-pressed]="viewMode() === 'table'"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
              <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
            </svg>
            <span>{{ 'products.shell.view_table' | translate }}</span>
          </button>
          <button
            type="button"
            [class.active]="viewMode() === 'grid'"
            (click)="viewMode.set('grid')"
            [title]="'products.shell.view_grid' | translate"
            [attr.aria-pressed]="viewMode() === 'grid'"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" />
            </svg>
            <span>{{ 'products.shell.view_grid' | translate }}</span>
          </button>
        </div>

        <button
          *ngIf="hasActiveFilters()"
          type="button"
          class="reset-btn"
          (click)="clearSearch()"
        >
          {{ 'products.shell.reset_filters' | translate }}
        </button>
      </div>

      <div class="toolbar-meta" *ngIf="scanState() !== 'idle' || hasActiveFilters()">
        <span class="scan-chip" *ngIf="scanState() !== 'idle'" [ngClass]="scanState()">{{ scanFeedback() }}</span>
        <span class="active-filter-chip" *ngIf="selectedCategory() as catId">
          {{ 'products.shell.filter_category_prefix' | translate }}: <strong>{{ resolveCategoryName(undefined, catId) }}</strong>
          <button type="button" (click)="onCategoryChange('')" [attr.aria-label]="'common.close' | translate">×</button>
        </span>
        <span class="active-filter-chip" *ngIf="selectedBrand() as brand">
          {{ 'products.shell.filter_brand_prefix' | translate }}: <strong>{{ brand }}</strong>
          <button type="button" (click)="onBrandChange('')" [attr.aria-label]="'common.close' | translate">×</button>
        </span>
        <span class="results-summary">{{ 'products.shell.results_count' | translate:{ count: facade.totalElements() } }}</span>
      </div>

      <!-- LOADING -->
      <div class="loading-wrap" *ngIf="facade.loading()">
        <app-skeleton-list [rows]="6" />
      </div>

      <!-- EMPTY -->
      <app-empty-state
        *ngIf="!facade.loading() && facade.products().length === 0"
        icon="PR"
        [title]="'products.shell.empty_title' | translate"
        [description]="'products.shell.empty_desc' | translate"
      />

      <!-- DENSE B2B TABLE VIEW (DEFAULT) -->
      <div class="table-wrap" *ngIf="!facade.loading() && facade.products().length > 0 && viewMode() === 'table'">
        <table class="catalog-table">
          <thead>
            <tr>
              <th>{{ 'products.shell.col_product' | translate }}</th>
              <th>{{ 'products.shell.col_classification' | translate }}</th>
              <th>{{ 'products.shell.col_identification' | translate }}</th>
              <th>{{ 'products.shell.col_units' | translate }}</th>
              <th class="num">{{ 'products.shell.col_stock' | translate }}</th>
              <th class="num">{{ 'products.shell.col_price' | translate }}</th>
              <th class="actions-col">{{ 'products.shell.col_actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              *ngFor="let product of facade.products(); trackBy: trackById"
              [attr.data-product]="product.reference || product.barcode || product.designation"
              [class.is-selected]="selected()?.id === product.id && drawerOpen()"
              [class.is-inactive]="product.active === false"
              (click)="openDrawer(product)"
              (dblclick)="navigateToDetail(product)"
            >
              <td class="cell-product">
                <div class="product-cell-inner">
                  <app-product-image-carousel
                    [productId]="product.id"
                    [imageIds]="product.imageIds"
                    [alt]="product.designation"
                    [staticOnly]="true"
                    [thumbSize]="34"
                  />
                  <div class="product-copy">
                    <strong class="product-name">{{ product.designation }}</strong>
                    <span class="sku-line tabular">
                      {{ product.reference || ('products.shell.no_ref' | translate) }}
                      <em class="archived-badge" *ngIf="product.active === false">{{ 'products.detail.status_archived' | translate }}</em>
                    </span>
                  </div>
                </div>
              </td>

              <td class="cell-class">
                <span class="cat-badge">{{ resolveCategoryName(product.category, product.categoryId) || ('products.shell.no_category' | translate) }}</span>
                <span class="sub-line" *ngIf="productBrand(product) as brand">{{ brand }}</span>
              </td>

              <td class="cell-id">
                <span class="mono-val">{{ product.barcode || '—' }}</span>
                <span class="sub-line mono-val" *ngIf="secondaryRef(product) as ref">{{ ref }}</span>
              </td>

              <td class="cell-units">
                <span class="unit-base">{{ unitLabel(product.unit) }}</span>
                <span class="sub-line" *ngIf="conditioningLine(product) as cond">{{ cond }}</span>
              </td>

              <td class="num cell-stock">
                <span class="stock-qty tabular">{{ product.stockTotal ?? 0 }}</span>
                <span class="stock-badge" [ngClass]="stockBadgeClass(product)">
                  {{ stockBadgeLabel(product) }}
                </span>
              </td>

              <td class="num cell-price">
                <app-price-display [value]="product.salePriceAmount" [showTaxBasis]="true" />
                <span class="sub-line purchase-ref" *ngIf="isAdmin()">
                  {{ 'products.shell.purchase_short' | translate }}:
                  <app-price-display [value]="product.purchasePriceAmount" [showTaxBasis]="false" />
                </span>
              </td>

              <td class="actions-col" (click)="$event.stopPropagation()">
                <div class="row-actions">
                  <button
                    smpButton
                    variant="icon"
                    size="sm"
                    (click)="openDrawer(product)"
                    [title]="'products.shell.action_preview' | translate"
                    [attr.aria-label]="'products.shell.action_preview' | translate"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                    </svg>
                  </button>
                  <a
                    smpButton
                    variant="icon"
                    size="sm"
                    [routerLink]="['/app/products', product.id]"
                    [title]="'products.shell.action_full_detail' | translate"
                    [attr.aria-label]="'products.shell.action_full_detail' | translate"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
                    </svg>
                  </a>
                  <a
                    smpButton
                    variant="icon"
                    size="sm"
                    [routerLink]="['/app/invoices/sale']"
                    [queryParams]="{ productId: product.id }"
                    [title]="'products.shell.action_sell' | translate"
                    [attr.aria-label]="'products.shell.action_sell' | translate"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
                      <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                    </svg>
                  </a>
                  <a
                    *ngIf="isAdmin()"
                    smpButton
                    variant="icon"
                    size="sm"
                    [routerLink]="['/app/products', product.id, 'edit']"
                    [title]="'products.edit.edit_btn' | translate"
                    [attr.aria-label]="'products.edit.edit_btn' | translate"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </a>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- COMPACT GRID VIEW (REUSES CAROUSEL) -->
      <div class="catalog-grid" *ngIf="!facade.loading() && facade.products().length > 0 && viewMode() === 'grid'">
        <article
          class="grid-card"
          *ngFor="let product of facade.products(); trackBy: trackById"
          [class.is-selected]="selected()?.id === product.id && drawerOpen()"
          (click)="openDrawer(product)"
          (dblclick)="navigateToDetail(product)"
        >
          <div class="card-media">
            <app-product-image-carousel
              [productId]="product.id"
              [imageIds]="product.imageIds"
              [alt]="product.designation"
              [staticOnly]="false"
              [height]="128"
              [autoRotate]="true"
            />
            <span class="card-stock-pill stock-badge" [ngClass]="stockBadgeClass(product)">
              {{ product.stockTotal ?? 0 }} · {{ stockBadgeLabel(product) }}
            </span>
          </div>
          <div class="card-body">
            <span class="card-cat">{{ resolveCategoryName(product.category, product.categoryId) || ('products.shell.no_category' | translate) }}</span>
            <h3 class="card-title">{{ product.designation }}</h3>
            <p class="card-meta tabular">
              <span>{{ product.reference || '—' }}</span>
              <span *ngIf="productBrand(product) as brand">· {{ brand }}</span>
            </p>
            <div class="card-footer">
              <app-price-display [value]="product.salePriceAmount" [showTaxBasis]="true" />
              <div class="row-actions" (click)="$event.stopPropagation()">
                <a
                  smpButton
                  variant="icon"
                  size="sm"
                  [routerLink]="['/app/products', product.id]"
                  [title]="'products.shell.action_full_detail' | translate"
                  [attr.aria-label]="'products.shell.action_full_detail' | translate"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13" aria-hidden="true">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
                  </svg>
                </a>
                <a
                  smpButton
                  variant="icon"
                  size="sm"
                  [routerLink]="['/app/invoices/sale']"
                  [queryParams]="{ productId: product.id }"
                  [title]="'products.shell.action_sell' | translate"
                  [attr.aria-label]="'products.shell.action_sell' | translate"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13" aria-hidden="true">
                    <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </article>
      </div>

      <!-- PAGINATION BAR -->
      <footer class="pager-bar" *ngIf="!facade.loading() && facade.totalElements() > 0">
        <span class="pager-info tabular">
          {{ 'products.shell.pagination_info' | translate:{ page: facade.page() + 1, totalPages: Math.max(1, facade.totalPages()), total: facade.totalElements() } }}
        </span>
        <div class="pager-actions">
          <button
            smpButton
            variant="secondary"
            size="sm"
            [disabled]="facade.page() <= 0"
            (click)="changePage(facade.page() - 1)"
          >
            {{ 'products.shell.prev_page' | translate }}
          </button>
          <button
            smpButton
            variant="secondary"
            size="sm"
            [disabled]="facade.page() + 1 >= facade.totalPages()"
            (click)="changePage(facade.page() + 1)"
          >
            {{ 'products.shell.next_page' | translate }}
          </button>
        </div>
      </footer>
    </section>

    <!-- CONTEXTUAL DETAIL DRAWER -->
    <app-smp-detail-panel
      [open]="drawerOpen() && selected() !== null"
      [eyebrow]="selected()?.reference || ('products.shell.no_ref' | translate)"
      [title]="selected()?.designation || ''"
      [subtitle]="drawerSubtitle()"
      [width]="'580px'"
      [closeLabel]="'common.close' | translate"
      (close)="closeDrawer()"
    >
      <ng-container *ngIf="selected() as prod">
        <div class="drawer-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="drawerTab() === 'general'"
            [class.active]="drawerTab() === 'general'"
            (click)="drawerTab.set('general')"
          >{{ 'products.shell.tab_general' | translate }}</button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="drawerTab() === 'references'"
            [class.active]="drawerTab() === 'references'"
            (click)="drawerTab.set('references')"
          >{{ 'products.shell.tab_references' | translate }}</button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="drawerTab() === 'attributes'"
            [class.active]="drawerTab() === 'attributes'"
            (click)="drawerTab.set('attributes')"
          >{{ 'products.shell.tab_attributes' | translate }}</button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="drawerTab() === 'units'"
            [class.active]="drawerTab() === 'units'"
            (click)="drawerTab.set('units')"
          >{{ 'products.shell.tab_units' | translate }}</button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="drawerTab() === 'pricing'"
            [class.active]="drawerTab() === 'pricing'"
            (click)="drawerTab.set('pricing')"
          >{{ 'products.shell.tab_pricing' | translate }}</button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="drawerTab() === 'movements'"
            [class.active]="drawerTab() === 'movements'"
            (click)="drawerTab.set('movements')"
          >{{ 'products.shell.tab_movements' | translate }}</button>
        </div>

        <!-- TAB: GENERAL -->
        <div class="drawer-section" *ngIf="drawerTab() === 'general'">
          <div class="drawer-hero">
            <app-product-image-carousel
              [productId]="prod.id"
              [imageIds]="prod.imageIds"
              [alt]="prod.designation"
              [staticOnly]="false"
              [height]="110"
              [autoRotate]="false"
            />
            <div class="hero-summary">
              <div class="pill-row">
                <span class="stock-badge" [ngClass]="stockBadgeClass(prod)">{{ stockBadgeLabel(prod) }}</span>
                <span class="unit-pill">{{ unitLabel(prod.unit) }}</span>
              </div>
              <div class="hero-price">
                <app-price-display [value]="prod.salePriceAmount" [showTaxBasis]="true" />
              </div>
              <p class="hero-stock tabular">
                {{ 'products.shell.stock_total' | translate:{ total: prod.stockTotal ?? 0, unit: unitLabel(prod.unit) } }}
              </p>
            </div>
          </div>

          <div class="kv-grid">
            <div class="kv-item"><span>{{ 'products.shell.info_sku' | translate }}</span><strong class="mono-val">{{ prod.reference || '—' }}</strong></div>
            <div class="kv-item"><span>{{ 'products.shell.info_barcode' | translate }}</span><strong class="mono-val">{{ prod.barcode || '—' }}</strong></div>
            <div class="kv-item"><span>{{ 'products.shell.info_category' | translate }}</span><strong>{{ resolveCategoryName(prod.category, prod.categoryId) || '—' }}</strong></div>
            <div class="kv-item"><span>{{ 'products.create.brand_label' | translate }}</span><strong>{{ productBrand(prod) || '—' }}</strong></div>
            <div class="kv-item wide"><span>{{ 'products.shell.info_description' | translate }}</span><p>{{ prod.description || ('products.shell.no_description' | translate) }}</p></div>
          </div>

          <div class="lifecycle-mini">
            <span [class.done]="lifecycle().created">✓ {{ 'products.shell.lifecycle_created' | translate }}</span>
            <span [class.done]="lifecycle().provisioned">● {{ 'products.shell.lifecycle_provisioned' | translate }}</span>
            <span [class.done]="lifecycle().priced">● {{ 'products.shell.lifecycle_priced' | translate }}</span>
            <span [class.done]="lifecycle().sold">● {{ 'products.shell.lifecycle_sold' | translate }}</span>
          </div>
        </div>

        <!-- TAB: REFERENCES -->
        <div class="drawer-section" *ngIf="drawerTab() === 'references'">
          <div class="ref-list" *ngIf="prod.references?.length; else noRefs">
            <div class="ref-row" *ngFor="let ref of prod.references; trackBy: trackByIndex">
              <span class="ref-type">{{ ref.type }}</span>
              <strong class="mono-val">{{ ref.code }}</strong>
              <span class="ref-source">{{ ref.brandOrSource || '—' }}</span>
              <em class="ref-primary" *ngIf="ref.isPrimary">{{ 'products.shell.ref_primary' | translate }}</em>
            </div>
          </div>
          <ng-template #noRefs>
            <div class="drawer-empty">{{ 'products.shell.no_references' | translate }}</div>
          </ng-template>
          <div class="kv-grid" *ngIf="secondaryAttrRefs(prod).length">
            <div class="kv-item" *ngFor="let item of secondaryAttrRefs(prod); trackBy: trackByIndex">
              <span>{{ item.label }}</span>
              <strong class="mono-val">{{ item.value }}</strong>
            </div>
          </div>
        </div>

        <!-- TAB: ATTRIBUTES -->
        <div class="drawer-section" *ngIf="drawerTab() === 'attributes'">
          <div class="kv-grid" *ngIf="attributeEntries(prod).length; else noAttrs">
            <div class="kv-item" *ngFor="let attr of attributeEntries(prod); trackBy: trackByIndex">
              <span>{{ attr.key }}</span>
              <strong>{{ attr.value }}</strong>
            </div>
          </div>
          <ng-template #noAttrs>
            <div class="drawer-empty">{{ 'products.shell.no_attributes' | translate }}</div>
          </ng-template>
          <div class="sector-row" *ngIf="prod.sectors?.length">
            <span class="sub-label">{{ 'products.shell.sectors_label' | translate }}</span>
            <div class="chip-wrap">
              <span class="unit-pill" *ngFor="let s of prod.sectors; trackBy: trackByIndex">{{ s }}</span>
            </div>
          </div>
        </div>

        <!-- TAB: UNITS & STOCK -->
        <div class="drawer-section" *ngIf="drawerTab() === 'units'">
          <div class="kv-grid">
            <div class="kv-item"><span>{{ 'products.shell.base_unit_label' | translate }}</span><strong>{{ unitLabel(prod.unitHierarchy?.baseUnit || prod.unit) }}</strong></div>
            <div class="kv-item"><span>{{ 'products.shell.stock_total_label' | translate }}</span><strong class="tabular">{{ prod.stockTotal ?? 0 }} {{ unitLabel(prod.unit) }}</strong></div>
          </div>
          <div class="chip-wrap" *ngIf="prod.conditioningSummary?.length">
            <span class="unit-pill" *ngFor="let line of prod.conditioningSummary; trackBy: trackByIndex">{{ line }}</span>
          </div>
          <ng-container *ngIf="stockByUnitKeys().length; else noLocations">
            <div class="unit-block" *ngFor="let uKey of stockByUnitKeys(); trackBy: trackByIndex">
              <h5>{{ unitLabel(uKey) }}</h5>
              <div class="loc-row" *ngFor="let loc of stockByUnitLocations(uKey); trackBy: trackByIndex">
                <div>
                  <strong>{{ loc.label }}</strong>
                  <small class="mono-val">{{ loc.code }}</small>
                </div>
                <b class="tabular">{{ loc.quantity }}</b>
              </div>
            </div>
          </ng-container>
          <ng-template #noLocations>
            <div class="drawer-empty">{{ 'products.shell.no_stock_locations' | translate }}</div>
          </ng-template>
        </div>

        <!-- TAB: PRICING & SUPPLIERS -->
        <div class="drawer-section" *ngIf="drawerTab() === 'pricing'">
          <div class="kv-grid">
            <div class="kv-item">
              <span>{{ 'products.shell.pricing_sale' | translate }}</span>
              <strong><app-price-display [value]="prod.salePriceAmount" [showTaxBasis]="true" /></strong>
            </div>
            <div class="kv-item" *ngIf="isAdmin()">
              <span>{{ 'products.shell.pricing_purchase' | translate }}</span>
              <strong><app-price-display [value]="prod.purchasePriceAmount" [showTaxBasis]="true" /></strong>
            </div>
            <div class="kv-item">
              <span>{{ 'products.shell.pricing_vat' | translate }}</span>
              <strong>{{ prod.pricing?.tax?.vatEnabled ? (prod.pricing?.tax?.vatRate ?? 0) + '%' : ('products.shell.no_vat' | translate) }}</strong>
            </div>
            <div class="kv-item" *ngIf="isAdmin()">
              <span>{{ 'products.shell.pricing_margin' | translate }}</span>
              <strong class="tabular">{{ prod.pricing?.marginRate ?? 0 | number:'1.0-1' }}%</strong>
            </div>
          </div>

          <h5 class="section-subtitle">{{ 'products.shell.suppliers_label' | translate }}</h5>
          <div class="supplier-list" *ngIf="prod.fournisseurs?.length; else noSuppliers">
            <div class="supplier-row" *ngFor="let sup of prod.fournisseurs; trackBy: trackByIndex">
              <div>
                <strong>{{ sup.name }}</strong>
                <small class="mono-val">{{ sup.code || '—' }}</small>
              </div>
              <div class="sup-meta tabular">
                <span *ngIf="sup.leadTimeDays != null">{{ sup.leadTimeDays }} j</span>
                <strong *ngIf="isAdmin() && sup.lastPurchasePrice != null">{{ currencySvc.formatInCurrency(sup.lastPurchasePrice, prod.pricing?.currency ?? 'TND') }}</strong>
              </div>
            </div>
          </div>
          <ng-template #noSuppliers>
            <div class="drawer-empty">{{ 'products.shell.no_suppliers' | translate }}</div>
          </ng-template>
        </div>

        <!-- TAB: MOVEMENTS -->
        <div class="drawer-section" *ngIf="drawerTab() === 'movements'">
          <div class="drawer-empty" *ngIf="productsStore.selectedMovementsLoading()">...</div>
          <div class="movement-list" *ngIf="!productsStore.selectedMovementsLoading() && productsStore.selectedMovements().length; else noMovs">
            <div class="movement-row" *ngFor="let mov of productsStore.selectedMovements(); trackBy: trackByIndex">
              <span class="mov-badge" [class]="(mov.type || 'other').toLowerCase()">{{ mov.type | smpEnum:'movement' }}</span>
              <div class="mov-info">
                <strong class="tabular">{{ mov.quantite }} {{ ('products.unit.' + toUiUnit(mov.unite ?? 'PIECE')) | translate }}</strong>
                <span>{{ mov.localisationSource || ('products.shell.ext_source' | translate) }} → {{ mov.localisationDestination || ('products.shell.ext_dest' | translate) }}</span>
                <small>{{ mov.createdAt | date:'short' }} <i *ngIf="mov.referenceNumber">({{ mov.referenceNumber }})</i></small>
              </div>
            </div>
          </div>
          <ng-template #noMovs>
            <div class="drawer-empty" *ngIf="!productsStore.selectedMovementsLoading()">{{ 'products.shell.no_activity' | translate }}</div>
          </ng-template>
        </div>
      </ng-container>

      <ng-container panelFooter *ngIf="selected() as prod">
        <a smpButton variant="secondary" size="sm" [routerLink]="['/app/products', prod.id]">
          {{ 'products.shell.action_full_detail' | translate }}
        </a>
        <a *ngIf="isAdmin()" smpButton variant="secondary" size="sm" [routerLink]="['/app/products', prod.id, 'edit']">
          {{ 'products.edit.edit_btn' | translate }}
        </a>
        <a *ngIf="isAdmin()" smpButton variant="secondary" size="sm" [routerLink]="['/app/products', prod.id, 'pricing']">
          {{ 'products.shell.action_pricing' | translate }}
        </a>
        <a *ngIf="isAdmin()" smpButton variant="secondary" size="sm" [routerLink]="['/app/stock/transfers']" [queryParams]="{ productId: prod.id }">
          {{ 'products.shell.action_transfer' | translate }}
        </a>
        <a smpButton variant="primary" size="sm" [routerLink]="['/app/invoices/sale']" [queryParams]="{ productId: prod.id }">
          {{ 'products.shell.action_sell' | translate }}
        </a>
      </ng-container>
    </app-smp-detail-panel>
  `,
  styles: [`
    .preview-banner {
      display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
      padding: 8px 12px; margin-bottom: 12px;
      border-radius: 10px; border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft); color: var(--smp-muted);
      font-size: 0.78rem; font-weight: 600;
    }
    .preview-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--smp-warning); flex-shrink: 0; }
    .preview-count { margin-inline-start: auto; color: var(--smp-text); font-weight: 700; }

    .error-wrap { margin-bottom: 12px; }

    .kpi-strip {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px; margin-bottom: 12px;
    }
    .kpi-tile {
      display: flex; flex-direction: column; gap: 2px;
      padding: 10px 14px; border-radius: 10px;
      border: 1px solid var(--smp-border); background: var(--smp-surface);
    }
    .kpi-tile.tone-success { border-inline-start: 3px solid var(--smp-success); }
    .kpi-tile.tone-warning { border-inline-start: 3px solid var(--smp-warning); }
    .kpi-tile.tone-primary { border-inline-start: 3px solid var(--smp-primary); }
    .kpi-label { font-size: 0.72rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; letter-spacing: 0.03em; }
    .kpi-value { font-size: 1.25rem; font-weight: 800; color: var(--smp-text); line-height: 1.2; }
    .kpi-sub { font-size: 0.72rem; color: var(--smp-muted); }
    .kpi-sub a { color: var(--smp-primary); text-decoration: none; font-weight: 700; }
    .kpi-sub a:hover { text-decoration: underline; }

    .catalog-surface {
      padding: 0; overflow: hidden;
      border: 1px solid var(--smp-border); border-radius: 12px;
      background: var(--smp-surface);
    }

    .toolbar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      padding: 10px 12px; border-bottom: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
    }
    .search-control {
      flex: 1 1 250px; min-width: 210px;
      display: flex; align-items: center; gap: 6px;
      height: 34px; padding-inline: 10px 4px;
      border: 1px solid var(--smp-border); border-radius: 8px;
      background: var(--smp-surface);
    }
    .search-control:focus-within { border-color: var(--smp-primary); box-shadow: 0 0 0 2px var(--smp-primary-soft); }
    .search-icon { color: var(--smp-muted); flex-shrink: 0; }
    .search-input {
      flex: 1; min-width: 0; border: 0; outline: 0;
      background: transparent; color: var(--smp-text); font-size: 0.82rem; font-weight: 600;
    }
    .scan-btn {
      height: 26px; padding: 0 10px; border-radius: 6px;
      border: 1px solid var(--smp-border); background: var(--smp-surface-soft);
      color: var(--smp-text); font-size: 0.73rem; font-weight: 750; cursor: pointer; flex-shrink: 0;
    }
    .scan-btn:hover { background: var(--smp-primary-soft); border-color: var(--smp-primary); color: var(--smp-primary); }

    .toolbar-select {
      height: 34px; padding: 0 8px; border-radius: 8px;
      border: 1px solid var(--smp-border); background: var(--smp-surface);
      color: var(--smp-text); font-size: 0.8rem; font-weight: 600;
      max-width: 210px; outline: none;
    }
    .toolbar-select.compact { max-width: 155px; }
    .toolbar-select:focus { border-color: var(--smp-primary); }

    .view-toggle {
      display: inline-flex; padding: 2px; border-radius: 8px;
      border: 1px solid var(--smp-border); background: var(--smp-surface);
    }
    .view-toggle button {
      display: inline-flex; align-items: center; gap: 5px;
      height: 28px; padding: 0 9px; border: 0; border-radius: 6px;
      background: transparent; color: var(--smp-muted);
      font-size: 0.74rem; font-weight: 700; cursor: pointer;
    }
    .view-toggle button.active { background: var(--smp-primary); color: #fff; }

    .reset-btn {
      height: 34px; padding: 0 10px; border-radius: 8px;
      border: 1px solid var(--smp-border); background: var(--smp-surface);
      color: var(--smp-danger); font-size: 0.75rem; font-weight: 700; cursor: pointer;
    }
    .reset-btn:hover { background: var(--smp-danger-soft); border-color: var(--smp-danger); }

    .toolbar-meta {
      display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
      padding: 6px 12px; border-bottom: 1px solid var(--smp-border);
      background: var(--smp-surface); font-size: 0.74rem;
    }
    .scan-chip { font-weight: 700; color: var(--smp-muted); }
    .scan-chip.found { color: var(--smp-success); }
    .scan-chip.missing { color: var(--smp-warning); }
    .active-filter-chip {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 2px 8px; border-radius: 999px;
      border: 1px solid var(--smp-primary-soft); background: var(--smp-primary-soft);
      color: var(--smp-primary); font-weight: 600;
    }
    .active-filter-chip button {
      border: 0; background: transparent; color: inherit; cursor: pointer; font-weight: 800; padding: 0 2px;
    }
    .results-summary { margin-inline-start: auto; color: var(--smp-muted); font-weight: 700; }

    .loading-wrap { padding: 14px; }

    /* DENSE B2B TABLE */
    .table-wrap { overflow-x: auto; }
    .catalog-table {
      width: 100%; border-collapse: collapse; font-size: 0.81rem;
    }
    .catalog-table thead th {
      text-align: start; padding: 9px 10px;
      font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em;
      color: var(--smp-muted); background: var(--smp-surface-soft);
      border-bottom: 1px solid var(--smp-border); white-space: nowrap;
    }
    .catalog-table thead th.num, .catalog-table tbody td.num { text-align: end; }
    .catalog-table thead th.actions-col, .catalog-table tbody td.actions-col { text-align: end; width: 144px; }
    .catalog-table tbody tr {
      border-bottom: 1px solid var(--smp-border-soft, var(--smp-border));
      cursor: pointer; transition: background 0.12s ease;
    }
    .catalog-table tbody tr:hover { background: var(--smp-surface-soft); }
    .catalog-table tbody tr.is-selected { background: var(--smp-primary-soft); }
    .catalog-table tbody tr.is-inactive { opacity: 0.65; }
    .catalog-table tbody td { padding: 7px 10px; vertical-align: middle; }

    .product-cell-inner { display: flex; align-items: center; gap: 10px; min-width: 210px; }
    .product-copy { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
    .product-name { font-size: 0.83rem; font-weight: 700; color: var(--smp-text); line-height: 1.25; }
    .sku-line, .sub-line { font-size: 0.72rem; color: var(--smp-muted); display: block; line-height: 1.3; }
    .mono-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.75rem; }
    .archived-badge {
      font-style: normal; font-size: 0.64rem; font-weight: 800; text-transform: uppercase;
      padding: 1px 5px; border-radius: 4px; background: var(--smp-danger-soft); color: var(--smp-danger);
      margin-inline-start: 4px;
    }
    .cat-badge {
      display: inline-block; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      padding: 2px 7px; border-radius: 6px; background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border); font-size: 0.72rem; font-weight: 700; color: var(--smp-text);
    }
    .unit-base { font-weight: 700; font-size: 0.76rem; color: var(--smp-text); }
    .cell-stock { white-space: nowrap; }
    .stock-qty { display: block; font-size: 0.86rem; font-weight: 800; color: var(--smp-text); }
    .stock-badge {
      display: inline-block; margin-top: 2px; padding: 1px 6px; border-radius: 999px;
      font-size: 0.66rem; font-weight: 800; white-space: nowrap;
    }
    .stock-badge.in-stock { background: var(--smp-success-soft); color: var(--smp-success); }
    .stock-badge.low-stock { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .stock-badge.out-stock { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .cell-price { white-space: nowrap; }
    .purchase-ref { font-size: 0.69rem; }
    .row-actions { display: inline-flex; align-items: center; gap: 4px; justify-content: flex-end; }
    .tabular { font-variant-numeric: tabular-nums; }

    /* COMPACT GRID VIEW */
    .catalog-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(228px, 1fr));
      gap: 12px; padding: 12px;
    }
    .grid-card {
      border: 1px solid var(--smp-border); border-radius: 10px;
      background: var(--smp-surface); overflow: hidden; cursor: pointer;
      display: flex; flex-direction: column; transition: border-color 0.15s, box-shadow 0.15s;
    }
    .grid-card:hover { border-color: var(--smp-primary); box-shadow: var(--smp-shadow-soft); }
    .grid-card.is-selected { border-color: var(--smp-primary); box-shadow: 0 0 0 2px var(--smp-primary-soft); }
    .card-media { position: relative; padding: 8px 8px 0; }
    .card-stock-pill { position: absolute; inset-block-start: 12px; inset-inline-start: 12px; z-index: 4; }
    .card-body { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 3px; flex: 1; }
    .card-cat { font-size: 0.68rem; font-weight: 700; color: var(--smp-primary); text-transform: uppercase; letter-spacing: 0.03em; }
    .card-title { margin: 0; font-size: 0.86rem; font-weight: 750; color: var(--smp-text); line-height: 1.25; }
    .card-meta { margin: 0; font-size: 0.72rem; color: var(--smp-muted); display: flex; gap: 5px; flex-wrap: wrap; }
    .card-footer {
      margin-top: auto; padding-top: 8px; border-top: 1px solid var(--smp-border-soft, var(--smp-border));
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
    }

    /* PAGINATION */
    .pager-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 12px; border-top: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
    }
    .pager-info { font-size: 0.76rem; font-weight: 700; color: var(--smp-muted); }
    .pager-actions { display: flex; gap: 6px; }

    /* DRAWER INTERNALS */
    .drawer-tabs {
      display: flex; gap: 4px; overflow-x: auto; padding-bottom: 6px;
      border-bottom: 1px solid var(--smp-border);
    }
    .drawer-tabs button {
      flex: 0 0 auto; padding: 6px 10px; border-radius: 7px;
      border: 1px solid transparent; background: transparent;
      color: var(--smp-muted); font-size: 0.74rem; font-weight: 750; cursor: pointer;
    }
    .drawer-tabs button:hover { background: var(--smp-surface-soft); color: var(--smp-text); }
    .drawer-tabs button.active {
      background: var(--smp-primary-soft); border-color: var(--smp-primary-soft); color: var(--smp-primary);
    }

    .drawer-section { display: grid; gap: 12px; }
    .drawer-hero {
      display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 12px;
      padding: 12px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface);
    }
    .hero-summary { display: flex; flex-direction: column; justify-content: center; gap: 6px; }
    .pill-row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .unit-pill {
      display: inline-block; padding: 2px 8px; border-radius: 999px;
      background: var(--smp-surface-soft); border: 1px solid var(--smp-border);
      font-size: 0.7rem; font-weight: 750; color: var(--smp-text);
    }
    .hero-price { font-size: 1.15rem; font-weight: 800; color: var(--smp-text); }
    .hero-stock { margin: 0; font-size: 0.78rem; color: var(--smp-muted); font-weight: 700; }

    .kv-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
      padding: 12px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface);
    }
    .kv-item { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .kv-item.wide { grid-column: 1 / -1; }
    .kv-item span { font-size: 0.68rem; font-weight: 750; color: var(--smp-muted); text-transform: uppercase; letter-spacing: 0.03em; }
    .kv-item strong { font-size: 0.82rem; color: var(--smp-text); overflow-wrap: anywhere; }
    .kv-item p { margin: 0; font-size: 0.8rem; color: var(--smp-text); line-height: 1.45; }

    .lifecycle-mini { display: flex; flex-wrap: wrap; gap: 6px; }
    .lifecycle-mini span {
      padding: 3px 9px; border-radius: 999px; font-size: 0.7rem; font-weight: 750;
      border: 1px solid var(--smp-border); background: var(--smp-surface); color: var(--smp-muted);
    }
    .lifecycle-mini span.done {
      border-color: var(--smp-success-soft); background: var(--smp-success-soft); color: var(--smp-success);
    }

    .ref-list, .supplier-list, .movement-list { display: grid; gap: 8px; }
    .ref-row, .supplier-row, .loc-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      padding: 9px 12px; border: 1px solid var(--smp-border); border-radius: 9px; background: var(--smp-surface);
    }
    .ref-type {
      padding: 2px 7px; border-radius: 5px; background: var(--smp-primary-soft); color: var(--smp-primary);
      font-size: 0.67rem; font-weight: 800; text-transform: uppercase;
    }
    .ref-source { color: var(--smp-muted); font-size: 0.74rem; margin-inline-start: auto; }
    .ref-primary {
      font-style: normal; padding: 1px 6px; border-radius: 999px;
      background: var(--smp-success-soft); color: var(--smp-success); font-size: 0.65rem; font-weight: 800;
    }
    .sup-meta { display: flex; flex-direction: column; align-items: flex-end; font-size: 0.78rem; color: var(--smp-muted); }
    .sup-meta strong { color: var(--smp-text); }
    .section-subtitle { margin: 4px 0 0; font-size: 0.76rem; font-weight: 800; text-transform: uppercase; color: var(--smp-muted); letter-spacing: 0.03em; }
    .unit-block { display: grid; gap: 6px; }
    .unit-block h5 { margin: 0; font-size: 0.78rem; font-weight: 800; color: var(--smp-text); }
    .loc-row small { display: block; color: var(--smp-muted); }
    .chip-wrap { display: flex; flex-wrap: wrap; gap: 6px; }
    .sector-row { display: grid; gap: 6px; }
    .sub-label { font-size: 0.7rem; font-weight: 800; text-transform: uppercase; color: var(--smp-muted); }

    .movement-row {
      display: flex; align-items: flex-start; gap: 10px;
      padding: 9px 12px; border: 1px solid var(--smp-border); border-radius: 9px; background: var(--smp-surface);
    }
    .mov-badge {
      padding: 2px 7px; border-radius: 6px; font-size: 0.66rem; font-weight: 800;
      text-transform: uppercase; min-width: 66px; text-align: center;
      background: var(--smp-surface-soft); color: var(--smp-text);
    }
    .mov-badge.in, .mov-badge.initialization, .mov-badge.initialisation { background: var(--smp-success-soft); color: var(--smp-success); }
    .mov-badge.out { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .mov-badge.transfer, .mov-badge.transfert { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .mov-info { display: flex; flex-direction: column; gap: 2px; font-size: 0.78rem; }
    .mov-info small { color: var(--smp-muted); font-size: 0.72rem; }

    .drawer-empty {
      padding: 18px; text-align: center; color: var(--smp-muted);
      border: 1px dashed var(--smp-border); border-radius: 10px; background: var(--smp-surface);
      font-size: 0.8rem;
    }

    @media (max-width: 1120px) {
      .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 640px) {
      .kpi-strip { grid-template-columns: 1fr; }
      .toolbar-select, .toolbar-select.compact { max-width: none; flex: 1 1 140px; }
      .drawer-hero { grid-template-columns: 1fr; }
      .kv-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class ProductsShellPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly session = inject(AuthSessionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly facade = inject(ProductFacadeService);
  readonly productsStore = inject(ProductsStore);
  readonly formatter = inject(UiFormatterService);
  readonly currencySvc = inject(CurrencyService);

  readonly Math = Math;
  readonly toUiUnit = toUiUnit;
  readonly trackByIndex = (i: number) => i;
  readonly trackById = (_: number, product: { id: string }) => product.id;
  readonly trackByCategoryId = (_: number, item: HierarchicalCategoryOption) => item.category.id;

  readonly selected = signal<ProductSummary | null>(null);
  readonly drawerOpen = signal(false);
  readonly drawerTab = signal<DrawerTab>('general');
  readonly viewMode = signal<CatalogViewMode>('table');

  readonly searchTerm = signal('');
  readonly selectedCategory = signal('');
  readonly selectedBrand = signal('');
  readonly selectedStockStatus = signal<'all' | 'instock' | 'low' | 'out'>('all');
  readonly sortPreset = signal<CatalogSortPreset>('recent');
  readonly scanFeedback = signal('');
  readonly scanState = signal<'idle' | 'found' | 'missing'>('idle');
  readonly catalogBrands = signal<CatalogBrandOption[]>([]);

  readonly isAdmin = computed(() => (this.session.role() ?? 'ADMIN') === 'ADMIN');
  readonly isAgent = computed(() => this.session.role() === 'AGENT');
  readonly hasActiveFilters = computed(() =>
    Boolean(
      this.searchTerm().trim()
      || this.selectedCategory()
      || this.selectedBrand()
      || this.selectedStockStatus() !== 'all'
      || this.sortPreset() !== 'recent'
    )
  );

  readonly hierarchicalCategories = computed<HierarchicalCategoryOption[]>(() => {
    const categories = this.productsStore.categories();
    const byParent = new Map<string | null, ProductCategory[]>();
    const knownIds = new Set(categories.map((c) => c.id));
    for (const cat of categories) {
      const parentKey = cat.parentId && knownIds.has(cat.parentId) ? cat.parentId : null;
      const list = byParent.get(parentKey) ?? [];
      list.push(cat);
      byParent.set(parentKey, list);
    }
    const result: HierarchicalCategoryOption[] = [];
    const visit = (parentId: string | null, depth: number) => {
      const children = (byParent.get(parentId) ?? []).sort((a, b) => a.name.localeCompare(b.name));
      for (const child of children) {
        const prefix = depth > 0 ? `${'— '.repeat(depth)}` : '';
        result.push({ category: child, depth, label: `${prefix}${child.name}` });
        visit(child.id, depth + 1);
      }
    };
    visit(null, 0);
    return result;
  });

  readonly brandOptions = computed<string[]>(() => {
    const set = new Set<string>();
    for (const b of this.catalogBrands()) {
      if (b.name?.trim()) set.add(b.name.trim());
    }
    for (const p of this.facade.products()) {
      const b = this.productBrand(p);
      if (b) set.add(b);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  readonly availableVisibleCount = computed(() =>
    this.facade.products().filter((p) => (p.stockTotal ?? 0) > 0 && String(p.status ?? '').toUpperCase() !== 'STOCK_FAIBLE').length
  );
  readonly lowVisibleCount = computed(() =>
    this.facade.products().filter((p) => (p.stockTotal ?? 0) > 0 && String(p.status ?? '').toUpperCase() === 'STOCK_FAIBLE').length
  );
  readonly outVisibleCount = computed(() =>
    this.facade.products().filter((p) => (p.stockTotal ?? 0) <= 0 || String(p.status ?? '').toUpperCase() === 'RUPTURE').length
  );
  readonly alertVisibleCount = computed(() => this.lowVisibleCount() + this.outVisibleCount());

  readonly lifecycle = computed(() => {
    const prod = this.selected();
    if (!prod) return { created: false, provisioned: false, priced: false, sold: false };
    const stock = prod.stockTotal ?? 0;
    const hasPrice = prod.salePriceAmount != null && prod.salePriceAmount.state !== 'ABSENT';
    const movements = this.productsStore.selectedMovements();
    const hasIn = movements.some((m) => ['IN', 'ENTREE', 'INITIALIZATION', 'INITIALISATION'].includes(String(m.type).toUpperCase())) || stock > 0;
    const hasOut = movements.some((m) => ['OUT', 'SORTIE'].includes(String(m.type).toUpperCase()));
    return { created: true, provisioned: hasIn, priced: hasPrice, sold: hasOut };
  });

  readonly drawerSubtitle = computed(() => {
    const prod = this.selected();
    if (!prod) return '';
    return [this.resolveCategoryName(prod.category, prod.categoryId), this.productBrand(prod)]
      .filter(Boolean)
      .join(' · ');
  });

  ngOnInit(): void {
    this.scanFeedback.set(this.translate.instant('products.shell.scan_feedback_idle'));
    this.productsStore.loadCategories();
    this.loadBrands();

    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.scanState() === 'idle') {
        this.scanFeedback.set(this.translate.instant('products.shell.scan_feedback_idle'));
      }
      this.cdr.markForCheck();
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const catId = params.get('categoryId');
      if (catId !== null && catId !== this.selectedCategory()) {
        this.selectedCategory.set(catId);
      }
      const q = params.get('q');
      if (q !== null && q !== this.searchTerm()) {
        this.searchTerm.set(q);
      }
      this.facade.updateQuery({ page: 0, pageSize: 12 });
      this.syncQueryAndLoad(0);
    });
  }

  private loadBrands(): void {
    this.http
      .get<CatalogBrandOption[]>(this.api.url('/catalog/brands'))
      .pipe(
        catchError(() => of([] as CatalogBrandOption[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((brands) => this.catalogBrands.set(brands ?? []));
  }

  load(): void {
    this.syncQueryAndLoad(this.facade.page());
    this.productsStore.loadCategories();
  }

  onSearchInput(term: string): void {
    this.searchTerm.set(term);
    this.syncQueryAndLoad(0);
  }

  onCategoryChange(categoryId: string): void {
    this.selectedCategory.set(categoryId);
    this.syncQueryAndLoad(0);
  }

  onBrandChange(brand: string): void {
    this.selectedBrand.set(brand);
    this.syncQueryAndLoad(0);
  }

  onStockStatusChange(status: 'all' | 'instock' | 'low' | 'out'): void {
    this.selectedStockStatus.set(status);
    this.syncQueryAndLoad(0);
  }

  onSortChange(preset: CatalogSortPreset): void {
    this.sortPreset.set(preset);
    this.syncQueryAndLoad(0);
  }

  changePage(page: number): void {
    this.syncQueryAndLoad(Math.max(0, page));
  }

  clearSearch(): void {
    this.searchTerm.set('');
    this.selectedCategory.set('');
    this.selectedBrand.set('');
    this.selectedStockStatus.set('all');
    this.sortPreset.set('recent');
    this.scanState.set('idle');
    this.scanFeedback.set(this.translate.instant('products.shell.scan_feedback_idle'));
    this.syncQueryAndLoad(0);
  }

  private syncQueryAndLoad(page: number): void {
    const sortMap: Record<CatalogSortPreset, { sortBy: string; sortOrder: 'ASC' | 'DESC' }> = {
      recent: { sortBy: 'dateCreation', sortOrder: 'DESC' },
      'name-asc': { sortBy: 'nom', sortOrder: 'ASC' },
      'name-desc': { sortBy: 'nom', sortOrder: 'DESC' },
      'price-asc': { sortBy: 'prixVente', sortOrder: 'ASC' },
      'price-desc': { sortBy: 'prixVente', sortOrder: 'DESC' },
      'stock-asc': { sortBy: 'stockTotal', sortOrder: 'ASC' },
      'stock-desc': { sortBy: 'stockTotal', sortOrder: 'DESC' },
    };
    const sort = sortMap[this.sortPreset()];
    this.facade.updateQuery({
      page,
      pageSize: 12,
      search: this.searchTerm().trim() || undefined,
      categoryId: this.selectedCategory() || undefined,
      brand: this.selectedBrand() || undefined,
      stockStatus: this.selectedStockStatus(),
      sort: sort.sortBy,
      direction: sort.sortOrder,
      sortBy: sort.sortBy,
      sortOrder: sort.sortOrder,
    });
    this.facade.reload();
  }

  scanOrSelect(): void {
    const term = this.searchTerm().trim();
    if (!term) return;
    this.facade.search(term, 0, this.facade.pageSize()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((page) => {
      const normalized = term.toLowerCase();
      const exact = page.content.find((p) =>
        [p.barcode, p.reference, p.designation, ...(p.references?.map((r) => r.code) ?? [])]
          .some((val) => (val ?? '').trim().toLowerCase() === normalized)
      );
      const match = exact ?? (page.content.length === 1 ? page.content[0] : null);
      if (match) {
        this.openDrawer(match);
        this.scanState.set('found');
        this.scanFeedback.set(this.translate.instant('products.shell.scan_found', { designation: match.designation }));
        return;
      }
      this.scanState.set('missing');
      this.scanFeedback.set(page.content.length
        ? this.translate.instant('products.shell.scan_proposals', { count: page.content.length })
        : this.translate.instant('products.shell.scan_not_found'));
    });
  }

  openDrawer(product: ProductSummary): void {
    this.selected.set({
      ...product,
      category: this.resolveCategoryName(product.category, product.categoryId),
    });
    this.drawerTab.set('general');
    this.drawerOpen.set(true);
    if (product.id) {
      this.productsStore.loadSelectedMovements(product.id);
    } else {
      this.productsStore.selectedMovements.set([]);
    }
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  navigateToDetail(product: ProductSummary): void {
    void this.router.navigate(['/app/products', product.id]);
  }

  unitLabel(unit?: string): string {
    return this.translate.instant(unitKey(unit));
  }

  totalLabel(): string {
    return this.formatter.total(this.facade.totalElements());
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

  resolveCategoryName(cat?: string, catId?: string): string {
    const key = catId || cat;
    if (!key) return '';
    const found = this.productsStore.categories().find((c) => c.id === key || c.name === key);
    return found?.name ?? (cat || '');
  }

  productBrand(product: ProductSummary): string {
    if (product.brandName?.trim()) return product.brandName.trim();
    const raw = product.attributs?.['brand'] ?? product.attributs?.['marque'];
    return typeof raw === 'string' ? raw.trim() : '';
  }

  secondaryRef(product: ProductSummary): string {
    const mfr = product.attributs?.['manufacturerRef'];
    const oem = product.attributs?.['oemRef'];
    if (typeof mfr === 'string' && mfr.trim()) return mfr.trim();
    if (typeof oem === 'string' && oem.trim()) return oem.trim();
    const alt = product.references?.find((r) => !r.isPrimary && r.code !== product.barcode && r.code !== product.reference);
    return alt?.code ?? '';
  }

  conditioningLine(product: ProductSummary): string {
    if (product.conditioningSummary?.length) return product.conditioningSummary[0];
    const units = product.unitHierarchy?.availableUnits ?? [];
    return units.length > 1 ? units.map((u) => this.unitLabel(u)).join(' · ') : '';
  }

  stockBadgeClass(product: ProductSummary): string {
    const status = String(product.status ?? '').toUpperCase();
    const total = product.stockTotal ?? 0;
    if (total <= 0 || status === 'RUPTURE') return 'out-stock';
    if (status === 'STOCK_FAIBLE') return 'low-stock';
    return 'in-stock';
  }

  stockBadgeLabel(product: ProductSummary): string {
    const cls = this.stockBadgeClass(product);
    if (cls === 'out-stock') return this.translate.instant('products.shell.status_out');
    if (cls === 'low-stock') return this.translate.instant('products.shell.status_low');
    return this.translate.instant('products.shell.status_instock');
  }

  secondaryAttrRefs(product: ProductSummary): Array<{ label: string; value: string }> {
    const keys: Array<{ key: string; label: string }> = [
      { key: 'manufacturerRef', label: this.translate.instant('products.shell.ref_manufacturer') },
      { key: 'oemRef', label: this.translate.instant('products.shell.ref_oem') },
      { key: 'supplierRef', label: this.translate.instant('products.shell.ref_supplier') },
    ];
    return keys
      .map((item) => ({ label: item.label, value: String(product.attributs?.[item.key] ?? '').trim() }))
      .filter((item) => Boolean(item.value));
  }

  attributeEntries(product: ProductSummary): Array<{ key: string; value: string }> {
    if (!product.attributs) return [];
    const ignored = new Set(['brand', 'marque', 'manufacturerRef', 'oemRef', 'supplierRef']);
    return Object.entries(product.attributs)
      .filter(([key, val]) => !ignored.has(key) && val != null && String(val).trim() !== '')
      .map(([key, val]) => ({ key, value: String(val) }));
  }

  stockByUnitKeys(): string[] {
    const p = this.selected();
    if (!p?.stockByUnit) return [];
    return Object.keys(p.stockByUnit).filter((k) => (p.stockByUnit![k]?.locations?.length ?? 0) > 0);
  }

  stockByUnitLocations(uKey: string): ProductLocationStock[] {
    return this.selected()?.stockByUnit?.[uKey]?.locations ?? [];
  }
}
