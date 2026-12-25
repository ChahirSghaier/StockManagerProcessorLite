import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceCreateRequest, InvoiceLineRequest } from '../models/invoice.model';
import { SupplierSummary } from '../models/supplier-summary.model';
import { InvoiceSupplierSelectorComponent } from '../components/invoice-supplier-selector/invoice-supplier-selector.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { AppFormActionsComponent } from '../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../shared/ui/app-validation-summary.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { ProductSelectorComponent } from '../../../shared/business-selectors/product-selector/product-selector.component';
import { UnitSelectorComponent } from '../../../shared/business-selectors/unit-selector/unit-selector.component';
import { ToastService } from '../../../core/services/toast.service';
import { focusFirstError } from '../../../shared/forms/focus-first-error';
import { mapBackendError, CanonicalFormError } from '../../../shared/forms/form-error.mapper';
import { ProductSummary, ProductUnitHierarchy, toUiUnit } from '../../products/models/product.model';
import { ProductRepository } from '../../products/data/product.repository';
import { of } from 'rxjs';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpMoneyPipe } from '../../../shared/pipes/smp-money.pipe';
import { MoneyDecimal } from '../../../core/utils/money-decimal';

@Component({
  selector: 'app-purchase-invoice-create-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, ReactiveFormsModule, RouterLink, TranslatePipe, SmpMoneyPipe,
    PageHeaderComponent, SmpFieldComponent, AppFormActionsComponent,
    AppValidationSummaryComponent, ErrorStateComponent,
    InvoiceSupplierSelectorComponent, ProductSelectorComponent, UnitSelectorComponent, SmpButtonComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'invoices.purchase.eyebrow' | translate"
      [title]="'invoices.purchase.title' | translate"
      [description]="'invoices.purchase.desc' | translate">
      <a class="smp-action-secondary" routerLink="/app/stock/receiving">
        {{ 'commercial.nav.purchases' | translate }}
      </a>
      <a class="smp-action-secondary" routerLink="/app/invoices">
        {{ 'common.back' | translate }}
      </a>
    </app-page-header>

    <app-error-state *ngIf="backendError() as be" [title]="'common.error' | translate" [description]="be.messageKey | translate" />

    <section class="create-form smp-card">
      <app-validation-summary [errors]="globalErrors()" />

      <form [formGroup]="form" (ngSubmit)="submit()">
        <nav class="wizard-progress" [attr.aria-label]="'common.progress' | translate">
          <p>{{ 'common.step_of' | translate: { current: currentStep() + 1, total: wizardSteps.length } }}</p>
          <ol class="wizard-steps">
            @for (step of wizardSteps; track step; let i = $index) {
              <li [class.active]="currentStep() === i" [class.completed]="currentStep() > i"
                [attr.aria-current]="currentStep() === i ? 'step' : null">
                <span class="wizard-marker">{{ i + 1 }}</span><span>{{ step | translate }}</span>
              </li>
            }
          </ol>
          <div class="wizard-meter" role="progressbar" [attr.aria-label]="'common.progress' | translate"
            [attr.aria-valuemin]="1" [attr.aria-valuemax]="wizardSteps.length" [attr.aria-valuenow]="currentStep() + 1"
            [attr.aria-valuetext]="'common.step_of' | translate: { current: currentStep() + 1, total: wizardSteps.length }">
            <span [style.width.%]="((currentStep() + 1) / wizardSteps.length) * 100"></span>
          </div>
        </nav>

        <section class="workflow-step" *ngIf="currentStep() === 0">
          <div class="step-heading">
            <span class="step-index">1</span>
            <div>
              <h2>{{ 'invoices.purchase.title' | translate }}</h2>
              <p>{{ 'invoices.purchase.desc' | translate }}</p>
            </div>
          </div>
          <div class="form-grid">
          <app-invoice-supplier-selector
            formControlName="fournisseurId"
            [required]="true"
            [error]="fieldError('fournisseurId')">
          </app-invoice-supplier-selector>

          <app-smp-field
            [label]="'invoices.purchase.date' | translate"
            [required]="true"
            [error]="fieldError('dateEmission')"
            [errorId]="dateErrorId">
            <input type="date" formControlName="dateEmission"
              [attr.aria-invalid]="fieldError('dateEmission') ? 'true' : null"
              [attr.aria-describedby]="fieldError('dateEmission') ? dateErrorId : null" />
          </app-smp-field>
          </div>
        </section>

        <section class="workflow-step" *ngIf="currentStep() === 1">
          <div class="step-heading">
            <span class="step-index">2</span>
            <h2>{{ 'invoices.purchase.lines_title' | translate }}</h2>
          </div>
        <div class="lines-section">
          <div class="line-row head">
            <span>{{ 'invoices.purchase.col_product' | translate }}</span>
            <span>{{ 'invoices.purchase.col_unit' | translate }}</span>
            <span>{{ 'invoices.purchase.col_qty' | translate }}</span>
            <span>{{ 'invoices.purchase.col_price' | translate }}</span>
            <span>{{ 'invoices.purchase.col_total' | translate }}</span>
            <span></span>
          </div>

          <div formArrayName="lignes">
            <div *ngFor="let line of getLignesArray().controls; let i = index; trackBy: trackByIndex"
                 [formGroupName]="i" class="line-row">
              <div class="line-cell product-cell">
                <app-product-selector
                  (productSelected)="onProductSelected(i, $event)">
                </app-product-selector>
              </div>
              <div class="line-cell unit-cell">
                <span class="mobile-field-label">{{ 'invoices.purchase.col_unit' | translate }}</span>
                <app-unit-selector
                  [product]="line.get('product')?.value"
                  [allowedUnits]="line.get('allowedUnits')?.value"
                  [selectedUnit]="line.get('unit')?.value"
                  [error]="line.get('unitLoadError')?.value ? ('invoices.purchase.units_unavailable' | translate) : null"
                  [errorId]="lineUnitErrorId(i)"
                  [disabled]="!!line.get('hierarchyLoading')?.value || !line.get('allowedUnits')?.value?.length"
                  [placeholder]="'invoices.purchase.unit_placeholder' | translate"
                  (selectedUnitChange)="onUnitSelected(i, $event)">
                </app-unit-selector>
                <small class="line-notice" *ngIf="line.get('productChanged')?.value" role="status">{{ 'invoices.purchase.product_changed_reset' | translate }}</small>
              </div>
              <div class="line-cell qty-cell" [class.has-error]="lineFieldError(i, 'quantite')">
                <span class="mobile-field-label">{{ 'invoices.purchase.col_qty' | translate }}</span>
                <input type="number" formControlName="quantite" min="1" step="1"
                  [attr.aria-label]="'invoices.purchase.col_qty' | translate"
                  [attr.aria-invalid]="lineFieldError(i, 'quantite') ? 'true' : null"
                  [attr.aria-describedby]="lineFieldError(i, 'quantite') ? lineFieldErrorId(i, 'quantite') : null" />
                <small class="line-error" *ngIf="lineFieldError(i, 'quantite') as error" role="alert"
                  [id]="lineFieldErrorId(i, 'quantite')">{{ error }}</small>
              </div>
              <div class="line-cell price-cell" [class.has-error]="lineFieldError(i, 'prixUnitaire')">
                <span class="mobile-field-label">{{ 'invoices.purchase.col_price' | translate }}</span>
                <input type="number" formControlName="prixUnitaire" min="0" step="0.001"
                  [placeholder]="'invoices.purchase.amount_unavailable' | translate"
                  (input)="onPriceInput(i, $event)"
                  [attr.aria-label]="'invoices.purchase.col_price' | translate"
                  [attr.aria-invalid]="lineFieldError(i, 'prixUnitaire') ? 'true' : null"
                  [attr.aria-describedby]="lineFieldError(i, 'prixUnitaire') ? lineFieldErrorId(i, 'prixUnitaire') : null" />
                <small class="line-error" *ngIf="lineFieldError(i, 'prixUnitaire') as error" role="alert"
                  [id]="lineFieldErrorId(i, 'prixUnitaire')">{{ error }}</small>
              </div>
              <div class="line-cell total-cell">
                <span class="mobile-field-label">{{ 'invoices.purchase.col_total' | translate }}</span>
                <ng-container *ngIf="lineTotal(i) as amount; else unavailableLineTotal">
                  {{ amount | smpMoney }}
                </ng-container>
                <ng-template #unavailableLineTotal>{{ 'invoices.purchase.amount_unavailable' | translate }}</ng-template>
              </div>
              <div class="line-cell action-cell">
                <button type="button" class="btn-remove" (click)="removeLine(i)"
                        [attr.aria-label]="'invoices.purchase.remove_line' | translate">
                  &times;
                </button>
              </div>
            </div>
          </div>

          <button smpButton variant="secondary" type="button" class="btn-add" (click)="addLine()">
            + {{ 'invoices.purchase.add_line' | translate }}
          </button>
        </div>

        <div class="totals-section">
          <div class="total-row">
            <span>{{ 'invoices.purchase.subtotal_ht' | translate }}</span>
            <span>
              <ng-container *ngIf="totalHT() as amount; else unavailableInvoiceTotal">
                {{ amount | smpMoney }}
              </ng-container>
              <ng-template #unavailableInvoiceTotal>{{ 'invoices.purchase.amount_unavailable' | translate }}</ng-template>
            </span>
          </div>
        </div>
        </section>

        <div class="wizard-navigation">
          <button smpButton variant="secondary" type="button" *ngIf="currentStep() === 0" (click)="onCancel()">
            {{ 'common.cancel' | translate }}
          </button>
          <button smpButton variant="secondary" type="button" *ngIf="currentStep() === 1" (click)="previousStep()">
            {{ 'common.back' | translate }}
          </button>
          <span class="wizard-navigation-spacer"></span>
          <button smpButton variant="primary" type="button" *ngIf="currentStep() === 0" (click)="nextStep()">
            {{ 'common.next' | translate }}
          </button>
          <app-form-actions *ngIf="currentStep() === 1"
            [cancelLabel]="'common.cancel' | translate"
            [submitLabel]="'invoices.purchase.submit' | translate"
            [disabled]="!isValid()"
            [loading]="saving()"
            (cancel)="onCancel()">
          </app-form-actions>
        </div>
      </form>
    </section>
  `,
  styles: [`
    .create-form { padding:var(--smp-space-5); max-width:920px; display:grid; gap:var(--smp-space-4); }
    form { display:grid; gap:var(--smp-space-4); }
    .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-4); }
    .workflow-step { display:grid; gap:var(--smp-space-4); }
    .step-heading { display:flex; align-items:flex-start; gap:var(--smp-space-3); grid-column:1/-1; }
    .step-heading h2 { margin:0; font-size:1rem; }
    .step-heading p { margin:4px 0 0; color:var(--smp-muted); font-size:.86rem; line-height:1.45; }
    .step-index { width:30px; height:30px; flex:0 0 30px; display:grid; place-items:center; border-radius:8px; background:var(--smp-primary-soft); color:var(--smp-primary); font-weight:700; }
    .wizard-progress { display:grid; gap:var(--smp-space-3); padding:var(--smp-space-4); border:1px solid var(--smp-border); border-radius:8px; background:var(--smp-surface); }
    .wizard-progress > p { margin:0; color:var(--smp-muted); font-size:.82rem; font-weight:600; }
    .wizard-steps { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--smp-space-2); list-style:none; margin:0; padding:0; }
    .wizard-steps li { display:flex; align-items:center; gap:8px; min-width:0; padding-top:8px; border-top:3px solid var(--smp-border); color:var(--smp-muted); font-size:.8rem; line-height:1.35; overflow-wrap:anywhere; }
    .wizard-steps li.active,.wizard-steps li.completed { border-color:var(--smp-primary); color:var(--smp-text); }
    .wizard-marker { width:24px; height:24px; flex:0 0 24px; display:grid; place-items:center; border:1px solid currentColor; border-radius:50%; font-size:.72rem; font-weight:700; }
    .wizard-steps li.active .wizard-marker { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .wizard-meter { height:4px; overflow:hidden; border-radius:2px; background:var(--smp-surface-soft); }
    .wizard-meter span { display:block; height:100%; background:var(--smp-primary); transition:width .16s ease; }
    .wizard-navigation { display:flex; align-items:center; gap:var(--smp-space-3); min-height:44px; }
    .wizard-navigation-spacer { flex:1; }
    .wizard-navigation app-form-actions { margin:0; }
    .lines-section { display:grid; gap:var(--smp-space-3); }
    .line-row { display:grid; grid-template-columns:minmax(170px,2fr) minmax(130px,1fr) minmax(80px,.65fr) minmax(110px,.75fr) minmax(105px,.8fr) 40px; gap:var(--smp-space-2); align-items:center; padding:10px 0; }
    .line-row.head { font-size:.75rem; font-weight:700; color:var(--smp-muted); border-bottom:1px solid var(--smp-border); padding-bottom:var(--smp-space-2); }
    .line-cell { min-width:0; }
    .unit-cell { display:grid; gap:4px; }
    .line-notice { color:var(--smp-muted); font-size:.72rem; line-height:1.35; }
    .line-error { color:var(--smp-danger); font-size:.72rem; line-height:1.35; }
    .mobile-field-label { display:none; }
    .line-cell input { width:100%; min-width:0; padding:9px 10px; border:1px solid var(--smp-border); border-radius:8px; font-size:.88rem; font-weight:600; background:var(--smp-surface); color:var(--smp-text); box-sizing:border-box; }
    .line-cell input:focus { outline:none; border-color:var(--smp-primary); box-shadow:0 0 0 3px var(--smp-primary-soft); }
    .line-cell.has-error input { border-color:var(--smp-danger); box-shadow:0 0 0 3px var(--smp-danger-soft); }
    .total-cell { font-weight:700; font-size:.85rem; color:var(--smp-text); text-align:end; }
    .btn-remove { background:none; border:none; color:var(--smp-danger); font-size:1.2rem; cursor:pointer; padding:4px 8px; border-radius:8px; }
    .btn-remove:hover { background:var(--smp-danger-soft); }
    .btn-add { justify-self:start; }
    .totals-section { display:flex; justify-content:flex-end; margin-top:var(--smp-space-4); padding-top:var(--smp-space-3); border-top:1px solid var(--smp-border); }
    .total-row { display:flex; gap:var(--smp-space-5); font-weight:700; font-size:.9rem; color:var(--smp-text); }
    @media(max-width:900px) { .line-row { grid-template-columns:minmax(150px,1.5fr) minmax(120px,1fr) minmax(80px,.7fr) minmax(110px,.8fr) minmax(100px,.8fr) 36px; } }
    @media(max-width:700px) {
      .form-grid { grid-template-columns:1fr; }
      .line-row.head { display:none; }
      .line-row:not(.head) { grid-template-columns:1fr 1fr; gap:10px; padding:12px; border:1px solid var(--smp-border); border-radius:8px; margin-bottom:10px; background:var(--smp-surface); }
      .product-cell { grid-column:1/-1; }
      .mobile-field-label { display:block; margin-bottom:4px; color:var(--smp-muted); font-size:.72rem; font-weight:700; }
      .total-cell { text-align:start; }
      .action-cell { justify-self:end; align-self:end; }
      .wizard-navigation { flex-wrap:wrap; }
      .wizard-navigation app-form-actions { flex:1 1 100%; }
    }
    @media(max-width:420px) { .create-form { padding:var(--smp-space-3); } .wizard-progress { padding:var(--smp-space-3); } }
  `],
})
export class PurchaseInvoiceCreatePage implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly invoiceRepo = inject(InvoiceRepository);
  private readonly productRepository = inject(ProductRepository);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);

  readonly form: FormGroup;
  readonly saving = signal(false);
  readonly backendError = signal<CanonicalFormError | null>(null);
  readonly selectedSupplier = signal<SupplierSummary | null>(null);
  readonly currentStep = signal(0);
  readonly wizardSteps = ['invoices.purchase.title', 'invoices.purchase.lines_title'];
  readonly dateErrorId = 'purchase-invoice-date-error';
  private selectionSequence = 0;

  readonly globalErrors = computed(() => {
    const errors: string[] = [];
    const be = this.backendError();
    if (be && !be.field) {
      errors.push(this.translate.instant(be.messageKey));
    }
    return errors;
  });

  readonly lignesArray = computed<FormArray>(() => this.form.get('lignes') as FormArray);

  totalHT(): MoneyDecimal | null {
    const lignes = this.getLignesArray();
    if (!lignes.length) return null;

    let total = MoneyDecimal.ZERO;
    for (const line of lignes.controls) {
      const lineTotal = this.calculateLineTotal(line);
      if (lineTotal == null) return null;
      total = total.add(lineTotal);
    }
    return total;
  }

  constructor() {
    this.form = this.fb.group({
      fournisseurId: [null as string | null, Validators.required],
      dateEmission: [this.todayIso(), Validators.required],
      lignes: this.fb.array([]),
    });
    this.addLine();
  }

  ngOnInit(): void {}

  getLignesArray(): FormArray {
    return this.form.get('lignes') as FormArray;
  }

  fieldError(field: string): string | null {
    const be = this.backendError();
    if (be?.field === field) {
      return this.translate.instant(be.messageKey);
    }
    const ctrl = this.form.get(field);
    if (ctrl && ctrl.invalid && (ctrl.dirty || ctrl.touched)) {
      if (ctrl.hasError('required')) return this.translate.instant('form.error.required');
    }
    return null;
  }

  lineFieldError(index: number, field: 'quantite' | 'prixUnitaire'): string | null {
    const control = this.getLignesArray().at(index)?.get(field);
    if (!control || !control.invalid || (!control.dirty && !control.touched)) return null;
    if (control.hasError('required')) {
      if (field === 'prixUnitaire' && this.getLignesArray().at(index).get('unit')?.value) {
        return this.translate.instant('invoices.purchase.unit_price_missing');
      }
      return this.translate.instant('form.error.required');
    }
    if (control.hasError('min')) {
      return this.translate.instant(field === 'quantite' ? 'form.error.positive_required' : 'form.error.non_negative');
    }
    if (control.hasError('pattern')) return this.translate.instant('form.error.integer_required');
    return this.translate.instant('form.error.invalid');
  }

  lineFieldErrorId(index: number, field: 'quantite' | 'prixUnitaire'): string {
    return `purchase-line-${index}-${field}-error`;
  }

  lineUnitErrorId(index: number): string {
    return `purchase-line-${index}-unit-error`;
  }

  lineTotal(index: number): MoneyDecimal | null {
    const line = this.getLignesArray().at(index);
    return line ? this.calculateLineTotal(line) : null;
  }

  onPriceInput(index: number, event: Event): void {
    const line = this.getLignesArray().at(index);
    const rawValue = (event.target as HTMLInputElement | null)?.value;
    const exactControl = line?.get('prixUnitaireExact');
    if (!exactControl) return;
    if (rawValue == null || rawValue.trim() === '') {
      exactControl.setValue(null, { emitEvent: false });
      return;
    }
    try {
      exactControl.setValue(MoneyDecimal.fromString(rawValue).toString(), { emitEvent: false });
    } catch {
      exactControl.setValue(null, { emitEvent: false });
    }
  }

  private calculateLineTotal(line: AbstractControl): MoneyDecimal | null {
    const quantityControl = line.get('quantite');
    const priceControl = line.get('prixUnitaire');
    if (!quantityControl?.valid || !priceControl?.valid) return null;

    const quantity = this.toExactDecimal(quantityControl.value);
    const exactPrice = line.get('prixUnitaireExact')?.value;
    const price = this.toExactDecimal(exactPrice ?? priceControl.value);
    if (!quantity || !price || !quantity.isPositive() || price.isNegative()) return null;

    return quantity.multiply(price);
  }

  private toExactDecimal(value: unknown): MoneyDecimal | null {
    if (value == null || value === '') return null;
    try {
      if (typeof value === 'number') return MoneyDecimal.fromNumber(value);
      if (typeof value === 'string') return MoneyDecimal.fromString(value);
    } catch {
      return null;
    }
    return null;
  }

  addLine(): void {
    this.getLignesArray().push(this.fb.group({
      productId: ['', Validators.required],
      nomProduit: [''],
      unit: ['', Validators.required],
      quantite: [null, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
      prixUnitaire: [null, [Validators.required, Validators.min(0)]],
      prixUnitaireExact: [null as string | null],
      localisation: [''],
      product: [null as ProductSummary | null],
      hierarchy: [null as ProductUnitHierarchy | null],
      allowedUnits: [[] as string[]],
      hierarchyLoading: [false],
      unitLoadError: [false],
      productChanged: [false],
      productSelectionToken: [''],
    }));
  }

  private purchasePriceForUnit(
    hierarchy: ProductUnitHierarchy | null,
    unit: string,
  ): { amount: number | null; exact: string | null } {
    if (!hierarchy || !unit) return { amount: null, exact: null };
    const prices = hierarchy.purchasePrices ?? {};
    const exactPrices = hierarchy.purchasePricesExact ?? {};
    const key = [...new Set([...Object.keys(prices), ...Object.keys(exactPrices)])]
      .find((candidate) => toUiUnit(candidate) === toUiUnit(unit));
    if (!key) return { amount: null, exact: null };

    const exactValue = exactPrices[key];
    if (exactValue != null) {
      try {
        const exact = MoneyDecimal.fromString(exactValue);
        if (exact.isNegative()) return { amount: null, exact: null };
        const amount = Number(exact.toString());
        return Number.isFinite(amount) ? { amount, exact: exact.toString() } : { amount: null, exact: null };
      } catch {
        return { amount: null, exact: null };
      }
    }

    const amount = prices[key];
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
      return { amount: null, exact: null };
    }
    try {
      return { amount, exact: MoneyDecimal.fromNumber(amount).toString() };
    } catch {
      return { amount: null, exact: null };
    }
  }

  removeLine(index: number): void {
    if (this.getLignesArray().length > 1) {
      this.getLignesArray().removeAt(index);
    }
  }

  onProductSelected(index: number, product: ProductSummary): void {
    const ctrl = this.getLignesArray().at(index);
    const previousId = ctrl.get('productId')?.value as string;
    const selectionToken = String(++this.selectionSequence);
    ctrl.patchValue({
      productId: product.id,
      nomProduit: product.designation ?? product.sku ?? '',
      unit: '',
      prixUnitaire: null,
      prixUnitaireExact: null,
      quantite: null,
      product,
      hierarchy: null,
      allowedUnits: [],
      hierarchyLoading: true,
      unitLoadError: false,
      productChanged: !!previousId && previousId !== product.id,
      productSelectionToken: selectionToken,
    });
    ctrl.get('unit')?.updateValueAndValidity();
    ctrl.get('prixUnitaire')?.updateValueAndValidity();
    const cached = product.unitHierarchy?.availableUnits?.length ? product.unitHierarchy : null;
    const requestedId = product.id;
    (cached ? of(cached) : this.productRepository.getUnitHierarchy(requestedId))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (hierarchy) => this.applyProductHierarchy(index, requestedId, selectionToken, hierarchy),
        error: () => this.applyProductHierarchy(index, requestedId, selectionToken, null),
      });
  }

  onUnitSelected(index: number, unit: string): void {
    const line = this.getLignesArray().at(index);
    const allowed = (line.get('allowedUnits')?.value ?? []) as string[];
    const normalized = toUiUnit(unit);
    if (!allowed.includes(normalized)) return;
    const hierarchy = line.get('hierarchy')?.value as ProductUnitHierarchy | null;
    const purchasePrice = this.purchasePriceForUnit(hierarchy, normalized);
    line.patchValue({
      unit: normalized,
      prixUnitaire: purchasePrice.amount,
      prixUnitaireExact: purchasePrice.exact,
    });
    line.get('prixUnitaire')?.updateValueAndValidity();
  }

  private applyProductHierarchy(index: number, requestedId: string, selectionToken: string, hierarchy: ProductUnitHierarchy | null): void {
    const line = this.getLignesArray().at(index);
    if (!line || line.get('productId')?.value !== requestedId
      || line.get('productSelectionToken')?.value !== selectionToken) return;
    const allowedUnits = [...new Set((hierarchy?.availableUnits ?? []).filter(Boolean).map(toUiUnit))];
    const baseUnit = toUiUnit(hierarchy?.baseUnit ?? '');
    const unit = allowedUnits.includes(baseUnit) ? baseUnit : allowedUnits[0] ?? '';
    const purchasePrice = this.purchasePriceForUnit(hierarchy, unit);
    line.patchValue({
      hierarchy,
      allowedUnits,
      unit,
      prixUnitaire: purchasePrice.amount,
      prixUnitaireExact: purchasePrice.exact,
      hierarchyLoading: false,
      unitLoadError: !hierarchy || allowedUnits.length === 0,
    });
    line.get('unit')?.updateValueAndValidity();
    line.get('prixUnitaire')?.updateValueAndValidity();
  }

  onSupplierChanged(supplier: SupplierSummary | null): void {
    this.selectedSupplier.set(supplier);
  }

  nextStep(): void {
    const supplier = this.form.get('fournisseurId');
    const date = this.form.get('dateEmission');
    if (!supplier?.valid || !date?.valid) {
      supplier?.markAsTouched();
      date?.markAsTouched();
      focusFirstError();
      return;
    }
    this.currentStep.set(1);
  }

  previousStep(): void {
    this.currentStep.set(0);
  }

  isValid(): boolean {
    const lines = this.getLignesArray().controls;
    const linesMatchAllowList = lines.length > 0 && lines.every((line) => {
      const allowedUnits = (line.get('allowedUnits')?.value ?? []) as string[];
      const selectedUnit = toUiUnit(line.get('unit')?.value);
      return !line.get('hierarchyLoading')?.value
        && !line.get('unitLoadError')?.value
        && allowedUnits.includes(selectedUnit)
        && line.get('hierarchy')?.value != null;
    });
    return this.form.valid && linesMatchAllowList && !this.saving();
  }

  onCancel(): void {
    void this.router.navigate(['/app/invoices']);
  }

  submit(): void {
    if (!this.isValid()) {
      this.form.markAllAsTouched();
      focusFirstError();
      return;
    }
    this.saving.set(true);
    this.backendError.set(null);

    const formValue = this.form.value;
    const request: InvoiceCreateRequest = {
      typeFacture: 'ACHAT',
      numeroFacture: '',
      dateEmission: formValue.dateEmission,
      fournisseurId: formValue.fournisseurId,
      lignes: (formValue.lignes as any[]).map(l => ({
        produitId: l.productId,
        nomProduit: l.nomProduit || '',
        quantite: Number(l.quantite),
        unite: l.unit,
        localisation: l.localisation || undefined,
        prixUnitaire: Number(l.prixUnitaire),
      } as InvoiceLineRequest)),
      creationEnAttente: true,
    };

    this.invoiceRepo.create(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (created) => {
        this.saving.set(false);
        this.toast.success(this.translate.instant('invoices.purchase.create_success'));
        void this.router.navigate(['/app/invoices/sale', created.id]);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.backendError.set(mapBackendError(err, 'invoices.purchase.create_error'));
        const msg = this.backendError()
          ? this.translate.instant(this.backendError()!.messageKey)
          : this.translate.instant('invoices.purchase.create_error');
        this.toast.error(msg);
        focusFirstError();
      },
    });
  }

  readonly trackByIndex = (_i: number) => _i;

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }
}
