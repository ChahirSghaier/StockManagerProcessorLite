import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, finalize, from, map, mergeMap, of, Subject, switchMap, toArray } from 'rxjs';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { CategoryRepository } from '../data/category.repository';
import { CategoryIntentFactory } from '../services/category-intent.factory';
import { ProductPage, ProductRepository } from '../data/product.repository';
import { CategoryUpsertRequest, ProductCategory } from '../models/category.model';
import { ProductSummary } from '../models/product.model';
import { ProductSelectorComponent } from '../../../shared/business-selectors/product-selector/product-selector.component';
import { BusinessSearchToolbarComponent } from '../../../shared/business-search/business-search-toolbar.component';
import { ProductImageService } from '../services/product-image.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { ToastService } from '../../../core/services/toast.service';
import { CATEGORY_ICON_CATALOG } from '../presentation/category-icon-catalog';

@Component({
  selector: 'app-product-categories-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, ProductSelectorComponent, BusinessSearchToolbarComponent, ConfirmModalComponent],
  template: `
    <app-page-header
      [eyebrow]="'products.categories.eyebrow' | translate"
      [title]="'products.categories.title' | translate"
      [description]="'products.categories.description' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/products">{{ 'products.categories.backToProducts' | translate }}</a>
      <button class="smp-action-primary" type="button" *ngIf="isAdmin()" (click)="openCreateModal()">{{ 'products.categories.newCategory' | translate }}</button>
    </app-page-header>

    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="loadCategories()" />
    </div>

    <section class="kpi-row">
      <app-kpi-card
        [label]="'products.categories.kpiCategoriesLabel' | translate"
        [value]="String(categoriesPage()?.totalElements || 0)"
        [hint]="'products.categories.kpiCategoriesHint' | translate"
        [trend]="'products.categories.trendCategories' | translate"
        tone="primary"
      />
      <app-kpi-card
        [label]="'products.categories.kpiTotalProductsLabel' | translate"
        [value]="String(totalProductsCount())"
        [hint]="'products.categories.kpiTotalProductsHint' | translate"
        [trend]="'products.categories.trendProducts' | translate"
        tone="success"
      />
    </section>

    <section class="role-workflow smp-card smp-grid-auto-1fr-auto">
      <img [src]="userContext.rolePersona().icon" class="workflow-icon" alt="" />
      <div>
        <strong>{{ workflowTitle() }}</strong>
        <span>{{ workflowDescription() }}</span>
      </div>
      <a class="smp-action-secondary" *ngIf="isAgent()" routerLink="/app/invoices/sale">{{ 'products.categories.open_sale_btn' | translate }}</a>
      <a class="smp-action-secondary" *ngIf="isAdmin()" routerLink="/app/products">{{ 'products.categories.backToProducts' | translate }}</a>
    </section>

    <section class="categories-list-section">
      <app-business-search-toolbar
        [searchTerm]="query"
        [totalElements]="categoriesPage()?.totalElements ?? 0"
        [totalPages]="categoriesPage()?.totalPages ?? 0"
        [page]="categoryPageIndex()"
        [pageSize]="12"
        [placeholder]="'products.categories.searchPlaceholder' | translate"
        (searchChange)="onSearch($event)"
        (pageChange)="changePage($event)"
      />

      <app-skeleton-list *ngIf="loadingCategories()" [rows]="6" />

      <div class="categories-grid" *ngIf="!loadingCategories() && (categoriesPage()?.content?.length || 0) > 0">
        <div
          *ngFor="let category of categoriesPage()?.content; trackBy: trackById"
          class="category-card"
          [class.active]="selectedCategory()?.id === category.id"
          (click)="selectCategory(category)"
        >
          <div class="category-header">
            <div class="category-icon">
              <img [src]="categoryIcons.asset(category.icon)" alt="" aria-hidden="true" />
            </div>
            <div class="category-info">
              <strong>{{ category.name }}</strong>
              <span>{{ category.description || ('products.categories.noDescription' | translate) }}</span>
            </div>
            <div class="category-count">
              <span>{{ category.productsCount }}</span>
              <small>{{ 'products.categories.products' | translate }}</small>
            </div>
          </div>
          <div class="category-actions" (click)="$event.stopPropagation()">
            <button class="icon-button" type="button" *ngIf="isAdmin()" (click)="editCategory(category)" [title]="'products.categories.edit' | translate" [attr.aria-label]="'products.categories.edit' | translate">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
            </button>
            <button class="icon-button danger" type="button" *ngIf="isAdmin()" (click)="deleteCategory(category)" [title]="'products.categories.delete' | translate" [attr.aria-label]="'products.categories.delete' | translate">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
            </button>
          </div>
        </div>
      </div>

      <app-empty-state
        *ngIf="!loadingCategories() && (categoriesPage()?.content?.length || 0) === 0"
        icon="CAT"
        [title]="'products.categories.emptyTitle' | translate"
        [description]="'products.categories.emptyDescription' | translate"
      />
    </section>

    <!-- CATEGORY DETAIL DRAWER -->
    <div class="category-drawer" [class.open]="selectedCategory() !== null" role="region" aria-label="Category details">
      <div class="drawer-backdrop" (click)="closeDrawer()"></div>
      <div class="drawer-content">
        <div class="drawer-header">
          <div>
            <span class="smp-pill">{{ 'products.categories.details' | translate }}</span>
            <h3>{{ selectedCategory()?.name }}</h3>
            <p>{{ selectedCategory()?.description || ('products.categories.categoryNoDescription' | translate) }}</p>
          </div>
          <button class="icon-button" type="button" (click)="closeDrawer()" [attr.aria-label]="'common.close' | translate">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div class="drawer-stats">
          <div class="stat-item">
            <span>{{ 'products.categories.products' | translate }}</span>
            <strong>{{ selectedCategory()?.productsCount ?? 0 }}</strong>
          </div>
          <div class="stat-item">
            <span>{{ 'products.categories.stockValue' | translate }}</span>
            <strong>{{ money(selectedCategory()?.stockValue) }}</strong>
          </div>
        </div>

        <section class="assign-panel">
          <app-product-selector
            [noHeader]="true"
            [placeholder]="'products.categories.addProductPlaceholder' | translate"
            inputName="categoryProductSearch"
            (productSelected)="selectProductForCategory($event)"
          />
          <div class="assign-card" *ngIf="selectedProductForCategory() as product">
            <div class="thumb">
              <img *ngIf="productImage.thumbnail$(product, 96) | async as imageSrc; else assignInitials" [src]="imageSrc" [alt]="product.designation" loading="lazy" />
              <ng-template #assignInitials>{{ initials(product) }}</ng-template>
            </div>
            <div>
              <strong>{{ product.designation }}</strong>
              <span>{{ 'products.categories.currentCategoryLabel' | translate }} {{ product.category || ('products.categories.noCategory' | translate) }}</span>
            </div>
            <button class="smp-action-primary" type="button" [disabled]="assigningProduct()" (click)="assignSelectedProduct(selectedCategory()!)">
              {{ 'products.categories.classifyHere' | translate }}
            </button>
          </div>
          <p class="success" *ngIf="success()">{{ success() }}</p>
        </section>

        <div class="product-filter-toolbar">
          <input
            type="search"
            [ngModel]="productSearchTerm()"
            [ngModelOptions]="{ standalone: true }"
            [attr.aria-label]="'products.categories.searchProducts' | translate"
            [placeholder]="'products.categories.searchProductsPlaceholder' | translate"
            (ngModelChange)="onProductSearch($event)"
          />
          <select
            [ngModel]="productSort()"
            [ngModelOptions]="{ standalone: true }"
            [attr.aria-label]="'products.categories.sortProducts' | translate"
            (ngModelChange)="setProductSort($event)"
          >
            <option value="recent">{{ 'products.categories.sortRecent' | translate }}</option>
            <option value="name-asc">{{ 'products.categories.sortNameAsc' | translate }}</option>
            <option value="name-desc">{{ 'products.categories.sortNameDesc' | translate }}</option>
          </select>
          <select
            [ngModel]="productStockFilter()"
            [ngModelOptions]="{ standalone: true }"
            [attr.aria-label]="'products.categories.filterStock' | translate"
            (ngModelChange)="setProductStockFilter($event)"
          >
            <option value="all">{{ 'products.categories.stockFilterAll' | translate }}</option>
            <option value="instock">{{ 'products.categories.stockFilterInStock' | translate }}</option>
            <option value="out">{{ 'products.categories.stockFilterOut' | translate }}</option>
          </select>
        </div>

        <div class="product-toolbar">
          <div class="product-toolbar-selection">
            <label class="select-visible" *ngIf="products().length > 0 && !loadingProducts()">
              <input
                class="product-selection-control"
                type="checkbox"
                [checked]="areAllVisibleProductsSelected()"
                [indeterminate]="areSomeVisibleProductsSelected() && !areAllVisibleProductsSelected()"
                [attr.aria-label]="'products.categories.selectVisibleProducts' | translate"
                (change)="setVisibleProductsSelected($any($event.target).checked)"
              />
              <span>{{ 'products.categories.selectVisibleProducts' | translate }}</span>
            </label>
            <span
              class="selection-count"
              [class.selection-count-empty]="selectedProductCount() === 0"
              aria-live="polite"
              aria-atomic="true"
            >{{ 'products.categories.selectedCount' | translate:{ count: selectedProductCount() } }}</span>
            <span>{{ productsPage()?.totalElements ?? 0 }} {{ 'products.categories.productsClassified' | translate }}</span>
          </div>
          <div>
            <button type="button" [disabled]="productPageIndex() === 0 || loadingProducts()" (click)="changeProductPage(-1)">{{ 'products.categories.previous' | translate }}</button>
            <b>{{ 'products.categories.pageIndicator' | translate:{current: productPageIndex() + 1, total: productsPage()?.totalPages || 1} }}</b>
            <button type="button" [disabled]="!canNextProducts() || loadingProducts()" (click)="changeProductPage(1)">{{ 'products.categories.next' | translate }}</button>
          </div>
        </div>

        <div class="bulk-assignment-bar" *ngIf="isAdmin() && selectedProductCount() > 0">
          <span class="bulk-assignment-count">{{ 'products.categories.selectedCount' | translate:{ count: selectedProductCount() } }}</span>
          <div class="bulk-assignment-controls">
            <select
              [ngModel]="bulkCategoryTarget()"
              [ngModelOptions]="{ standalone: true }"
              [attr.aria-label]="'products.categories.bulkDestinationCategory' | translate"
              [disabled]="loadingAvailableCategories() || bulkAssigning()"
              (ngModelChange)="bulkCategoryTarget.set($event)"
            >
              <option value="">{{ 'products.categories.chooseDestinationCategory' | translate }}</option>
              <option
                *ngFor="let category of availableCategories(); trackBy: trackById"
                [value]="category.id"
                [disabled]="category.id === selectedCategory()?.id"
              >{{ category.name }}</option>
            </select>
            <button
              class="smp-action-primary"
              type="button"
              [disabled]="!canBulkAssign() || bulkAssigning()"
              (click)="requestBulkCategoryChange()"
            >{{ 'products.categories.changeCategory' | translate }}</button>
          </div>
        </div>

        <app-skeleton-list *ngIf="loadingProducts()" [rows]="5" />
        <div class="product-list" *ngIf="!loadingProducts() && products().length > 0">
          <div class="product-row" *ngFor="let product of products(); trackBy: trackById" [class.selected]="isProductSelected(product.id)" (click)="onProductRowClick(product.id, $event)">
            <label class="product-select-area">
              <input
                class="product-selection-control"
                type="checkbox"
                [checked]="isProductSelected(product.id)"
                [attr.aria-label]="'products.categories.selectProduct' | translate:{ product: product.designation }"
                (change)="setProductSelected(product.id, $any($event.target).checked)"
              />
              <span class="thumb">
                <img *ngIf="productImage.thumbnail$(product, 96) | async as imageSrc; else productInitials" [src]="imageSrc" [alt]="product.designation" loading="lazy" />
                <ng-template #productInitials>{{ initials(product) }}</ng-template>
              </span>
              <span class="product-copy">
                <strong>{{ product.designation }}</strong>
                <span>{{ product.reference || ('products.categories.noSku' | translate) }} - {{ product.barcode || ('products.categories.noBarcode' | translate) }}</span>
              </span>
              <span class="stock" [class.low]="(product.stockTotal ?? 0) <= 0">
                <span>{{ 'products.categories.stock' | translate }}</span>
                <b>{{ product.stockTotal ?? 0 }}</b>
              </span>
              <strong class="product-price">{{ productSalePrice(product) }}</strong>
            </label>
            <a class="product-details-link" [routerLink]="['/app/products', product.id]">
              {{ 'products.categories.viewProduct' | translate }}
            </a>
            <div class="product-row-actions" *ngIf="isAdmin()">
              <select
                [ngModel]="individualCategoryTarget(product.id)"
                [ngModelOptions]="{ standalone: true }"
                [attr.aria-label]="'products.categories.changeProductCategory' | translate:{ product: product.designation }"
                [disabled]="loadingAvailableCategories() || assigningProductId() !== null"
                (ngModelChange)="setIndividualCategoryTarget(product.id, $event)"
              >
                <option value="">{{ 'products.categories.chooseDestinationCategory' | translate }}</option>
                <option
                  *ngFor="let category of availableCategories(); trackBy: trackById"
                  [value]="category.id"
                  [disabled]="category.id === (product.categoryId || selectedCategory()?.id)"
                >{{ category.name }}</option>
              </select>
              <button
                class="smp-action-secondary"
                type="button"
                [disabled]="!canAssignProduct(product) || assigningProductId() !== null"
                [attr.aria-label]="'products.categories.changeProductCategory' | translate:{ product: product.designation }"
                (click)="assignProductToCategory(product)"
              >
                {{ assigningProductId() === product.id ? ('products.categories.changingCategory' | translate) : ('products.categories.changeCategory' | translate) }}
              </button>
            </div>
          </div>
        </div>

        <app-empty-state
          *ngIf="!loadingProducts() && products().length === 0"
          icon="CAT"
          [title]="'products.categories.noProductsTitle' | translate"
          [description]="'products.categories.noProductsDescription' | translate"
        />
      </div>
    </div>

    <!-- CATEGORY MODAL -->
    <div class="category-modal" [class.open]="showModal()" role="dialog" aria-modal="true" aria-labelledby="category-modal-title">
      <div class="modal-backdrop" (click)="closeModal()"></div>
      <div class="modal-content">
        <div class="modal-header">
          <h3 id="category-modal-title">{{ (editingId() ? 'products.categories.editCategory' : 'products.categories.newCategory') | translate }}</h3>
          <button class="icon-button" type="button" (click)="closeModal()" [attr.aria-label]="'common.close' | translate">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
        <form class="category-form" (ngSubmit)="saveCategory()">
          <label>
            <span>{{ 'products.categories.categoryNameLabel' | translate }}</span>
            <input name="categoryName" [(ngModel)]="form.nom" [placeholder]="'products.categories.categoryNamePlaceholder' | translate" required />
          </label>
          <label>
            <span>{{ 'products.categories.descriptionLabel' | translate }}</span>
            <textarea name="categoryDescription" [(ngModel)]="form.description" rows="3" [placeholder]="'products.categories.descriptionPlaceholder' | translate"></textarea>
          </label>
          <label class="icon-picker">
            <span>{{ 'products.categories.icon_label' | translate }}</span>
            <span class="icon-picker-control">
              <img [src]="categoryIcons.asset(form.icon)" alt="" aria-hidden="true" />
              <select name="categoryIcon" [(ngModel)]="form.icon">
                <option *ngFor="let option of categoryIcons.options; trackBy: trackByIndex" [value]="option.code">{{ option.labelKey | translate }}</option>
              </select>
            </span>
          </label>
          <div class="smp-card" *ngIf="error()">
            <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" />
          </div>
          <div class="form-actions">
            <button class="smp-action-secondary" type="button" (click)="closeModal()">{{ 'products.categories.cancel' | translate }}</button>
            <button class="smp-action-primary" type="submit" [disabled]="saving()">{{ (editingId() ? 'products.categories.save' : 'products.categories.create') | translate }}</button>
          </div>
        </form>
      </div>
    </div>

    <app-confirm-modal
      [isOpen]="deleteConfirmOpen()"
      [title]="'products.categories.delete_confirm_title' | translate"
      [message]="'products.categories.confirmDelete' | translate:{ name: deleteTarget()?.name }"
      [tone]="'danger'"
      [confirmLabel]="'products.categories.delete' | translate"
      [processing]="deleting()"
      [processingLabel]="'shared.confirm_modal_processing' | translate"
      (confirm)="onDeleteConfirm()"
      (cancel)="onDeleteCancel()"
    />

    <app-confirm-modal
      [isOpen]="bulkAssignConfirmOpen()"
      [title]="'products.categories.bulkConfirmTitle' | translate"
      [message]="bulkConfirmationMessage()"
      [tone]="'info'"
      [confirmLabel]="'products.categories.bulkConfirm' | translate"
      [cancelLabel]="'products.categories.cancel' | translate"
      [processing]="bulkAssigning()"
      [processingLabel]="'shared.confirm_modal_processing' | translate"
      (confirm)="confirmBulkCategoryChange()"
      (cancel)="cancelBulkCategoryChange()"
    />
  `,
  styles: [
    `
      .kpi-row { display:grid; grid-template-columns:repeat(2,1fr); gap:var(--smp-space-3); margin-bottom:var(--smp-space-4); }
      .categories-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:var(--smp-space-3); }
      .category-card { border:1px solid var(--smp-border); border-radius:12px; background:var(--smp-surface-soft); padding:var(--smp-space-4); cursor:pointer; transition:border-color .2s, box-shadow .2s, background .2s; display:grid; gap:var(--smp-space-3); min-width:0; }
      .category-card:hover { border-color:var(--smp-primary-soft); box-shadow:var(--smp-shadow-soft); }
      .category-card.active { border-color:var(--smp-primary); background:var(--smp-primary-soft); box-shadow:0 0 0 2px var(--smp-primary-soft); }
      .category-header { display:flex; align-items:center; gap:var(--smp-space-3); }
      .category-icon { width:42px; height:42px; border-radius:14px; background:var(--smp-surface); display:grid; place-items:center; flex-shrink:0; overflow:hidden; }
      .category-icon img { width:100%; height:100%; object-fit:contain; }
      .category-info { flex:1; min-width:0; }
      .category-info strong { display:block; font-size:.95rem; letter-spacing:-.02em; }
      .category-info span { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; color:var(--smp-muted); font-size:.8rem; margin-top:2px; line-height:1.35; }
      .category-count { text-align:center; flex-shrink:0; }
      .category-count span { font-size:1.1rem; font-weight:850; display:block; line-height:1; }
      .category-count small { font-size:.7rem; color:var(--smp-muted); text-transform:uppercase; letter-spacing:.04em; }
      .category-actions { display:flex; gap:6px; justify-content:flex-end; border-top:1px solid var(--smp-border); padding-top:var(--smp-space-2); margin-top:auto; }
      .icon-button { width:var(--smp-density-touch-target); height:var(--smp-density-touch-target); border-radius:10px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); color:var(--smp-muted); cursor:pointer; display:grid; place-items:center; transition:all .2s; }
      .icon-button:hover { background:var(--smp-surface); color:var(--smp-text); border-color:var(--smp-text-soft); }
      .icon-button.danger { color:var(--smp-danger); border-color:var(--smp-danger-soft); }
      .icon-button.danger:hover { background:var(--smp-danger-soft); border-color:var(--smp-danger); }
      .category-drawer { position:fixed; inset:0; z-index:1000; visibility:hidden; }
      .category-drawer.open { visibility:visible; }
      .drawer-backdrop { position:absolute; inset:0; background:rgba(0,0,0,.15); opacity:0; transition:opacity .25s; }
      .category-drawer.open .drawer-backdrop { opacity:1; }
      .drawer-content { position:absolute; top:0; bottom:0; width:520px; max-width:100%; background:var(--smp-surface); padding:var(--smp-space-5); overflow-y:auto; display:grid; gap:var(--smp-space-4); align-content:start; transition:transform .3s ease; inset-inline-end:0; box-shadow:-4px 0 24px rgba(0,0,0,.08); transform:translateX(100%); }
      :host-context(html[dir="rtl"]) .drawer-content { inset-inline-end:0; inset-inline-start:auto; box-shadow:4px 0 24px rgba(0,0,0,.08); transform:translateX(-100%); }
      .category-drawer.open .drawer-content { transform:translateX(0); }
      .drawer-header { display:flex; gap:var(--smp-space-3); align-items:flex-start; }
      .drawer-header h3 { margin:8px 0 4px; font-size:1.15rem; letter-spacing:-.04em; }
      .drawer-header p { margin:0; color:var(--smp-muted); line-height:1.4; font-size:.9rem; }
      .drawer-stats { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-2); }
      .stat-item { border:1px solid var(--smp-border); border-radius:10px; padding:var(--smp-space-3); display:grid; gap:4px; background:var(--smp-surface-soft); }
      .stat-item span { font-size:.8rem; color:var(--smp-muted); font-weight:700; }
      .stat-item strong { font-size:1.3rem; letter-spacing:-.04em; }
      .assign-panel { border:1px solid var(--smp-border); border-radius:12px; background:var(--smp-surface-soft); padding:var(--smp-space-4); display:grid; gap:var(--smp-space-3); }
      .assign-card { display:flex; align-items:center; gap:var(--smp-space-3); padding:var(--smp-space-3); border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface); }
      .assign-card .thumb { width:48px; height:48px; border-radius:12px; background:var(--smp-primary-soft); display:grid; place-items:center; font-weight:900; font-size:.85rem; color:var(--smp-primary); overflow:hidden; flex-shrink:0; }
      .assign-card .thumb img { width:100%; height:100%; object-fit:cover; }
      .assign-card div { flex:1; min-width:0; }
      .assign-card div strong { display:block; font-size:.9rem; }
      .assign-card div span { display:block; font-size:.8rem; color:var(--smp-muted); margin-top:2px; }
      .product-filter-toolbar { display:grid; grid-template-columns:minmax(0,1fr) minmax(140px,auto) minmax(120px,auto); gap:var(--smp-space-2); }
      .product-filter-toolbar input,.product-filter-toolbar select { box-sizing:border-box; width:100%; min-width:0; min-height:44px; padding:8px 10px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface-soft); color:var(--smp-text); font:inherit; font-size:var(--smp-density-text-body); }
      .product-filter-toolbar input:focus-visible,.product-filter-toolbar select:focus-visible { outline:2px solid var(--smp-primary); outline-offset:2px; }
      .product-toolbar { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; font-size:var(--smp-density-text-body); color:var(--smp-muted); position:sticky; top:0; z-index:1; background:var(--smp-surface); padding:8px 0; }
      .product-toolbar div { display:flex; gap:8px; align-items:center; }
      .product-toolbar-selection { min-width:0; flex-wrap:wrap; }
      .select-visible { display:inline-flex; align-items:center; gap:8px; min-height:44px; cursor:pointer; font-size:var(--smp-density-text-body); }
      .selection-count { font-size:var(--smp-density-text-body); font-weight:750; color:var(--smp-primary); }
      .selection-count-empty { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
      .product-selection-control { flex:0 0 auto; width:20px; height:20px; margin:0; accent-color:var(--smp-primary); cursor:pointer; }
      .product-selection-control:focus-visible { outline:2px solid var(--smp-primary); outline-offset:3px; }
      .product-toolbar button { border:1px solid var(--smp-border); border-radius:12px; background:var(--smp-surface-soft); color:var(--smp-text); padding:7px 14px; cursor:pointer; transition:all .2s; font-size:var(--smp-density-text-body); min-height:44px; }
      .product-toolbar button:disabled { opacity:.5; cursor:default; }
      .product-toolbar button:hover:not(:disabled) { border-color:var(--smp-primary); background:var(--smp-primary-soft); }
      .product-toolbar b { font-size:var(--smp-density-text-body); }
      .bulk-assignment-bar { display:flex; align-items:center; justify-content:space-between; gap:var(--smp-space-2); flex-wrap:wrap; padding:var(--smp-space-2); border:1px solid var(--smp-primary-soft); border-radius:12px; background:var(--smp-primary-soft); color:var(--smp-text); }
      .bulk-assignment-count { font-weight:750; font-size:var(--smp-density-text-body); }
      .bulk-assignment-controls { display:flex; align-items:center; gap:var(--smp-space-2); flex:1 1 320px; justify-content:flex-end; min-width:0; }
      .bulk-assignment-controls select { box-sizing:border-box; flex:1 1 180px; min-width:0; min-height:44px; padding:8px 10px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface); color:var(--smp-text); font:inherit; font-size:var(--smp-density-text-body); }
      .bulk-assignment-controls select:focus-visible { outline:2px solid var(--smp-primary); outline-offset:2px; }
      .bulk-assignment-controls button { flex:0 0 auto; min-height:44px; }
      .product-list { display:grid; gap:8px; }
      .product-row { display:flex; flex-wrap:wrap; align-items:center; gap:var(--smp-space-2); min-width:0; padding:var(--smp-space-2); border:1px solid transparent; border-radius:16px; background:var(--smp-surface-soft); color:var(--smp-text); transition:background .15s,border-color .15s,box-shadow .15s; }
      .product-row:hover { border-color:var(--smp-primary-soft); background:var(--smp-surface); box-shadow:var(--smp-shadow-soft); }
      .product-row.selected { border-color:var(--smp-primary); background:var(--smp-primary-soft); }
      .product-row:focus-within { border-color:var(--smp-primary); }
      .product-select-area { display:flex; align-items:center; flex:1 1 auto; gap:var(--smp-space-2); min-width:0; padding:2px; border-radius:12px; cursor:pointer; }
      .product-row .thumb { width:44px; height:44px; flex:0 0 44px; border-radius:12px; background:var(--smp-primary-soft); display:grid; place-items:center; font-weight:900; font-size:.8rem; color:var(--smp-primary); overflow:hidden; }
      .product-row .thumb img { width:100%; height:100%; object-fit:cover; }
      .product-row .product-copy { flex:1 1 auto; min-width:0; }
      .product-row .product-copy strong { display:block; font-size:.9rem; }
      .product-row .product-copy > span { display:block; font-size:.78rem; color:var(--smp-muted); margin-top:1px; overflow-wrap:anywhere; }
      .product-row .stock { flex:0 0 74px; text-align:center; }
      .product-row .stock span { font-size:.7rem; color:var(--smp-muted); text-transform:uppercase; display:block; letter-spacing:.04em; }
      .product-row .stock b { font-size:.95rem; }
      .product-row .stock.low b { color:var(--smp-danger); }
      .product-row .product-price { font-size:1rem; letter-spacing:-.02em; flex:0 0 auto; }
      .product-details-link { display:inline-flex; align-items:center; justify-content:center; flex:0 0 auto; min-height:44px; padding:6px 10px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface); color:var(--smp-primary); text-decoration:none; font-size:var(--smp-density-text-body); font-weight:750; white-space:nowrap; }
      .product-details-link:hover { border-color:var(--smp-primary); background:var(--smp-primary-soft); }
      .product-details-link:focus-visible { outline:2px solid var(--smp-primary); outline-offset:2px; }
      .product-row-actions { display:flex; align-items:center; flex:1 0 100%; gap:8px; min-width:0; padding-inline-start:calc(20px + var(--smp-space-2)); }
      .product-row-actions select { box-sizing:border-box; flex:1 1 180px; min-width:0; min-height:44px; padding:8px 10px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface); color:var(--smp-text); font:inherit; font-size:var(--smp-density-text-body); }
      .product-row-actions select:focus-visible { outline:2px solid var(--smp-primary); outline-offset:2px; }
      .product-row-actions button { flex:0 0 auto; min-height:44px; }
      @media(max-width:620px) {
        .product-filter-toolbar { grid-template-columns:1fr; }
        .bulk-assignment-controls { flex-basis:100%; flex-wrap:wrap; }
        .bulk-assignment-controls select { flex-basis:100%; }
        .bulk-assignment-controls button { width:100%; }
        .product-select-area { flex:1 1 100%; flex-wrap:wrap; }
        .product-row .product-copy { flex:1 1 calc(100% - 88px); }
        .product-row .stock { margin-inline-start:auto; }
        .product-details-link { margin-inline-start:auto; }
        .product-row-actions { flex-wrap:wrap; padding-inline-start:0; }
        .product-row-actions select { flex-basis:100%; }
      }

      .category-modal { position:fixed; inset:0; z-index:1100; visibility:hidden; display:grid; place-items:center; }
      .category-modal.open { visibility:visible; }
      .modal-backdrop { position:absolute; inset:0; background:rgba(0,0,0,.35); backdrop-filter:blur(3px); opacity:0; transition:opacity .25s; }
      .category-modal.open .modal-backdrop { opacity:1; }
      .modal-content { position:relative; box-sizing:border-box; background:var(--smp-surface); border-radius:12px; padding:18px; width:min(480px, calc(100vw - 32px)); max-height:calc(100dvh - 32px); overflow-y:auto; box-shadow:0 8px 40px rgba(0,0,0,.18); transform:scale(.94) translateY(12px); opacity:0; transition:all .3s ease; }
      .category-modal.open .modal-content { transform:scale(1) translateY(0); opacity:1; }
      .modal-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:var(--smp-space-3); }
      .modal-header h3 { margin:0; font-size:1.05rem; line-height:1.3; letter-spacing:-.03em; }
      .category-form { display:grid; gap:var(--smp-space-3); }
      .category-form label { display:grid; gap:4px; color:var(--smp-muted); font-weight:850; font-size:var(--smp-density-text-body); }
      .category-form input,.category-form textarea,.category-form select { box-sizing:border-box; width:100%; min-height:var(--smp-density-control-height); border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface-soft); color:var(--smp-text); padding:8px 10px; font-size:var(--smp-density-text-body); outline:0; }
      .category-form input:focus,.category-form textarea:focus,.category-form select:focus { border-color:var(--smp-primary); box-shadow:0 0 0 3px var(--smp-primary-soft); }
      .icon-picker-control{display:grid;grid-template-columns:40px minmax(0,1fr);gap:8px;align-items:center}.icon-picker-control img{width:40px;height:40px;object-fit:contain;border-radius:10px}
      .form-actions { display:flex; gap:var(--smp-space-2); flex-wrap:wrap; }
      .success { margin:0; color:var(--smp-success); font-weight:900; }

      .role-workflow { padding:14px 16px; margin-bottom:16px; border-color:var(--smp-role-border,var(--smp-border)); background-image:var(--smp-role-gradient); }
      .role-workflow .workflow-icon { width:42px; height:42px; object-fit:contain; }
      .role-workflow span { display:block; color:var(--smp-muted); margin-top:4px; line-height:1.35; }
      .categories-list-section { min-height:200px; }
      @media(max-width:860px){ .kpi-row{grid-template-columns:1fr} .categories-grid{grid-template-columns:1fr} .drawer-content{width:100%} }
    `,
  ],
})
export class ProductCategoriesPage implements OnInit {
  private readonly categoryRepository = inject(CategoryRepository);
  private readonly categoryIntentFactory = inject(CategoryIntentFactory);
  private readonly productRepository = inject(ProductRepository);
  private readonly translate = inject(TranslateService);
  private readonly currentLanguage = toSignal(
    this.translate.onLangChange.pipe(map(({ lang }) => lang)),
    { initialValue: this.translate.currentLang || this.translate.defaultLang || 'fr' },
  );
  private readonly toast = inject(ToastService);
  readonly categoryIcons = CATEGORY_ICON_CATALOG;
  readonly productImage = inject(ProductImageService);
  readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);
  readonly session = inject(AuthSessionService);
  readonly userContext = inject(UserContextService);
  readonly trackByIndex = (i: number) => i;
  readonly trackById = (_: number, item: { id?: string }) => item.id;
  readonly String = String;

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly isAgent = computed(() => this.session.role() === 'AGENT');
  readonly workflowTitle = computed(() => {
    this.currentLanguage();
    return this.translate.instant(this.userContext.rolePersona().headlineKey);
  });
  readonly workflowDescription = computed(() => {
    this.currentLanguage();
    return this.translate.instant(this.userContext.rolePersona().descriptionKey);
  });

  readonly categoriesPage = signal<import('../../../core/models/paged-response.model').PagedResponse<ProductCategory> | null>(null);
  readonly availableCategories = signal<ProductCategory[]>([]);
  readonly categoryPageIndex = signal(0);
  readonly selectedCategory = signal<ProductCategory | null>(null);
  readonly productsPage = signal<ProductPage | null>(null);
  readonly products = signal<ProductSummary[]>([]);
  readonly selectedProductIds = signal<string[]>([]);
  readonly selectedProductCount = computed(() => this.selectedProductIds().length);
  readonly productSearchTerm = signal('');
  readonly productSort = signal<'recent' | 'name-asc' | 'name-desc'>('recent');
  readonly productStockFilter = signal<'all' | 'instock' | 'out'>('all');
  readonly bulkCategoryTarget = signal('');
  readonly bulkAssignConfirmOpen = signal(false);
  readonly bulkAssigning = signal(false);
  readonly bulkPendingProductIds = signal<string[]>([]);
  readonly bulkPendingDestination = signal<ProductCategory | null>(null);
  readonly productPageIndex = signal(0);
  readonly loadingCategories = signal(false);
  readonly loadingAvailableCategories = signal(false);
  readonly loadingProducts = signal(false);
  readonly saving = signal(false);
  readonly assigningProduct = signal(false);
  readonly assigningProductId = signal<string | null>(null);
  readonly individualCategoryTargets = signal<Record<string, string>>({});
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly editingId = signal<string | null>(null);
  readonly selectedProductForCategory = signal<ProductSummary | null>(null);
  readonly showModal = signal(false);
  readonly deleteConfirmOpen = signal(false);
  readonly deleteTarget = signal<ProductCategory | null>(null);
  readonly deleting = signal(false);

  private readonly productSearchChanges = new Subject<string>();
  query = '';
  form: CategoryUpsertRequest = { nom: '', description: '', icon: this.categoryIcons.defaultCode };

  ngOnInit(): void {
    this.loadCategories();
    this.loadAvailableCategories();
    this.productSearchChanges
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.productPageIndex.set(0);
        this.loadProducts();
      });
  }

  loadCategories(): void {
    this.loadingCategories.set(true);
    this.categoryRepository
      .list(this.query, this.categoryPageIndex(), 12)
      .pipe(
        catchError(() => {
          this.error.set(this.translate.instant('products.categories.loadCategoriesError'));
          return of(null);
        }),
        finalize(() => this.loadingCategories.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        if (!page) return;
        this.categoriesPage.set(page);
        const selected = this.selectedCategory();
        if (selected) {
          this.selectedCategory.set(page.content.find((category) => category.id === selected.id) ?? null);
        }
      });
  }

  loadAvailableCategories(): void {
    this.loadingAvailableCategories.set(true);
    this.categoryRepository
      .all()
      .pipe(
        catchError(() => {
          this.error.set(this.translate.instant('products.categories.loadCategoriesError'));
          return of([] as ProductCategory[]);
        }),
        finalize(() => this.loadingAvailableCategories.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((categories) => this.availableCategories.set(categories));
  }

  changePage(page: number): void {
    const next = Math.max(0, page);
    this.categoryPageIndex.set(next);
    this.loadCategories();
  }

  onSearch(term: string): void {
    this.query = term;
    this.categoryPageIndex.set(0);
    this.loadCategories();
  }

  selectCategory(category: ProductCategory): void {
    if (this.selectedCategory()?.id !== category.id) {
      this.clearProductSelection();
      this.individualCategoryTargets.set({});
      this.bulkCategoryTarget.set('');
      this.bulkAssignConfirmOpen.set(false);
      this.bulkPendingProductIds.set([]);
      this.bulkPendingDestination.set(null);
    }
    this.selectedCategory.set(category);
    this.selectedProductForCategory.set(null);
    this.success.set(null);
    this.productPageIndex.set(0);
    this.loadProducts();
  }

  editCategory(category: ProductCategory): void {
    this.editingId.set(category.id);
    this.form = { nom: category.name, description: category.description ?? '', icon: this.categoryIcons.normalize(category.icon) };
    this.showModal.set(true);
  }

  openCreateModal(): void {
    this.editingId.set(null);
    this.form = { nom: '', description: '', icon: this.categoryIcons.defaultCode };
    this.error.set(null);
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
    this.resetForm();
  }

  closeDrawer(): void {
    this.selectedCategory.set(null);
    this.selectedProductForCategory.set(null);
    this.clearProductSelection();
    this.bulkCategoryTarget.set('');
    this.bulkAssignConfirmOpen.set(false);
    this.bulkPendingProductIds.set([]);
    this.bulkPendingDestination.set(null);
    this.individualCategoryTargets.set({});
    this.success.set(null);
  }

  resetForm(): void {
    this.editingId.set(null);
    this.form = { nom: '', description: '', icon: this.categoryIcons.defaultCode };
    this.error.set(null);
  }

  saveCategory(): void {
    const request: CategoryUpsertRequest = {
      nom: this.form.nom.trim(),
      description: this.form.description?.trim() || undefined,
      icon: this.categoryIcons.normalize(this.form.icon),
    };
    if (!request.nom) {
      this.error.set(this.translate.instant('products.categories.nameRequired'));
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    const editingId = this.editingId();
    if (editingId) {
      this.categoryIntentFactory.update(editingId, request);
    } else {
      this.categoryIntentFactory.create(request);
    }
    const request$ = editingId ? this.categoryRepository.update(editingId, request) : this.categoryRepository.create(request);
    request$
      .pipe(
        catchError(() => {
          this.toast.error(this.translate.instant('products.categories.saveBackendError'));
          return of(null);
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((category) => {
        if (!category) return;
        this.toast.success(this.translate.instant(editingId
          ? 'products.categories.update_success'
          : 'products.categories.create_success'));
        this.closeModal();
        this.loadCategories();
        this.loadAvailableCategories();
        this.selectCategory(category);
      });
  }

  deleteCategory(category: ProductCategory): void {
    if (category.productsCount > 0) {
      this.error.set(this.translate.instant('products.categories.deleteUxRefused'));
      return;
    }
    this.deleteTarget.set(category);
    this.deleteConfirmOpen.set(true);
  }

  onDeleteConfirm(): void {
    const category = this.deleteTarget();
    if (!category) return;
    this.deleting.set(true);
    this.categoryIntentFactory.delete(category.id);
    this.categoryRepository
      .delete(category.id)
      .pipe(
        catchError(() => {
          this.toast.error(this.translate.instant('products.categories.deleteBackendError'));
          return of(null);
        }),
        finalize(() => { this.deleting.set(false); this.deleteConfirmOpen.set(false); this.deleteTarget.set(null); }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result === null) return;
        this.toast.success(this.translate.instant('products.categories.delete_success'));
        this.selectedCategory.set(null);
        this.products.set([]);
        this.productsPage.set(null);
        this.loadCategories();
        this.loadAvailableCategories();
      });
  }

  onDeleteCancel(): void {
    this.deleteConfirmOpen.set(false);
    this.deleteTarget.set(null);
  }

  selectProductForCategory(product: ProductSummary): void {
    this.selectedProductForCategory.set(product);
    this.success.set(null);
    this.error.set(null);
  }

  individualCategoryTarget(productId: string): string {
    return this.individualCategoryTargets()[productId] ?? '';
  }

  setIndividualCategoryTarget(productId: string, categoryId: string): void {
    this.individualCategoryTargets.update((current) => ({ ...current, [productId]: categoryId }));
  }

  canAssignProduct(product: ProductSummary): boolean {
    const sourceCategoryId = product.categoryId || this.selectedCategory()?.id;
    const targetCategoryId = this.individualCategoryTarget(product.id);
    return Boolean(
      sourceCategoryId
      && targetCategoryId
      && targetCategoryId !== sourceCategoryId
      && this.availableCategories().some((category) => category.id === targetCategoryId),
    );
  }

  assignProductToCategory(product: ProductSummary): void {
    const sourceCategoryId = product.categoryId || this.selectedCategory()?.id;
    const destinationCategoryId = this.individualCategoryTarget(product.id);
    const destination = this.availableCategories().find((category) => category.id === destinationCategoryId);
    if (!sourceCategoryId || !destination) {
      this.error.set(this.translate.instant('products.categories.selectDestinationError'));
      return;
    }
    if (destinationCategoryId === sourceCategoryId) {
      this.success.set(this.translate.instant('products.categories.alreadyClassified', {
        product: product.designation,
        category: destination.name,
      }));
      return;
    }

    this.assigningProductId.set(product.id);
    this.error.set(null);
    this.success.set(null);
    this.reclassifyProduct(product, sourceCategoryId, destination.id)
      .pipe(
        finalize(() => this.assigningProductId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((assigned) => {
        if (!assigned) {
          this.loadCategories();
          this.loadProducts();
          return;
        }
        this.success.set(this.translate.instant('products.categories.classifiedSuccess', {
          product: product.designation,
          category: destination.name,
        }));
        this.setProductSelected(product.id, false);
        this.clearIndividualCategoryTarget(product.id);
        this.productPageIndex.set(0);
        this.loadCategories();
        this.loadProducts();
      });
  }

  private clearIndividualCategoryTarget(productId: string): void {
    const next = { ...this.individualCategoryTargets() };
    delete next[productId];
    this.individualCategoryTargets.set(next);
  }

  private reclassifyProduct(product: ProductSummary, sourceCategoryId: string | undefined, destinationCategoryId: string) {
    return this.productRepository.getById(product.id).pipe(
      catchError(() => {
        this.error.set(this.translate.instant('products.categories.productUnavailable'));
        return of(null);
      }),
      switchMap((latestProduct) => {
        if (!latestProduct) return of(false);
        if (latestProduct.active === false || latestProduct.categoryId !== sourceCategoryId) {
          this.error.set(this.translate.instant('products.categories.productChanged'));
          return of(false);
        }
        return this.categoryRepository.assignProducts(destinationCategoryId, [product.id]).pipe(
          map(() => true),
          catchError(() => {
            this.error.set(this.translate.instant('products.categories.reclassifyBackendError'));
            return of(false);
          }),
        );
      }),
    );
  }

  isProductSelected(productId: string): boolean {
    return this.selectedProductIds().includes(productId);
  }

  areAllVisibleProductsSelected(): boolean {
    const visible = this.products();
    return visible.length > 0 && visible.every((product) => this.isProductSelected(product.id));
  }

  areSomeVisibleProductsSelected(): boolean {
    return this.products().some((product) => this.isProductSelected(product.id));
  }

  setProductSelected(productId: string, selected: boolean): void {
    this.selectedProductIds.update((current) => {
      const next = new Set(current);
      if (selected) next.add(productId);
      else next.delete(productId);
      return [...next];
    });
  }

  setVisibleProductsSelected(selected: boolean): void {
    const visibleIds = this.products().map((product) => product.id);
    this.selectedProductIds.update((current) => {
      const next = new Set(current);
      for (const productId of visibleIds) {
        if (selected) next.add(productId);
        else next.delete(productId);
      }
      return [...next];
    });
  }

  onProductSearch(term: string): void {
    this.productSearchTerm.set(term);
    this.productSearchChanges.next(term.trim());
  }

  setProductSort(sort: 'recent' | 'name-asc' | 'name-desc'): void {
    this.productSort.set(sort);
    this.productPageIndex.set(0);
    this.loadProducts();
  }

  setProductStockFilter(filter: 'all' | 'instock' | 'out'): void {
    this.productStockFilter.set(filter);
    this.productPageIndex.set(0);
    this.loadProducts();
  }

  onProductRowClick(productId: string, event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest('a, button, input, select, option, label, .product-row-actions')) return;
    this.setProductSelected(productId, !this.isProductSelected(productId));
  }

  canBulkAssign(): boolean {
    const sourceCategoryId = this.selectedCategory()?.id;
    const destinationCategoryId = this.bulkCategoryTarget();
    return Boolean(
      this.selectedProductCount() > 0
      && sourceCategoryId
      && destinationCategoryId
      && destinationCategoryId !== sourceCategoryId
      && this.availableCategories().some((category) => category.id === destinationCategoryId),
    );
  }

  bulkConfirmationMessage(): string {
    const destination = this.bulkPendingDestination();
    return this.translate.instant('products.categories.bulkConfirmMessage', {
      count: this.bulkPendingProductIds().length,
      category: destination?.name ?? '',
    });
  }

  requestBulkCategoryChange(): void {
    const destination = this.availableCategories().find((category) => category.id === this.bulkCategoryTarget());
    if (!this.canBulkAssign() || !destination) {
      this.error.set(this.translate.instant('products.categories.selectDestinationError'));
      return;
    }
    this.error.set(null);
    this.success.set(null);
    this.bulkPendingProductIds.set([...this.selectedProductIds()]);
    this.bulkPendingDestination.set(destination);
    this.bulkAssignConfirmOpen.set(true);
  }

  cancelBulkCategoryChange(): void {
    if (this.bulkAssigning()) return;
    this.bulkAssignConfirmOpen.set(false);
    this.bulkPendingProductIds.set([]);
    this.bulkPendingDestination.set(null);
  }

  confirmBulkCategoryChange(): void {
    const sourceCategoryId = this.selectedCategory()?.id;
    const destination = this.bulkPendingDestination();
    const productIds = [...this.bulkPendingProductIds()];
    if (!sourceCategoryId || !destination || destination.id === sourceCategoryId || productIds.length === 0) {
      this.bulkAssignConfirmOpen.set(false);
      this.error.set(this.translate.instant('products.categories.selectDestinationError'));
      return;
    }

    this.bulkAssigning.set(true);
    this.error.set(null);
    from(productIds).pipe(
      mergeMap((productId) => this.productRepository.getById(productId).pipe(
        map((product) => ({ productId, product })),
        catchError(() => of({ productId, product: null })),
      ), 4),
      toArray(),
      switchMap((results) => {
        const unavailableIds = results.filter((result) => !result.product).map((result) => result.productId);
        const changedIds = results
          .filter((result) => result.product && (result.product.active === false || result.product.categoryId !== sourceCategoryId))
          .map((result) => result.productId);
        const staleIds = new Set([...unavailableIds, ...changedIds]);
        if (staleIds.size > 0) {
          this.selectedProductIds.update((selectedIds) => selectedIds.filter((id) => !staleIds.has(id)));
          const messageKey = unavailableIds.length > 0
            ? 'products.categories.bulkProductUnavailable'
            : 'products.categories.bulkProductChanged';
          this.error.set(this.translate.instant(messageKey));
          return of(false);
        }
        return this.categoryRepository.assignProducts(destination.id, productIds).pipe(
          map(() => true),
          catchError(() => {
            this.error.set(this.translate.instant('products.categories.bulkBackendError'));
            return of(false);
          }),
        );
      }),
      catchError(() => {
        this.error.set(this.translate.instant('products.categories.bulkBackendError'));
        return of(false);
      }),
      finalize(() => {
        this.bulkAssigning.set(false);
        this.bulkAssignConfirmOpen.set(false);
        this.bulkPendingProductIds.set([]);
        this.bulkPendingDestination.set(null);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((assigned) => {
      if (assigned) {
        this.selectedProductIds.update((selectedIds) => selectedIds.filter((id) => !productIds.includes(id)));
        this.bulkCategoryTarget.set('');
        this.productPageIndex.set(0);
        this.success.set(this.translate.instant('products.categories.bulkSuccess', { count: productIds.length }));
      }
      this.loadCategories();
      this.loadProducts();
    });
  }

  private clearProductSelection(): void {
    this.selectedProductIds.set([]);
  }

  assignSelectedProduct(category: ProductCategory): void {
    const product = this.selectedProductForCategory();
    if (!product) {
      this.error.set(this.translate.instant('products.categories.selectProductError'));
      return;
    }
    if (product.categoryId === category.id) {
      this.success.set(this.translate.instant('products.categories.alreadyClassified', { product: product.designation, category: category.name }));
      return;
    }

    this.assigningProduct.set(true);
    this.error.set(null);
    this.success.set(null);
    this.reclassifyProduct(product, product.categoryId, category.id)
      .pipe(
        finalize(() => this.assigningProduct.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((assigned) => {
        if (!assigned) {
          this.loadCategories();
          this.loadProducts();
          return;
        }
        this.success.set(this.translate.instant('products.categories.classifiedSuccess', { product: product.designation, category: category.name }));
        this.selectedProductForCategory.set(null);
        this.productPageIndex.set(0);
        this.loadCategories();
        this.loadProducts();
      });
  }

  changeProductPage(delta: number): void {
    const next = Math.max(0, this.productPageIndex() + delta);
    this.productPageIndex.set(next);
    this.loadProducts();
  }

  canNextProducts(): boolean {
    const page = this.productsPage();
    return Boolean(page && this.productPageIndex() + 1 < page.totalPages);
  }

  money(value?: number | null): string {
    return this.currencySvc.format(value);
  }

  productSalePrice(product: import('../models/product.model').ProductSummary): string {
    if (product.pricing?.saleTtc === null) return '—';
    const amount = product.salePrice ?? product.pricing?.saleTtc;
    return this.currencySvc.formatInCurrency(amount, product.pricing?.currency ?? null);
  }

  totalProductsCount(): number {
    return (this.categoriesPage()?.content || []).reduce((sum, category) => sum + (category.productsCount ?? 0), 0);
  }

  initials(product: ProductSummary): string {
    return product.designation
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }

  private loadProducts(): void {
    const category = this.selectedCategory();
    if (!category) return;
    this.loadingProducts.set(true);
    const selectedSort = this.productSort();
    const sort = selectedSort === 'recent' ? 'dateCreation' : 'nom';
    const direction = selectedSort === 'name-desc' ? 'DESC' : selectedSort === 'recent' ? 'DESC' : 'ASC';
    this.productRepository
      .listByQuery({
        page: this.productPageIndex(),
        pageSize: 8,
        categoryId: category.id,
        search: this.productSearchTerm().trim() || undefined,
        stockStatus: this.productStockFilter(),
        sort,
        direction,
      })
      .pipe(
        catchError(() => {
          this.error.set(this.translate.instant('products.categories.loadProductsError'));
          return of({ content: [], totalElements: 0, totalPages: 1, number: 0, size: 8 });
        }),
        finalize(() => this.loadingProducts.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.productsPage.set(page);
        this.products.set(page.content);
      });
  }
}
