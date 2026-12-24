import { CommonModule, UpperCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, Subject, catchError, debounceTime, defaultIfEmpty, finalize, map, of, switchMap } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { SmpNumberInputComponent } from '../../../shared/ui/smp-number-input.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { CategoryRepository } from '../data/category.repository';
import { ProductRepository } from '../data/product.repository';
import { ProductIntentFactory } from '../services/product-intent.factory';
import { ProductCategory } from '../models/category.model';
import {
  IndicativePriceCalculation,
  ProductComposition,
  ProductCreateRequest,
  ProductSummary,
  TaxDefinitionResponse,
  UpdateProductUnitHierarchyRequest,
  toBackendUnit,
  toUiUnit,
  unitIcon,
  unitKey,
} from '../models/product.model';
import { ProductCompositionService } from '../services/product-composition.service';
import { CompanyService } from '../../../core/services/company.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { StockMovementStore } from '../../stock/stores/stock-movement.store';
import { StockInitializeRequest } from '../../stock/models/stock.model';
import { LocationSelectorComponent } from '../../../shared/business-selectors/location-selector/location-selector.component';
import { ProductImageManagerComponent } from '../components/product-image-manager.component';
import { LocationService } from '../../stock/services/location.service';

interface ProductCreationDraft {
  identity: {
    nom: string;
    sku: string;
    categorieId: string;
    codeBarres: string;
    brand: string;
    description: string;
  };
  pricing: {
    prixAchat: number;
    prixVente: number;
    tvaApplicable: boolean;
    vatRatePercent: number;
    taxCode: string;
    unitPrices: Record<string, UnitPriceDraft>;
  };
  units: {
    baseUnit: string;
  };
  composition: ProductComposition;
  initialStock: {
    location: string;
    quantity: number;
    unit: string;
  };
}

type WizardStep = 1 | 2 | 3 | 4;

interface UnitPriceDraft {
  purchase: number;
  sale: number;
  purchaseManual: boolean;
  saleManual: boolean;
}

interface PendingStockInitialization {
  product: ProductSummary;
  request: StockInitializeRequest;
  navigate: boolean;
}

const STEP_LABELS = [
  'products.create.step_identity',
  'products.create.step_units',
  'products.create.step_pricing',
  'products.create.step_stock',
] as const;

