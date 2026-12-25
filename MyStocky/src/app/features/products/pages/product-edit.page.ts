import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { ProductDetailStore } from '../stores/product-detail.store';
import { ProductCreateRequest, ProductSummary } from '../models/product.model';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { AppFormActionsComponent } from '../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../shared/ui/app-validation-summary.component';
import { CanonicalFormError, mapBackendError } from '../../../shared/forms/form-error.mapper';
import { validateAll, required, skuFormat, firstError } from '../../../shared/forms/form-validators';
import { getCurrency } from '../../../core/config/geo-currency.registry';
import { ToastService } from '../../../core/services/toast.service';
import { ProductImageManagerComponent } from '../components/product-image-manager.component';

@Component({
  selector: 'app-product-edit-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SkeletonListComponent,
    SmpFieldComponent, AppFormActionsComponent, AppValidationSummaryComponent,
    ProductImageManagerComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'products.edit.eyebrow' | translate"
      [title]="(product()?.designation ?? ('products.edit.title_fallback' | translate))"
      [description]="'products.edit.description' | translate"
    >
      <a class="smp-action-secondary" [routerLink]="['/app/products', productId]">{{ 'products.edit.back_to_detail' | translate }}</a>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="5" />

    <app-error-state
      *ngIf="!loading() && error()"
      [title]="'products.edit.error_title' | translate"
      [description]="error()!"
      [retryLabel]="'products.edit.retry' | translate"
      (retry)="retry()"
    />

    <ng-container *ngIf="!loading() && product() as p">
      <form class="edit-form" (ngSubmit)="save()">
        <app-validation-summary [errors]="globalErrors()" />
        <div class="pricing-integrity-warning" *ngIf="!canResubmitPricing(p)" role="alert">
          <span>{{ 'products.edit.pricing_data_incomplete' | translate }}</span>
          <a [routerLink]="['/app/products', p.id, 'pricing']">{{ 'products.edit.configure_pricing' | translate }}</a>
        </div>

        <section class="form-card">
          <h3>{{ 'products.edit.identity_title' | translate }}</h3>
          <div class="form-grid">
            <app-smp-field
              [label]="'products.edit.sku_label' | translate"
              [required]="true"
              [error]="fieldErrors()['sku'] || null"
              [errorId]="'edit-sku-error'">
              <input
                name="sku"
                [ngModel]="form.sku"
                (ngModelChange)="form.sku = $event; onFieldTouched('sku')"
                [attr.aria-invalid]="!!fieldErrors()['sku']"
                [attr.aria-describedby]="fieldErrors()['sku'] ? 'edit-sku-error' : null" />
            </app-smp-field>

            <app-smp-field
              [label]="'products.edit.name_label' | translate"
              [required]="true"
              [error]="fieldErrors()['name'] || null"
              [errorId]="'edit-name-error'">
              <input
                name="name"
                [ngModel]="form.name"
                (ngModelChange)="form.name = $event; onFieldTouched('name')"
                [attr.aria-invalid]="!!fieldErrors()['name']"
                [attr.aria-describedby]="fieldErrors()['name'] ? 'edit-name-error' : null" />
            </app-smp-field>

            <app-smp-field
              [label]="'products.edit.category_label' | translate"
              [required]="true"
              [error]="fieldErrors()['categoryId'] || null"
              [errorId]="'edit-category-error'">
              <select
                name="categoryId"
                [ngModel]="form.categoryId"
                (ngModelChange)="form.categoryId = $event; onFieldTouched('categoryId')"
                [attr.aria-invalid]="!!fieldErrors()['categoryId']"
                [attr.aria-describedby]="fieldErrors()['categoryId'] ? 'edit-category-error' : null">
                <option value="" disabled>{{ 'products.edit.category_choose' | translate }}</option>
                <option *ngFor="let cat of categories(); trackBy: trackByIndex" [value]="cat.id">{{ cat.name }}</option>
              </select>
            </app-smp-field>

            <app-smp-field
              [label]="'products.edit.barcode_label' | translate">
              <input
                name="barcode"
                [ngModel]="form.barcode"
                (ngModelChange)="form.barcode = $event" />
            </app-smp-field>

            <app-smp-field
              [label]="'products.edit.brand_label' | translate">
              <input
                name="brand"
                [ngModel]="form.brand"
                (ngModelChange)="form.brand = $event" />
            </app-smp-field>

            <app-smp-field
              [label]="'products.edit.description_label' | translate"
              [hint]="'products.edit.description_hint' | translate">
              <textarea
                name="description"
                [ngModel]="form.description"
                (ngModelChange)="form.description = $event"
                rows="3"></textarea>
            </app-smp-field>

            <div class="tax-readonly" *ngIf="p.taxCode">
              <label class="smp-label">{{ 'products.edit.tax_code_label' | translate }}</label>
              <div class="tax-readonly-value">
                <span class="tax-badge">{{ p.taxCode }}</span>
                <span class="tax-name" *ngIf="p.taxName">{{ p.taxName }}</span>
                <span class="tax-locked">🔒 {{ 'products.edit.tax_locked' | translate }}</span>
              </div>
            </div>
            <div class="tax-readonly" *ngIf="!p.taxCode">
              <label class="smp-label">{{ 'products.edit.tax_code_label' | translate }}</label>
              <div class="tax-readonly-value">
                <span class="tax-badge tax-none">{{ 'products.edit.tax_code_none' | translate }}</span>
              </div>
            </div>
          </div>
        </section>

        <app-form-actions
          [cancelLabel]="'common.cancel' | translate"
          [submitLabel]="'common.save' | translate"
          [disabled]="!isFormValid() || !canResubmitPricing(p)"
          [loading]="saving()"
          (cancel)="onCancel()">
        </app-form-actions>
      </form>

      <div class="edit-media">
        <app-product-image-manager
          [product]="p"
          [canEdit]="isAdmin()"
        />
      </div>
    </ng-container>
  `,
  styles: [`
    .edit-form { max-width:920px; display:grid; gap:18px }
    .edit-media { max-width:920px; margin-top:18px }
    .pricing-integrity-warning { display:grid; gap:8px; padding:14px 16px; border:1px solid var(--smp-warning-border); border-radius:var(--smp-radius-md); background:var(--smp-warning-soft); color:var(--smp-text); }
    .pricing-integrity-warning a { color:var(--smp-primary); font-weight:750; text-decoration:underline; }
    .form-card { background:var(--smp-surface); border:1px solid var(--smp-border-soft); border-radius:12px; padding:var(--smp-space-4) var(--smp-space-5) }
    .form-card h3 { font-size:var(--smp-text-md); font-weight:800; margin:0 0 var(--smp-space-3) 0; color:var(--smp-primary) }
    .form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px }
    @media(max-width:760px){.form-grid{grid-template-columns:1fr}}
    .tax-readonly { grid-column: 1 / -1; padding: 12px 14px; border: 1px solid var(--smp-border-soft); border-radius: var(--smp-radius-lg); background: var(--smp-surface-soft); }
    .smp-label { display: block; color: var(--smp-muted); font-weight: 850; font-size: .82rem; margin-bottom: 6px; }
    .tax-readonly-value { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .tax-badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-weight: 700; font-size: .82rem; background: var(--smp-primary-soft); color: var(--smp-primary); letter-spacing: .03em; }
    .tax-badge.tax-none { background: var(--smp-surface); color: var(--smp-muted); border: 1px dashed var(--smp-border); }
    .tax-name { font-weight: 600; color: var(--smp-text); }
    .tax-locked { margin-inline-start: auto; font-size: .78rem; color: var(--smp-muted); font-weight: 500; }
  `],
})
export class ProductEditPage implements OnInit {
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(ProductDetailStore);
  private readonly toast = inject(ToastService);
  private readonly session = inject(AuthSessionService);

  readonly trackByIndex = (i: number) => i;

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly loading = computed(() => this.store.loading());
  readonly error = computed(() => this.store.error());
  readonly product = computed(() => this.store.product());
  readonly categories = computed(() => this.store.categories());
  readonly saving = signal(false);

  readonly touchedFields = signal(new Set<string>());
  readonly backendError = signal<CanonicalFormError | null>(null);

  readonly globalErrors = computed(() => {
    const errors: string[] = [];
    const be = this.backendError();
    if (be && !be.field) {
      errors.push(this.translate.instant(be.messageKey));
    }
    return errors;
  });

  readonly fieldErrors = computed(() => {
    const errors: Record<string, string> = {};
    const touched = this.touchedFields();
    const form = this.form;

    if (touched.has('sku')) {
      const skuErrors = validateAll(form.sku, [required, skuFormat]);
      if (skuErrors.length > 0) {
        errors['sku'] = this.translate.instant(skuErrors[0].messageKey);
      }
    }
    if (touched.has('name')) {
      const nameErrors = validateAll(form.name, [required]);
      if (nameErrors.length > 0) {
        errors['name'] = this.translate.instant(nameErrors[0].messageKey);
      }
    }
    if (touched.has('categoryId')) {
      const catErrors = validateAll(form.categoryId, [required]);
      if (catErrors.length > 0) {
        errors['categoryId'] = this.translate.instant(catErrors[0].messageKey);
      }
    }

    const be = this.backendError();
    if (be?.field) {
      errors[be.field] = this.translate.instant(be.messageKey);
    }

    return errors;
  });

  get productId(): string {
    return this.route.snapshot.paramMap.get('productId') ?? '';
  }

  form = {
    sku: '',
    name: '',
    categoryId: '',
    barcode: '',
    brand: '',
    description: '',
  };

  ngOnInit(): void {
    if (!this.productId) return;
    this.store.loadCategories();
    this.store.loadProduct(this.productId);
    this.store.loadProductMovements(this.productId);
    const p = this.product();
    if (p) this.populateForm(p);
  }

  private populateForm(p: ProductSummary): void {
    const brand = p.attributs?.['brand'] ?? p.attributs?.['marque'];
    this.form = {
      sku: p.reference ?? p.sku ?? '',
      name: p.designation ?? '',
      categoryId: p.categoryId ?? '',
      barcode: p.barcode ?? '',
      brand: typeof brand === 'string' ? brand : '',
      description: p.description ?? '',
    };
  }

  onFieldTouched(field: string): void {
    this.touchedFields.update((fields) => {
      const next = new Set(fields);
      next.add(field);
      return next;
    });
  }

  isFormValid(): boolean {
    const f = this.form;
    return !!f.sku.trim() && !!f.name.trim() && !!f.categoryId.trim();
  }

  canResubmitPricing(product: ProductSummary): boolean {
    const purchasePrice = this.purchasePriceForResubmit(product);
    const currency = product.pricing?.currency;
    return purchasePrice != null && product.salePrice != null && !!currency && !!getCurrency(currency);
  }

  private purchasePriceForResubmit(product: ProductSummary): number | null {
    if (product.purchasePrice === null || product.pricing?.purchaseTtc === null) return null;
    const value = product.purchasePrice ?? product.pricing?.purchaseTtc ?? product.pricing?.purchaseHt;
    return value == null ? null : Number(value);
  }

  onCancel(): void {
    void this.router.navigate(['/app/products', this.productId]);
  }

  retry(): void {
    if (this.productId) {
      this.store.loadProduct(this.productId);
      this.store.loadProductMovements(this.productId);
    }
  }

  save(): void {
    this.touchedFields.set(new Set(['sku', 'name', 'categoryId']));
    this.backendError.set(null);

    if (!this.isFormValid()) return;

    const p = this.product();
    if (!p || !this.canResubmitPricing(p)) return;
    const purchasePrice = this.purchasePriceForResubmit(p);
    const currency = p.pricing?.currency;
    if (purchasePrice == null || p.salePrice == null || !currency) return;
    const request: ProductCreateRequest = {
      sku: this.form.sku.trim(),
      nom: this.form.name.trim(),
      categorieId: this.form.categoryId.trim(),
      description: this.form.description?.trim() || undefined,
      codeBarres: this.form.barcode?.trim() || undefined,
      attributs: {
        ...(p?.attributs ?? {}),
        brand: this.form.brand?.trim() || undefined,
      },
      prix: {
        prixAchat: Number(purchasePrice),
        prixVente: p.salePrice,
        tvaApplicable: p?.pricing?.tax?.vatEnabled ?? true,
        tauxTva: Number(p?.pricing?.tax?.vatRate ?? 0) / 100,
        tvaInclusePrixAchat: p?.pricing?.tax?.purchaseVatIncluded ?? false,
        devise: currency,
      },
    };

    this.saving.set(true);
    this.store.update(this.productId, request).pipe(
      catchError((err) => {
        const backendError = mapBackendError(err, 'products.edit.update_rejected');
        this.backendError.set(backendError.field ? backendError : null);
        if (!backendError.field) {
          this.toast.error(this.translate.instant(backendError.messageKey));
        }
        return of(null);
      }),
      finalize(() => this.saving.set(false)),
    ).subscribe((updated) => {
      if (!updated) return;
      this.toast.success(this.translate.instant('products.edit.update_success'));
      void this.router.navigate(['/app/products', this.productId]);
    });
  }
}
