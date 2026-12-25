import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, EventEmitter, Input, Output, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, debounceTime, distinctUntilChanged, map } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { ProductRepository } from '../../../features/products/data/product.repository';
import { ProductSummary, toBackendUnit, toUiUnit, unitKey } from '../../../features/products/models/product.model';
import { resolveProductSalePrice } from '../../../features/products/models/product-sale-price.util';
import { CatalogProductSelection, CatalogSaleUnitOption, ProductSuggestionCardComponent } from '../../../features/products/components/product-suggestion-card.component';
import { SmpButtonComponent } from '../../ui/smp-button.component';
import { SmpPaginationComponent } from '../../ui/smp-pagination.component';

@Component({
  selector: 'app-product-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, ProductSuggestionCardComponent, SmpButtonComponent, SmpPaginationComponent],
  template: `
    <section class="ps-root" [class.embedded]="embedded" [class.catalog-mode]="catalogMode">
      <div class="ps-head" *ngIf="!noHeader">
        <div>
          <span class="smp-pill">{{ eyebrow }}</span>
          <h3>{{ title }}</h3>
          <p>{{ description }}</p>
        </div>
        <small [class]="feedbackTone()">{{ feedback() }}</small>
      </div>

      <div class="ps-input-row">
        <input
          #searchInput
          [(ngModel)]="query"
          [name]="inputName"
          (input)="onInput()"
          (keydown)="onKeydown($event)"
          (blur)="onBlur()"
          autocomplete="off"
          [placeholder]="placeholder"
          [attr.aria-label]="ariaLabel || ('products.business_search.search_aria' | translate)"
          [attr.role]="catalogMode ? 'searchbox' : 'combobox'"
          [attr.aria-expanded]="catalogMode ? null : suggestions().length > 0 && suggestionsVisible"
          [attr.aria-controls]="'ps-listbox'"
          [attr.aria-activedescendant]="!catalogMode && highlightedIndex >= 0 ? 'ps-option-' + highlightedIndex : null"
          [attr.aria-autocomplete]="catalogMode ? null : 'list'"
          [disabled]="disabled"
        />
        <button smpButton variant="secondary" type="button" (click)="confirmScan()" [disabled]="disabled">{{ 'products.business_search.scan_btn' | translate }}</button>
        <button smpButton variant="secondary" class="ghost" *ngIf="query" type="button" (click)="clear()" [disabled]="disabled">{{ 'products.business_search.clear_btn' | translate }}</button>
      </div>

      <div class="catalog-status" *ngIf="catalogMode" aria-live="polite" [attr.aria-busy]="catalogLoading()">
        <span *ngIf="catalogLoading()">{{ 'invoices.sale_page.catalog_loading' | translate }}</span>
        <span *ngIf="!catalogLoading() && !catalogError() && suggestions().length === 0">{{ 'invoices.sale_page.catalog_empty' | translate }}</span>
        <span *ngIf="catalogError()" role="alert">{{ 'invoices.sale_page.catalog_error' | translate }}</span>
        <span class="catalog-feedback" *ngIf="feedbackTone() === 'found'">{{ feedback() }}</span>
        <button smpButton variant="secondary" type="button" *ngIf="catalogError()" [disabled]="disabled" (click)="retryCatalog()">
          {{ 'common.retry' | translate }}
        </button>
      </div>

      <div class="catalog-loading-grid" *ngIf="catalogMode && catalogLoading() && suggestions().length === 0" aria-hidden="true">
        <span class="catalog-card-skeleton" *ngFor="let skeleton of catalogSkeletonCards"></span>
      </div>
      <div class="ps-suggestions" *ngIf="suggestions().length" [class.visible]="catalogMode || suggestionsVisible"
           [class.catalog-grid]="catalogMode" [class.catalog-loading]="catalogMode && catalogLoading()" id="ps-listbox" [attr.role]="catalogMode ? null : 'listbox'">
        <app-product-suggestion-card
          *ngFor="let product of suggestions(); let i = index; trackBy: trackByIndex"
          [class.highlighted]="highlightedIndex === i"
          [id]="'ps-option-' + i"
          [attr.role]="catalogMode ? null : 'option'"
          [attr.aria-selected]="catalogMode ? null : highlightedIndex === i"
          [product]="product"
          [disabled]="disabled || catalogLoading()"
          [showPrice]="!catalogMode || showCatalogPrice"
          [priceLabel]="priceLabel(product)"
          [unitLabel]="unitLabelFn(product)"
          [packagingLabel]="packagingLabel(product)"
          [catalogUnitOptions]="catalogMode ? catalogSaleUnitOptions(product) : []"
          [catalogPriceUnavailableLabel]="'invoices.business_item.price_unavailable' | translate"
          [actionLabel]="catalogMode ? ('invoices.sale_page.add_to_cart' | translate) : ''"
          (select)="select(product)"
          (addProduct)="addCatalogProduct($event)"
          (mouseenter)="highlightedIndex = i"
        />
      </div>
      <app-smp-pagination
        *ngIf="catalogMode"
        [page]="catalogPage()"
        [totalPages]="catalogTotalPages()"
        [totalElements]="catalogTotalElements()"
        [pageSize]="maxResults"
        (pageChange)="changeCatalogPage($event)"
      />
    </section>
  `,
  styles: [`
    .ps-root{padding:14px;display:grid;gap:12px;position:relative;min-width:0}
    .ps-root.embedded{padding:0;border:0;box-shadow:none;background:transparent}
    .ps-root.embedded .ps-head{padding:0}
    .ps-root.embedded .ps-input-row{padding:0}
    .ps-root.embedded .ps-suggestions{padding-top:2px}
    .ps-head{display:flex;justify-content:space-between;gap:var(--smp-space-3);align-items:start}
    h3{margin:8px 0 4px;font-size:1.08rem;letter-spacing:-.035em}
    p{margin:0;color:var(--smp-muted);line-height:1.45}
    small{color:var(--smp-muted);font-weight:800}
    small.found{color:var(--smp-success)}small.missing{color:var(--smp-warning)}
    .ps-input-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:var(--smp-space-2);align-items:center}
    input{min-width:0;border:1px solid var(--smp-border);background:var(--smp-surface-soft);color:var(--smp-text);border-radius:15px;padding:var(--smp-space-3);outline:0;font-weight:700}
    input:focus{border-color:var(--smp-role-accent,var(--smp-primary));box-shadow:0 0 0 3px var(--smp-role-soft,var(--smp-primary-soft))}
    .ps-suggestions{display:grid;gap:8px;position:absolute;top:100%;left:0;right:0;z-index:200;background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:12px;padding:8px;box-shadow:0 8px 24px rgba(0,0,0,.12);margin-top:2px}
    .ps-suggestions.visible{display:grid}
    .ps-suggestions.catalog-grid{position:static;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));border:0;padding:0;box-shadow:none;margin:0;min-height:220px;align-content:start}
    .ps-suggestions.catalog-grid.catalog-loading{opacity:.72}
    .catalog-status{color:var(--smp-muted);font-size:.84rem;min-height:1.4em;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .catalog-feedback{color:var(--smp-success);font-weight:700}
    .catalog-loading-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:8px}
    .catalog-card-skeleton{height:188px;border:1px solid var(--smp-border);border-radius:16px;background:linear-gradient(100deg,var(--smp-surface-soft) 35%,var(--smp-surface-raised) 50%,var(--smp-surface-soft) 65%);background-size:220% 100%;animation:catalog-shimmer 1.4s ease-in-out infinite}
    @keyframes catalog-shimmer{to{background-position-x:-220%}}
    .highlighted{outline:2px solid var(--smp-primary);border-radius:8px}
    @media(max-width:760px){.ps-head,.ps-input-row{display:grid;grid-template-columns:1fr}}
  `],
})
export class ProductSelectorComponent {
  private readonly translate = inject(TranslateService);
  private readonly repository = inject(ProductRepository);
  private readonly currencySvc = inject(CurrencyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly terms = new Subject<string>();
  @ViewChild('searchInput') private readonly searchInput?: ElementRef<HTMLInputElement>;

  readonly trackByIndex = (i: number) => i;

  @Input() eyebrow = '';
  @Input() title = '';
  @Input() description = '';
  @Input() placeholder = '';
  @Input() ariaLabel = '';
  @Input() inputName = 'productSelector';
  @Input() maxResults = 6;
  @Input() embedded = false;
  @Input() noHeader = false;
  @Input() catalogMode = false;
  @Input() showCatalogPrice = false;
  @Input() disabled = false;
  @Output() readonly productSelected = new EventEmitter<ProductSummary>();
  @Output() readonly catalogProductAdded = new EventEmitter<CatalogProductSelection>();

  readonly suggestions = signal<ProductSummary[]>([]);
  readonly catalogLoading = signal(false);
  readonly catalogError = signal(false);
  readonly catalogPage = signal(0);
  readonly catalogTotalElements = signal(0);
  readonly catalogTotalPages = signal(0);
  readonly catalogSkeletonCards = [0, 1, 2];
  readonly feedback = signal('');
  readonly feedbackTone = signal<'idle' | 'found' | 'missing'>('idle');
  suggestionsVisible = true;
  highlightedIndex = -1;
  query = '';
  private productRequestSequence = 0;

  ngOnInit(): void {
    this.terms
      .pipe(
        map((value) => value.trim()),
        debounceTime(180),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((term) => this.search(term));
    this.feedback.set(this.translate.instant('products.business_search.feedback_idle'));
    if (this.catalogMode) this.loadCatalog();
  }

  onInput(): void {
    this.productRequestSequence++;
    this.terms.next(this.query);
    this.suggestionsVisible = true;
    if (this.catalogMode) {
      this.catalogPage.set(0);
      this.catalogLoading.set(true);
      this.catalogError.set(false);
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.catalogMode) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') return;
      if (event.key === 'Enter') {
        event.preventDefault();
        this.confirmScan();
        return;
      }
    }
    const suggestions = this.suggestions();
    if (!suggestions.length) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.highlightedIndex = Math.min(this.highlightedIndex + 1, suggestions.length - 1);
        this.scrollOptionIntoView();
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.highlightedIndex = Math.max(this.highlightedIndex - 1, 0);
        this.scrollOptionIntoView();
        break;
      case 'Enter':
        event.preventDefault();
        if (this.highlightedIndex >= 0 && this.highlightedIndex < suggestions.length) {
          this.select(suggestions[this.highlightedIndex]);
        } else {
          this.confirmScan();
        }
        break;
      case 'Escape':
        event.preventDefault();
        this.suggestionsVisible = false;
        break;
    }
  }

