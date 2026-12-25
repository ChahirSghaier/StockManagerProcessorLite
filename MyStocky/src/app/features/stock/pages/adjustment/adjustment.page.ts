import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { ProductRepository } from '../../../products/data/product.repository';
import {
  ProductSummary,
  getProductBaseUnit,
  getProductStockForUnit,
  getProductUnitFactorMap,
  toBackendUnit,
  toUiUnit,
} from '../../../products/models/product.model';
import { ProductCompositionService } from '../../../products/services/product-composition.service';
import { ToastService } from '../../../../core/services/toast.service';
import { focusFirstError } from '../../../../shared/forms/focus-first-error';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal.component';
import { ProductSelectorComponent } from '../../../../shared/business-selectors/product-selector/product-selector.component';
import { LocationSelectorComponent } from '../../../../shared/business-selectors/location-selector/location-selector.component';
import { AppQuantityFieldComponent } from '../../../../shared/ui/app-quantity-field.component';
import { AppFormActionsComponent } from '../../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../../shared/ui/app-validation-summary.component';
import { SmpFieldComponent } from '../../../../shared/ui/smp-field.component';
import { SmpButtonComponent } from '../../../../shared/ui/smp-button.component';
import { StockResumeComponent } from '../../components/stock-resume/stock-resume.component';
import { StockMovementStore } from '../../stores/stock-movement.store';
import { LocationStore } from '../../stores/location.store';
import { CanonicalFormError, mapBackendError } from '../../../../shared/forms/form-error.mapper';

const ADJUSTMENT_MOTIFS = [
  'CASSE',
  'PERTE',
  'VOL',
  'ERREUR_SAISIE',
  'INVENTAIRE',
  'PEREMPTION',
  'AUTRE',
] as const;

