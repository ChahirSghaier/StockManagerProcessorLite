import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { BarcodeScannerService } from '../../../core/services/barcode-scanner.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { SmpPaginationComponent } from '../../../shared/ui/smp-pagination.component';
import { AdaptivePanelMode, SmpAdaptiveSidePanelComponent } from '../../../shared/ui/adaptive-side-panel.component';
import { CategoryRepository } from '../../products/data/category.repository';
import { ProductRepository } from '../../products/data/product.repository';
import { ProductCategory } from '../../products/models/category.model';
import { ProductImageCarouselComponent } from '../../products/components/product-image-carousel.component';
import { resolveProductSalePrice } from '../../products/models/product-sale-price.util';
import { ProductSummary, toBackendUnit, toUiUnit, unitKey } from '../../products/models/product.model';
import { InvoicePageSkeletonComponent } from '../components/invoice-page-skeleton.component';
import { SessionContextBannerComponent } from '../components/session-context-banner.component';
import { InvoiceLineDraft } from '../models/invoice.model';
import { InvoiceFacade } from '../services/domain/invoice-facade.service';
import { InvoiceKeyboardShortcutsService } from '../services/invoice-keyboard-shortcuts.service';

type StockFilter = 'all' | 'instock' | 'low' | 'out';
type ViewMode = 'grid' | 'list';

interface UnitChoice {
  unit: string;
  label: string;
  factorToBase: number;
  priceLabel: string;
  available: boolean;
  isDefault: boolean;
  availableStock: number | null;
}

const VIEW_MODE_KEY = 'smp.sales_catalog.view_mode';

