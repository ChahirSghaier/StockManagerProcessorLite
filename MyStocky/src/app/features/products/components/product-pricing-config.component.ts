import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { CompanyService } from '../../../core/services/company.service';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { ProductPricingMapper } from '../data/product-pricing.mapper';
import { ProductMoneyV2Basis, ProductMoneyV2Price, ProductPricingConfig, ProductSummary, PRODUCT_MONEY_V2_CURRENCY_SCALES } from '../models/product.model';
import { ProductRepository } from '../data/product.repository';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { PriceDisplayComponent } from '../../../shared/ui/price-display.component';
import { AppFormActionsComponent } from '../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../shared/ui/app-validation-summary.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { CanonicalFormError } from '../../../shared/forms/form-error.mapper';

@Component({
  selector: 'app-product-pricing-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, SmpFieldComponent, PriceDisplayComponent, AppFormActionsComponent, AppValidationSummaryComponent, ConfirmModalComponent],
  template: `
    <section class="smp-card block">
      <div class="head">
        <div>
          <span class="smp-pill">{{ 'products.pricing_config.eyebrow' | translate }}</span>
          <h3>{{ 'products.pricing_config.title' | translate }}</h3>
          <p>{{ 'products.pricing_config.desc' | translate }}</p>
        </div>
        <button *ngIf="canConfigure && !editing()" type="button" class="smp-action-secondary" (click)="toggleEdit()">
          {{ 'products.pricing_config.pricing_v2_edit' | translate }}
        </button>
        <button *ngIf="editing()" type="button" class="smp-action-secondary" [disabled]="saving()" (click)="closeEditor()">
          {{ 'products.pricing_config.edit_close' | translate }}
        </button>
        <div class="margin-badge" [class.margin-unavailable]="!hasConfiguredMargin()">
          <ng-container *ngIf="hasConfiguredMargin(); else unavailableMargin">
            <span class="margin-value">{{ formatProductMoney(marginHT()) }}</span>
            <strong class="margin-percent">{{ marginPercent() | number: '1.0-1' }}%</strong>
          </ng-container>
          <ng-template #unavailableMargin>
            <span class="margin-value">{{ 'products.pricing_config.margin_unavailable' | translate }}</span>
            <strong class="margin-percent">—</strong>
          </ng-template>
        </div>
      </div>

      <div class="price-grid">
        <div class="price-card">
          <span>{{ 'products.detail.purchase_price' | translate }}</span>
          <app-price-display class="price-value" [value]="viewModel().purchaseAmount" [currency]="viewModel().currency" [showTaxBasis]="true" />
        </div>
        <div class="price-card sale-price-card" [class.unconfigured]="!hasSalePriceConfigured()">
          <span>{{ 'products.detail.sale_price' | translate }}</span>
          <app-price-display class="price-value" [value]="viewModel().saleAmount" [currency]="viewModel().currency" [showTaxBasis]="true" />
        </div>
        <div class="price-card tax-card">
          <span>{{ 'products.pricing_config.vat_label' | translate }}</span>
          <strong class="price-value">{{ pricing().tax?.vatEnabled ? (pricing().tax?.vatRate ?? 0) + '%' : ('products.pricing_config.no_vat' | translate) }}</strong>
        </div>
      </div>

      <div class="live-margin-row" *ngIf="editing()">
        <span>{{ 'products.pricing_config.live_margin' | translate }}</span>
        <strong *ngIf="formMarginHT() != null; else marginUnavailable">{{ formatProductMoney(formMarginHT()) }} ({{ formMarginPercent() | number: '1.0-1' }}%)</strong>
        <ng-template #marginUnavailable><strong>—</strong></ng-template>
      </div>

      <footer>
        <p>{{ 'products.pricing_config.footer_desc' | translate }}</p>
      </footer>
      <p class="write-blocked" *ngIf="canConfigure">{{ 'products.pricing_config.pricing_v2_write_info' | translate }}</p>

      <form class="pricing-form" *ngIf="editing() && product" (ngSubmit)="savePricing()">
        <app-validation-summary [errors]="globalErrors()" />

        <section class="price-entry-section" aria-labelledby="pricing-purchase-heading">
          <div class="price-section-heading">
            <h4 id="pricing-purchase-heading">{{ 'products.pricing_config.section_purchase' | translate }}</h4>
            <span class="basis-badge">{{ 'products.pricing_config.basis_ht' | translate }}</span>
          </div>
          <app-smp-field
            [label]="'products.pricing_config.pricing_v2_purchase_ht' | translate"
            [required]="true"
            [error]="fieldErrors()['purchaseAmount'] || null"
            [errorId]="'pricing-purchase-error'">
            <div class="input-with-hint">
              <input type="text" inputmode="decimal" autocomplete="off" name="purchaseReferenceHt"
                [ngModel]="form.purchaseAmount"
                (ngModelChange)="form.purchaseAmount = $event; onFieldTouched('purchaseAmount')"
                [disabled]="saving()"
                aria-required="true"
                [attr.aria-invalid]="!!fieldErrors()['purchaseAmount']"
                [attr.aria-describedby]="fieldErrors()['purchaseAmount'] ? 'pricing-purchase-error' : null" />
              <input type="text" inputmode="text" maxlength="3" autocomplete="off"
                [attr.aria-label]="'products.pricing_config.pricing_v2_purchase_currency' | translate"
                aria-required="true"
                name="purchaseCurrency" [ngModel]="form.purchaseCurrency" [disabled]="saving()"
                (ngModelChange)="form.purchaseCurrency = $event.toUpperCase(); onFieldTouched('purchaseAmount')" />
            </div>
          </app-smp-field>
        </section>

        <section class="price-entry-section" aria-labelledby="pricing-sale-heading">
          <div class="price-section-heading">
            <h4 id="pricing-sale-heading">{{ 'products.pricing_config.section_sale' | translate }}</h4>
            <span class="basis-badge">{{ 'products.pricing_config.basis_ttc' | translate }}</span>
          </div>
          <app-smp-field
            [label]="'products.pricing_config.pricing_v2_sale_ttc' | translate"
            [required]="true"
            [error]="fieldErrors()['saleAmount'] || null"
            [errorId]="'pricing-sale-error'">
            <div class="input-with-hint">
              <input type="text" inputmode="decimal" autocomplete="off" name="saleReferenceTtc"
                [ngModel]="form.saleAmount"
                (ngModelChange)="form.saleAmount = $event; onFieldTouched('saleAmount')"
                [disabled]="saving()"
                aria-required="true"
                [attr.aria-invalid]="!!fieldErrors()['saleAmount']"
                [attr.aria-describedby]="fieldErrors()['saleAmount'] ? 'pricing-sale-error' : null" />
              <input type="text" inputmode="text" maxlength="3" autocomplete="off"
                [attr.aria-label]="'products.pricing_config.pricing_v2_sale_currency' | translate"
                aria-required="true"
                name="saleCurrency" [ngModel]="form.saleCurrency" [disabled]="saving()"
                (ngModelChange)="form.saleCurrency = $event.toUpperCase(); onFieldTouched('saleAmount')" />
              <small class="sale-missing-hint" *ngIf="!hasSalePriceConfigured()">{{ 'products.pricing_config.sale_price_missing_editor_hint' | translate }}</small>
            </div>
          </app-smp-field>
        </section>

        <section class="entry-summary" aria-live="polite" aria-labelledby="pricing-summary-heading">
          <h4 id="pricing-summary-heading">{{ 'products.pricing_config.summary_title' | translate }}</h4>
          <div class="summary-row">
            <span>{{ 'products.pricing_config.pricing_v2_purchase_ht' | translate }}</span>
            <strong>{{ enteredAmount(form.purchaseAmount, form.purchaseCurrency) }}</strong>
          </div>
          <div class="summary-row">
            <span>{{ 'products.pricing_config.pricing_v2_sale_ttc' | translate }}</span>
            <strong>{{ enteredAmount(form.saleAmount, form.saleCurrency) }}</strong>
          </div>
        </section>

        <div class="tax-readonly">
          <span class="tax-label">{{ 'products.pricing_config.tax_identity' | translate }}</span>
          <div class="tax-info" *ngIf="resolvedTaxCode()">
            <span class="tax-badge">{{ resolvedTaxCode() }}</span>
            <span class="tax-name">{{ resolvedTaxName() }}</span>
            <span class="tax-rate">{{ resolvedTaxRateDisplay() }}</span>
          </div>
          <div class="tax-info" *ngIf="!resolvedTaxCode()">
            <span class="tax-badge tax-none">{{ 'products.pricing_config.tax_not_set' | translate }}</span>
          </div>
          <span class="tax-lock" *ngIf="resolvedTaxCode()">🔒 {{ 'products.pricing_config.tax_locked' | translate }}</span>
        </div>

        <app-form-actions
          [cancelLabel]="'products.pricing_config.edit_close' | translate"
          [submitLabel]="'products.pricing_config.save_pricing' | translate"
          [disabled]="!canSave()"
          [loading]="saving()"
          (cancel)="closeEditor()">
        </app-form-actions>
      </form>
    </section>

    <app-confirm-modal
      [isOpen]="discardConfirmOpen()"
      tone="warning"
      [title]="'products.pricing_config.edit_close' | translate"
      [message]="'products.pricing_config.discard_changes_confirm' | translate"
      [confirmLabel]="'common.confirm' | translate"
      [cancelLabel]="'common.cancel' | translate"
      (confirm)="confirmDiscard()"
      (cancel)="discardConfirmOpen.set(false)"
    />
  `,
  styles: [`
    .block { min-height:100%; padding:var(--smp-space-5); display:grid; gap:var(--smp-space-4); }
    .head { display:flex; justify-content:space-between; gap:var(--smp-space-4); align-items:flex-start; }
    h3 { margin:8px 0 4px; font-size:1.125rem; }
    .head p, footer p { margin:0; color:var(--smp-muted); line-height:1.5; font-size:.875rem; }
    .margin-badge { min-width:120px; display:flex; flex-direction:column; align-items:flex-end; gap:3px; padding:10px 12px; border:1px solid var(--smp-border); border-radius:var(--smp-radius-md); background:var(--smp-surface-soft); }
    .margin-value { font-size:.8rem; color:var(--smp-muted); font-weight:700; }
    .margin-percent { color:var(--smp-success); font-size:1.2rem; }
    .margin-unavailable .margin-percent { color:var(--smp-muted); }
    .price-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--smp-space-3); }
    .price-card { min-width:0; min-height:118px; background:var(--smp-surface-soft); border:1px solid var(--smp-border); border-radius:var(--smp-radius-md); padding:var(--smp-space-4); display:flex; flex-direction:column; align-items:flex-start; justify-content:center; gap:6px; }
    .price-card.sale-price-card { border-inline-start:3px solid var(--smp-primary); }
    .price-card.sale-price-card.unconfigured { border-style:dashed; }
    .price-card > span { color:var(--smp-muted); font-size:.8rem; font-weight:800; }
    .price-value { color:var(--smp-text); font-size:1.15rem; line-height:1.3; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
    .price-missing { color:var(--smp-muted); }
    .ht-hint { color:var(--smp-muted); font-size:.75rem; font-weight:400; }
    .price-state { font-size:.75rem; font-weight:650; }
    .configured-state { color:var(--smp-success); }
    .missing-state { color:var(--smp-warning-text, var(--smp-muted)); }
    footer { display:flex; justify-content:space-between; align-items:center; gap:var(--smp-space-4); }
    footer button { flex:0 0 auto; }
    button:disabled { opacity:.55; cursor:not-allowed; }
    .live-margin-row { display:flex; justify-content:space-between; align-items:center; gap:var(--smp-space-3); padding:10px 12px; border:1px dashed var(--smp-border); background:var(--smp-surface-soft); border-radius:var(--smp-radius-md); font-size:.85rem; }
    .live-margin-row span { color:var(--smp-muted); }
    .live-margin-row strong { color:var(--smp-success); font-variant-numeric:tabular-nums; }
    .pricing-form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--smp-space-4); border-top:1px solid var(--smp-border); padding-top:var(--smp-space-4); }
    .price-entry-section { display:grid; align-content:start; gap:var(--smp-space-3); min-width:0; padding:var(--smp-space-4); border:1px solid var(--smp-border); border-radius:var(--smp-radius-md); background:var(--smp-surface); }
    .price-section-heading { display:flex; justify-content:space-between; align-items:center; gap:var(--smp-space-2); }
    .price-section-heading h4, .entry-summary h4 { margin:0; color:var(--smp-text); font-size:.95rem; }
    .basis-badge { flex:0 0 auto; padding:4px 9px; border-radius:999px; background:var(--smp-primary-soft); color:var(--smp-primary); font-size:.72rem; font-weight:800; }
    .input-with-hint { display:grid; gap:6px; }
    .sale-missing-hint { color:var(--smp-muted); font-size:.78rem; line-height:1.45; }
    .entry-summary { display:grid; gap:var(--smp-space-2); grid-column:1/-1; padding:var(--smp-space-4); border-inline-start:3px solid var(--smp-primary); border-radius:var(--smp-radius-sm); background:var(--smp-surface-soft); }
    .summary-row { display:flex; justify-content:space-between; align-items:baseline; gap:var(--smp-space-3); padding-top:var(--smp-space-2); border-top:1px solid var(--smp-border); }
    .summary-row span { color:var(--smp-muted); font-size:.82rem; }
    .summary-row strong { color:var(--smp-text); font-variant-numeric:tabular-nums; overflow-wrap:anywhere; text-align:end; }
    .tax-readonly { display:grid; gap:8px; padding:12px 14px; border:1px solid var(--smp-border-soft); border-radius:var(--smp-radius-md); background:var(--smp-surface-soft); grid-column:1/-1; }
    .tax-label { color:var(--smp-muted); font-size:.8rem; font-weight:800; }
    .tax-info { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
    .tax-badge { display:inline-block; padding:4px 12px; border-radius:var(--smp-radius-sm); font-weight:700; font-size:.82rem; background:var(--smp-primary-soft); color:var(--smp-primary); }
    .tax-badge.tax-none { background:var(--smp-surface); color:var(--smp-muted); border:1px dashed var(--smp-border); }
    .tax-name { font-weight:600; color:var(--smp-text); }
    .tax-rate { color:var(--smp-muted); font-weight:500; font-size:.82rem; }
    .tax-lock { font-size:.78rem; color:var(--smp-muted); font-weight:500; }
    .pricing-form app-validation-summary, .pricing-form app-form-actions { grid-column:1/-1; }
    :host-context(html[dir="rtl"]) .summary-row { text-align:start; }
    @media(max-width:760px) {
      .block { padding:var(--smp-space-4); }
      .price-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
      .tax-card { grid-column:1/-1; min-height:84px; }
    }
    @media(max-width:520px) {
      .head { flex-direction:column; }
      .margin-badge { width:100%; min-width:0; align-items:flex-start; }
      .price-grid { grid-template-columns:1fr; }
      .tax-card { grid-column:auto; }
      .pricing-form { grid-template-columns:1fr; }
      .entry-summary, .tax-readonly, .pricing-form app-form-actions { grid-column:auto; }
      footer { flex-direction:column; align-items:stretch; }
      footer button { width:100%; }
    }
  `],
})
export class ProductPricingConfigComponent implements OnChanges {
  private readonly translate = inject(TranslateService);
  readonly currencySvc = inject(CurrencyService);
  private readonly company = inject(CompanyService);
  private readonly mapper = inject(ProductPricingMapper);
  private readonly products = inject(ProductRepository);

