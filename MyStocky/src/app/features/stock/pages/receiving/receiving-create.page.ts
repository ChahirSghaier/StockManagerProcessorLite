import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize, of } from 'rxjs';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { CurrencyService } from '../../../../core/services/currency.service';
import { toBackendUnit, toUiUnit } from '../../../../core/models/stock-unit.enum';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SmpFieldComponent } from '../../../../shared/ui/smp-field.component';
import { ReceivingStore } from '../../stores/receiving.store';
import { ProductSelectorComponent } from '../../../../shared/business-selectors/product-selector/product-selector.component';
import { AppLocationFieldComponent } from '../../../../shared/ui/app-location-field.component';
import { UnitSelectorComponent } from '../../../../shared/business-selectors/unit-selector/unit-selector.component';
import { AppFormActionsComponent } from '../../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../../shared/ui/app-validation-summary.component';
import { SmpButtonComponent } from '../../../../shared/ui/smp-button.component';
import { ToastService } from '../../../../core/services/toast.service';
import { focusFirstError } from '../../../../shared/forms/focus-first-error';
import {
  ProductSummary, ProductUnitHierarchy,
} from '../../../products/models/product.model';
import { ProductRepository } from '../../../products/data/product.repository';
import { ProductCompositionService } from '../../../products/services/product-composition.service';
import { SupplierResponse, CreateSupplierRequest } from '../../models/receiving.model';
import { CanonicalFormError, mapBackendError } from '../../../../shared/forms/form-error.mapper';

interface ReceivingLineDraft {
  productId: string;
  designation: string;
  unit: string;
  quantity: number | null;
  unitPrice: number | null;
  hierarchy: ProductUnitHierarchy | null;
  product: ProductSummary | null;
  productChanged: boolean;
  hierarchyLoading: boolean;
  unitLoadError: boolean;
  selectionToken: string;
}

