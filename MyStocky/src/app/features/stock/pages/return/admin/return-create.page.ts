import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '../../../../../core/services/auth-session.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../../shared/ui/page-header.component';
import { SmpFieldComponent } from '../../../../../shared/ui/smp-field.component';
import { AppFormActionsComponent } from '../../../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../../../shared/ui/app-validation-summary.component';
import { AppLocationFieldComponent } from '../../../../../shared/ui/app-location-field.component';
import { UnitSelectorComponent } from '../../../../../shared/business-selectors/unit-selector/unit-selector.component';
import { ReturnStore } from '../../../stores/return.store';
import { ProductSelectorComponent } from '../../../../../shared/business-selectors/product-selector/product-selector.component';
import { getProductBaseUnit, ProductSummary, toUiUnit } from '../../../../products/models/product.model';
import { ReturnDirection } from '../../../models/return.model';
import { mapBackendError, CanonicalFormError } from '../../../../../shared/forms/form-error.mapper';
import { required, positive, validateAll, firstError, ValidationConstraint } from '../../../../../shared/forms/form-validators';

interface ReturnLineDraft {
  productId: string;
  product: ProductSummary | null;
  unit: string;
  quantity: number;
  originalMovementId: string;
  sourceInvoiceReturnId: string;
  reason: string;
}

