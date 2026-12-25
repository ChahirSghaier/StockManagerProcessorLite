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
import { ToastService } from '../../../../core/services/toast.service';
import { focusFirstError } from '../../../../shared/forms/focus-first-error';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { StockResumeComponent } from '../../components/stock-resume/stock-resume.component';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal.component';
import { StockMovementStore } from '../../stores/stock-movement.store';
import { LocationStore } from '../../stores/location.store';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ProductSelectorComponent } from '../../../../shared/business-selectors/product-selector/product-selector.component';
import { LocationSelectorComponent } from '../../../../shared/business-selectors/location-selector/location-selector.component';
import { AppQuantityFieldComponent } from '../../../../shared/ui/app-quantity-field.component';
import { AppFormActionsComponent } from '../../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../../shared/ui/app-validation-summary.component';
import { SmpFieldComponent } from '../../../../shared/ui/smp-field.component';
import { SmpButtonComponent } from '../../../../shared/ui/smp-button.component';
import { CanonicalFormError, mapBackendError } from '../../../../shared/forms/form-error.mapper';

@Component({
  selector: 'app-stock-exit-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SkeletonListComponent,
    StockResumeComponent, EmptyStateComponent, ProductSelectorComponent,
    ConfirmModalComponent, LocationSelectorComponent, AppQuantityFieldComponent,
    AppFormActionsComponent, AppValidationSummaryComponent, SmpFieldComponent, SmpButtonComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.movement.exit.eyebrow' | translate"
      [title]="'stock.movement.exit.title' | translate"
      [description]="'stock.movement.exit.description' | translate"
    >
      <a class="smp-action-outline smp-action-sm" routerLink="/app/stock/audit">
        {{ 'stock_audit.title' | translate }}
      </a>
      <a class="smp-action-secondary smp-action-sm" *ngIf="productId()" [routerLink]="['/app/products', productId()]">
        {{ 'stock.movement.exit.back_to_product' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="4" />

    <app-error-state
      *ngIf="!loading() && error()"
      [title]="'stock.movement.exit.error_title' | translate"
      [description]="error()!"
      [retryLabel]="'error.retry_btn' | translate"
      (retry)="retry()"
    />

    <section class="picker-card smp-card" *ngIf="!loading() && !productId() && !error()">
      <app-product-selector
        [title]="'stock.movement.exit.pick_title' | translate"
        [description]="'stock.movement.exit.pick_desc' | translate"
        [placeholder]="'products.business_search.placeholder' | translate"
        [inputName]="'exitProductPicker'"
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
              <li [class.active]="currentStep() === i" [class.completed]="currentStep() > i" [attr.aria-current]="currentStep() === i ? 'step' : null">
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
        <p class="wizard-error" role="alert" *ngIf="wizardError()">{{ wizardError() }}</p>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 0">
          <div class="step-heading">
            <span class="step-index">1</span>
            <div>
              <h2 tabindex="-1">{{ 'stock.movement.exit.step_product' | translate }}</h2>
              <p>{{ 'stock.movement.exit.step_product_desc' | translate }}</p>
            </div>
          </div>

          <div class="product-context">
            <strong>{{ p.designation }}</strong>
            <span>{{ 'products.detail.sku_label' | translate }}: {{ p.reference || ('products.detail.not_provided' | translate) }}</span>
          </div>

          <div class="stock-current" [class.stock-zero]="stockBefore() <= 0">
            <span class="smp-pill">{{ 'stock.movement.exit.available_title' | translate }}</span>
            <span class="stock-big">{{ stockBeforeDisplay() }} {{ selectedUnitLabel() }}</span>
          </div>
          <small class="smp-hint" role="alert" *ngIf="unitConversionUnavailable()">
            {{ 'products.unit_config.conversion_unavailable' | translate }}
          </small>
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 0">
          <div class="step-heading">
            <div>
              <h2 tabindex="-1">{{ 'stock.movement.exit.step_destination' | translate }}</h2>
              <p>{{ 'stock.movement.exit.step_destination_desc' | translate }}</p>
            </div>
          </div>

          <app-empty-state
            *ngIf="locations().length === 0"
            icon="LOC"
            [title]="'stock.movement.exit.no_location_title' | translate"
            [description]="'stock.movement.exit.no_location_desc' | translate"
          />

          <app-smp-field
            *ngIf="locations().length > 0"
            [label]="'stock.movement.exit.location' | translate"
            [required]="true"
            [error]="fieldErrors()['location'] || null"
          >
            <app-location-selector
              [selectedCode]="selectedLocation()"
              [selectedLabel]="selectedLocationLabel()"
              [placeholder]="'stock.movement.exit.select_location' | translate"
              [stockMap]="stockMap()"
              (locationSelected)="onLocationChange($event)">
            </app-location-selector>
          </app-smp-field>

          <small class="smp-hint" *ngIf="selectedLocation()">{{ 'stock.movement.exit.location_stock_hint' | translate: { stock: stockBeforeDisplay(), unit: selectedUnitLabel() } }}</small>

          <div class="form-row">
            <app-smp-field [label]="'stock.movement.exit.motif' | translate" [required]="true" [error]="fieldErrors()['motif'] || null" errorId="exit-motif-error">
              <select class="smp-input" name="exitMotif" [ngModel]="selectedMotif()" (ngModelChange)="onMotifChange($event)"
                [attr.aria-invalid]="!!fieldErrors()['motif']" [attr.aria-describedby]="fieldErrors()['motif'] ? 'exit-motif-error' : null">
                <option value="" disabled>{{ 'stock.movement.exit.select_motif' | translate }}</option>
                <option *ngFor="let motif of motifs" [value]="motif">{{ motifLabel(motif) }}</option>
              </select>
            </app-smp-field>
            <app-smp-field [label]="'stock.movement.exit.date' | translate" [required]="true" [error]="fieldErrors()['date'] || null" errorId="exit-date-error">
              <input class="smp-input" type="date" name="exitMovementDate" [ngModel]="movementDate()" (ngModelChange)="onMovementDateChange($event)"
                [attr.aria-invalid]="!!fieldErrors()['date']" [attr.aria-describedby]="fieldErrors()['date'] ? 'exit-date-error' : null" />
            </app-smp-field>
          </div>
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 1">
          <div class="step-heading">
            <span class="step-index">2</span>
            <div>
              <h2 tabindex="-1">{{ 'stock.movement.exit.step_quantity' | translate }}</h2>
              <p>{{ 'stock.movement.exit.step_quantity_desc' | translate }}</p>
            </div>
          </div>

          <app-quantity-field
            [product]="p"
            [quantity]="quantity()"
            [unit]="selectedUnit()"
            [label]="'stock.movement.exit.quantity' | translate"
            [required]="true"
            [error]="fieldErrors()['quantity'] || null"
            [availableQuantityInBase]="stockBeforeInBase()"
            [uid]="'exit'"
            (quantityChange)="onQuantityChange($event)"
            (unitChange)="onUnitChange($event)">
          </app-quantity-field>

          <app-smp-field [label]="'stock.movement.exit.destination_ref' | translate">
            <input class="smp-input" name="exitDestinationRef" [ngModel]="destinationReference()" (ngModelChange)="destinationReference.set($event)" [placeholder]="'stock.movement.exit.destination_ref_ph' | translate" />
          </app-smp-field>

          <app-smp-field [label]="'stock.movement.exit.notes' | translate">
            <input class="smp-input" name="exitNotes" [ngModel]="notes()" (ngModelChange)="notes.set($event)" [placeholder]="'stock.movement.exit.notes_ph' | translate" />
          </app-smp-field>
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 2">
          <div class="step-heading">
            <span class="step-index">3</span>
            <div>
              <h2 tabindex="-1">{{ 'stock.movement.exit.step_summary' | translate }}</h2>
              <p>{{ 'stock.movement.exit.step_summary_desc' | translate }}</p>
            </div>
          </div>

          <button smpButton variant="secondary" type="button" class="wizard-review-back" (click)="previousStep()">
            {{ 'common.previous' | translate }}
          </button>
          <app-validation-summary [errors]="globalErrors()" />

          <app-stock-resume
            [beforeQty]="stockBefore()"
            [variationQty]="variationQty()"
            [afterQty]="stockAfter()"
            [unit]="baseUnitLabel()"
            tone="red"
          />

          <dl class="summary-grid">
            <div>
              <dt>{{ 'stock.movement.exit.summary_location' | translate }}</dt>
              <dd>{{ selectedLocationLabel() || ('stock.movement.exit.select_location' | translate) }}</dd>
            </div>
            <div>
              <dt>{{ 'stock.movement.exit.summary_motif' | translate }}</dt>
              <dd>{{ selectedMotif() ? motifLabel(selectedMotif()) : ('stock.movement.exit.select_motif' | translate) }}</dd>
            </div>
            <div>
              <dt>{{ 'stock.movement.exit.summary_date' | translate }}</dt>
              <dd>{{ movementDate() || '-' }}</dd>
            </div>
          </dl>

          <app-form-actions
            [cancelLabel]="'common.cancel' | translate"
            [submitLabel]="'stock.movement.exit.submit_btn' | translate"
            [disabled]="!canSubmit()"
            [loading]="submitting()"
            [submitVariant]="'danger'"
            (cancel)="onCancel()">
          </app-form-actions>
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

    <app-confirm-modal
      [isOpen]="showConfirm()"
      [title]="'stock.movement.exit.confirm_title' | translate"
      [message]="confirmSummary()"
      [confirmLabel]="'stock.movement.exit.confirm_btn' | translate"
      [cancelLabel]="'stock.movement.exit.cancel_confirm_btn' | translate"
      tone="danger"
      [processing]="submitting()"
      (confirm)="confirmExit()"
      (cancel)="showConfirm.set(false)"
    />
  `,
  styleUrls: ['../shared/stock-workflow-shared.css'],
  styles: [`
    :host { --smp-step-accent: var(--smp-danger); --smp-step-accent-soft: var(--smp-danger-soft); }
  `],
})
export class StockExitPage implements OnInit {
  private readonly hostElement = inject(ElementRef<HTMLElement>, { optional: true });
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly repository = inject(ProductRepository);
  readonly movementStore = inject(StockMovementStore);
  readonly locationStore = inject(LocationStore);
  private readonly toast = inject(ToastService);

  readonly productId = signal<string>('');
  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly showConfirm = signal(false);
  readonly currentStep = signal(0);
  readonly wizardError = signal<string | null>(null);
  readonly wizardSteps = [
    'stock.movement.exit.wizard_location_details',
    'stock.movement.exit.wizard_quantity',
    'stock.movement.exit.wizard_review',
  ];

  readonly selectedLocation = signal('');
  readonly selectedUnit = signal('');
  readonly selectedMotif = signal('');
  readonly quantity = signal<number>(0);
  readonly destinationReference = signal('');
  readonly movementDate = signal(this.todayIsoDate());
  readonly notes = signal('');

  readonly motifs = ['CASSE', 'PERIME', 'CONSOMMATION_INTERNE', 'DON', 'PERTE', 'AUTRE'];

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
    if (!this.selectedLocation()) {
      errors['location'] = this.translate.instant('stock.movement.exit.location_required');
    }
    if (!this.selectedMotif()) {
      errors['motif'] = this.translate.instant('stock.movement.exit.motif_required');
    }
    if (!this.movementDate()) {
      errors['date'] = this.translate.instant('stock.movement.exit.date_required');
    }
    const qty = Number(this.quantity() || 0);
    if (!qty || qty <= 0) {
      errors['quantity'] = this.translate.instant('stock.movement.exit.quantity_required');
    } else if (qty > this.stockBefore()) {
      errors['quantity'] = this.translate.instant('stock.movement.exit.quantity_exceeds_stock', {
        max: this.stockBeforeDisplay(),
        unit: this.selectedUnitLabel(),
      });
    }
    const be = this.backendError();
    if (be?.field) {
      errors[be.field] = this.translate.instant(be.messageKey);
    }
    return errors;
  });

  readonly locations = computed(() => this.locationStore.activeLocations());

  readonly baseUnit = computed(() => getProductBaseUnit(this.product()));

  readonly baseUnitLabel = computed(() => this.translate.instant(this.baseUnit()));

  readonly selectedUnitLabel = computed(() => this.translate.instant(this.selectedUnit() || this.baseUnit()));

  readonly unitConversionUnavailable = computed(() => {
    const p = this.product();
    const unit = this.selectedUnit() || this.baseUnit();
    if (!p) return false;
    if (!p.unitHierarchy) return toUiUnit(unit) !== toUiUnit(this.baseUnit());
    return getProductUnitFactorMap(p)[toUiUnit(unit)] == null;
  });

  readonly stockBefore = computed(() => this.availableStockAtSelectedLocation());

  readonly stockBeforeDisplay = computed(() => this.unitConversionUnavailable()
    ? '—'
    : this.formatQuantity(this.stockBefore()));

  readonly stockBeforeInBase = computed(() => {
    const p = this.product();
    if (!p) return 0;
    return Number(p.stockTotal ?? 0);
  });

  readonly stockMap = computed(() => {
    const p = this.product();
    if (!p) return null;
    const stock = getProductStockForUnit(p, this.selectedUnit() || this.baseUnit());
    if (!stock?.locations?.length) return null;
    return Object.fromEntries(stock.locations.map(l => [l.code, l.quantity]));
  });

  readonly variationQty = computed(() => -(this.quantity()));

  readonly stockAfter = computed(() => Math.max(0, this.stockBefore() - this.quantity()));

  readonly validationMessage = computed(() => {
    const p = this.product();
    const qty = Number(this.quantity() || 0);
    if (!this.productId()) return this.translate.instant('stock.movement.exit.missing_product');
    if (p && p.active === false) return this.translate.instant('stock.movement.exit.product_inactive');
    if (!this.selectedLocation()) return this.translate.instant('stock.movement.exit.location_required');
    if (!this.selectedUnit()) return this.translate.instant('stock.movement.exit.unit_required');
    if (this.unitConversionUnavailable()) {
      return this.translate.instant('products.unit_config.conversion_unavailable');
    }
    if (!this.selectedMotif()) return this.translate.instant('stock.movement.exit.motif_required');
    if (!this.movementDate()) return this.translate.instant('stock.movement.exit.date_required');
    if (!qty || qty <= 0) return this.translate.instant('stock.movement.exit.quantity_required');
    if (this.stockBefore() <= 0) return this.translate.instant('stock.movement.exit.no_stock_available');
    if (qty > this.stockBefore()) {
      return this.translate.instant('stock.movement.exit.quantity_exceeds_stock', {
        max: this.stockBeforeDisplay(),
        unit: this.selectedUnitLabel(),
      });
    }
    return '';
  });

  readonly canSubmit = computed(() => !this.validationMessage() && !this.submitting());

  private readonly defaultSelectionEffect = effect(() => {
    const locations = this.locations();
    const currentLocation = this.selectedLocation();
    const locationCodes = new Set(locations.map(loc => loc.code));
    if (currentLocation && locations.length > 0 && !locationCodes.has(currentLocation)) {
      this.selectedLocation.set('');
    }
  }, { allowSignalWrites: true });

  private formatLocale(): string {
    switch (this.translate.currentLang) {
      case 'fr': return 'fr-FR';
      case 'ar': return 'ar-TN-u-nu-latn';
      default: return 'en-US';
    }
  }

  private formatQuantity(value: number): string {
    return Number(value || 0).toLocaleString(this.formatLocale(), { maximumFractionDigits: 3 });
  }

  ngOnInit(): void {
    const pid = this.route.snapshot.queryParamMap.get('productId') || '';
    if (pid) {
      this.productId.set(pid);
      this.loadProduct(pid);
    }
    this.locationStore.loadActive();
  }

  onProductSelected(product: ProductSummary): void {
    this.currentStep.set(0);
    this.wizardError.set(null);
    this.productId.set(product.id);
    this.error.set(null);
    this.selectedUnit.set('');
    this.selectedMotif.set('');
    this.quantity.set(0);
    this.destinationReference.set('');
    this.notes.set('');
    this.loadProduct(product.id);
  }

  retry(): void {
    const pid = this.productId();
    if (pid) this.loadProduct(pid);
  }

  onLocationChange(event: { code: string; label: string }): void {
    this.wizardError.set(null);
    this.selectedLocation.set(event.code);
  }

  onQuantityChange(qty: number): void {
    this.wizardError.set(null);
    this.quantity.set(qty);
  }

  onUnitChange(unit: string): void {
    this.wizardError.set(null);
    this.selectedUnit.set(unit);
  }

  onMotifChange(motif: string): void {
    this.wizardError.set(null);
    this.selectedMotif.set(motif);
  }

  onMovementDateChange(date: string): void {
    this.wizardError.set(null);
    this.movementDate.set(date);
  }

  nextStep(): void {
    if (this.submitting() || this.currentStep() >= this.wizardSteps.length - 1) return;
    const errors = this.fieldErrors();
    let error: string | null = null;

    if (!this.productId()) error = this.translate.instant('stock.movement.exit.missing_product');
    else if (this.product()?.active === false) error = this.translate.instant('stock.movement.exit.product_inactive');
    else if (!this.selectedUnit()) error = this.translate.instant('stock.movement.exit.unit_required');
    else if (this.unitConversionUnavailable()) {
      error = this.translate.instant('products.unit_config.conversion_unavailable');
    }
    else if (this.currentStep() === 0) error = errors['location'] ?? errors['motif'] ?? errors['date'] ?? null;
    else if (errors['quantity']) error = errors['quantity'];
    else if (this.stockBefore() <= 0) error = this.translate.instant('stock.movement.exit.no_stock_available');

    this.wizardError.set(error);
    if (error) {
      focusFirstError();
      return;
    }
    this.currentStep.update(step => step + 1);
    this.focusCurrentStepHeading();
  }

  previousStep(): void {
    if (this.submitting()) return;
    this.wizardError.set(null);
    this.currentStep.update(step => Math.max(0, step - 1));
    this.focusCurrentStepHeading();
  }

  private focusCurrentStepHeading(): void {
    setTimeout(() => {
      const heading = this.hostElement?.nativeElement.querySelector('.workflow-step h2') as HTMLElement | null;
      heading?.focus();
    });
  }

  onCancel(): void {
    const pid = this.productId();
    if (pid) {
      void this.router.navigate(['/app/products', pid]);
    } else {
      void this.router.navigate(['/app/stock']);
    }
  }

  motifLabel(motif: string): string {
    const key = `stock.movement.exit.motif_${motif.toLowerCase()}`;
    const label = this.translate.instant(key);
    return label !== key ? label : motif;
  }

  private loadProduct(productId: string): void {
    this.loading.set(true);
    this.repository.getById(productId).pipe(
      catchError(() => {
        this.error.set(this.translate.instant('stock.movement.exit.product_error'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe((p) => {
      if (p) {
        this.product.set(p);
        this.selectedUnit.set(getProductBaseUnit(p));
      } else this.error.set(this.translate.instant('stock.movement.exit.product_error'));
    });
  }

  submit(event?: Event): void {
    event?.preventDefault();
    if (this.currentStep() !== this.wizardSteps.length - 1 || this.showConfirm() || this.submitting()) return;
    if (!this.canSubmit()) {
      focusFirstError();
      return;
    }
    this.backendError.set(null);
    this.showConfirm.set(true);
  }

  readonly confirmSummary = computed(() => {
    const p = this.product();
    const qty = Number(this.quantity() || 0);
    const productName = p?.designation ?? '';
    const locLabel = this.selectedLocationLabel() || this.translate.instant('stock.movement.exit.selected_location');
    const qtyDisplay = `${this.formatQuantity(qty)} ${this.selectedUnitLabel()}`.trim();
    const before = this.stockBeforeDisplay();
    const after = this.formatQuantity(this.stockAfter());
    const sentence = this.translate.instant('stock.movement.exit.confirm_sentence', { qty: qtyDisplay, location: locLabel, before, after });
    return productName ? `${productName} — ${sentence}` : sentence;
  });

  confirmExit(): void {
    const pid = this.productId();
    const loc = this.selectedLocation();
    const qty = Number(this.quantity() || 0);
    if (this.currentStep() !== this.wizardSteps.length - 1 || !this.canSubmit()) {
      this.showConfirm.set(false);
      return;
    }

    this.submitting.set(true);
    this.backendError.set(null);

    this.movementStore.exit({
      productId: pid,
      locationCode: loc,
      quantity: qty,
      unit: toBackendUnit(this.selectedUnit() || this.baseUnit()),
      reason: this.selectedMotif(),
      destinationReference: this.destinationReference().trim() || undefined,
      notes: this.movementNotes(),
      idempotencyKey: crypto.randomUUID(),
    }).pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: (result) => {
        if (result && result.success === false) {
          this.showConfirm.set(false);
          this.backendError.set(mapBackendError(
            { error: { message: 'Submit failed' } },
            'stock.movement.exit.submit_error'
          ));
          return;
        }
        this.showConfirm.set(false);
        this.toast.success(this.translate.instant('stock.movement.exit.success_msg'));
        this.router.navigate(['/app/products', pid]);
      },
      error: (err: unknown) => {
        this.showConfirm.set(false);
        this.backendError.set(mapBackendError(err, 'stock.movement.exit.submit_error'));
        this.toast.error(this.translate.instant(this.backendError()?.messageKey ?? 'stock.movement.exit.submit_error'));
        focusFirstError();
      },
    });
  }

  selectedLocationLabel(): string {
    const code = this.selectedLocation();
    if (!code) return '';
    const loc = this.locations().find(item => item.code === code);
    return loc?.label || loc?.code || code;
  }

  private availableStockAtSelectedLocation(): number {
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
  }

  private movementNotes(): string | undefined {
    const parts = [
      this.movementDate() ? `${this.translate.instant('stock.movement.exit.date')}: ${this.movementDate()}` : '',
      this.notes().trim(),
    ].filter(Boolean);
    return parts.length ? parts.join(' | ') : undefined;
  }

  private todayIsoDate(): string {
    return new Date().toISOString().slice(0, 10);
  }
}