@Component({
  selector: 'app-stock-adjustment-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    ErrorStateComponent,
    SkeletonListComponent,
    EmptyStateComponent,
    ConfirmModalComponent,
    ProductSelectorComponent,
    LocationSelectorComponent,
    AppQuantityFieldComponent,
    AppFormActionsComponent,
    AppValidationSummaryComponent,
    SmpFieldComponent,
    SmpButtonComponent,
    StockResumeComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock_adjustment.eyebrow' | translate"
      [title]="'stock_adjustment.title' | translate"
      [description]="'stock_adjustment.description' | translate"
    >
      <a class="smp-action-secondary smp-action-sm" routerLink="/app/stock/audit">
        {{ 'stock_adjustment.open_audit' | translate }}
      </a>
      <a class="smp-action-ghost smp-action-sm" *ngIf="productId()" [routerLink]="['/app/products', productId()]">
        {{ 'stock_adjustment.back_to_product' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="4" />

    <app-error-state
      *ngIf="!loading() && error()"
      [title]="'stock_adjustment.error_title' | translate"
      [description]="error()!"
      [retryLabel]="'error.retry_btn' | translate"
      (retry)="retry()"
    />

    <section class="picker-card smp-card" *ngIf="!loading() && !productId() && !error()">
      <app-product-selector
        [title]="'stock_adjustment.pick_title' | translate"
        [description]="'stock_adjustment.pick_desc' | translate"
        [placeholder]="'products.business_search.placeholder' | translate"
        [inputName]="'adjustmentProductPicker'"
        (productSelected)="onProductSelected($event)"
      />
    </section>

    <ng-container *ngIf="!loading() && product() as p">
      <section class="workflow-layout">
        <form (ngSubmit)="submit($event)" novalidate>
          <nav class="wizard-progress" [attr.aria-label]="'common.progress' | translate">
            <p>{{ 'common.step_of' | translate: { current: currentStep() + 1, total: wizardSteps.length } }}</p>
            <ol class="wizard-steps">
              @for (step of wizardSteps; track step; let i = $index) {
                <li
                  [class.active]="currentStep() === i"
                  [class.completed]="currentStep() > i"
                  [attr.aria-current]="currentStep() === i ? 'step' : null"
                >
                  <span class="wizard-marker">{{ i + 1 }}</span>
                  <span>{{ step | translate }}</span>
                </li>
              }
            </ol>
            <div class="wizard-meter" role="progressbar"
              [attr.aria-valuemin]="1"
              [attr.aria-valuemax]="wizardSteps.length"
              [attr.aria-valuenow]="currentStep() + 1">
              <span [style.width.%]="((currentStep() + 1) / wizardSteps.length) * 100"></span>
            </div>
          </nav>

          <p class="wizard-error" role="alert" *ngIf="wizardError()">{{ wizardError() }}</p>

          <!-- Step 1: Product & Location -->
          <article class="workflow-step smp-card" *ngIf="currentStep() === 0">
            <div class="step-heading">
              <span class="step-index">1</span>
              <div>
                <h2 tabindex="-1">{{ 'stock_adjustment.step_target' | translate }}</h2>
                <p>{{ 'stock_adjustment.step_target_desc' | translate }}</p>
              </div>
            </div>

            <div class="product-context-row">
              <div class="product-context">
                <strong>{{ p.designation }}</strong>
                <span>{{ 'products.detail.sku_label' | translate }}: {{ p.reference || ('products.detail.not_provided' | translate) }}</span>
              </div>
              <button smpButton variant="outline" size="sm" type="button" (click)="changeProduct()">
                {{ 'stock_adjustment.change_product' | translate }}
              </button>
            </div>

            <div class="stock-current">
              <span class="smp-pill">{{ 'stock_adjustment.theoretical_stock' | translate }}</span>
              <span class="stock-big">{{ theoreticalDisplay() }} {{ selectedUnitLabel() }}</span>
              <small class="smp-hint" *ngIf="selectedLocation()">{{ selectedLocationLabel() }}</small>
            </div>

            <app-empty-state
              *ngIf="locations().length === 0"
              icon="LOC"
              [title]="'stock.movement.entry.no_location_title' | translate"
              [description]="'stock.movement.entry.no_location_desc' | translate"
            >
              <a class="smp-action-secondary smp-action-sm" routerLink="/app/stock/locations">
                {{ 'stock.movement.entry.create_location' | translate }}
              </a>
            </app-empty-state>

            <app-smp-field
              *ngIf="locations().length > 0"
              [label]="'stock_adjustment.location' | translate"
              [required]="true"
              [error]="fieldErrors()['location'] || null"
            >
              <app-location-selector
                [selectedCode]="selectedLocation()"
                [selectedLabel]="selectedLocationLabel()"
                [placeholder]="'stock_adjustment.select_location' | translate"
                [stockMap]="stockMap()"
                (locationSelected)="onLocationChange($event.code)"
              />
            </app-smp-field>
          </article>

          <!-- Step 2: Corrected quantity, discrepancy & mandatory justification -->
          <article class="workflow-step smp-card" *ngIf="currentStep() === 1">
            <div class="step-heading">
              <span class="step-index">2</span>
              <div>
                <h2 tabindex="-1">{{ 'stock_adjustment.step_correction' | translate }}</h2>
                <p>{{ 'stock_adjustment.step_correction_desc' | translate }}</p>
              </div>
            </div>

            <div class="adj-compare-grid">
              <div class="adj-metric">
                <span>{{ 'stock_adjustment.theoretical_stock' | translate }}</span>
                <strong>{{ theoreticalDisplay() }} {{ selectedUnitLabel() }}</strong>
              </div>
              <div class="adj-metric" [class.positive]="discrepancy() > 0" [class.negative]="discrepancy() < 0" [class.neutral]="discrepancy() === 0">
                <span>{{ 'stock_adjustment.discrepancy' | translate }}</span>
                <strong>{{ discrepancy() > 0 ? '+' : '' }}{{ formatQuantity(discrepancy()) }} {{ selectedUnitLabel() }}</strong>
              </div>
            </div>

            <app-quantity-field
              [product]="p"
              [quantity]="correctedQuantity()"
              [unit]="selectedUnit()"
              [label]="'stock_adjustment.corrected_quantity' | translate"
              [required]="true"
              [error]="fieldErrors()['quantity'] || null"
              [uid]="'adjustment'"
              (quantityChange)="onCorrectedQuantityChange($event)"
              (unitChange)="onUnitChange($event)"
            />

            <small class="smp-hint" *ngIf="conversionPreview()">{{ conversionPreview() }}</small>
            <small class="smp-hint error-text" role="alert" *ngIf="unitConversionUnavailable()">
              {{ 'products.unit_config.conversion_unavailable' | translate }}
            </small>

            <div class="form-row">
              <app-smp-field
                class="form-group"
                [label]="'stock_adjustment.motif' | translate"
                [required]="true"
                [error]="fieldErrors()['motif'] || null"
                errorId="adj-motif-error"
              >
                <select
                  class="smp-input"
                  name="adjMotif"
                  [ngModel]="motif()"
                  (ngModelChange)="onMotifChange($event)"
                  [attr.aria-invalid]="!!fieldErrors()['motif']"
                  [attr.aria-describedby]="fieldErrors()['motif'] ? 'adj-motif-error' : null"
                >
                  <option value="">{{ 'stock_adjustment.select_motif' | translate }}</option>
                  @for (m of motifs; track m) {
                    <option [value]="m">{{ ('stock_adjustment.motif_' + m.toLowerCase()) | translate }}</option>
                  }
                </select>
              </app-smp-field>

              <app-smp-field
                class="form-group"
                [label]="'stock_adjustment.reference' | translate"
              >
                <input
                  class="smp-input"
                  name="adjReference"
                  [ngModel]="referenceNumber()"
                  (ngModelChange)="referenceNumber.set($event)"
                  [placeholder]="'stock_adjustment.reference_ph' | translate"
                />
              </app-smp-field>
            </div>

            <app-smp-field
              [label]="'stock_adjustment.justification' | translate"
              [required]="true"
              [error]="fieldErrors()['justification'] || null"
              errorId="adj-justification-error"
            >
              <textarea
                class="smp-input adj-textarea"
                name="adjJustification"
                rows="3"
                [ngModel]="justification()"
                (ngModelChange)="onJustificationChange($event)"
                [placeholder]="'stock_adjustment.justification_ph' | translate"
                [attr.aria-invalid]="!!fieldErrors()['justification']"
                [attr.aria-describedby]="fieldErrors()['justification'] ? 'adj-justification-error' : null"
              ></textarea>
            </app-smp-field>
          </article>

          <!-- Step 3: Review & confirm -->
          <article class="workflow-step smp-card" *ngIf="currentStep() === 2">
            <div class="step-heading">
              <span class="step-index">3</span>
              <div>
                <h2 tabindex="-1">{{ 'stock_adjustment.step_review' | translate }}</h2>
                <p>{{ 'stock_adjustment.step_review_desc' | translate }}</p>
              </div>
            </div>

            <button smpButton variant="secondary" size="sm" type="button" class="wizard-review-back" (click)="previousStep()">
              {{ 'common.previous' | translate }}
            </button>

            <app-validation-summary [errors]="globalErrors()" />

            <app-stock-resume
              [beforeQty]="theoreticalQty()"
              [variationQty]="discrepancy()"
              [afterQty]="correctedQuantity()"
              [unit]="selectedUnitLabel()"
              tone="orange"
            />

            <dl class="summary-grid">
              <div>
                <dt>{{ 'stock_adjustment.location' | translate }}</dt>
                <dd>{{ selectedLocationLabel() }}</dd>
              </div>
              <div>
                <dt>{{ 'stock_adjustment.motif' | translate }}</dt>
                <dd>{{ motif() ? (('stock_adjustment.motif_' + motif().toLowerCase()) | translate) : '—' }}</dd>
              </div>
              <div *ngIf="referenceNumber().trim()">
                <dt>{{ 'stock_adjustment.reference' | translate }}</dt>
                <dd>{{ referenceNumber().trim() }}</dd>
              </div>
              <div>
                <dt>{{ 'stock_adjustment.justification' | translate }}</dt>
                <dd>{{ justification().trim() }}</dd>
              </div>
              <div *ngIf="conversionPreview()">
                <dt>{{ 'stock_adjustment.conversion_label' | translate }}</dt>
                <dd>{{ conversionPreview() }}</dd>
              </div>
            </dl>

            <app-form-actions
              [cancelLabel]="'common.cancel' | translate"
              [submitLabel]="'stock_adjustment.submit_btn' | translate"
              [disabled]="!canSubmit()"
              [loading]="submitting()"
              submitVariant="warning"
              (cancel)="onCancel()"
            />
          </article>

          <div class="wizard-navigation" *ngIf="currentStep() < 2">
            <button smpButton variant="secondary" type="button" *ngIf="currentStep() > 0" (click)="previousStep()">
              {{ 'common.previous' | translate }}
            </button>
            <span class="wizard-navigation-spacer"></span>
            <button smpButton variant="primary" type="button" [disabled]="submitting()" (click)="nextStep()">
              {{ 'common.next' | translate }}
            </button>
          </div>
        </form>
      </section>
    </ng-container>

    <section class="smp-card success-panel" *ngIf="lastMovementId()">
      <div>
        <strong>{{ 'stock_adjustment.success_title' | translate }}</strong>
        <p>{{ 'stock_adjustment.success_desc' | translate: { id: lastMovementId() } }}</p>
      </div>
      <div class="success-actions">
        <a class="smp-action-primary smp-action-sm" routerLink="/app/stock/audit">
          {{ 'stock_adjustment.view_in_audit' | translate }}
        </a>
        <button smpButton variant="secondary" size="sm" type="button" (click)="resetForNew()">
          {{ 'stock_adjustment.new_adjustment' | translate }}
        </button>
      </div>
    </section>

    <app-confirm-modal
      [isOpen]="showConfirm()"
      [title]="'stock_adjustment.confirm_title' | translate"
      [message]="confirmSentence()"
      [confirmLabel]="'stock_adjustment.confirm_btn' | translate"
      [cancelLabel]="'common.cancel' | translate"
      tone="warning"
      [processing]="submitting()"
      (confirm)="confirmAdjustment()"
      (cancel)="showConfirm.set(false)"
    />
  `,
  styleUrls: ['../shared/stock-workflow-shared.css'],
  styles: [`
    :host { --smp-step-accent: var(--smp-warning); --smp-step-accent-soft: var(--smp-warning-soft); }
    .product-context-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid var(--smp-border-soft); padding-bottom: 12px; }
    .product-context-row .product-context { border-bottom: none; padding-bottom: 0; }
    .adj-compare-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .adj-metric { border: 1px solid var(--smp-border); border-radius: 8px; padding: 12px; background: var(--smp-surface-soft); display: grid; gap: 4px; }
    .adj-metric span { font-size: var(--smp-text-xs); font-weight: 700; color: var(--smp-muted); text-transform: uppercase; }
    .adj-metric strong { font-size: 1.25rem; font-weight: 800; }
    .adj-metric.positive { background: var(--smp-success-soft); border-color: color-mix(in srgb, var(--smp-success) 35%, var(--smp-border)); }
    .adj-metric.positive strong { color: var(--smp-success-deep); }
    .adj-metric.negative { background: var(--smp-danger-soft); border-color: color-mix(in srgb, var(--smp-danger) 35%, var(--smp-border)); }
    .adj-metric.negative strong { color: var(--smp-danger); }
    .adj-metric.neutral strong { color: var(--smp-muted); }
    .adj-textarea { min-height: 78px; resize: vertical; font-weight: 500; }
    .error-text { color: var(--smp-danger); }
    .success-panel { max-width: 720px; margin-top: 16px; padding: 16px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; border-inline-start: 4px solid var(--smp-success); }
    .success-panel p { margin: 4px 0 0; font-size: var(--smp-text-sm); color: var(--smp-muted); }
    .success-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    @media (max-width: 600px) { .adj-compare-grid { grid-template-columns: 1fr; } }
  `],
})
export class StockAdjustmentPage implements OnInit {
  private readonly hostElement = inject(ElementRef<HTMLElement>, { optional: true });
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly repository = inject(ProductRepository);
  private readonly movementStore = inject(StockMovementStore);
  readonly locationStore = inject(LocationStore);
  private readonly toast = inject(ToastService);
  private readonly composition = inject(ProductCompositionService);

  readonly motifs = ADJUSTMENT_MOTIFS;
  readonly wizardSteps = [
    'stock_adjustment.wizard_target',
    'stock_adjustment.wizard_correction',
    'stock_adjustment.wizard_review',
  ];

  readonly productId = signal('');
  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly showConfirm = signal(false);
  readonly currentStep = signal(0);
  readonly wizardError = signal<string | null>(null);
  readonly lastMovementId = signal<string | null>(null);

  readonly selectedLocation = signal('');
  readonly selectedUnit = signal('');
  readonly correctedQuantity = signal<number>(0);
  readonly motif = signal('');
  readonly referenceNumber = signal('');
  readonly justification = signal('');
  readonly backendError = signal<CanonicalFormError | null>(null);

  readonly locations = computed(() => this.locationStore.activeLocations());
  readonly baseUnit = computed(() => getProductBaseUnit(this.product()));
  readonly selectedUnitLabel = computed(() => this.translate.instant(this.selectedUnit() || this.baseUnit()));

  readonly unitConversionUnavailable = computed(() => {
    const p = this.product();
    const unit = this.selectedUnit() || this.baseUnit();
    if (!p) return false;
    if (!p.unitHierarchy) return toUiUnit(unit) !== toUiUnit(this.baseUnit());
    return getProductUnitFactorMap(p)[toUiUnit(unit)] == null;
  });

  readonly theoreticalQty = computed(() => {
    const p = this.product();
    if (!p) return 0;
    const stock = getProductStockForUnit(p, this.selectedUnit() || this.baseUnit());
    const loc = this.selectedLocation();
    if (loc && stock?.locations?.length) {
      const line = stock.locations.find(item => item.code.toLowerCase() === loc.toLowerCase());
      return Number(line?.quantity ?? 0);
    }
    if (stock?.totalQuantity != null) return Number(stock.totalQuantity);
    return toUiUnit(this.selectedUnit() || this.baseUnit()) === toUiUnit(this.baseUnit())
      ? Number(p.stockTotal ?? 0)
      : 0;
  });

  readonly theoreticalDisplay = computed(() => this.unitConversionUnavailable()
    ? '—'
    : this.formatQuantity(this.theoreticalQty()));

  readonly discrepancy = computed(() =>
    Math.round((Number(this.correctedQuantity() ?? 0) - this.theoreticalQty()) * 1e6) / 1e6
  );

  readonly stockMap = computed(() => {
    const p = this.product();
    if (!p) return null;
    const stock = getProductStockForUnit(p, this.selectedUnit() || this.baseUnit());
    if (!stock?.locations?.length) return null;
    return Object.fromEntries(stock.locations.map(l => [l.code, l.quantity]));
  });

  readonly conversionPreview = computed(() => {
    const p = this.product();
    const unit = this.selectedUnit() || this.baseUnit();
    const baseUnit = this.baseUnit();
    if (!p || toUiUnit(unit) === toUiUnit(baseUnit)) return '';
    const factor = this.composition.getBaseFactor(p.unitHierarchy?.rules ?? [], unit, baseUnit);
    if (factor == null) return '';
    const diffBase = this.discrepancy() * factor;
    return this.translate.instant('stock_adjustment.conversion_preview', {
      factor: this.formatQuantity(factor),
      unit: this.translate.instant(unit),
      baseUnit: this.translate.instant(baseUnit),
      deltaBase: `${diffBase > 0 ? '+' : ''}${this.formatQuantity(diffBase)}`,
    });
  });

  readonly globalErrors = computed(() => {
    const be = this.backendError();
    return be && !be.field ? [this.translate.instant(be.messageKey)] : [];
  });

  readonly fieldErrors = computed(() => {
    const errors: Record<string, string> = {};
    if (!this.selectedLocation()) {
      errors['location'] = this.translate.instant('stock_adjustment.location_required');
    }
    const val = Number(this.correctedQuantity());
    if (!Number.isFinite(val) || val < 0) {
      errors['quantity'] = this.translate.instant('stock_adjustment.quantity_invalid');
    } else if (this.discrepancy() === 0) {
      errors['quantity'] = this.translate.instant('stock_adjustment.no_discrepancy');
    }
    if (!this.motif()) {
      errors['motif'] = this.translate.instant('stock_adjustment.motif_required');
    }
    if (this.justification().trim().length < 3) {
      errors['justification'] = this.translate.instant('stock_adjustment.justification_required');
    }
    const be = this.backendError();
    if (be?.field) errors[be.field] = this.translate.instant(be.messageKey);
    return errors;
  });

  readonly canSubmit = computed(() =>
    Boolean(this.productId()) &&
    !this.unitConversionUnavailable() &&
    Object.keys(this.fieldErrors()).length === 0 &&
    !this.submitting()
  );

  readonly confirmSentence = computed(() => {
    const p = this.product();
    return this.translate.instant('stock_adjustment.confirm_sentence', {
      product: p?.designation || '',
      location: this.selectedLocationLabel(),
      before: this.formatQuantity(this.theoreticalQty()),
      after: this.formatQuantity(this.correctedQuantity()),
      delta: `${this.discrepancy() > 0 ? '+' : ''}${this.formatQuantity(this.discrepancy())}`,
      unit: this.selectedUnitLabel(),
    });
  });

  private readonly defaultSelectionEffect = effect(() => {
    const locs = this.locations();
    const cur = this.selectedLocation();
    if (cur && locs.length > 0 && !locs.some(l => l.code === cur)) {
      this.selectedLocation.set('');
      return;
    }
    if (!cur && locs.length === 1) {
      this.selectedLocation.set(locs[0].code);
    }
  }, { allowSignalWrites: true });

  ngOnInit(): void {
    const pid = this.route.snapshot.queryParamMap.get('productId') || '';
    const loc = this.route.snapshot.queryParamMap.get('locationCode') || '';
    if (loc) this.selectedLocation.set(loc);
    if (pid) {
      this.productId.set(pid);
      this.loadProduct(pid);
    }
    this.locationStore.loadActive();
  }

  onProductSelected(product: ProductSummary): void {
    this.lastMovementId.set(null);
    this.currentStep.set(0);
    this.wizardError.set(null);
    this.productId.set(product.id);
    this.error.set(null);
    this.selectedUnit.set('');
    this.motif.set('');
    this.referenceNumber.set('');
    this.justification.set('');
    this.loadProduct(product.id);
  }

  changeProduct(): void {
    this.productId.set('');
    this.product.set(null);
    this.lastMovementId.set(null);
    this.currentStep.set(0);
  }

  onLocationChange(code: string): void {
    this.wizardError.set(null);
    this.selectedLocation.set(code);
    this.correctedQuantity.set(this.theoreticalQty());
  }

  onCorrectedQuantityChange(qty: number): void {
    this.wizardError.set(null);
    this.correctedQuantity.set(Number(qty ?? 0));
  }

  onUnitChange(unit: string): void {
    this.wizardError.set(null);
    this.selectedUnit.set(unit);
    this.correctedQuantity.set(this.theoreticalQty());
  }

  onMotifChange(m: string): void {
    this.wizardError.set(null);
    this.motif.set(m);
  }

  onJustificationChange(text: string): void {
    this.wizardError.set(null);
    this.justification.set(text);
  }

  retry(): void {
    const pid = this.productId();
    if (pid) this.loadProduct(pid);
  }

  nextStep(): void {
    if (this.submitting() || this.currentStep() >= this.wizardSteps.length - 1) return;
    const errs = this.fieldErrors();
    let msg: string | null = null;
    if (this.currentStep() === 0) {
      msg = errs['location'] ?? null;
    } else if (this.unitConversionUnavailable()) {
      msg = this.translate.instant('products.unit_config.conversion_unavailable');
    } else {
      msg = errs['quantity'] ?? errs['motif'] ?? errs['justification'] ?? null;
    }
    this.wizardError.set(msg);
    if (msg) {
      focusFirstError();
      return;
    }
    this.currentStep.update(s => s + 1);
    setTimeout(() => {
      const h = this.hostElement?.nativeElement.querySelector('.workflow-step h2') as HTMLElement | null;
      h?.focus();
    });
  }

  previousStep(): void {
    if (this.submitting()) return;
    this.wizardError.set(null);
    this.currentStep.update(s => Math.max(0, s - 1));
  }

  onCancel(): void {
    void this.router.navigate(['/app/stock/dashboard']);
  }

  submit(event?: Event): void {
    event?.preventDefault();
    if (this.currentStep() !== 2 || !this.canSubmit()) {
      focusFirstError();
      return;
    }
    this.backendError.set(null);
    this.showConfirm.set(true);
  }

  confirmAdjustment(): void {
    const pid = this.productId();
    if (!this.canSubmit() || !pid) {
      this.showConfirm.set(false);
      return;
    }
    this.submitting.set(true);
    this.backendError.set(null);
    this.movementStore.adjustment({
      productId: pid,
      locationCode: this.selectedLocation(),
      correctedQuantity: Number(this.correctedQuantity()),
      unit: toBackendUnit(this.selectedUnit() || this.baseUnit()),
      reason: this.motif(),
      referenceNumber: this.referenceNumber().trim() || undefined,
      notes: this.justification().trim(),
      idempotencyKey: crypto.randomUUID(),
    }).pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: (res) => {
        this.showConfirm.set(false);
        this.lastMovementId.set(res.movementId || 'OK');
        this.toast.success(this.translate.instant('stock_adjustment.success_toast'));
        this.loadProduct(pid);
      },
      error: (err: unknown) => {
        this.showConfirm.set(false);
        this.backendError.set(mapBackendError(err, 'stock_adjustment.submit_error'));
        this.toast.error(this.translate.instant(this.backendError()?.messageKey ?? 'stock_adjustment.submit_error'));
        focusFirstError();
      },
    });
  }

  resetForNew(): void {
    this.lastMovementId.set(null);
    this.currentStep.set(0);
    this.motif.set('');
    this.referenceNumber.set('');
    this.justification.set('');
    this.correctedQuantity.set(this.theoreticalQty());
  }

  selectedLocationLabel(): string {
    const code = this.selectedLocation();
    if (!code) return '';
    return this.locations().find(l => l.code === code)?.label || code;
  }

  formatQuantity(value: number): string {
    const locale = this.translate.currentLang === 'fr' ? 'fr-FR' : this.translate.currentLang === 'ar' ? 'ar-TN-u-nu-latn' : 'en-US';
    return Number(value || 0).toLocaleString(locale, { maximumFractionDigits: 3 });
  }

  private loadProduct(productId: string): void {
    this.loading.set(true);
    this.repository.getById(productId).pipe(
      catchError(() => {
        this.error.set(this.translate.instant('stock_adjustment.product_error'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe((p) => {
      if (p) {
        this.product.set(p);
        if (!this.selectedUnit()) {
          this.selectedUnit.set(getProductBaseUnit(p));
        }
        this.correctedQuantity.set(this.theoreticalQty());
      } else {
        this.error.set(this.translate.instant('stock_adjustment.product_error'));
      }
    });
  }
}