  readonly trackByIndex = (i: number) => i;

  @Input() product: ProductSummary | null = null;
  @Input() canConfigure = false;
  @Input() autoEdit = false;
  @Output() readonly pricingSaved = new EventEmitter<ProductSummary>();

  readonly editing = signal(false);
  readonly saving = signal(false);
  readonly discardConfirmOpen = signal(false);
  readonly error = signal<string | null>(null);
  readonly touchedFields = signal(new Set<string>());
  readonly backendError = signal<CanonicalFormError | null>(null);

  readonly resolvedTaxCode = computed(() => this.product?.taxCode ?? null);
  readonly resolvedTaxName = computed(() => this.product?.taxName ?? null);
  readonly resolvedTaxRate = computed(() => {
    const tax = this.product?.pricing?.tax;
    if (tax?.vatEnabled === false) return 0;
    return tax?.vatRate != null ? tax.vatRate : null;
  });
  readonly resolvedTaxRateDisplay = computed(() => {
    const rate = this.resolvedTaxRate();
    if (rate == null) return '';
    const pct = rate <= 1 ? rate * 100 : rate;
    return `${pct.toFixed(pct % 1 === 0 ? 0 : 2)}%`;
  });

  readonly globalErrors = computed(() => {
    const errors: string[] = [];
    const be = this.backendError();
    if (be && !be.field) {
      errors.push(this.translate.instant(be.messageKey));
    }
    const bizError = this.error();
    if (bizError) {
      errors.push(bizError);
    }
    return errors;
  });

