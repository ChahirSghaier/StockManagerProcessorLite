import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, forkJoin, of } from 'rxjs';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { parseError } from '../../../core/utils/store-error.util';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { BusinessContextOption } from '../../../shared/ui/business-context-filter.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { ProductImageService } from '../../products/services/product-image.service';
import { LocationStore } from '../stores/location.store';
import {
  normalizedMovementType, movementTone, dateRangeFromPeriod, toIsoDate,
  matchesPeriod, matchesSource, invoiceRoute,
} from '../utils/stock-utils';
import { TranslationService } from '../../../core/services/translation.service';
import { LocationProductsFilter, StockLocationProductQuantity, StockLocationSummary, StockMovement, StockMovementFilter, locationTypeIcon, locationNameKey } from '../models/stock.model';
import { locationPathLabel } from '../utils/location-path';
import { unitIcon, unitKey, toUiUnit } from '../../products/models/product.model';
import { UiFormatterService } from '../../../core/services/ui-formatter.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';

@Component({
  selector: 'app-stock-location-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, SmpFieldComponent, SmpButtonComponent, ConfirmModalComponent, TranslatePipe, SmpEnumPipe],
  template: `
    <app-page-header
      [eyebrow]="'stock.location_detail.eyebrow' | translate"
      [title]="locationTitle()"
      [description]="'stock.location_detail.description' | translate"
    >
      <a class="smp-action-secondary" *ngIf="isAdmin()" routerLink="/app/stock/locations">{{ 'nav.stock_locations_config' | translate }}</a>
      <a class="smp-action-secondary" routerLink="/app/stock/dashboard">{{ 'stock.location_detail.back_stock' | translate }}</a>
    </app-page-header>

    <section class="location-identity" *ngIf="summary() as loc">
      <img [src]="locationIcon()" class="loc-icon-big" alt="" />
      <div class="identity-main">
        <b>{{ locationDisplayName() }}</b>
        <span>{{ locationPathLabel() }} · {{ loc.code }}</span>
      </div>
      <div class="identity-badges">
        <span class="system-chip" *ngIf="isSystemLocation(loc)">{{ 'stock.location_config.system_badge' | translate }}</span>
        <span class="status-chip" [class.on]="loc.active">{{ (loc.active ? 'stock.location_config.status_active' : 'stock.location_config.status_inactive') | translate }}</span>
        <span class="type-chip">{{ typeLabel(loc.type) }}</span>
      </div>
    </section>

    <section class="location-action-bar" *ngIf="summary() as loc">
      <a class="smp-action-secondary" routerLink="/app/stock/dashboard">{{ 'stock.location_detail.back_stock' | translate }}</a>
      <a *ngIf="isAdmin()" class="smp-action-primary" [routerLink]="['/app/stock/locations', locationCode, 'config']">{{ 'stock.location_detail.configure' | translate }}</a>
      <button
        *ngIf="isAdmin() && !isSystemLocation(loc)"
        smpButton
        variant="secondary"
        type="button"
        [disabled]="saving()"
        (click)="showActiveConfirm.set(true)"
      >
        {{ (loc.active ? 'stock.location_config.deactivate_btn' : 'stock.location_config.activate_btn') | translate }}
      </button>
      <a class="smp-action-secondary" routerLink="/app/causal/timeline">{{ 'nav.stock_movements' | translate }}</a>
    </section>

    <p class="success" *ngIf="success()">{{ success() }}</p>

    <section class="smp-card loc-section" *ngIf="summary() as loc">
      <div class="panel-head">
        <div>
          <span class="smp-pill">{{ 'stock.location_detail.section_infos' | translate }}</span>
          <h3>{{ 'stock.location_detail.section_infos' | translate }}</h3>
        </div>
      </div>
      <div class="info-grid">
        <div class="info-row">
          <span>{{ 'stock.location_detail.info_code' | translate }}</span>
          <strong class="info-code">{{ loc.code }}</strong>
        </div>
        <div class="info-row">
          <span>{{ 'stock.location_detail.info_type' | translate }}</span>
          <strong>{{ typeLabel(loc.type) }}</strong>
        </div>
        <div class="info-row">
          <span>{{ 'stock.location_detail.info_status' | translate }}</span>
          <strong [class.text-success]="loc.active" [class.text-danger]="!loc.active">{{ (loc.active ? 'stock.location_config.status_active' : 'stock.location_config.status_inactive') | translate }}</strong>
        </div>
        <div class="info-row" *ngIf="loc.description">
          <span>{{ 'stock.location_detail.info_description' | translate }}</span>
          <strong>{{ loc.description }}</strong>
        </div>
      </div>
    </section>

    <section class="smp-card loc-section" *ngIf="summary() as loc">
      <div class="panel-head">
        <div>
          <span class="smp-pill">{{ 'stock.location_detail.section_hierarchy' | translate }}</span>
          <h3>{{ 'stock.location_detail.section_hierarchy' | translate }}</h3>
        </div>
      </div>
      <div class="info-grid">
        <div class="info-row">
          <span>{{ 'stock.location_detail.info_parent' | translate }}</span>
          <ng-container *ngIf="loc.parentCode; else rootLabelTpl">
            <a class="parent-link" [routerLink]="['/app/stock/locations', loc.parentCode]">{{ parentLabel(loc.parentCode) }}</a>
          </ng-container>
          <ng-template #rootLabelTpl><strong class="root-note">{{ 'stock.location_detail.info_root' | translate }}</strong></ng-template>
        </div>
        <div class="info-row">
          <span>{{ 'stock.location_detail.info_path' | translate }}</span>
          <strong>{{ locationPathLabel() }}</strong>
        </div>
        <div class="info-row">
          <span>{{ 'stock.location_detail.info_children' | translate }}</span>
          <strong>{{ loc.childrenCount }}</strong>
        </div>
      </div>
    </section>

    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="loadAll()" />
    </div>

    <section class="stock-section" *ngIf="!error()">
      <div class="section-head">
        <span class="smp-pill">{{ 'stock.location_detail.section_stock' | translate }}</span>
        <h3>{{ 'stock.location_detail.section_stock' | translate }}</h3>
      </div>
      <div class="kpi-filters-merged">
      <div class="kpi-row">
        <app-kpi-card [label]="'stock.location_detail.kpi_products' | translate" [value]="String(products().totalElements)" [hint]="'stock.location_detail.kpi_products_hint' | translate" trend="location" tone="primary" />
        <app-kpi-card [label]="'stock.location_detail.kpi_quantity' | translate" [value]="summary()?.quantitySummary || ('stock.location_detail.kpi_quantity_placeholder' | translate)" [hint]="'stock.location_detail.kpi_quantity_hint' | translate" trend="stock" tone="success" />
        <app-kpi-card [label]="'stock.location_detail.kpi_movements' | translate" [value]="String(locationMovements().totalElements)" [hint]="'stock.location_detail.kpi_movements_hint' | translate" trend="audit" tone="violet" />
      </div>
    <section class="workspace">
      <article class="smp-card filters-card">
        <div class="filter-head">
          <div>
            <span class="smp-pill">{{ 'stock.location_detail.filter_pill' | translate }}</span>
            <h3>{{ 'stock.location_detail.filter_title' | translate }}</h3>
            <p>{{ 'stock.location_detail.filter_desc' | translate }}</p>
          </div>
          <div class="filter-context">
            <app-smp-field [label]="'shared.context_period' | translate">
              <select [ngModel]="period()" name="locPeriod" (ngModelChange)="setPeriod($event)">
                <option value="all">{{ 'shared.context_period_all' | translate }}</option>
                <option value="today">{{ 'shared.context_period_today' | translate }}</option>
                <option value="week">{{ 'shared.context_period_week' | translate }}</option>
                <option value="month">{{ 'shared.context_period_month' | translate }}</option>
                <option value="year">{{ 'shared.context_period_year' | translate }}</option>
              </select>
            </app-smp-field>
            <app-smp-field [label]="'shared.context_source' | translate">
              <select [ngModel]="source()" name="locSource" (ngModelChange)="setSource($event)">
                <option *ngFor="let opt of movementSourceOptions(); trackBy: trackByIndex" [value]="opt.value">{{ opt.label }}</option>
              </select>
            </app-smp-field>
          </div>
        </div>
        <div class="filters">
          <app-smp-field [label]="'stock.location_detail.filter_sku' | translate">
            <input [(ngModel)]="filter.sku" name="sku" [placeholder]="'stock.location_detail.filter_sku_placeholder' | translate" />
          </app-smp-field>
          <app-smp-field [label]="'stock.location_detail.filter_category' | translate">
            <input [(ngModel)]="filter.categorie" name="categorie" [placeholder]="'stock.location_detail.filter_category_placeholder' | translate" />
          </app-smp-field>
          <app-smp-field [label]="'stock.location_detail.filter_min_qty' | translate">
            <input type="number" min="0" step="0.001" [(ngModel)]="filter.minQuantity" name="minQuantity" />
          </app-smp-field>
          <app-smp-field [label]="'stock.location_detail.filter_sort' | translate">
            <select [(ngModel)]="filter.sortBy" name="sortBy">
              <option value="quantite">{{ 'stock.location_detail.sort_quantity' | translate }}</option>
              <option value="sku">{{ 'stock.location_detail.filter_sku' | translate }}</option>
              <option value="categorie">{{ 'stock.location_detail.sort_category' | translate }}</option>
            </select>
          </app-smp-field>
          <app-smp-field [label]="'stock.location_detail.filter_direction' | translate">
            <select [(ngModel)]="filter.sortOrder" name="sortOrder">
              <option value="desc">{{ 'stock.location_detail.sort_desc' | translate }}</option>
              <option value="asc">{{ 'stock.location_detail.sort_asc' | translate }}</option>
            </select>
          </app-smp-field>
        </div>
        <button smpButton variant="primary" type="button" [disabled]="loading()" (click)="loadProducts(0)">{{ 'stock.location_detail.apply_filters' | translate }}</button>
      </article>

      <article class="smp-card location-analytics-card" *ngIf="showAnalytics()">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'stock.location_detail.analytics_pill' | translate }}</span>
            <h3>{{ 'stock.location_detail.analytics_title' | translate }}</h3>
            <p>{{ 'stock.location_detail.analytics_desc' | translate }}</p>
          </div>
          <small>{{ 'stock.location_detail.analytics_products_refs' | translate:{ count: analytics().productsWithRefs } }}</small>
        </div>

        <div class="analytics-strip">
          <div>
            <span>{{ 'stock.location_detail.analytics_purchase_value' | translate }}</span>
            <strong>{{ money(analytics().purchaseValue) }}</strong>
          </div>
          <div>
            <span>{{ 'stock.location_detail.analytics_sale_value' | translate }}</span>
            <strong>{{ money(analytics().saleValue) }}</strong>
          </div>
          <div>
            <span>{{ 'stock.location_detail.analytics_margin' | translate }}</span>
            <strong>{{ money(analytics().marginPotential) }}</strong>
          </div>
          <div>
            <span>{{ 'stock.location_detail.analytics_missing_refs' | translate }}</span>
            <strong>{{ analytics().missingRefs }}</strong>
          </div>
        </div>

        <div class="analytics-grid">
          <section>
            <div class="mini-head">
              <b>{{ 'stock.location_detail.analytics_top_products' | translate }}</b>
              <small>{{ 'stock.location_detail.analytics_top_lines' | translate:{ count: topProducts().length } }}</small>
            </div>
            <div class="top-product-list" *ngIf="topProducts().length; else noTopProducts">
              <a *ngFor="let product of topProducts(); trackBy: trackByIndex" [routerLink]="['/app/products', product.productId]">
                <div>
                  <strong>{{ product.productName }}</strong>
                  <span>{{ product.quantityDisplay || (product.quantity + ' ' + unitLabel(product.unite)) }}</span>
                </div>
                <b>{{ money(productSaleValue(product)) }}</b>
              </a>
            </div>
            <ng-template #noTopProducts>
              <p class="muted">{{ 'stock.location_detail.analytics_no_top_products' | translate }}</p>
            </ng-template>
          </section>

          <section>
            <div class="mini-head">
              <b>{{ 'stock.location_detail.analytics_invoice_flow' | translate }}</b>
              <small>{{ 'stock.location_detail.analytics_invoice_links' | translate:{ count: invoiceMovements().length } }}</small>
            </div>
            <div class="invoice-flow" *ngIf="invoiceMovements().length; else noInvoiceFlow">
              <a *ngFor="let movement of invoiceMovements(); trackBy: trackByIndex" [routerLink]="invoiceRoute(movement)">
                <b [ngClass]="invoiceTone(movement)">{{ movement.factureType || movement.origin || ('stock.location_detail.invoice_default' | translate) }}</b>
                <span>{{ movement.referenceNumber || movement.referenceId }}</span>
                <small>{{ movement.quantite ?? 0 }} {{ movement.unite ? unitLabel(movement.unite) : '' }} - {{ movement.createdAt | date: 'short' }}</small>
              </a>
            </div>
            <ng-template #noInvoiceFlow>
              <p class="muted">{{ 'stock.location_detail.analytics_no_invoice_flow' | translate }}</p>
            </ng-template>
          </section>
        </div>
      </article>

      <article class="smp-card products-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'stock.location_detail.products_pill' | translate }}</span>
            <h3>{{ 'stock.location_detail.products_title' | translate }}</h3>
          </div>
          <div class="panel-actions">
            <small>{{ 'stock.location_detail.products_page' | translate:{ page: products().page + 1, total: maxProductPageLabel() } }}</small>
            <button smpButton variant="secondary" type="button" (click)="toggleAnalytics()">{{ showAnalytics() ? ('stock.location_detail.products_hide_analysis' | translate) : ('stock.location_detail.products_show_analysis' | translate) }}</button>
          </div>
        </div>

        <app-error-state *ngIf="productsError() as perr" [title]="'error.default_title' | translate" [description]="perr" [retryLabel]="'error.retry_btn' | translate" (retry)="loadProducts(products().page)" />
        <ng-container *ngIf="!productsError()">
          <app-skeleton-list *ngIf="loading()" [rows]="5" />

          <div class="product-table" *ngIf="!loading() && products().content.length; else emptyProducts">
            <div class="row head">
              <span>{{ 'stock.location_detail.products_col_product' | translate }}</span>
              <span>{{ 'stock.location_detail.products_col_unit' | translate }}</span>
              <span>{{ 'stock.location_detail.products_col_qty' | translate }}</span>
              <span>{{ 'stock.location_detail.products_col_refs' | translate }}</span>
              <span>{{ 'stock.location_detail.products_col_action' | translate }}</span>
            </div>
            <div class="row" *ngFor="let product of products().content; trackBy: trackByIndex">
              <div class="product-cell">
                <div class="product-thumb">
                  <img *ngIf="productImage.thumbnailByProductId$(product.productId, 72) | async as imageSrc; else locationProductInitialsTpl" [src]="imageSrc" [alt]="product.productName || product.sku || ('stock.location_detail.product_default' | translate)" loading="lazy" />
                  <ng-template #locationProductInitialsTpl>{{ locationProductInitials(product) }}</ng-template>
                </div>
                <div>
                  <a class="product-link" [routerLink]="['/app/products', product.productId]">{{ product.productName || product.sku || product.productId }}</a>
                  <span>{{ product.sku || product.codeBarres || product.productId }}</span>
                </div>
              </div>
              <b class="unit-with-icon"><img [src]="unitIcon(product.unite || product.baseUnit)" class="loc-icon-sm" alt="" /> {{ ('products.unit.' + toUiUnit(product.unite || product.baseUnit || 'PIECE')) | translate }}</b>
              <strong>{{ product.quantityDisplay || ((product.quantity || 0) + ' ' + unitLabel(product.unite)) }}</strong>
              <span>{{ referenceSummary(product) }} - {{ stockValueSummary(product) }}</span>
              <a class="smp-action-secondary" [routerLink]="['/app/stock/movements', product.productId]" [queryParams]="movementContextQuery()">{{ 'stock.location_detail.products_movement' | translate }}</a>
            </div>
          </div>

          <div class="pager" *ngIf="!loading() && products().totalPages > 1">
            <button smpButton variant="secondary" type="button" [disabled]="!products().hasPrevious" (click)="loadProducts(products().page - 1)">{{ 'stock.location_detail.products_prev' | translate }}</button>
            <button smpButton variant="secondary" type="button" [disabled]="!products().hasNext" (click)="loadProducts(products().page + 1)">{{ 'stock.location_detail.products_next' | translate }}</button>
          </div>

          <ng-template #emptyProducts>
            <app-empty-state *ngIf="!loading()" icon="LOC" [title]="'stock.location_detail.products_empty_title' | translate" [description]="'stock.location_detail.products_empty_desc' | translate" />
          </ng-template>
        </ng-container>
      </article>

      <article class="smp-card movements-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'stock.location_detail.movements_pill' | translate }}</span>
            <h3>{{ 'stock.location_detail.movements_title' | translate }}</h3>
          </div>
          <small>{{ 'stock.location_detail.movements_visible_count' | translate:{ visible: visibleMovements().length, total: locationMovements().totalElements } }}</small>
        </div>

        <app-error-state *ngIf="movementsError() as merr" [title]="'error.default_title' | translate" [description]="merr" [retryLabel]="'error.retry_btn' | translate" (retry)="loadMovements(locationMovements().page)" />
        <ng-container *ngIf="!movementsError()">
          <app-skeleton-list *ngIf="movementsLoading()" [rows]="5" />
          <div class="movement-summary-strip" *ngIf="!movementsLoading() && visibleMovements().length">
            <div>
              <span>{{ 'stock.location_detail.movements_in' | translate }}</span>
              <strong>{{ movementAnalytics().inQty | number: '1.0-3' }}</strong>
            </div>
            <div>
              <span>{{ 'stock.location_detail.movements_out' | translate }}</span>
              <strong>{{ movementAnalytics().outQty | number: '1.0-3' }}</strong>
            </div>
            <div>
              <span>{{ 'stock.location_detail.movements_transfer' | translate }}</span>
              <strong>{{ movementAnalytics().transferQty | number: '1.0-3' }}</strong>
            </div>
            <div>
              <span>{{ 'stock.location_detail.movements_linked_invoices' | translate }}</span>
              <strong>{{ movementAnalytics().linkedInvoices }}</strong>
            </div>
          </div>

          <div class="movement-list" *ngIf="!movementsLoading() && visibleMovements().length; else emptyMovements">
            <div class="movement movement-head">
              <span>{{ 'stock.location_detail.movements_col_type' | translate }}</span>
              <span>{{ 'stock.location_detail.movements_col_product' | translate }}</span>
              <span>{{ 'stock.location_detail.movements_col_qty' | translate }}</span>
              <span>{{ 'stock.location_detail.movements_col_ref' | translate }}</span>
            </div>
            <div class="movement" *ngFor="let movement of visibleMovements(); trackBy: trackByIndex">
              <b [ngClass]="movementTone(movement.type)">{{ movement.type | smpEnum:'movement' }}</b>
              <div>
                <strong>{{ movement.sku || ('stock.location_detail.movements_product_linked' | translate) }}</strong>
                <span class="movement-locs">
                  <span class="loc-chip" *ngFor="let loc of movementLocationsHtml(movement)">
                    <img [src]="loc.icon" class="loc-icon-sm" alt="" />{{ loc.label }}
                  </span>
                  - {{ movement.createdAt | date: 'short' }} - {{ movement.factureNature || movement.origin || ('stock.location_detail.movements_manual' | translate) }}
                </span>
              </div>
              <strong class="unit-with-icon"><img *ngIf="movement.unite" [src]="unitIcon(movement.unite)" class="loc-icon-sm" alt="" /> {{ movement.quantite ?? 0 }} {{ movement.unite ? unitLabel(movement.unite) : '' }}</strong>
              <a *ngIf="movement.referenceId; else noMovementRef" [routerLink]="invoiceRoute(movement)">
                {{ movement.referenceNumber || movement.referenceId }}
              </a>
              <ng-template #noMovementRef><span>{{ movement.referenceNumber || movement.origin || '-' }}</span></ng-template>
            </div>
          </div>

          <div class="pager" *ngIf="!movementsLoading() && locationMovements().totalPages > 1">
            <button smpButton variant="secondary" type="button" [disabled]="!locationMovements().hasPrevious || movementsLoading()" (click)="loadMovements(locationMovements().page - 1)">{{ 'stock.location_detail.movements_prev' | translate }}</button>
            <button smpButton variant="secondary" type="button" [disabled]="!locationMovements().hasNext || movementsLoading()" (click)="loadMovements(locationMovements().page + 1)">{{ 'stock.location_detail.movements_next' | translate }}</button>
          </div>

          <ng-template #emptyMovements>
            <app-empty-state icon="AUD" [title]="'stock.location_detail.movements_empty_title' | translate" [description]="'stock.location_detail.movements_empty_desc' | translate" />
          </ng-template>
        </ng-container>
      </article>
      </section>
      </div>
    </section>

    <section class="child-locations-section" *ngIf="!error() && childLocations().length > 0">
      <article class="smp-card child-locations-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'stock.location_detail.children_pill' | translate }}</span>
            <h3>{{ 'stock.location_detail.children_title' | translate }}</h3>
          </div>
        </div>
        <div class="location-grid">
          <a *ngFor="let child of childLocations(); trackBy: trackByIndex" [routerLink]="['/app/stock/locations', child.code]">
            <img [src]="getLocIcon(child.type)" class="type-icon-sm" alt="" />
            <div>
              <strong>{{ child.label || child.code }}</strong>
              <span>{{ child.productCount }} {{ 'stock.location_config.count_products' | translate }}</span>
            </div>
            <b>{{ child.quantitySummary || (child.totalQuantity ?? 0) }}</b>
          </a>
        </div>
      </article>
    </section>

    <section class="smp-card actions-card" *ngIf="summary()">
      <div class="panel-head">
        <div>
          <span class="smp-pill">{{ 'stock.location_detail.section_actions' | translate }}</span>
          <h3>{{ 'stock.location_detail.section_actions' | translate }}</h3>
        </div>
      </div>
      <div class="action-bar">
        <a *ngIf="isAdmin()" class="smp-action-primary" [routerLink]="['/app/stock/locations', locationCode, 'config']">{{ 'stock.location_detail.configure' | translate }}</a>
        <a class="smp-action-secondary" routerLink="/app/stock/dashboard">{{ 'stock.location_detail.back_stock' | translate }}</a>
        <a class="smp-action-secondary" routerLink="/app/causal/timeline">{{ 'nav.stock_movements' | translate }}</a>
      </div>
    </section>

    @if (showActiveConfirm() && summary()) {
      <app-confirm-modal
        [isOpen]="showActiveConfirm()"
        [title]="activeConfirmTitle()"
        [message]="activeConfirmMessage()"
        [confirmLabel]="activeConfirmLabel()"
        [tone]="summary()?.active ? 'warning' : 'success'"
        [processing]="saving()"
        (confirm)="toggleActive()"
        (cancel)="showActiveConfirm.set(false)"
      />
    }
  `,
  styles: [
    `
      .kpi-filters-merged { display:grid; gap:var(--smp-space-4); margin-bottom:16px; }\n      .kpi-row { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; margin-bottom:0; }
      .workspace { display:grid; gap:var(--smp-space-4); }
      .smp-card { padding:var(--smp-space-5); }
      .location-identity { display:flex; align-items:center; gap:14px; padding:14px 18px; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); margin-bottom:12px; }
      .loc-icon-big { width:36px; height:36px; object-fit:contain; }
      .loc-icon-sm { width:18px; height:18px; object-fit:contain; vertical-align:middle; margin-inline-end:4px; }
      .identity-main { display:grid; gap:3px; min-width:0; }
      .identity-main b { font-size:1.02rem; letter-spacing:-.03em; }
      .identity-main span { font-size:.78rem; color:var(--smp-muted); font-weight:700; }
      .identity-badges { display:flex; gap:7px; margin-inline-start:auto; flex-wrap:wrap; justify-content:flex-end; }
      .location-action-bar { position:sticky; top:12px; z-index:5; display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-bottom:var(--smp-space-4); padding:10px; border:1px solid var(--smp-border); border-radius:14px; background:color-mix(in srgb, var(--smp-surface) 92%, transparent); backdrop-filter:blur(8px); box-shadow:var(--smp-shadow-soft); }
      .system-chip { color:#fff; background:var(--smp-primary); text-transform:uppercase; letter-spacing:.04em; }
      .status-chip { background:var(--smp-danger-soft); color:var(--smp-danger); }
      .status-chip.on { background:var(--smp-success-soft); color:var(--smp-success); }
      .type-chip { background:var(--smp-surface); border:1px solid var(--smp-border); color:var(--smp-muted); }
      .system-chip, .status-chip, .type-chip { display:inline-block; padding:3px 9px; font-size:.7rem; font-weight:850; border-radius:999px; white-space:nowrap; }
      .loc-section { margin-bottom:var(--smp-space-4); }
      .info-grid { display:grid; gap:var(--smp-space-2); margin-top:14px; }
      .info-row { display:grid; grid-template-columns:minmax(150px,.4fr) 1fr; gap:var(--smp-space-3); padding:11px 13px; border:1px solid var(--smp-border); border-radius:13px; background:var(--smp-surface-soft); align-items:center; }
      .info-row span { color:var(--smp-muted); font-size:.78rem; font-weight:800; }
      .info-row strong { font-weight:850; }
      .info-code { font-family:Consolas,monospace; letter-spacing:.02em; }
      .parent-link { color:var(--smp-primary); font-weight:850; text-decoration:none; }
      .root-note { color:var(--smp-muted); font-weight:800; text-transform:uppercase; font-size:.78rem; }
      .stock-section { display:grid; gap:var(--smp-space-4); }
      .section-head { display:flex; align-items:center; gap:9px; }
      .section-head h3 { margin:0; }
      .actions-card { margin-top:var(--smp-space-4); }
      .action-bar { display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; }
      .success { color:var(--smp-success); font-weight:900; margin:0 0 var(--smp-space-4); }
      .unit-with-icon { display:inline-flex; align-items:center; gap:5px; font-weight:800; }
      h3 { margin:10px 0 6px; letter-spacing:-.04em; font-size:var(--smp-text-xl); }
      p, small { margin:0; color:var(--smp-muted); line-height:1.55; }
      .panel-head { display:flex; justify-content:space-between; align-items:start; gap:14px; }\n      .panel-actions { display:flex; gap:var(--smp-space-3); align-items:center; }
      .filter-head{display:flex;justify-content:space-between;align-items:start;gap:14px}
      .filter-context{display:flex;gap:var(--smp-space-3);align-items:end}
      .filter-context{display:flex;gap:var(--smp-space-3);align-items:end}
      .filters { display:grid; grid-template-columns:1.4fr 1fr 150px 150px 120px; gap:var(--smp-space-3); margin:16px 0; align-items:end; }
      :host-context(html.rtl) .filter-row { direction:rtl; }
      :host-context(html.rtl) .row { direction:rtl; }
      .product-table { display:grid; gap:var(--smp-space-2); margin-top:14px; }
      .row { display:grid; grid-template-columns:minmax(210px,1.2fr) 90px minmax(120px,.65fr) minmax(160px,1fr) 120px; gap:10px; align-items:center; padding:11px; border:1px solid var(--smp-border); border-radius:15px; background:var(--smp-surface-soft); }
      .row.head { background:transparent; color:var(--smp-muted); font-weight:850; }
      .row span { color:var(--smp-muted); }
      .row a { text-align:center; }
      .row .product-link { color:var(--smp-text); text-align:start; text-decoration:none; font-weight:950; }
      .product-cell { display:grid; grid-template-columns:auto minmax(0,1fr); gap:10px; align-items:center; min-width:0; }
      .product-thumb { width:42px; height:42px; display:grid; place-items:center; overflow:hidden; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-primary-soft); color:var(--smp-primary); font-weight:950; font-size:var(--smp-text-sm); }
      .product-thumb img { width:100%; height:100%; object-fit:cover; }
      .pager { display:flex; justify-content:flex-end; gap:10px; margin-top:12px; }

      .location-analytics-card { display:grid; gap:14px; }
      .analytics-strip { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; }
      .analytics-strip div { border:1px solid var(--smp-border); border-radius:16px; background:var(--smp-surface-soft); padding:var(--smp-space-3); display:grid; gap:5px; }
      .analytics-strip span, .muted { color:var(--smp-muted); }
      .analytics-strip strong { font-size:1.12rem; letter-spacing:-.04em; }
      .analytics-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
      .mini-head { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:9px; }
      .top-product-list, .invoice-flow { display:grid; gap:var(--smp-space-2); }
      .top-product-list a, .invoice-flow a { display:grid; grid-template-columns:1fr auto; gap:var(--smp-space-2); align-items:center; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); color:var(--smp-text); padding:10px; text-decoration:none; }
      .top-product-list span, .invoice-flow small { color:var(--smp-muted); }
      .invoice-flow small { grid-column:1 / -1; }
      .invoice-flow b { justify-self:start; border-radius:999px; padding:5px 7px; font-size:var(--smp-text-xs); }
      .invoice-flow b.sale { background:var(--smp-success-soft); color:var(--smp-success); }
      .invoice-flow b.purchase { background:var(--smp-primary-soft); color:var(--smp-primary); }
      .movement-list { display:grid; gap:9px; margin-top:14px; }
      .movement { display:grid; grid-template-columns:auto 1fr auto 150px; gap:var(--smp-space-3); align-items:center; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:16px; padding:13px; }
      .movement b { justify-self:start; border-radius:999px; padding:6px 8px; font-size:.74rem; }
      .movement span { color:var(--smp-muted); }
      .movement a { color:var(--smp-primary); font-weight:900; text-decoration:none; }
      .movement-locs { display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap; }
      .loc-chip { display:inline-flex; align-items:center; gap:3px; padding:2px 8px; border-radius:999px; background:var(--smp-surface); border:1px solid var(--smp-border); font-weight:800; font-size:.75rem; }
      .in, .entree, .initialization, .initialisation { background:var(--smp-success-soft); color:var(--smp-success); }
      .out, .sortie { background:var(--smp-danger-soft); color:var(--smp-danger); }
      .transfer, .transfert { background:var(--smp-primary-soft); color:var(--smp-primary); }
      .adjustment { background:var(--smp-warning-soft); color:var(--smp-warning); }
      .location-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); gap:9px; margin-top:14px; }
      .location-grid a { display:grid; grid-template-columns:auto 1fr auto; gap:var(--smp-space-3); align-items:center; border:1px solid var(--smp-border); border-radius:17px; padding:13px; background:var(--smp-surface-soft); color:var(--smp-text); text-decoration:none; transition:all .2s; }
      .location-grid a:hover { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); }
      .location-grid span { color:var(--smp-muted); font-size: 0.82rem; }
      .location-grid b { border-radius:999px; padding:7px 10px; background:var(--smp-primary-soft); color:var(--smp-primary); font-size: 0.85rem; }
      .type-icon-sm { width:22px; height:22px; object-fit:contain; }
      .child-locations-section { margin-bottom: 24px; }
      @media(max-width:1180px) { .kpi-row, .filters, .movement, .analytics-strip, .analytics-grid, .row { grid-template-columns:1fr; } .panel-head { display:grid; } .row.head { display:none; } }
      @media(max-width:640px) { .location-identity { flex-direction:column; align-items:flex-start; gap:10px; } .location-action-bar { flex-wrap:wrap; } }
      :focus-visible { outline:2px solid var(--smp-primary); outline-offset:2px; border-radius:4px; }
    `,
  ],
})
export class StockLocationDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly locationStore = inject(LocationStore);
  readonly productImage = inject(ProductImageService);
  private readonly session = inject(AuthSessionService);
  private readonly translate = inject(TranslateService);
  private readonly formatter = inject(UiFormatterService);
  private readonly translationService = inject(TranslationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);
  readonly toUiUnit = toUiUnit;
  readonly trackByIndex = (i: number) => i;

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.detectChanges());
  }

  readonly summary = computed(() =>
    this.locationStore.activeLocations().find((l) => l.code === this.locationCode) ?? null);
  readonly locationPathLabel = computed(() => {
    const path = locationPathLabel(this.locationCode, this.locationStore.activeLocations());
    return path || this.locationCode || '';
  });
  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly products = signal<PagedResponse<StockLocationProductQuantity>>(EMPTY_PAGE as PagedResponse<StockLocationProductQuantity>);
  readonly locationMovements = signal<PagedResponse<StockMovement>>(EMPTY_PAGE as PagedResponse<StockMovement>);
  readonly loading = signal(false);
  readonly movementsLoading = signal(false);
  readonly productsError = signal<string | null>(null);
  readonly movementsError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly success = signal<string | null>(null);
  readonly showActiveConfirm = signal(false);
  readonly error = computed(() => (this.productsError() && this.movementsError() ? this.productsError() : null));
  readonly showAnalytics = signal(false);
  readonly period = signal('all');
  readonly source = signal('all');
  readonly visibleMovements = computed(() =>
    this.locationMovements()
      .content.filter((movement) => matchesPeriod(movement.createdAt, this.period()))
      .filter((movement) => matchesSource(movement, this.source())),
  );
  readonly analytics = computed(() => {
    const totals = this.products().content.reduce(
      (totals, product) => {
        const purchase = this.productPurchaseValue(product);
        const sale = this.productSaleValue(product);
        totals.purchaseValue += purchase;
        totals.saleValue += sale;
        if (product.purchaseReferences?.length || product.saleReferences?.length) {
          totals.productsWithRefs += 1;
        }
        if (!product.purchaseReferences?.length || !product.saleReferences?.length) {
          totals.missingRefs += 1;
        }
        return totals;
      },
      { purchaseValue: 0, saleValue: 0, marginPotential: 0, productsWithRefs: 0, missingRefs: 0 },
    );
    return {
      ...totals,
      marginPotential: totals.saleValue - totals.purchaseValue,
    };
  });

  readonly childLocations = computed(() => {
    return this.locationStore.activeLocations().filter((l) => l.parentCode === this.locationCode);
  });

  readonly movementAnalytics = computed(() => {
    return this.visibleMovements().reduce(
      (totals, movement) => {
        const quantity = Number(movement.quantite ?? 0);
        const type = normalizedMovementType(movement.type);
        if (type === 'IN' || type === 'INITIALIZATION') {
          totals.inQty += quantity;
        } else if (type === 'OUT') {
          totals.outQty += quantity;
        } else if (type === 'TRANSFER') {
          totals.transferQty += quantity;
        }
        if (movement.referenceId || movement.referenceNumber) {
          totals.linkedInvoices += 1;
        }
        return totals;
      },
      { inQty: 0, outQty: 0, transferQty: 0, linkedInvoices: 0 },
    );
  });

  readonly topProducts = computed(() =>
    [...this.products().content]
      .sort((left, right) => Number(right.quantityInBaseUnit ?? right.quantity ?? 0) - Number(left.quantityInBaseUnit ?? left.quantity ?? 0))
      .slice(0, 5),
  );

  readonly invoiceMovements = computed(() =>
    this.visibleMovements().filter((movement) => movement.referenceId || movement.referenceNumber).slice(0, 5),
  );

  locationCode = '';
  movementSourceOptions(): BusinessContextOption[] {
    return [
      { value: 'all', label: this.translate.instant('stock.location_detail.source_all') },
      { value: 'sale', label: this.translate.instant('stock.location_detail.source_sale') },
      { value: 'transfer', label: this.translate.instant('stock.location_detail.source_transfer') },
      { value: 'invoice', label: this.translate.instant('stock.location_detail.source_invoice') },
      { value: 'manual', label: this.translate.instant('stock.location_detail.source_manual') },
    ];
  }
  filter: LocationProductsFilter = {
    page: 0,
    size: 10,
    sortBy: 'quantite',
    sortOrder: 'desc',
  };

  ngOnInit(): void {
    this.locationCode = this.route.snapshot.paramMap.get('locationCode') || '';
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const nextPeriod = params.get('period') || 'all';
      const nextSource = params.get('source') || 'all';
      const changed = nextPeriod !== this.period() || nextSource !== this.source();
      this.period.set(nextPeriod);
      this.source.set(nextSource);
      if (this.locationCode && changed) {
        this.loadMovements(0);
      }
    });
    this.loadAll();
  }

  setPeriod(period: string): void {
    this.updateContext({ period });
  }

  setSource(source: string): void {
    this.updateContext({ source });
  }

  toggleAnalytics(): void {
    this.showAnalytics.update((visible) => !visible);
  }

  loadAll(): void {
    this.loading.set(true);
    this.movementsLoading.set(true);
    this.productsError.set(null);
    this.movementsError.set(null);
    forkJoin({
      products: this.locationStore.loadProducts(this.locationCode, this.filter).pipe(catchError((err) => {
        this.productsError.set(parseError(err, 'Failed to load products'));
        return of(EMPTY_PAGE as PagedResponse<StockLocationProductQuantity>);
      })),
      movements: this.locationStore.loadMovements(this.locationCode, this.movementFilter(0, 10)).pipe(catchError((err) => {
        this.movementsError.set(parseError(err, 'Failed to load movements'));
        return of(EMPTY_PAGE as PagedResponse<StockMovement>);
      })),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ products, movements }) => {
      this.products.set(products);
      this.locationMovements.set(movements);
      this.loading.set(false);
      this.movementsLoading.set(false);
    });
    this.locationStore.loadActive();
  }

  loadProducts(page: number): void {
    this.loading.set(true);
    this.productsError.set(null);
    this.filter.page = Math.max(0, page);
    this.locationStore
      .loadProducts(this.locationCode, this.filter)
      .pipe(
        catchError((err) => {
          this.productsError.set(parseError(err, 'Failed to load products'));
          this.loading.set(false);
          return of(EMPTY_PAGE as PagedResponse<StockLocationProductQuantity>);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((products) => {
        this.products.set(products);
        this.loading.set(false);
      });
  }

  loadMovements(page: number): void {
    if (page < 0) {
      return;
    }
    this.movementsLoading.set(true);
    this.movementsError.set(null);
    this.locationStore
      .loadMovements(this.locationCode, this.movementFilter(page, this.locationMovements().pageSize || 10))
      .pipe(
        catchError((err) => {
          this.movementsError.set(parseError(err, 'Failed to load movements'));
          this.movementsLoading.set(false);
          return of(EMPTY_PAGE as PagedResponse<StockMovement>);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((movements) => {
        this.locationMovements.set(movements);
        this.movementsLoading.set(false);
      });
  }

  movementContextQuery(): Record<string, string> {
    return {
      location: this.locationCode,
      period: this.period(),
      source: this.source(),
    };
  }

  locationTitle(): string {
    return this.locationDisplayName();
  }

  locationDisplayName(): string {
    const loc = this.summary();
    if (!loc) return this.locationCode || this.translate.instant('stock.location_detail.location_default');
    if (loc.label?.trim()) return loc.label;
    const key = locationNameKey(loc.type);
    if (key) return this.translate.instant(key);
    return loc.code;
  }

  locationTitleWithIcon(): string {
    return this.summary()?.label || this.locationCode || this.translate.instant('stock.location_detail.location_default');
  }

  locationIcon(): string {
    return locationTypeIcon(this.summary()?.type);
  }

  isSystemLocation(loc?: StockLocationSummary): boolean {
    if (!loc) return false;
    return loc.type === 'STORE' || loc.type === 'HOME';
  }

  toggleActive(): void {
    const loc = this.summary();
    if (!loc || this.isSystemLocation(loc)) {
      this.showActiveConfirm.set(false);
      return;
    }
    this.showActiveConfirm.set(false);
    this.saving.set(true);
    this.success.set(null);
    this.locationStore.update(loc.code, { active: !loc.active }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (updated) => {
        this.saving.set(false);
        const active = updated?.active ?? !loc.active;
        const key = active ? 'stock.location_config.activate_success' : 'stock.location_config.deactivate_success';
        this.success.set(this.translate.instant(key));
      },
      error: (err) => {
        this.saving.set(false);
        this.movementsError.set(parseError(err, this.translate.instant('stock.location_config.toggle_error')));
      },
    });
  }

  activeConfirmTitle(): string {
    const loc = this.summary();
    return this.translate.instant(loc?.active ? 'stock.location_config.deactivate_confirm' : 'stock.location_config.activate_confirm');
  }

  activeConfirmMessage(): string {
    const loc = this.summary();
    return this.translate.instant(
      loc?.active ? 'stock.location_config.deactivate_confirm_desc' : 'stock.location_config.activate_confirm_desc',
      { label: loc?.label || loc?.code || this.locationCode },
    );
  }

  activeConfirmLabel(): string {
    const loc = this.summary();
    return this.translate.instant(loc?.active ? 'stock.location_config.deactivate_btn' : 'stock.location_config.activate_btn');
  }

  typeLabel(type?: string): string {
    const key = locationNameKey(type);
    return key ? this.translate.instant(key) : (type || '-');
  }

  parentLabel(code?: string): string {
    if (!code) return '-';
    const loc = this.locationStore.activeLocations().find((l) => l.code === code);
    return loc ? (loc.label || loc.code) : code;
  }

  getLocIcon(type?: string): string {
    return locationTypeIcon(type);
  }

  maxProductPageLabel(): string {
    return String(Math.max(this.products().totalPages, 1));
  }

  maxMovementPageLabel(): string {
    return String(Math.max(this.locationMovements().totalPages, 1));
  }

  locationProductInitials(product: StockLocationProductQuantity): string {
    return (product.productName || product.sku || product.productId || 'PR')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }

  referenceSummary(product: StockLocationProductQuantity): string {
    const sale = product.saleReferences?.[0]?.priceTtc ?? product.saleReferences?.[0]?.priceHt;
    const purchase = product.purchaseReferences?.[0]?.priceTtc ?? product.purchaseReferences?.[0]?.priceHt;
    if (sale || purchase) {
      return this.translate.instant('stock.location_detail.refs_purchase_sale', { purchase: purchase ?? '-', sale: sale ?? '-' });
    }
    return product.conditioningSummary?.slice(0, 2).join(' | ') || this.translate.instant('stock.location_detail.refs_incomplete');
  }

  stockValueSummary(product: StockLocationProductQuantity): string {
    const purchase = this.productPurchaseValue(product);
    const sale = this.productSaleValue(product);
    if (!purchase && !sale) {
      return this.translate.instant('stock.location_detail.value_incomplete');
    }
    return this.translate.instant('stock.location_detail.value_summary', { purchase: this.money(purchase), sale: this.money(sale) });
  }

  productPurchaseValue(product: StockLocationProductQuantity): number {
    return Number(product.quantity ?? 0) * this.bestPrice(product.purchaseReferences);
  }

  productSaleValue(product: StockLocationProductQuantity): number {
    return Number(product.quantity ?? 0) * this.bestPrice(product.saleReferences);
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  movementLocation(movement: StockMovement): string {
    const source = movement.localisationSource || '';
    const destination = movement.localisationDestination || '';
    if (source && destination && source !== destination) {
      return this.formatter.direction(source, destination);
    }
    return destination || source || '-';
  }

  movementLocationsHtml(movement: StockMovement): { icon: string; label: string }[] {
    const result: { icon: string; label: string }[] = [];
    const source = movement.localisationSource || '';
    const dest = movement.localisationDestination || '';
    const resolve = (code: string): { icon: string; label: string } => {
      const loc = this.locationStore.activeLocations().find((l) => (l.code || '').toUpperCase() === code.toUpperCase());
      return {
        icon: locationTypeIcon(loc?.type),
        label: loc ? (loc.label || loc.code) : code,
      };
    };
    if (source && dest && source !== dest) {
      result.push(resolve(source));
      result.push(resolve(dest));
    } else {
      const code = dest || source;
      if (code) result.push(resolve(code));
    }
    return result;
  }

  private bestPrice(references?: { priceTtc?: number; priceHt?: number }[]): number {
    const first = references?.[0];
    return Number(first?.priceTtc ?? first?.priceHt ?? 0);
  }

  private movementFilter(page: number, size: number): StockMovementFilter {
    return {
      page,
      size,
      source: this.source(),
      ...dateRangeFromPeriod(this.period()),
    };
  }

  private updateContext(queryParams: Record<string, string>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected readonly String = String;
  protected readonly movementTone = movementTone;
  protected readonly invoiceRoute = invoiceRoute;
  protected readonly invoiceTone = (movement: StockMovement): string => {
    const hint = String(`${movement.factureType ?? ''} ${movement.factureNature ?? ''} ${movement.origin ?? ''}`).toUpperCase();
    return hint.includes('ACHAT') || hint.includes('PURCHASE') ? 'purchase' : 'sale';
  };
  protected readonly locationTypeIcon = locationTypeIcon;
  protected readonly unitIcon = unitIcon;
  protected unitLabel(unit?: string): string {
    return this.translate.instant(unitKey(unit));
  }
}