@Component({
  selector: 'app-return-create-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SmpFieldComponent,
    ProductSelectorComponent, AppFormActionsComponent, AppValidationSummaryComponent,
    AppLocationFieldComponent, UnitSelectorComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.returns.create.eyebrow' | translate"
      [title]="'stock.returns.create.title' | translate"
      [description]="'stock.returns.create.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/returns">
        {{ 'common.back' | translate }}
      </a>
    </app-page-header>

    <app-validation-summary *ngIf="globalErrors().length > 0" [errors]="globalErrors()" />
    <app-error-state *ngIf="store.actionError() as msg" [title]="'common.error' | translate" [description]="msg" />

    <section class="create-form smp-card">
      <div class="form-grid">
        <app-smp-field [label]="'stock.returns.create.direction' | translate">
          <select [(ngModel)]="direction" name="direction">
            <option value="CUSTOMER_RETURN">{{ 'stock.returns.direction_customer_return' | translate }}</option>
            <option value="VENDOR_RETURN">{{ 'stock.returns.direction_vendor_return' | translate }}</option>
          </select>
        </app-smp-field>

        <app-location-field
          [label]="'stock.returns.create.warehouse' | translate"
          [required]="true"
          [error]="fieldErrors()['locationCode'] || null"
          [selectedCode]="locationCode()"
          (selectedCodeChange)="onLocationChange($event)">
        </app-location-field>
      </div>

      <p class="invoice-return-notice" *ngIf="invoiceReturnStockWarning()" role="note">
        {{ 'stock.returns.create.invoice_return_stock_notice' | translate }}
      </p>

      <div class="lines-section">
        <h4>{{ 'stock.returns.create.lines_title' | translate }}</h4>
        <div class="line-row head">
          <span>{{ 'stock.returns.create.col_product' | translate }}</span>
          <span>{{ 'stock.returns.create.col_unit' | translate }}</span>
          <span>{{ 'stock.returns.create.col_qty' | translate }}</span>
          <span>{{ 'stock.returns.create.col_movement' | translate }}</span>
          <span *ngIf="invoiceReturnStockWarning()">{{ 'stock.returns.create.source_invoice_return' | translate }}</span>
          <span>{{ 'stock.returns.create.col_reason' | translate }}</span>
          <span></span>
        </div>
        <div class="line-row" *ngFor="let line of lines(); let i = index; trackBy: trackByIndex">
          <app-product-selector
            [embedded]="true"
            [noHeader]="true"
            [placeholder]="'products.business_search.placeholder' | translate"
            [ariaLabel]="'stock.returns.create.col_product' | translate"
            [inputName]="'prod_' + i"
            (productSelected)="onProductSelected(i, $event)"
          />
          <app-unit-selector
            [product]="line.product"
            [selectedUnit]="line.unit"
            [label]="'stock.returns.create.col_unit' | translate"
            [placeholder]="'stock.returns.create.unit_placeholder' | translate"
            [error]="lineErrors(i)['unit'] || null"
            (selectedUnitChange)="onUnitChange(i, $event)">
          </app-unit-selector>
          <app-smp-field [label]="'stock.returns.create.col_qty' | translate" [error]="lineErrors(i)['quantity'] || null">
            <input type="number" min="0.001" step="0.001"
              [ngModel]="line.quantity"
              (ngModelChange)="onQuantityChange(i, $event)"
              [name]="'qty_' + i"
              [placeholder]="'stock.returns.create.qty_placeholder' | translate" />
          </app-smp-field>
          <app-smp-field [label]="'stock.returns.create.col_movement' | translate">
            <input [ngModel]="line.originalMovementId"
              (ngModelChange)="onFieldChange(i, 'originalMovementId', $event)"
              [name]="'mov_' + i"
              [placeholder]="'stock.returns.create.movement_placeholder' | translate" />
          </app-smp-field>
          <app-smp-field *ngIf="invoiceReturnStockWarning()" [label]="'stock.returns.create.source_invoice_return' | translate"
            [error]="lineErrors(i)['sourceInvoiceReturnId'] || null">
            <input [ngModel]="line.sourceInvoiceReturnId"
              (ngModelChange)="onFieldChange(i, 'sourceInvoiceReturnId', $event)"
              [name]="'invoice_return_' + i"
              [placeholder]="'stock.returns.create.source_invoice_return_placeholder' | translate" />
          </app-smp-field>
          <app-smp-field [label]="'stock.returns.create.col_reason' | translate">
            <input [ngModel]="line.reason"
              (ngModelChange)="onFieldChange(i, 'reason', $event)"
              [name]="'rsn_' + i"
              [placeholder]="'stock.returns.create.reason_placeholder' | translate" />
          </app-smp-field>
          <button type="button" class="remove-btn" (click)="removeLine(i)" [disabled]="lines().length <= 1"
            [attr.aria-label]="'stock.returns.create.remove_line' | translate">×</button>
        </div>
        <button type="button" class="smp-action-secondary sm" (click)="addLine()">{{ 'stock.returns.create.add_line' | translate }}</button>
      </div>

      <app-form-actions
        [cancelLabel]="'common.cancel' | translate"
        [submitLabel]="'stock.returns.create.submit' | translate"
        [disabled]="!isValid() || store.saving()"
        [loading]="store.saving()"
        (cancel)="onCancel()">
      </app-form-actions>
    </section>
  `,
  styles: [`
    .create-form { padding:var(--smp-space-5); max-width:900px; }
    .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-3); margin-bottom:18px; }
    .invoice-return-notice { margin:0 0 18px; padding:12px 14px; border:1px solid var(--smp-warning); border-radius:12px; background:var(--smp-warning-soft); color:var(--smp-text); font-size:.86rem; line-height:1.5; }
    .lines-section { margin-bottom:18px; }
    .lines-section h4 { margin:0 0 10px; font-size:.9rem; color:var(--smp-text); font-weight:800; }
    .line-row { display:grid; grid-template-columns:minmax(150px,1fr) 120px minmax(100px,90px) minmax(150px,1fr) minmax(170px,1fr) minmax(150px,1fr) 30px; gap:8px; align-items:center; padding:8px 0; }
    .line-row.head { font-size:.78rem; color:var(--smp-muted); font-weight:800; padding:4px 0; }
    .line-row app-product-selector { min-width:0; }
    .remove-btn { background:none; border:none; color:var(--smp-danger); font-size:1.3rem; cursor:pointer; line-height:1; }
    .sm { font-size:.8rem; padding:6px 12px; }
    select { padding:8px 10px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface); color:var(--smp-text); font-weight:600; width:100%; }
    @media(max-width:700px) {
      .create-form { padding:var(--smp-space-3); }
      .form-grid { grid-template-columns:1fr; }
      .line-row { grid-template-columns:1fr 1fr; gap:12px; align-items:start; }
      .line-row.head { display:none; }
      .remove-btn { align-self:center; justify-self:end; }
    }
  `],
})
export class ReturnCreatePage implements OnInit {
  protected readonly store = inject(ReturnStore);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  readonly session = inject(AuthSessionService);

  readonly direction = signal<ReturnDirection>(ReturnDirection.CUSTOMER_RETURN);
  readonly invoiceReturnStockWarning = computed(() => this.direction() === ReturnDirection.CUSTOMER_RETURN);
  readonly locationCode = signal('');
  readonly lines = signal<ReturnLineDraft[]>([
    { productId: '', product: null, unit: '', quantity: 1, originalMovementId: '', sourceInvoiceReturnId: '', reason: '' },
  ]);

  readonly touchedFields = signal<Set<string>>(new Set());
  readonly backendError = signal<CanonicalFormError | null>(null);

  readonly globalErrors = computed(() => {
    const err = this.backendError();
    if (!err || err.field) return [];
    return [this.translate.instant(err.messageKey)];
  });

  readonly fieldErrors = computed(() => {
    const errors: Record<string, string> = {};
    const touched = this.touchedFields();
    if (touched.has('locationCode') && !this.locationCode()) {
      errors['locationCode'] = this.translate.instant('stock.returns.create.validation.location_required');
    }
    return errors;
  });

  lineErrors(index: number): Record<string, string> {
    const errors: Record<string, string> = {};
    const touched = this.touchedFields();
    const line = this.lines()[index];
    if (!line) return errors;

    const prefix = `line_${index}_`;
    if (touched.has(prefix + 'unit') && !line.unit) {
      errors['unit'] = this.translate.instant('stock.returns.create.validation.unit_required');
    }
    if (touched.has(prefix + 'quantity')) {
      const qtyErrors = validateAll(line.quantity, [required, positive]);
      if (qtyErrors.length > 0) {
        errors['quantity'] = this.translate.instant(qtyErrors[0].messageKey);
      }
    }
    if (touched.has(prefix + 'product') && !line.productId) {
      errors['product'] = this.translate.instant('stock.returns.create.validation.product_required');
    }
    if (this.direction() === ReturnDirection.CUSTOMER_RETURN
      && touched.has(prefix + 'sourceInvoiceReturnId')
      && !line.sourceInvoiceReturnId.trim()) {
      errors['sourceInvoiceReturnId'] = this.translate.instant('stock.returns.create.validation.source_invoice_return_required');
    }
    return errors;
  }

  ngOnInit(): void {
    this.store.loadLocations();
  }

  addLine(): void {
    this.lines.update(list => [...list, { productId: '', product: null, unit: '', quantity: 1, originalMovementId: '', sourceInvoiceReturnId: '', reason: '' }]);
  }

  removeLine(index: number): void {
    this.lines.update(list => list.filter((_, i) => i !== index));
  }

  onProductSelected(index: number, product: ProductSummary): void {
    this.touchedFields.update(s => new Set(s).add(`line_${index}_product`));
    const baseUnit = getProductBaseUnit(product);
    const availableUnits = product.unitHierarchy?.availableUnits?.filter(Boolean).map(toUiUnit) ?? [];
    const unit = availableUnits.includes(baseUnit) ? baseUnit : availableUnits[0] ?? baseUnit;
    this.lines.update(list => list.map((l, i) => i === index ? {
      ...l,
      productId: product.id,
      product,
      unit,
    } : l));
  }

  onUnitChange(index: number, unit: string): void {
    this.touchedFields.update(s => new Set(s).add(`line_${index}_unit`));
    this.lines.update(list => list.map((l, i) => i === index ? { ...l, unit } : l));
  }

  onQuantityChange(index: number, quantity: number): void {
    this.touchedFields.update(s => new Set(s).add(`line_${index}_quantity`));
    this.lines.update(list => list.map((l, i) => i === index ? { ...l, quantity } : l));
  }

  onFieldChange(index: number, field: 'originalMovementId' | 'sourceInvoiceReturnId' | 'reason', value: string): void {
    this.lines.update(list => list.map((l, i) => i === index ? { ...l, [field]: value } : l));
  }

  onLocationChange(code: string): void {
    this.touchedFields.update(s => new Set(s).add('locationCode'));
    this.locationCode.set(code);
    this.backendError.set(null);
  }

  onCancel(): void {
    this.router.navigate(['/app/stock/returns']);
  }

  isValid(): boolean {
    return this.locationCode().trim().length > 0
      && this.lines().length > 0
      && this.lines().every(l => l.productId.trim().length > 0 && l.quantity > 0 && l.unit.trim().length > 0
        && (this.direction() !== ReturnDirection.CUSTOMER_RETURN || l.sourceInvoiceReturnId.trim().length > 0));
  }

  submit(): void {
    if (!this.isValid() || this.store.saving()) return;
    this.backendError.set(null);
    this.touchedFields.set(new Set([
      'locationCode',
      ...this.lines().flatMap((_, i) => [`line_${i}_product`, `line_${i}_unit`, `line_${i}_quantity`, `line_${i}_sourceInvoiceReturnId`]),
    ]));

    const createdBy = this.session.user()?.fullName || this.session.user()?.id || '';
    this.store.createReturn({
      direction: this.direction(),
      locationCode: this.locationCode().trim(),
      createdBy,
      lines: this.lines().map(l => ({
        productId: l.productId.trim(),
        unit: l.unit.trim(),
        quantity: Number(l.quantity),
        originalMovementId: l.originalMovementId.trim() || undefined,
        reason: l.reason.trim() || undefined,
        sourceInvoiceReturnId: l.sourceInvoiceReturnId.trim() || undefined,
      })),
    }).subscribe({
      next: (result) => {
        if (result) {
          this.router.navigate(['/app/stock/returns', result.returnOrderId]);
        }
      },
      error: (err) => {
        const mapped = mapBackendError(err, 'stock.returns.create.submit_error');
        this.backendError.set(mapped);
        this.toast.error(this.translate.instant(mapped.messageKey));
      },
    });
  }

  readonly trackByIndex = (_i: number) => _i;
}