@Component({
  selector: 'app-product-create-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    ProductImageManagerComponent,
    LocationSelectorComponent,
    TranslatePipe,
    UpperCasePipe,
    SmpButtonComponent,
    SmpFieldComponent,
    SmpNumberInputComponent,
    ErrorStateComponent,
    SkeletonListComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'products.create.eyebrow' | translate"
      [title]="'products.create.title' | translate"
      [description]="'products.create.description' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/products">{{ 'products.create.back_btn' | translate }}</a>
      <a class="smp-action-secondary" routerLink="/app/products/categories">{{ 'products.create.categories_btn' | translate }}</a>
    </app-page-header>

    <!-- Stepper Progress Bar -->
    <nav class="stepper-bar">
      <div class="stepper-track">
        <ng-container *ngFor="let label of stepLabels; let i = index">
          <button
            class="step-dot"
            [class.active]="currentStep() === i + 1"
            [class.completed]="i + 1 < currentStep()"
            [class.future]="i + 1 > currentStep()"
            (click)="goToStep(i + 1)"
            [disabled]="i + 1 > currentStep() || !!stockInitializationFailure()"
            type="button"
          >
            <span class="dot">
              <span *ngIf="i + 1 < currentStep()" class="check">✓</span>
              <span *ngIf="i + 1 >= currentStep()">{{ i + 1 }}</span>
            </span>
            <span class="step-label">{{ label | translate }}</span>
          </button>
          <div class="connector" *ngIf="i < stepLabels.length - 1" [class.filled]="i + 1 < currentStep()"></div>
        </ng-container>
      </div>
    </nav>

    <form class="wizard-body" #wizardForm="ngForm" (ngSubmit)="onStepAction()">
      <fieldset class="wizard-fields" [disabled]="!!stockInitializationFailure()">

      <!-- Step 1: Identity -->
      <section class="smp-card step-card" *ngIf="currentStep() === 1">
        <div class="section-head">
          <span class="smp-pill">01</span>
          <div>
            <h3>{{ 'products.create.identity_title' | translate }}</h3>
            <p>{{ 'products.create.identity_desc' | translate }}</p>
          </div>
        </div>

        <div class="step-content">
          <div class="form-grid">
            <app-smp-field [label]="'products.create.name_label' | translate" [required]="true">
              <input name="nom" [(ngModel)]="draft.identity.nom" (input)="onNameChange(draft.identity.nom)" [placeholder]="'products.create.name_placeholder' | translate" />
            </app-smp-field>
            <app-smp-field [label]="'products.create.sku_label' | translate">
              <input name="sku" [ngModel]="draft.identity.sku" (input)="onSkuChange($any($event.target).value)" [placeholder]="'products.create.sku_placeholder' | translate" />
              <small class="field-hint" *ngIf="skuChecking()">{{ 'products.create.sku_checking' | translate }}</small>
              <small class="field-error" *ngIf="skuError()">⚠ {{ skuError() }}</small>
              <small class="field-hint" *ngIf="!skuManuallyEdited">{{ 'products.create.sku_autogen_hint' | translate }}</small>
            </app-smp-field>
            <app-smp-field [label]="'products.create.category_label' | translate" [required]="true">
              <select name="categorieId" [(ngModel)]="draft.identity.categorieId">
                <option value="" disabled>{{ 'products.create.category_choose' | translate }}</option>
                <option *ngFor="let category of categories(); trackBy: trackByIndex" [value]="category.id">{{ category.name }}</option>
              </select>
              <app-skeleton-list *ngIf="categoriesLoading()" [rows]="1" />
              <small *ngIf="!categoriesLoading() && categories().length === 0">{{ 'products.create.categories_empty' | translate }}</small>
            </app-smp-field>
            <app-smp-field [label]="'products.create.barcode_label' | translate">
              <input name="codeBarres" [(ngModel)]="draft.identity.codeBarres" [placeholder]="'products.create.barcode_placeholder' | translate" />
            </app-smp-field>
            <app-smp-field [label]="'products.create.brand_label' | translate">
              <input name="brand" [(ngModel)]="draft.identity.brand" [placeholder]="'products.create.brand_placeholder' | translate" />
            </app-smp-field>
            <app-smp-field class="wide" [label]="'products.create.description_label' | translate">
              <textarea name="description" [(ngModel)]="draft.identity.description" rows="3" [placeholder]="'products.create.description_placeholder' | translate"></textarea>
            </app-smp-field>
          </div>
          <app-product-image-manager class="image-block" [canEdit]="true" />
        </div>
      </section>

      <!-- Step 3: Pricing -->
      <section class="smp-card step-card" *ngIf="currentStep() === 3">
        <div class="section-head">
          <span class="smp-pill">03</span>
          <div>
            <h3>{{ 'products.create.pricing_title' | translate }}</h3>
            <p>{{ 'products.create.pricing_desc' | translate }}</p>
          </div>
        </div>

        <div class="step-content pricing-layout">
          <section class="price-entry-section" aria-labelledby="create-purchase-heading">
            <div class="price-section-heading">
              <h4 id="create-purchase-heading">{{ 'products.create.purchase_section' | translate }}</h4>
              <span class="basis-badge">{{ 'products.create.basis_ht' | translate }}</span>
            </div>
            <app-smp-number-input
              [value]="draft.pricing.prixAchat"
              (valueChange)="onPurchasePriceChange($event)"
              [label]="'products.create.purchase_price_label' | translate"
              [min]="0"
              [step]="0.001"
            />
            <span class="currency-hint">{{ currencySvc.currency || ('products.create.currency_unavailable' | translate) }}</span>
          </section>
          <section class="price-entry-section" aria-labelledby="create-sale-heading">
            <div class="price-section-heading">
              <h4 id="create-sale-heading">{{ 'products.create.sale_section' | translate }}</h4>
              <span class="basis-badge">{{ 'products.create.basis_ttc' | translate }}</span>
            </div>
            <app-smp-number-input
              [value]="draft.pricing.prixVente"
              (valueChange)="onSalePriceChange($event)"
              [label]="'products.create.sale_price_label' | translate"
              [min]="0"
              [step]="0.001"
            />
            <span class="currency-hint">{{ currencySvc.currency || ('products.create.currency_unavailable' | translate) }}</span>
          </section>
          <section class="fiscal-entry-section" aria-labelledby="create-fiscal-heading">
            <h4 id="create-fiscal-heading">{{ 'products.create.tax_section' | translate }}</h4>
            <label class="smp-label" for="product-tax-code">{{ 'products.create.tax_code_label' | translate }}</label>
            <select id="product-tax-code" name="taxCode" [(ngModel)]="draft.pricing.taxCode" (ngModelChange)="onTaxCodeChange($event)" class="smp-select">
              <option value="">{{ 'products.create.tax_code_none' | translate }}</option>
              <option *ngFor="let td of taxDefinitions()" [value]="td.code">
                {{ td.name }} ({{ displayRate(td.rate) }}%)
              </option>
            </select>
          </section>
          <section class="pricing-summary" aria-live="polite" aria-labelledby="create-pricing-summary-heading">
            <h4 id="create-pricing-summary-heading">{{ 'products.create.pricing_summary_title' | translate }}</h4>
            <div class="summary-row">
              <span>{{ 'products.create.purchase_price_label' | translate }}</span>
              <strong>{{ isPurchasePriceConfigured() ? pricingSummary(draft.pricing.prixAchat, 'HT') : ('products.create.price_unset' | translate) }}</strong>
            </div>
            <div class="summary-row">
              <span>{{ 'products.create.sale_price_label' | translate }}</span>
              <strong>{{ isSalePriceConfigured() ? pricingSummary(draft.pricing.prixVente, 'TTC') : ('products.create.price_unset' | translate) }}</strong>
            </div>
          </section>
          <div class="preview" [class.negative]="marginTone() === 'negative'">
            <span>{{ 'products.create.margin_label' | translate }}</span>
            <strong>{{ marginNA() ? ('products.create.margin_na' | translate) : (estimatedMargin() | number: '1.1-1') + '%' }}</strong>
          </div>

          <div class="unit-pricing-panel" *ngIf="derivedPricingUnits().length">
            <div class="unit-pricing-head">
              <strong>{{ 'products.create.unit_pricing_title' | translate }}</strong>
              <small>{{ 'products.create.unit_pricing_desc' | translate }}</small>
            </div>
            <div class="unit-price-row" *ngFor="let u of derivedPricingUnits(); trackBy: trackByIndex">
              <div class="unit-price-name">
                <strong>{{ unitLabel(u) }}</strong>
                <small>{{ unitFactorLabel(u) }}</small>
              </div>
              <label>
                <span>{{ 'products.create.purchase_price_label' | translate }}</span>
                <input type="number" min="0" step="0.001" [name]="'purchase_' + u" [ngModel]="configuredUnitPrice(u, 'purchase')" (ngModelChange)="onUnitPurchasePriceChange(u, $event)" />
                <small>{{ unitPriceHint(u, 'purchase') }}</small>
              </label>
              <label>
                <span>{{ 'products.create.sale_price_label' | translate }}</span>
                <input type="number" min="0" step="0.001" [name]="'sale_' + u" [ngModel]="configuredUnitPrice(u, 'sale')" (ngModelChange)="onUnitSalePriceChange(u, $event)" />
                <small>{{ unitPriceHint(u, 'sale') }}</small>
              </label>
            </div>
          </div>
        </div>
      </section>

      <!-- Step 2: Product Composition (S13.3) -->
      <section class="smp-card step-card" *ngIf="currentStep() === 2">
        <div class="section-head">
          <span class="smp-pill">02</span>
          <div>
            <h3>{{ 'products.unit_config.title' | translate }}</h3>
            <p>{{ 'products.unit_config.desc' | translate }}</p>
          </div>
        </div>

        <div class="step-content composition-container">
          <!-- ZONE 1: UNITÉ DE BASE -->
          <div class="zone-block">
            <span class="zone-tag">{{ 'products.unit_config.section_base' | translate | uppercase }}</span>
            <div class="base-card-box">
              <img [src]="unitIcon(draft.units.baseUnit)" class="domain-icon domain-icon-md" alt="" aria-hidden="true" />
              <div class="base-info-box">
                <div class="base-title-row">
                  <h4>{{ unitLabel(draft.units.baseUnit) | uppercase }}</h4>
                  <span class="base-pill">{{ 'products.unit_config.base_fundamental' | translate }}</span>
                </div>
                <p class="base-sub-txt">{{ 'products.unit_config.base_reference_hint' | translate }}</p>
              </div>
              <div class="base-select-wrap">
                <select name="baseUnit" [(ngModel)]="draft.units.baseUnit" (ngModelChange)="onBaseUnitChanged()">
                  <option *ngFor="let u of baseOptions" [value]="u">{{ ('products.unit.' + u) | translate }}</option>
                </select>
              </div>
            </div>
          </div>

          <!-- ZONE 2: CONDITIONNEMENTS (CARTON & PALETTE) -->
          <div class="zone-block">
            <span class="zone-tag">{{ 'products.unit_config.compound_units' | translate | uppercase }}</span>

            <div class="packaging-cards-grid">
              <!-- CARTON CARD -->
              <div class="packaging-tier-card" [class.active-card]="draft.composition.carton.enabled" [class.inactive-card]="!draft.composition.carton.enabled">
                <div class="tier-card-top">
                  <div class="tier-identity">
                    <img [src]="unitIcon('CARTON')" class="domain-icon domain-icon-md" alt="" aria-hidden="true" />
                    <strong>{{ unitLabel('CARTON') | uppercase }}</strong>
                  </div>
                  <div class="tier-toggle-wrap">
                    <label class="custom-toggle">
                      <input
                        type="checkbox"
                        [(ngModel)]="draft.composition.carton.enabled"
                        name="cartonEnabled"
                        (ngModelChange)="onCompositionChanged()"
                      />
                      <span class="toggle-slider"></span>
                    </label>
                    <span class="toggle-txt" [class.active-txt]="draft.composition.carton.enabled">
                      {{ draft.composition.carton.enabled ? ('products.unit_config.active' | translate) : ('products.unit_config.inactive' | translate) }}
                    </span>
                  </div>
                </div>

                <div class="tier-card-body" *ngIf="draft.composition.carton.enabled">
                  <div class="input-unit-line">
                    <label>{{ 'products.unit_config.contains_label' | translate }}</label>
                    <div class="stepper-input-wrap">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        [(ngModel)]="draft.composition.carton.quantityInBase"
                        name="cartonQty"
                        (ngModelChange)="onCompositionChanged()"
                        required
                      />
                      <span class="unit-suffix-lbl">{{ unitPluralLabel(draft.units.baseUnit, draft.composition.carton.quantityInBase) }}</span>
                    </div>
                    <small class="field-inline-error" *ngIf="compositionErrors()['carton.quantityInBase']">
                      ⚠ {{ compositionErrors()['carton.quantityInBase'] | translate }}
                    </small>
                  </div>

                  <div class="tier-formula-note" *ngIf="draft.composition.carton.quantityInBase > 0">
                    {{ 'products.unit_config.relation' | translate:{ parent: unitLabel('CARTON'), factor: draft.composition.carton.quantityInBase, child: unitPluralLabel(draft.units.baseUnit, draft.composition.carton.quantityInBase) } }}
                  </div>

                  <div class="tier-price-badge" *ngIf="cartonIndicativePrice() as price">
                    <span class="price-lbl">{{ 'products.unit_config.indicative_price' | translate }}</span>
                    <strong class="price-val">{{ company.format(price.indicativePrice) }}</strong>
                    <small class="price-sub">{{ price.formula }}</small>
                  </div>
                </div>

                <div class="tier-placeholder" *ngIf="!draft.composition.carton.enabled">
                  <span>{{ 'products.unit_config.activate_to_configure' | translate }}</span>
                </div>
              </div>

              <!-- PALETTE CARD -->
              <div class="packaging-tier-card" [class.active-card]="draft.composition.palette.enabled" [class.inactive-card]="!draft.composition.palette.enabled">
                <div class="tier-card-top">
                  <div class="tier-identity">
                    <img [src]="unitIcon('PALETTE')" class="domain-icon domain-icon-md" alt="" aria-hidden="true" />
                    <strong>{{ unitLabel('PALETTE') | uppercase }}</strong>
                  </div>
                  <div class="tier-toggle-wrap">
                    <label class="custom-toggle">
                      <input
                        type="checkbox"
                        [(ngModel)]="draft.composition.palette.enabled"
                        name="paletteEnabled"
                        (ngModelChange)="onCompositionChanged()"
                      />
                      <span class="toggle-slider"></span>
                    </label>
                    <span class="toggle-txt" [class.active-txt]="draft.composition.palette.enabled">
                      {{ draft.composition.palette.enabled ? ('products.unit_config.active' | translate) : ('products.unit_config.inactive' | translate) }}
                    </span>
                  </div>
                </div>

                <div class="tier-card-body" *ngIf="draft.composition.palette.enabled">
                  <div class="input-unit-line">
                    <label>{{ 'products.unit_config.contains_label' | translate }}</label>
                    <div class="stepper-input-wrap">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        [(ngModel)]="draft.composition.palette.quantityInCartons"
                        name="paletteQty"
                        (ngModelChange)="onCompositionChanged()"
                        required
                      />
                      <span class="unit-suffix-lbl">{{ unitPluralLabel(draft.composition.carton.enabled ? 'CARTON' : draft.units.baseUnit, draft.composition.palette.quantityInCartons) }}</span>
                    </div>
                    <small class="field-inline-error" *ngIf="compositionErrors()['palette.quantityInCartons']">
                      ⚠ {{ compositionErrors()['palette.quantityInCartons'] | translate }}
                    </small>
                  </div>

                  <div class="tier-formula-note" *ngIf="draft.composition.palette.quantityInCartons > 0">
                    {{ 'products.unit_config.relation' | translate:{ parent: unitLabel('PALETTE'), factor: draft.composition.palette.quantityInCartons, child: unitPluralLabel(draft.composition.carton.enabled ? 'CARTON' : draft.units.baseUnit, draft.composition.palette.quantityInCartons) } }}
                    <ng-container *ngIf="draft.composition.carton.enabled && draft.composition.carton.quantityInBase > 0">
                      · {{ 'products.unit_config.base_equivalent' | translate:{ value: draft.composition.palette.quantityInCartons * draft.composition.carton.quantityInBase, unit: unitPluralLabel(draft.units.baseUnit, draft.composition.palette.quantityInCartons * draft.composition.carton.quantityInBase) } }}
                    </ng-container>
                  </div>

                  <div class="tier-price-badge" *ngIf="paletteIndicativePrice() as price">
                    <span class="price-lbl">{{ 'products.unit_config.indicative_price' | translate }}</span>
                    <strong class="price-val">{{ company.format(price.indicativePrice) }}</strong>
                    <small class="price-sub">{{ price.formula }}</small>
                  </div>
                </div>

                <div class="tier-placeholder" *ngIf="!draft.composition.palette.enabled">
                  <span>{{ 'products.unit_config.activate_to_configure' | translate }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- ZONE 3: APERÇU DE LA COMPOSITION -->
          <div class="zone-block">
            <div class="preview-box">
              <div class="preview-head">
                <span class="preview-title-lbl">{{ 'products.unit_config.preview_title' | translate | uppercase }}</span>
                <span class="preview-status-pill" [class.pill-valid]="isCompositionValid()" [class.pill-invalid]="!isCompositionValid()">
                  {{ isCompositionValid() ? ('products.unit_config.composition_coherent' | translate) : ('products.unit_config.composition_incoherent' | translate) }}
                </span>
              </div>

              <!-- Flow diagram -->
              <div class="flow-diagram-row">
                <!-- Base Node -->
                <div class="flow-box">
                  <span class="flow-box-name">{{ unitLabel(draft.units.baseUnit) | uppercase }}</span>
                  <span class="flow-box-val">1</span>
                </div>

                <!-- Carton Node -->
                <ng-container *ngIf="draft.composition.carton.enabled && draft.composition.carton.quantityInBase > 0">
                  <div class="flow-arrow-wrap">
                    <span class="arrow-factor">× {{ draft.composition.carton.quantityInBase }}</span>
                    <span class="arrow-glyph">&rarr;</span>
                  </div>
                  <div class="flow-box">
                    <span class="flow-box-name">{{ unitLabel('CARTON') | uppercase }}</span>
                    <span class="flow-box-val">{{ draft.composition.carton.quantityInBase }}</span>
                  </div>
                </ng-container>

                <!-- Palette Node -->
                <ng-container *ngIf="draft.composition.palette.enabled && draft.composition.palette.quantityInCartons > 0">
                  <div class="flow-arrow-wrap">
                    <span class="arrow-factor">× {{ draft.composition.palette.quantityInCartons }}</span>
                    <span class="arrow-glyph">&rarr;</span>
                  </div>
                  <div class="flow-box">
                    <span class="flow-box-name">{{ unitLabel('PALETTE') | uppercase }}</span>
                    <span class="flow-box-val">{{ totalPaletteInBase() }}</span>
                  </div>
                </ng-container>
              </div>

              <!-- Dynamic text summary -->
              <div class="preview-summary-list" *ngIf="compositionSummaries().length">
                <p *ngFor="let line of compositionSummaries(); trackBy: trackByIndex">{{ line }}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Step 4: Initial Stock & Summary -->
      <section class="smp-card step-card" *ngIf="currentStep() === 4">
        <div class="section-head">
          <span class="smp-pill">04</span>
          <div>
            <h3>{{ 'products.create.stock_title' | translate }}</h3>
            <p>{{ 'products.create.stock_desc' | translate }}</p>
          </div>
        </div>

        <div class="step-content">
          <div class="form-grid">
            <app-smp-field class="wide" [label]="'products.create.stock_location_label' | translate">
              <app-location-selector
                [selectedCode]="draft.initialStock.location"
                [placeholder]="'products.create.stock_location_placeholder' | translate"
                (locationSelected)="onLocationSelected($event.code)">
              </app-location-selector>
              <small *ngIf="locationsLoading()">{{ 'products.create.locations_loading' | translate }}</small>
            </app-smp-field>
            <app-smp-number-input
              [value]="draft.initialStock.quantity"
              (valueChange)="onInitialStockQuantityChange($event)"
              [label]="'products.create.stock_quantity_label' | translate"
              [min]="0"
              [step]="1"
            />
          </div>
          <div class="stock-unit-select">
            <app-smp-field [label]="'products.create.stock_unit_label' | translate">
              <select name="stockUnit" [(ngModel)]="draft.initialStock.unit">
                <option *ngFor="let u of availableUnitsForStock()" [value]="u">{{ unitLabel(u) }}</option>
              </select>
              <small *ngIf="initialStockEquivalence()">{{ initialStockEquivalence() }}</small>
            </app-smp-field>
          </div>

          <!-- Summary -->
          <div class="summary-card">
            <h4>{{ 'products.create.summary_title' | translate }}</h4>
            <div class="summary-grid">
              <div class="summary-row"><span class="summary-label">{{ 'products.create.name_label' | translate }}</span><strong>{{ draft.identity.nom }}</strong></div>
              <div class="summary-row"><span class="summary-label">{{ 'products.create.sku_label' | translate }}</span><strong>{{ draft.identity.sku }}</strong></div>
              <div class="summary-row" *ngIf="draft.identity.codeBarres"><span class="summary-label">{{ 'products.create.barcode_label' | translate }}</span><strong>{{ draft.identity.codeBarres }}</strong></div>
              <div class="summary-row"><span class="summary-label">{{ 'products.create.purchase_price_label' | translate }}</span><strong>{{ isPurchasePriceConfigured() ? currencySvc.format(draft.pricing.prixAchat) : '—' }}</strong></div>
              <div class="summary-row"><span class="summary-label">{{ 'products.create.sale_price_label' | translate }}</span><strong>{{ isSalePriceConfigured() ? currencySvc.format(draft.pricing.prixVente) : '—' }}</strong></div>
              <div class="summary-row"><span class="summary-label">{{ 'products.unit_config.base_label' | translate }}</span><strong>{{ unitLabel(draft.units.baseUnit) }}</strong></div>
              <div class="summary-row" *ngIf="compositionSummaries().length">
                <span class="summary-label">{{ 'products.unit_config.compound_units' | translate }}</span>
                <strong>{{ compositionSummaries().join(', ') }}</strong>
              </div>
              <div class="summary-row" *ngIf="draft.initialStock.quantity > 0 && draft.initialStock.location"><span class="summary-label">{{ 'products.create.stock_location_label' | translate }}</span><strong>{{ draft.initialStock.location }}</strong></div>
              <div class="summary-row" *ngIf="draft.initialStock.quantity > 0"><span class="summary-label">{{ 'products.create.stock_quantity_label' | translate }}</span><strong>{{ draft.initialStock.quantity }} {{ unitLabel(draft.initialStock.unit) }}</strong></div>
              <div class="summary-row" *ngIf="initialStockEquivalence()"><span class="summary-label">{{ 'products.create.stock_base_equivalent_label' | translate }}</span><strong>{{ initialStockEquivalence() }}</strong></div>
            </div>
          </div>
        </div>
      </section>
      </fieldset>

      <section class="stock-init-partial" *ngIf="stockInitializationFailure() as pending" role="alert" aria-live="assertive">
        <h3>{{ 'products.create.stock_init_partial_title' | translate }}</h3>
        <p>{{ 'products.create.err_stock_init_failed' | translate }}</p>
        <p>
          {{ 'products.create.stock_init_pending_details' | translate: {
            product: pending.product.designation,
            quantity: pending.request.quantity,
            unit: unitLabel(pending.request.unit),
            location: pending.request.locationCode
          } }}
        </p>
        <p class="stock-init-retry-error" *ngIf="stockInitializationError()">{{ stockInitializationError() }}</p>
        <div class="stock-init-actions">
          <button smpButton variant="primary" type="button" [loading]="loading()" [disabled]="loading()" (click)="retryStockInitialization()">
            {{ 'products.create.stock_init_retry' | translate }}
          </button>
          <button smpButton variant="secondary" type="button" [disabled]="loading()" (click)="continueWithoutStock()">
            {{ 'products.create.stock_init_continue' | translate }}
          </button>
        </div>
      </section>

      <!-- Global error -->
      <app-error-state *ngIf="error() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="retryLastAction()" />

      <!-- Navigation -->
      <nav class="step-nav">
        <a class="smp-action-secondary cancel-btn" routerLink="/app/products">{{ 'products.create.cancel_btn' | translate }}</a>
        <div class="nav-right">
          <button smpButton variant="secondary" type="button" *ngIf="currentStep() > 1" [disabled]="!!stockInitializationFailure()" (click)="prevStep()">← {{ 'products.create.prev_btn' | translate }}</button>
          <button smpButton variant="primary" type="submit" *ngIf="currentStep() < 4" [disabled]="!!stockInitializationFailure()">{{ 'products.create.next_btn' | translate }} →</button>
          <button smpButton variant="primary" type="submit" *ngIf="currentStep() === 4" [loading]="loading()" [disabled]="submitBlocked()">{{ 'products.create.submit_btn' | translate }}</button>
          <button smpButton variant="secondary" type="button" *ngIf="currentStep() === 4" [loading]="loading()" [disabled]="submitBlocked()" (click)="submitAndContinue()">{{ 'products.create.submit_continue_btn' | translate }}</button>
        </div>
      </nav>

    </form>
  `,
  styles: [
    `
      .stepper-bar { padding: 0 var(--smp-space-4); margin-bottom: var(--smp-space-4); }
      .stepper-track { display: flex; align-items: center; justify-content: center; gap: 0; }
      .step-dot { display: flex; flex-direction: column; align-items: center; gap: 6px; background: none; border: none; cursor: pointer; padding: 8px 12px; min-width: 80px; transition: opacity .2s; }
      .step-dot:disabled { cursor: default; }
      .step-dot .dot { width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: .85rem; border: 2px solid var(--smp-border); color: var(--smp-muted); background: var(--smp-surface-soft); transition: all .25s ease; }
      .step-dot.active .dot { border-color: var(--smp-primary); background: var(--smp-primary); color: #fff; box-shadow: 0 0 0 4px var(--smp-primary-soft); }
      .step-dot.completed .dot { border-color: var(--smp-success); background: var(--smp-success); color: #fff; }
      .step-dot.completed .dot .check { font-size: 1rem; }
      .step-label { font-size: .72rem; font-weight: 800; color: var(--smp-muted); letter-spacing: .02em; text-transform: uppercase; white-space: nowrap; }
      .step-dot.active .step-label { color: var(--smp-primary); }
      .step-dot.completed .step-label { color: var(--smp-success); }
      .connector { flex: 1; height: 2px; background: var(--smp-border); min-width: 24px; max-width: 80px; transition: background .25s; }
      .connector.filled { background: var(--smp-success); }

      .wizard-body { max-width: 760px; margin: 0 auto; display: grid; gap: var(--smp-space-4); }
      .wizard-fields { display: grid; gap: var(--smp-space-4); border: 0; min-width: 0; padding: 0; margin: 0; }
      .step-card { padding: 24px; display: grid; gap: 18px; animation: stepIn .3s ease-out; }
      .stock-init-partial { padding: 16px; border: 1px solid var(--smp-warning); border-radius: 6px; background: var(--smp-warning-soft); }
      .stock-init-partial h3, .stock-init-partial p { margin: 0 0 8px; }
      .stock-init-retry-error { color: var(--smp-danger); }
      .stock-init-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
      @keyframes stepIn { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
      .section-head { display: flex; gap: var(--smp-space-3); align-items: start; }
      .section-head h3 { margin: 6px 0 4px; font-size: 1.22rem; letter-spacing: -.03em; font-weight: 850; }
      .section-head p { margin: 0; color: var(--smp-muted); line-height: 1.42; font-size: 0.88rem; }
      .step-content { display: grid; gap: 16px; }
      .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
      .wide { grid-column: 1/-1; }
      .image-block { margin-top: 8px; }

      .pricing-layout { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; max-width: none; }
      .price-entry-section, .fiscal-entry-section { display: grid; align-content: start; gap: 12px; min-width: 0; padding: 16px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-md); background: var(--smp-surface); }
      .price-section-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .price-section-heading h4, .fiscal-entry-section h4, .pricing-summary h4 { margin: 0; color: var(--smp-text); font-size: .95rem; }
      .basis-badge { flex: 0 0 auto; padding: 4px 9px; border-radius: 999px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .72rem; font-weight: 800; }
      .currency-hint { color: var(--smp-muted); font-size: .78rem; font-weight: 700; }
      .fiscal-entry-section { grid-column: 1 / -1; }
      .pricing-summary { display: grid; gap: 8px; grid-column: 1 / -1; padding: 16px; border-inline-start: 3px solid var(--smp-primary); border-radius: var(--smp-radius-sm); background: var(--smp-surface-soft); }
      .pricing-summary .summary-row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-top: 8px; border-top: 1px solid var(--smp-border); }
      .pricing-summary .summary-row span { color: var(--smp-muted); font-size: .82rem; }
      .pricing-summary .summary-row strong { color: var(--smp-text); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; text-align: end; }
      .smp-label { display: block; color: var(--smp-muted); font-weight: 850; font-size: .82rem; margin-bottom: 4px; }
      .smp-select {
        width: 100%; padding: 10px 14px; border: 1px solid var(--smp-border);
        border-radius: var(--smp-radius-lg); background: var(--smp-surface);
        color: var(--smp-text); font-size: .88rem; font-weight: 500;
        cursor: pointer; transition: border-color .2s;
      }
      .smp-select:focus { outline: none; border-color: var(--smp-primary); box-shadow: 0 0 0 3px var(--smp-primary-soft); }
      .switch { display: flex; align-items: center; gap: 9px; color: var(--smp-text); }
      .preview { padding: 14px; border: 1px solid var(--smp-border); border-radius: 16px; background: var(--smp-success-soft); display: flex; justify-content: space-between; gap: var(--smp-space-3); align-items: center; }
      .pricing-layout > .preview { grid-column: 1/-1; }
      .preview span { color: var(--smp-success); font-weight: 850; }
      .preview strong { font-size: var(--smp-text-xl); color: var(--smp-success); letter-spacing: -.05em; }
      .preview.negative { background: var(--smp-danger-soft); }
      .preview.negative span, .preview.negative strong { color: var(--smp-danger); }
      .unit-pricing-panel { display: grid; grid-column: 1/-1; gap: 10px; padding: 12px; border: 1px solid var(--smp-border); border-radius: 14px; background: var(--smp-surface-soft); }
      .unit-pricing-head { display: grid; gap: 2px; }
      .unit-pricing-head strong { font-size: .92rem; font-weight: 900; }
      .unit-pricing-head small { color: var(--smp-muted); font-weight: 750; }
      .unit-price-row { display: grid; grid-template-columns: minmax(120px, .8fr) repeat(2, minmax(0, 1fr)); gap: 10px; align-items: start; padding: 10px 0; border-top: 1px solid var(--smp-border); }
      .unit-price-name { display: grid; gap: 2px; padding-top: 4px; }
      .unit-price-name strong { font-size: .9rem; font-weight: 900; }
      .unit-price-name small { color: var(--smp-muted); font-weight: 750; }
      .unit-price-row label span { color: var(--smp-muted); font-size: .76rem; font-weight: 850; }
      .unit-price-row input { width: 100%; }

      /* Composition Container */
      .composition-container { display: grid; gap: 18px; }
      .zone-block { display: grid; gap: 8px; }
      .zone-tag { font-size: 0.74rem; font-weight: 850; letter-spacing: 0.05em; color: var(--smp-muted); }

      /* Zone 1: Base Unit Card */
      .base-card-box { display: flex; align-items: center; gap: 14px; padding: 14px 18px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); border-radius: 14px; }
      .base-info-box { flex: 1; display: grid; gap: 2px; }
      .base-title-row { display: flex; align-items: center; gap: 10px; }
      .base-title-row h4 { margin: 0; font-size: 1rem; font-weight: 850; color: var(--smp-text); }
      .base-pill { font-size: 0.72rem; font-weight: 800; padding: 2px 8px; border-radius: 999px; background: var(--smp-primary-soft); color: var(--smp-primary); }
      .base-sub-txt { margin: 0; font-size: 0.8rem; color: var(--smp-muted); }
      .base-select-wrap select { padding: 8px 12px; border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface); font-weight: 750; color: var(--smp-text); }

      /* Zone 2: Packaging Grid */
      .packaging-cards-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .packaging-tier-card { border: 1px solid var(--smp-border); border-radius: 14px; padding: 16px; background: var(--smp-surface); display: grid; gap: 12px; transition: all 0.2s ease; }
      .packaging-tier-card.active-card { border-color: color-mix(in srgb, var(--smp-primary) 35%, var(--smp-border)); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03); }
      .packaging-tier-card.inactive-card { opacity: 0.65; background: var(--smp-surface-soft); }

      .tier-card-top { display: flex; justify-content: space-between; align-items: center; }
      .tier-identity { display: flex; align-items: center; gap: 8px; }
      .tier-identity strong { font-size: 0.94rem; font-weight: 850; }
      .tier-toggle-wrap { display: flex; align-items: center; gap: 8px; }

      /* Custom Toggle Switch */
      .custom-toggle { position: relative; display: inline-block; width: 36px; height: 20px; cursor: pointer; }
      .custom-toggle input { opacity: 0; width: 0; height: 0; }
      .toggle-slider { position: absolute; inset: 0; background-color: var(--smp-border); transition: 0.25s; border-radius: 999px; }
      .toggle-slider:before { position: absolute; content: ''; height: 14px; width: 14px; inset-inline-start: 3px; bottom: 3px; background-color: white; transition: 0.25s; border-radius: 50%; }
      .custom-toggle input:checked + .toggle-slider { background-color: var(--smp-primary); }
      .custom-toggle input:checked + .toggle-slider:before { transform: translateX(16px); }
      .toggle-txt { font-size: 0.76rem; font-weight: 800; color: var(--smp-muted); }
      .toggle-txt.active-txt { color: var(--smp-primary); }

      .tier-card-body { display: grid; gap: 10px; }
      .input-unit-line { display: grid; gap: 4px; }
      .input-unit-line label { font-size: 0.76rem; font-weight: 750; color: var(--smp-muted); }
      .stepper-input-wrap { position: relative; display: flex; align-items: center; }
      .stepper-input-wrap input { width: 100%; padding: 8px 12px; padding-inline-end: 75px; border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface); font-weight: 800; font-size: 0.96rem; color: var(--smp-text); outline: none; }
      .unit-suffix-lbl { position: absolute; inset-inline-end: 12px; color: var(--smp-muted); font-size: 0.8rem; font-weight: 750; pointer-events: none; }
      .field-inline-error { margin: 0; font-size: 0.76rem; font-weight: 800; color: var(--smp-danger); }
      .tier-formula-note { font-size: 0.8rem; font-weight: 750; color: var(--smp-text); padding: 5px 8px; background: var(--smp-surface-soft); border-radius: 6px; }
      .tier-price-badge { display: flex; flex-direction: column; gap: 1px; padding: 6px 10px; border: 1px dashed var(--smp-border); border-radius: 8px; background: var(--smp-surface-soft); }
      .price-lbl { font-size: 0.7rem; font-weight: 750; color: var(--smp-muted); text-transform: uppercase; }
      .price-val { font-size: 0.95rem; font-weight: 900; color: var(--smp-primary); }
      .price-sub { font-size: 0.72rem; color: var(--smp-muted); }
      .tier-placeholder { padding: 18px 10px; text-align: center; color: var(--smp-muted); font-size: 0.8rem; font-weight: 700; }

      /* Zone 3: Preview Box */
      .preview-box { border: 1px solid var(--smp-border); border-radius: 14px; padding: 14px 18px; background: var(--smp-surface-soft); display: grid; gap: 14px; }
      .preview-head { display: flex; justify-content: space-between; align-items: center; }
      .preview-title-lbl { font-size: 0.76rem; font-weight: 850; letter-spacing: 0.05em; color: var(--smp-muted); }
      .preview-status-pill { font-size: 0.76rem; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
      .pill-valid { background: var(--smp-success-soft); color: var(--smp-success); }
      .pill-invalid { background: var(--smp-danger-soft); color: var(--smp-danger); }

      .flow-diagram-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; padding: 6px 0; }
      .flow-box { display: flex; flex-direction: column; align-items: center; min-width: 85px; padding: 8px 12px; background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 10px; box-shadow: 0 2px 5px rgba(0,0,0,0.02); }
      .flow-box-name { font-size: 0.72rem; font-weight: 850; color: var(--smp-muted); }
      .flow-box-val { font-size: 1.1rem; font-weight: 900; color: var(--smp-primary); }
      .flow-arrow-wrap { display: flex; flex-direction: column; align-items: center; gap: 1px; }
      .arrow-factor { font-size: 0.72rem; font-weight: 850; color: var(--smp-accent); }
      .arrow-glyph { font-size: 1.1rem; font-weight: 900; color: var(--smp-muted); line-height: 1; }
      .preview-summary-list { text-align: center; border-top: 1px dashed var(--smp-border); padding-top: 8px; }
      .preview-summary-list p { margin: 2px 0; font-size: 0.84rem; font-weight: 750; color: var(--smp-text); }

      /* Summary & Stock */
      .summary-card { padding: 16px; border: 1px solid var(--smp-border); border-radius: 14px; background: var(--smp-surface-soft); }
      .summary-card h4 { margin: 0 0 12px; font-size: 1rem; font-weight: 900; letter-spacing: -.02em; }
      .summary-grid { display: grid; gap: 8px; }
      .summary-row { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--smp-border); }
      .summary-row:last-child { border-bottom: none; }
      .summary-label { color: var(--smp-muted); font-weight: 750; font-size: .82rem; }
      .summary-row strong { font-weight: 900; font-size: .9rem; }
      .stock-unit-select { max-width: 240px; }

      .field-error { color: var(--smp-danger, #e53e3e); font-weight: 800; font-size: .78rem; margin-top: 2px; }
      .field-hint { color: var(--smp-muted, #6B7280); font-size: .78rem; margin-top: 2px; }

      label:not(.switch) { display: grid; gap: 7px; color: var(--smp-muted); font-weight: 850; font-size: .82rem; }
      input, textarea, select { border: 1px solid var(--smp-border); border-radius: 14px; padding: 11px 12px; background: var(--smp-surface-soft); color: var(--smp-text); outline: 0; }
      input:focus, textarea:focus, select:focus { border-color: var(--smp-primary); box-shadow: 0 0 0 3px var(--smp-primary-soft); }
      small:not(.field-error) { color: var(--smp-muted); font-weight: 750; line-height: 1.3; }

      .step-nav { display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-top: 1px solid var(--smp-border); }
      .cancel-btn { font-weight: 800; }
      .nav-right { display: flex; gap: 10px; }

      @media(max-width: 768px) {
        .pricing-layout { grid-template-columns: 1fr; }
        .fiscal-entry-section, .pricing-summary, .unit-pricing-panel { grid-column: auto; }
        .form-grid { grid-template-columns: 1fr; }
        .unit-price-row { grid-template-columns: 1fr; }
        .packaging-cards-grid { grid-template-columns: 1fr; }
        .wide { grid-column: auto; }
        .step-label { display: none; }
        .step-dot { min-width: auto; padding: 8px 6px; }
        .connector { min-width: 16px; }
        .base-card-box { flex-direction: column; align-items: flex-start; }
        .base-select-wrap { width: 100%; }
        .base-select-wrap select { width: 100%; }
        .flow-diagram-row { flex-direction: column; }
        .arrow-glyph { transform: rotate(90deg); }
      }
    `,
  ],
})
export class ProductCreatePage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  private readonly translate = inject(TranslateService);
  private readonly repository = inject(ProductRepository);
  private readonly intentFactory = inject(ProductIntentFactory);
  private readonly categoryRepository = inject(CategoryRepository);
  private readonly router = inject(Router);
  readonly currencySvc = inject(CurrencyService);
  readonly company = inject(CompanyService);
  private readonly locationService = inject(LocationService);
  private readonly toast = inject(ToastService);
  private readonly compositionService = inject(ProductCompositionService);
  private readonly movementStore = inject(StockMovementStore);
  private readonly destroyRef = inject(DestroyRef);

  private readonly skuCheck$ = new Subject<string>();

  readonly loading = signal(false);
  readonly categoriesLoading = signal(false);
  readonly locationsLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly stockInitializationFailure = signal<PendingStockInitialization | null>(null);
  readonly stockInitializationError = signal<string | null>(null);
  readonly skuError = signal<string | null>(null);
  readonly skuChecking = signal(false);
  readonly categories = signal<ProductCategory[]>([]);
  readonly taxDefinitions = signal<TaxDefinitionResponse[]>([]);
  readonly currentStep = signal<WizardStep>(1);
  readonly defaultLocationCode = signal<string | null>(null);
  readonly submitBlocked = computed(
    () =>
      this.loading() ||
      this.locationsLoading() ||
      !!this.stockInitializationFailure() ||
      (!this.draft.initialStock.location.trim() && this.draft.initialStock.quantity > 0)
  );
  @ViewChild(ProductImageManagerComponent)
  private readonly imageManager?: ProductImageManagerComponent;

  readonly stepLabels = STEP_LABELS;
  readonly baseOptions = ['PIECE', 'KILOGRAMME', 'LITRE'];

  readonly unitLabel = (unit: string): string =>
    this.translate.instant(unitKey(toUiUnit(unit)));
  readonly unitPluralLabel = (unit: string, count: number): string => Math.abs(count) === 1
    ? this.unitLabel(unit)
    : this.translate.instant(`products.unit_plural.${toUiUnit(unit)}`);
  readonly unitIcon = unitIcon;

  readonly compositionSummaries = signal<string[]>([]);
  readonly compositionErrors = signal<Record<string, string | undefined>>({});
  readonly cartonIndicativePrice = signal<IndicativePriceCalculation | null>(null);
  readonly paletteIndicativePrice = signal<IndicativePriceCalculation | null>(null);

  skuManuallyEdited = false;
  private basePurchasePriceConfigured = false;
  private baseSalePriceConfigured = false;
  private customDraftInputEdited = false;
  @ViewChild('wizardForm')
  private wizardForm?: NgForm;

  draft: ProductCreationDraft = {
    identity: {
      nom: '',
      sku: '',
      categorieId: '',
      codeBarres: '',
      brand: '',
      description: '',
    },
    pricing: {
      prixAchat: 0,
      prixVente: 0,
      tvaApplicable: true,
      vatRatePercent: this.company.vatRate,
      taxCode: '',
      unitPrices: {},
    },
    units: { baseUnit: 'PIECE' },
    composition: this.compositionService.createDefaultComposition('PIECE'),
    initialStock: { location: '', quantity: 0, unit: 'PIECE' },
  };

  ngOnInit(): void {
    this.loadCategories();
    this.loadTaxDefinitions();
    this.loadCanonicalLocation();
    this.onCompositionChanged();
    this.skuCheck$
      .pipe(
        debounceTime(400),
        switchMap((sku) => this.checkSkuOnServer(sku)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  private checkSkuOnServer(sku: string): Observable<void> {
    const normalized = sku?.trim() ?? '';
    if (!normalized) {
      this.skuChecking.set(false);
      this.skuError.set(null);
      return of(undefined);
    }
    this.skuChecking.set(true);
    return this.repository.checkSkuAvailability(normalized).pipe(
      map((result) => {
        if (!result.available) {
          this.skuError.set(
            result.archived
              ? this.translate.instant('products.create.err_sku_used_history')
              : this.translate.instant('products.create.err_sku_exists')
          );
        } else {
          this.skuError.set(null);
        }
      }),
      catchError(() => {
        this.skuError.set(null);
        return of(undefined);
      }),
      finalize(() => this.skuChecking.set(false))
    );
  }

  // --- Composition & Pricing Binding ---

  onPurchasePriceChange(price: number): void {
    this.customDraftInputEdited = true;
    this.draft.pricing.prixAchat = this.toPositiveNumber(price);
    this.basePurchasePriceConfigured = Number.isFinite(Number(price)) && Number(price) >= 0;
    this.syncUnitPricesWithComposition();
    this.updateIndicativePrices();
  }

  onSalePriceChange(price: number): void {
    this.customDraftInputEdited = true;
    this.draft.pricing.prixVente = this.toPositiveNumber(price);
    this.baseSalePriceConfigured = Number.isFinite(Number(price)) && Number(price) >= 0;
    this.syncUnitPricesWithComposition();
    this.updateIndicativePrices();
  }

  isPurchasePriceConfigured(): boolean {
    return this.basePurchasePriceConfigured;
  }

  isSalePriceConfigured(): boolean {
    return this.baseSalePriceConfigured;
  }

  onBaseUnitChanged(): void {
    this.draft.composition.baseUnit = toUiUnit(this.draft.units.baseUnit);
    this.draft.initialStock.unit = toUiUnit(this.draft.units.baseUnit);
    this.onCompositionChanged();
  }

  onCompositionChanged(): void {
    this.draft.composition.baseUnit = toUiUnit(this.draft.units.baseUnit);

    const validation = this.compositionService.validateComposition(this.draft.composition);
    this.compositionErrors.set(validation.fieldErrors);
    this.compositionSummaries.set(this.localizedCompositionSummary());
    this.syncUnitPricesWithComposition();
    this.updateIndicativePrices();
  }

  isCompositionValid(): boolean {
    const result = this.compositionService.validateComposition(this.draft.composition);
    return result.valid;
  }

  totalPaletteInBase(): number {
    if (this.draft.composition.carton.enabled && this.draft.composition.carton.quantityInBase > 0) {
      return this.draft.composition.palette.quantityInCartons * this.draft.composition.carton.quantityInBase;
    }
    return this.draft.composition.palette.quantityInCartons;
  }

  hasCustomComposition(): boolean {
    return this.draft.composition.carton.enabled || this.draft.composition.palette.enabled;
  }

  availableUnitsForStock(): string[] {
    const units = [toUiUnit(this.draft.units.baseUnit)];
    if (this.draft.composition.carton.enabled && this.draft.composition.carton.quantityInBase > 0) {
      units.push('CARTON');
    }
    if (this.draft.composition.palette.enabled && this.draft.composition.palette.quantityInCartons > 0) {
      units.push('PALETTE');
    }
    return units;
  }

  derivedPricingUnits(): string[] {
    const baseUnit = toUiUnit(this.draft.units.baseUnit);
    return this.availableUnitsForStock().filter((unit) => toUiUnit(unit) !== baseUnit);
  }

  unitPurchasePrice(unit: string): number {
    const normalizedUnit = toUiUnit(unit);
    if (normalizedUnit === toUiUnit(this.draft.units.baseUnit)) {
      return this.draft.pricing.prixAchat;
    }
    return this.ensureUnitPriceDraft(normalizedUnit).purchase;
  }

  unitSalePrice(unit: string): number {
    const normalizedUnit = toUiUnit(unit);
    if (normalizedUnit === toUiUnit(this.draft.units.baseUnit)) {
      return this.draft.pricing.prixVente;
    }
    return this.ensureUnitPriceDraft(normalizedUnit).sale;
  }

  configuredUnitPrice(unit: string, mode: 'purchase' | 'sale'): number | null {
    const price = this.draft.pricing.unitPrices[toUiUnit(unit)];
    if (!price) return null;
    if (mode === 'purchase') return price.purchaseManual ? price.purchase : null;
    return price.saleManual ? price.sale : null;
  }

  onUnitPurchasePriceChange(unit: string, value: number | string | null): void {
    const normalizedUnit = toUiUnit(unit);
    const amount = this.parseConfiguredPrice(value);
    if (normalizedUnit === toUiUnit(this.draft.units.baseUnit)) {
      if (amount == null) {
        this.basePurchasePriceConfigured = false;
        this.draft.pricing.prixAchat = 0;
        this.syncUnitPricesWithComposition();
        this.updateIndicativePrices();
      } else {
        this.onPurchasePriceChange(amount);
      }
      return;
    }
    const price = this.ensureUnitPriceDraft(normalizedUnit);
    price.purchaseManual = amount != null;
    price.purchase = amount ?? this.indicativeUnitPrice(normalizedUnit, this.draft.pricing.prixAchat, this.basePurchasePriceConfigured);
  }

  onUnitSalePriceChange(unit: string, value: number | string | null): void {
    const normalizedUnit = toUiUnit(unit);
    const amount = this.parseConfiguredPrice(value);
    if (normalizedUnit === toUiUnit(this.draft.units.baseUnit)) {
      if (amount == null) {
        this.baseSalePriceConfigured = false;
        this.draft.pricing.prixVente = 0;
        this.syncUnitPricesWithComposition();
        this.updateIndicativePrices();
      } else {
        this.onSalePriceChange(amount);
      }
      return;
    }
    const price = this.ensureUnitPriceDraft(normalizedUnit);
    price.saleManual = amount != null;
    price.sale = amount ?? this.indicativeUnitPrice(normalizedUnit, this.draft.pricing.prixVente, this.baseSalePriceConfigured);
  }

  unitFactorLabel(unit: string): string {
    const factor = this.factorToBase(unit);
    if (factor == null) return this.translate.instant('products.unit_config.conversion_unavailable');
    return this.translate.instant('products.unit_selector.conversion_hint', {
      unit: this.unitLabel(unit),
      factor: this.formatQuantity(factor),
      base: this.unitLabel(this.draft.units.baseUnit),
    });
  }

  unitPriceHint(unit: string, mode: 'purchase' | 'sale'): string {
    const priceDraft = this.draft.pricing.unitPrices[toUiUnit(unit)];
    const manualPrice = mode === 'purchase' ? priceDraft?.purchaseManual : priceDraft?.saleManual;
    if (manualPrice) {
      const amount = mode === 'purchase' ? priceDraft!.purchase : priceDraft!.sale;
      return this.translate.instant('products.create.unit_price_configured', {
        value: this.company.format(amount),
      });
    }
    const baseConfigured = mode === 'purchase' ? this.basePurchasePriceConfigured : this.baseSalePriceConfigured;
    const factor = this.factorToBase(unit);
    if (factor == null) return this.translate.instant('products.unit_config.conversion_unavailable');
    if (!baseConfigured) {
      return this.translate.instant('products.create.unit_price_not_configured', { unit: this.unitLabel(unit) });
    }
    const basePrice = mode === 'purchase' ? this.draft.pricing.prixAchat : this.draft.pricing.prixVente;
    const indicative = basePrice * factor;
    return this.translate.instant('products.create.unit_price_hint', {
      value: this.company.format(indicative),
    });
  }

  initialStockEquivalence(): string {
    const quantity = this.toPositiveNumber(this.draft.initialStock.quantity);
    const selectedUnit = toUiUnit(this.draft.initialStock.unit);
    const baseUnit = toUiUnit(this.draft.units.baseUnit);
    if (quantity <= 0 || selectedUnit === baseUnit) {
      return '';
    }
    const baseQuantity = this.initialStockQuantityInBase();
    if (baseQuantity == null) return this.translate.instant('products.unit_config.conversion_unavailable');
    return this.translate.instant('products.unit_selector.quantity_conversion', {
      quantity: this.formatQuantity(quantity),
      unit: this.unitPluralLabel(selectedUnit, quantity),
      baseQuantity: this.formatQuantity(baseQuantity),
      base: this.unitPluralLabel(baseUnit, baseQuantity),
    });
  }

  private updateIndicativePrices(): void {
    const scale = this.currencySvc.decimals();
    if (!this.currencySvc.isSupported() || scale == null) {
      this.cartonIndicativePrice.set(null);
      this.paletteIndicativePrice.set(null);
      return;
    }

    const salePrice = Number(this.draft.pricing.prixVente || 0);

    if (this.draft.composition.carton.enabled && this.draft.composition.carton.quantityInBase > 0 && this.baseSalePriceConfigured) {
      const price = this.compositionService.getIndicativePrice(
        salePrice,
        this.draft.composition.carton.quantityInBase,
        this.currencySvc.symbol(),
        scale,
        null
      );
      price.unit = 'CARTON';
      this.cartonIndicativePrice.set(price);
    } else {
      this.cartonIndicativePrice.set(null);
    }

    if (this.draft.composition.palette.enabled && this.draft.composition.palette.quantityInCartons > 0 && this.baseSalePriceConfigured) {
      const factorToBase = this.totalPaletteInBase();
      const price = this.compositionService.getIndicativePrice(
        salePrice,
        factorToBase,
        this.currencySvc.symbol(),
        scale,
        null
      );
      price.unit = 'PALETTE';
      this.paletteIndicativePrice.set(price);
    } else {
      this.paletteIndicativePrice.set(null);
    }
  }

  private localizedCompositionSummary(): string[] {
    const composition = this.draft.composition;
    const rules = this.compositionService.compositionToRules(composition);
    const summaries = rules.map((rule) => this.translate.instant('products.unit_config.relation', {
      parent: this.unitLabel(rule.fromUnit),
      factor: this.formatQuantity(rule.factor),
      child: this.unitPluralLabel(rule.toUnit, rule.factor),
    }));
    const paletteFactor = this.compositionService.getBaseFactor(rules, 'PALETTE', composition.baseUnit);
    if (composition.palette.enabled && paletteFactor != null && rules.some((rule) => toUiUnit(rule.fromUnit) === 'PALETTE')) {
      summaries.push(this.translate.instant('products.unit_config.base_equivalent', {
        value: this.formatQuantity(paletteFactor),
        unit: this.unitPluralLabel(composition.baseUnit, paletteFactor),
      }));
    }
    return summaries;
  }

  private syncUnitPricesWithComposition(): void {
    const next: Record<string, UnitPriceDraft> = {};
    const units = this.availableUnitsForStock();
    const baseUnit = toUiUnit(this.draft.units.baseUnit);

    for (const unit of units) {
      const normalizedUnit = toUiUnit(unit);
      const existing = this.draft.pricing.unitPrices[normalizedUnit];
      const factor = this.factorToBase(normalizedUnit);
      const indicativePurchase = factor == null ? 0 : this.draft.pricing.prixAchat * factor;
      const indicativeSale = factor == null ? 0 : this.draft.pricing.prixVente * factor;

      next[normalizedUnit] = {
        purchase: normalizedUnit === baseUnit
          ? this.draft.pricing.prixAchat
          : existing && existing.purchaseManual ? existing.purchase : indicativePurchase,
        sale: normalizedUnit === baseUnit
          ? this.draft.pricing.prixVente
          : existing && existing.saleManual ? existing.sale : indicativeSale,
        purchaseManual: normalizedUnit === baseUnit ? this.basePurchasePriceConfigured : existing?.purchaseManual ?? false,
        saleManual: normalizedUnit === baseUnit ? this.baseSalePriceConfigured : existing?.saleManual ?? false,
      };
    }

    this.draft.pricing.unitPrices = next;
  }

  private ensureUnitPriceDraft(unit: string): UnitPriceDraft {
    const normalizedUnit = toUiUnit(unit);
    const existing = this.draft.pricing.unitPrices[normalizedUnit];
    if (existing) {
      return existing;
    }
    const factor = this.factorToBase(normalizedUnit);
    const created: UnitPriceDraft = {
      purchase: factor == null ? 0 : this.draft.pricing.prixAchat * factor,
      sale: factor == null ? 0 : this.draft.pricing.prixVente * factor,
      purchaseManual: false,
      saleManual: false,
    };
    this.draft.pricing.unitPrices[normalizedUnit] = created;
    return created;
  }

  private indicativeUnitPrice(unit: string, basePrice: number, baseConfigured: boolean): number {
    const factor = this.factorToBase(unit);
    return baseConfigured && factor != null ? basePrice * factor : 0;
  }

  private parseConfiguredPrice(value: number | string | null): number | null {
    if (value == null || (typeof value === 'string' && !value.trim())) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }

  private factorToBase(unit: string): number | null {
    return this.compositionService.getBaseFactor(
      this.compositionService.compositionToRules(this.draft.composition),
      unit,
      this.draft.units.baseUnit
    );
  }

  // --- Step Navigation ---

  onStepAction(): void {
    if (this.currentStep() < 4) {
      this.nextStep();
    } else {
      this.submit();
    }
  }

  nextStep(): void {
    if (!this.validateCurrentStep()) return;
    this.error.set(null);
    this.skuError.set(null);
    const next = Math.min(this.currentStep() + 1, 4) as WizardStep;
    if (next === 4) {
      const validUnits = this.availableUnitsForStock();
      if (!validUnits.includes(this.draft.initialStock.unit)) {
        this.draft.initialStock.unit = toUiUnit(this.draft.units.baseUnit);
      }
    }
    this.currentStep.set(next);
  }

  prevStep(): void {
    this.error.set(null);
    this.skuError.set(null);
    this.currentStep.set(Math.max(this.currentStep() - 1, 1) as WizardStep);
  }

  goToStep(step: number): void {
    if (step < this.currentStep()) {
      this.error.set(null);
      this.skuError.set(null);
      this.currentStep.set(step as WizardStep);
    }
  }

  // --- Validation ---

  private validateCurrentStep(): boolean {
    switch (this.currentStep()) {
      case 1:
        if (!this.draft.identity.nom.trim()) {
          this.error.set(this.translate.instant('products.create.err_name_required'));
          return false;
        }
        if (!this.draft.identity.categorieId.trim()) {
          this.error.set(this.translate.instant('products.create.err_category_required'));
          return false;
        }
        return true;
      case 2:
        if (!this.isCompositionValid()) {
          this.error.set(this.translate.instant('products.unit_config.rules_invalid'));
          return false;
        }
        return true;
      case 3:
        if (!this.basePurchasePriceConfigured || !this.baseSalePriceConfigured) {
          this.error.set(this.translate.instant('products.create.err_price_values_required'));
          return false;
        }
        return true;
      case 4:
        return true;
      default:
        return true;
    }
  }

  // --- Name/SKU Auto-generation ---

  onNameChange(name: string): void {
    if (!this.skuManuallyEdited && name.trim()) {
      const generated = this.autoGenerateSku(name);
      if (generated) {
        this.draft.identity.sku = generated;
      }
    }
  }

  onSkuChange(sku: string): void {
    this.draft.identity.sku = sku;
    this.skuManuallyEdited = true;
    this.skuError.set(null);
    this.skuCheck$.next(sku);
  }

  private autoGenerateSku(name: string): string {
    return (
      name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .toUpperCase()
        .slice(0, 20) || 'REF-' + Date.now().toString(36).toUpperCase()
    );
  }

  // --- Margin ---

  estimatedMargin(): number {
    const purchase = Number(this.draft.pricing.prixAchat || 0);
    const sale = Number(this.draft.pricing.prixVente || 0);
    if (purchase <= 0) {
      return sale > 0 ? 100 : 0;
    }
    return ((sale - purchase) / purchase) * 100;
  }

  readonly marginNA = computed(() => {
    const purchase = Number(this.draft.pricing.prixAchat || 0);
    const sale = Number(this.draft.pricing.prixVente || 0);
    return purchase <= 0 && sale > 0;
  });

  readonly marginTone = computed(() => (this.estimatedMargin() < 0 ? 'negative' : 'positive'));

  // --- Categories ---

  private loadCategories(): void {
    this.categoriesLoading.set(true);
    this.categoryRepository
      .all()
      .pipe(
        catchError(() => {
          this.error.set(this.translate.instant('products.create.err_load_categories'));
          return of([]);
        }),
        finalize(() => this.categoriesLoading.set(false))
      )
      .subscribe((categories) => {
        this.categories.set(categories);
        if (!this.draft.identity.categorieId && categories.length === 1) {
          this.draft.identity.categorieId = categories[0].id;
        }
      });
  }

  private loadTaxDefinitions(): void {
    this.repository.getTaxDefinitions(this.company.country).subscribe({
      next: (taxes) => {
        this.taxDefinitions.set(taxes);
      },
      error: () => {},
    });
  }

  onTaxCodeChange(code: string): void {
    const selected = this.taxDefinitions().find((t) => t.code === code);
    if (selected) {
      this.draft.pricing.vatRatePercent = selected.rate * 100;
      this.draft.pricing.tvaApplicable = selected.rate > 0;
    }
  }

  displayRate(rate: number): string {
    if (rate == null) return '0';
    const pct = rate <= 1 ? rate * 100 : rate;
    return pct.toFixed(pct % 1 === 0 ? 0 : 2);
  }

  pricingSummary(amount: number, basis: 'HT' | 'TTC'): string {
    const basisLabel = basis === 'HT'
      ? this.translate.instant('products.create.basis_ht')
      : this.translate.instant('products.create.basis_ttc');
    return `${this.currencySvc.format(amount)} · ${basisLabel}`;
  }

  hasUnsavedChanges(): boolean {
    return Boolean(this.wizardForm?.dirty || this.customDraftInputEdited);
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  onLocationSelected(code: string): void {
    this.customDraftInputEdited = true;
    this.draft.initialStock.location = code;
  }

  onInitialStockQuantityChange(quantity: number): void {
    this.customDraftInputEdited = true;
    this.draft.initialStock.quantity = quantity;
  }

  private loadCanonicalLocation(): void {
    this.locationsLoading.set(true);

    this.locationService
      .getDefaultLocation()
      .pipe(
        catchError(() => {
          this.defaultLocationCode.set(null);
          this.draft.initialStock.location = '';
          return of(null);
        }),
        finalize(() => this.locationsLoading.set(false))
      )
      .subscribe((defaultLocation) => {
        const canonicalCode = defaultLocation?.code?.trim();

        if (canonicalCode) {
          this.defaultLocationCode.set(canonicalCode);
          this.draft.initialStock.location = canonicalCode;
          return;
        }

        this.defaultLocationCode.set(null);
        this.draft.initialStock.location = '';
      });
  }

  private getCanonicalLocationCode(): string | null {
    return this.draft.initialStock.location.trim() || this.defaultLocationCode()?.trim() || null;
  }

  // --- Submit ---

  submit(): void {
    this.submitInternal(true);
  }

  submitAndContinue(): void {
    this.submitInternal(false);
  }

  private submitInternal(navigate: boolean): void {
    if (this.loading() || this.locationsLoading() || this.stockInitializationFailure()) return;
    if (!this.validateCurrentStep()) return;

    const currency = this.currencySvc.currency;
    if (!currency || !this.currencySvc.isSupported(currency)) {
      this.error.set(this.translate.instant('products.create.err_currency_not_configured'));
      return;
    }
    if (!this.basePurchasePriceConfigured || !this.baseSalePriceConfigured) {
      this.error.set(this.translate.instant('products.create.err_price_values_required'));
      this.currentStep.set(3);
      return;
    }
    if (!this.draft.pricing.taxCode.trim()) {
      this.error.set(this.translate.instant('products.create.err_tax_code_required'));
      this.currentStep.set(3);
      return;
    }

    const d = this.draft;
    const purchase = Number(d.pricing.prixAchat || 0);
    const sale = Number(d.pricing.prixVente || 0);
    if (purchase < 0 || sale < 0) {
      this.error.set(this.translate.instant('products.create.err_price_negative'));
      return;
    }
    if (purchase > 0 && sale > 0 && sale < purchase) {
      this.error.set(this.translate.instant('products.create.err_price_below_cost'));
      return;
    }
    if (!d.units.baseUnit.trim()) {
      this.error.set(this.translate.instant('products.create.err_unit_required'));
      return;
    }
    const canonicalLocation = this.getCanonicalLocationCode();
    if (d.initialStock.quantity > 0 && !canonicalLocation) {
      this.error.set(this.translate.instant('products.create.locations_not_found'));
      return;
    }

    const hierarchyRequest = this.buildUnitHierarchyRequest();
    const baseUnit = toBackendUnit(d.units.baseUnit);
    const attributs: Record<string, unknown> = {
      ...(d.identity.brand.trim() ? { brand: d.identity.brand.trim() } : {}),
      unitSystem: {
        baseUnit,
        rules: hierarchyRequest?.rules ?? [],
      },
    };

    if (hierarchyRequest) {
      attributs['unitPricing'] = {
        vente: hierarchyRequest.salePrices ?? {},
        achat: hierarchyRequest.purchasePrices ?? {},
      };
    }

    const request: ProductCreateRequest = {
      sku: d.identity.sku.trim(),
      nom: d.identity.nom.trim(),
      categorieId: d.identity.categorieId.trim(),
      description: d.identity.description?.trim() || undefined,
      codeBarres: d.identity.codeBarres?.trim() || undefined,
      taxCode: d.pricing.taxCode.trim(),
      prix: {
        prixAchat: d.pricing.prixAchat,
        prixVente: d.pricing.prixVente,
        tvaApplicable: d.pricing.tvaApplicable,
        tauxTva: d.pricing.tvaApplicable ? Number(d.pricing.vatRatePercent || 0) / 100 : 0,
        devise: currency,
      },
      attributs,
    };

    this.loading.set(true);
    this.error.set(null);
    this.skuError.set(null);
    this.intentFactory.create(request);

    this.repository
      .create(request)
      .pipe(
        switchMap((product) => {
          if (!product) return of(null);
          return this.uploadPendingImages(product);
        }),
        switchMap((product) => {
          if (!product) return of(null);
          if (d.initialStock.quantity > 0 && canonicalLocation) {
            const stockRequest: StockInitializeRequest = {
              productId: product.id,
              locationCode: canonicalLocation,
              quantity: d.initialStock.quantity,
              unit: toBackendUnit(d.initialStock.unit),
              reason: 'INVENTAIRE_INITIAL',
              notes: this.initialStockEquivalence() || undefined,
              idempotencyKey: crypto.randomUUID(),
            };
            return this.movementStore.initialize(stockRequest).pipe(
              defaultIfEmpty(null),
              map((result) => {
                if (!result?.success) throw new Error('Stock initialization was not persisted');
                return product;
              }),
              catchError(() => {
                this.markStockInitializationFailure(product, stockRequest, navigate);
                return of(null);
              })
            );
          }
          return of(product);
        }),
        catchError((err: HttpErrorResponse) => {
          this.handleApiError(err);
          return of(null);
        }),
        finalize(() => this.loading.set(false))
      )
      .subscribe((product) => {
        if (product && !this.stockInitializationFailure()) {
          this.handleCreationSuccess(product, navigate);
        }
      });
  }

  retryStockInitialization(): void {
    const pending = this.stockInitializationFailure();
    if (!pending || this.loading()) return;

    this.loading.set(true);
    this.stockInitializationError.set(null);
    this.movementStore.initialize(pending.request)
      .pipe(defaultIfEmpty(null), finalize(() => this.loading.set(false)))
      .subscribe({
        next: (result) => {
          if (!result?.success) {
            this.stockInitializationError.set(this.translate.instant('products.create.err_stock_init_failed'));
            return;
          }
          this.stockInitializationFailure.set(null);
          this.stockInitializationError.set(null);
          this.handleCreationSuccess(pending.product, pending.navigate);
        },
        error: () => {
          this.stockInitializationError.set(this.translate.instant('products.create.err_stock_init_failed'));
        },
      });
  }

  continueWithoutStock(): void {
    const pending = this.stockInitializationFailure();
    if (!pending || this.loading()) return;

    this.stockInitializationFailure.set(null);
    this.stockInitializationError.set(null);
    this.toast.warning(this.translate.instant('products.create.err_stock_init_failed'));
    if (pending.navigate) {
      void this.router.navigate(['/app/products', pending.product.id]);
    } else {
      this.resetDraft();
    }
  }

  private markStockInitializationFailure(
    product: ProductSummary,
    request: StockInitializeRequest,
    navigate: boolean,
  ): void {
    this.stockInitializationFailure.set({ product, request, navigate });
    this.stockInitializationError.set(null);
  }

  retryLastAction(): void {
    this.onStepAction();
  }

  private uploadPendingImages(product: ProductSummary): Observable<ProductSummary> {
    const upload$ = this.imageManager?.uploadPending(product.id) ?? of([]);
    return upload$.pipe(map(() => product));
  }

  private handleCreationSuccess(product: ProductSummary, navigate: boolean): void {
    this.toast.success(this.translate.instant('products.create.success'));
    this.customDraftInputEdited = false;
    this.wizardForm?.form.markAsPristine();
    if (navigate) {
      void this.router.navigate(['/app/products', product.id]);
    } else {
      this.resetDraft();
    }
  }

  private buildUnitHierarchyRequest(): UpdateProductUnitHierarchyRequest | null {
    if (!this.hasCustomComposition()) {
      return null;
    }

    const rules = this.compositionService
      .compositionToRules(this.draft.composition)
      .map((rule) => ({
        fromUnit: toBackendUnit(rule.fromUnit),
        toUnit: toBackendUnit(rule.toUnit),
        factor: rule.factor,
      }));

    return {
      baseUnit: toBackendUnit(this.draft.composition.baseUnit),
      rules,
      salePrices: this.buildUnitPriceMap('sale'),
      purchasePrices: this.buildUnitPriceMap('purchase'),
    };
  }

  private buildUnitPriceMap(mode: 'purchase' | 'sale'): Record<string, string> {
    this.syncUnitPricesWithComposition();
    const prices: Record<string, string> = {};
    for (const unit of this.availableUnitsForStock()) {
      const amount = mode === 'purchase' ? this.unitPurchasePrice(unit) : this.unitSalePrice(unit);
      const normalizedUnit = toUiUnit(unit);
      const draft = this.draft.pricing.unitPrices[normalizedUnit];
      const baseConfigured = mode === 'purchase' ? this.basePurchasePriceConfigured : this.baseSalePriceConfigured;
      const isBaseUnit = normalizedUnit === toUiUnit(this.draft.units.baseUnit);
      const explicitlyConfigured = mode === 'purchase' ? draft?.purchaseManual : draft?.saleManual;
      const configured = isBaseUnit ? baseConfigured : explicitlyConfigured;
      if (configured && Number.isFinite(amount) && amount >= 0 && !isBaseUnit) {
        prices[toBackendUnit(unit)] = String(amount);
      }
    }
    return prices;
  }

  private initialStockQuantityInBase(): number | null {
    const quantity = this.toPositiveNumber(this.draft.initialStock.quantity);
    if (quantity <= 0) {
      return 0;
    }
    const converted = this.compositionService.getDerivedQuantity(
        quantity,
        this.draft.initialStock.unit,
        this.draft.units.baseUnit,
        this.compositionService.compositionToRules(this.draft.composition),
        this.draft.units.baseUnit
      );
    return converted == null ? null : this.roundQuantity(converted);
  }

  private toPositiveNumber(value: number | string | null | undefined): number {
    const parsed = Number(value ?? 0);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 0;
    }
    return parsed;
  }

  private roundPrice(value: number): number {
    return Math.round(this.toPositiveNumber(value) * 1000) / 1000;
  }

  private roundQuantity(value: number): number {
    return Math.round(this.toPositiveNumber(value) * 1000000) / 1000000;
  }

  private formatQuantity(value: number): string {
    const rounded = this.roundQuantity(value);
    return rounded.toLocaleString(this.translate.currentLang || 'fr', {
      maximumFractionDigits: 6,
    });
  }

  // --- Error Handling (S11.2-C) ---

  private handleApiError(err: HttpErrorResponse): void {
    const body = err.error;
    const code = body?.code as string | undefined;
    const field = body?.field as string | undefined;

    if (code === 'PRODUCT_SKU_ALREADY_USED_HISTORY' && field === 'sku') {
      this.currentStep.set(1);
      this.skuError.set(body?.message || this.translate.instant('products.create.err_sku_used_history'));
      return;
    }
    if (code === 'PRODUCT_SKU_ALREADY_EXISTS' || field === 'sku') {
      this.currentStep.set(1);
      this.skuError.set(body?.message || this.translate.instant('products.create.err_sku_exists'));
      return;
    }

    this.error.set(body?.message || this.translate.instant('products.create.err_creation_refused'));
  }

  // --- Reset ---

  private resetDraft(): void {
    this.customDraftInputEdited = false;
    this.wizardForm?.form.markAsPristine();
    this.draft = {
      identity: {
        nom: '',
        sku: '',
        categorieId: '',
        codeBarres: '',
        brand: '',
        description: '',
      },
      pricing: {
        prixAchat: 0,
        prixVente: 0,
        tvaApplicable: true,
        vatRatePercent: this.company.vatRate,
        taxCode: '',
        unitPrices: {},
      },
      units: { baseUnit: 'PIECE' },
      composition: this.compositionService.createDefaultComposition('PIECE'),
      initialStock: {
        location: this.defaultLocationCode() ?? '',
        quantity: 0,
        unit: 'PIECE',
      },
    };
    this.skuManuallyEdited = false;
    this.basePurchasePriceConfigured = false;
    this.baseSalePriceConfigured = false;
    this.currentStep.set(1);
    this.error.set(null);
    this.skuError.set(null);
    this.onCompositionChanged();
  }
}
