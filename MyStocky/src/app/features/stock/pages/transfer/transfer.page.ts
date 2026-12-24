import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { ProductRepository } from '../../../products/data/product.repository';
import {
  ProductSummary,
  getProductAvailableUnits,
  getProductBaseUnit,
  getProductStockForUnit,
  getProductUnitFactorMap,
  toBackendUnit,
  toUiUnit,
  unitKey,
} from '../../../products/models/product.model';
import { ToastService } from '../../../../core/services/toast.service';
import { focusFirstError } from '../../../../shared/forms/focus-first-error';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { StockResumeComponent, ResumeLine } from '../../components/stock-resume/stock-resume.component';
import { TransferStore } from '../../stores/transfer.store';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal.component';
import { LocationSelectorComponent } from '../../../../shared/business-selectors/location-selector/location-selector.component';
import { ProductSelectorComponent } from '../../../../shared/business-selectors/product-selector/product-selector.component';
import { SmpFieldComponent } from '../../../../shared/ui/smp-field.component';
import { AppQuantityFieldComponent } from '../../../../shared/ui/app-quantity-field.component';
import { AppFormActionsComponent } from '../../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../../shared/ui/app-validation-summary.component';
import { SmpButtonComponent } from '../../../../shared/ui/smp-button.component';
import { parseStockMovementError } from '../../../../core/utils/store-error.util';

