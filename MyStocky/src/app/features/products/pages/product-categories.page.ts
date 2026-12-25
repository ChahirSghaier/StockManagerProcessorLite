import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, distinctUntilChanged, finalize, from, map, mergeMap, of, Subject, switchMap, toArray } from 'rxjs';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { ProductSelectorComponent } from '../../../shared/business-selectors/product-selector/product-selector.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { CategoryRepository } from '../data/category.repository';
import { ProductPage, ProductRepository } from '../data/product.repository';
import { CategoryUpsertRequest, ProductCategory } from '../models/category.model';
import { ProductSummary } from '../models/product.model';
import { CATEGORY_ICON_CATALOG } from '../presentation/category-icon-catalog';
import { CategoryIntentFactory } from '../services/category-intent.factory';
import { ProductImageService } from '../services/product-image.service';

interface CategoryTreeNode {
  category: ProductCategory;
  depth: number;
  hasChildren: boolean;
  childCount: number;
  directCount: number;
  totalCount: number;
  expanded: boolean;
  isEmpty: boolean;
}

type TreeFilterMode = 'all' | 'empty' | 'roots';

@Component({
  selector: 'app-product-categories-page',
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
    ProductSelectorComponent,
    ConfirmModalComponent,
    SmpButtonComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'products.categories.eyebrow' | translate"
      [title]="'products.categories.title' | translate"
      [description]="'products.categories.description' | translate"
    >
      <a smpButton variant="secondary" size="sm" routerLink="/app/products">
        {{ 'products.categories.backToProducts' | translate }}
      </a>
      <button
        *ngIf="isAdmin()"
        smpButton
        variant="primary"
        size="sm"
        type="button"
        (click)="openCreateModal()"
      >
        + {{ 'products.categories.newCategory' | translate }}
      </button>
    </app-page-header>

    <!-- CONCEPT SEPARATION NOTICE -->
    <section class="concept-banner" role="note">
      <div class="concept-icon" aria-hidden="true">i</div>
      <div class="concept-copy">
        <strong>{{ 'products.categories.concept_title' | translate }}</strong>
        <span>{{ 'products.categories.concept_desc' | translate }}</span>
      </div>
      <a smpButton variant="secondary" size="sm" routerLink="/app/entreprise/configuration">
        {{ 'products.categories.concept_link' | translate }}
      </a>
    </section>

    <div class="smp-card error-wrap" *ngIf="error()">
      <app-error-state
        [title]="'error.default_title' | translate"
        [description]="error() ?? ''"
        [retryLabel]="'error.retry_btn' | translate"
        (retry)="loadCategories()"
      />
    </div>

    <!-- COMPACT KPI STRIP -->
    <section class="kpi-strip">
      <article class="kpi-tile tone-primary">
        <span class="kpi-label">{{ 'products.categories.kpiCategoriesLabel' | translate }}</span>
        <strong class="kpi-value tabular">{{ allCategoriesCount() }}</strong>
        <small class="kpi-sub">{{ 'products.categories.kpiCategoriesHint' | translate }}</small>
      </article>
      <article class="kpi-tile">
        <span class="kpi-label">{{ 'products.categories.kpiHierarchyLabel' | translate }}</span>
        <strong class="kpi-value tabular">{{ rootCategoriesCount() }} / {{ subCategoriesCount() }}</strong>
        <small class="kpi-sub">{{ 'products.categories.kpiHierarchyHint' | translate }}</small>
      </article>
      <article class="kpi-tile tone-success">
        <span class="kpi-label">{{ 'products.categories.kpiTotalProductsLabel' | translate }}</span>
        <strong class="kpi-value tabular">{{ totalProductsCount() }}</strong>
        <small class="kpi-sub">{{ 'products.categories.kpiTotalProductsHint' | translate }}</small>
      </article>
      <article class="kpi-tile" [class.tone-warning]="emptyCategoriesCount() > 0">
        <span class="kpi-label">{{ 'products.categories.kpiEmptyLabel' | translate }}</span>
        <strong class="kpi-value tabular">{{ emptyCategoriesCount() }}</strong>
        <small class="kpi-sub">{{ 'products.categories.kpiEmptyHint' | translate }}</small>
      </article>
    </section>

    <!-- TWO-ZONE HIERARCHICAL WORKSPACE -->
    <section class="workspace-grid">
      <!-- LEFT ZONE: TREE -->
      <aside class="tree-pane smp-card" [attr.aria-label]="'products.categories.tree_label' | translate">
        <div class="tree-header">
          <input
            type="search"
            class="tree-search"
            [ngModel]="query"
            (ngModelChange)="onSearch($event)"
            [placeholder]="'products.categories.searchPlaceholder' | translate"
            [attr.aria-label]="'products.categories.searchPlaceholder' | translate"
          />
          <div class="tree-filters" role="group">
            <button type="button" [class.active]="treeFilter() === 'all'" (click)="treeFilter.set('all')">
              {{ 'products.categories.filter_all' | translate }}
            </button>
            <button type="button" [class.active]="treeFilter() === 'roots'" (click)="treeFilter.set('roots')">
              {{ 'products.categories.filter_roots' | translate }}
            </button>
            <button type="button" [class.active]="treeFilter() === 'empty'" (click)="treeFilter.set('empty')">
              {{ 'products.categories.filter_empty' | translate }}
            </button>
          </div>
        </div>

        <app-skeleton-list *ngIf="loadingCategories()" [rows]="6" />

        <div class="tree-list" *ngIf="!loadingCategories() && visibleTreeNodes().length > 0" role="tree">
          <div
            *ngFor="let node of visibleTreeNodes(); trackBy: trackByTreeNode"
            class="tree-row"
            role="treeitem"
            [attr.aria-level]="node.depth + 1"
            [attr.aria-selected]="selectedCategory()?.id === node.category.id"
            [attr.aria-expanded]="node.hasChildren ? node.expanded : null"
            [class.active]="selectedCategory()?.id === node.category.id"
            [class.is-empty]="node.isEmpty"
            [class.is-inactive]="node.category.active === false"
            [style.padding-inline-start.px]="10 + node.depth * 18"
            (click)="selectCategory(node.category)"
          >
            <button
              type="button"
              class="chevron-btn"
              [class.hidden]="!node.hasChildren"
              (click)="toggleNode(node.category.id, $event)"
              [attr.aria-label]="node.expanded ? ('products.categories.collapse' | translate) : ('products.categories.expand' | translate)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="13" height="13" [class.rotated]="node.expanded" aria-hidden="true">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>

            <span class="tree-icon" [style.border-color]="node.category.color || null">
              <img [src]="categoryIcons.asset(node.category.icon)" alt="" aria-hidden="true" />
            </span>

            <div class="tree-copy">
              <div class="tree-title-row">
                <span class="status-dot" [class.inactive]="node.category.active === false" [title]="node.category.active === false ? ('products.categories.status_inactive' | translate) : ('products.categories.status_active' | translate)"></span>
                <strong>{{ node.category.name }}</strong>
              </div>
              <small *ngIf="node.isEmpty" class="empty-tag">{{ 'products.categories.empty_badge' | translate }}</small>
              <small *ngIf="!node.isEmpty && node.hasChildren" class="tree-sub">
                {{ 'products.categories.subcat_count' | translate:{ count: node.childCount } }}
              </small>
            </div>

            <span class="count-pill tabular" [class.empty]="node.totalCount === 0">
              <ng-container *ngIf="node.hasChildren && node.totalCount !== node.directCount; else directOnly">
                {{ node.directCount }}/{{ node.totalCount }}
              </ng-container>
              <ng-template #directOnly>{{ node.directCount }}</ng-template>
            </span>

            <button
              *ngIf="isAdmin()"
              type="button"
              class="quick-add-btn"
              (click)="openCreateSubcategoryModal(node.category, $event)"
              [title]="'products.categories.add_subcategory' | translate"
              [attr.aria-label]="'products.categories.add_subcategory' | translate"
            >
              +
            </button>
          </div>
        </div>

        <app-empty-state
          *ngIf="!loadingCategories() && visibleTreeNodes().length === 0"
          icon="CAT"
          [title]="'products.categories.emptyTitle' | translate"
          [description]="'products.categories.emptyDescription' | translate"
        />
      </aside>

      <!-- RIGHT ZONE: DETAIL & MANAGEMENT -->
      <section class="detail-pane smp-card">
        <ng-container *ngIf="selectedCategory() as category; else noSelection">
          <div class="detail-breadcrumb" *ngIf="breadcrumbFor(category).length">
            <ng-container *ngFor="let crumb of breadcrumbFor(category); let last = last; trackBy: trackById">
              <button type="button" *ngIf="!last" class="crumb-btn" (click)="selectCategory(crumb)">{{ crumb.name }}</button>
              <span *ngIf="!last" class="crumb-sep" aria-hidden="true">›</span>
              <strong *ngIf="last" class="crumb-current">{{ crumb.name }}</strong>
            </ng-container>
          </div>

          <header class="detail-header">
            <div class="detail-title-group">
              <div class="detail-icon" [style.border-color]="category.color || null">
                <img [src]="categoryIcons.asset(category.icon)" alt="" aria-hidden="true" />
              </div>
              <div class="detail-copy">
                <div class="detail-name-row">
                  <h2>{{ category.name }}</h2>
                  <span class="status-pill" [class.inactive]="category.active === false">
                    {{ (category.active === false ? 'products.categories.status_inactive' : 'products.categories.status_active') | translate }}
                  </span>
                </div>
                <p>{{ category.description || ('products.categories.categoryNoDescription' | translate) }}</p>
              </div>
            </div>

            <div class="detail-actions">
              <a
                smpButton
                variant="secondary"
                size="sm"
                [routerLink]="['/app/products']"
                [queryParams]="{ categoryId: category.id }"
              >
                {{ 'products.categories.filter_in_catalog' | translate }}
              </a>
              <button
                *ngIf="isAdmin()"
                smpButton
                variant="secondary"
                size="sm"
                type="button"
                (click)="openCreateSubcategoryModal(category)"
              >
                + {{ 'products.categories.add_subcategory' | translate }}
              </button>
              <button
                *ngIf="isAdmin()"
                smpButton
                variant="secondary"
                size="sm"
                type="button"
                (click)="editCategory(category)"
              >
                {{ 'products.categories.edit' | translate }}
              </button>
              <button
                *ngIf="isAdmin()"
                smpButton
                variant="danger"
                size="sm"
                type="button"
                (click)="deleteCategory(category)"
              >
                {{ 'products.categories.delete' | translate }}
              </button>
            </div>
          </header>

          <!-- STATS STRIP -->
          <div class="detail-stats">
            <div class="stat-box">
              <span>{{ 'products.categories.stat_direct' | translate }}</span>
              <strong class="tabular">{{ category.productsCount }}</strong>
            </div>
            <div class="stat-box">
              <span>{{ 'products.categories.stat_subtree' | translate }}</span>
              <strong class="tabular">{{ category.totalProductsCount ?? category.productsCount }}</strong>
            </div>
            <div class="stat-box">
              <span>{{ 'products.categories.stat_children' | translate }}</span>
              <strong class="tabular">{{ childCountFor(category) }}</strong>
            </div>
            <div class="stat-box">
              <span>{{ 'products.categories.stockValue' | translate }}</span>
              <strong class="tabular">{{ money(category.stockValue) }}</strong>
            </div>
          </div>

          <!-- DEPENDENCY WARNING -->
          <div class="dependency-warning" *ngIf="hasDependencies(category)" role="alert">
            <strong>{{ 'products.categories.dependencies_title' | translate }}</strong>
            <span>{{ dependencyMessage(category) }}</span>
          </div>

          <!-- ASSIGN PRODUCT BAR -->
          <section class="assign-panel" *ngIf="isAdmin()">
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
              <div class="assign-copy">
                <strong>{{ product.designation }}</strong>
                <span>{{ 'products.categories.currentCategoryLabel' | translate }} {{ product.category || ('products.categories.noCategory' | translate) }}</span>
              </div>
              <button smpButton variant="primary" size="sm" type="button" [disabled]="assigningProduct()" (click)="assignSelectedProduct(category)">
                {{ 'products.categories.classifyHere' | translate }}
              </button>
            </div>
            <p class="success-inline" *ngIf="success()">{{ success() }}</p>
          </section>

          <!-- PRODUCTS FILTER & TOOLBAR -->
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
              <span class="classified-total">{{ productsPage()?.totalElements ?? 0 }} {{ 'products.categories.productsClassified' | translate }}</span>
            </div>
            <div class="pager-inline">
              <button type="button" [disabled]="productPageIndex() === 0 || loadingProducts()" (click)="changeProductPage(-1)">
                {{ 'products.categories.previous' | translate }}
              </button>
              <b class="tabular">{{ 'products.categories.pageIndicator' | translate:{ current: productPageIndex() + 1, total: productsPage()?.totalPages || 1 } }}</b>
              <button type="button" [disabled]="!canNextProducts() || loadingProducts()" (click)="changeProductPage(1)">
                {{ 'products.categories.next' | translate }}
              </button>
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
                  *ngFor="let target of availableCategories(); trackBy: trackById"
                  [value]="target.id"
                  [disabled]="target.id === selectedCategory()?.id"
                >{{ target.name }}</option>
              </select>
              <button
                smpButton
                variant="primary"
                size="sm"
                type="button"
                [disabled]="!canBulkAssign() || bulkAssigning()"
                (click)="requestBulkCategoryChange()"
              >{{ 'products.categories.changeCategory' | translate }}</button>
            </div>
          </div>

          <app-skeleton-list *ngIf="loadingProducts()" [rows]="4" />

          <div class="product-list" *ngIf="!loadingProducts() && products().length > 0">
            <div
              class="product-row"
              *ngFor="let product of products(); trackBy: trackById"
              [class.selected]="isProductSelected(product.id)"
              (click)="onProductRowClick(product.id, $event)"
            >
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
                  <span>{{ product.reference || ('products.categories.noSku' | translate) }} · {{ product.barcode || ('products.categories.noBarcode' | translate) }}</span>
                </span>
                <span class="stock" [class.low]="(product.stockTotal ?? 0) <= 0">
                  <b class="tabular">{{ product.stockTotal ?? 0 }}</b>
                  <small>{{ 'products.categories.stock' | translate }}</small>
                </span>
                <strong class="product-price tabular">{{ productSalePrice(product) }}</strong>
              </label>

              <a smpButton variant="secondary" size="sm" [routerLink]="['/app/products', product.id]">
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
                    *ngFor="let target of availableCategories(); trackBy: trackById"
                    [value]="target.id"
                    [disabled]="target.id === (product.categoryId || selectedCategory()?.id)"
                  >{{ target.name }}</option>
                </select>
                <button
                  smpButton
                  variant="secondary"
                  size="sm"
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
        </ng-container>

        <ng-template #noSelection>
          <app-empty-state
            icon="CAT"
            [title]="'products.categories.select_prompt_title' | translate"
            [description]="'products.categories.select_prompt_desc' | translate"
          />
        </ng-template>
      </section>
    </section>

    <!-- CREATE / EDIT MODAL -->
    <div class="category-modal" [class.open]="showModal()" role="dialog" aria-modal="true" aria-labelledby="category-modal-title">
      <div class="modal-backdrop" (click)="closeModal()"></div>
      <div class="modal-content">
        <div class="modal-header">
          <h3 id="category-modal-title">{{ (editingId() ? 'products.categories.editCategory' : 'products.categories.newCategory') | translate }}</h3>
          <button class="icon-close" type="button" (click)="closeModal()" [attr.aria-label]="'common.close' | translate">×</button>
        </div>

        <form class="category-form" (ngSubmit)="saveCategory()">
          <label>
            <span>{{ 'products.categories.categoryNameLabel' | translate }}</span>
            <input name="categoryName" [(ngModel)]="form.nom" [placeholder]="'products.categories.categoryNamePlaceholder' | translate" required />
          </label>

          <label>
            <span>{{ 'products.categories.parent_label' | translate }}</span>
            <select name="categoryParent" [(ngModel)]="form.parentId">
              <option [ngValue]="null">{{ 'products.categories.parent_none' | translate }}</option>
              <option
                *ngFor="let opt of validParentOptions(); trackBy: trackById"
                [ngValue]="opt.id"
              >{{ opt.name }}</option>
            </select>
          </label>

          <label>
            <span>{{ 'products.categories.descriptionLabel' | translate }}</span>
            <textarea name="categoryDescription" [(ngModel)]="form.description" rows="3" [placeholder]="'products.categories.descriptionPlaceholder' | translate"></textarea>
          </label>

          <div class="modal-row-2">
            <label class="icon-picker">
              <span>{{ 'products.categories.icon_label' | translate }}</span>
              <span class="icon-picker-control">
                <img [src]="categoryIcons.asset(form.icon)" alt="" aria-hidden="true" />
                <select name="categoryIcon" [(ngModel)]="form.icon">
                  <option *ngFor="let option of categoryIcons.options; trackBy: trackByIndex" [value]="option.code">{{ option.labelKey | translate }}</option>
                </select>
              </span>
            </label>

            <label>
              <span>{{ 'products.categories.color_label' | translate }}</span>
              <input class="color-input" type="color" name="categoryColor" [(ngModel)]="form.couleur" />
            </label>
          </div>

          <label class="toggle-row">
            <input type="checkbox" name="categoryActive" [(ngModel)]="form.actif" />
            <span>{{ 'products.categories.active_toggle' | translate }}</span>
          </label>

          <div class="smp-card" *ngIf="error()">
            <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" />
          </div>

          <div class="form-actions">
            <button smpButton variant="secondary" size="sm" type="button" (click)="closeModal()">{{ 'products.categories.cancel' | translate }}</button>
            <button smpButton variant="primary" size="sm" type="submit" [disabled]="saving()">
              {{ (editingId() ? 'products.categories.save' : 'products.categories.create') | translate }}
            </button>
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
  styles: [`
    .concept-banner {
      display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
      padding: 10px 14px; margin-bottom: 12px;
      border-radius: 10px; border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
    }
    .concept-icon {
      width: 24px; height: 24px; border-radius: 50%; flex-shrink: 0;
      display: grid; place-items: center;
      background: var(--smp-primary-soft); color: var(--smp-primary);
      font-weight: 800; font-size: 0.78rem;
    }
    .concept-copy { flex: 1; min-width: 220px; display: flex; flex-direction: column; gap: 1px; font-size: 0.78rem; }
    .concept-copy strong { color: var(--smp-text); }
    .concept-copy span { color: var(--smp-muted); }

    .error-wrap { margin-bottom: 12px; }

    .kpi-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
    .kpi-tile {
      display: flex; flex-direction: column; gap: 2px;
      padding: 10px 14px; border-radius: 10px;
      border: 1px solid var(--smp-border); background: var(--smp-surface);
    }
    .kpi-tile.tone-primary { border-inline-start: 3px solid var(--smp-primary); }
    .kpi-tile.tone-success { border-inline-start: 3px solid var(--smp-success); }
    .kpi-tile.tone-warning { border-inline-start: 3px solid var(--smp-warning); }
    .kpi-label { font-size: 0.7rem; font-weight: 750; text-transform: uppercase; letter-spacing: 0.03em; color: var(--smp-muted); }
    .kpi-value { font-size: 1.2rem; font-weight: 800; color: var(--smp-text); }
    .kpi-sub { font-size: 0.72rem; color: var(--smp-muted); }

    .workspace-grid { display: grid; grid-template-columns: 350px minmax(0, 1fr); gap: 14px; align-items: start; }

    /* LEFT TREE PANE */
    .tree-pane {
      padding: 0; overflow: hidden; border: 1px solid var(--smp-border);
      border-radius: 12px; background: var(--smp-surface);
      display: flex; flex-direction: column; max-height: calc(100dvh - 220px);
    }
    .tree-header {
      padding: 10px; border-bottom: 1px solid var(--smp-border);
      background: var(--smp-surface-soft); display: grid; gap: 8px; flex-shrink: 0;
    }
    .tree-search {
      box-sizing: border-box; width: 100%; height: 34px; padding: 0 10px;
      border: 1px solid var(--smp-border); border-radius: 8px;
      background: var(--smp-surface); color: var(--smp-text); font-size: 0.8rem; outline: none;
    }
    .tree-search:focus { border-color: var(--smp-primary); }
    .tree-filters { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
    .tree-filters button {
      height: 28px; border-radius: 7px; border: 1px solid var(--smp-border);
      background: var(--smp-surface); color: var(--smp-muted);
      font-size: 0.72rem; font-weight: 700; cursor: pointer;
    }
    .tree-filters button.active { background: var(--smp-primary); border-color: var(--smp-primary); color: #fff; }

    .tree-list { overflow-y: auto; display: flex; flex-direction: column; padding: 6px 0; }
    .tree-row {
      display: flex; align-items: center; gap: 7px; min-height: 42px;
      padding-inline-end: 8px; padding-block: 5px;
      cursor: pointer; border-inline-start: 3px solid transparent;
      transition: background 0.12s ease;
    }
    .tree-row:hover { background: var(--smp-surface-soft); }
    .tree-row.active { background: var(--smp-primary-soft); border-inline-start-color: var(--smp-primary); }
    .tree-row.is-inactive { opacity: 0.65; }
    .tree-row.is-empty .tree-copy strong { color: var(--smp-muted); }

    .chevron-btn {
      width: 20px; height: 20px; flex-shrink: 0; border: 0; background: transparent;
      color: var(--smp-muted); cursor: pointer; display: grid; place-items: center; padding: 0;
    }
    .chevron-btn.hidden { visibility: hidden; pointer-events: none; }
    .chevron-btn svg { transition: transform 0.15s ease; }
    .chevron-btn svg.rotated { transform: rotate(90deg); }
    :host-context(html[dir="rtl"]) .chevron-btn svg:not(.rotated) { transform: rotate(180deg); }

    .tree-icon {
      width: 28px; height: 28px; border-radius: 8px; flex-shrink: 0;
      background: var(--smp-surface-soft); border: 1.5px solid var(--smp-border);
      display: grid; place-items: center; overflow: hidden;
    }
    .tree-icon img { width: 20px; height: 20px; object-fit: contain; }

    .tree-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .tree-title-row { display: flex; align-items: center; gap: 5px; min-width: 0; }
    .tree-title-row strong { font-size: 0.81rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .status-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--smp-success); flex-shrink: 0; }
    .status-dot.inactive { background: var(--smp-muted); }
    .empty-tag { font-size: 0.66rem; font-weight: 700; color: var(--smp-warning); }
    .tree-sub { font-size: 0.68rem; color: var(--smp-muted); }

    .count-pill {
      padding: 2px 7px; border-radius: 999px; font-size: 0.69rem; font-weight: 800;
      background: var(--smp-surface-soft); border: 1px solid var(--smp-border); color: var(--smp-text); flex-shrink: 0;
    }
    .count-pill.empty { color: var(--smp-warning); border-color: var(--smp-warning-soft); background: var(--smp-warning-soft); }

    .quick-add-btn {
      width: 22px; height: 22px; border-radius: 6px; flex-shrink: 0;
      border: 1px solid var(--smp-border); background: var(--smp-surface);
      color: var(--smp-primary); font-weight: 800; font-size: 0.82rem;
      display: grid; place-items: center; cursor: pointer; padding: 0; opacity: 0.7;
    }
    .tree-row:hover .quick-add-btn, .tree-row.active .quick-add-btn { opacity: 1; }
    .quick-add-btn:hover { background: var(--smp-primary); border-color: var(--smp-primary); color: #fff; }

    /* RIGHT DETAIL PANE */
    .detail-pane {
      padding: 16px; border: 1px solid var(--smp-border);
      border-radius: 12px; background: var(--smp-surface);
      display: grid; gap: 14px; align-content: start;
    }
    .detail-breadcrumb { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 0.75rem; color: var(--smp-muted); }
    .crumb-btn { border: 0; background: transparent; color: var(--smp-primary); font-weight: 700; cursor: pointer; padding: 0; }
    .crumb-btn:hover { text-decoration: underline; }
    .crumb-current { color: var(--smp-text); font-weight: 700; }

    .detail-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .detail-title-group { display: flex; align-items: flex-start; gap: 12px; min-width: 0; flex: 1; }
    .detail-icon {
      width: 44px; height: 44px; border-radius: 11px; flex-shrink: 0;
      border: 2px solid var(--smp-border); background: var(--smp-surface-soft);
      display: grid; place-items: center; overflow: hidden;
    }
    .detail-icon img { width: 32px; height: 32px; object-fit: contain; }
    .detail-copy { min-width: 0; }
    .detail-name-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .detail-name-row h2 { margin: 0; font-size: 1.15rem; font-weight: 800; color: var(--smp-text); }
    .detail-copy p { margin: 4px 0 0; font-size: 0.82rem; color: var(--smp-muted); line-height: 1.4; }
    .status-pill {
      padding: 2px 8px; border-radius: 999px; font-size: 0.68rem; font-weight: 800;
      background: var(--smp-success-soft); color: var(--smp-success);
    }
    .status-pill.inactive { background: var(--smp-surface-soft); color: var(--smp-muted); border: 1px solid var(--smp-border); }
    .detail-actions { display: flex; gap: 6px; flex-wrap: wrap; }

    .detail-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
    .stat-box {
      padding: 9px 12px; border-radius: 9px;
      border: 1px solid var(--smp-border); background: var(--smp-surface-soft);
      display: flex; flex-direction: column; gap: 2px;
    }
    .stat-box span { font-size: 0.68rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; }
    .stat-box strong { font-size: 1rem; font-weight: 800; color: var(--smp-text); }

    .dependency-warning {
      display: flex; flex-direction: column; gap: 2px;
      padding: 9px 12px; border-radius: 9px;
      border: 1px solid var(--smp-warning-soft); border-inline-start: 3px solid var(--smp-warning);
      background: var(--smp-warning-soft); font-size: 0.78rem;
    }
    .dependency-warning strong { color: var(--smp-text); }
    .dependency-warning span { color: var(--smp-muted); }

    .assign-panel {
      padding: 12px; border-radius: 10px;
      border: 1px solid var(--smp-border); background: var(--smp-surface-soft);
      display: grid; gap: 10px;
    }
    .assign-card {
      display: flex; align-items: center; gap: 10px; padding: 9px 10px;
      border-radius: 9px; border: 1px solid var(--smp-border); background: var(--smp-surface);
    }
    .assign-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .assign-copy strong { font-size: 0.82rem; }
    .assign-copy span { font-size: 0.74rem; color: var(--smp-muted); }
    .thumb {
      width: 36px; height: 36px; border-radius: 8px; flex-shrink: 0;
      background: var(--smp-primary-soft); color: var(--smp-primary);
      font-weight: 800; font-size: 0.74rem; display: grid; place-items: center; overflow: hidden;
    }
    .thumb img { width: 100%; height: 100%; object-fit: cover; }
    .success-inline { margin: 0; font-size: 0.78rem; font-weight: 700; color: var(--smp-success); }

    .product-filter-toolbar { display: grid; grid-template-columns: minmax(0, 1fr) 150px 140px; gap: 8px; }
    .product-filter-toolbar input, .product-filter-toolbar select {
      box-sizing: border-box; width: 100%; height: 34px; padding: 0 9px;
      border: 1px solid var(--smp-border); border-radius: 8px;
      background: var(--smp-surface-soft); color: var(--smp-text); font-size: 0.78rem; outline: none;
    }
    .product-filter-toolbar input:focus, .product-filter-toolbar select:focus { border-color: var(--smp-primary); }

    .product-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.76rem; color: var(--smp-muted); }
    .product-toolbar-selection { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .select-visible { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 700; color: var(--smp-text); }
    .selection-count { font-weight: 800; color: var(--smp-primary); }
    .selection-count-empty { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
    .product-selection-control { width: 16px; height: 16px; accent-color: var(--smp-primary); cursor: pointer; margin: 0; }
    .pager-inline { display: flex; align-items: center; gap: 6px; }
    .pager-inline button {
      height: 28px; padding: 0 9px; border-radius: 7px;
      border: 1px solid var(--smp-border); background: var(--smp-surface-soft);
      color: var(--smp-text); font-size: 0.74rem; font-weight: 700; cursor: pointer;
    }
    .pager-inline button:disabled { opacity: 0.45; cursor: not-allowed; }

    .bulk-assignment-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      padding: 8px 10px; border-radius: 9px;
      border: 1px solid var(--smp-primary-soft); background: var(--smp-primary-soft);
    }
    .bulk-assignment-count { font-size: 0.78rem; font-weight: 800; color: var(--smp-primary); }
    .bulk-assignment-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .bulk-assignment-controls select {
      height: 32px; padding: 0 8px; border-radius: 7px;
      border: 1px solid var(--smp-border); background: var(--smp-surface); color: var(--smp-text); font-size: 0.78rem;
    }

    .product-list { display: grid; gap: 6px; }
    .product-row {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      padding: 8px 10px; border-radius: 9px;
      border: 1px solid var(--smp-border); background: var(--smp-surface-soft);
    }
    .product-row.selected { border-color: var(--smp-primary); background: var(--smp-primary-soft); }
    .product-select-area { display: flex; align-items: center; gap: 10px; flex: 1 1 auto; min-width: 0; cursor: pointer; }
    .product-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .product-copy strong { font-size: 0.82rem; color: var(--smp-text); }
    .product-copy span { font-size: 0.72rem; color: var(--smp-muted); }
    .stock { display: flex; flex-direction: column; align-items: flex-end; min-width: 48px; }
    .stock b { font-size: 0.84rem; }
    .stock small { font-size: 0.65rem; color: var(--smp-muted); text-transform: uppercase; }
    .stock.low b { color: var(--smp-danger); }
    .product-price { font-size: 0.82rem; color: var(--smp-text); min-width: 78px; text-align: end; }
    .product-row-actions { display: flex; align-items: center; gap: 6px; flex: 1 0 100%; padding-inline-start: 26px; }
    .product-row-actions select {
      flex: 1 1 180px; max-width: 260px; height: 30px; padding: 0 8px;
      border-radius: 7px; border: 1px solid var(--smp-border);
      background: var(--smp-surface); color: var(--smp-text); font-size: 0.75rem;
    }

    /* MODAL */
    .category-modal { position: fixed; inset: 0; z-index: 1100; visibility: hidden; display: grid; place-items: center; }
    .category-modal.open { visibility: visible; }
    .modal-backdrop { position: absolute; inset: 0; background: rgba(15,23,42,.38); backdrop-filter: blur(2px); opacity: 0; transition: opacity 0.2s; }
    .category-modal.open .modal-backdrop { opacity: 1; }
    .modal-content {
      position: relative; box-sizing: border-box; width: min(500px, calc(100vw - 32px));
      max-height: calc(100dvh - 32px); overflow-y: auto;
      background: var(--smp-surface); border-radius: 12px; padding: 18px;
      box-shadow: 0 14px 42px rgba(0,0,0,.2);
    }
    .modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .modal-header h3 { margin: 0; font-size: 1rem; font-weight: 800; }
    .icon-close {
      width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft); color: var(--smp-text); font-size: 1.15rem; cursor: pointer;
    }
    .category-form { display: grid; gap: 11px; }
    .category-form label { display: grid; gap: 4px; font-size: 0.75rem; font-weight: 750; color: var(--smp-muted); }
    .category-form input[type="text"], .category-form input:not([type]), .category-form textarea, .category-form select {
      box-sizing: border-box; width: 100%; min-height: 36px; padding: 7px 10px;
      border-radius: 8px; border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft); color: var(--smp-text); font-size: 0.82rem; outline: none;
    }
    .category-form input:focus, .category-form textarea:focus, .category-form select:focus { border-color: var(--smp-primary); }
    .modal-row-2 { display: grid; grid-template-columns: minmax(0, 1fr) 90px; gap: 10px; }
    .color-input { width: 100%; height: 36px; border: 1px solid var(--smp-border); border-radius: 8px; padding: 2px; background: var(--smp-surface-soft); cursor: pointer; }
    .icon-picker-control { display: grid; grid-template-columns: 36px minmax(0, 1fr); gap: 8px; align-items: center; }
    .icon-picker-control img { width: 36px; height: 36px; object-fit: contain; border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface-soft); }
    .toggle-row { display: flex !important; align-items: center; gap: 8px; color: var(--smp-text) !important; cursor: pointer; }
    .toggle-row input { width: 16px; height: 16px; accent-color: var(--smp-primary); }
    .form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
    .tabular { font-variant-numeric: tabular-nums; }

    @media (max-width: 1080px) {
      .workspace-grid { grid-template-columns: 1fr; }
      .tree-pane { max-height: 360px; }
      .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .detail-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 640px) {
      .kpi-strip { grid-template-columns: 1fr; }
      .product-filter-toolbar { grid-template-columns: 1fr; }
      .modal-row-2 { grid-template-columns: 1fr; }
      .product-row-actions { padding-inline-start: 0; }
    }
  `],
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
  readonly trackByTreeNode = (_: number, node: CategoryTreeNode) => node.category.id;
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

  readonly categoriesPage = signal<PagedResponse<ProductCategory> | null>(null);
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

  readonly treeFilter = signal<TreeFilterMode>('all');
  readonly collapsedIds = signal<Set<string>>(new Set());
  private readonly querySignal = signal('');

  private readonly productSearchChanges = new Subject<string>();
  query = '';
  form: CategoryUpsertRequest = {
    nom: '',
    description: '',
    icon: this.categoryIcons.defaultCode,
    couleur: '#2563eb',
    parentId: null,
    actif: true,
  };

  readonly allTreeSource = computed<ProductCategory[]>(() => {
    const avail = this.availableCategories();
    if (avail.length > 0) return avail;
    return this.categoriesPage()?.content ?? [];
  });

  readonly allCategoriesCount = computed(() =>
    this.allTreeSource().length || this.categoriesPage()?.totalElements || 0
  );
  readonly rootCategoriesCount = computed(() =>
    this.allTreeSource().filter((c) => !c.parentId).length
  );
  readonly subCategoriesCount = computed(() =>
    this.allTreeSource().filter((c) => Boolean(c.parentId)).length
  );
  readonly emptyCategoriesCount = computed(() =>
    this.allTreeSource().filter((c) => (c.totalProductsCount ?? c.productsCount) === 0 && this.childCountFor(c) === 0).length
  );

  readonly visibleTreeNodes = computed<CategoryTreeNode[]>(() => {
    const all = this.allTreeSource();
    const knownIds = new Set(all.map((c) => c.id));
    const search = this.querySignal().trim().toLowerCase();
    const filter = this.treeFilter();
    const collapsed = this.collapsedIds();

    const childrenByParent = new Map<string | null, ProductCategory[]>();
    for (const cat of all) {
      const parentKey = cat.parentId && knownIds.has(cat.parentId) ? cat.parentId : null;
      const list = childrenByParent.get(parentKey) ?? [];
      list.push(cat);
      childrenByParent.set(parentKey, list);
    }

    const matchesNode = (cat: ProductCategory): boolean => {
      if (search && !cat.name.toLowerCase().includes(search) && !(cat.description ?? '').toLowerCase().includes(search)) {
        return false;
      }
      if (filter === 'roots') return !cat.parentId;
      if (filter === 'empty') {
        const directChildren = childrenByParent.get(cat.id) ?? [];
        return (cat.totalProductsCount ?? cat.productsCount) === 0 && directChildren.length === 0;
      }
      return true;
    };

    const result: CategoryTreeNode[] = [];
    if (search || filter === 'empty') {
      for (const cat of all) {
        if (!matchesNode(cat)) continue;
        const directChildren = childrenByParent.get(cat.id) ?? [];
        const depth = cat.parentId && knownIds.has(cat.parentId) ? 1 : 0;
        const total = cat.totalProductsCount ?? cat.productsCount;
        result.push({
          category: cat,
          depth,
          hasChildren: directChildren.length > 0,
          childCount: directChildren.length,
          directCount: cat.productsCount,
          totalCount: total,
          expanded: true,
          isEmpty: total === 0 && directChildren.length === 0,
        });
      }
      return result;
    }

    const visit = (parentId: string | null, depth: number) => {
      const siblings = (childrenByParent.get(parentId) ?? []).sort((a, b) => a.name.localeCompare(b.name));
      for (const cat of siblings) {
        const children = childrenByParent.get(cat.id) ?? [];
        if (filter === 'roots' && depth > 0) continue;
        const expanded = !collapsed.has(cat.id);
        const total = cat.totalProductsCount ?? cat.productsCount;
        result.push({
          category: cat,
          depth,
          hasChildren: filter !== 'roots' && children.length > 0,
          childCount: children.length,
          directCount: cat.productsCount,
          totalCount: total,
          expanded,
          isEmpty: total === 0 && children.length === 0,
        });
        if (filter !== 'roots' && expanded && children.length > 0) {
          visit(cat.id, depth + 1);
        }
      }
    };
    visit(null, 0);
    return result;
  });

  readonly validParentOptions = computed<ProductCategory[]>(() => {
    const editing = this.editingId();
    const all = this.allTreeSource();
    if (!editing) return all;
    const blocked = new Set<string>([editing]);
    const collectDescendants = (parentId: string) => {
      for (const cat of all) {
        if (cat.parentId === parentId && !blocked.has(cat.id)) {
          blocked.add(cat.id);
          collectDescendants(cat.id);
        }
      }
    };
    collectDescendants(editing);
    return all.filter((cat) => !blocked.has(cat.id));
  });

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

  toggleNode(categoryId: string, event: MouseEvent): void {
    event.stopPropagation();
    this.collapsedIds.update((current) => {
      const next = new Set(current);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  }

  breadcrumbFor(category: ProductCategory): ProductCategory[] {
    const all = this.allTreeSource();
    const byId = new Map(all.map((c) => [c.id, c]));
    const chain: ProductCategory[] = [];
    const seen = new Set<string>();
    let current: ProductCategory | undefined = category;
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      chain.unshift(current);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return chain;
  }

  childCountFor(category: ProductCategory): number {
    if (category.childCount != null) return category.childCount;
    return this.allTreeSource().filter((c) => c.parentId === category.id).length;
  }

  hasDependencies(category: ProductCategory): boolean {
    return this.childCountFor(category) > 0 || category.productsCount > 0;
  }

  dependencyMessage(category: ProductCategory): string {
    const children = this.childCountFor(category);
    const prods = category.productsCount;
    return this.translate.instant('products.categories.dependencies_desc', { children, products: prods });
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
          this.selectedCategory.set(page.content.find((category) => category.id === selected.id) ?? selected);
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
      .subscribe((categories) => {
        this.availableCategories.set(categories);
        const selected = this.selectedCategory();
        if (selected) {
          const refreshed = categories.find((c) => c.id === selected.id);
          if (refreshed) this.selectedCategory.set(refreshed);
        } else if (categories.length > 0 && !this.selectedCategory()) {
          const firstRoot = categories.find((c) => !c.parentId) ?? categories[0];
          this.selectCategory(firstRoot);
        }
      });
  }

  changePage(page: number): void {
    const next = Math.max(0, page);
    this.categoryPageIndex.set(next);
    this.loadCategories();
  }

  onSearch(term: string): void {
    this.query = term;
    this.querySignal.set(term);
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
    this.form = {
      nom: category.name,
      description: category.description ?? '',
      icon: this.categoryIcons.normalize(category.icon),
      couleur: category.color || '#2563eb',
      parentId: category.parentId ?? null,
      actif: category.active !== false,
    };
    this.error.set(null);
    this.showModal.set(true);
  }

  openCreateModal(): void {
    this.editingId.set(null);
    this.form = {
      nom: '',
      description: '',
      icon: this.categoryIcons.defaultCode,
      couleur: '#2563eb',
      parentId: null,
      actif: true,
    };
    this.error.set(null);
    this.showModal.set(true);
  }

  openCreateSubcategoryModal(parent: ProductCategory, event?: MouseEvent): void {
    event?.stopPropagation();
    this.editingId.set(null);
    this.form = {
      nom: '',
      description: '',
      icon: this.categoryIcons.normalize(parent.icon),
      couleur: parent.color || '#2563eb',
      parentId: parent.id,
      actif: true,
    };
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
    this.form = {
      nom: '',
      description: '',
      icon: this.categoryIcons.defaultCode,
      couleur: '#2563eb',
      parentId: null,
      actif: true,
    };
    this.error.set(null);
  }

  saveCategory(): void {
    const request: CategoryUpsertRequest = {
      nom: this.form.nom.trim(),
      description: this.form.description?.trim() || undefined,
      icon: this.categoryIcons.normalize(this.form.icon),
      ...(this.form.couleur ? { couleur: this.form.couleur } : {}),
      ...(this.form.parentId !== undefined ? { parentId: this.form.parentId } : {}),
      ...(this.form.actif !== undefined ? { actif: this.form.actif } : {}),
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
    const request$ = editingId
      ? this.categoryRepository.update(editingId, request)
      : this.categoryRepository.create(request);
    request$
      .pipe(
        catchError((err) => {
          const code = err?.error?.code ?? err?.error?.error;
          if (code === 'CATEGORY_CYCLE') {
            this.toast.error(this.translate.instant('products.categories.cycle_error'));
          } else {
            this.toast.error(this.translate.instant('products.categories.saveBackendError'));
          }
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
    if (this.childCountFor(category) > 0) {
      this.error.set(this.translate.instant('products.categories.delete_has_children'));
      return;
    }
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
        catchError((err) => {
          const code = err?.error?.code ?? err?.error?.error;
          if (code === 'CATEGORY_HAS_CHILDREN') {
            this.toast.error(this.translate.instant('products.categories.delete_has_children'));
          } else if (code === 'CATEGORY_HAS_PRODUCTS') {
            this.toast.error(this.translate.instant('products.categories.deleteUxRefused'));
          } else {
            this.toast.error(this.translate.instant('products.categories.deleteBackendError'));
          }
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
        this.loadAvailableCategories();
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
      this.loadAvailableCategories();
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
        this.loadAvailableCategories();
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

  productSalePrice(product: ProductSummary): string {
    if (product.pricing?.saleTtc === null) return '—';
    const amount = product.salePrice ?? product.pricing?.saleTtc;
    return this.currencySvc.formatInCurrency(amount, product.pricing?.currency ?? null);
  }

  totalProductsCount(): number {
    const source = this.allTreeSource();
    return source.reduce((sum, category) => sum + (category.productsCount ?? 0), 0);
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