  onBlur(): void {
    if (!this.catalogMode) setTimeout(() => { this.suggestionsVisible = false; }, 200);
  }

  confirmScan(): void {
    if (this.disabled) return;
    const term = this.query.trim();
    if (!term) {
      this.clear();
      return;
    }

    const requestSequence = ++this.productRequestSequence;
    if (this.catalogMode) {
      this.catalogLoading.set(true);
      this.catalogError.set(false);
    }
    this.repository.search(term, 0, this.maxResults).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => {
        if (requestSequence !== this.productRequestSequence) return;
        const products = page.content ?? [];
        this.catalogLoading.set(false);
        this.catalogError.set(false);
        this.catalogPage.set(0);
        this.catalogTotalElements.set(page.totalElements ?? 0);
        this.catalogTotalPages.set(page.totalPages ?? 0);
        this.suggestions.set(products);
        this.suggestionsVisible = true;
        const selected = this.findExact(products, term) ?? (products.length === 1 ? products[0] : null);
        if (selected) {
          this.select(selected);
          return;
        }
        this.feedbackTone.set(products.length ? 'missing' : 'missing');
        this.feedback.set(products.length ? this.translate.instant('products.business_search.feedback_scan_found', { count: products.length }) : this.translate.instant('products.business_search.feedback_scan_not_found'));
      },
      error: () => {
        if (requestSequence !== this.productRequestSequence) return;
        this.catalogLoading.set(false);
        this.catalogError.set(true);
        this.suggestions.set([]);
        this.catalogTotalElements.set(0);
        this.catalogTotalPages.set(0);
        this.feedbackTone.set('missing');
        this.feedback.set(this.translate.instant('products.business_search.feedback_search_error'));
        if (this.catalogMode) this.catalogError.set(true);
      },
    });
  }

  select(product: ProductSummary): void {
    if (this.disabled) return;
    if (!this.catalogMode) {
      this.query = product.designation;
      this.suggestions.set([]);
      this.suggestionsVisible = false;
    }
    this.highlightedIndex = -1;
    this.feedbackTone.set('found');
    this.feedback.set(this.translate.instant('products.business_search.feedback_product_selected', { name: product.designation }));
    this.productSelected.emit(product);
  }

  clear(): void {
    if (this.disabled) return;
    this.query = '';
    if (this.catalogMode) {
      this.suggestionsVisible = true;
      this.loadCatalog();
    } else {
      this.suggestions.set([]);
      this.suggestionsVisible = false;
    }
    this.highlightedIndex = -1;
    this.feedbackTone.set('idle');
    this.feedback.set(this.translate.instant('products.business_search.feedback_idle'));
  }

  focusInput(): void {
    this.searchInput?.nativeElement.focus();
  }

  prepareForNextScan(): void {
    this.clear();
    this.focusInput();
  }

  priceLabel(product: ProductSummary): string {
    const baseUnit = product.unitHierarchy?.baseUnit ?? product.unit ?? 'PIECE';
    const price = resolveProductSalePrice(product, baseUnit);
    if (price?.kind === 'MONEY_V2') {
      return this.currencySvc.formatInCurrency(price.amount, price.amount.currency);
    }
    return price?.kind === 'LEGACY_V1'
      ? this.currencySvc.formatInCurrency(price.amount, product.pricing?.currency ?? null)
      : '';
  }

  unitLabelFn(product: ProductSummary): string {
    if (this.catalogMode) {
      const options = this.catalogSaleUnitOptions(product);
      return options.length === 1 ? options[0].label : '';
    }
    if (!product.unit) return '';
    return this.translate.instant(unitKey(toUiUnit(product.unit)));
  }

  packagingLabel(product: ProductSummary): string {
    return product.conditioningSummary?.length ? product.conditioningSummary.join(', ') : '';
  }

  catalogSaleUnitOptions(product: ProductSummary): CatalogSaleUnitOption[] {
    const hierarchy = product.unitHierarchy;
    const baseUnit = toUiUnit(hierarchy?.baseUnit ?? product.unit ?? 'PIECE');
    const configuredUnits = hierarchy?.salesAllowedUnits
      ?? hierarchy?.availableUnits
      ?? [baseUnit];
    const units = [...new Set(configuredUnits.filter(Boolean).map(toUiUnit))];
    const defaultUnit = toUiUnit(hierarchy?.defaultSaleUnit ?? baseUnit);

    return units.map((unit) => {
      const exactUnitPrice = resolveProductSalePrice(product, unit);
      const companyCurrency = this.currencySvc.currency;
      const available = exactUnitPrice != null
        && (exactUnitPrice.kind !== 'MONEY_V2'
          || (!!companyCurrency && exactUnitPrice.amount.currency === companyCurrency))
        && (exactUnitPrice.kind !== 'LEGACY_V1'
          || !product.pricing?.currency
          || !companyCurrency
          || product.pricing.currency.toUpperCase() === companyCurrency);
      const priceLabel = exactUnitPrice?.kind === 'MONEY_V2'
        ? this.currencySvc.formatInCurrency(exactUnitPrice.amount, exactUnitPrice.amount.currency)
        : exactUnitPrice?.kind === 'LEGACY_V1'
          ? this.currencySvc.formatInCurrency(exactUnitPrice.amount, product.pricing?.currency ?? null)
          : '';
      return {
        unit,
        label: this.translate.instant(unitKey(unit)),
        priceLabel,
        available,
        isDefault: unit === defaultUnit,
      };
    });
  }

  hasSalePrice(product: ProductSummary): boolean {
    return this.priceLabel(product).length > 0;
  }

  addCatalogProduct(selection: CatalogProductSelection): void {
    if (this.disabled) return;
    this.feedbackTone.set('found');
    this.feedback.set(this.translate.instant('products.business_search.feedback_product_selected', {
      name: selection.product.designation,
    }));
    this.catalogProductAdded.emit(selection);
  }

  private scrollOptionIntoView(): void {
    if (this.highlightedIndex < 0) return;
    const el = document.getElementById(`ps-option-${this.highlightedIndex}`);
    el?.scrollIntoView({ block: 'nearest' });
  }

  private search(term: string): void {
    if (!term) {
      if (this.catalogMode) {
        this.loadCatalog();
        return;
      }
      this.suggestions.set([]);
      this.feedbackTone.set('idle');
      this.feedback.set(this.translate.instant('products.business_search.feedback_idle'));
      return;
    }

    const requestSequence = ++this.productRequestSequence;
    if (this.catalogMode) {
      this.catalogPage.set(0);
      this.catalogLoading.set(true);
      this.catalogError.set(false);
    }
    this.feedbackTone.set('idle');
    this.feedback.set(this.translate.instant('products.business_search.feedback_searching', { term }));
    this.repository.search(term, 0, this.maxResults).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => {
        if (requestSequence !== this.productRequestSequence) return;
        const products = page.content ?? [];
        this.suggestions.set(products);
        this.catalogTotalElements.set(page.totalElements ?? 0);
        this.catalogTotalPages.set(page.totalPages ?? 0);
        this.catalogLoading.set(false);
        this.catalogError.set(false);
        this.highlightedIndex = -1;
        this.feedback.set(products.length ? this.translate.instant('products.business_search.feedback_suggestions', { count: products.length }) : this.translate.instant('products.business_search.feedback_no_suggestions'));
      },
      error: () => {
        if (requestSequence !== this.productRequestSequence) return;
        this.suggestions.set([]);
        this.catalogTotalElements.set(0);
        this.catalogTotalPages.set(0);
        this.catalogLoading.set(false);
        this.catalogError.set(true);
        this.feedbackTone.set('missing');
        this.feedback.set(this.translate.instant('products.business_search.feedback_search_error'));
      },
    });
  }

  changeCatalogPage(nextPage: number): void {
    if (nextPage < 0 || nextPage >= this.catalogTotalPages()) return;
    this.loadCatalog(nextPage);
  }

  retryCatalog(): void {
    if (this.disabled) return;
    this.loadCatalog(this.catalogPage());
  }

  private loadCatalog(page = 0): void {
    const requestSequence = ++this.productRequestSequence;
    this.catalogPage.set(page);
    this.catalogLoading.set(true);
    this.catalogError.set(false);
    this.repository.search(this.query.trim(), page, this.maxResults)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (requestSequence !== this.productRequestSequence) return;
          this.suggestions.set(result.content ?? []);
          this.catalogTotalElements.set(result.totalElements ?? 0);
          this.catalogTotalPages.set(result.totalPages ?? 0);
          this.catalogLoading.set(false);
          this.catalogError.set(false);
        },
        error: () => {
          if (requestSequence !== this.productRequestSequence) return;
          this.suggestions.set([]);
          this.catalogTotalElements.set(0);
          this.catalogTotalPages.set(0);
          this.catalogLoading.set(false);
          this.catalogError.set(true);
          this.feedbackTone.set('missing');
          this.feedback.set(this.translate.instant('products.business_search.feedback_search_error'));
        },
      });
  }

  private findExact(products: ProductSummary[], term: string): ProductSummary | undefined {
    const normalized = this.normalize(term);
    return products.find((product) =>
      [product.barcode, product.reference, product.designation].map((value) => this.normalize(value)).some((value) => value === normalized),
    );
  }

  private normalize(value?: string): string {
    return (value ?? '').trim().toLowerCase();
  }
}