  readonly fieldErrors = computed(() => {
    const errors: Record<string, string> = {};
    const touched = this.touchedFields();
    const form = this.form;

    if (touched.has('purchaseAmount')) {
      if (!this.isValidAmountInput(form.purchaseAmount, form.purchaseCurrency, 'HT')) {
        errors['purchaseAmount'] = this.translate.instant('products.pricing_config.pricing_v2_invalid_amount');
      }
    }
    if (touched.has('saleAmount')) {
      if (!this.isValidAmountInput(form.saleAmount, form.saleCurrency, 'TTC')) {
        errors['saleAmount'] = this.translate.instant('products.pricing_config.pricing_v2_invalid_amount');
      }
    }

    const be = this.backendError();
    if (be?.field) {
      errors[be.field] = this.translate.instant(be.messageKey);
    }

    return errors;
  });

  form = {
    purchaseAmount: null as string | null,
    purchaseCurrency: '',
    saleAmount: null as string | null,
    saleCurrency: '',
  };

  private get rateDecimal(): number {
    return this.company.vatRateDecimal;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['product']) {
      this.resetForm();
      this.editing.set(Boolean(this.autoEdit && this.canConfigure && this.product));
    }
  }

  viewModel() {
    return this.mapper.toViewModel(this.product, this.rateDecimal);
  }

  pricing(): ProductPricingConfig {
    return this.product?.pricing ?? {
      purchaseTtc: null,
      saleTtc: null,
      marginRate: 0,
      tax: { vatEnabled: true, vatRate: this.company.vatRate },
    };
  }

  hasPurchasePriceConfigured(): boolean {
    const amount = this.viewModel().purchaseAmount;
    return amount != null && amount.state !== 'ABSENT' && amount.value != null;
  }

  purchasePriceTtc(): number | null {
    if (this.product?.pricingSchemaVersion === 2) return null;
    const configured = this.pricing().purchaseTtc;
    if (configured === null) return null;
    return configured == null ? null : Number(configured);
  }

  hasSalePriceConfigured(): boolean {
    const amount = this.viewModel().saleAmount;
    return amount != null && amount.state !== 'ABSENT' && amount.value != null;
  }

  salePriceTtc(): number | null {
    if (this.product?.pricingSchemaVersion === 2) return null;
    const configured = this.pricing().saleTtc;
    if (configured === null) return null;
    return configured == null ? null : Number(configured);
  }

  hasConfiguredMargin(): boolean {
    if (this.product?.pricingSchemaVersion === 2) return false;
    const viewModel = this.viewModel();
    return viewModel.salePriceHT != null && viewModel.purchasePriceHT != null;
  }

  marginHT(): MoneyDecimal {
    const vm = this.viewModel();
    if (vm.salePriceHT == null || vm.purchasePriceHT == null) return MoneyDecimal.ZERO;
    return MoneyDecimal.fromString(String(vm.salePriceHT))
      .subtract(MoneyDecimal.fromString(String(vm.purchasePriceHT)));
  }

  formatProductMoney(value: number | MoneyDecimal | null | undefined): string {
    return this.currencySvc.formatInCurrency(value, this.product?.pricing?.currency ?? null);
  }

  marginPercent(): number {
    const vm = this.viewModel();
    if (vm.salePriceHT == null || vm.purchasePriceHT == null) return 0;
    if (vm.purchasePriceHT <= 0) return 0;
    return ((vm.salePriceHT - vm.purchasePriceHT) / vm.purchasePriceHT) * 100;
  }

  formMarginHT(): number | null {
    return null;
  }

  formMarginPercent(): number | null {
    return null;
  }

  formPurchaseHT(): number | null {
    return null;
  }

  formSaleHT(): number | null {
    return null;
  }

  onFieldTouched(field: string): void {
    this.touchedFields.update((fields) => {
      const next = new Set(fields);
      next.add(field);
      return next;
    });
  }

  isFormValid(): boolean {
    return this.isValidAmountInput(this.form.purchaseAmount, this.form.purchaseCurrency, 'HT')
      && this.isValidAmountInput(this.form.saleAmount, this.form.saleCurrency, 'TTC');
  }

  hasUnsavedChanges(): boolean {
    const purchase = this.product?.moneyV2Pricing?.purchaseReferenceHt ?? null;
    const sale = this.product?.moneyV2Pricing?.saleReferenceTtc ?? null;
    return !this.matchesReference(this.form.purchaseAmount, this.form.purchaseCurrency, purchase)
      || !this.matchesReference(this.form.saleAmount, this.form.saleCurrency, sale);
  }

  canSave(): boolean {
    return this.isFormValid() && this.hasUnsavedChanges() && !this.saving();
  }

  toggleEdit(): void {
    if (!this.canConfigure) return;
    if (this.editing()) {
      this.closeEditor();
      return;
    }
    this.editing.set(true);
    this.error.set(null);
    this.backendError.set(null);
    this.touchedFields.set(new Set());
    this.resetForm();
  }

  closeEditor(): void {
    if (this.saving()) return;
    if (this.hasUnsavedChanges()) {
      this.discardConfirmOpen.set(true);
      return;
    }
    this.resetForm();
    this.editing.set(false);
  }

  confirmDiscard(): void {
    this.discardConfirmOpen.set(false);
    this.resetForm();
    this.editing.set(false);
  }

  enteredAmount(amount: string | null, currency: string): string {
    const value = amount?.trim();
    const code = currency.trim().toUpperCase();
    if (!value) return this.translate.instant('products.pricing_config.summary_missing');
    return code ? `${value} ${code}` : value;
  }

  resetForm(): void {
    const purchase = this.product?.moneyV2Pricing?.purchaseReferenceHt ?? null;
    const sale = this.product?.moneyV2Pricing?.saleReferenceTtc ?? null;
    this.form = {
      purchaseAmount: purchase == null ? null : this.minorUnitsToAmount(purchase.amountMinor, purchase.currencyScale),
      purchaseCurrency: purchase?.currencyCode ?? '',
      saleAmount: sale == null ? null : this.minorUnitsToAmount(sale.amountMinor, sale.currencyScale),
      saleCurrency: sale?.currencyCode ?? '',
    };
    this.error.set(null);
    this.backendError.set(null);
    this.touchedFields.set(new Set());
  }

  savePricing(): void {
    if (this.saving()) return;
    if (!this.product || !this.canConfigure || !this.isFormValid()) {
      this.onFieldTouched('purchaseAmount');
      this.onFieldTouched('saleAmount');
      this.error.set(this.translate.instant('products.pricing_config.pricing_v2_invalid_form'));
      return;
    }
    if (!this.hasUnsavedChanges()) return;
    const request = {
      purchaseReferenceHt: this.toMoneyV2Price(this.form.purchaseAmount!, this.form.purchaseCurrency, 'HT'),
      saleReferenceTtc: this.toMoneyV2Price(this.form.saleAmount!, this.form.saleCurrency, 'TTC'),
    };
    this.saving.set(true);
    this.error.set(null);
    this.backendError.set(null);
    this.products.replacePricingV2(this.product.id, request)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (response) => {
          const updated = this.products.applyPricingV2(this.product!, response);
          this.product = updated;
          this.pricingSaved.emit(updated);
          this.editing.set(false);
        },
        error: () => this.error.set(this.translate.instant('products.pricing_config.pricing_v2_save_error')),
      });
  }

  private isValidAmountInput(value: string | null, currency: string, basis: ProductMoneyV2Basis): boolean {
    if (!value?.trim()) return false;
    const normalizedCurrency = currency.trim().toUpperCase();
    const scale = PRODUCT_MONEY_V2_CURRENCY_SCALES[normalizedCurrency];
    if (scale == null) return false;
    try {
      const amount = MoneyDecimal.fromString(value, scale);
      if (amount.isNegative()) return false;
      this.toMoneyV2Price(value, normalizedCurrency, basis);
      return true;
    } catch {
      return false;
    }
  }

  private toMoneyV2Price(value: string, currency: string, basis: ProductMoneyV2Basis): ProductMoneyV2Price {
    const currencyCode = currency.trim().toUpperCase();
    const currencyScale = PRODUCT_MONEY_V2_CURRENCY_SCALES[currencyCode];
    if (currencyScale == null || !/^[A-Z]{3}$/.test(currencyCode)) {
      throw new Error('Unsupported Money v2 currency');
    }
    const amount = MoneyDecimal.fromString(value, currencyScale);
    if (amount.isNegative()) throw new Error('Money v2 reference prices cannot be negative');
    const minor = amount.unscaled * (10n ** BigInt(currencyScale - amount.scale));
    if (minor > 9223372036854775807n) throw new Error('Money v2 amount exceeds signed int64 range');
    return {
      amountMinor: minor.toString(),
      currencyCode,
      currencyScale,
      priceBasis: basis,
      scalePolicyVersion: 'money-scale-v1',
    };
  }

  private minorUnitsToAmount(amountMinor: string, scale: number): string {
    const minor = BigInt(amountMinor);
    const digits = minor.toString().padStart(scale + 1, '0');
    if (scale === 0) return digits;
    const separator = digits.length - scale;
    return `${digits.slice(0, separator)}.${digits.slice(separator)}`;
  }

  private matchesReference(amount: string | null, currency: string, reference: ProductMoneyV2Price | null): boolean {
    const value = amount?.trim() ?? '';
    const code = currency.trim().toUpperCase();
    if (reference == null) return !value && !code;
    if (!value || !code) return false;
    try {
      const candidate = this.toMoneyV2Price(value, code, reference.priceBasis);
      return candidate.amountMinor === reference.amountMinor
        && candidate.currencyCode === reference.currencyCode
        && candidate.currencyScale === reference.currencyScale
        && candidate.priceBasis === reference.priceBasis
        && candidate.scalePolicyVersion === reference.scalePolicyVersion;
    } catch {
      return false;
    }
  }
}