@Component({
  selector: 'app-sales-product-catalog-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    SmpPaginationComponent,
    InvoicePageSkeletonComponent,
    SessionContextBannerComponent,
    ProductImageCarouselComponent,
    SmpAdaptiveSidePanelComponent,
  ],
  template: `
    <app-invoice-page-skeleton *ngIf="facade.loading()" />

    <section class="catalog-shell" *ngIf="!facade.loading()">
      <app-session-context-banner />

      <!-- Compact B2B Header -->
      <header class="catalog-header">
        <div class="header-copy">
          <h1>{{ 'catalog_ui.title' | translate }}</h1>
          <span class="header-count tabular" *ngIf="!loading()">
            {{ totalElements() }} {{ 'catalog_ui.results_suffix' | translate }}
          </span>
        </div>
        <div class="header-actions">
          <a class="btn btn-ghost" routerLink="/app/invoices/history">{{ 'nav.invoiceHistory' | translate }}</a>
          <a *ngIf="canSell()" class="btn btn-ghost" routerLink="/app/invoices/quick-sale">{{ 'catalog_ui.quick_sale_link' | translate }}</a>
          <button
            *ngIf="canSell()"
            type="button"
            class="btn btn-primary"
            (click)="onHeaderCartClick()"
          >
            {{ 'catalog_ui.open_cart' | translate }}
            <span class="btn-count tabular" *ngIf="cartQuantity() > 0">{{ cartQuantity() }}</span>
          </button>
          <a *ngIf="!canSell()" class="btn btn-warning" routerLink="/app/pos-management/daily-session">
            {{ 'workspaces.shell.open_session_cta' | translate }}
          </a>
        </div>
      </header>

      <!-- Errors -->
      <div class="alert-bar alert-danger" *ngIf="selectionError()" role="alert" aria-live="assertive">
        <span>{{ selectionError() }}</span>
        <button type="button" class="alert-dismiss" (click)="selectionError.set(null)" aria-label="Dismiss">×</button>
      </div>
      <div class="alert-bar alert-danger" *ngIf="facade.error() as err" role="alert" aria-live="assertive">
        <span>{{ err }}</span>
      </div>
      <div class="alert-bar alert-info" *ngIf="facade.createdInvoice()">
        <span>{{ 'invoices.sale_page.catalog_invoice_created' | translate }}</span>
        <div class="alert-actions">
          <a class="text-link" routerLink="/app/invoices/sale/cart">{{ 'invoices.sale_page.cart_title' | translate }}</a>
          <button type="button" class="btn btn-ghost btn-xs" (click)="facade.newSale()">{{ 'catalog_ui.new_sale' | translate }}</button>
        </div>
      </div>

      <!-- Adaptive Workspace (Mode A: docked / Mode B: compact / Mode C: drawer / Empty: slim bar) -->
      <app-smp-adaptive-side-panel
        [hasContent]="hasCartContent()"
        [panelWidth]="320"
        [minMainWidth]="740"
        [minMainWidthSidebarOpen]="880"
        [gap]="14"
        [open]="cartDrawerOpen()"
        [drawerTitle]="'catalog_ui.cart_title' | translate"
        [closeLabel]="'common.close' | translate"
        [collapseLabel]="'catalog_ui.collapse_cart' | translate"
        (openChange)="cartDrawerOpen.set($event)"
        (modeChange)="panelMode.set($event)"
      >
        <!-- PRIMARY WORKSPACE: Search, Categories, Stock Filter, Product Browser -->
        <div panelMain class="browser-col">
          <!-- Search + Stock Filter + View Switcher -->
          <div class="toolbar">
            <div class="search-field">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                #searchInput
                type="search"
                [ngModel]="searchTerm()"
                (ngModelChange)="onSearchChange($event)"
                (keydown)="onSearchKeydown($event)"
                autocomplete="off"
                [placeholder]="'catalog_ui.search_ph' | translate"
                [attr.aria-label]="'catalog_ui.search_ph' | translate"
              />
              <kbd class="kbd-hint">F2</kbd>
              <button *ngIf="searchTerm()" type="button" class="clear-btn" (click)="clearSearch()" [attr.aria-label]="'products.business_search.clear_btn' | translate">×</button>
            </div>

            <button type="button" class="btn btn-secondary scan-btn" (click)="confirmScan()" [disabled]="loading()">
              {{ 'products.business_search.scan_btn' | translate }}
            </button>

            <div class="view-toggle" role="group" [attr.aria-label]="'catalog_ui.view_mode' | translate">
              <button type="button" [class.active]="viewMode() === 'grid'" (click)="setViewMode('grid')" [title]="'catalog_ui.view_grid' | translate">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true">
                  <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
                </svg>
              </button>
              <button type="button" [class.active]="viewMode() === 'list'" (click)="setViewMode('list')" [title]="'catalog_ui.view_list' | translate">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true">
                  <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" />
                  <line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
                </svg>
              </button>
            </div>
          </div>

          <!-- Filter Row: Categories + Stock status -->
          <div class="filter-bar">
            <nav class="cat-rail" [attr.aria-label]="'catalog_ui.categories' | translate">
              <button type="button" class="cat-tab" [class.active]="!selectedCategoryId()" (click)="selectCategory('')">
                {{ 'catalog_ui.all_categories' | translate }}
              </button>
              <button
                *ngFor="let cat of categories(); trackBy: trackByCategory"
                type="button"
                class="cat-tab"
                [class.active]="selectedCategoryId() === cat.id"
                (click)="selectCategory(cat.id)"
              >
                <span>{{ cat.name }}</span>
                <small class="cat-count tabular" *ngIf="cat.productsCount">{{ cat.productsCount }}</small>
              </button>
            </nav>

            <div class="stock-filter" role="group" [attr.aria-label]="'catalog_ui.stock_filter' | translate">
              <button *ngFor="let opt of stockFilters" type="button" [class.active]="stockStatus() === opt" (click)="selectStockFilter(opt)">
                {{ ('catalog_ui.stock_' + opt) | translate }}
              </button>
            </div>
          </div>

          <!-- Scan Feedback -->
          <div class="feedback-line" *ngIf="scanFeedback()" [class.tone-ok]="scanFeedbackTone() === 'ok'" [class.tone-warn]="scanFeedbackTone() === 'warn'">
            {{ scanFeedback() }}
          </div>

          <!-- Error / Loading / Empty -->
          <div class="state-box" *ngIf="loadError()">
            <p>{{ 'invoices.sale_page.catalog_error' | translate }}</p>
            <button type="button" class="btn btn-secondary btn-sm" (click)="loadProducts(page())">{{ 'common.retry' | translate }}</button>
          </div>

          <div class="loading-grid" *ngIf="loading() && !products().length">
            <div class="skel-card" *ngFor="let _ of skeletons"></div>
          </div>

          <div class="state-box" *ngIf="!loading() && !loadError() && !products().length">
            <p>{{ 'catalog_ui.empty' | translate }}</p>
            <button *ngIf="hasActiveFilters()" type="button" class="btn btn-ghost btn-sm" (click)="resetFilters()">
              {{ 'catalog_ui.reset_filters' | translate }}
            </button>
          </div>

          <!-- GRID VIEW (compact, crisp, flat ERP cards) -->
          <div class="product-grid" *ngIf="!loadError() && products().length && viewMode() === 'grid'" [class.is-loading]="loading()">
            <article
              *ngFor="let p of products(); trackBy: trackByProduct"
              class="prod-card"
              [class.in-cart]="inCartQty(p.id) > 0"
              [class.out-of-stock]="productStockState(p) === 'out'"
            >
              <div class="pc-media">
                <app-product-image-carousel
                  [productId]="p.id"
                  [imageIds]="p.imageIds"
                  [alt]="p.designation"
                  [height]="124"
                  [size]="320"
                  [autoRotate]="true"
                />
                <span class="pc-cart-count tabular" *ngIf="inCartQty(p.id) > 0" [title]="'catalog_ui.in_cart' | translate">
                  ×{{ inCartQty(p.id) }}
                </span>
              </div>
              <div class="pc-head">
                <strong class="pc-title" [title]="p.designation">{{ p.designation }}</strong>
                <div class="pc-meta">
                  <span class="tabular">{{ p.reference || p.barcode || '—' }}</span>
                  <ng-container *ngIf="p.category">
                    <span aria-hidden="true">·</span>
                    <span>{{ p.category }}</span>
                  </ng-container>
                </div>
              </div>

              <!-- Conditioning / Unit Selector with conversion factor -->
              <div class="pc-units" *ngIf="unitChoices(p).length > 1; else singleUnit">
                <button
                  *ngFor="let u of unitChoices(p)"
                  type="button"
                  class="unit-opt"
                  [class.active]="selectedUnit(p) === u.unit"
                  [disabled]="!u.available"
                  (click)="setSelectedUnit(p.id, u.unit)"
                >
                  <span>{{ u.label }}</span>
                  <small *ngIf="u.factorToBase > 1" class="tabular">×{{ u.factorToBase }}</small>
                </button>
              </div>
              <ng-template #singleUnit>
                <div class="pc-unit-single">
                  <span>{{ activeUnitChoice(p)?.label || unitDisplay(p.unit) }}</span>
                  <small *ngIf="p.conditioningSummary?.length" class="pc-cond">{{ p.conditioningSummary?.[0] }}</small>
                </div>
              </ng-template>

              <!-- Price & Real Stock -->
              <div class="pc-metrics">
                <div class="pc-price">
                  <span class="metric-label">{{ 'catalog_ui.price_ttc' | translate }}</span>
                  <strong class="tabular">{{ activeUnitChoice(p)?.available ? activeUnitChoice(p)?.priceLabel : ('invoices.business_item.price_unavailable' | translate) }}</strong>
                </div>
                <div class="pc-stock" [ngClass]="'st-' + productStockState(p)">
                  <span class="metric-label">{{ 'catalog_ui.available' | translate }}</span>
                  <strong class="tabular">{{ stockLabel(p) }}</strong>
                  <small class="pc-overstock" *ngIf="exceedsStock(p)">{{ 'catalog_ui.stock_exceeded' | translate }}</small>
                </div>
              </div>

              <!-- Qty stepper + Quick Add -->
              <div class="pc-actions">
                <div class="qty-stepper">
                  <button type="button" (click)="stepQty(p.id, -1)" [disabled]="!canSell() || draftQty(p.id) <= 1" aria-label="-">−</button>
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    class="tabular"
                    [disabled]="!canSell()"
                    [ngModel]="draftQty(p.id)"
                    (ngModelChange)="setDraftQty(p.id, $event)"
                    [attr.aria-label]="'products.business_search.catalog_quantity' | translate"
                  />
                  <button type="button" (click)="stepQty(p.id, 1)" [disabled]="!canSell()" aria-label="+">+</button>
                </div>
                <button
                  type="button"
                  class="btn btn-add"
                  [class.btn-primary]="canSell()"
                  [class.btn-muted]="!canSell()"
                  [disabled]="!canAddProduct(p)"
                  [attr.title]="!canSell() ? ('sessions_ui.cockpit.session_required_hint' | translate) : null"
                  (click)="addProduct(p)"
                >
                  {{ !canSell() ? ('catalog_ui.session_required_short' | translate) : isAgentOutOfStock(p) ? ('catalog_ui.stock_out' | translate) : ('catalog_ui.add_btn' | translate) }}
                </button>
              </div>
            </article>
          </div>

          <!-- LIST VIEW (ultra-dense B2B table) -->
          <div class="table-wrap" *ngIf="!loadError() && products().length && viewMode() === 'list'" [class.is-loading]="loading()">
            <table class="erp-table">
              <thead>
                <tr>
                  <th scope="col">{{ 'catalog_ui.col_ref' | translate }}</th>
                  <th scope="col">{{ 'catalog_ui.col_product' | translate }}</th>
                  <th scope="col">{{ 'catalog_ui.col_unit' | translate }}</th>
                  <th scope="col" class="num">{{ 'catalog_ui.col_stock' | translate }}</th>
                  <th scope="col" class="num">{{ 'catalog_ui.col_price' | translate }}</th>
                  <th scope="col" class="end">{{ 'catalog_ui.col_action' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let p of products(); trackBy: trackByProduct" [class.in-cart]="inCartQty(p.id) > 0">
                  <td class="tabular ref-cell">{{ p.reference || p.barcode || '—' }}</td>
                  <td>
                    <div class="tbl-prod-row">
                      <app-product-image-carousel
                        [productId]="p.id"
                        [imageIds]="p.imageIds"
                        [alt]="p.designation"
                        [staticOnly]="true"
                        [thumbSize]="36"
                      />
                      <div class="tbl-prod">
                        <strong>{{ p.designation }}</strong>
                        <small *ngIf="p.category">{{ p.category }}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <select
                      *ngIf="unitChoices(p).length > 1; else tblSingleUnit"
                      class="tbl-select"
                      [ngModel]="selectedUnit(p)"
                      (ngModelChange)="setSelectedUnit(p.id, $event)"
                      [attr.aria-label]="'products.business_search.catalog_unit' | translate"
                    >
                      <option *ngFor="let u of unitChoices(p)" [value]="u.unit" [disabled]="!u.available">
                        {{ u.label }}{{ u.factorToBase > 1 ? ' (×' + u.factorToBase + ')' : '' }}
                      </option>
                    </select>
                    <ng-template #tblSingleUnit>
                      <span class="tbl-unit">{{ activeUnitChoice(p)?.label || unitDisplay(p.unit) }}</span>
                    </ng-template>
                  </td>
                  <td class="num tabular">
                    <span class="stock-txt" [ngClass]="'st-' + productStockState(p)">{{ stockLabel(p) }}</span>
                    <small class="pc-overstock tbl-overstock" *ngIf="exceedsStock(p)">{{ 'catalog_ui.stock_exceeded' | translate }}</small>
                  </td>
                  <td class="num tabular strong">
                    {{ activeUnitChoice(p)?.available ? activeUnitChoice(p)?.priceLabel : '—' }}
                  </td>
                  <td class="end">
                    <div class="tbl-add-row">
                      <span class="tbl-incart tabular" *ngIf="inCartQty(p.id) > 0">×{{ inCartQty(p.id) }}</span>
                      <div class="qty-stepper compact">
                        <button type="button" (click)="stepQty(p.id, -1)" [disabled]="!canSell() || draftQty(p.id) <= 1" aria-label="-">−</button>
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          class="tabular"
                          [disabled]="!canSell()"
                          [ngModel]="draftQty(p.id)"
                          (ngModelChange)="setDraftQty(p.id, $event)"
                        />
                        <button type="button" (click)="stepQty(p.id, 1)" [disabled]="!canSell()" aria-label="+">+</button>
                      </div>
                      <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        [disabled]="!canAddProduct(p)"
                        [attr.title]="!canSell() ? ('sessions_ui.cockpit.session_required_hint' | translate) : null"
                        (click)="addProduct(p)"
                      >
                        +
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <app-smp-pagination
            *ngIf="totalPages() > 1"
            [page]="page()"
            [totalPages]="totalPages()"
            [totalElements]="totalElements()"
            [pageSize]="pageSize"
            (pageChange)="loadProducts($event)"
          />
        </div>

        <!-- COMPACT BAR SUMMARY (Mode B & Empty) -->
        <ng-container panelCompactSummary>
          <ng-container *ngIf="hasCartContent(); else emptySummary">
            <span class="compact-title">
              {{ 'catalog_ui.cart_title' | translate }}
              <span class="compact-sep" aria-hidden="true">·</span>
              <span class="tabular">{{ cartQuantity() }} {{ 'catalog_ui.items_suffix' | translate }}</span>
            </span>
            <strong class="compact-total tabular">{{ formatMoney(facade.totalTTC()) }}</strong>
          </ng-container>
          <ng-template #emptySummary>
            <span class="compact-empty-title">{{ 'catalog_ui.cart_empty' | translate }}</span>
            <span class="compact-empty-hint">{{ 'catalog_ui.empty_bar_hint' | translate }}</span>
          </ng-template>
        </ng-container>

        <ng-container panelCompactActions>
          <ng-container *ngIf="hasCartContent()">
            <button type="button" class="btn btn-secondary btn-sm" (click)="cartDrawerOpen.set(true)">
              {{ 'catalog_ui.open_drawer' | translate }}
            </button>
            <a *ngIf="canSell()" class="btn btn-primary btn-sm" routerLink="/app/invoices/sale/cart">
              {{ (facade.createdInvoice() ? 'catalog_ui.view_invoice' : 'catalog_ui.open_cart_and_pay') | translate }}
            </a>
          </ng-container>
          <a *ngIf="!hasCartContent() && !canSell()" class="btn btn-warning btn-sm" routerLink="/app/pos-management/daily-session">
            {{ 'workspaces.shell.open_session_cta' | translate }}
          </a>
        </ng-container>

        <!-- SINGLE ADAPTIVE PANEL (Mode A: Docked / Mode C: Drawer) -->
        <div panelHeader class="cart-head-inner">
          <div class="cart-head-copy">
            <h2>{{ 'catalog_ui.cart_title' | translate }}</h2>
            <span class="cart-sub tabular">{{ facade.lines().length }} {{ 'catalog_ui.lines_suffix' | translate }} · {{ cartQuantity() }} {{ 'catalog_ui.items_suffix' | translate }}</span>
          </div>
          <button
            *ngIf="facade.lines().length && !facade.createdInvoice()"
            type="button"
            class="clear-cart-btn"
            [class.confirming]="confirmClearCart()"
            (click)="onClearCartClick()"
          >
            {{ (confirmClearCart() ? 'catalog_ui.confirm_clear' : 'catalog_ui.clear_cart') | translate }}
          </button>
        </div>

        <ng-container panelBody>
          <div class="cart-empty" *ngIf="!facade.lines().length">
            <p>{{ 'catalog_ui.cart_empty' | translate }}</p>
            <small>{{ 'catalog_ui.cart_empty_hint' | translate }}</small>
          </div>

          <div class="cart-line" *ngFor="let line of facade.lines(); let i = index; trackBy: trackByLine">
            <div class="cl-head-grid">
              <app-product-image-carousel
                *ngIf="line.productId"
                [productId]="line.productId"
                [alt]="line.designation"
                [staticOnly]="true"
                [thumbSize]="36"
              />
              <div class="cl-main">
                <div class="cl-title-row">
                  <strong [title]="line.designation">{{ line.designation }}</strong>
                  <button
                    *ngIf="!facade.createdInvoice()"
                    type="button"
                    class="cl-remove"
                    (click)="facade.removeLine(i)"
                    [attr.aria-label]="'common.delete' | translate"
                  >×</button>
                </div>
                <span class="cl-meta">
                  {{ unitDisplay(line.unit) }}
                  <span *ngIf="lineStockIssue(line)" class="cl-warn">· {{ lineStockIssue(line)! | translate }}</span>
                </span>
              </div>
            </div>
            <div class="cl-foot">
              <div class="qty-stepper compact" *ngIf="!facade.createdInvoice()">
                <button type="button" (click)="facade.decrementLineQuantity(i)" [disabled]="line.quantity <= 1" aria-label="-">−</button>
                <span class="cl-qty tabular">{{ line.quantity }}</span>
                <button type="button" (click)="facade.incrementLineQuantity(i)" aria-label="+">+</button>
              </div>
              <span class="cl-qty tabular" *ngIf="facade.createdInvoice()">×{{ line.quantity }}</span>
              <strong class="cl-total tabular">{{ formatMoney(facade.lineTotal(line)) }}</strong>
            </div>
          </div>
        </ng-container>

        <ng-container panelFooter>
          <div class="cart-total-row">
            <span>{{ 'catalog_ui.total_ttc' | translate }}</span>
            <strong class="tabular">{{ formatMoney(facade.totalTTC()) }}</strong>
          </div>
          <a
            *ngIf="canSell()"
            class="btn btn-primary btn-checkout"
            [class.disabled-link]="!facade.lines().length && !facade.createdInvoice()"
            routerLink="/app/invoices/sale/cart"
            (click)="cartDrawerOpen.set(false)"
          >
            {{ (facade.createdInvoice() ? 'catalog_ui.view_invoice' : 'catalog_ui.go_to_cart') | translate }}
          </a>
          <a *ngIf="!canSell()" class="btn btn-warning btn-checkout" routerLink="/app/pos-management/daily-session">
            {{ 'catalog_ui.open_session_to_sell' | translate }}
          </a>
        </ng-container>
      </app-smp-adaptive-side-panel>
    </section>
  `,
  styles: [`
    .catalog-shell { display: grid; gap: 12px; min-width: 0; max-width: 1680px; margin-inline: auto; }
    .catalog-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .header-copy { display: flex; align-items: baseline; gap: 10px; }
    h1 { margin: 0; font-size: 1.35rem; font-weight: 700; letter-spacing: -0.025em; color: var(--smp-text); }
    h2 { margin: 0; font-size: 0.96rem; font-weight: 700; color: var(--smp-text); }
    .header-count { font-size: 0.82rem; color: var(--smp-muted); font-weight: 500; }
    .header-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }

    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 34px; padding-inline: 12px; border-radius: 8px; font: inherit; font-size: 0.82rem; font-weight: 600; text-decoration: none; cursor: pointer; white-space: nowrap; border: 1px solid transparent; transition: background 120ms ease, border-color 120ms ease; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-sm { height: 30px; padding-inline: 10px; font-size: 0.78rem; }
    .btn-xs { height: 26px; padding-inline: 8px; font-size: 0.75rem; }
    .btn-primary { background: var(--smp-primary); color: #fff; }
    .btn-primary:hover:not(:disabled) { background: var(--smp-primary-deep, var(--smp-primary-hover)); }
    .btn-secondary { background: var(--smp-surface); border-color: var(--smp-border-strong); color: var(--smp-text); }
    .btn-secondary:hover:not(:disabled) { background: var(--smp-surface-soft); }
    .btn-ghost { background: transparent; border-color: var(--smp-border); color: var(--smp-text-secondary); }
    .btn-ghost:hover:not(:disabled) { background: var(--smp-surface-soft); color: var(--smp-text); }
    .btn-warning { background: color-mix(in srgb, var(--smp-warning) 16%, var(--smp-surface)); border-color: color-mix(in srgb, var(--smp-warning) 45%, var(--smp-border)); color: var(--smp-warning-deep, #92400e); }
    .btn-muted { background: var(--smp-surface-soft); border-color: var(--smp-border); color: var(--smp-muted); }
    .btn-count { background: rgba(255,255,255,.22); border-radius: 6px; padding: 1px 6px; font-size: 0.75rem; }

    .alert-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: 8px; font-size: 0.83rem; font-weight: 500; border: 1px solid var(--smp-border); }
    .alert-danger { background: var(--smp-danger-soft); border-color: color-mix(in srgb, var(--smp-danger) 35%, transparent); color: var(--smp-danger); }
    .alert-info { background: var(--smp-primary-soft); border-color: color-mix(in srgb, var(--smp-primary) 30%, transparent); color: var(--smp-text); }
    .alert-dismiss { border: 0; background: transparent; color: inherit; font-size: 1.1rem; cursor: pointer; padding-inline: 4px; }
    .alert-actions { display: flex; align-items: center; gap: 10px; }
    .text-link { color: var(--smp-primary); font-weight: 600; text-decoration: none; }
    .text-link:hover { text-decoration: underline; }

    .browser-col { display: grid; gap: 10px; min-width: 0; }

    .toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; min-width: 0; }
    .search-field { position: relative; flex: 1 1 240px; min-width: 0; display: flex; align-items: center; gap: 8px; height: 38px; padding-inline: 12px; border: 1px solid var(--smp-border-strong); border-radius: 8px; background: var(--smp-surface); }
    .search-field:focus-within { border-color: var(--smp-primary); box-shadow: 0 0 0 3px var(--smp-primary-soft); }
    .search-field svg { color: var(--smp-muted); flex-shrink: 0; }
    .search-field input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--smp-text); font: inherit; font-size: 0.875rem; outline: none; }
    .kbd-hint { font-family: inherit; font-size: 0.68rem; font-weight: 600; color: var(--smp-muted); padding: 2px 5px; border: 1px solid var(--smp-border); border-radius: 4px; background: var(--smp-surface-soft); }
    .clear-btn { border: 0; background: transparent; color: var(--smp-muted); font-size: 1rem; cursor: pointer; padding: 0 2px; line-height: 1; }
    .scan-btn { height: 38px; }

    .view-toggle { display: inline-flex; border: 1px solid var(--smp-border); border-radius: 8px; overflow: hidden; background: var(--smp-surface); height: 38px; }
    .view-toggle button { width: 36px; border: 0; background: transparent; color: var(--smp-muted); cursor: pointer; display: grid; place-items: center; }
    .view-toggle button.active { background: var(--smp-primary-soft); color: var(--smp-primary); }

    .filter-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-bottom: 6px; border-bottom: 1px solid var(--smp-border-soft); min-width: 0; }
    .cat-rail { display: flex; align-items: center; gap: 4px; overflow-x: auto; max-width: 100%; min-width: 0; flex: 1 1 280px; padding-bottom: 2px; }
    .cat-tab { display: inline-flex; align-items: center; gap: 5px; height: 30px; padding-inline: 10px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--smp-text-secondary); font: inherit; font-size: 0.8rem; font-weight: 500; cursor: pointer; white-space: nowrap; }
    .cat-tab:hover { background: var(--smp-surface-soft); color: var(--smp-text); }
    .cat-tab.active { background: var(--smp-surface); border-color: var(--smp-border-strong); color: var(--smp-text); font-weight: 600; }
    .cat-count { font-size: 0.7rem; color: var(--smp-muted); }

    .stock-filter { display: inline-flex; border: 1px solid var(--smp-border); border-radius: 7px; overflow: hidden; background: var(--smp-surface); }
    .stock-filter button { height: 28px; padding-inline: 9px; border: 0; border-inline-end: 1px solid var(--smp-border-soft); background: transparent; color: var(--smp-muted); font: inherit; font-size: 0.75rem; font-weight: 500; cursor: pointer; white-space: nowrap; }
    .stock-filter button:last-child { border-inline-end: 0; }
    .stock-filter button.active { background: var(--smp-primary-soft); color: var(--smp-primary); font-weight: 600; }

    .feedback-line { font-size: 0.78rem; font-weight: 600; color: var(--smp-muted); }
    .feedback-line.tone-ok { color: var(--smp-success-deep, var(--smp-success)); }
    .feedback-line.tone-warn { color: var(--smp-warning-deep, #b45309); }

    .state-box { padding: 28px; text-align: center; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); color: var(--smp-muted); display: grid; gap: 10px; justify-items: center; }
    .state-box p { margin: 0; font-size: 0.88rem; }

    .loading-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 224px), 1fr)); gap: 10px; }
    .skel-card { height: 228px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface-soft); }

    /* Compact flat ERP Product Grid */
    .product-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 224px), 1fr)); gap: 10px; min-width: 0; }
    .product-grid.is-loading, .table-wrap.is-loading { opacity: 0.65; pointer-events: none; }
    .prod-card { display: grid; grid-template-rows: auto auto auto auto auto; gap: 8px; padding: 10px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); transition: border-color 120ms ease; min-width: 0; overflow: hidden; }
    .prod-card:hover { border-color: var(--smp-border-strong); }
    .prod-card.in-cart { border-color: color-mix(in srgb, var(--smp-primary) 55%, var(--smp-border)); }
    .prod-card.out-of-stock { opacity: 0.78; }

    .pc-media { position: relative; min-width: 0; }
    .pc-head { display: grid; gap: 2px; min-width: 0; }
    .pc-title { font-size: 0.86rem; font-weight: 600; color: var(--smp-text); line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .pc-meta { display: flex; flex-wrap: wrap; gap: 5px; font-size: 0.72rem; color: var(--smp-muted); }
    .pc-cart-count { position: absolute; inset-block-start: 6px; inset-inline-start: 6px; z-index: 4; padding: 1px 6px; border-radius: 5px; background: var(--smp-primary); color: #fff; font-size: 0.7rem; font-weight: 700; pointer-events: none; }

    .pc-units { display: flex; flex-wrap: wrap; gap: 4px; }
    .unit-opt { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding-inline: 7px; border: 1px solid var(--smp-border); border-radius: 5px; background: var(--smp-surface-soft); color: var(--smp-text-secondary); font: inherit; font-size: 0.72rem; font-weight: 500; cursor: pointer; }
    .unit-opt small { color: var(--smp-muted); font-size: 0.68rem; }
    .unit-opt.active { border-color: var(--smp-primary); background: var(--smp-primary-soft); color: var(--smp-primary); font-weight: 600; }
    .unit-opt.active small { color: var(--smp-primary); }
    .unit-opt:disabled { opacity: 0.45; cursor: not-allowed; }
    .pc-unit-single { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: 0.74rem; color: var(--smp-text-secondary); min-height: 24px; }
    .pc-cond { color: var(--smp-muted); font-size: 0.7rem; }

    .pc-metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding-top: 7px; border-top: 1px solid var(--smp-border-soft); }
    .pc-price, .pc-stock { display: grid; gap: 1px; }
    .pc-stock { text-align: end; }
    .metric-label { font-size: 0.66rem; color: var(--smp-muted); font-weight: 500; text-transform: uppercase; letter-spacing: 0.03em; }
    .pc-price strong { font-size: 0.9rem; font-weight: 700; color: var(--smp-text); }
    .pc-stock strong { font-size: 0.8rem; font-weight: 600; }
    .pc-overstock { font-size: 0.68rem; font-weight: 600; color: var(--smp-danger); }
    .tbl-overstock { display: block; margin-top: 1px; }
    .st-available { color: var(--smp-success-deep, var(--smp-success)); }
    .st-low { color: var(--smp-warning-deep, #b45309); }
    .st-out { color: var(--smp-danger); }
    .st-unknown { color: var(--smp-muted); }

    .pc-actions { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 6px; align-items: center; }
    .qty-stepper { display: grid; grid-template-columns: 26px minmax(0, 1fr) 26px; align-items: center; height: 32px; border: 1px solid var(--smp-border-strong); border-radius: 7px; background: var(--smp-surface); overflow: hidden; }
    .qty-stepper.compact { grid-template-columns: 24px minmax(28px, 1fr) 24px; height: 26px; }
    .qty-stepper button { height: 100%; border: 0; background: var(--smp-surface-soft); color: var(--smp-text); cursor: pointer; font-weight: 600; font-size: 0.85rem; }
    .qty-stepper button:disabled { opacity: 0.4; cursor: not-allowed; }
    .qty-stepper input { width: 100%; min-width: 0; border: 0; background: transparent; color: var(--smp-text); text-align: center; font: inherit; font-size: 0.78rem; font-weight: 600; outline: none; -moz-appearance: textfield; }
    .qty-stepper input::-webkit-outer-spin-button, .qty-stepper input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
    .btn-add { height: 32px; padding-inline: 10px; font-size: 0.78rem; }

    /* Dense B2B List Table */
    .table-wrap { border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); overflow-x: auto; }
    .erp-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    .erp-table th { text-align: start; padding: 9px 10px; font-size: 0.72rem; font-weight: 600; color: var(--smp-muted); border-bottom: 1px solid var(--smp-border); background: var(--smp-surface-soft); white-space: nowrap; }
    .erp-table td { padding: 8px 10px; border-bottom: 1px solid var(--smp-border-soft); color: var(--smp-text-secondary); vertical-align: middle; }
    .erp-table tbody tr:last-child td { border-bottom: none; }
    .erp-table tbody tr.in-cart { background: color-mix(in srgb, var(--smp-primary) 4%, var(--smp-surface)); }
    .erp-table .num, .erp-table .end { text-align: end; }
    .erp-table .strong { font-weight: 700; color: var(--smp-text); }
    .ref-cell { font-size: 0.76rem; color: var(--smp-muted); white-space: nowrap; }
    .tbl-prod-row { display: flex; align-items: center; gap: 9px; min-width: 0; }
    .tbl-prod { display: grid; gap: 1px; min-width: 0; }
    .tbl-prod strong { color: var(--smp-text); font-weight: 600; }
    .tbl-prod small { color: var(--smp-muted); font-size: 0.72rem; }
    .tbl-select { height: 28px; padding-inline: 6px; border: 1px solid var(--smp-border-strong); border-radius: 6px; background: var(--smp-surface); color: var(--smp-text); font: inherit; font-size: 0.76rem; }
    .tbl-unit { font-size: 0.78rem; }
    .stock-txt { font-weight: 600; white-space: nowrap; }
    .tbl-add-row { display: inline-flex; align-items: center; gap: 6px; justify-content: flex-end; }
    .tbl-incart { font-size: 0.74rem; font-weight: 700; color: var(--smp-primary); }

    /* Adaptive Cart Content Styles */
    .cart-head-inner { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
    .cart-head-copy { display: grid; gap: 1px; min-width: 0; }
    .cart-sub { font-size: 0.74rem; color: var(--smp-muted); }
    .clear-cart-btn { border: 0; background: transparent; color: var(--smp-muted); font: inherit; font-size: 0.74rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .clear-cart-btn:hover, .clear-cart-btn.confirming { color: var(--smp-danger); }

    .compact-title { display: inline-flex; align-items: center; gap: 6px; font-size: 0.86rem; font-weight: 600; color: var(--smp-text); }
    .compact-sep { color: var(--smp-muted); }
    .compact-total { font-size: 1.05rem; font-weight: 700; color: var(--smp-text); }
    .compact-empty-title { font-size: 0.82rem; font-weight: 600; color: var(--smp-text-secondary); }
    .compact-empty-hint { font-size: 0.78rem; color: var(--smp-muted); }

    .cart-empty { padding: 18px 8px; text-align: center; display: grid; gap: 4px; color: var(--smp-muted); }
    .cart-empty p { margin: 0; font-size: 0.86rem; font-weight: 600; color: var(--smp-text-secondary); }
    .cart-empty small { font-size: 0.76rem; }

    .cart-line { display: grid; gap: 6px; padding-bottom: 8px; border-bottom: 1px solid var(--smp-border-soft); }
    .cart-line:last-child { border-bottom: none; padding-bottom: 0; }
    .cl-head-grid { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
    .cl-main { flex: 1; min-width: 0; }
    .cl-title-row { display: flex; align-items: start; justify-content: space-between; gap: 6px; }
    .cl-title-row strong { font-size: 0.82rem; font-weight: 600; color: var(--smp-text); line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .cl-remove { border: 0; background: transparent; color: var(--smp-muted); font-size: 0.95rem; cursor: pointer; line-height: 1; padding: 0 2px; }
    .cl-remove:hover { color: var(--smp-danger); }
    .cl-meta { font-size: 0.72rem; color: var(--smp-muted); }
    .cl-warn { color: var(--smp-danger); font-weight: 600; }
    .cl-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .cl-qty { font-size: 0.78rem; font-weight: 600; text-align: center; color: var(--smp-text); }
    .cl-total { font-size: 0.84rem; font-weight: 700; color: var(--smp-text); }

    .cart-total-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 0.82rem; color: var(--smp-text-secondary); font-weight: 600; }
    .cart-total-row strong { font-size: 1.2rem; font-weight: 700; color: var(--smp-text); letter-spacing: -0.02em; }
    .btn-checkout { height: 38px; width: 100%; font-size: 0.86rem; }
    .disabled-link { opacity: 0.55; }

    .btn-add { min-width: 0; overflow: hidden; text-overflow: ellipsis; padding-inline: 8px; }

    .tabular { font-variant-numeric: tabular-nums; }

    @media (max-width: 680px) {
      .product-grid { grid-template-columns: 1fr; }
      .kbd-hint { display: none; }
      .compact-empty-hint { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .btn, .prod-card { transition: none !important; }
    }
  `],
})
export class SalesProductCatalogPage implements OnInit, AfterViewInit, OnDestroy {
  readonly facade = inject(InvoiceFacade);
  readonly products = signal<ProductSummary[]>([]);
  readonly categories = signal<ProductCategory[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly selectionError = signal<string | null>(null);
  readonly scanFeedback = signal('');
  readonly scanFeedbackTone = signal<'idle' | 'ok' | 'warn'>('idle');
  readonly searchTerm = signal('');
  readonly selectedCategoryId = signal('');
  readonly stockStatus = signal<StockFilter>('all');
  readonly viewMode = signal<ViewMode>(this.readInitialViewMode());
  readonly page = signal(0);
  readonly totalPages = signal(1);
  readonly totalElements = signal(0);
  readonly pageSize = 24;
  readonly stockFilters: StockFilter[] = ['all', 'instock', 'low', 'out'];
  readonly skeletons = [0, 1, 2, 3, 4, 5, 6, 7];
  readonly confirmClearCart = signal(false);
  readonly cartDrawerOpen = signal(false);
  readonly panelMode = signal<AdaptivePanelMode>('empty');

  private readonly unitSelections = signal<Record<string, string>>({});
  private readonly qtyDrafts = signal<Record<string, number>>({});

  readonly canSell = computed(
    () => this.authSession.role() === 'ADMIN' || this.userContext.context().cash.status === 'OUVERTE',
  );
  readonly hasCartContent = computed(
    () => this.facade.lines().length > 0 || Boolean(this.facade.createdInvoice()),
  );
  readonly cartQuantity = computed(() =>
    this.facade.lines().reduce((total, line) => {
      const q = Number(line.quantity);
      return total + (Number.isFinite(q) ? Math.max(0, q) : 0);
    }, 0),
  );
  readonly hasActiveFilters = computed(
    () => Boolean(this.searchTerm().trim() || this.selectedCategoryId() || this.stockStatus() !== 'all'),
  );

  private readonly search$ = new Subject<string>();
  private requestSeq = 0;
  private clearCartTimer: ReturnType<typeof setTimeout> | null = null;
  @ViewChild('searchInput') private readonly searchInput?: ElementRef<HTMLInputElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productRepo = inject(ProductRepository);
  private readonly categoryRepo = inject(CategoryRepository);
  private readonly barcode = inject(BarcodeScannerService);
  private readonly shortcuts = inject(InvoiceKeyboardShortcutsService);
  private readonly translate = inject(TranslateService);
  private readonly currencySvc = inject(CurrencyService);
  private readonly authSession = inject(AuthSessionService);
  private readonly userContext = inject(UserContextService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly trackByProduct = (_: number, item: ProductSummary) => item.id;
  readonly trackByCategory = (_: number, item: ProductCategory) => item.id;
  readonly trackByLine = (i: number, line: InvoiceLineDraft) => line.clientLineId || `${line.productId}-${line.unit}-${i}`;

  ngOnInit(): void {
    this.facade.init();
    this.barcode.init();
    this.barcode.activate();
    this.barcode.barcodeDetected$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((code) => {
        if (!this.facade.saving() && !this.facade.createdInvoice()) {
          this.searchTerm.set(code);
          this.confirmScan();
        }
      });

    this.search$
      .pipe(
        map((v) => v.trim()),
        debounceTime(180),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.loadProducts(0));

    this.categoryRepo.all()
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((cats) => this.categories.set(cats));

    this.loadProducts(0);

    const productId = this.route.snapshot.queryParamMap.get('productId');
    if (productId && !this.facade.createdInvoice() && this.canSell()) {
      this.productRepo.getById(productId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (product) => {
            this.facade.addProductLine(product);
            void this.router.navigate([], {
              relativeTo: this.route,
              queryParams: { productId: null },
              queryParamsHandling: 'merge',
              replaceUrl: true,
            });
          },
          error: () => this.selectionError.set(this.translate.instant('invoices.sale_page.catalog_product_error')),
        });
    }
  }

  ngAfterViewInit(): void {
    this.focusSearch();
    this.shortcuts.register({
      focusSearch: () => this.focusSearch(),
      focusBarcode: () => {
        this.clearSearch();
        this.focusSearch();
      },
      focusLineQuantity: () => void this.router.navigateByUrl(this.canSell() ? '/app/invoices/sale/cart' : '/app/pos-management/daily-session'),
      focusLinePrice: () => void this.router.navigateByUrl(this.canSell() ? '/app/invoices/sale/cart' : '/app/pos-management/daily-session'),
      validatePayment: () => void this.router.navigateByUrl(this.canSell() ? '/app/invoices/sale/cart' : '/app/pos-management/daily-session'),
      clearSearch: () => this.clearSearch(),
      blurActiveInput: () => (document.activeElement as HTMLElement)?.blur(),
      newSale: () => this.facade.newSale(),
    });
  }

  ngOnDestroy(): void {
    this.barcode.deactivate();
    if (this.clearCartTimer) clearTimeout(this.clearCartTimer);
  }

  onSearchChange(value: string): void {
    this.searchTerm.set(value);
    this.scanFeedback.set('');
    this.search$.next(value);
  }

  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.confirmScan();
    } else if (event.key === 'Escape' && this.searchTerm()) {
      event.preventDefault();
      this.clearSearch();
    }
  }

  clearSearch(): void {
    this.searchTerm.set('');
    this.scanFeedback.set('');
    this.loadProducts(0);
    this.focusSearch();
  }

  selectCategory(categoryId: string): void {
    this.selectedCategoryId.set(categoryId);
    this.loadProducts(0);
  }

  selectStockFilter(status: StockFilter): void {
    this.stockStatus.set(status);
    this.loadProducts(0);
  }

  resetFilters(): void {
    this.searchTerm.set('');
    this.selectedCategoryId.set('');
    this.stockStatus.set('all');
    this.scanFeedback.set('');
    this.loadProducts(0);
  }

  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    try { localStorage.setItem(VIEW_MODE_KEY, mode); } catch { /* ignore */ }
  }

  loadProducts(page = 0): void {
    const seq = ++this.requestSeq;
    this.loading.set(true);
    this.loadError.set(false);
    this.productRepo.listByQuery({
      page: Math.max(0, page),
      pageSize: this.pageSize,
      search: this.searchTerm().trim() || undefined,
      categoryId: this.selectedCategoryId() || undefined,
      stockStatus: this.stockStatus(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (seq !== this.requestSeq) return;
          this.products.set(res.content ?? []);
          this.page.set(res.number ?? page);
          this.totalPages.set(Math.max(1, res.totalPages ?? 1));
          this.totalElements.set(res.totalElements ?? 0);
          this.loading.set(false);
        },
        error: () => {
          if (seq !== this.requestSeq) return;
          this.products.set([]);
          this.loadError.set(true);
          this.loading.set(false);
        },
      });
  }

  confirmScan(): void {
    const term = this.searchTerm().trim();
    if (!term) {
      this.clearSearch();
      return;
    }
    const seq = ++this.requestSeq;
    this.loading.set(true);
    this.productRepo.listByQuery({
      page: 0,
      pageSize: this.pageSize,
      search: term,
      categoryId: this.selectedCategoryId() || undefined,
      stockStatus: this.stockStatus(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (seq !== this.requestSeq) return;
          const items = res.content ?? [];
          this.products.set(items);
          this.page.set(0);
          this.totalPages.set(Math.max(1, res.totalPages ?? 1));
          this.totalElements.set(res.totalElements ?? 0);
          this.loading.set(false);

          const norm = term.toLowerCase();
          const exact = items.find((p) =>
            [p.barcode, p.reference, p.designation].some((v) => (v ?? '').trim().toLowerCase() === norm),
          ) ?? (items.length === 1 ? items[0] : undefined);

          if (exact) {
            if (!this.canSell()) {
              this.scanFeedbackTone.set('warn');
              this.scanFeedback.set(this.translate.instant('sessions_ui.cockpit.session_required_hint'));
              return;
            }
            if (!this.facade.canOverrideStock() && this.exceedsStock(exact)) {
              this.scanFeedbackTone.set('warn');
              this.scanFeedback.set(`${exact.designation} — ${this.translate.instant('catalog_ui.stock_exceeded')}`);
              return;
            }
            if (this.facade.addProductLine(exact, this.selectedUnit(exact), this.draftQty(exact.id))) {
              this.scanFeedbackTone.set('ok');
              this.scanFeedback.set(`${exact.designation} — ${this.translate.instant('catalog_ui.added_feedback')}`);
              this.searchTerm.set('');
              this.setDraftQty(exact.id, 1);
              this.loadProducts(0);
              requestAnimationFrame(() => this.focusSearch());
            }
            return;
          }
          this.scanFeedbackTone.set(items.length ? 'idle' : 'warn');
          this.scanFeedback.set(
            items.length
              ? this.translate.instant('products.business_search.feedback_scan_found', { count: items.length })
              : this.translate.instant('products.business_search.feedback_scan_not_found'),
          );
        },
        error: () => {
          if (seq !== this.requestSeq) return;
          this.loadError.set(true);
          this.loading.set(false);
        },
      });
  }

  unitChoices(product: ProductSummary): UnitChoice[] {
    const h = product.unitHierarchy;
    const baseUnit = toBackendUnit(h?.baseUnit ?? product.unit ?? 'PIECE');
    const allowed = h?.salesAllowedUnits?.length ? h.salesAllowedUnits : h?.availableUnits?.length ? h.availableUnits : [baseUnit];
    const defaultUnit = toBackendUnit(h?.defaultSaleUnit ?? baseUnit);
    const companyCurrency = this.currencySvc.currency;

    return allowed.map((rawUnit) => {
      const unit = toBackendUnit(rawUnit);
      const factor = this.resolveFactorToBase(product, unit, baseUnit);
      const exactPrice = resolveProductSalePrice(product, unit);
      const available = !!exactPrice
        && (exactPrice.kind !== 'MONEY_V2' || (!!companyCurrency && exactPrice.amount.currency === companyCurrency))
        && (exactPrice.kind !== 'LEGACY_V1' || !product.pricing?.currency || !companyCurrency || product.pricing.currency.toUpperCase() === companyCurrency);
      const priceLabel = exactPrice?.kind === 'MONEY_V2'
        ? this.currencySvc.formatInCurrency(exactPrice.amount, exactPrice.amount.currency)
        : exactPrice?.kind === 'LEGACY_V1'
          ? this.currencySvc.formatInCurrency(exactPrice.amount, product.pricing?.currency ?? null)
          : '';
      const baseStock = product.stockTotal != null && Number.isFinite(product.stockTotal) ? product.stockTotal : null;
      const availableStock = baseStock != null && factor > 0 ? Math.floor(baseStock / factor) : baseStock;
      return {
        unit,
        label: this.unitDisplay(unit),
        factorToBase: factor,
        priceLabel,
        available,
        isDefault: unit === defaultUnit,
        availableStock,
      };
    });
  }

  activeUnitChoice(product: ProductSummary): UnitChoice | undefined {
    const choices = this.unitChoices(product);
    const sel = this.selectedUnit(product);
    return choices.find((u) => u.unit === sel) ?? choices.find((u) => u.isDefault) ?? choices[0];
  }

  selectedUnit(product: ProductSummary): string {
    const existing = this.unitSelections()[product.id];
    if (existing) return existing;
    const h = product.unitHierarchy;
    return toBackendUnit(h?.defaultSaleUnit ?? h?.baseUnit ?? product.unit ?? 'PIECE');
  }

  setSelectedUnit(productId: string, unit: string): void {
    this.unitSelections.update((prev) => ({ ...prev, [productId]: toBackendUnit(unit) }));
  }

  draftQty(productId: string): number {
    return this.qtyDrafts()[productId] ?? 1;
  }

  setDraftQty(productId: string, raw: number | string): void {
    const val = Number(raw);
    this.qtyDrafts.update((prev) => ({ ...prev, [productId]: Number.isFinite(val) && val > 0 ? val : 1 }));
  }

  stepQty(productId: string, delta: number): void {
    const next = Math.max(1, Math.round((this.draftQty(productId) + delta) * 1000) / 1000);
    this.setDraftQty(productId, next);
  }

  isAgentOutOfStock(product: ProductSummary): boolean {
    if (this.facade.canOverrideStock()) return false;
    const choice = this.activeUnitChoice(product);
    return choice?.availableStock != null && choice.availableStock <= 0;
  }

  exceedsStock(product: ProductSummary): boolean {
    const choice = this.activeUnitChoice(product);
    if (!choice || choice.availableStock == null) return false;
    const already = this.inCartQtyForUnit(product.id, choice.unit);
    return this.draftQty(product.id) + already > choice.availableStock;
  }

  canAddProduct(product: ProductSummary): boolean {
    if (this.facade.saving() || this.facade.createdInvoice()) return false;
    if (!this.canSell()) return false;
    const choice = this.activeUnitChoice(product);
    if (!choice?.available || this.draftQty(product.id) <= 0) return false;
    if (!this.facade.canOverrideStock() && this.exceedsStock(product)) return false;
    return true;
  }

  onHeaderCartClick(): void {
    if (this.panelMode() === 'docked') {
      void this.router.navigateByUrl('/app/invoices/sale/cart');
      return;
    }
    if (this.hasCartContent()) {
      this.cartDrawerOpen.set(true);
      return;
    }
    void this.router.navigateByUrl('/app/invoices/sale/cart');
  }

  addProduct(product: ProductSummary): void {
    if (!this.canSell()) {
      this.toast.info(this.translate.instant('sessions_ui.cockpit.session_required_hint'));
      return;
    }
    if (this.facade.saving() || this.facade.createdInvoice()) return;
    const choice = this.activeUnitChoice(product);
    if (!choice?.available) return;
    if (!this.facade.canOverrideStock() && this.exceedsStock(product)) {
      this.toast.info(this.translate.instant('catalog_ui.stock_exceeded'));
      return;
    }
    const qty = this.draftQty(product.id);
    if (this.facade.addProductLine(product, choice.unit, qty)) {
      this.selectionError.set(null);
      this.scanFeedbackTone.set('ok');
      this.scanFeedback.set(`${product.designation} (+${qty} ${choice.label})`);
      this.setDraftQty(product.id, 1);
    }
  }

  inCartQty(productId: string): number {
    return this.facade.lines()
      .filter((line) => line.productId === productId)
      .reduce((sum, line) => sum + Math.max(0, Number(line.quantity || 0)), 0);
  }

  inCartQtyForUnit(productId: string, unit: string): number {
    const target = toBackendUnit(unit);
    return this.facade.lines()
      .filter((line) => line.productId === productId && toBackendUnit(line.unit) === target)
      .reduce((sum, line) => sum + Math.max(0, Number(line.quantity || 0)), 0);
  }

  productStockState(product: ProductSummary): 'available' | 'low' | 'out' | 'unknown' {
    const baseStock = product.stockTotal;
    if (baseStock == null || !Number.isFinite(baseStock)) return 'unknown';
    const rawStatus = String(product.status ?? '').toUpperCase();
    if (rawStatus === 'RUPTURE' || baseStock <= 0) return 'out';
    if (rawStatus === 'STOCK_FAIBLE' || rawStatus === 'BAS' || baseStock <= 20) return 'low';
    const choice = this.activeUnitChoice(product);
    if (choice?.availableStock != null && choice.availableStock <= 0) return 'out';
    return 'available';
  }

  stockLabel(product: ProductSummary): string {
    const choice = this.activeUnitChoice(product);
    if (!choice || choice.availableStock == null) return this.translate.instant('products.business_search.stock_unknown');
    return `${choice.availableStock} ${choice.label}`;
  }

  lineStockIssue(line: InvoiceLineDraft): string | null {
    return this.facade.stockIssue(line);
  }

  onClearCartClick(): void {
    if (!this.confirmClearCart()) {
      this.confirmClearCart.set(true);
      if (this.clearCartTimer) clearTimeout(this.clearCartTimer);
      this.clearCartTimer = setTimeout(() => this.confirmClearCart.set(false), 3500);
      return;
    }
    this.facade.clearLines();
    this.confirmClearCart.set(false);
    if (this.clearCartTimer) clearTimeout(this.clearCartTimer);
  }

  unitDisplay(unit?: string): string {
    return this.translate.instant(unitKey(toUiUnit(unit || 'PIECE')));
  }

  formatMoney(val: number | MoneyDecimal | null | undefined): string {
    return this.currencySvc.format(val ?? 0);
  }

  initials(name: string): string {
    return (name || 'PR').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  }

  private resolveFactorToBase(product: ProductSummary, unit: string, baseUnit: string): number {
    if (unit === baseUnit) return 1;
    const rules = product.unitHierarchy?.rules ?? [];
    const direct = rules.find((r) => toBackendUnit(r.fromUnit) === unit && toBackendUnit(r.toUnit) === baseUnit);
    if (direct) return Number(direct.factorToBase ?? direct.factor ?? 1) || 1;
    const byFrom = rules.find((r) => toBackendUnit(r.fromUnit) === unit && r.factorToBase);
    if (byFrom) return Number(byFrom.factorToBase) || 1;
    return 1;
  }

  private focusSearch(): void {
    this.searchInput?.nativeElement?.focus();
  }

  private readInitialViewMode(): ViewMode {
    try {
      return localStorage.getItem(VIEW_MODE_KEY) === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  }
}
