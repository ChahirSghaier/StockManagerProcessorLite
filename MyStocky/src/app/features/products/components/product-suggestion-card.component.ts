import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, of } from 'rxjs';
import { ProductSummary, toBackendUnit, toUiUnit, unitKey } from '../models/product.model';
import { ProductImageService } from '../services/product-image.service';

export interface CatalogSaleUnitOption {
  unit: string;
  label: string;
  priceLabel: string;
  available: boolean;
  isDefault: boolean;
}

export interface CatalogProductSelection {
  product: ProductSummary;
  unit: string;
  quantity: number;
}

@Component({
  selector: 'app-product-suggestion-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <article *ngIf="actionLabel; else suggestionOption" class="suggestion-card catalog-card" [attr.aria-disabled]="disabled">
      <ng-container *ngTemplateOutlet="productContent" />
      <button type="button" class="select-action" [disabled]="disabled || !canAddToCart()" (click)="addToCart()">{{ actionLabel }}</button>
    </article>
    <ng-template #suggestionOption>
      <button type="button" class="suggestion-card" [disabled]="disabled" (click)="select.emit(product)">
        <ng-container *ngTemplateOutlet="productContent" />
      </button>
    </ng-template>
    <ng-template #productContent>
      <div class="card-body">
        <div class="card-row">
          <ng-container *ngIf="actionLabel; else textSuggestionAvatar">
            <ng-container *ngIf="productImage$ | async as productImage; else initialsFallback">
              <img *ngIf="!imageLoadFailed" class="product-photo" [src]="productImage" alt="" (error)="imageFailed()" />
              <span *ngIf="imageLoadFailed" class="avatar" aria-hidden="true">{{ initials(product) }}</span>
            </ng-container>
          </ng-container>
          <ng-template #initialsFallback><span class="avatar" aria-hidden="true">{{ initials(product) }}</span></ng-template>
          <ng-template #textSuggestionAvatar><span class="avatar" aria-hidden="true">{{ initials(product) }}</span></ng-template>
          <strong class="name">{{ product.designation }}</strong>
        </div>
        <div class="card-details">
          <span *ngIf="product.reference || product.barcode" class="detail-line">
            <small>{{ 'products.business_search.suggestion_code' | translate }}</small>
            <span>{{ product.reference || product.barcode }}</span>
          </span>
          <span *ngIf="unitLabel" class="detail-line">
            <small>{{ 'products.business_search.suggestion_unit' | translate }}</small>
            <span>{{ unitLabel }}</span>
          </span>
          <span *ngIf="packagingLabel" class="detail-line">
            <small>{{ 'products.business_search.suggestion_packaging' | translate }}</small>
            <span>{{ packagingLabel }}</span>
          </span>
        </div>
        <div class="catalog-controls" *ngIf="catalogUnitOptions.length">
          <label *ngIf="catalogUnitOptions.length > 1">
            <span>{{ 'products.business_search.catalog_unit' | translate }}</span>
            <select
              [value]="selectedCatalogUnit"
              (change)="selectedCatalogUnit = $any($event.target).value"
              [disabled]="disabled"
              [attr.aria-label]="'products.business_search.catalog_unit' | translate">
              <option *ngFor="let option of catalogUnitOptions" [value]="option.unit" [disabled]="!option.available">
                {{ option.label }}{{ option.available ? '' : ' · ' + ('invoices.business_item.price_unavailable' | translate) }}
              </option>
            </select>
          </label>
          <label>
            <span>{{ 'products.business_search.catalog_quantity' | translate }}</span>
            <input
              type="number"
              min="0.001"
              step="any"
              [value]="catalogQuantity"
              (input)="setCatalogQuantity($any($event.target).value)"
              [disabled]="disabled"
              [attr.aria-label]="'products.business_search.catalog_quantity' | translate" />
          </label>
        </div>
        <p class="catalog-unavailable" *ngIf="!catalogUnitOptions.length">{{ 'invoices.sale_page.catalog_selection_unavailable' | translate }}</p>
        <div class="card-footer" *ngIf="(showPrice && (hasSalePrice(product) || catalogUnitOptions.length > 0)) || actionLabel || product.stockTotal != null || product.stockByUnit">
          <span class="price-label" *ngIf="showPrice && (hasSalePrice(product) || catalogUnitOptions.length > 0)">
            <small>{{ 'products.business_search.suggestion_price' | translate }}</small>
            <b aria-live="polite">{{ catalogUnitOptions.length ? selectedCatalogPriceLabel() : priceLabel }}</b>
          </span>
          <span class="stock-badge" *ngIf="actionLabel || product.stockTotal != null || product.stockByUnit"
                [class.low]="selectedStock().status === 'low'"
                [class.out]="selectedStock().status === 'out'"
                [class.unknown]="selectedStock().status === 'unknown'">
            <small>{{ 'products.business_search.suggestion_stock' | translate }}</small>
            <b>{{ stockQuantityLabel() || (stockStatusKey() | translate) }}</b>
            <em *ngIf="selectedStock().quantity != null">{{ stockStatusKey() | translate }}</em>
          </span>
        </div>
      </div>
    </ng-template>
  `,
  styles: [
    `
      .suggestion-card{width:100%;min-width:0;min-height:100%;box-sizing:border-box;display:block;border:1px solid var(--smp-border);border-radius:16px;padding:12px;background:var(--smp-surface-soft);cursor:pointer;text-align:start;color:var(--smp-text);transition:transform .15s ease,box-shadow .15s ease,border-color .15s ease}.suggestion-card:hover:not(:disabled){transform:translateY(-1px);box-shadow:var(--smp-shadow-soft);border-color:var(--smp-role-accent,var(--smp-primary))}.suggestion-card:focus-visible{outline:3px solid var(--smp-role-accent,var(--smp-primary));outline-offset:2px}.suggestion-card:disabled{cursor:not-allowed;opacity:.65}.catalog-card{display:grid;grid-template-rows:minmax(0,1fr) auto;align-content:start;gap:10px;cursor:default}.catalog-card[aria-disabled="true"]{opacity:.65}.card-body{display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:8px;min-width:0}.card-row{display:flex;align-items:center;gap:10px;min-width:0}.avatar,.product-photo{width:52px;height:52px;display:grid;place-items:center;border-radius:11px;flex-shrink:0}.avatar{background:var(--smp-role-soft,var(--smp-primary-soft));color:var(--smp-role-accent,var(--smp-primary));font-weight:950;font-size:.8rem}.product-photo{display:block;object-fit:cover;background:var(--smp-surface);border:1px solid var(--smp-border)}.name{font-size:.94rem;letter-spacing:-.02em;line-height:1.35;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.card-details{display:grid;align-content:start;gap:3px;padding:2px 0;min-width:0}.detail-line{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:baseline;font-size:.78rem;min-width:0}.detail-line small{color:var(--smp-muted);font-weight:750}.detail-line span{font-weight:700;overflow-wrap:anywhere}.catalog-controls{display:grid;grid-template-columns:minmax(0,1fr) minmax(76px,.45fr);gap:8px;align-items:end}.catalog-controls label{display:grid;gap:4px;min-width:0;color:var(--smp-muted);font-size:.7rem;font-weight:750}.catalog-controls select,.catalog-controls input{box-sizing:border-box;width:100%;min-width:0;min-height:38px;padding:6px 8px;border:1px solid var(--smp-border);border-radius:9px;background:var(--smp-surface);color:var(--smp-text);font:inherit;font-size:.78rem}.catalog-controls select:focus-visible,.catalog-controls input:focus-visible{outline:3px solid var(--smp-role-accent,var(--smp-primary));outline-offset:1px}.catalog-unavailable{margin:0;color:var(--smp-danger);font-size:.75rem;line-height:1.35}.card-footer{display:flex;justify-content:space-between;align-items:end;gap:8px;padding-top:7px;border-top:1px solid var(--smp-border);min-height:34px}.price-label,.stock-badge{display:grid;gap:2px;min-width:0}.price-label small,.stock-badge small{font-size:.68rem;text-transform:uppercase;letter-spacing:.035em;color:var(--smp-muted);font-weight:800}.price-label b{font-size:.96rem;font-weight:900;letter-spacing:-.02em;color:var(--smp-text);overflow-wrap:anywhere}.stock-badge b{border-radius:999px;padding:3px 9px;background:var(--smp-success-soft);color:var(--smp-success);font-size:.8rem}.stock-badge em{font-style:normal;font-size:.68rem;color:var(--smp-success);font-weight:750}.stock-badge.low b,.stock-badge.low em{background:var(--smp-warning-soft);color:var(--smp-warning)}.stock-badge.out b,.stock-badge.out em{background:var(--smp-danger-soft);color:var(--smp-danger)}.stock-badge.unknown b{background:var(--smp-surface);color:var(--smp-muted)}.select-action{justify-self:stretch;min-height:44px;border:1px solid var(--smp-role-accent,var(--smp-primary));border-radius:10px;background:var(--smp-role-soft,var(--smp-primary-soft));color:var(--smp-role-accent,var(--smp-primary));padding:8px 12px;font:inherit;font-size:.82rem;font-weight:850;cursor:pointer}.select-action:hover:not(:disabled){filter:brightness(.97)}.select-action:focus-visible{outline:3px solid var(--smp-role-accent,var(--smp-primary));outline-offset:2px}.select-action:disabled{cursor:not-allowed;opacity:.6}
    `,
  ],
})
export class ProductSuggestionCardComponent implements OnChanges {
  private readonly images = inject(ProductImageService, { optional: true });
  private readonly translate = inject(TranslateService);
  @Input({ required: true }) product!: ProductSummary;
  @Input() priceLabel = '';
  @Input() unitLabel = '';
  @Input() packagingLabel = '';
  @Input() disabled = false;
  @Input() showPrice = true;
  @Input() actionLabel = '';
  @Input() catalogPriceUnavailableLabel = '';
  @Input() catalogUnitOptions: CatalogSaleUnitOption[] = [];
  @Output() readonly select = new EventEmitter<ProductSummary>();
  @Output() readonly addProduct = new EventEmitter<CatalogProductSelection>();

  selectedCatalogUnit = '';
  catalogQuantity = 1;
  productImage$: Observable<string | null> = of(null);
  imageLoadFailed = false;

  ngOnChanges(changes: SimpleChanges): void {
    const productChanged = !!changes['product'];
    if (productChanged) {
      this.catalogQuantity = 1;
      this.imageLoadFailed = false;
      this.productImage$ = this.images?.thumbnail$(this.product) ?? of(null);
    }
    if (changes['product'] || changes['catalogUnitOptions']) {
      const selected = productChanged
        ? undefined
        : this.catalogUnitOptions.find((option) => option.unit === this.selectedCatalogUnit);
      if (!selected) {
        this.selectedCatalogUnit = this.catalogUnitOptions.find((option) => option.isDefault)?.unit
          ?? this.catalogUnitOptions[0]?.unit
          ?? '';
      }
    }
  }

  setCatalogQuantity(value: string): void {
    this.catalogQuantity = Number(value);
  }

  selectedCatalogPriceLabel(): string {
    const option = this.catalogUnitOptions.find((candidate) => candidate.unit === this.selectedCatalogUnit);
    return option?.available
      ? option.priceLabel
      : this.catalogPriceUnavailableLabel;
  }

  hasSalePrice(_product: ProductSummary): boolean {
    return this.catalogUnitOptions.length > 0
      ? this.catalogUnitOptions.some((option) => option.available)
      : this.priceLabel.trim().length > 0;
  }

  canAddToCart(): boolean {
    const option = this.catalogUnitOptions.find((candidate) => candidate.unit === this.selectedCatalogUnit);
    return !!option?.available && Number.isFinite(this.catalogQuantity) && this.catalogQuantity > 0;
  }

  selectedStock(): { quantity: number | null; status: 'available' | 'low' | 'out' | 'unknown'; unit: string } {
    const unit = this.selectedCatalogUnit || this.product.unitHierarchy?.baseUnit || this.product.unit || 'PIECE';
    const canonicalUnit = toBackendUnit(unit);
    const stockEntry = Object.entries(this.product.stockByUnit ?? {})
      .find(([key, value]) => toBackendUnit(value.unit || key) === canonicalUnit)?.[1];
    const quantity = stockEntry && Number.isFinite(stockEntry.totalQuantity)
      ? stockEntry.totalQuantity
      : canonicalUnit === toBackendUnit(this.product.unitHierarchy?.baseUnit ?? this.product.unit ?? 'PIECE')
        && this.product.stockTotal != null && Number.isFinite(this.product.stockTotal)
          ? this.product.stockTotal
          : null;
    if (quantity == null) return { quantity: null, status: 'unknown', unit };

    const backendStatus = String(stockEntry?.status ?? '').trim().toUpperCase();
    if (backendStatus === 'RUPTURE' || quantity <= 0) return { quantity, status: 'out', unit };
    if (backendStatus === 'BAS') return { quantity, status: 'low', unit };
    return { quantity, status: 'available', unit };
  }

  stockStatusKey(): string {
    const status = this.selectedStock().status;
    return `products.business_search.stock_${status}`;
  }

  stockQuantityLabel(): string {
    const stock = this.selectedStock();
    if (stock.quantity == null) return '';
    return `${stock.quantity} ${this.translateUnit(stock.unit)}`;
  }

  imageFailed(): void {
    this.imageLoadFailed = true;
  }

  private translateUnit(unit: string): string {
    return this.translate.instant(unitKey(toUiUnit(unit)));
  }

  addToCart(): void {
    if (!this.canAddToCart()) return;
    this.addProduct.emit({
      product: this.product,
      unit: this.selectedCatalogUnit,
      quantity: this.catalogQuantity,
    });
  }

  initials(product: ProductSummary): string {
    return product.designation
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }
}
