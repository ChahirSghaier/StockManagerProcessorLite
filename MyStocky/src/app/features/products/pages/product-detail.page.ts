import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { ProductDetailStore } from '../stores/product-detail.store';
import { ProductSummary } from '../models/product.model';
import { StockMovement } from '../../stock/models/stock.model';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { ProductImageService } from '../services/product-image.service';
import { ProductImageMeta } from '../models/product-image.model';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { PriceDisplayComponent } from '../../../shared/ui/price-display.component';
import { StockMovementTimelineComponent } from '../components/stock-movement-timeline.component';
import { ProductHeaderComponent } from '../components/product-header.component';
import { ProductUnitSectionComponent } from '../components/product-unit-section.component';
import { ProductImageManagerComponent } from '../components/product-image-manager.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { invoiceRoute, normalizedMovementType, unitLabel, toUiUnit } from '../../../shared/utils/product-utils';

@Component({
  selector: 'app-product-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SkeletonListComponent,
    PriceDisplayComponent, EmptyStateComponent,
    StockMovementTimelineComponent, ProductHeaderComponent,
    ProductUnitSectionComponent, ProductImageManagerComponent, ConfirmModalComponent],
  template: `
    <app-page-header
      [eyebrow]="'products.detail.eyebrow' | translate"
      [title]="(detailStore.product()?.designation ?? ('products.detail.title_fallback' | translate))"
      [description]="detailDescription()"
    >
      <a class="smp-action-secondary" routerLink="/app/products">{{ 'products.detail.back_to_catalog' | translate }}</a>
      <a class="smp-action-primary" *ngIf="isAdmin() && detailStore.product()" [routerLink]="['/app/products', detailStore.product()?.id, 'edit']">{{ 'products.edit.edit_btn' | translate }}</a>
      <a class="smp-action-secondary" *ngIf="isAdmin() && detailStore.product()" [routerLink]="['/app/products', detailStore.product()?.id, 'pricing']">{{ 'products.detail.pricing_btn' | translate }}</a>
      <a class="smp-action-secondary" *ngIf="isAdmin() && detailStore.product()" [routerLink]="['/app/products', detailStore.product()?.id, 'units']">{{ 'products.detail.units_btn' | translate }}</a>
      <button class="smp-action-danger" type="button" *ngIf="isAdmin() && detailStore.product()?.active !== false" [disabled]="archiving()" (click)="archiveProduct(detailStore.product()!)">{{ 'products.detail.archive_btn' | translate }}</button>
    </app-page-header>

    <app-skeleton-list *ngIf="detailStore.loading()" [rows]="5" />

    <app-empty-state
      *ngIf="missingProductId && !detailStore.loading()"
      icon="PROD"
      [title]="'products.detail.not_found_title' | translate"
      [description]="'products.detail.not_found_desc' | translate"
    />
    <a class="smp-action-secondary" *ngIf="missingProductId && !detailStore.loading()" routerLink="/app/products">{{ 'products.detail.back_to_catalog' | translate }}</a>

    <app-error-state
      *ngIf="!detailStore.loading() && detailStore.error()"
      [title]="'products.detail.error_title' | translate"
      [description]="detailStore.error()!"
      [retryLabel]="'products.detail.retry' | translate"
      (retry)="retry()"
    />

    <ng-container *ngIf="!detailStore.loading() && product() as current">
      <app-product-header
        [product]="current"
        [currency]="current.pricing?.currency ?? null"
        [state]="productState()"
        [stockValue]="stockValue()"
        [commercialValue]="commercialValue()"
        [canInitialize]="canInitialize()"
        [canEntry]="canEntry()"
        [canExit]="canExit()"
        [canTransfer]="canTransfer()"
        [canInventory]="canInventory()"
        [lifecycle]="lifecycle()"
        [lastMovement]="lastMovement()"
        [lastSale]="lastSale()"
        (initialize)="onInitialize()"
        (entry)="onEntry()"
        (exit)="onExit()"
        (transfer)="onTransfer()"
        (inventory)="onInventory()"
        (history)="onHistory()"
      />

      <!-- STICKY SECTION TAB STRIP -->
      <nav class="detail-tabs" role="tablist" [attr.aria-label]="'products.detail.tabs_label' | translate">
        <button type="button" role="tab" [attr.aria-selected]="activeSection() === 'overview'" [class.active]="activeSection() === 'overview'" (click)="activeSection.set('overview')">{{ 'products.detail.tab_overview' | translate }}</button>
        <button type="button" role="tab" [attr.aria-selected]="activeSection() === 'images'" [class.active]="activeSection() === 'images'" (click)="activeSection.set('images')">{{ 'products.detail.tab_images' | translate }}</button>
        <button type="button" role="tab" [attr.aria-selected]="activeSection() === 'references'" [class.active]="activeSection() === 'references'" (click)="activeSection.set('references')">{{ 'products.detail.tab_references' | translate }}</button>
        <button type="button" role="tab" [attr.aria-selected]="activeSection() === 'attributes'" [class.active]="activeSection() === 'attributes'" (click)="activeSection.set('attributes')">{{ 'products.detail.tab_attributes' | translate }}</button>
        <button type="button" role="tab" [attr.aria-selected]="activeSection() === 'units'" [class.active]="activeSection() === 'units'" (click)="activeSection.set('units')">{{ 'products.detail.tab_units' | translate }}</button>
        <button type="button" role="tab" [attr.aria-selected]="activeSection() === 'pricing'" [class.active]="activeSection() === 'pricing'" (click)="activeSection.set('pricing')">{{ 'products.detail.tab_pricing' | translate }}</button>
        <button type="button" role="tab" [attr.aria-selected]="activeSection() === 'suppliers'" [class.active]="activeSection() === 'suppliers'" (click)="activeSection.set('suppliers')">{{ 'products.detail.tab_suppliers' | translate }}</button>
        <button type="button" role="tab" [attr.aria-selected]="activeSection() === 'history'" [class.active]="activeSection() === 'history'" (click)="activeSection.set('history')">{{ 'products.detail.tab_history' | translate }}</button>
      </nav>

      <!-- OVERVIEW -->
      <section class="detail-card" *ngIf="activeSection() === 'overview'">
        <h3>{{ 'products.detail.identity_label' | translate }}</h3>
        <div class="detail-grid">
          <div><strong>{{ 'products.detail.sku' | translate }}</strong><span class="mono-val">{{ current.sku ?? current.reference ?? '-' }}</span></div>
          <div><strong>{{ 'products.detail.barcode' | translate }}</strong><span class="mono-val">{{ current.barcode ?? current.codeBarres ?? '-' }}</span></div>
          <div><strong>{{ 'products.detail.brand_label' | translate }}</strong><span>{{ productBrand(current) || '-' }}</span></div>
          <div><strong>{{ 'products.detail.category' | translate }}</strong><span><a *ngIf="current.categoryId; else plainCat" class="inline-link" [routerLink]="['/app/products']" [queryParams]="{ categoryId: current.categoryId }">{{ resolvedCategory(current) }}</a><ng-template #plainCat>{{ resolvedCategory(current) }}</ng-template></span></div>
          <div class="span-2"><strong>{{ 'products.detail.description' | translate }}</strong><span>{{ current.description ?? '-' }}</span></div>
        </div>

        <h3 class="section-spacer">{{ 'products.detail.pricing_label' | translate }}</h3>
        <div class="detail-grid">
          <div *ngIf="isAdmin()">
            <strong>{{ 'products.detail.purchase_price' | translate }}</strong>
            <app-price-display [value]="current.purchasePriceAmount" [currency]="current.pricing?.currency ?? null" [taxBasis]="current.purchasePriceAmount?.basis ?? 'LEGACY_UNKNOWN'" [showTaxBasis]="true" />
            <small *ngIf="current.purchasePriceDisplayStatus === 'LEGACY_BASIS_UNKNOWN'">{{ 'products.detail.purchase_price_legacy_unavailable' | translate }}</small>
            <small *ngIf="current.purchasePriceDisplayStatus === 'TAX_CONFIGURATION_UNAVAILABLE'">{{ 'products.detail.purchase_price_tax_unavailable' | translate }}</small>
          </div>
          <div><strong>{{ 'products.detail.sale_price' | translate }}</strong><app-price-display [value]="current.salePriceAmount" [currency]="current.pricing?.currency ?? null" [taxBasis]="'TTC'" [showTaxBasis]="true" /></div>
          <div><strong>{{ 'products.detail.vat' | translate }}</strong><span>{{ vatLabel(current) }}</span></div>
          <div><strong>{{ 'products.detail.stock_summary' | translate }}</strong><span>{{ stockLabel(current) }} {{ unitLabel(bestStockUnit) }}</span></div>
        </div>
      </section>

      <!-- IMAGES -->
      <app-product-image-manager
        *ngIf="activeSection() === 'images'"
        class="image-panel"
        [product]="current"
        [canEdit]="isAdmin()"
        (imagesChanged)="refreshProductImages(current, $event)"
      />

      <!-- IDENTIFICATION & REFERENCES -->
      <section class="detail-card" *ngIf="activeSection() === 'references'">
        <h3>{{ 'products.detail.tab_references' | translate }}</h3>
        <div class="detail-grid">
          <div><strong>{{ 'products.detail.sku' | translate }}</strong><span class="mono-val">{{ current.sku ?? current.reference ?? '-' }}</span></div>
          <div><strong>{{ 'products.detail.barcode' | translate }}</strong><span class="mono-val">{{ current.barcode ?? current.codeBarres ?? '-' }}</span></div>
          <div><strong>{{ 'products.shell.ref_manufacturer' | translate }}</strong><span class="mono-val">{{ attrString(current, 'manufacturerRef') || '-' }}</span></div>
          <div><strong>{{ 'products.shell.ref_oem' | translate }}</strong><span class="mono-val">{{ attrString(current, 'oemRef') || '-' }}</span></div>
          <div><strong>{{ 'products.shell.ref_supplier' | translate }}</strong><span class="mono-val">{{ attrString(current, 'supplierRef') || '-' }}</span></div>
        </div>
        <div class="structured-list" *ngIf="current.references?.length; else noDetailRefs">
          <div class="structured-row" *ngFor="let ref of current.references; trackBy: trackByIndex">
            <span class="type-pill">{{ ref.type }}</span>
            <strong class="mono-val">{{ ref.code }}</strong>
            <span class="muted-text">{{ ref.brandOrSource || '—' }}</span>
            <span class="primary-pill" *ngIf="ref.isPrimary">{{ 'products.shell.ref_primary' | translate }}</span>
          </div>
        </div>
        <ng-template #noDetailRefs>
          <p class="empty-inline">{{ 'products.shell.no_references' | translate }}</p>
        </ng-template>
      </section>

      <!-- TECHNICAL ATTRIBUTES -->
      <section class="detail-card" *ngIf="activeSection() === 'attributes'">
        <h3>{{ 'products.detail.tab_attributes' | translate }}</h3>
        <div class="detail-grid" *ngIf="attributeEntries(current).length; else noDetailAttrs">
          <div *ngFor="let item of attributeEntries(current); trackBy: trackByIndex">
            <strong>{{ item.key }}</strong>
            <span>{{ item.value }}</span>
          </div>
        </div>
        <ng-template #noDetailAttrs>
          <p class="empty-inline">{{ 'products.shell.no_attributes' | translate }}</p>
        </ng-template>
        <div class="chip-strip" *ngIf="current.sectors?.length">
          <strong class="strip-label">{{ 'products.shell.sectors_label' | translate }}</strong>
          <span class="type-pill" *ngFor="let sector of current.sectors; trackBy: trackByIndex">{{ sector }}</span>
        </div>
      </section>

      <!-- UNITS & STOCK -->
      <ng-container *ngIf="activeSection() === 'units'">
        <app-product-unit-section [product]="current" />
        <section class="detail-card" *ngIf="stockByUnitKeys(current).length">
          <h3>{{ 'products.shell.stock_by_location' | translate }}</h3>
          <div class="loc-group" *ngFor="let uKey of stockByUnitKeys(current); trackBy: trackByIndex">
            <h4 class="loc-heading">{{ unitLabel(uKey) }}</h4>
            <div class="structured-list">
              <div class="structured-row" *ngFor="let loc of current.stockByUnit?.[uKey]?.locations ?? []; trackBy: trackByIndex">
                <div>
                  <strong>{{ loc.label }}</strong>
                  <small class="mono-val muted-text"> · {{ loc.code }}</small>
                </div>
                <strong class="qty-pill">{{ loc.quantity }}</strong>
              </div>
            </div>
          </div>
        </section>
      </ng-container>

      <!-- PRICING -->
      <section class="detail-card" *ngIf="activeSection() === 'pricing'">
        <div class="card-head-row">
          <h3>{{ 'products.detail.pricing_label' | translate }}</h3>
          <a class="smp-action-secondary btn-xs" *ngIf="isAdmin()" [routerLink]="['/app/products', current.id, 'pricing']">{{ 'products.detail.pricing_btn' | translate }}</a>
        </div>
        <div class="detail-grid">
          <div *ngIf="isAdmin()">
            <strong>{{ 'products.detail.purchase_price' | translate }}</strong>
            <app-price-display [value]="current.purchasePriceAmount" [currency]="current.pricing?.currency ?? null" [taxBasis]="current.purchasePriceAmount?.basis ?? 'LEGACY_UNKNOWN'" [showTaxBasis]="true" />
            <small *ngIf="current.purchasePriceDisplayStatus === 'LEGACY_BASIS_UNKNOWN'">{{ 'products.detail.purchase_price_legacy_unavailable' | translate }}</small>
            <small *ngIf="current.purchasePriceDisplayStatus === 'TAX_CONFIGURATION_UNAVAILABLE'">{{ 'products.detail.purchase_price_tax_unavailable' | translate }}</small>
          </div>
          <div><strong>{{ 'products.detail.sale_price' | translate }}</strong><app-price-display [value]="current.salePriceAmount" [currency]="current.pricing?.currency ?? null" [taxBasis]="'TTC'" [showTaxBasis]="true" /></div>
          <div><strong>{{ 'products.detail.vat' | translate }}</strong><span>{{ vatLabel(current) }}</span></div>
          <div *ngIf="isAdmin()"><strong>{{ 'products.shell.pricing_margin' | translate }}</strong><span>{{ current.pricing?.marginRate ?? 0 | number:'1.0-1' }}%</span></div>
          <div><strong>{{ 'products.shell.pricing_currency' | translate }}</strong><span>{{ current.pricing?.currency || '—' }}</span></div>
        </div>
      </section>

      <!-- SUPPLIERS -->
      <section class="detail-card" *ngIf="activeSection() === 'suppliers'">
        <h3>{{ 'products.detail.tab_suppliers' | translate }}</h3>
        <div class="structured-list" *ngIf="current.fournisseurs?.length; else noDetailSuppliers">
          <div class="structured-row" *ngFor="let sup of current.fournisseurs; trackBy: trackByIndex">
            <div>
              <strong>{{ sup.name }}</strong>
              <small class="mono-val muted-text" *ngIf="sup.code"> · {{ sup.code }}</small>
            </div>
            <div class="sup-right">
              <span class="muted-text" *ngIf="sup.leadTimeDays != null">{{ sup.leadTimeDays }} j</span>
              <strong *ngIf="isAdmin() && sup.lastPurchasePrice != null">{{ sup.lastPurchasePrice | number:'1.2-3' }} {{ current.pricing?.currency || 'TND' }}</strong>
            </div>
          </div>
        </div>
        <ng-template #noDetailSuppliers>
          <p class="empty-inline">{{ 'products.shell.no_suppliers' | translate }}</p>
        </ng-template>
      </section>

      <!-- HISTORY -->
      <section class="detail-card traceability-section" *ngIf="activeSection() === 'history'">
        <div class="card-head-row">
          <h3>{{ 'products.detail.movements_label' | translate }}</h3>
          <a
            class="smp-action-secondary btn-xs timeline-link"
            [routerLink]="['/app/causal/timeline']"
            [queryParams]="{ productId: detailStore.product()?.id }"
          >{{ 'causal.timeline.title' | translate }}</a>
        </div>
        <div class="trace-grid">
          <div class="trace-stat"><strong>{{ 'products.detail.incoming' | translate }}</strong><span>{{ traceDisplay(traceability().inQty) }}</span></div>
          <div class="trace-stat"><strong>{{ 'products.detail.outgoing' | translate }}</strong><span>{{ traceDisplay(traceability().outQty) }}</span></div>
          <div class="trace-stat"><strong>{{ 'products.detail.transferred' | translate }}</strong><span>{{ traceDisplay(traceability().transferQty) }}</span></div>
        </div>

        <app-skeleton-list *ngIf="detailStore.movementsLoading()" [rows]="2" />
        <ng-container *ngIf="!detailStore.movementsLoading()">
          <app-stock-movement-timeline [movements]="detailStore.movements().content" />
        </ng-container>
      </section>

      <ng-container *ngIf="isFullscreenImage() && detailStore.product()">
        <div class="fullscreen-overlay" role="dialog" [attr.aria-label]="detailStore.product()?.designation" (click)="toggleFullscreenImage()">
          <img *ngIf="productImage.thumbnail$(detailStore.product()!, 1200) | async as fullImageSrc" [src]="fullImageSrc" [alt]="detailStore.product()?.designation" class="fullscreen-image" (click)="$event.stopPropagation()" />
        </div>
      </ng-container>

      <app-confirm-modal
        [isOpen]="archiveConfirmOpen()"
        [title]="'products.detail.archive_modal_title' | translate"
        [message]="'products.detail.archive_confirm' | translate:{ name: detailStore.product()?.designation }"
        [tone]="'danger'"
        [confirmLabel]="'products.detail.archive_btn' | translate"
        [processing]="archiving()"
        [processingLabel]="'shared.confirm_modal_processing' | translate"
        (confirm)="onArchiveConfirm()"
        (cancel)="onArchiveCancel()"
      />
    </ng-container>
  `,
  styles: [`
    .detail-tabs {
      position: sticky; top: 0; z-index: 20;
      display: flex; gap: 6px; overflow-x: auto;
      padding: 8px 10px; margin: 14px 0;
      background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 10px;
      box-shadow: var(--smp-shadow-soft);
    }
    .detail-tabs button {
      flex: 0 0 auto; padding: 6px 12px; border-radius: 7px;
      border: 1px solid transparent; background: transparent;
      color: var(--smp-muted); font-size: 0.78rem; font-weight: 750; cursor: pointer; white-space: nowrap;
    }
    .detail-tabs button:hover { background: var(--smp-surface-soft); color: var(--smp-text); }
    .detail-tabs button.active { background: var(--smp-primary-soft); color: var(--smp-primary); border-color: var(--smp-primary-soft); }
    .detail-card { background:var(--smp-surface); border:1px solid var(--smp-border-soft); border-radius:12px; padding:var(--smp-space-4) var(--smp-space-5); margin-bottom:20px }
    .detail-card h3 { font-size:var(--smp-text-md); font-weight:800; margin:0 0 var(--smp-space-3) 0; color:var(--smp-primary) }
    .card-head-row { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:var(--smp-space-3); }
    .card-head-row h3 { margin:0; }
    .section-spacer { margin-top:20px !important; }
    .detail-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:var(--smp-space-3) }
    .detail-grid div { display:flex; flex-direction:column; gap:2px }
    .detail-grid .span-2 { grid-column: 1 / -1; }
    .detail-grid strong { font-size:var(--smp-text-xs); color:var(--smp-muted); text-transform:uppercase; letter-spacing:.5px }
    .detail-grid span, .detail-grid app-price-display { font-size:var(--smp-text-md); font-weight:600 }
    .inline-link { color:var(--smp-primary); text-decoration:none; }
    .inline-link:hover { text-decoration:underline; }
    .mono-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .structured-list { display:grid; gap:8px; margin-top:12px; }
    .structured-row { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:10px 12px; border:1px solid var(--smp-border); border-radius:9px; background:var(--smp-surface-soft); }
    .type-pill { padding:2px 8px; border-radius:6px; background:var(--smp-primary-soft); color:var(--smp-primary); font-size:0.7rem; font-weight:800; text-transform:uppercase; }
    .primary-pill { padding:2px 8px; border-radius:999px; background:var(--smp-success-soft); color:var(--smp-success); font-size:0.68rem; font-weight:800; }
    .qty-pill { padding:2px 10px; border-radius:999px; background:var(--smp-surface); border:1px solid var(--smp-border); font-size:0.84rem; font-variant-numeric:tabular-nums; }
    .muted-text { color:var(--smp-muted); font-size:0.78rem; }
    .sup-right { display:flex; align-items:center; gap:12px; font-variant-numeric:tabular-nums; }
    .chip-strip { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:14px; }
    .strip-label { font-size:var(--smp-text-xs); color:var(--smp-muted); text-transform:uppercase; }
    .loc-group { margin-top:12px; }
    .loc-heading { margin:0 0 6px; font-size:0.82rem; font-weight:800; color:var(--smp-text); }
    .empty-inline { margin:12px 0 0; color:var(--smp-muted); font-size:0.82rem; padding:14px; border:1px dashed var(--smp-border); border-radius:9px; text-align:center; }
    .image-panel { display:block; margin-bottom:24px }
    .traceability-section { margin-bottom:24px }
    .timeline-link { margin-bottom:0 }
    .trace-grid { display:flex; gap:24px; margin-bottom:16px }
    .trace-stat { display:flex; flex-direction:column; gap:2px }
    .trace-stat strong { font-size:var(--smp-text-xs); color:var(--smp-muted); text-transform:uppercase }
    .trace-stat span { font-size:var(--smp-text-lg); font-weight:800 }
    .fullscreen-overlay { position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,.85); display:flex; align-items:center; justify-content:center; z-index:9999; cursor:pointer }
    .fullscreen-image { max-width:90vw; max-height:90vh; object-fit:contain; border-radius:8px }
    @media(max-width:760px){
      .detail-grid{grid-template-columns:1fr}
      .trace-grid{flex-direction:column;gap:12px}
      .trace-stat{flex-direction:row;justify-content:space-between;align-items:center}
      .detail-card{padding:var(--smp-space-3) var(--smp-space-4)}
    }
  `],
})
export class ProductDetailPage implements OnInit {
  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isFullscreenImage()) {
      this.isFullscreenImage.set(false);
    }
  }

  readonly detailStore = inject(ProductDetailStore);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly session = inject(AuthSessionService);
  readonly productImage = inject(ProductImageService);
  readonly unitLabel = unitLabel;
  readonly toUiUnit = toUiUnit;
  readonly trackByIndex = (i: number) => i;

  readonly product = computed(() => {
    const p = this.detailStore.product();
    if (!p) return null;
    return { ...p, category: this.resolvedCategory(p) };
  });

  private hasPriceAmount(amount: ProductSummary['salePriceAmount']): boolean {
    return amount != null && amount.state !== 'ABSENT' && amount.value != null;
  }

  readonly isAdmin = computed(() => (this.session.role() ?? 'ADMIN') === 'ADMIN');
  readonly isAgent = computed(() => this.session.role() === 'AGENT');
  readonly activeSection = signal<'overview' | 'images' | 'references' | 'attributes' | 'units' | 'pricing' | 'suppliers' | 'history'>('overview');
  readonly isFullscreenImage = signal(false);
  readonly archiving = signal(false);
  readonly archiveConfirmOpen = signal(false);

  readonly stockValue = computed(() => {
    const p = this.product();
    return p?.valeurStock ?? null;
  });

  readonly commercialValue = computed(() => {
    const p = this.product();
    return p?.valeurCommerciale ?? null;
  });

  readonly productState = computed(() => {
    const p = this.product();
    if (!p) return 'UNKNOWN';
    if (p.active === false) return 'ARCHIVED';
    const stock = p.stockTotal ?? 0;
    if (stock <= 0) {
      const hasInit = this.detailStore.movements().content.some(m =>
        ['INITIALIZATION', 'INITIALISATION', 'ENTREE', 'IN'].includes(String(m.type).toUpperCase())
      );
      if (!hasInit) return 'CREATED';
      return 'OUT_OF_STOCK';
    }
    const alertStock = p.stockConfig?.alertStock;
    if (alertStock != null && alertStock > 0 && stock <= alertStock) {
      return 'LOW_STOCK';
    }
    return 'IN_STOCK';
  });

  readonly lastMovement = computed(() => {
    const mvs = this.detailStore.movements().content;
    if (!mvs.length) return null;
    return mvs.reduce((latest, m) => {
      if (!latest) return m;
      if (!m.createdAt) return latest;
      if (!latest.createdAt) return m;
      return m.createdAt > latest.createdAt ? m : latest;
    });
  });

  readonly lastSale = computed(() => {
    const sales = this.detailStore.movements().content.filter(m => normalizedMovementType(m.type) === 'OUT');
    if (!sales.length) return null;
    return sales.reduce((latest, m) => {
      if (!latest) return m;
      if (!m.createdAt) return latest;
      if (!latest.createdAt) return m;
      return m.createdAt > latest.createdAt ? m : latest;
    });
  });

  readonly canInitialize = computed(() => this.productState() === 'CREATED' && this.isAdmin());
  readonly canEntry = computed(() => {
    const state = this.productState();
    return state !== 'CREATED' && state !== 'ARCHIVED' && this.isAdmin();
  });
  readonly canExit = computed(() => {
    const state = this.productState();
    return (state === 'IN_STOCK' || state === 'LOW_STOCK') && this.productState() !== 'ARCHIVED';
  });
  readonly canTransfer = computed(() => {
    const state = this.productState();
    return (state === 'IN_STOCK' || state === 'LOW_STOCK') && this.productState() !== 'ARCHIVED';
  });
  readonly canInventory = computed(() => this.isAdmin() && this.productState() !== 'ARCHIVED');

  readonly lifecycle = computed(() => {
    const prod = this.product();
    if (!prod) return { created: false, provisioned: false, priced: false, sold: false, analyzed: false };
    const stock = prod.stockTotal ?? 0;
    const hasPrice = this.hasPriceAmount(prod.salePriceAmount)
      && this.hasPriceAmount(prod.purchasePriceAmount);
    const movements = this.detailStore.movements().content;
    const hasIn = movements.some(m => ['IN', 'ENTREE', 'INITIALIZATION', 'INITIALISATION'].includes(String(m.type).toUpperCase())) || stock > 0;
    const hasOut = movements.some(m => ['OUT', 'SORTIE'].includes(String(m.type).toUpperCase()));
    return { created: true, provisioned: hasIn, priced: hasPrice, sold: hasOut, analyzed: hasPrice && (stock > 0 || hasOut) };
  });

  readonly traceability = computed(() => {
    return this.detailStore.movements().content.reduce(
      (totals, movement) => {
        const type = normalizedMovementType(movement.type);
        if (!['IN', 'INITIALIZATION', 'OUT', 'TRANSFER'].includes(type)) return totals;
        const raw = movement.quantite == null ? Number.NaN : Number(movement.quantite);
        const unit = movement.unite?.trim() ?? '';
        if (Number.isFinite(raw) && unit) {
          const quantities = type === 'IN' || type === 'INITIALIZATION'
            ? totals.inQty
            : type === 'OUT' ? totals.outQty : totals.transferQty;
          quantities[unit] = (quantities[unit] ?? 0) + raw;
        }
        if (movement.referenceId || movement.referenceNumber) {
          totals.linkedInvoices += 1;
        }
        if (movement.tvaApplicable || Number(movement.tauxTva ?? 0) > 0) {
          totals.vatLinked += 1;
        }
        return totals;
      },
      {
        inQty: {} as Record<string, number>,
        outQty: {} as Record<string, number>,
        transferQty: {} as Record<string, number>,
        linkedInvoices: 0,
        vatLinked: 0,
      },
    );
  });

  get bestStockUnit(): string {
    const p = this.product();
    if (!p) return 'PIECE';
    const stockByUnit = p.stockByUnit;
    if (p.unitHierarchy && stockByUnit) {
      const units = [...(p.unitHierarchy.availableUnits ?? [p.unitHierarchy.baseUnit])].reverse();
      for (const unit of units) {
        const displayUnit = this.toUiUnit(unit);
        const stock = stockByUnit[displayUnit];
        if (stock && stock.totalQuantity > 0) return displayUnit;
      }
    }
    return p.unit ?? 'PIECE';
  }

  ngOnInit(): void {
    const productId = this.route.snapshot.paramMap.get('productId');
    if (!productId) {
      return;
    }
    this.detailStore.loadCategories();
    this.detailStore.loadProduct(productId);
    this.detailStore.loadProductMovements(productId);
  }

  get missingProductId(): boolean {
    return !this.route.snapshot.paramMap.get('productId');
  }

  retry(): void {
    const productId = this.route.snapshot.paramMap.get('productId');
    if (productId) {
      this.detailStore.loadProduct(productId);
      this.detailStore.loadProductMovements(productId);
    }
  }

  detailDescription(): string {
    if (this.isAdmin()) {
      return this.translate.instant('products.detail.desc_admin');
    }
    return this.translate.instant('products.detail.desc_agent');
  }

  resolvedCategory(p: ProductSummary): string {
    const name = p.category || p.categoryId;
    if (!name) return '-';
    const found = this.detailStore.categories().find((c) => c.id === name || c.name === name);
    return found?.name ?? name;
  }

  initials(product: ProductSummary): string {
    return product.designation
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }

  statusLabel(product: ProductSummary): string {
    if (product.active === false) {
      return this.translate.instant('products.detail.status_archived');
    }
    const stock = product.stockTotal ?? 0;
    if (stock <= 0) {
      const hasInit = this.detailStore.movements().content.some(m =>
        ['INITIALIZATION', 'INITIALISATION', 'ENTREE', 'IN'].includes(String(m.type).toUpperCase())
      );
      if (!hasInit) return this.translate.instant('products.detail.status_created');
      return this.translate.instant('products.detail.status_out_of_stock');
    }
    const alertStock = product.stockConfig?.alertStock;
    if (alertStock != null && alertStock > 0 && stock <= alertStock) {
      return this.translate.instant('products.detail.status_lowstock');
    }
    return this.translate.instant('products.detail.status_active');
  }

  stockLabel(product: ProductSummary): string {
    if (product.stockByUnit && product.unitHierarchy) {
      const unit = this.bestStockUnit;
      const stock = product.stockByUnit[unit];
      if (stock && stock.totalQuantity > 0) {
        return Number(stock.totalQuantity).toLocaleString(this.formatLocale(), { maximumFractionDigits: 1 });
      }
    }
    return Number(product.stockTotal ?? 0).toLocaleString(this.formatLocale(), { maximumFractionDigits: 3 });
  }

  traceDisplay(quantities: Record<string, number>): string {
    const display = Object.entries(quantities)
      .map(([unit, quantity]) => `${quantity.toLocaleString(this.formatLocale(), { maximumFractionDigits: 15 })} ${unit}`)
      .join(' · ');
    return display || '0';
  }

  vatLabel(product: ProductSummary): string {
    const tax = product.pricing?.tax;
    const taxCode = product.taxCode;
    const taxName = product.taxName;
    if (tax?.vatEnabled === false) {
      return this.translate.instant('products.detail.without_vat');
    }
    if (taxCode) {
      const rate = Number(tax?.vatRate ?? 0).toLocaleString(this.formatLocale(), { maximumFractionDigits: 2 });
      return taxName ? `${taxCode} — ${taxName} (${rate}%)` : `${taxCode} (${rate}%)`;
    }
    return `${Number(tax?.vatRate ?? 0).toLocaleString(this.formatLocale(), { maximumFractionDigits: 2 })}%`;
  }

  archiveProduct(product: ProductSummary): void {
    if (!product.id || product.active === false) {
      return;
    }
    this.archiveConfirmOpen.set(true);
  }

  onArchiveConfirm(): void {
    const product = this.detailStore.product();
    if (!product?.id) {
      return;
    }
    this.archiving.set(true);
    this.detailStore.archive(product.id).pipe(
      finalize(() => { this.archiving.set(false); this.archiveConfirmOpen.set(false); }),
    ).subscribe({
      next: () => {
        void this.router.navigate(['/app/products'], { queryParams: { archived: product.id } });
      },
      error: () => {},
    });
  }

  onArchiveCancel(): void {
    this.archiveConfirmOpen.set(false);
  }

  productBrand(product: ProductSummary): string {
    if (product.brandName?.trim()) return product.brandName.trim();
    const value = product.attributs?.['brand'] ?? product.attributs?.['marque'];
    return typeof value === 'string' ? value.trim() : '';
  }

  attrString(product: ProductSummary, key: string): string {
    const val = product.attributs?.[key];
    return val == null ? '' : String(val).trim();
  }

  attributeEntries(product: ProductSummary): Array<{ key: string; value: string }> {
    if (!product.attributs) return [];
    const ignored = new Set(['brand', 'marque', 'manufacturerRef', 'oemRef', 'supplierRef']);
    return Object.entries(product.attributs)
      .filter(([key, val]) => !ignored.has(key) && val != null && String(val).trim() !== '')
      .map(([key, val]) => ({ key, value: String(val) }));
  }

  stockByUnitKeys(product: ProductSummary): string[] {
    if (!product.stockByUnit) return [];
    return Object.keys(product.stockByUnit).filter((k) => (product.stockByUnit![k]?.locations?.length ?? 0) > 0);
  }

  refreshProductImages(product: ProductSummary, images: ProductImageMeta[]): void {
    const imageIds = images.map((image) => image.id);
    const currentIds = product.imageIds ?? [];
    if (imageIds.join('|') === currentIds.join('|')) {
      return;
    }
    this.detailStore.loadProduct(product.id);
  }

  toggleFullscreenImage(): void {
    const prod = this.product();
    if (prod?.imageIds?.length) {
      this.isFullscreenImage.update((v) => !v);
    }
  }

  onImgLoad(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.classList.add('loaded');
  }

  private formatLocale(): string {
    switch (this.translate.currentLang) {
      case 'fr': return 'fr-FR';
      case 'ar': return 'ar-TN-u-nu-latn';
      default: return 'en-US';
    }
  }

  protected readonly invoiceRoute = invoiceRoute;
  protected readonly invoiceTone = (_movement: StockMovement): string => 'sale';

  onInitialize(): void {
    this.navigateToStockEntry('init');
  }

  onEntry(): void {
    this.navigateToStockEntry('entry');
  }

  onExit(): void {
    const productId = this.product()?.id;
    if (productId) {
      this.router.navigate(['/app/stock/exit'], { queryParams: { productId } });
    }
  }

  onTransfer(): void {
    const productId = this.product()?.id;
    if (productId) {
      this.router.navigate(['/app/stock/transfers'], { queryParams: { productId } });
    }
  }

  onInventory(): void {
    this.router.navigate(['/app/stock/inventory/new']);
  }

  onHistory(): void {
    const productId = this.product()?.id;
    if (productId) {
      this.router.navigate(['/app/products', productId, 'audit']);
    }
  }

  private navigateToStockEntry(operation: 'entry' | 'init'): void {
    const productId = this.product()?.id;
    if (productId) {
      this.router.navigate(['/app/stock/entry'], { queryParams: { productId, operation } });
    }
  }
}
