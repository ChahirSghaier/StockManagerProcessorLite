import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ProductPricingConfigComponent } from '../components/product-pricing-config.component';
import { CategoryRepository } from '../data/category.repository';
import { ProductRepository } from '../data/product.repository';
import { ProductCategory } from '../models/category.model';
import { ProductSummary } from '../models/product.model';
import { ProductImageService } from '../services/product-image.service';
import { MoneyAmount } from '../../../core/models/money.model';

@Component({
  selector: 'app-product-pricing-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, PageHeaderComponent, KpiCardComponent, ErrorStateComponent, SkeletonListComponent, ProductPricingConfigComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'products.pricing.eyebrow' | translate"
      [title]="product()?.designation || ('products.pricing.titleFallback' | translate)"
      [description]="'products.pricing.description' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/products">{{ 'products.pricing.catalogue' | translate }}</a>
      <a class="smp-action-secondary" *ngIf="product()" [routerLink]="['/app/products', product()?.id]">{{ 'products.pricing.backToProduct' | translate }}</a>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="4" />

    <div class="smp-card" *ngIf="!loading() && error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="retry()" />
    </div>

    <ng-container *ngIf="!loading() && product() as current">
      <section class="pricing-hero smp-card">
        <div class="product-visual">
          <img *ngIf="productImage.thumbnail$(current, 260) | async as imageSrc; else initialsBlock" [src]="imageSrc" [alt]="current.designation" loading="lazy" />
          <ng-template #initialsBlock>{{ initials(current) }}</ng-template>
        </div>
        <div>
          <span class="smp-pill">{{ current.category || ('products.pricing.noCategory' | translate) }}</span>
          <h3>{{ current.designation }}</h3>
          <p>{{ current.reference || ('products.pricing.noReference' | translate) }} - {{ current.barcode || ('products.pricing.noBarcode' | translate) }}</p>
        </div>
        <a class="smp-action-primary" [routerLink]="['/app/stock/entry']" [queryParams]="{ productId: current.id, operation: 'entry' }">{{ 'products.pricing.stockMovement' | translate }}</a>
      </section>

      <section class="pricing-kpis">
        <app-kpi-card [label]="'products.pricing.purchasePrice' | translate" [value]="moneyAmount(current.purchasePriceAmount)" [hint]="'products.pricing.supplierBase' | translate" trend="cost" tone="primary" />
        <app-kpi-card [label]="'products.pricing.salePrice' | translate" [value]="moneyAmount(current.salePriceAmount)" [hint]="'products.pricing.commercialPrice' | translate" trend="sale" tone="success" />
        <app-kpi-card [label]="'products.pricing.margin' | translate" [value]="marginLabel(current)" [hint]="hasConfiguredMargin(current) ? ('products.pricing.backendReading' | translate) : ('products.pricing.marginUnavailable' | translate)" trend="pricing" tone="warning" />
        <app-kpi-card [label]="'products.pricing.vat' | translate" [value]="vatLabel(current)" [hint]="'products.pricing.fiscalConfig' | translate" trend="tax" tone="violet" />
      </section>

      <section class="pricing-workspace">
        <app-product-pricing-config
          [product]="current"
          [canConfigure]="isAdmin()"
          (pricingSaved)="applyProductUpdate($event)"
        />


      </section>
    </ng-container>
  `,
  styles: [
    `
      .pricing-hero { display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:var(--smp-space-4); align-items:center; padding:var(--smp-space-5); margin-bottom:var(--smp-space-4); }
      .product-visual { width:76px; height:76px; aspect-ratio:1; display:grid; place-items:center; overflow:hidden; border:1px solid var(--smp-border); border-radius:var(--smp-radius-md); background:var(--smp-primary-soft); color:var(--smp-primary); font-weight:850; font-size:1.25rem; }
      .product-visual img { width:100%; height:100%; object-fit:cover; }
      h3 { margin:6px 0 5px; font-size:1.35rem; overflow-wrap:anywhere; }
      p { margin:0; color:var(--smp-muted); line-height:1.5; overflow-wrap:anywhere; }
      .pricing-hero > a { justify-self:end; }
      .pricing-kpis { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:var(--smp-space-3); margin-bottom:var(--smp-space-4); }
      .pricing-workspace { display:block; min-width:0; }
      @media(max-width:1080px) { .pricing-kpis { grid-template-columns:repeat(2,minmax(0,1fr)); } }
      @media(max-width:640px) {
        .pricing-hero { grid-template-columns:auto minmax(0,1fr); padding:var(--smp-space-4); }
        .pricing-hero > a { grid-column:1/-1; justify-self:stretch; text-align:center; }
        .pricing-kpis { grid-template-columns:1fr; }
      }
    `,
  ],
})
export class ProductPricingPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly repository = inject(ProductRepository);
  private readonly translate = inject(TranslateService);
  private readonly categoryRepository = inject(CategoryRepository);
  private readonly session = inject(AuthSessionService);
  readonly productImage = inject(ProductImageService);
  readonly currencySvc = inject(CurrencyService);
  readonly trackByIndex = (i: number) => i;
  @ViewChild(ProductPricingConfigComponent)
  private pricingEditor?: ProductPricingConfigComponent;

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');

  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly categories = signal<ProductCategory[]>([]);

  ngOnInit(): void {
    const productId = this.route.snapshot.paramMap.get('productId');
    if (!productId) {
      this.error.set(this.translate.instant('products.pricing.missingId'));
      return;
    }
    this.loadCategories();
    this.loadProduct(productId);
  }

  private loadCategories(): void {
    this.categoryRepository
      .all()
      .pipe(catchError(() => []))
      .subscribe((categories) => this.categories.set(categories));
  }

  private resolveCategoryName(cat?: string, catId?: string): string | undefined {
    const name = cat || catId;
    if (!name) return undefined;
    const found = this.categories().find((c) => c.id === name || c.name === name);
    return found?.name ?? name;
  }

  private loadProduct(productId: string): void {
    this.loading.set(true);
    forkJoin({
      product: this.repository.getById(productId),
      pricing: this.repository.getPricingV2(productId),
    })
      .pipe(
        map(({ product, pricing }) => this.repository.applyPricingV2(product, pricing)),
        catchError(() => {
          this.error.set(this.translate.instant('products.pricing_config.pricing_v2_load_error'));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((product) => {
        if (product) {
          this.product.set({
            ...product,
            category: this.resolveCategoryName(product.category, product.categoryId),
          });
        } else {
          this.product.set(null);
        }
      });
  }

  retry(): void {
    const productId = this.route.snapshot.paramMap.get('productId');
    if (productId) this.loadProduct(productId);
  }

  applyProductUpdate(product: ProductSummary): void {
    this.product.set(product);
  }

  hasUnsavedChanges(): boolean {
    return this.pricingEditor?.editing() === true && this.pricingEditor.hasUnsavedChanges();
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  initials(product: ProductSummary): string {
    return product.designation
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }

  private formatLocale(): string {
    switch (this.translate.currentLang) {
      case 'fr': return 'fr-FR';
      case 'ar': return 'ar-TN-u-nu-latn';
      default: return 'en-US';
    }
  }

  money(value?: number | null, currencyCode?: string | null): string {
    return value == null
      ? this.translate.instant('products.pricing.notConfigured')
      : this.currencySvc.formatInCurrency(value, currencyCode ?? null);
  }

  moneyAmount(amount: MoneyAmount | null | undefined): string {
    if (amount == null || amount.state === 'ABSENT' || amount.value == null) {
      return this.translate.instant('products.pricing.notConfigured');
    }
    const formatted = this.currencySvc.formatInCurrency(amount.value, amount.currency);
    return amount.state === 'LEGACY_UNKNOWN' ? `${formatted} · LEGACY_UNKNOWN` : `${formatted} ${amount.basis}`;
  }

  marginLabel(product: ProductSummary): string {
    if (!this.hasConfiguredMargin(product)) {
      return this.translate.instant('products.pricing.marginUnavailable');
    }
    return `${Number(product.pricing?.marginRate ?? 0).toLocaleString(this.formatLocale(), { maximumFractionDigits: 1 })}%`;
  }

  hasConfiguredMargin(product: ProductSummary): boolean {
    return Boolean(product.pricing?.currency)
      && product.purchasePriceAmount?.basis === 'HT'
      && product.purchasePriceAmount.state !== 'LEGACY_UNKNOWN'
      && product.pricing?.saleHt != null
      && product.pricing?.purchaseHt != null;
  }

  vatLabel(product: ProductSummary): string {
    const tax = product.pricing?.tax;
    const taxCode = product.taxCode;
    const taxName = product.taxName;
    if (tax?.vatEnabled === false) {
      return this.translate.instant('products.pricing.noVat');
    }
    if (taxCode) {
      const rate = Number(tax?.vatRate ?? 0).toLocaleString(this.formatLocale(), { maximumFractionDigits: 2 });
      return taxName ? `${taxCode} — ${taxName} (${rate}%)` : `${taxCode} (${rate}%)`;
    }
    return `${Number(tax?.vatRate ?? 0).toLocaleString(this.formatLocale(), { maximumFractionDigits: 2 })}%`;
  }
}