@Component({
  selector: 'app-receiving-create-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SmpFieldComponent, ProductSelectorComponent,
    AppLocationFieldComponent, UnitSelectorComponent,
    AppFormActionsComponent, AppValidationSummaryComponent,
    SmpButtonComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.receiving.create.eyebrow' | translate"
      [title]="'stock.receiving.create.title' | translate"
      [description]="'stock.receiving.create.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/receiving">
        {{ 'common.back' | translate }}
      </a>
    </app-page-header>

    <app-error-state *ngIf="store.actionError() as msg" [title]="'common.error' | translate" [description]="msg" />

    <section class="create-form smp-card">
      <form (ngSubmit)="submit()" novalidate>
        <app-validation-summary [errors]="validationErrors()" />

      <nav class="wizard-progress" [attr.aria-label]="'common.progress' | translate">
        <p>{{ 'common.step_of' | translate: { current: currentStep() + 1, total: wizardSteps.length } }}</p>
        <ol class="wizard-steps">
          @for (step of wizardSteps; track step; let i = $index) {
            <li [class.active]="currentStep() === i" [class.completed]="currentStep() > i"
              [attr.aria-current]="currentStep() === i ? 'step' : null">
              <span class="wizard-marker">{{ i + 1 }}</span>
              <span>{{ step | translate }}</span>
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
            <h2 tabindex="-1">{{ 'stock.receiving.create.supplier' | translate }}</h2>
            <p>{{ 'stock.receiving.create.warehouse' | translate }}</p>
          </div>
        </div>
      <div class="form-grid">
        <div class="supplier-field">
          <app-smp-field
            [label]="'stock.receiving.create.supplier' | translate"
            [required]="true"
            [error]="fieldErrors()['supplier'] || null">
            <div class="supplier-select-row">
              <select [ngModel]="selectedSupplierId()" (ngModelChange)="selectedSupplierId.set($event)" name="supplierId"
                [disabled]="store.supplierLoading() || !!store.supplierError()">
                <option value="">{{ 'stock.receiving.create.select_supplier' | translate }}</option>
                <option *ngFor="let s of activeSuppliers()" [value]="s.id">{{ s.name }} ({{ s.code }})</option>
              </select>
              <button type="button" class="smp-action-secondary supplier-add-btn" (click)="showNewSupplierForm.set(!showNewSupplierForm())">
                <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>
                {{ 'stock.receiving.create.new_supplier' | translate }}
              </button>
            </div>
          </app-smp-field>

          <p *ngIf="store.supplierLoading()" class="supplier-status" role="status">
            {{ 'stock.receiving.create.loading_suppliers' | translate }}
          </p>
          <app-error-state *ngIf="store.supplierError() as supplierError"
            [title]="'common.error' | translate"
            [description]="supplierError"
            [retryLabel]="'common.retry' | translate"
            (retry)="store.loadSuppliers()">
          </app-error-state>
          <div *ngIf="noActiveSuppliers()" class="supplier-empty-state" role="status">
            <p>{{ 'stock.receiving.create.no_active_suppliers' | translate }}</p>
            <a class="smp-action-secondary" routerLink="/app/admin/suppliers">
              {{ 'stock.receiving.create.manage_suppliers' | translate }}
            </a>
          </div>

          <div class="new-supplier-form" *ngIf="showNewSupplierForm()">
            <h4>{{ 'stock.receiving.create.new_supplier_title' | translate }}</h4>
            <div class="new-supplier-grid">
              <app-smp-field [label]="'stock.receiving.create.supplier_name' | translate" [required]="true">
                <input type="text" [(ngModel)]="newSupplierName" name="newSupplierName" [placeholder]="'stock.receiving.create.supplier_name_ph' | translate" />
              </app-smp-field>
              <app-smp-field [label]="'stock.receiving.create.supplier_code' | translate" [required]="true">
                <input type="text" [(ngModel)]="newSupplierCode" name="newSupplierCode" [placeholder]="'stock.receiving.create.supplier_code_ph' | translate" />
              </app-smp-field>
              <app-smp-field [label]="'stock.receiving.create.supplier_mf' | translate" [required]="true">
                <input type="text" [(ngModel)]="newSupplierMf" name="newSupplierMf" [placeholder]="'stock.receiving.create.supplier_mf_ph' | translate" />
              </app-smp-field>
              <app-smp-field [label]="'stock.receiving.create.supplier_phone' | translate">
                <input type="text" [(ngModel)]="newSupplierPhone" name="newSupplierPhone" />
              </app-smp-field>
            </div>
            <div class="new-supplier-actions">
              <button type="button" class="smp-action-secondary" (click)="showNewSupplierForm.set(false)">{{ 'common.cancel' | translate }}</button>
              <button type="button" class="smp-action-primary" [disabled]="!newSupplierName() || !newSupplierCode() || !newSupplierMf() || creatingSupplier()" (click)="createSupplier()">
                {{ creatingSupplier() ? ('common.saving' | translate) : ('common.add' | translate) }}
              </button>
            </div>
          </div>
        </div>
        <app-location-field
          [label]="'stock.receiving.create.warehouse' | translate"
          [required]="true"
          [error]="fieldErrors()['location'] || null"
          [selectedCode]="locationCode()"
          [placeholder]="'stock.receiving.create.select_location' | translate"
          (selectedCodeChange)="onLocationSelected($event)">
        </app-location-field>
        <div class="doc-ref-field">
          <app-smp-field [label]="'workspaces.purchases.supplier_invoice_ref' | translate">
            <input type="text" [ngModel]="supplierInvoiceRef()" (ngModelChange)="supplierInvoiceRef.set($event)" name="supplierInvoiceRef" placeholder="BL- / FA-..." />
          </app-smp-field>
        </div>
      </div>
      </section>

      <section class="workflow-step" *ngIf="currentStep() === 1">
        <div class="step-heading">
          <span class="step-index">2</span>
          <div>
            <h2 tabindex="-1">{{ 'stock.receiving.create.lines_title' | translate }}</h2>
            <p>{{ selectedSupplierName() }} · {{ locationLabel() || locationCode() }}</p>
          </div>
        </div>
      <div class="lines-section">
        <h4>{{ 'stock.receiving.create.lines_title' | translate }}</h4>
        <div class="line-row head">
          <span>{{ 'stock.receiving.create.col_product' | translate }}</span>
          <span>{{ 'stock.receiving.create.col_unit' | translate }}</span>
          <span>{{ 'stock.receiving.create.col_qty' | translate }}</span>
          <span>{{ 'stock.receiving.create.col_price' | translate }}</span>
          <span class="subtotal-head">{{ 'stock.receiving.create.col_total' | translate }}</span>
          <span></span>
        </div>
        <div class="line-block" *ngFor="let line of lines(); let i = index; trackBy: trackByIndex">
          <div class="line-row">
            <div class="product-cell">
              <app-product-selector
                [embedded]="true"
                [noHeader]="true"
                [placeholder]="'products.business_search.placeholder' | translate"
                [inputName]="'prod_' + i"
                (productSelected)="onProductSelected(i, $event)"
              />
              <div class="picked-meta" *ngIf="line.designation">
                <small class="picked-name">{{ line.designation }}</small>
                <span class="picked-sku" *ngIf="line.product?.reference || line.product?.sku">{{ line.product?.reference || line.product?.sku }}</span>
              </div>
            </div>
            <div class="unit-cell">
              <app-unit-selector
                [product]="line.product"
                [selectedUnit]="line.unit"
                [allowedUnits]="hierarchyUnits(line)"
                [disabled]="line.hierarchyLoading || !hierarchyUnits(line).length"
                [placeholder]="'stock.receiving.create.unit_placeholder' | translate"
                (selectedUnitChange)="onUnitChange(i, $event)">
              </app-unit-selector>
              <span class="factor-chip" *ngIf="lineFactorBadge(i) as factor" dir="ltr">{{ factor }}</span>
              <small class="line-notice" *ngIf="line.hierarchyLoading" role="status">{{ 'stock.receiving.create.unit_loading' | translate }}</small>
              <small class="line-error" *ngIf="line.unitLoadError && !line.hierarchyLoading" role="alert">{{ 'stock.receiving.create.units_unavailable' | translate }}</small>
            </div>
            <label class="line-value-field">
              <span class="mobile-field-label">{{ 'stock.receiving.create.col_qty' | translate }}</span>
              <input type="number" min="0.001" step="0.001" [ngModel]="line.quantity" (ngModelChange)="updateLineNumber(i, 'quantity', $event)" [name]="'qty_' + i" placeholder="1" [attr.aria-label]="'stock.receiving.create.col_qty' | translate" />
            </label>
            <label class="line-value-field">
              <span class="mobile-field-label">{{ 'stock.receiving.create.col_price' | translate }}</span>
              <input type="number" min="0" step="0.01" [ngModel]="line.unitPrice" (ngModelChange)="updateLineNumber(i, 'unitPrice', $event)" [name]="'price_' + i" placeholder="0.00" [attr.aria-label]="'stock.receiving.create.col_price' | translate" />
              <small class="line-error" *ngIf="line.unit && line.unitPrice == null" role="alert">{{ 'stock.receiving.create.purchase_price_missing' | translate }}</small>
            </label>
            <div class="line-subtotal-cell">
              <span class="mobile-field-label">{{ 'stock.receiving.create.col_total' | translate }}</span>
              <strong>{{ lineSubtotal(line) !== null ? currencySvc.format(lineSubtotal(line)!) : '—' }}</strong>
            </div>
            <button type="button" class="smp-action-danger smp-action-icon smp-action-sm remove-btn" (click)="removeLine(i)" [disabled]="lines().length <= 1"
              [attr.aria-label]="'stock.receiving.create.remove_line' | translate">×</button>
          </div>
          <small class="line-hint" *ngIf="lineEquivalence(i)">{{ lineEquivalence(i) }}</small>
          <small class="line-notice" *ngIf="line.productChanged" role="status">{{ 'stock.receiving.create.product_changed_reset' | translate }}</small>
        </div>
        <div class="lines-footer">
          <button smpButton variant="secondary" size="sm" type="button" class="add-line-btn" (click)="addLine()">
            <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>
            {{ 'stock.receiving.create.add_line' | translate }}
          </button>
          <div class="order-total-strip">
            <span class="order-total-meta">{{ validLineCount() }} {{ 'stock.receiving.create.lines_count_label' | translate }}</span>
            <div class="order-total-value">
              <span>{{ 'stock.receiving.create.order_total' | translate }}</span>
              <strong>{{ currencySvc.format(estimatedOrderTotal()) }}</strong>
            </div>
          </div>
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
          [submitLabel]="'stock.receiving.create.submit' | translate"
          [disabled]="store.saving()"
          [loading]="store.saving()"
          (cancel)="onCancel()">
        </app-form-actions>
      </div>
      </form>
    </section>
  `,
  styleUrls: ['../shared/stock-workflow-shared.css', '../shared/line-item-shared.css'],
  styles: [`
    :host { --smp-line-row-columns: 1fr 90px 100px 110px 30px; }
    .wizard-progress { --smp-step-accent:var(--smp-primary); }
    .workflow-step { display:grid; gap:var(--smp-space-4); }
    .step-heading { display:flex; align-items:flex-start; gap:var(--smp-space-3); }
    .step-heading h2 { margin:0; font-size:1rem; }
    .step-heading p { margin:4px 0 0; color:var(--smp-muted); font-size:.82rem; overflow-wrap:anywhere; }
    .wizard-navigation { display:flex; align-items:center; gap:var(--smp-space-3); min-height:44px; }
    .wizard-navigation-spacer { flex:1; }
    .wizard-navigation app-form-actions { margin:0; }
    .line-block { padding:4px 0; }
    .product-cell { display:flex; flex-direction:column; gap:4px; min-width:0; }
    .picked-meta { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
    .picked-sku { display:inline-flex; padding:1px 6px; border-radius:5px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); color:var(--smp-muted); font-size:.7rem; font-weight:600; font-variant-numeric:tabular-nums; }
    .unit-cell { display:grid; gap:3px; min-width:0; }
    .factor-chip { justify-self:start; padding:1px 6px; border-radius:5px; background:var(--smp-primary-soft); color:var(--smp-primary); font-size:.72rem; font-weight:600; font-variant-numeric:tabular-nums; }
    .subtotal-head { text-align:end; }
    .line-subtotal-cell { display:grid; align-content:center; text-align:end; font-variant-numeric:tabular-nums; min-width:0; }
    .line-subtotal-cell strong { font-size:.9rem; font-weight:700; color:var(--smp-text); white-space:nowrap; }
    .lines-footer { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; padding-top:8px; border-top:1px solid var(--smp-border); }
    .order-total-strip { display:flex; align-items:center; gap:16px; padding:10px 14px; border-radius:10px; border:1px solid color-mix(in srgb, var(--smp-primary) 26%, var(--smp-border)); background:var(--smp-surface); }
    .order-total-meta { font-size:.78rem; font-weight:600; color:var(--smp-muted); }
    .order-total-value { display:flex; align-items:baseline; gap:8px; }
    .order-total-value span { font-size:.78rem; font-weight:600; color:var(--smp-muted); text-transform:uppercase; }
    .order-total-value strong { font-size:1.1rem; font-weight:700; color:var(--smp-primary); font-variant-numeric:tabular-nums; }
    .doc-ref-field { grid-column:1/-1; }
    .doc-ref-field input { width:100%; min-height:42px; padding:9px 12px; border:1px solid var(--smp-border-strong); border-radius:var(--smp-radius-sm); background:var(--smp-surface); color:var(--smp-text); font:inherit; box-sizing:border-box; }
    .picked-name { font-size:.76rem; color:var(--smp-muted); font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .line-hint { display:block; font-size:.78rem; color:var(--smp-primary); font-weight:800; padding:4px 8px 2px; }
    .line-notice { display:block; padding:0 8px 6px; color:var(--smp-muted); font-size:.74rem; }
    .line-error { display:block; color:var(--smp-danger); font-size:.72rem; line-height:1.25; }
    .supplier-select-row { display:flex; gap:8px; align-items:start; }
    .supplier-select-row select { flex:1; }
    .supplier-add-btn { white-space:nowrap; padding:8px 12px; font-size:.8rem; }
    .supplier-status,.supplier-empty-state { margin:0; color:var(--smp-muted); font-size:.85rem; }
    .supplier-empty-state { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:12px; border:1px solid var(--smp-border); border-radius:var(--smp-radius-sm); background:var(--smp-surface-soft); }
    .supplier-empty-state p { margin:0; }
    .new-supplier-form { margin-top:12px; padding:16px; border:1px solid var(--smp-border); border-radius:var(--smp-radius-sm); background:var(--smp-surface-soft); }
    .new-supplier-form h4 { margin:0 0 12px; font-size:.9rem; }
    .new-supplier-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    .new-supplier-actions { display:flex; gap:8px; justify-content:flex-end; margin-top:12px; }
    .line-value-field { display:block; min-width:0; }
    .line-value-field input { width:100%; min-width:0; }
    .mobile-field-label { display:none; }
    @media(max-width:700px) {
      .mobile-field-label { display:block; margin-bottom:4px; color:var(--smp-muted); font-size:.72rem; font-weight:700; }
      .new-supplier-grid { grid-template-columns:1fr; }
      .wizard-navigation { flex-wrap:wrap; }
      .wizard-navigation app-form-actions { flex:1 1 100%; }
    }
    :host{display:block;min-width:0}
    .create-form{width:100%;max-width:none;padding:var(--smp-space-4);border-radius:var(--smp-radius-md)}
    .create-form form{display:grid;gap:var(--smp-space-4)}
    .wizard-progress{gap:14px;padding:18px 20px;border-radius:var(--smp-radius-md);background:var(--smp-surface-soft)}
    .wizard-progress>p{font-size:.78rem;font-weight:850;letter-spacing:.04em}
    .wizard-steps{gap:14px}
    .wizard-steps li{gap:10px;padding-top:10px;font-size:.82rem;font-weight:750}
    .wizard-marker{width:30px;height:30px;flex-basis:30px;font-size:.78rem}
    .workflow-step{gap:20px;padding:22px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-md);background:var(--smp-surface)}
    .step-heading{align-items:center;gap:14px;padding-bottom:15px;border-bottom:1px solid var(--smp-border-soft)}
    .step-index{width:38px;height:38px;flex:0 0 38px;border-radius:12px;font-size:1rem}
    .step-heading h2{font-size:1.08rem;font-weight:850}
    .step-heading p{margin-top:5px}
    .workflow-step>.form-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    .workflow-step>.form-grid>*{min-width:0;padding:16px;border:1px solid var(--smp-border-soft);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft)}
    .supplier-select-row{gap:10px}
    .supplier-select-row select{min-height:42px;padding:9px 12px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-text);font:inherit}
    .supplier-add-btn{min-height:42px;border-radius:var(--smp-radius-sm)}
    .supplier-empty-state{margin-top:12px;padding:14px;border-color:color-mix(in srgb,var(--smp-warning) 30%,var(--smp-border));background:var(--smp-warning-soft)}
    .new-supplier-form{margin-top:14px;border-radius:var(--smp-radius-md);background:var(--smp-surface)}
    .lines-section{display:grid;gap:12px;margin:0;padding:18px;border:1px solid var(--smp-border-soft);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft)}
    .lines-section h4{margin:0;padding-bottom:12px;border-bottom:1px solid var(--smp-border);font-size:.95rem}
    .line-row.head{padding:0 10px 6px;font-size:.7rem;letter-spacing:.04em;text-transform:uppercase}
    .line-block{padding:10px 12px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface);box-shadow:var(--smp-shadow-sm)}
    .line-row{--smp-line-row-columns:minmax(220px,1.6fr) minmax(125px,.8fr) minmax(100px,.6fr) minmax(115px,.7fr) minmax(100px,.65fr) 36px;gap:12px;padding:4px 0}
    .line-row input{min-height:40px;padding:8px 10px;border-color:var(--smp-border-strong);border-radius:var(--smp-radius-sm);font:inherit}
    .line-value-field{display:grid;gap:5px}
    .line-value-field input{text-align:start}
    .action-icon{width:16px;height:16px;flex:0 0 16px}
    .supplier-add-btn,.add-line-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px}
    .remove-btn{min-width:34px;min-height:34px;width:34px;height:34px;padding:0;font-size:1.1rem;line-height:1}
    .lines-section>.smp-action-secondary{justify-self:start}
    .wizard-navigation{padding:14px 4px 2px}
    .wizard-navigation button,.wizard-navigation app-form-actions{min-height:42px}
    :host-context(html[dir="rtl"]) .workflow-step{direction:rtl}
    @media(max-width:900px){
      .workflow-step>.form-grid{grid-template-columns:1fr}
      .line-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
      .line-row.head{display:none}
      .line-row .product-cell,.line-row .unit-cell{grid-column:1/-1}
      .line-row .remove-btn{justify-self:end}
    }
    @media(max-width:700px){
      .create-form{padding:12px}
      .wizard-progress{padding:14px}
      .wizard-steps{gap:7px}
      .wizard-steps li{align-items:flex-start;flex-direction:column;gap:5px;font-size:.72rem}
      .workflow-step{gap:15px;padding:15px}
      .workflow-step>.form-grid>*{padding:12px}
      .supplier-select-row{flex-direction:column;align-items:stretch}
      .supplier-select-row select,.supplier-add-btn{width:100%}
      .lines-section{padding:12px}
      .line-row{gap:9px}
    }
  `],
})
export class ReceivingCreatePage implements OnInit {
  protected readonly store = inject(ReceivingStore);
  readonly currencySvc = inject(CurrencyService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly translate = inject(TranslateService);
  readonly session = inject(AuthSessionService);
  private readonly productRepository = inject(ProductRepository);
  private readonly compositionService = inject(ProductCompositionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly selectedSupplierId = signal('');
  readonly supplierInvoiceRef = signal('');
  readonly activeSuppliers = computed(() => this.store.suppliers().filter(supplier => supplier.active));
  readonly noActiveSuppliers = computed(() =>
    !this.store.supplierLoading()
    && !this.store.supplierError()
    && this.store.supplierTotalElements() === 0
  );
  readonly currentStep = signal(0);
  readonly wizardSteps = ['stock.receiving.create.supplier', 'stock.receiving.create.lines_title'];
  readonly locationCode = signal('');
  readonly locationLabel = signal('');
  readonly lines = signal<ReceivingLineDraft[]>([this.emptyLine()]);

  readonly showNewSupplierForm = signal(false);
  readonly creatingSupplier = signal(false);
  readonly newSupplierName = signal('');
  readonly newSupplierCode = signal('');
  readonly newSupplierMf = signal('');
  readonly newSupplierPhone = signal('');

  readonly backendError = signal<CanonicalFormError | null>(null);
  readonly validationAttempted = signal(false);
  private selectionSequence = 0;

  readonly globalErrors = computed(() => {
    const errors: string[] = [];
    const be = this.backendError();
    if (be && !be.field) {
      errors.push(this.translate.instant(be.messageKey));
    }
    return errors;
  });

  readonly validationErrors = computed(() => {
    const errors = [...this.globalErrors()];
    const validation = this.validationMessage();
    if (this.validationAttempted() && validation) {
      errors.push(validation);
    }
    return errors;
  });

  readonly fieldErrors = computed(() => {
    const errors: Record<string, string> = {};
    if (this.validationAttempted() && !this.selectedSupplierId()) {
      errors['supplier'] = this.translate.instant('stock.receiving.create.supplier_required');
    }
    if (this.validationAttempted() && !this.locationCode()) {
      errors['location'] = this.translate.instant('stock.receiving.create.warehouse_required');
    }
    const be = this.backendError();
    if (be?.field) {
      errors[be.field] = this.translate.instant(be.messageKey);
    }
    return errors;
  });

  ngOnInit(): void {
    const prefillSupplier = this.route.snapshot.queryParamMap.get('supplierId');
    if (prefillSupplier) {
      this.selectedSupplierId.set(prefillSupplier);
    }
    this.store.loadSuppliers();
  }

  onLocationSelected(code: string): void {
    this.locationCode.set(code);
    this.locationLabel.set(code);
  }

  nextStep(): void {
    if (!this.selectedSupplierId().trim() || !this.locationCode().trim()) {
      this.validationAttempted.set(true);
      focusFirstError();
      return;
    }
    this.validationAttempted.set(false);
    this.currentStep.set(1);
  }

  previousStep(): void {
    this.currentStep.set(0);
  }

  selectedSupplierName(): string {
    return this.store.suppliers().find((supplier) => supplier.id === this.selectedSupplierId())?.name
      ?? this.selectedSupplierId();
  }

  addLine(): void {
    this.lines.update(list => [...list, this.emptyLine()]);
  }

  updateLineNumber(index: number, field: 'quantity' | 'unitPrice', value: number | null): void {
    this.lines.update(list => list.map((line, lineIndex) =>
      lineIndex === index ? { ...line, [field]: value } : line
    ));
  }

  removeLine(index: number): void {
    this.lines.update(list => list.filter((_, i) => i !== index));
  }

  onProductSelected(index: number, product: ProductSummary): void {
    const previous = this.lines()[index];
    if (!previous || previous.productId === product.id) return;
    const selectionToken = String(++this.selectionSequence);
    this.lines.update(list => list.map((l, i) => i === index
      ? {
          ...l,
          productId: product.id,
          designation: product.designation ?? product.sku ?? '',
          unit: '',
          unitPrice: null,
          quantity: null,
          hierarchy: null,
          product,
          productChanged: !!previous.productId,
          hierarchyLoading: true,
          unitLoadError: false,
          selectionToken,
        }
      : l));
    this.loadHierarchy(index, product, selectionToken);
  }

  hierarchyUnits(line: ReceivingLineDraft): string[] {
    return this.unitListOf(line.hierarchy);
  }

  onUnitChange(index: number, unit: string): void {
    this.lines.update(list => list.map((l, i) => {
      if (i !== index) return l;
      if (!this.hierarchyUnits(l).includes(toUiUnit(unit))) return l;
      return { ...l, unit, unitPrice: this.configuredPurchasePrice(l.hierarchy, unit) };
    }));
  }

  equivalentQuantityInBase(index: number): number | null {
    const line = this.lines()[index];
    if (!line || !line.unit) return null;
    const qty = Number(line.quantity);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    const factor = this.factorToBase(line, line.unit);
    if (factor == null) return null;
    return Math.round(qty * factor * 1e6) / 1e6;
  }

  lineFactorBadge(index: number): string | null {
    const line = this.lines()[index];
    if (!line?.hierarchy || !line.unit) return null;
    const baseUnit = toUiUnit(line.hierarchy.baseUnit);
    if (toUiUnit(line.unit) === baseUnit) return null;
    const factor = this.factorToBase(line, line.unit);
    if (factor == null || !Number.isFinite(factor) || factor <= 1) return null;
    const baseLabel = this.translate.instant('products.unit.' + baseUnit);
    return `×${Number.isInteger(factor) ? factor : factor.toFixed(3).replace(/\.?0+$/, '')} ${baseLabel}`;
  }

  lineSubtotal(line: ReceivingLineDraft): number | null {
    if (line.quantity == null || line.unitPrice == null) return null;
    const q = Number(line.quantity);
    const p = Number(line.unitPrice);
    if (!Number.isFinite(q) || !Number.isFinite(p) || q < 0 || p < 0) return null;
    return Math.round(q * p * 1000) / 1000;
  }

  readonly validLineCount = computed(() =>
    this.lines().filter((l) => !this.isBlankLine(l) && !!l.productId).length,
  );

  readonly estimatedOrderTotal = computed(() =>
    this.lines().reduce((sum, line) => sum + (this.lineSubtotal(line) ?? 0), 0),
  );

  lineEquivalence(index: number): string | null {
    const line = this.lines()[index];
    if (!line?.hierarchy || !line.unit) return null;
    const baseUnit = toUiUnit(line.hierarchy.baseUnit);
    if (toUiUnit(line.unit) === baseUnit) return null;
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return null;
    const value = this.equivalentQuantityInBase(index);
    if (value == null) return this.translate.instant('products.unit_config.conversion_unavailable');
    const unitLabel = this.translate.instant('products.unit.' + baseUnit);
    return this.translate.instant('stock.receiving.create.equivalent_stock', { value, unit: unitLabel });
  }

  private isBlankLine(line: ReceivingLineDraft): boolean {
    return !line.productId.trim()
      && !line.designation.trim()
      && (line.quantity == null || String(line.quantity).trim() === '')
      && (line.unitPrice == null || String(line.unitPrice).trim() === '');
  }

  readonly validationMessage = computed(() => {
    if (!this.selectedSupplierId().trim()) return this.translate.instant('stock.receiving.create.supplier_required');
    if (!this.locationCode().trim()) return this.translate.instant('stock.receiving.create.warehouse_required');
    const lines = this.lines();
    if (lines.length === 0) return this.translate.instant('stock.receiving.create.line_required');
    let completeLineCount = 0;
    for (const line of lines) {
      if (this.isBlankLine(line)) continue;
      if (!line.productId.trim()) {
        return this.translate.instant('stock.receiving.create.product_required');
      }
      if (line.hierarchyLoading) return this.translate.instant('stock.receiving.create.unit_loading');
      const units = this.hierarchyUnits(line);
      if (line.unitLoadError || !units.length || !units.includes(toUiUnit(line.unit))) {
        return this.translate.instant('stock.receiving.create.units_unavailable');
      }
      if (!(Number(line.quantity) > 0)) return this.translate.instant('stock.receiving.create.quantity_invalid');
      if (line.unitPrice == null || (line.unitPrice as unknown) === '') {
        return this.translate.instant('stock.receiving.create.purchase_price_missing');
      }
      const unitPrice = Number(line.unitPrice);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        return this.translate.instant('stock.receiving.create.price_invalid');
      }
      completeLineCount++;
    }
    if (completeLineCount === 0) return this.translate.instant('stock.receiving.create.line_required');
    return '';
  });

  isValid(): boolean {
    return this.validationMessage() === '' && !this.store.saving();
  }

  onCancel(): void {
    void this.router.navigate(['/app/stock/receiving']);
  }

  submit(): void {
    this.validationAttempted.set(true);
    if (!this.isValid() || this.store.saving()) {
      focusFirstError();
      return;
    }
    this.validationAttempted.set(false);
    this.backendError.set(null);
    this.store.createPurchaseOrder({
      supplierId: this.selectedSupplierId().trim(),
      locationCode: this.locationCode().trim(),
      supplierInvoiceRef: this.supplierInvoiceRef().trim() || undefined,
      lines: this.lines().filter(l => !this.isBlankLine(l)).map(l => ({
        productId: l.productId.trim(),
        unit: toBackendUnit(l.unit),
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
      })),
    }).subscribe({
      next: (result) => {
        if (result) {
          this.router.navigate(['/app/stock/receiving', result.id]);
        }
      },
      error: (err: unknown) => {
        this.backendError.set(mapBackendError(err, 'stock.receiving.create.submit_error'));
        const msg = this.backendError()
          ? this.translate.instant(this.backendError()!.messageKey)
          : this.translate.instant('stock.receiving.create.submit_error');
        this.toast.error(msg);
        focusFirstError();
      },
    });
  }

  private toast = inject(ToastService);

  createSupplier(): void {
    if (this.creatingSupplier()) return;
    const request: CreateSupplierRequest = {
      name: this.newSupplierName().trim(),
      code: this.newSupplierCode().trim(),
      matriculeFiscal: this.newSupplierMf().trim(),
      phone: this.newSupplierPhone().trim() || null,
    };
    if (!request.name || !request.code || !request.matriculeFiscal) return;
    this.creatingSupplier.set(true);
    this.store.createSupplier(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.creatingSupplier.set(false)),
    ).subscribe({
      next: (created) => {
        this.store.loadSuppliers();
        this.selectedSupplierId.set(created.id);
        this.showNewSupplierForm.set(false);
        this.newSupplierName.set('');
        this.newSupplierCode.set('');
        this.newSupplierMf.set('');
        this.newSupplierPhone.set('');
        this.toast.success(this.translate.instant('stock.receiving.create.supplier_created'));
      },
      error: (err: unknown) => {
        const msg = err instanceof Error ? err.message : this.translate.instant('stock.receiving.create.supplier_create_error');
        this.toast.error(msg);
      },
    });
  }

  private emptyLine(): ReceivingLineDraft {
    return { productId: '', designation: '', unit: '', quantity: null, unitPrice: null, hierarchy: null, product: null, productChanged: false, hierarchyLoading: false, unitLoadError: false, selectionToken: '' };
  }

  private loadHierarchy(index: number, product: ProductSummary, selectionToken: string): void {
    const cached = product.unitHierarchy?.availableUnits?.length ? product.unitHierarchy : null;
    const requestedProductId = product.id;
    const hierarchy$ = cached ? of(cached) : this.productRepository.getUnitHierarchy(requestedProductId);
    hierarchy$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: hierarchy => this.applyHierarchy(index, requestedProductId, selectionToken, hierarchy),
      error: () => this.applyHierarchy(index, requestedProductId, selectionToken, null),
    });
  }

  private applyHierarchy(index: number, requestedProductId: string, selectionToken: string, hierarchy: ProductUnitHierarchy | null): void {
    const current = this.lines()[index];
    if (!current || current.productId !== requestedProductId || current.selectionToken !== selectionToken) return;
    const units = this.unitListOf(hierarchy);
    const baseUnit = toUiUnit(hierarchy?.baseUnit ?? '');
    const defaultUnit = units.includes(baseUnit) ? baseUnit : units[0] ?? '';
    const prefill = this.configuredPurchasePrice(hierarchy, defaultUnit);
    this.lines.update(list => list.map((l, i) => i === index
      ? { ...l, hierarchy, unit: defaultUnit, unitPrice: prefill, hierarchyLoading: false, unitLoadError: !hierarchy || units.length === 0 }
      : l));
  }

  private unitListOf(hierarchy: ProductUnitHierarchy | null): string[] {
    return (hierarchy?.availableUnits ?? []).map(u => toUiUnit(u));
  }

  private configuredPurchasePrice(hierarchy: ProductUnitHierarchy | null, uiUnit: string): number | null {
    if (!hierarchy || !uiUnit) return null;
    const normalized = toUiUnit(uiUnit);
    const prices = hierarchy?.purchasePrices ?? {};
    const key = Object.keys(prices).find((candidate) => toUiUnit(candidate) === normalized);
    if (!key || !Object.prototype.hasOwnProperty.call(prices, key)) return null;
    const raw = prices[key];
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }

  private factorToBase(line: ReceivingLineDraft, unit: string): number | null {
    if (!line.hierarchy) return null;
    return this.compositionService.getBaseFactor(line.hierarchy.rules ?? [], unit, line.hierarchy.baseUnit);
  }

  readonly trackByIndex = (_i: number) => _i;
}
