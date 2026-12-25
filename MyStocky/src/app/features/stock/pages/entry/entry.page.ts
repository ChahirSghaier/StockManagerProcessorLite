import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, defaultIfEmpty, finalize, of } from 'rxjs';
import { ApiUrlService } from '../../../../core/services/api-url.service';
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
import { StockResumeComponent } from '../../components/stock-resume/stock-resume.component';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal.component';
import { StockMovementStore } from '../../stores/stock-movement.store';
import { LocationStore } from '../../stores/location.store';
import { StockInitializeRequest } from '../../models/stock.model';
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
  selector: 'app-stock-entry-page',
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
      [eyebrow]="'stock.movement.entry.eyebrow' | translate"
      [title]="modeLabel()"
      [description]="modeDesc()"
    >
      <a class="smp-action-outline smp-action-sm" routerLink="/app/stock/audit">
        {{ 'stock_audit.title' | translate }}
      </a>
      <a class="smp-action-secondary smp-action-sm" *ngIf="productId()" [routerLink]="['/app/products', productId()]">
        {{ 'stock.movement.entry.back_to_product' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="4" />

    <app-error-state
      *ngIf="!loading() && error()"
      [title]="'stock.movement.entry.error_title' | translate"
      [description]="error()!"
      [retryLabel]="'error.retry_btn' | translate"
      (retry)="retry()"
    />

    <section class="picker-card smp-card" *ngIf="!loading() && !productId() && !error()">
      <app-product-selector
        [title]="'stock.movement.entry.pick_title' | translate"
        [description]="'stock.movement.entry.pick_desc' | translate"
        [placeholder]="'products.business_search.placeholder' | translate"
        [inputName]="'entryProductPicker'"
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
              <h2 tabindex="-1">{{ 'stock.movement.entry.step_product' | translate }}</h2>
              <p>{{ 'stock.movement.entry.step_product_desc' | translate }}</p>
            </div>
          </div>

          <div class="product-context">
            <strong>{{ p.designation }}</strong>
            <span>{{ 'products.detail.sku_label' | translate }}: {{ p.reference || ('products.detail.not_provided' | translate) }}</span>
          </div>

          <div class="stock-current" [class.stock-zero]="stockBefore() <= 0">
            <span class="smp-pill">{{ 'stock.movement.entry.current_stock' | translate }}</span>
            <span class="stock-big">{{ stockBeforeDisplay() }} {{ selectedUnitLabel() }}</span>
          </div>
          <small class="smp-hint" role="alert" *ngIf="unitConversionUnavailable()">
            {{ 'products.unit_config.conversion_unavailable' | translate }}
          </small>
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 0">
          <div class="step-heading">
            <div>
              <h2 tabindex="-1">{{ 'stock.movement.entry.step_location' | translate }}</h2>
              <p>{{ 'stock.movement.entry.step_location_desc' | translate }}</p>
            </div>
          </div>

          <app-empty-state
            *ngIf="locations().length === 0"
            icon="LOC"
            [title]="'stock.movement.entry.no_location_title' | translate"
            [description]="'stock.movement.entry.no_location_desc' | translate"
          >
            <a class="smp-action-secondary" routerLink="/app/stock/locations">
              {{ 'stock.movement.entry.create_location' | translate }}
            </a>
          </app-empty-state>

          <app-smp-field
            *ngIf="locations().length > 0"
            [label]="'stock.movement.entry.location' | translate"
            [required]="true"
            [error]="fieldErrors()['location'] || null"
          >
            <app-location-selector
              [selectedCode]="selectedLocation()"
              [selectedLabel]="selectedLocationLabel()"
              [placeholder]="'stock.movement.entry.select_location' | translate"
              [stockMap]="stockMap()"
              (locationSelected)="onLocationChange($event.code)">
            </app-location-selector>
          </app-smp-field>

          <small class="smp-hint" *ngIf="locations().length === 1">{{ 'stock.movement.entry.single_location_hint' | translate }}</small>
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 1">
          <div class="step-heading">
            <span class="step-index">2</span>
            <div>
              <h2 tabindex="-1">{{ 'stock.movement.entry.step_quantity' | translate }}</h2>
              <p>{{ isEntry() ? ('stock.movement.entry.step_quantity_desc_entry' | translate) : ('stock.movement.entry.step_quantity_desc_init' | translate) }}</p>
            </div>
          </div>

          <app-quantity-field
            [product]="p"
            [quantity]="quantity()"
            [unit]="selectedUnit()"
            [label]="quantityLabel()"
            [required]="true"
            [error]="fieldErrors()['quantity'] || null"
            [uid]="'entry'"
            (quantityChange)="onQuantityChange($event)"
            (unitChange)="onUnitChange($event)">
          </app-quantity-field>

          <div class="form-row">
            <app-smp-field [label]="'stock.movement.entry.date' | translate" [required]="true" [error]="fieldErrors()['date'] || null" errorId="entry-date-error">
              <input class="smp-input" type="date" name="entryMovementDate" [ngModel]="movementDate()" (ngModelChange)="onMovementDateChange($event)"
                [attr.aria-invalid]="!!fieldErrors()['date']" [attr.aria-describedby]="fieldErrors()['date'] ? 'entry-date-error' : null" />
            </app-smp-field>
            <app-smp-field [label]="'stock.movement.entry.motif' | translate" [required]="!isEntry()" [error]="fieldErrors()['motif'] || null" errorId="entry-motif-error">
              <select class="smp-input" name="entryMotif" [ngModel]="motif()" (ngModelChange)="onMotifChange($event)"
                [attr.aria-label]="'stock.movement.entry.motif' | translate"
                [attr.aria-invalid]="!!fieldErrors()['motif']" [attr.aria-describedby]="fieldErrors()['motif'] ? 'entry-motif-error' : null">
                <option value="">{{ 'stock.movement.entry.select_motif' | translate }}</option>
                @for (option of motifOptions(); track option.value) {
                  <option [value]="option.value">{{ option.labelKey | translate }}</option>
                }
              </select>
            </app-smp-field>
          </div>

          <app-smp-field *ngIf="isEntry() && suppliers().length > 0" [label]="'stock.movement.entry.supplier' | translate">
            <select class="smp-input" name="entrySupplier" [ngModel]="supplierId()" (ngModelChange)="supplierId.set($event)">
              <option value="">{{ 'stock.movement.entry.select_supplier' | translate }}</option>
              @for (sup of suppliers(); track sup.id) {
                <option [value]="sup.id">{{ sup.name }}</option>
              }
            </select>
          </app-smp-field>

          <app-smp-field *ngIf="isEntry()" [label]="'stock.movement.entry.reference' | translate">
            <input class="smp-input" name="entryReference" [ngModel]="reference()" (ngModelChange)="reference.set($event)" [placeholder]="'stock.movement.entry.reference_ph' | translate" />
          </app-smp-field>

          <app-smp-field [label]="'stock.movement.entry.notes' | translate">
            <input class="smp-input" name="entryNotes" [ngModel]="notes()" (ngModelChange)="notes.set($event)" [placeholder]="'stock.movement.entry.notes_ph' | translate" />
          </app-smp-field>
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 2">
          <div class="step-heading">
            <span class="step-index">3</span>
            <div>
              <h2 tabindex="-1">{{ 'stock.movement.entry.step_summary' | translate }}</h2>
              <p>{{ 'stock.movement.entry.step_summary_desc' | translate }}</p>
            </div>
          </div>

          <button smpButton variant="secondary" type="button" class="wizard-review-back" (click)="previousStep()">
            {{ 'common.previous' | translate }}
          </button>
          <app-validation-summary [errors]="globalErrors()" />

          <p class="confirm-sentence" *ngIf="selectedLocation() || quantity()">
            {{ confirmSentence() }}
          </p>

          <app-stock-resume
            [beforeQty]="stockBefore()"
            [variationQty]="stockDelta()"
            [afterQty]="stockAfter()"
            [unit]="selectedUnitLabel()"
            [tone]="isEntry() ? 'green' : 'violet'"
          />

          <dl class="summary-grid">
            <div>
              <dt>{{ 'stock.movement.entry.summary_location' | translate }}</dt>
              <dd>{{ selectedLocationLabel() || ('stock.movement.entry.select_location' | translate) }}</dd>
            </div>
            <div>
              <dt>{{ 'stock.movement.entry.summary_date' | translate }}</dt>
              <dd>{{ movementDate() || '-' }}</dd>
            </div>
            <div>
              <dt>{{ 'stock.movement.entry.summary_delta' | translate }}</dt>
              <dd>{{ stockDelta() >= 0 ? '+' : '' }}{{ stockDelta() }} {{ selectedUnitLabel() }}</dd>
            </div>
            <div>
              <dt>{{ 'stock.movement.entry.summary_equivalent' | translate }}</dt>
              <dd *ngIf="selectedUnitEquivalent()">{{ selectedUnitEquivalent() }}</dd>
            </div>
          </dl>

          <app-form-actions
            [cancelLabel]="'common.cancel' | translate"
            [submitLabel]="submitLabel()"
            [disabled]="!canSubmit()"
            [loading]="submitting()"
            [submitVariant]="'primary'"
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
      [title]="'stock.movement.entry.confirm_title' | translate"
      [message]="confirmSentence()"
      [confirmLabel]="submitLabel() | translate"
      [cancelLabel]="'stock.movement.entry.cancel_confirm_btn' | translate"
      tone="success"
      [processing]="submitting()"
      (confirm)="confirmEntry()"
      (cancel)="showConfirm.set(false)"
    />
  `,
  styleUrls: ['../shared/stock-workflow-shared.css'],
  styles: [`
    :host { --smp-step-accent: var(--smp-primary); --smp-step-accent-soft: var(--smp-primary-soft); }
  `],
})
export class StockEntryPage implements OnInit {
  private readonly hostElement = inject(ElementRef<HTMLElement>, { optional: true });
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly repository = inject(ProductRepository);
  readonly movementStore = inject(StockMovementStore);
  readonly locationStore = inject(LocationStore);
  private readonly toast = inject(ToastService);
  private readonly composition = inject(ProductCompositionService);
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private initializationAttempt: { fingerprint: string; key: string } | null = null;

  readonly productId = signal<string>('');
  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly showConfirm = signal(false);
  readonly currentStep = signal(0);
  readonly wizardError = signal<string | null>(null);
  readonly wizardSteps = [
    'stock.movement.entry.wizard_product_location',
    'stock.movement.entry.wizard_quantity_details',
    'stock.movement.entry.wizard_review',
  ];

  readonly selectedLocation = signal('');
  readonly selectedUnit = signal('');
  readonly quantity = signal<number>(0);
  readonly reference = signal('');
  readonly supplierId = signal('');
  readonly suppliers = signal<Array<{ id: string; name: string }>>([]);
  readonly motif = signal('');
  readonly movementDate = signal(this.todayIsoDate());
  readonly notes = signal('');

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
      errors['location'] = this.translate.instant('stock.movement.entry.location_required');
    }
    if (this.quantity() === null || this.quantity() <= 0) {
      errors['quantity'] = this.translate.instant('stock.movement.entry.quantity_required');
    }
    if (!this.movementDate()) {
      errors['date'] = this.translate.instant('stock.movement.entry.date_required');
    }
    if (!this.isEntry() && !this.motif()) {
      errors['motif'] = this.translate.instant('stock.movement.entry.motif_required');
    }
    const be = this.backendError();
    if (be?.field) {
      errors[be.field] = this.translate.instant(be.messageKey);
    }
    return errors;
  });

  readonly locations = computed(() => this.locationStore.activeLocations());

  private readonly ENTRY_MOTIFS = ['ACHAT', 'RETOUR_CLIENT', 'AJUSTEMENT_POSITIF', 'AUTRE'] as const;
  private readonly INIT_MOTIFS = ['INVENTAIRE_INITIAL', 'CORRECTION_STOCK', 'AUTRE'] as const;

  readonly motifOptions = computed(() => {
    const keys = this.isEntry() ? this.ENTRY_MOTIFS : this.INIT_MOTIFS;
    return keys.map(k => ({
      value: k,
      labelKey: `stock.movement.entry.motif_${k.toLowerCase()}`,
    }));
  });

  readonly baseUnit = computed(() => getProductBaseUnit(this.product()));

  readonly selectedUnitLabel = computed(() => this.translate.instant(this.selectedUnit() || this.baseUnit()));

  readonly unitConversionUnavailable = computed(() => {
    const p = this.product();
    const unit = this.selectedUnit() || this.baseUnit();
    if (!p) return false;
    if (!p.unitHierarchy) return toUiUnit(unit) !== toUiUnit(this.baseUnit());
    return getProductUnitFactorMap(p)[toUiUnit(unit)] == null;
  });

  readonly stockBefore = computed(() => {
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

  readonly stockBeforeDisplay = computed(() => this.unitConversionUnavailable()
    ? '—'
    : this.formatQuantity(this.stockBefore()));

  readonly stockMap = computed(() => {
    const p = this.product();
    if (!p) return null;
    const stock = getProductStockForUnit(p, this.selectedUnit() || this.baseUnit());
    if (!stock?.locations?.length) return null;
    return Object.fromEntries(stock.locations.map(l => [l.code, l.quantity]));
  });

  readonly selectedUnitEquivalent = computed(() => {
    const p = this.product();
    const unit = this.selectedUnit() || this.baseUnit();
    const baseUnit = this.baseUnit();
    const qty = Number(this.quantity() || 0);
    if (!p || qty <= 0 || toUiUnit(unit) === toUiUnit(baseUnit)) return '';
    const hierarchy = p.unitHierarchy;
    const factor = this.composition.getBaseFactor(hierarchy?.rules ?? [], unit, baseUnit);
    if (factor == null) return this.translate.instant('products.unit_config.conversion_unavailable');
    const baseQty = qty * factor;
    return `${this.formatQuantity(baseQty)} ${this.translate.instant(`products.unit.${toUiUnit(baseUnit)}`)}`;
  });

  readonly stockDelta = computed(() => {
    const qty = Number(this.quantity() || 0);
    return this.isEntry() ? qty : qty - this.stockBefore();
  });

  readonly stockAfter = computed(() => {
    const qty = Number(this.quantity() || 0);
    return this.isEntry() ? this.stockBefore() + qty : qty;
  });

  readonly validationMessage = computed(() => {
    const p = this.product();
    if (!this.productId()) return this.translate.instant('stock.movement.entry.missing_product');
    if (p && p.active === false) return this.translate.instant('stock.movement.entry.product_inactive');
    if (!this.selectedLocation()) return this.translate.instant('stock.movement.entry.location_required');
    if (!this.selectedUnit()) return this.translate.instant('stock.movement.entry.unit_required');
    if (this.unitConversionUnavailable()) {
      return this.translate.instant('products.unit_config.conversion_unavailable');
    }
    if (this.quantity() === null || this.quantity() <= 0) return this.translate.instant('stock.movement.entry.quantity_required');
    if (!this.movementDate()) return this.translate.instant('stock.movement.entry.date_required');
    if (!this.isEntry() && !this.motif()) return this.translate.instant('stock.movement.entry.motif_required');
    return '';
  });

  readonly canSubmit = computed(() => !this.validationMessage() && !this.submitting());

  private readonly defaultSelectionEffect = effect(() => {
    const units = this.product() ? getProductBaseUnit(this.product()) : '';
    const currentUnit = this.selectedUnit();
    if (units && !currentUnit) {
      this.selectedUnit.set(units);
    }

    const locations = this.locations();
    const currentLocation = this.selectedLocation();
    const locationCodes = new Set(locations.map(loc => loc.code));
    if (currentLocation && locations.length > 0 && !locationCodes.has(currentLocation)) {
      this.selectedLocation.set('');
      return;
    }

    if (!this.selectedLocation()) {
      if (locations.length === 1) {
        this.selectedLocation.set(locations[0].code);
      }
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

  readonly isEntry = computed(() => {
    const op = this.route.snapshot.queryParamMap.get('operation');
    if (op === 'entry') return true;
    if (op === 'init') return false;
    return this.stockBefore() > 0;
  });

  readonly modeLabel = computed(() =>
    this.translate.instant(this.isEntry() ? 'stock.movement.entry.title_entry' : 'stock.movement.entry.title_init')
  );

  readonly modeDesc = computed(() =>
    this.translate.instant(this.isEntry() ? 'stock.movement.entry.desc_entry' : 'stock.movement.entry.desc_init')
  );

  readonly submitLabel = computed(() =>
    this.translate.instant(this.isEntry() ? 'stock.movement.entry.submit_entry' : 'stock.movement.entry.submit_init')
  );

  readonly quantityLabel = computed(() =>
    this.translate.instant(this.isEntry() ? 'stock.movement.entry.quantity' : 'stock.movement.entry.initial_quantity')
  );

  readonly confirmSentence = computed(() => {
    const p = this.product();
    const qty = Number(this.quantity() || 0);
    const productName = p?.designation ?? '';
    const locLabel = this.selectedLocationLabel() || this.translate.instant('stock.movement.entry.selected_location');
    const qtyDisplay = `${this.formatQuantity(qty)} ${this.selectedUnitLabel()}`.trim();
    const before = this.stockBeforeDisplay();
    const after = this.formatQuantity(this.stockAfter());
    const sentence = this.translate.instant(
      this.isEntry() ? 'stock.movement.entry.confirm_sentence' : 'stock.movement.entry.confirm_sentence_init',
      { qty: qtyDisplay, location: locLabel, before, after }
    );
    return productName ? `${productName} — ${sentence}` : sentence;
  });

  ngOnInit(): void {
    const pid = this.route.snapshot.queryParamMap.get('productId') || '';
    if (pid) {
      this.productId.set(pid);
      this.loadProduct(pid);
    }
    this.locationStore.loadActive();
    this.http.get<{ content?: Array<{ id: string; name: string }> }>(this.api.url('/admin/procurement/suppliers?page=0&pageSize=100'))
      .pipe(catchError(() => of({ content: [] })))
      .subscribe((res) => this.suppliers.set(res.content || []));
  }

  onProductSelected(product: ProductSummary): void {
    this.currentStep.set(0);
    this.wizardError.set(null);
    this.productId.set(product.id);
    this.error.set(null);
    this.selectedUnit.set('');
    this.quantity.set(0);
    this.reference.set('');
    this.supplierId.set('');
    this.motif.set('');
    this.notes.set('');
    this.loadProduct(product.id);
  }

  retry(): void {
    const pid = this.productId();
    if (pid) this.loadProduct(pid);
  }

  onLocationChange(code: string): void {
    this.wizardError.set(null);
    this.selectedLocation.set(code);
  }

  onQuantityChange(qty: number): void {
    this.wizardError.set(null);
    this.quantity.set(qty);
  }

  onUnitChange(unit: string): void {
    this.wizardError.set(null);
    this.selectedUnit.set(unit);
  }

  onMovementDateChange(date: string): void {
    this.wizardError.set(null);
    this.movementDate.set(date);
  }

  onMotifChange(motif: string): void {
    this.wizardError.set(null);
    this.motif.set(motif);
  }

  nextStep(): void {
    if (this.submitting() || this.currentStep() >= this.wizardSteps.length - 1) return;
    const errors = this.fieldErrors();
    let error: string | null = null;

    if (!this.productId()) error = this.translate.instant('stock.movement.entry.missing_product');
    else if (this.product()?.active === false) error = this.translate.instant('stock.movement.entry.product_inactive');
    else if (this.currentStep() === 0) error = errors['location'] ?? null;
    else if (!this.selectedUnit()) error = this.translate.instant('stock.movement.entry.unit_required');
    else error = errors['quantity'] ?? errors['date'] ?? errors['motif'] ?? null;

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

  private loadProduct(productId: string): void {
    this.loading.set(true);
    this.repository.getById(productId).pipe(
      catchError(() => {
        this.error.set(this.translate.instant('stock.movement.entry.product_error'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe((p) => {
      if (p) {
        this.product.set(p);
        this.selectedUnit.set(getProductBaseUnit(p));
      } else this.error.set(this.translate.instant('stock.movement.entry.product_error'));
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

  confirmEntry(): void {
    const pid = this.productId();
    const loc = this.selectedLocation();
    const qty = Number(this.quantity() || 0);
    const unit = toBackendUnit(this.selectedUnit() || this.baseUnit());
    if (this.currentStep() !== this.wizardSteps.length - 1 || !this.canSubmit()) {
      this.showConfirm.set(false);
      return;
    }

    this.submitting.set(true);
    this.backendError.set(null);

    const reason = this.motif() || this.translate.instant('stock.movement.entry.default_reason');
    const notes = this.movementNotes();
    const saved = this.isEntry()
      ? this.movementStore.entry({
          productId: pid,
          locationCode: loc,
          quantity: qty,
          unit,
          reason,
          sourceReference: this.reference().trim() || undefined,
          supplierId: this.supplierId() || undefined,
          notes,
          idempotencyKey: crypto.randomUUID(),
        })
      : (() => {
          const request = { productId: pid, locationCode: loc, quantity: qty, unit, reason, notes };
          return this.movementStore.initialize({
            ...request,
            idempotencyKey: this.initializationKeyFor(request),
          });
        })();

    saved.pipe(defaultIfEmpty({ success: false }), finalize(() => this.submitting.set(false))).subscribe({
      next: (result) => {
        if (result && result.success === false) {
          this.showConfirm.set(false);
          this.backendError.set(mapBackendError(
            { error: { message: 'Submit failed' } },
            'stock.movement.entry.submit_error'
          ));
          return;
        }
        this.showConfirm.set(false);
        if (!this.isEntry()) this.initializationAttempt = null;
        this.toast.success(this.translate.instant('stock.movement.entry.success_msg'));
        this.router.navigate(['/app/products', pid]);
      },
      error: (err: unknown) => {
        this.showConfirm.set(false);
        this.backendError.set(mapBackendError(err, 'stock.movement.entry.submit_error'));
        this.toast.error(this.translate.instant(this.backendError()?.messageKey ?? 'stock.movement.entry.submit_error'));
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

  private initializationKeyFor(request: Omit<StockInitializeRequest, 'idempotencyKey'>): string {
    const fingerprint = JSON.stringify(request);
    let attempt = this.initializationAttempt;
    if (!attempt || attempt.fingerprint !== fingerprint) {
      attempt = { fingerprint, key: crypto.randomUUID() };
      this.initializationAttempt = attempt;
    }
    return attempt.key;
  }

  private movementNotes(): string | undefined {
    const parts = [
      this.movementDate() ? `${this.translate.instant('stock.movement.entry.date')}: ${this.movementDate()}` : '',
      this.notes().trim(),
    ].filter(Boolean);
    return parts.length ? parts.join(' | ') : undefined;
  }

  private todayIsoDate(): string {
    return new Date().toISOString().slice(0, 10);
  }
}