@Component({
  selector: 'app-transfer-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SkeletonListComponent,
    StockResumeComponent, EmptyStateComponent, ProductSelectorComponent,
    ConfirmModalComponent, LocationSelectorComponent, SmpFieldComponent,
    AppQuantityFieldComponent, AppFormActionsComponent, AppValidationSummaryComponent, SmpButtonComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.transfer.eyebrow' | translate"
      [title]="'stock.transfer.title' | translate"
      [description]="'stock.transfer.description' | translate"
    >
      <a class="smp-action-secondary" *ngIf="productId()" [routerLink]="['/app/products', productId()]">
        {{ 'stock.transfer.back_to_product' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="4" />

    <app-error-state
      *ngIf="!loading() && error()"
      [title]="'stock.transfer.error_title' | translate"
      [description]="error()!"
      [retryLabel]="'error.retry_btn' | translate"
      (retry)="retry()"
    />

    <section class="picker-card smp-card" *ngIf="!loading() && !productId() && !error()">
      <app-product-selector
        [title]="'stock.transfer.pick_title' | translate"
        [description]="'stock.transfer.pick_desc' | translate"
        [placeholder]="'products.business_search.placeholder' | translate"
        [inputName]="'transferProductPicker'"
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
              <h2 tabindex="-1">{{ 'stock.transfer.step_product' | translate }}</h2>
              <p>{{ 'stock.transfer.step_product_desc' | translate }}</p>
            </div>
          </div>

          <div class="product-context">
            <strong>{{ p.designation }}</strong>
            <span>{{ 'products.detail.sku_label' | translate }}: {{ p.reference || ('products.detail.not_provided' | translate) }}</span>
          </div>

          <div class="stock-current stock-zero">
            <span class="smp-pill">{{ 'stock.transfer.available_title' | translate }}</span>
            <span class="stock-big">{{ stockBeforeDisplay() }} {{ selectedUnitLabel() }}</span>
          </div>
          <small class="smp-hint" role="alert" *ngIf="unitConversionUnavailable()">
            {{ 'products.unit_config.conversion_unavailable' | translate }}
          </small>
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 0">
          <div class="step-heading">
            <div>
              <h2 tabindex="-1">{{ 'stock.transfer.step_route' | translate }}</h2>
              <p>{{ 'stock.transfer.step_route_desc' | translate }}</p>
            </div>
          </div>

          <app-empty-state
            *ngIf="locations().length === 0"
            icon="LOC"
            [title]="'stock.movement.entry.no_location_title' | translate"
            [description]="'stock.movement.entry.no_location_desc' | translate"
          />

          <div class="form-row" *ngIf="locations().length > 0">
            <app-smp-field [label]="'stock.transfer.source' | translate" [required]="true" [error]="sourceError()">
              <app-location-selector
                [selectedCode]="selectedSource()"
                [selectedLabel]="selectedSourceLabel()"
                [placeholder]="'stock.transfer.select_source' | translate"
                [stockMap]="stockMap()"
                (locationSelected)="onSourceSelected($event)"
              />
              <small class="smp-hint" *ngIf="selectedSource()">{{ 'stock.transfer.source_stock_hint' | translate: { stock: stockBeforeDisplay(), unit: selectedUnitLabel() } }}</small>
            </app-smp-field>
            <app-smp-field [label]="'stock.transfer.destination' | translate" [required]="true" [error]="destError()">
              <app-location-selector
                [selectedCode]="selectedDest()"
                [selectedLabel]="selectedDestLabel()"
                [placeholder]="'stock.transfer.select_dest' | translate"
                [excludeCodes]="[selectedSource()]"
                [stockMap]="stockMap()"
                (locationSelected)="onDestSelected($event)"
              />
            </app-smp-field>
          </div>
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 1">
          <div class="step-heading">
            <span class="step-index">2</span>
            <div>
              <h2 tabindex="-1">{{ 'stock.transfer.step_quantity' | translate }}</h2>
              <p>{{ 'stock.transfer.step_quantity_desc' | translate }}</p>
            </div>
          </div>

          <app-quantity-field
            [product]="p"
            [quantity]="quantity()"
            [unit]="selectedUnit()"
            [label]="'stock.transfer.quantity' | translate"
            [required]="true"
            [error]="quantityError() || null"
            [availableQuantityInBase]="stockBeforeInBase()"
            [uid]="'transfer'"
            (quantityChange)="onQuantityChange($event)"
            (unitChange)="onUnitChange($event)"
          />
        </article>

        <article class="workflow-step smp-card" *ngIf="currentStep() === 2">
          <div class="step-heading">
            <span class="step-index">3</span>
            <div>
              <h2 tabindex="-1">{{ 'stock.transfer.step_summary' | translate }}</h2>
              <p>{{ 'stock.transfer.step_summary_desc' | translate }}</p>
            </div>
          </div>

          <button smpButton variant="secondary" type="button" class="wizard-review-back" (click)="previousStep()">
            {{ 'common.previous' | translate }}
          </button>
          <app-validation-summary [errors]="globalErrors()" />

          <app-stock-resume
            *ngIf="resumeLines().length"
            [lines]="resumeLines()"
            tone="orange"
          />

          <dl class="summary-grid">
            <div>
              <dt>{{ 'stock.transfer.summary_source' | translate }}</dt>
              <dd>{{ selectedSourceLabel() || ('stock.transfer.select_source' | translate) }}</dd>
            </div>
            <div>
              <dt>{{ 'stock.transfer.summary_dest' | translate }}</dt>
              <dd>{{ selectedDestLabel() || ('stock.transfer.select_dest' | translate) }}</dd>
            </div>
            <div>
              <dt>{{ 'stock.transfer.summary_qty' | translate }}</dt>
              <dd>{{ quantity() || 0 }} {{ selectedUnitLabel() }}</dd>
            </div>
          </dl>

          <app-form-actions
            [cancelLabel]="'common.cancel' | translate"
            [submitLabel]="'stock.transfer.submit_btn' | translate"
            [disabled]="!canSubmit()"
            [loading]="transferStore.quickLoading() || submitting()"
            submitVariant="primary"
            (cancel)="onCancel()"
          />
        </article>

        <div class="wizard-navigation" *ngIf="currentStep() < 2">
          <button smpButton variant="secondary" type="button" *ngIf="currentStep() > 0" (click)="previousStep()">
            {{ 'common.previous' | translate }}
          </button>
          <span class="wizard-navigation-spacer"></span>
          <button smpButton variant="primary" type="button" [disabled]="submitting() || transferStore.quickLoading()" (click)="nextStep()">
            {{ 'common.next' | translate }}
          </button>
        </div>
        </form>
      </section>
    </ng-container>

    <app-confirm-modal
      [isOpen]="showConfirm()"
      [title]="'stock.transfer.confirm_title' | translate"
      [message]="confirmSummary()"
      [confirmLabel]="'stock.transfer.confirm_btn' | translate"
      [cancelLabel]="'stock.transfer.cancel_confirm_btn' | translate"
      tone="warning"
      [processing]="submitting()"
      (confirm)="confirmTransfer()"
      (cancel)="showConfirm.set(false)"
    />
  `,
  styleUrls: ['../shared/stock-workflow-shared.css'],
  styles: [`
    :host { --smp-step-accent: var(--smp-warning-deep); --smp-step-accent-soft: var(--smp-warning-soft); }
  `],
})
export class TransferPage implements OnInit {
  private readonly hostElement = inject(ElementRef<HTMLElement>, { optional: true });
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly repository = inject(ProductRepository);
  readonly transferStore = inject(TransferStore);
  private readonly toast = inject(ToastService);

  readonly productId = signal<string>('');
  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly submitError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly showConfirm = signal(false);
  readonly currentStep = signal(0);
  readonly wizardError = signal<string | null>(null);
  readonly wizardSteps = [
    'stock.transfer.wizard_route',
    'stock.transfer.wizard_quantity',
    'stock.transfer.wizard_review',
  ];

  readonly selectedSource = signal('');
  readonly selectedDest = signal('');
  readonly selectedUnit = signal('');
  readonly quantity = signal<number>(0);

  readonly locations = computed(() => this.transferStore.activeLocations());

  readonly selectedSourceLabel = computed(() => {
    const loc = this.locations().find(item => item.code === this.selectedSource());
    return loc ? loc.label : this.selectedSource();
  });

  readonly selectedDestLabel = computed(() => {
    const loc = this.locations().find(item => item.code === this.selectedDest());
    return loc ? loc.label : this.selectedDest();
  });

  readonly baseUnit = computed(() => getProductBaseUnit(this.product()));

  readonly baseUnitLabel = computed(() => this.translate.instant(this.baseUnit()));

  readonly availableUnits = computed(() => getProductAvailableUnits(this.product()));

  readonly selectedUnitLabel = computed(() => this.translate.instant(this.selectedUnit() || this.baseUnit()));

  readonly unitConversionUnavailable = computed(() => {
    const p = this.product();
    const unit = this.selectedUnit() || this.baseUnit();
    if (!p) return false;
    if (!p.unitHierarchy) return toUiUnit(unit) !== toUiUnit(this.baseUnit());
    return getProductUnitFactorMap(p)[toUiUnit(unit)] == null;
  });

  readonly selectedUnitEquivalent = computed(() => {
    const p = this.product();
    const unit = this.selectedUnit();
    const qty = Number(this.quantity() || 0);
    if (!p || !unit || !qty) return '';
    if (toUiUnit(unit) === toUiUnit(this.baseUnit())) return '';
    const factor = getProductUnitFactorMap(p)[toUiUnit(unit)];
    if (factor == null) return this.translate.instant('products.unit_config.conversion_unavailable');
    if (factor === 1) return '';
    const baseQty = qty * factor;
    return this.translate.instant('stock.movement.conversion_hint', {
      fromQty: this.formatQuantity(qty),
      fromUnit: this.selectedUnitLabel(),
      toQty: this.formatQuantity(baseQty),
      toUnit: this.baseUnitLabel(),
    });
  });

  unitLabel(unit: string): string {
    return this.translate.instant(unitKey(unit));
  }

  readonly stockBefore = computed(() => this.stockForSelectedSource());

  /** Stock disponible à l'emplacement source, exprimé en unité de base */
  readonly stockBeforeInBase = computed(() => {
    const p = this.product();
    const source = this.selectedSource();
    if (!p) return 0;
    const baseUnit = this.baseUnit();
    const stock = getProductStockForUnit(p, baseUnit);
    if (source && stock?.locations?.length) {
      const line = stock.locations.find(item => item.code.toLowerCase() === source.toLowerCase());
      return Number(line?.quantity ?? 0);
    }
    return 0;
  });

  private formatLocale(): string {
    switch (this.translate.currentLang) {
      case 'fr': return 'fr-FR';
      case 'ar': return 'ar-TN-u-nu-latn';
      default: return 'en-US';
    }
  }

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

  readonly resumeLines = computed((): ResumeLine[] => {
    const qty = this.quantity();
    const stock = this.stockBefore();
    if (!qty || qty <= 0) return [];
    const unit = this.selectedUnitLabel();
    const srcLabel = this.selectedSourceLabel();
    const dstLabel = this.selectedDestLabel();
    if (!srcLabel && !dstLabel) return [];
    const lines: ResumeLine[] = [];
    if (srcLabel) {
      lines.push({ label: srcLabel, beforeQty: stock, afterQty: Math.max(0, stock - qty), unit });
    }
    if (dstLabel) {
      lines.push({ label: dstLabel, beforeQty: 0, afterQty: qty, unit });
    }
    return lines;
  });

  readonly validationMessage = computed(() => {
    const qty = Number(this.quantity() || 0);
    if (!this.productId()) return this.translate.instant('stock.transfer.missing_product');
    if (this.product()?.active === false) return this.translate.instant('stock.transfer.product_inactive');
    if (this.unitConversionUnavailable()) {
      return this.translate.instant('products.unit_config.conversion_unavailable');
    }
    if (this.locations().length < 2) return this.translate.instant('stock.transfer.two_locations_required');
    if (!this.selectedSource()) return this.translate.instant('stock.transfer.source_required');
    if (!this.selectedDest()) return this.translate.instant('stock.transfer.destination_required');
    if (this.selectedSource() === this.selectedDest()) return this.translate.instant('stock.transfer.same_location');
    if (!qty || qty <= 0) return this.translate.instant('stock.transfer.quantity_required');
    if (this.stockBefore() <= 0) return this.translate.instant('stock.transfer.no_stock_available');
    if (qty > this.stockBefore()) {
      return this.translate.instant('stock.transfer.quantity_exceeds_stock', {
        max: this.stockBeforeDisplay(),
        unit: this.selectedUnitLabel(),
      });
    }
    return '';
  });

  readonly globalErrors = computed((): string[] => {
    const errors: string[] = [];
    const msg = this.validationMessage();
    if (msg) {
      errors.push(msg);
    }
    const subErr = this.submitError();
    if (subErr) {
      errors.push(subErr);
    }
    return errors;
  });

  readonly canSubmit = computed(() => !this.validationMessage() && !this.transferStore.quickLoading() && !this.submitting());

  readonly sourceError = computed(() => (this.selectedSource() ? '' : this.translate.instant('stock.transfer.source_required')));

  readonly destError = computed(() => (this.selectedDest() ? '' : this.translate.instant('stock.transfer.destination_required')));

  readonly quantityError = computed(() => {
    const qty = Number(this.quantity() || 0);
    if (!qty || qty <= 0) return this.translate.instant('stock.transfer.quantity_required');
    if (this.stockBefore() <= 0) return this.translate.instant('stock.transfer.no_stock_available');
    if (qty > this.stockBefore()) {
      return this.translate.instant('stock.transfer.quantity_exceeds_stock', {
        max: this.stockBeforeDisplay(),
        unit: this.selectedUnitLabel(),
      });
    }
    return '';
  });

  constructor() {
    effect(() => {
      const src = this.selectedSource();
      const dst = this.selectedDest();
      if (src && dst && src === dst) {
        this.selectedDest.set('');
      }
    }, { allowSignalWrites: true });

    effect(() => {
      const p = this.product();
      if (p) {
        const current = this.selectedUnit();
        const available = this.availableUnits();
        if (!current || !available.includes(current)) {
          this.selectedUnit.set(this.baseUnit());
        }
      }
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    this.transferStore.loadLocations();
    const pid = this.route.snapshot.queryParamMap.get('productId');
    if (pid) {
      this.productId.set(pid);
      this.loadProduct(pid);
    }
  }

  onProductSelected(item: { id: string }): void {
    if (!item?.id) return;
    this.currentStep.set(0);
    this.wizardError.set(null);
    this.productId.set(item.id);
    this.loadProduct(item.id);
  }

  onSourceSelected(event: { code: string; label: string }): void {
    this.wizardError.set(null);
    this.selectedSource.set(event.code);
  }

  onDestSelected(event: { code: string; label: string }): void {
    this.wizardError.set(null);
    this.selectedDest.set(event.code);
  }

  onQuantityChange(qty: number): void {
    this.wizardError.set(null);
    this.quantity.set(Number(qty || 0));
  }

  onUnitChange(unit: string): void {
    this.wizardError.set(null);
    this.selectedUnit.set(unit || this.baseUnit());
  }

  nextStep(): void {
    if (this.submitting() || this.transferStore.quickLoading() || this.currentStep() >= this.wizardSteps.length - 1) return;
    let error: string | null = null;

    if (!this.productId()) error = this.translate.instant('stock.transfer.missing_product');
    else if (this.product()?.active === false) error = this.translate.instant('stock.transfer.product_inactive');
    else if (this.locations().length < 2) error = this.translate.instant('stock.transfer.two_locations_required');
    else if (this.currentStep() === 0) {
      error = this.sourceError() || this.destError() || (this.selectedSource() === this.selectedDest()
        ? this.translate.instant('stock.transfer.same_location')
        : '');
      error ||= this.selectedUnit() ? '' : this.translate.instant('stock.transfer.unit_required');
    } else {
      error = this.quantityError();
    }

    this.wizardError.set(error || null);
    if (error) {
      focusFirstError();
      return;
    }
    this.currentStep.update(step => step + 1);
    this.focusCurrentStepHeading();
  }

  previousStep(): void {
    if (this.submitting() || this.transferStore.quickLoading()) return;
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

  onEnterSubmit(): void {
    if (this.currentStep() < this.wizardSteps.length - 1) this.nextStep();
    else this.submit();
  }

  retry(): void {
    const pid = this.productId();
    if (pid) {
      this.loadProduct(pid);
    }
  }

  private loadProduct(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.getById(id).pipe(
      catchError(() => {
        this.error.set(this.translate.instant('stock.transfer.load_error'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe((p) => {
      if (p) {
        this.product.set(p);
      } else if (!this.error()) {
        this.error.set(this.translate.instant('stock.transfer.load_error'));
      }
    });
  }

  submit(event?: Event): void {
    event?.preventDefault();
    if (this.currentStep() !== this.wizardSteps.length - 1 || this.showConfirm() || this.submitting()) return;
    if (!this.canSubmit()) {
      focusFirstError();
      return;
    }
    this.submitError.set(null);
    this.showConfirm.set(true);
  }

  readonly confirmSummary = computed(() => {
    const p = this.product();
    const qty = Number(this.quantity() || 0);
    return [
      `${this.translate.instant('stock.transfer.confirm_product')}: ${p?.designation ?? ''}`,
      `${this.translate.instant('stock.transfer.confirm_source')}: ${this.selectedSourceLabel() || ''}`,
      `${this.translate.instant('stock.transfer.confirm_dest')}: ${this.selectedDestLabel() || ''}`,
      `${this.translate.instant('stock.transfer.confirm_quantity')}: ${this.formatQuantity(qty)} ${this.selectedUnitLabel()}`,
    ].join(' · ');
  });

  confirmTransfer(): void {
    const pid = this.productId();
    const src = this.selectedSource();
    const dst = this.selectedDest();
    const qty = Number(this.quantity() || 0);
    if (this.currentStep() !== this.wizardSteps.length - 1 || !this.canSubmit()) {
      this.showConfirm.set(false);
      this.submitError.set(this.validationMessage() || this.translate.instant('stock.transfer.submit_error'));
      return;
    }

    this.submitting.set(true);
    this.submitError.set(null);

    this.transferStore.transfer({
      fromLocationCode: src,
      toLocationCode: dst,
      items: [{ productId: pid, quantity: qty }],
    }, toBackendUnit(this.selectedUnit() || this.baseUnit())).pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: () => {
        this.showConfirm.set(false);
        this.toast.success(this.translate.instant('stock.transfer.success_msg'));
        this.router.navigate(['/app/products', pid]);
      },
      error: (err: unknown) => {
        this.showConfirm.set(false);
        const i18nKey = parseStockMovementError(err, 'stock.transfer.submit_error');
        const message = this.translate.instant(i18nKey);
        this.submitError.set(message);
        this.toast.error(message);
        focusFirstError();
      },
    });
  }

  private formatQuantity(value: number): string {
    return Number(value || 0).toLocaleString(this.formatLocale(), { maximumFractionDigits: 3 });
  }

  private stockForSelectedSource(): number {
    const p = this.product();
    if (!p) return 0;
    const stock = getProductStockForUnit(p, this.selectedUnit() || this.baseUnit());
    const source = this.selectedSource();
    if (source && stock?.locations?.length) {
      const line = stock.locations.find(item => item.code.toLowerCase() === source.toLowerCase());
      return Number(line?.quantity ?? 0);
    }
    if (stock?.totalQuantity != null) return Number(stock.totalQuantity);
    return toUiUnit(this.selectedUnit() || this.baseUnit()) === toUiUnit(this.baseUnit())
      ? Number(p.stockTotal ?? 0)
      : 0;
  }
}
