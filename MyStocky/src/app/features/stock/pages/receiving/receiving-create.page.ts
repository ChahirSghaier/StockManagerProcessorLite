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
    AppValidationSummaryComponent,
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

    <div class="po-editor">
      <form (ngSubmit)="submit(false)" novalidate>
        <app-validation-summary [errors]="validationErrors()" />

        <!-- 01 — Compact Header -->
        <section class="editor-card smp-card">
          <div class="card-heading">
            <span class="sec-index">01</span>
            <div>
              <h2>{{ 'commercial.purchases.editor_header_title' | translate }}</h2>
              <small>{{ 'commercial.purchases.editor_header_desc' | translate }}</small>
            </div>
            <span class="draft-pill">{{ 'stock.receiving.status_draft' | translate }}</span>
          </div>

          <div class="header-grid">
            <div class="hg-supplier">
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
                  <button type="button" smpButton variant="secondary" size="sm" (click)="showNewSupplierForm.set(!showNewSupplierForm())">
                    + {{ 'stock.receiving.create.new_supplier' | translate }}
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
            </div>

            <div class="hg-location">
              <app-location-field
                [label]="'stock.receiving.create.warehouse' | translate"
                [required]="true"
                [error]="fieldErrors()['location'] || null"
                [selectedCode]="locationCode()"
                [placeholder]="'stock.receiving.create.select_location' | translate"
                (selectedCodeChange)="onLocationSelected($event)">
              </app-location-field>
            </div>

            <app-smp-field [label]="'workspaces.purchases.supplier_invoice_ref' | translate">
              <input type="text" class="compact-input" [ngModel]="supplierInvoiceRef()" (ngModelChange)="supplierInvoiceRef.set($event)" name="supplierInvoiceRef" placeholder="BL- / FA-..." />
            </app-smp-field>

            <app-smp-field [label]="'commercial.purchases.col_expected_date' | translate">
              <input type="date" class="compact-input" [ngModel]="expectedDate()" (ngModelChange)="expectedDate.set($event)" name="expectedDate" />
            </app-smp-field>
          </div>

          <div class="new-supplier-form" *ngIf="showNewSupplierForm()">
            <h4>{{ 'stock.receiving.create.new_supplier_title' | translate }}</h4>
            <div class="new-supplier-grid">
              <app-smp-field [label]="'stock.receiving.create.supplier_name' | translate" [required]="true">
                <input type="text" class="compact-input" [(ngModel)]="newSupplierName" name="newSupplierName" [placeholder]="'stock.receiving.create.supplier_name_ph' | translate" />
              </app-smp-field>
              <app-smp-field [label]="'stock.receiving.create.supplier_code' | translate" [required]="true">
                <input type="text" class="compact-input" [(ngModel)]="newSupplierCode" name="newSupplierCode" [placeholder]="'stock.receiving.create.supplier_code_ph' | translate" />
              </app-smp-field>
              <app-smp-field [label]="'stock.receiving.create.supplier_mf' | translate" [required]="true">
                <input type="text" class="compact-input" [(ngModel)]="newSupplierMf" name="newSupplierMf" [placeholder]="'stock.receiving.create.supplier_mf_ph' | translate" />
              </app-smp-field>
              <app-smp-field [label]="'stock.receiving.create.supplier_phone' | translate">
                <input type="text" class="compact-input" [(ngModel)]="newSupplierPhone" name="newSupplierPhone" />
              </app-smp-field>
            </div>
            <div class="new-supplier-actions">
              <button type="button" smpButton variant="secondary" size="sm" (click)="showNewSupplierForm.set(false)">{{ 'common.cancel' | translate }}</button>
              <button type="button" smpButton variant="primary" size="sm" [disabled]="!newSupplierName() || !newSupplierCode() || !newSupplierMf() || creatingSupplier()" (click)="createSupplier()">
                {{ creatingSupplier() ? ('common.saving' | translate) : ('common.add' | translate) }}
              </button>
            </div>
          </div>
        </section>

        <!-- 02 — Compact Single-Row Purchase Lines -->
        <section class="editor-card smp-card">
          <div class="card-heading">
            <span class="sec-index">02</span>
            <div>
              <h2>{{ 'stock.receiving.create.lines_title' | translate }}</h2>
              <small>{{ validLineCount() }} {{ 'stock.receiving.create.lines_count_label' | translate }}</small>
            </div>
            <button smpButton variant="secondary" size="sm" type="button" class="heading-action" (click)="addLine()">
              + {{ 'stock.receiving.create.add_line' | translate }}
            </button>
          </div>

          <div class="compact-lines-wrap">
            <div class="cline-row head">
              <span>{{ 'stock.receiving.create.col_product' | translate }}</span>
              <span>{{ 'stock.receiving.create.col_unit' | translate }}</span>
              <span class="num">{{ 'stock.receiving.create.col_qty' | translate }}</span>
              <span class="num">{{ 'stock.receiving.create.col_price' | translate }}</span>
              <span class="num">{{ 'stock.receiving.create.col_total' | translate }}</span>
              <span></span>
            </div>

            <div class="cline-block" *ngFor="let line of lines(); let i = index; trackBy: trackByIndex">
              <div class="cline-row">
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
                </div>

                <label class="cline-field">
                  <span class="mobile-field-label">{{ 'stock.receiving.create.col_qty' | translate }}</span>
                  <input type="number" class="compact-input num" min="0.001" step="0.001" [ngModel]="line.quantity" (ngModelChange)="updateLineNumber(i, 'quantity', $event)" [name]="'qty_' + i" placeholder="1" [attr.aria-label]="'stock.receiving.create.col_qty' | translate" />
                </label>

                <label class="cline-field">
                  <span class="mobile-field-label">{{ 'stock.receiving.create.col_price' | translate }}</span>
                  <input type="number" class="compact-input num" min="0" step="0.001" [ngModel]="line.unitPrice" (ngModelChange)="updateLineNumber(i, 'unitPrice', $event)" [name]="'price_' + i" placeholder="0.000" [attr.aria-label]="'stock.receiving.create.col_price' | translate" />
                </label>

                <div class="cline-total">
                  <span class="mobile-field-label">{{ 'stock.receiving.create.col_total' | translate }}</span>
                  <strong>{{ lineSubtotal(line) !== null ? currencySvc.format(lineSubtotal(line)!) : '—' }}</strong>
                </div>

                <button type="button" class="remove-icon-btn" (click)="removeLine(i)" [disabled]="lines().length <= 1"
                  [attr.aria-label]="'stock.receiving.create.remove_line' | translate">×</button>
              </div>

              <div class="cline-hints" *ngIf="lineEquivalence(i) || line.hierarchyLoading || (line.unitLoadError && !line.hierarchyLoading) || (line.unit && line.unitPrice == null) || line.productChanged">
                <small class="line-hint" *ngIf="lineEquivalence(i)">{{ lineEquivalence(i) }}</small>
                <small class="line-notice" *ngIf="line.hierarchyLoading" role="status">{{ 'stock.receiving.create.unit_loading' | translate }}</small>
                <small class="line-error" *ngIf="line.unitLoadError && !line.hierarchyLoading" role="alert">{{ 'stock.receiving.create.units_unavailable' | translate }}</small>
                <small class="line-error" *ngIf="line.unit && line.unitPrice == null" role="alert">{{ 'stock.receiving.create.purchase_price_missing' | translate }}</small>
                <small class="line-notice" *ngIf="line.productChanged" role="status">{{ 'stock.receiving.create.product_changed_reset' | translate }}</small>
              </div>
            </div>
          </div>
        </section>

        <!-- 03 — Summary & Actions -->
        <section class="editor-summary smp-card">
          <div class="summary-left">
            <label class="notes-field">
              <span>{{ 'commercial.purchases.notes_label' | translate }}</span>
              <input type="text" class="compact-input" [ngModel]="notes()" (ngModelChange)="notes.set($event)" name="notes" [placeholder]="'commercial.purchases.notes_placeholder' | translate" />
            </label>
            <small class="stock-disclaimer">{{ 'commercial.purchases.no_stock_on_draft' | translate }}</small>
          </div>

          <div class="summary-right">
            <div class="sum-line">
              <span>{{ 'stock.receiving.create.order_total' | translate }} (HT)</span>
              <strong>{{ currencySvc.format(estimatedOrderTotal()) }}</strong>
            </div>
            <div class="sum-line">
              <span>{{ 'commercial.purchases.estimated_vat' | translate }} (19%)</span>
              <strong>{{ currencySvc.format(estimatedOrderVat()) }}</strong>
            </div>
            <div class="sum-line total">
              <span>{{ 'workspaces.purchases.total_ttc' | translate }}</span>
              <strong>{{ currencySvc.format(estimatedOrderTtc()) }}</strong>
            </div>
            <div class="editor-actions">
              <button smpButton variant="secondary" type="button" (click)="onCancel()">{{ 'common.cancel' | translate }}</button>
              <button smpButton variant="secondary" type="button" [disabled]="store.saving()" [loading]="store.saving()" (click)="submit(false)">
                {{ 'commercial.purchases.save_draft_btn' | translate }}
              </button>
              <button smpButton variant="primary" type="button" [disabled]="store.saving()" [loading]="store.saving()" (click)="submit(true)">
                {{ 'commercial.purchases.save_submit_btn' | translate }}
              </button>
            </div>
          </div>
        </section>
      </form>
    </div>
  `,
  styleUrls: ['../shared/stock-workflow-shared.css', '../shared/line-item-shared.css'],
  styles: [`
    :host { display: block; min-width: 0; }
    .po-editor form { display: grid; gap: 12px; }
    .editor-card { display: grid; gap: 12px; padding: 14px 16px; border-radius: var(--smp-radius-md); }
    .card-heading { display: flex; align-items: center; gap: 10px; padding-bottom: 10px; border-bottom: 1px solid var(--smp-border-soft); }
    .card-heading h2 { margin: 0; font-size: .96rem; font-weight: 800; color: var(--smp-text); }
    .card-heading small { display: block; font-size: .75rem; color: var(--smp-muted); }
    .sec-index { display: inline-grid; place-items: center; width: 28px; height: 28px; flex: 0 0 28px; border-radius: 8px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .76rem; font-weight: 800; }
    .draft-pill { margin-inline-start: auto; padding: 3px 9px; border-radius: 999px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); color: var(--smp-muted); font-size: .7rem; font-weight: 750; text-transform: uppercase; }
    .heading-action { margin-inline-start: auto; }

    .header-grid { display: grid; grid-template-columns: minmax(260px, 1.5fr) minmax(200px, 1.1fr) minmax(160px, .9fr) minmax(150px, .8fr); gap: 12px; align-items: start; }
    .supplier-select-row { display: flex; gap: 6px; align-items: center; }
    .supplier-select-row select { flex: 1; min-width: 0; height: 34px; padding: 0 9px; border: 1px solid var(--smp-border-strong); border-radius: var(--smp-radius-xs); background: var(--smp-surface); color: var(--smp-text); font: inherit; font-size: .84rem; }
    .compact-input { width: 100%; height: 34px; padding: 0 9px; border: 1px solid var(--smp-border-strong); border-radius: var(--smp-radius-xs); background: var(--smp-surface); color: var(--smp-text); font: inherit; font-size: .84rem; box-sizing: border-box; }
    .compact-input.num { text-align: end; font-variant-numeric: tabular-nums; }
    .compact-input:focus, .supplier-select-row select:focus { outline: none; border-color: var(--smp-primary); box-shadow: 0 0 0 2px var(--smp-primary-soft); }

    .supplier-status, .supplier-empty-state { margin: 6px 0 0; color: var(--smp-muted); font-size: .78rem; }
    .supplier-empty-state { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs); background: var(--smp-warning-soft); }
    .supplier-empty-state p { margin: 0; }
    .new-supplier-form { padding: 12px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-sm); background: var(--smp-surface-soft); }
    .new-supplier-form h4 { margin: 0 0 10px; font-size: .85rem; }
    .new-supplier-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .new-supplier-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; }

    /* Compact Single-Row Purchase Lines Table */
    .compact-lines-wrap { display: grid; gap: 0; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-sm); overflow: visible; }
    .cline-row { display: grid; grid-template-columns: minmax(220px, 2.2fr) minmax(115px, .85fr) minmax(78px, .55fr) minmax(96px, .68fr) minmax(105px, .72fr) 32px; gap: 8px; align-items: center; padding: 7px 10px; }
    .cline-row.head { background: var(--smp-surface-soft); border-bottom: 1px solid var(--smp-border); font-size: .68rem; font-weight: 750; text-transform: uppercase; letter-spacing: .04em; color: var(--smp-muted); padding-block: 7px; }
    .cline-row.head .num { text-align: end; }
    .cline-block { border-bottom: 1px solid var(--smp-border-soft); background: var(--smp-surface); }
    .cline-block:last-child { border-bottom: 0; }
    .product-cell { display: grid; gap: 2px; min-width: 0; }
    .picked-meta { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .picked-name { font-size: .72rem; color: var(--smp-muted); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .picked-sku { padding: 0 5px; border-radius: 4px; border: 1px solid var(--smp-border); background: var(--smp-surface-soft); color: var(--smp-muted); font-size: .66rem; font-weight: 700; }
    .unit-cell { display: flex; align-items: center; gap: 5px; min-width: 0; }
    .unit-cell app-unit-selector { flex: 1; min-width: 0; }
    .factor-chip { flex: 0 0 auto; padding: 2px 5px; border-radius: 4px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .67rem; font-weight: 750; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .cline-field { display: grid; min-width: 0; }
    .cline-total { text-align: end; font-variant-numeric: tabular-nums; min-width: 0; }
    .cline-total strong { font-size: .86rem; font-weight: 750; color: var(--smp-text); white-space: nowrap; }
    .remove-icon-btn { width: 28px; height: 28px; padding: 0; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs); background: transparent; color: var(--smp-muted); font-size: 1rem; line-height: 1; cursor: pointer; }
    .remove-icon-btn:hover:not(:disabled) { border-color: var(--smp-danger); color: var(--smp-danger); background: var(--smp-danger-soft); }
    .remove-icon-btn:disabled { opacity: .35; cursor: not-allowed; }
    .cline-hints { display: flex; flex-wrap: wrap; gap: 10px; padding: 0 10px 6px; }
    .line-hint { font-size: .72rem; color: var(--smp-primary); font-weight: 700; }
    .line-notice { font-size: .72rem; color: var(--smp-muted); }
    .line-error { font-size: .72rem; color: var(--smp-danger); font-weight: 600; }

    /* Summary & Actions Bar */
    .editor-summary { display: grid; grid-template-columns: minmax(220px, 1fr) minmax(300px, 420px); gap: 18px; align-items: end; padding: 14px 16px; border-radius: var(--smp-radius-md); }
    .summary-left { display: grid; gap: 8px; }
    .notes-field { display: grid; gap: 4px; }
    .notes-field span { font-size: .74rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; letter-spacing: .04em; }
    .stock-disclaimer { font-size: .74rem; color: var(--smp-muted); }
    .summary-right { display: grid; gap: 6px; }
    .sum-line { display: flex; justify-content: space-between; align-items: baseline; font-size: .84rem; color: var(--smp-muted); font-variant-numeric: tabular-nums; }
    .sum-line strong { color: var(--smp-text); font-weight: 700; }
    .sum-line.total { padding-top: 6px; border-top: 1px solid var(--smp-border); font-size: .96rem; font-weight: 800; color: var(--smp-text); }
    .sum-line.total strong { color: var(--smp-primary); font-size: 1.15rem; }
    .editor-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 8px; }

    .mobile-field-label { display: none; }
    :host-context(html[dir="rtl"]) .editor-card, :host-context(html[dir="rtl"]) .editor-summary { direction: rtl; }
    @media (max-width: 1120px) {
      .header-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .new-supplier-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 900px) {
      .cline-row.head { display: none; }
      .cline-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .cline-row .product-cell, .cline-row .unit-cell { grid-column: 1 / -1; }
      .mobile-field-label { display: block; margin-bottom: 2px; font-size: .68rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; }
      .editor-summary { grid-template-columns: 1fr; }
    }
    @media (max-width: 640px) {
      .header-grid, .new-supplier-grid { grid-template-columns: 1fr; }
      .supplier-select-row { flex-direction: column; align-items: stretch; }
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
  readonly expectedDate = signal('');
  readonly notes = signal('');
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

  readonly estimatedOrderVat = computed(() =>
    Math.round(this.estimatedOrderTotal() * 0.19 * 1000) / 1000,
  );

  readonly estimatedOrderTtc = computed(() =>
    Math.round((this.estimatedOrderTotal() + this.estimatedOrderVat()) * 1000) / 1000,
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

  submit(submitAfterCreate = false): void {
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
      expectedDate: this.expectedDate().trim() || undefined,
      notes: this.notes().trim() || undefined,
      lines: this.lines().filter(l => !this.isBlankLine(l)).map(l => ({
        productId: l.productId.trim(),
        unit: toBackendUnit(l.unit),
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
      })),
    }).subscribe({
      next: (result) => {
        if (!result) return;
        if (submitAfterCreate) {
          this.store.submitPurchaseOrder(result.id).subscribe(() => {
            void this.router.navigate(['/app/stock/receiving', result.id]);
          });
        } else {
          void this.router.navigate(['/app/stock/receiving', result.id]);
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
