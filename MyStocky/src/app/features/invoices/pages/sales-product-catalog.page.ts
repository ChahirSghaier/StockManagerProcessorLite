import { CommonModule } from '@angular/common';
import { AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ProductSelectorComponent } from '../../../shared/business-selectors/product-selector/product-selector.component';
import { BarcodeScannerService } from '../../../core/services/barcode-scanner.service';
import { InvoicePageSkeletonComponent } from '../components/invoice-page-skeleton.component';
import { InvoiceFacade } from '../services/domain/invoice-facade.service';
import { InvoiceKeyboardShortcutsService } from '../services/invoice-keyboard-shortcuts.service';
import { ProductRepository } from '../../products/data/product.repository';
import { ProductSummary } from '../../products/models/product.model';
import { CatalogProductSelection } from '../../products/components/product-suggestion-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';

@Component({
  selector: 'app-sales-product-catalog-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    TranslatePipe,
    ProductSelectorComponent,
    InvoicePageSkeletonComponent,
    PageHeaderComponent,
    SmpButtonComponent,
  ],
  template: `
    <app-invoice-page-skeleton *ngIf="facade.loading()" />
    <article class="catalog-page" *ngIf="!facade.loading()">
      <app-page-header
        [eyebrow]="'invoices.sale_page.add_line_eyebrow' | translate"
        [title]="'invoices.sale_page.add_line_title' | translate"
        [description]="'invoices.sale_page.add_line_desc' | translate"
        [hasActions]="true"
      >
        <button smpButton variant="secondary" routerLink="/app/invoices/history" type="button">{{ 'nav.invoiceHistory' | translate }}</button>
        <button smpButton variant="primary" routerLink="/app/invoices/sale/cart" type="button" [attr.aria-label]="'invoices.sale_page.view_cart' | translate: { count: cartQuantity() }">
          {{ 'invoices.sale_page.view_cart' | translate: { count: cartQuantity() } }}
        </button>
      </app-page-header>

      <div class="smp-card catalog-error" *ngIf="selectionError()" role="alert" aria-live="assertive">
        {{ selectionError() }}
      </div>
      <div class="smp-card catalog-error" *ngIf="facade.error() as error" role="alert" aria-live="assertive">
        {{ error }}
      </div>

      <section class="smp-card catalog-panel" [attr.aria-label]="'invoices.sale_page.catalog_title' | translate">
        <app-product-selector
          [embedded]="true"
          [noHeader]="true"
          [catalogMode]="true"
          [showCatalogPrice]="true"
          [maxResults]="12"
          [disabled]="facade.saving() || !!facade.createdInvoice()"
          [placeholder]="'invoices.sale_page.add_line_ph' | translate"
          inputName="saleProductSearch"
          (productSelected)="onProductSelected($event)"
          (catalogProductAdded)="onCatalogProductAdded($event)"
        />
        <p class="invoice-created-note" *ngIf="facade.createdInvoice()">
          {{ 'invoices.sale_page.catalog_invoice_created' | translate }}
          <a routerLink="/app/invoices/sale/cart">{{ 'invoices.sale_page.cart_title' | translate }}</a>
        </p>
      </section>
    </article>
  `,
  styles: [`
    .catalog-page{display:grid;gap:var(--smp-space-4);min-width:0}
    .catalog-panel{padding:var(--smp-space-5);min-width:0}
    .catalog-error{padding:var(--smp-space-3);color:var(--smp-danger)}
    .invoice-created-note{margin:12px 0 0;color:var(--smp-muted)}
    .invoice-created-note a{color:var(--smp-primary);font-weight:700}
    @media(max-width:600px){.catalog-panel{padding:var(--smp-space-3)}}
  `],
})
export class SalesProductCatalogPage implements OnInit, AfterViewInit, OnDestroy {
  readonly facade = inject(InvoiceFacade);
  readonly selectionError = signal<string | null>(null);
  readonly cartQuantity = computed(() => this.facade.lines().reduce((total, line) => {
    const quantity = Number(line.quantity);
    return total + (Number.isFinite(quantity) ? Math.max(0, quantity) : 0);
  }, 0));

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly products = inject(ProductRepository);
  private readonly barcode = inject(BarcodeScannerService);
  private readonly shortcuts = inject(InvoiceKeyboardShortcutsService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild(ProductSelectorComponent) private productSelector?: ProductSelectorComponent;

  private scanning = false;

  ngOnInit(): void {
    this.facade.init();
    this.barcode.init();
    this.barcode.activate();
    this.barcode.barcodeDetected$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((code) => {
        if (this.facade.saving() || this.facade.createdInvoice()) return;
        this.scanning = true;
        this.searchByBarcode(code);
      });

    const productId = this.route.snapshot.queryParamMap.get('productId');
    if (productId && !this.facade.createdInvoice()) {
      this.products.getById(productId)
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
    this.productSelector?.focusInput();
    this.shortcuts.register({
      focusSearch: () => this.productSelector?.focusInput(),
      focusBarcode: () => {
        this.productSelector?.clear();
        this.productSelector?.focusInput();
      },
      focusLineQuantity: () => void this.router.navigateByUrl('/app/invoices/sale/cart'),
      focusLinePrice: () => void this.router.navigateByUrl('/app/invoices/sale/cart'),
      validatePayment: () => void this.router.navigateByUrl('/app/invoices/sale/cart'),
      clearSearch: () => this.productSelector?.clear(),
      blurActiveInput: () => (document.activeElement as HTMLElement)?.blur(),
      newSale: () => this.facade.newSale(),
    });
  }

  ngOnDestroy(): void {
    this.barcode.deactivate();
  }

  onProductSelected(product: ProductSummary): void {
    if (this.facade.saving() || this.facade.createdInvoice()) {
      this.scanning = false;
      return;
    }
    if (this.facade.addProductLine(product)) this.selectionError.set(null);
    if (this.scanning) {
      this.scanning = false;
      requestAnimationFrame(() => this.productSelector?.prepareForNextScan());
    }
  }

  onCatalogProductAdded(selection: CatalogProductSelection): void {
    if (this.facade.saving() || this.facade.createdInvoice()) return;
    const added = this.facade.addProductLine(selection.product, selection.unit, selection.quantity);
    if (added) this.selectionError.set(null);
  }

  private searchByBarcode(code: string): void {
    const selector = this.productSelector;
    if (!selector) return;
    selector.clear();
    selector.query = code;
    selector.confirmScan();
  }
}
