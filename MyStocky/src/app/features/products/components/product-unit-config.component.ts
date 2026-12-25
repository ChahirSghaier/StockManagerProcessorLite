import { CommonModule, UpperCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { CompanyService } from '../../../core/services/company.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { mapBackendError } from '../../../shared/forms/form-error.mapper';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { ProductRepository } from '../data/product.repository';
import {
  ProductComposition,
  ProductSummary,
  ProductUnitHierarchy,
  STOCK_UNITS,
  StockAvailability,
  UpdateProductUnitHierarchyRequest,
  toBackendUnit,
  toUiUnit,
  unitIcon,
  unitKey,
} from '../models/product.model';
import { ProductCompositionService } from '../services/product-composition.service';

interface RuleDraft {
  fromUnit: string;
  toUnit: string;
  factor: number;
}

export interface UnitHierarchyDraftSnapshot {
  baseUnit: string;
  rules: RuleDraft[];
  salePrices: Record<string, string>;
  purchasePrices: Record<string, string>;
  stockAvailability: StockAvailability | null;
  valid: boolean;
  hasCycle: boolean;
  errorCount: number;
  baseLocked: boolean;
}

interface RuleFieldErrors {
  fromUnit?: string;
  toUnit?: string;
  factor?: string;
  row?: string;
}

interface UnitConfigFieldErrors {
  baseUnit?: string;
  rules: Record<number, RuleFieldErrors>;
  prices: Record<string, { sale?: string; purchase?: string }>;
}

@Component({
  selector: 'app-product-unit-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    TranslatePipe,
    UpperCasePipe,
    ConfirmModalComponent,
    SmpButtonComponent,
    SmpFieldComponent,
  ],
  template: `
    <section class="smp-card composition-card-container">
      <!-- HEADER -->
      <div class="composition-header">
        <div class="header-texts">
          <span class="smp-pill">{{ 'products.unit_config.eyebrow' | translate }}</span>
          <h3>{{ 'products.unit_config.title' | translate }}</h3>
          <p>{{ 'products.unit_config.desc' | translate }}</p>
        </div>
        <div class="base-badge" *ngIf="!editing()">
          <span>{{ 'products.unit_config.base_label' | translate }}</span>
          <strong>
            <img [src]="unitIcon(form.baseUnit)" class="unit-icon-sm" alt="" />
            {{ unitLabel(form.baseUnit) }}
          </strong>
        </div>
      </div>

      <!-- AVAILABILITY -->
      <div class="availability" *ngIf="stockAvailability() as availability">
        <span>{{ 'products.unit_config.stock_available' | translate }}</span>
        <strong>
          {{ availability.displaySummary || (availability.quantityInBase + ' ' + unitLabel(availability.baseUnit)) }}
        </strong>
      </div>

      <!-- EDIT TOGGLE BUTTON -->
      <div class="action-bar" *ngIf="canConfigure">
        <button smpButton variant="secondary" size="sm" type="button" [disabled]="!product || saving()" (click)="toggleEdit()">
          {{ editing() ? ('products.unit_config.edit_close' | translate) : ('products.unit_config.edit_modify' | translate) }}
        </button>
      </div>

      <!-- NOTIFICATIONS & SUMMARY MESSAGES -->
      <div class="form-summary error-summary" *ngIf="validationSummary()">
        {{ validationSummary() }}
      </div>
      <div class="form-summary error-summary" *ngIf="error()">
        {{ error() }}
      </div>
      <!-- ═══════════════════════════════════════════════════════ -->
      <!-- ZONE 1: UNITÉ DE BASE                                  -->
      <!-- ═══════════════════════════════════════════════════════ -->
      <div class="zone-section">
        <span class="zone-label">{{ 'products.unit_config.section_base' | translate | uppercase }}</span>

        <!-- Base Locked Card -->
        <div class="base-locked-card" *ngIf="isBaseLocked()">
          <div class="base-card-main">
            <span class="base-locked-icon">🔒</span>
            <div class="base-card-info">
              <div class="base-title-row">
                <h4>{{ unitLabel(form.baseUnit) | uppercase }}</h4>
                <span class="base-tag-locked">{{ 'products.unit_config.base_locked_title' | translate }}</span>
              </div>
              <p class="base-locked-desc">{{ 'products.unit_config.base_locked_desc' | translate }}</p>
            </div>
          </div>
        </div>

        <!-- Base Editable Card (when unlocked) -->
        <div class="base-unit-card" *ngIf="!isBaseLocked()">
          <div class="base-card-main">
            <div class="base-dot-icon">●</div>
            <div class="base-card-info">
              <div class="base-title-row">
                <h4>{{ unitLabel(form.baseUnit) | uppercase }}</h4>
                <span class="base-tag">{{ 'products.unit_config.base_fundamental' | translate }}</span>
              </div>
              <p class="base-subtitle">{{ 'products.unit_config.base_reference_hint' | translate }}</p>
              <p class="base-subtitle" *ngIf="editing()">{{ 'products.unit_config.base_change_condition' | translate }}</p>
            </div>
            <div class="base-selector-wrap" *ngIf="editing()">
              <select
                name="baseUnit"
                [(ngModel)]="form.baseUnit"
                (ngModelChange)="onBaseUnitChanged()"
                [disabled]="saving()"
                required
              >
                <option *ngFor="let u of baseOptions" [value]="u">{{ ('products.unit.' + u) | translate }}</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══════════════════════════════════════════════════════ -->
      <!-- ZONE 2: CONDITIONNEMENTS (CARTON & PALETTE)             -->
      <!-- ═══════════════════════════════════════════════════════ -->
      <div class="zone-section">
        <span class="zone-label">{{ 'products.unit_config.compound_units' | translate | uppercase }}</span>

        <div class="packaging-grid" *ngIf="isLegacyComposition()">
          <!-- CARD: CARTON -->
          <div class="tier-card" [class.tier-active]="composition.carton.enabled" [class.tier-inactive]="!composition.carton.enabled">
            <div class="tier-card-header">
              <div class="tier-title-zone">
                <img [src]="unitIcon('CARTON')" class="domain-icon domain-icon-md" alt="" aria-hidden="true" />
                <h4>{{ unitLabel('CARTON') | uppercase }}</h4>
              </div>
              <div class="tier-switch-wrap" *ngIf="editing()">
                <label class="custom-switch">
                  <input
                    type="checkbox"
                    [(ngModel)]="composition.carton.enabled"
                    name="cartonEnabled"
                    (ngModelChange)="onCompositionChanged()"
                    [disabled]="saving()"
                  />
                  <span class="switch-slider"></span>
                </label>
                <span class="switch-status" [class.status-active]="composition.carton.enabled">
                  {{ composition.carton.enabled ? ('products.unit_config.active' | translate) : ('products.unit_config.inactive' | translate) }}
                </span>
              </div>
              <span class="read-only-status" *ngIf="!editing()">
                {{ composition.carton.enabled ? ('products.unit_config.active' | translate) : ('products.unit_config.inactive' | translate) }}
              </span>
            </div>

            <!-- ACTIVE BODY -->
            <div class="tier-card-body" *ngIf="composition.carton.enabled">
              <div class="tier-input-group" *ngIf="editing()">
                <label>{{ 'products.unit_config.contains_label' | translate }}</label>
                <div class="compact-stepper">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    [(ngModel)]="composition.carton.quantityInBase"
                    name="cartonQty"
                    (ngModelChange)="onCompositionChanged()"
                    [disabled]="saving()"
                    required
                  />
                  <span class="stepper-unit-suffix">{{ unitPluralLabel(form.baseUnit, composition.carton.quantityInBase) }}</span>
                </div>
                <p class="field-error-inline" *ngIf="compositionErrors()['carton.quantityInBase']">
                  ⚠ {{ compositionErrors()['carton.quantityInBase'] | translate }}
                </p>
                <p class="field-error-inline" *ngIf="ruleErrors(0).factor">
                  ⚠ {{ ruleErrors(0).factor }}
                </p>
              </div>

              <!-- Live Summary -->
              <div class="tier-summary-box" *ngIf="composition.carton.quantityInBase > 0">
                {{ 'products.unit_config.relation' | translate:{ parent: unitLabel('CARTON'), factor: composition.carton.quantityInBase, child: unitPluralLabel(form.baseUnit, composition.carton.quantityInBase) } }}
              </div>

              <ng-container *ngIf="!editing()">
                <div class="tier-configured-price" *ngIf="configuredSalePriceDisplay('CARTON') as price">
                  <span class="price-title">{{ 'products.unit_config.sale_price_per_unit' | translate }}</span>
                  <strong class="price-amount">{{ company.format(price.value) }}</strong>
                </div>
              </ng-container>
            </div>

            <!-- INACTIVE PLACEHOLDER -->
            <div class="tier-inactive-placeholder" *ngIf="!composition.carton.enabled">
              <span>{{ 'products.unit_config.activate_to_configure' | translate }}</span>
            </div>
          </div>

          <!-- CARD: PALETTE -->
          <div class="tier-card" [class.tier-active]="composition.palette.enabled" [class.tier-inactive]="!composition.palette.enabled">
            <div class="tier-card-header">
              <div class="tier-title-zone">
                <img [src]="unitIcon('PALETTE')" class="domain-icon domain-icon-md" alt="" aria-hidden="true" />
                <h4>{{ unitLabel('PALETTE') | uppercase }}</h4>
              </div>
              <div class="tier-switch-wrap" *ngIf="editing()">
                <label class="custom-switch">
                  <input
                    type="checkbox"
                    [(ngModel)]="composition.palette.enabled"
                    name="paletteEnabled"
                    (ngModelChange)="onCompositionChanged()"
                    [disabled]="saving()"
                  />
                  <span class="switch-slider"></span>
                </label>
                <span class="switch-status" [class.status-active]="composition.palette.enabled">
                  {{ composition.palette.enabled ? ('products.unit_config.active' | translate) : ('products.unit_config.inactive' | translate) }}
                </span>
              </div>
              <span class="read-only-status" *ngIf="!editing()">
                {{ composition.palette.enabled ? ('products.unit_config.active' | translate) : ('products.unit_config.inactive' | translate) }}
              </span>
            </div>

            <!-- ACTIVE BODY -->
            <div class="tier-card-body" *ngIf="composition.palette.enabled">
              <div class="tier-input-group" *ngIf="editing()">
                <label>{{ 'products.unit_config.contains_label' | translate }}</label>
                <div class="compact-stepper">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    [(ngModel)]="composition.palette.quantityInCartons"
                    name="paletteQty"
                    (ngModelChange)="onCompositionChanged()"
                    [disabled]="saving()"
                    required
                  />
                  <span class="stepper-unit-suffix">{{ unitPluralLabel(composition.carton.enabled ? 'CARTON' : form.baseUnit, composition.palette.quantityInCartons) }}</span>
                </div>
                <p class="field-error-inline" *ngIf="compositionErrors()['palette.quantityInCartons']">
                  ⚠ {{ compositionErrors()['palette.quantityInCartons'] | translate }}
                </p>
                <p class="field-error-inline" *ngIf="ruleErrors(1).factor">
                  ⚠ {{ ruleErrors(1).factor }}
                </p>
              </div>

              <!-- Live Summary -->
              <div class="tier-summary-box" *ngIf="composition.palette.quantityInCartons > 0">
                {{ 'products.unit_config.relation' | translate:{ parent: unitLabel('PALETTE'), factor: composition.palette.quantityInCartons, child: unitPluralLabel(composition.carton.enabled ? 'CARTON' : form.baseUnit, composition.palette.quantityInCartons) } }}
                <ng-container *ngIf="composition.carton.enabled && composition.carton.quantityInBase > 0">
                  · {{ 'products.unit_config.base_equivalent' | translate:{ value: composition.palette.quantityInCartons * composition.carton.quantityInBase, unit: unitPluralLabel(form.baseUnit, composition.palette.quantityInCartons * composition.carton.quantityInBase) } }}
                </ng-container>
              </div>

              <ng-container *ngIf="!editing()">
                <div class="tier-configured-price" *ngIf="configuredSalePriceDisplay('PALETTE') as price">
                  <span class="price-title">{{ 'products.unit_config.sale_price_per_unit' | translate }}</span>
                  <strong class="price-amount">{{ company.format(price.value) }}</strong>
                </div>
              </ng-container>
            </div>

            <!-- INACTIVE PLACEHOLDER -->
            <div class="tier-inactive-placeholder" *ngIf="!composition.palette.enabled">
              <span>{{ 'products.unit_config.activate_to_configure' | translate }}</span>
            </div>
          </div>
        </div>

        <!-- Custom/Additional tiers if needed -->
        <div class="custom-tiers-section" *ngIf="editing() && isLegacyComposition()">
          <div class="custom-tiers-head">
            <button smpButton variant="secondary" size="sm" type="button" [disabled]="saving()" (click)="addRule()">
              {{ 'products.unit_config.add_level' | translate }}
            </button>
          </div>
          <div class="rule-row" *ngFor="let row of customRuleRows(); trackBy: trackByIndex" [class.has-row-error]="ruleErrors(row.index).row">
            <span class="unit-icon-wrap"><img [src]="unitIcon(row.rule.fromUnit)" class="unit-icon-sm" alt="" /></span>
            <app-smp-field
              [label]="'products.unit_config.from_unit_label' | translate"
              [required]="true"
              [error]="ruleErrors(row.index).fromUnit ?? null"
            >
              <select [(ngModel)]="row.rule.fromUnit" [name]="'fromUnit' + row.index" (ngModelChange)="validateDraft()" [disabled]="saving()" required>
                <option *ngFor="let u of unitOptions" [value]="u">{{ ('products.unit.' + u) | translate }}</option>
              </select>
            </app-smp-field>
            <span class="flow-arrow">&rarr;</span>
            <app-smp-field
              [label]="'products.unit_config.factor_label' | translate"
              [required]="true"
              [error]="ruleErrors(row.index).factor ?? null"
            >
              <input type="number" min="1" step="1" [(ngModel)]="row.rule.factor" [name]="'factor' + row.index" (ngModelChange)="validateDraft()" [disabled]="saving()" required />
            </app-smp-field>
            <span class="flow-arrow">&rarr;</span>
            <span class="unit-icon-wrap"><img [src]="unitIcon(row.rule.toUnit)" class="unit-icon-sm" alt="" /></span>
            <app-smp-field
              [label]="'products.unit_config.to_unit_label' | translate"
              [required]="true"
              [error]="ruleErrors(row.index).toUnit ?? null"
            >
              <select [(ngModel)]="row.rule.toUnit" [name]="'toUnit' + row.index" (ngModelChange)="validateDraft()" [disabled]="saving()" required>
                <option *ngFor="let u of unitOptions" [value]="u">{{ ('products.unit.' + u) | translate }}</option>
              </select>
            </app-smp-field>
            <button type="button" class="remove" (click)="removeRule(row.index)" [disabled]="saving()" [attr.aria-label]="'products.unit_config.remove_label' | translate">&times;</button>
            <p class="row-error" *ngIf="ruleErrors(row.index).row">{{ ruleErrors(row.index).row }}</p>
          </div>
        </div>

        <div class="custom-tiers-section" *ngIf="editing() && !isLegacyComposition()">
          <div class="custom-tiers-head">
            <p>{{ 'products.unit_config.rules_hint' | translate }}</p>
            <button smpButton variant="secondary" size="sm" type="button" [disabled]="saving()" (click)="addRule()">
              {{ 'products.unit_config.add_level' | translate }}
            </button>
          </div>
          <div class="rule-row" *ngFor="let rule of form.rules; let i = index; trackBy: trackByIndex" [class.has-row-error]="ruleErrors(i).row">
            <app-smp-field [label]="'products.unit_config.from_unit_label' | translate" [required]="true" [error]="ruleErrors(i).fromUnit ?? null">
              <select [(ngModel)]="rule.fromUnit" [name]="'graphFromUnit' + i" (ngModelChange)="validateDraft()" [disabled]="saving()" required>
                <option value="">{{ 'products.unit_config.unit_required' | translate }}</option>
                <option *ngFor="let u of unitOptions" [value]="u">{{ ('products.unit.' + u) | translate }}</option>
              </select>
            </app-smp-field>
            <app-smp-field [label]="'products.unit_config.factor_label' | translate" [required]="true" [error]="ruleErrors(i).factor ?? null">
              <input type="number" min="1" step="1" [(ngModel)]="rule.factor" [name]="'graphFactor' + i" (ngModelChange)="validateDraft()" [disabled]="saving()" required />
            </app-smp-field>
            <app-smp-field [label]="'products.unit_config.to_unit_label' | translate" [required]="true" [error]="ruleErrors(i).toUnit ?? null">
              <select [(ngModel)]="rule.toUnit" [name]="'graphToUnit' + i" (ngModelChange)="validateDraft()" [disabled]="saving()" required>
                <option value="">{{ 'products.unit_config.unit_required' | translate }}</option>
                <option *ngFor="let u of unitOptions" [value]="u">{{ ('products.unit.' + u) | translate }}</option>
              </select>
            </app-smp-field>
            <button type="button" class="remove" (click)="removeRule(i)" [disabled]="saving()" [attr.aria-label]="'products.unit_config.remove_label' | translate">&times;</button>
            <p class="row-error" *ngIf="ruleErrors(i).row">{{ ruleErrors(i).row }}</p>
          </div>
        </div>
      </div>

      <!-- ═══════════════════════════════════════════════════════ -->
      <!-- ZONE 3: APERÇU DE LA COMPOSITION                        -->
      <!-- ═══════════════════════════════════════════════════════ -->
      <div class="zone-section">
        <div class="preview-panel">
          <div class="preview-header">
            <span class="preview-title">{{ 'products.unit_config.preview_title' | translate | uppercase }}</span>
            <span class="feedback-badge" [class.feedback-valid]="isFormValid()" [class.feedback-invalid]="!isFormValid()">
              {{ isFormValid() ? ('products.unit_config.composition_coherent' | translate) : ('products.unit_config.composition_incoherent' | translate) }}
            </span>
          </div>

          <!-- Flow Diagram -->
          <div class="hierarchy-relations" *ngIf="form.rules.length; else baseUnitOnly">
            <div class="hierarchy-relation" *ngFor="let rule of orderedRules(); trackBy: trackByIndex">
              <strong>1 {{ unitLabel(rule.fromUnit) }}</strong>
              <span aria-hidden="true">→</span>
              <span>{{ rule.factor }} {{ unitPluralLabel(rule.toUnit, rule.factor) }}</span>
            </div>
            <div class="hierarchy-base">
              <span>{{ 'products.unit_config.base_label' | translate }}</span>
              <strong>{{ unitLabel(form.baseUnit) }}</strong>
            </div>
          </div>
          <ng-template #baseUnitOnly>
            <div class="hierarchy-base"><span>{{ 'products.unit_config.base_label' | translate }}</span><strong>{{ unitLabel(form.baseUnit) }}</strong></div>
          </ng-template>
        </div>
      </div>

      <!-- ═══════════════════════════════════════════════════════ -->
      <!-- PRICE OVERRIDES (OPTIONAL ADVANCED ACCORDION)           -->
      <!-- ═══════════════════════════════════════════════════════ -->
      <div class="zone-section" *ngIf="editing()">
        <details class="pricing-accordion" [attr.open]="editing() ? '' : null">
          <summary class="accordion-header">
            <span>{{ 'products.unit_config.sale_price_per_unit' | translate }} &amp; {{ 'products.unit_config.purchase_price_per_unit' | translate }}</span>
            <span class="accordion-hint">{{ 'products.unit_config.sale_price_hint' | translate }}</span>
          </summary>

          <div class="pricing-content">
            <label class="legacy-pricing-confirm" *ngIf="(hierarchy() ?? product?.unitHierarchy)?.unitPricingSchemaVersion !== 2">
              <input type="checkbox" [(ngModel)]="qualifyLegacyPrices" name="qualifyLegacyPrices" [disabled]="saving()" />
              <span>{{ 'products.unit_config.qualify_legacy_prices' | translate }}</span>
            </label>
            <p class="base-price-source" *ngIf="(hierarchy() ?? product?.unitHierarchy)?.unitPricingSchemaVersion !== 2">
              {{ 'products.unit_config.qualify_legacy_prices_help' | translate }}
            </p>
            <fieldset class="form-section price-block">
              <legend>{{ 'products.unit_config.sale_price_per_unit' | translate }}</legend>
              <div class="price-grid">
                <p class="base-price-source">{{ 'products.unit_config.base_sale_price_source' | translate }}</p>
                <app-smp-field *ngFor="let unit of salePriceUnits(); trackBy: trackByIndex" [label]="unitLabel(unit)" [error]="priceErrors(unit).sale ?? null">
                  <span icon><img [src]="unitIcon(unit)" class="unit-icon-sm" alt="" /></span>
                  <input type="text" inputmode="decimal" [(ngModel)]="form.salePrices[priceKey(unit)]" (ngModelChange)="validateDraft()" [name]="'sale-' + priceKey(unit)" [disabled]="saving()" />
                </app-smp-field>
              </div>
            </fieldset>

            <fieldset class="form-section price-block">
              <legend>{{ 'products.unit_config.purchase_price_per_unit' | translate }}</legend>
              <div class="price-grid">
                <app-smp-field *ngFor="let unit of purchasePriceUnits(); trackBy: trackByIndex" [label]="unitLabel(unit)" [error]="priceErrors(unit).purchase ?? null">
                  <span icon><img [src]="unitIcon(unit)" class="unit-icon-sm" alt="" /></span>
                  <input type="text" inputmode="decimal" [(ngModel)]="form.purchasePrices[priceKey(unit)]" (ngModelChange)="validateDraft()" [name]="'purchase-' + priceKey(unit)" [disabled]="saving()" />
                </app-smp-field>
              </div>
            </fieldset>
          </div>
        </details>
      </div>

      <!-- FORM ACTIONS -->
      <div class="form-actions" *ngIf="editing()">
        <button
          smpButton
          variant="primary"
          type="button"
          (click)="save()"
          [loading]="saving()"
          [disabled]="saving() || !isFormValid()"
        >
          {{ saving() ? ('products.unit_config.save_units_loading' | translate) : ('products.unit_config.save_units' | translate) }}
        </button>
        <button smpButton variant="secondary" type="button" [disabled]="saving()" (click)="requestReset()">
          {{ 'products.unit_config.reset' | translate }}
        </button>
      </div>

      <!-- RESET CONFIRM MODAL -->
      <app-confirm-modal
        [isOpen]="showResetConfirm()"
        [title]="'products.unit_config.reset_confirm_title' | translate"
        [message]="'products.unit_config.reset_confirm_message' | translate"
        [confirmLabel]="'products.unit_config.reset' | translate"
        tone="warning"
        (confirm)="confirmReset()"
        (cancel)="showResetConfirm.set(false)"
      />
    </section>
  `,
  styles: [
    `
      .composition-card-container {
        padding: 20px;
        display: grid;
        gap: 18px;
        background: var(--smp-surface);
        border: 1px solid var(--smp-border);
        border-radius: 10px;
      }

      .composition-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
      }

      .header-texts h3 {
        margin: 6px 0 4px;
        font-size: 1.25rem;
        font-weight: 800;
        letter-spacing: -0.02em;
        color: var(--smp-text);
      }

      .header-texts p {
        margin: 0;
        color: var(--smp-muted);
        font-size: 0.88rem;
      }

      .base-badge {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
      }

      .base-badge span {
        color: var(--smp-muted);
        font-size: 0.72rem;
        font-weight: 800;
        text-transform: uppercase;
      }

      .base-badge strong {
        color: var(--smp-primary);
        font-size: 1.1rem;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .availability {
        border: 1px solid var(--smp-border);
        border-inline-start: 4px solid var(--smp-success);
        border-radius: 10px;
        padding: 10px 14px;
        background: var(--smp-surface-soft);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .availability span {
        color: var(--smp-muted);
        font-size: 0.82rem;
        font-weight: 750;
      }

      .availability strong {
        color: var(--smp-text);
        font-size: 0.9rem;
      }

      .action-bar {
        display: flex;
        justify-content: flex-end;
      }

      .zone-section {
        display: grid;
        gap: 8px;
      }

      .zone-label {
        font-size: 0.76rem;
        font-weight: 850;
        letter-spacing: 0.06em;
        color: var(--smp-muted);
      }

      /* Base Unit Card */
      .base-unit-card {
        border: 1px solid var(--smp-border);
        border-radius: 10px;
        padding: 14px 16px;
        background: var(--smp-surface-soft);
      }

      .base-card-main {
        display: flex;
        align-items: center;
        gap: 16px;
      }

      .base-dot-icon {
        color: var(--smp-primary);
        font-size: 1.4rem;
        line-height: 1;
      }

      .base-card-info {
        flex: 1;
        display: grid;
        gap: 2px;
      }

      .base-title-row {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .base-title-row h4 {
        margin: 0;
        font-size: 1.05rem;
        font-weight: 800;
        letter-spacing: -0.01em;
        color: var(--smp-text);
      }

      .base-locked-card {
        border: 1px solid #fed7aa;
        background: #fff7ed;
        border-radius: 10px;
        padding: 14px 16px;
        transition: all 0.2s ease;
      }

      .base-locked-icon {
        font-size: 1.5rem;
        line-height: 1;
      }

      .base-tag-locked {
        font-size: 0.72rem;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
        background: #ffedd5;
        color: #c2410c;
        border: 1px solid #fed7aa;
      }

      .base-locked-desc {
        margin: 4px 0 0 0;
        font-size: 0.82rem;
        color: #9a3412;
        line-height: 1.35;
        font-weight: 500;
      }

      .base-tag {
        font-size: 0.72rem;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--smp-primary-soft);
        color: var(--smp-primary);
      }

      .base-subtitle {
        margin: 0;
        font-size: 0.82rem;
        color: var(--smp-muted);
      }

      .base-selector-wrap select {
        padding: 8px 12px;
        border-radius: 8px;
        border: 1px solid var(--smp-border);
        background: var(--smp-surface);
        font-weight: 700;
        color: var(--smp-text);
      }

      /* Packaging Grid */
      .packaging-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
      }

      .tier-card {
        border: 1px solid var(--smp-border);
        border-radius: 10px;
        padding: 14px;
        background: var(--smp-surface);
        display: grid;
        gap: 12px;
        transition: all 0.2s ease;
      }

      .tier-card.tier-active {
        border-color: color-mix(in srgb, var(--smp-primary) 40%, var(--smp-border));
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);
      }

      .tier-card.tier-inactive {
        opacity: 0.65;
        background: var(--smp-surface-soft);
      }

      .tier-card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
      }

      .tier-title-zone {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .tier-title-zone h4 {
        margin: 0;
        font-size: 0.96rem;
        font-weight: 850;
      }

      .tier-switch-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      /* Custom Switch */
      .custom-switch {
        position: relative;
        display: inline-block;
        width: 38px;
        height: 22px;
        cursor: pointer;
      }

      .custom-switch input {
        opacity: 0;
        width: 0;
        height: 0;
      }

      .switch-slider {
        position: absolute;
        inset: 0;
        background-color: var(--smp-border);
        transition: 0.25s;
        border-radius: 999px;
      }

      .switch-slider:before {
        position: absolute;
        content: '';
        height: 16px;
        width: 16px;
        inset-inline-start: 3px;
        bottom: 3px;
        background-color: white;
        transition: 0.25s;
        border-radius: 50%;
      }

      .custom-switch input:checked + .switch-slider {
        background-color: var(--smp-primary);
      }

      .custom-switch input:checked + .switch-slider:before {
        transform: translateX(16px);
      }

      .switch-status {
        font-size: 0.78rem;
        font-weight: 800;
        color: var(--smp-muted);
      }

      .switch-status.status-active {
        color: var(--smp-primary);
      }

      .read-only-status {
        font-size: 0.78rem;
        font-weight: 800;
        padding: 3px 8px;
        border-radius: 999px;
        background: var(--smp-surface-soft);
        color: var(--smp-muted);
      }

      /* Tier Card Body */
      .tier-card-body {
        display: grid;
        gap: 12px;
      }

      .tier-input-group {
        display: grid;
        gap: 6px;
      }

      .tier-input-group label {
        font-size: 0.78rem;
        font-weight: 750;
        color: var(--smp-muted);
      }

      .compact-stepper {
        position: relative;
        display: flex;
        align-items: center;
      }

      .compact-stepper input {
        width: 100%;
        padding: 10px 14px;
        padding-inline-end: 80px;
        border-radius: 8px;
        border: 1px solid var(--smp-border);
        background: var(--smp-surface);
        font-weight: 800;
        font-size: 1rem;
        color: var(--smp-text);
        outline: none;
      }

      .stepper-unit-suffix {
        position: absolute;
        inset-inline-end: 14px;
        color: var(--smp-muted);
        font-size: 0.84rem;
        font-weight: 750;
        pointer-events: none;
      }

      .field-error-inline {
        margin: 0;
        font-size: 0.78rem;
        font-weight: 800;
        color: var(--smp-danger);
      }

      .tier-summary-box {
        font-size: 0.82rem;
        font-weight: 750;
        color: var(--smp-text);
        padding: 6px 10px;
        background: var(--smp-surface-soft);
        border-radius: 8px;
      }

      .tier-configured-price {
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding: 8px 12px;
        border: 1px dashed var(--smp-border);
        border-radius: 10px;
        background: var(--smp-surface-soft);
      }

      .price-title {
        font-size: 0.72rem;
        font-weight: 750;
        color: var(--smp-muted);
        text-transform: uppercase;
      }

      .price-amount {
        font-size: 1rem;
        font-weight: 900;
        color: var(--smp-primary);
      }

      .tier-inactive-placeholder {
        padding: 20px 12px;
        text-align: center;
        color: var(--smp-muted);
        font-size: 0.82rem;
        font-weight: 700;
      }

      /* Custom Tiers */
      .custom-tiers-section {
        display: grid;
        gap: 10px;
        padding-top: 6px;
      }

      .custom-tiers-head {
        display: flex;
        justify-content: flex-start;
      }

      .rule-row {
        display: grid;
        grid-template-columns: auto minmax(130px, 1fr) auto minmax(86px, 0.7fr) auto minmax(130px, 1fr) auto;
        gap: var(--smp-space-2);
        align-items: start;
      }

      .rule-row.has-row-error {
        border-inline-start: 3px solid var(--smp-danger);
        padding-inline-start: 8px;
      }

      .row-error {
        grid-column: 2 / -1;
        color: var(--smp-danger) !important;
        font-weight: 850;
      }

      .flow-arrow {
        color: var(--smp-muted);
        font-size: 1.1rem;
        font-weight: 900;
        text-align: center;
        user-select: none;
        opacity: 0.5;
        padding-top: 32px;
      }

      .remove {
        min-width: 44px;
        min-height: 44px;
        width: 34px;
        height: 34px;
        border-radius: 8px;
        border: 1px solid var(--smp-border);
        background: var(--smp-danger-soft);
        color: var(--smp-danger);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-top: 22px;
      }

      .unit-icon-sm {
        width: 24px;
        height: 24px;
        vertical-align: middle;
        object-fit: contain;
      }

      .unit-icon-wrap {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: var(--smp-surface);
        border: 1px solid var(--smp-border);
        flex-shrink: 0;
        margin-top: 28px;
      }

      /* ZONE 3: Preview Panel */
      .preview-panel {
        border: 1px solid var(--smp-border);
        border-radius: 10px;
        padding: 14px 16px;
        background: var(--smp-surface-soft);
        display: grid;
        gap: 14px;
      }

      .preview-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .preview-title {
        font-size: 0.78rem;
        font-weight: 850;
        letter-spacing: 0.06em;
        color: var(--smp-muted);
      }

      .feedback-badge {
        font-size: 0.78rem;
        font-weight: 800;
        padding: 3px 10px;
        border-radius: 999px;
      }

      .feedback-valid {
        background: var(--smp-success-soft);
        color: var(--smp-success);
      }

      .feedback-invalid {
        background: var(--smp-danger-soft);
        color: var(--smp-danger);
      }

      .flow-chain-container {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
        justify-content: center;
        padding: 10px 0;
      }

      .flow-node {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-width: 90px;
        padding: 10px 14px;
        background: var(--smp-surface);
        border: 1px solid var(--smp-border);
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.03);
      }

      .node-unit-name {
        font-size: 0.76rem;
        font-weight: 850;
        color: var(--smp-muted);
      }

      .node-factor-box {
        font-size: 1.15rem;
        font-weight: 900;
        color: var(--smp-primary);
      }

      .flow-connector {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
      }

      .connector-label {
        font-size: 0.74rem;
        font-weight: 850;
        color: var(--smp-accent);
      }

      .connector-line {
        font-size: 1.2rem;
        font-weight: 900;
        color: var(--smp-muted);
        line-height: 1;
      }

      .preview-text-summary {
        text-align: center;
        border-top: 1px dashed var(--smp-border);
        padding-top: 10px;
      }

      .preview-text-summary p {
        margin: 2px 0;
        font-size: 0.86rem;
        font-weight: 750;
        color: var(--smp-text);
      }

      .hierarchy-relations { display: grid; gap: 8px; }
      .hierarchy-relation { display: grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface); }
      .hierarchy-relation > * { min-width: 0; overflow-wrap: anywhere; }
      .hierarchy-relation > span:first-of-type { color: var(--smp-primary); font-weight: 800; }
      .hierarchy-base { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-top: 8px; border-top: 1px solid var(--smp-border); }
      @media (max-width: 600px) { .hierarchy-relation { gap: 6px; padding: 8px; } }

      /* Pricing Accordion */
      .pricing-accordion {
        border: 1px solid var(--smp-border);
        border-radius: 12px;
        background: var(--smp-surface-soft);
        overflow: hidden;
      }

      .accordion-header {
        padding: 12px 16px;
        cursor: pointer;
        font-size: 0.88rem;
        font-weight: 800;
        display: flex;
        justify-content: space-between;
        align-items: center;
        user-select: none;
      }

      .accordion-hint {
        font-size: 0.76rem;
        color: var(--smp-muted);
        font-weight: 500;
      }

      .pricing-content {
        padding: 16px;
        display: grid;
        gap: 12px;
        border-top: 1px solid var(--smp-border);
        background: var(--smp-surface);
      }

      .form-section {
        display: grid;
        gap: var(--smp-space-2);
        margin: 0;
        padding: 14px;
        border: 1px solid var(--smp-border);
        border-radius: 12px;
        background: var(--smp-surface-soft);
      }

      .form-section legend {
        padding: 0 4px;
        color: var(--smp-text);
        font-size: 0.88rem;
        font-weight: 850;
      }

      .price-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--smp-space-2);
      }

      .base-price-source {
        grid-column: 1 / -1;
        margin: 0;
        color: var(--smp-muted);
        font-size: var(--smp-text-sm);
      }

      .price-grid app-smp-field {
        background: var(--smp-surface);
        border: 1px solid var(--smp-border);
        border-radius: 8px;
        padding: 10px;
      }

      /* Form Actions */
      .form-actions {
        display: flex;
        gap: var(--smp-space-2);
        flex-wrap: wrap;
        padding-top: 8px;
      }

      .form-summary {
        border-radius: 8px;
        padding: 10px 12px;
        font-size: 0.86rem;
        font-weight: 850;
      }

      .error-summary {
        color: var(--smp-danger);
        background: var(--smp-danger-soft);
        border: 1px solid color-mix(in srgb, var(--smp-danger) 28%, transparent);
      }

      .success-summary {
        color: var(--smp-success);
        background: var(--smp-success-soft);
        border: 1px solid color-mix(in srgb, var(--smp-success) 28%, transparent);
      }

      @media (max-width: 720px) {
        .packaging-grid {
          grid-template-columns: 1fr;
        }

        .base-card-main {
          flex-direction: column;
          align-items: flex-start;
        }

        .base-selector-wrap {
          width: 100%;
        }

        .base-selector-wrap select {
          width: 100%;
        }

        .rule-row, .price-grid {
          grid-template-columns: 1fr;
        }

        .flow-chain-container {
          flex-direction: column;
        }

        .connector-line {
          transform: rotate(90deg);
        }
      }
    `,
  ],
})
export class ProductUnitConfigComponent implements OnChanges {
  private readonly translate = inject(TranslateService);
  private readonly repository = inject(ProductRepository);
  readonly company = inject(CompanyService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly compositionService = inject(ProductCompositionService);

  private readonly _product = signal<ProductSummary | null>(null);

  @Input()
  set product(val: ProductSummary | null) {
    this._product.set(val);
  }
  get product(): ProductSummary | null {
    return this._product();
  }

  @Input() canConfigure = false;
  @Input() autoEdit = false;
  @Output() readonly hierarchySaved = new EventEmitter<ProductUnitHierarchy>();
  @Output() readonly draftSnapshot = new EventEmitter<UnitHierarchyDraftSnapshot>();

  readonly isBaseLocked = computed(() => {
    const p = this._product();
    if (!p) return false;
    const stockQty = (p as any).stockQuantity ?? (p as any).quantiteStock ?? 0;
    const availQty = this.stockAvailability()?.quantityInBase ?? 0;
    return stockQty > 0 || availQty > 0 || !!(p as any).hasStockHistory;
  });

  readonly editing = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly formSuccess = signal<string | null>(null);
  readonly validationSummary = signal<string | null>(null);
  readonly fieldErrors = signal<UnitConfigFieldErrors>({ rules: {}, prices: {} });
  readonly showResetConfirm = signal(false);
  readonly hierarchy = signal<ProductUnitHierarchy | null>(null);
  readonly stockAvailability = signal<StockAvailability | null>(null);

  /** Composition summaries computed from the current composition state */
  readonly compositionSummaries = signal<string[]>([]);
  /** Composition validation errors for inline card feedback */
  readonly compositionErrors = signal<Record<string, string | undefined>>({});
  readonly unitLabel = (unit: string): string => this.translate.instant(unitKey(toUiUnit(unit)));
  readonly unitPluralLabel = (unit: string, count: number): string => Math.abs(count) === 1
    ? this.unitLabel(unit)
    : this.translate.instant(`products.unit_plural.${toUiUnit(unit)}`);
  readonly unitIcon = unitIcon;
  readonly unitOptions = STOCK_UNITS;
  readonly baseOptions = ['PIECE', 'KILOGRAMME', 'LITRE'];

  form = {
    baseUnit: 'PIECE',
    rules: [] as RuleDraft[],
    salePrices: {} as Record<string, string>,
    purchasePrices: {} as Record<string, string>,
  };
  qualifyLegacyPrices = false;

  /** Composition model for the card-based UX (synced with form.rules) */
  composition: ProductComposition = this.compositionService.createDefaultComposition();

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['product']) {
      this.resetForm();
      this.loadHierarchy();
      this.loadAvailability();
      this.editing.set(Boolean(this.autoEdit && this.canConfigure && this.product));
    }
  }

  /**
   * Filter rules that are custom/additional (not handled by standard carton/palette cards).
   */
  customRules(): RuleDraft[] {
    return this.form.rules.filter(
      (r) => toUiUnit(r.fromUnit) !== 'CARTON' && toUiUnit(r.fromUnit) !== 'PALETTE'
    );
  }

  customRuleRows(): Array<{ rule: RuleDraft; index: number }> {
    return this.form.rules
      .map((rule, index) => ({ rule, index }))
      .filter(({ rule }) => toUiUnit(rule.fromUnit) !== 'CARTON' && toUiUnit(rule.fromUnit) !== 'PALETTE');
  }

  isLegacyComposition(): boolean {
    return this.compositionService.isLegacyCompositionCompatible(this.form.baseUnit, this.form.rules);
  }

  orderedRules(): RuleDraft[] {
    return this.compositionService.orderRulesForDisplay(this.form.rules, this.form.baseUnit);
  }

  /**
   * Total quantity of base units contained in a single palette.
   */
  totalPaletteInBase(): number {
    if (this.composition.carton.enabled && this.composition.carton.quantityInBase > 0) {
      return this.composition.palette.quantityInCartons * this.composition.carton.quantityInBase;
    }
    return this.composition.palette.quantityInCartons;
  }

  /**
   * Called when any composition card field changes (toggle, quantity).
   * Syncs composition -> form.rules and recomputes summaries/prices.
   */
  onCompositionChanged(): void {
    this.composition.baseUnit = toUiUnit(this.form.baseUnit);

    // Validate composition
    const validation = this.compositionService.validateComposition(this.composition);
    this.compositionErrors.set(validation.fieldErrors);

    // Generate summaries
    this.compositionSummaries.set(this.localizedCompositionSummary());

    // Preserve custom tiers
    const customTiers = this.customRules().map((r) => ({
      fromUnit: toUiUnit(r.fromUnit),
      toUnit: toUiUnit(r.toUnit),
      factor: Number(r.factor),
    }));

    // Convert composition to canonical rules
    const compositionRules = this.compositionService.compositionToRules(this.composition);
    const standardRules = compositionRules.map((r) => ({
      fromUnit: toUiUnit(r.fromUnit),
      toUnit: toUiUnit(r.toUnit),
      factor: r.factor,
    }));

    this.form.rules = [...standardRules, ...customTiers];
    this.validateDraft();
  }

  private localizedCompositionSummary(): string[] {
    const rules = this.compositionService.compositionToRules(this.composition);
    const summaries: string[] = [];
    for (const rule of rules) {
      const child = this.unitPluralLabel(rule.toUnit, rule.factor);
      summaries.push(this.translate.instant('products.unit_config.relation', {
        parent: this.unitLabel(rule.fromUnit),
        factor: this.formatFactor(rule.factor),
        child,
      }));
    }
    const paletteFactor = this.compositionService.getBaseFactor(rules, 'PALETTE', this.composition.baseUnit);
    if (this.composition.palette.enabled && paletteFactor != null && rules.some((rule) => toUiUnit(rule.fromUnit) === 'PALETTE')) {
      summaries.push(this.translate.instant('products.unit_config.base_equivalent', {
        value: this.formatFactor(paletteFactor),
        unit: this.unitPluralLabel(this.composition.baseUnit, paletteFactor),
      }));
    }
    return summaries;
  }

  private formatFactor(value: number): string {
    return Number(value).toLocaleString(this.translate.currentLang || 'fr', { maximumFractionDigits: 6 });
  }

  hasConfiguredPrice(value: number | string | null | undefined): boolean {
    return value != null && Number.isFinite(Number(value)) && Number(value) >= 0;
  }

  configuredSalePrice(unit: string): number | null {
    const canonicalUnit = toBackendUnit(unit);
    const entry = Object.entries(this.form.salePrices).find(
      ([configuredUnit]) => toBackendUnit(configuredUnit) === canonicalUnit,
    );
    if (!entry || !this.hasConfiguredPrice(entry[1])) return null;
    return Number(entry[1]);
  }

  configuredSalePriceDisplay(unit: string): { value: number } | null {
    const value = this.configuredSalePrice(unit);
    return value === null ? null : { value };
  }

  allUnits(): string[] {
    const units = new Set<string>([this.form.baseUnit]);
    this.form.rules.forEach((rule) => {
      if (rule.fromUnit?.trim()) units.add(toBackendUnit(rule.fromUnit));
      if (rule.toUnit?.trim()) units.add(toBackendUnit(rule.toUnit));
    });
    return Array.from(units);
  }

  priceUnits(): string[] {
    const units = new Set<string>([this.form.baseUnit]);
    this.form.rules.forEach((rule) => {
      if (rule.fromUnit?.trim()) {
        units.add(toBackendUnit(rule.fromUnit));
      }
      if (rule.toUnit?.trim()) {
        units.add(toBackendUnit(rule.toUnit));
      }
    });
    return Array.from(units);
  }

  salePriceUnits(): string[] {
    const base = toBackendUnit(this.form.baseUnit);
    return this.priceUnits().filter((unit) => toBackendUnit(unit) !== base);
  }

  purchasePriceUnits(): string[] {
    return this.priceUnits();
  }

  chainHints(): { cycle: boolean; units: { unit: string; label: string; nextFactor?: number }[] } {
    const base = toBackendUnit(this.form.baseUnit);
    const units: { unit: string; label: string; nextFactor?: number }[] = [];
    const visitedTo = new Set<string>();
    const walk = (toUnit: string): boolean => {
      if (visitedTo.has(toUnit)) return true;
      visitedTo.add(toUnit);
      const rule = this.form.rules.find((r) => toBackendUnit(r.toUnit) === toUnit);
      if (!rule) return false;
      const from = toBackendUnit(rule.fromUnit);
      units.unshift({ unit: from, label: this.unitLabel(from), nextFactor: Number(rule.factor) });
      return walk(from);
    };
    const cycle = walk(base);
    units.push({ unit: base, label: this.unitLabel(base) });
    return { cycle, units };
  }

  onBaseUnitChanged(): void {
    if (this.isLegacyComposition()) {
      this.composition.baseUnit = toUiUnit(this.form.baseUnit);
      this.onCompositionChanged();
      return;
    }
    this.validateDraft();
  }

  toggleEdit(): void {
    this.editing.update((value) => !value);
    this.error.set(null);
    this.validationSummary.set(null);
    this.formSuccess.set(null);
    if (this.editing()) {
      this.resetForm();
    }
  }

  addRule(): void {
    const draft: RuleDraft = { fromUnit: '', toUnit: '', factor: 0 };
    this.error.set(null);
    this.validationSummary.set(null);
    this.form.rules = [...this.form.rules, draft];
    this.validateDraft();
  }

  private wouldCreateCycle(extra: RuleDraft): boolean {
    const visitedTo = new Set<string>();
    const walk = (toUnit: string): boolean => {
      if (visitedTo.has(toUnit)) return true;
      visitedTo.add(toUnit);
      const rule = this.form.rules.find((r) => toBackendUnit(r.toUnit) === toUnit);
      if (rule) return walk(toBackendUnit(rule.fromUnit));
      if (toBackendUnit(extra.toUnit) === toUnit) return walk(toBackendUnit(extra.fromUnit));
      return false;
    };
    return walk(toBackendUnit(this.form.baseUnit));
  }

  removeRule(index: number): void {
    const rules = [...this.form.rules];
    rules.splice(index, 1);
    this.form.rules = rules;
    this.validateDraft();
  }

  resetForm(): void {
    const hierarchy = this.hierarchy() ?? this.product?.unitHierarchy;
    const baseUnit = toUiUnit(hierarchy?.baseUnit ?? this.form.baseUnit ?? 'piece');

    let rules: RuleDraft[] = (hierarchy?.rules ?? []).map((rule) => ({
      fromUnit: toUiUnit(rule.fromUnit),
      toUnit: toUiUnit(rule.toUnit),
      factor: Number(rule.factor),
    }));

    this.form = {
      baseUnit,
      rules,
      salePrices: this.exactFormPrices(hierarchy?.salePricesExact, hierarchy?.salePrices),
      purchasePrices: this.exactFormPrices(hierarchy?.purchasePricesExact, hierarchy?.purchasePrices),
    };
    this.qualifyLegacyPrices = false;

    // Reconstruct composition state
    this.composition = this.compositionService.isLegacyCompositionCompatible(baseUnit, rules)
      ? this.compositionService.rulesToComposition(baseUnit, rules)
      : this.compositionService.createDefaultComposition(baseUnit);

    this.compositionSummaries.set(this.localizedCompositionSummary());
    this.error.set(null);
    this.formSuccess.set(null);
    this.validationSummary.set(null);
    this.fieldErrors.set({ rules: {}, prices: {} });
    this.compositionErrors.set({});
    this.emitDraftSnapshot();
  }

  requestReset(): void {
    this.showResetConfirm.set(true);
  }

  confirmReset(): void {
    this.showResetConfirm.set(false);
    this.resetForm();
  }

  ruleErrors(index: number): RuleFieldErrors {
    return this.fieldErrors().rules[index] ?? {};
  }

  priceErrors(unit: string): { sale?: string; purchase?: string } {
    return this.fieldErrors().prices[toBackendUnit(unit)] ?? {};
  }

  priceKey(unit: string): string {
    return toBackendUnit(unit);
  }

  validateDraft(): boolean {
    return this.validateForm(false);
  }

  isFormValid(): boolean {
    return this.collectValidationErrors().valid;
  }

  save(): void {
    if (this.saving() || !this.product?.id) {
      return;
    }

    if (!this.validateForm(true)) {
      return;
    }

    const request: UpdateProductUnitHierarchyRequest = {
      baseUnit: toBackendUnit(this.form.baseUnit),
      rules: this.form.rules.map((rule) => ({
        fromUnit: toBackendUnit(rule.fromUnit),
        toUnit: toBackendUnit(rule.toUnit),
        factor: Number(rule.factor),
      })),
      salePrices: this.priceRequestMap(this.form.salePrices),
      purchasePrices: this.priceRequestMap(this.form.purchasePrices),
      qualifyLegacyPrices: this.qualifyLegacyPrices,
    };

    this.saving.set(true);
    this.error.set(null);
    this.formSuccess.set(null);
    this.validationSummary.set(null);
    this.repository
      .updateUnitHierarchy(this.product.id, request)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError((err: unknown) => {
          const mapped = mapBackendError(err, 'products.unit_config.error_backend');
          const message = mapped.code === 'PRODUCT_BASE_UNIT_LOCKED'
            ? this.translate.instant(mapped.messageKey)
            : mapped.detail?.trim() || this.translate.instant(mapped.messageKey);
          this.error.set(message);
          this.toast.error(message);
          return of(null);
        }),
        finalize(() => this.saving.set(false))
      )
      .subscribe((updated) => {
        if (!updated) {
          return;
        }
        const message = this.translate.instant('products.unit_config.save_success');
        this.toast.success(message);
        this.formSuccess.set(message);
        this.hierarchy.set(updated);
        this.hierarchySaved.emit(updated);
        this.editing.set(false);
        this.loadAvailability();
      });
  }

  private validateForm(showSummary: boolean): boolean {
    const result = this.collectValidationErrors();
    const invalidMessage = this.translate.instant('products.unit_config.rules_invalid');
    this.fieldErrors.set(result.errors);
    if (showSummary || !result.valid) {
      this.validationSummary.set(result.valid ? null : invalidMessage);
      this.error.set(result.valid ? this.error() : invalidMessage);
    }
    if (result.valid) {
      this.validationSummary.set(null);
      if (this.error() === invalidMessage) {
        this.error.set(null);
      }
    }
    this.emitDraftSnapshot(result);
    return result.valid;
  }

  private emitDraftSnapshot(validationResult?: { valid: boolean; errors: UnitConfigFieldErrors }): void {
    const result = validationResult ?? this.collectValidationErrors();
    const errorCount = (result.errors.baseUnit ? 1 : 0)
      + Object.keys(result.errors.rules).length
      + Object.keys(result.errors.prices).length;
    this.draftSnapshot.emit({
      baseUnit: toBackendUnit(this.form.baseUnit),
      rules: this.form.rules.map((r) => ({
        fromUnit: toBackendUnit(r.fromUnit),
        toUnit: toBackendUnit(r.toUnit),
        factor: Number(r.factor),
      })),
      salePrices: { ...this.form.salePrices },
      purchasePrices: { ...this.form.purchasePrices },
      stockAvailability: this.stockAvailability(),
      valid: result.valid,
      hasCycle: this.hasCycle(),
      errorCount,
      baseLocked: this.isBaseLocked(),
    });
  }

  private collectValidationErrors(): { valid: boolean; errors: UnitConfigFieldErrors } {
    const errors: UnitConfigFieldErrors = { rules: {}, prices: {} };
    const base = toBackendUnit(this.form.baseUnit);
    const normalizedBaseOptions = new Set(this.baseOptions.map((unit) => toBackendUnit(unit)));
    const normalizedUnitOptions = new Set(this.unitOptions.map((unit) => toBackendUnit(unit)));

    if (!base || !normalizedBaseOptions.has(base)) {
      errors.baseUnit = this.translate.instant('products.unit_config.base_required');
    }

    const seenRules = new Set<string>();
    this.form.rules.forEach((rule, index) => {
      const ruleErrors: RuleFieldErrors = {};
      const from = toBackendUnit(rule.fromUnit);
      const to = toBackendUnit(rule.toUnit);
      const factor = Number(rule.factor);

      if (!rule.fromUnit?.trim() || !normalizedUnitOptions.has(from)) {
        ruleErrors.fromUnit = this.translate.instant('products.unit_config.unit_required');
      }
      if (!rule.toUnit?.trim() || !normalizedUnitOptions.has(to)) {
        ruleErrors.toUnit = this.translate.instant('products.unit_config.unit_required');
      }
      if (!(factor > 0) || !Number.isInteger(factor)) {
        ruleErrors.factor = this.translate.instant('products.unit_config.factor_invalid');
      }
      if (from && to && from === to) {
        ruleErrors.row = this.translate.instant('products.unit_config.rule_same_units');
      }

      const ruleKey = `${from}|${to}`;
      if (from && to && seenRules.has(ruleKey)) {
        ruleErrors.row = this.translate.instant('products.unit_config.rule_duplicate');
      }
      if (from && to) {
        seenRules.add(ruleKey);
      }

      if (Object.keys(ruleErrors).length) {
        errors.rules[index] = ruleErrors;
      }
    });

    this.validateHierarchyRules(errors);

    if (this.hasCycle()) {
      const index = Math.max(this.form.rules.length - 1, 0);
      errors.rules[index] = {
        ...(errors.rules[index] ?? {}),
        row: this.translate.instant('products.unit_config.rule_cycle'),
      };
    }

    for (const unit of this.priceUnits()) {
      const key = toBackendUnit(unit);
      const priceError: { sale?: string; purchase?: string } = {};
      if (key !== toBackendUnit(this.form.baseUnit) && !this.isOptionalPositiveNumber(this.form.salePrices[key] ?? this.form.salePrices[unit])) {
        priceError.sale = this.translate.instant('products.unit_config.price_invalid');
      }
      if (!this.isOptionalPositiveNumber(this.form.purchasePrices[key] ?? this.form.purchasePrices[unit])) {
        priceError.purchase = this.translate.instant('products.unit_config.price_invalid');
      }
      if (Object.keys(priceError).length) {
        errors.prices[key] = priceError;
      }
    }

    return {
      valid: !errors.baseUnit && Object.keys(errors.rules).length === 0 && Object.keys(errors.prices).length === 0,
      errors,
    };
  }

  private validateHierarchyRules(errors: UnitConfigFieldErrors): void {
    const base = toBackendUnit(this.form.baseUnit);
    const rules = this.form.rules
      .map((rule, index) => ({
        index,
        from: toBackendUnit(rule.fromUnit),
        to: toBackendUnit(rule.toUnit),
        factor: Number(rule.factor),
      }))
      .filter(({ index, from, to, factor }) =>
        !errors.rules[index] && !!from && !!to && from !== to && factor > 0 && Number.isInteger(factor),
      );

    for (const rule of rules) {
      const parent = this.hierarchyUnitFamily(rule.from);
      const child = this.hierarchyUnitFamily(rule.to);
      if (parent && child && (parent.family !== child.family || parent.tier <= child.tier)) {
        errors.rules[rule.index] = { row: this.translate.instant('products.unit_config.rule_incompatible') };
      }
    }

    const validRules = rules.filter(({ index }) => !errors.rules[index]);
    const outgoing = new Map<string, typeof validRules>();
    for (const rule of validRules) {
      const edges = outgoing.get(rule.from) ?? [];
      edges.push(rule);
      outgoing.set(rule.from, edges);
    }

    const reachesBase = (unit: string, visiting = new Set<string>()): boolean => {
      if (unit === base) return true;
      if (visiting.has(unit)) return false;
      const edges = outgoing.get(unit);
      if (!edges?.length) return false;
      const nextVisiting = new Set(visiting);
      nextVisiting.add(unit);
      return edges.every((edge) => reachesBase(edge.to, nextVisiting));
    };
    for (const rule of validRules) {
      if (!reachesBase(rule.from) || !reachesBase(rule.to)) {
        errors.rules[rule.index] = { row: this.translate.instant('products.unit_config.rule_path_invalid') };
      }
    }

    // Match the backend's bidirectional factor propagation and reject contradictory paths.
    const factorToBase = new Map<string, number>([[base, 1]]);
    let changed = true;
    for (let pass = 0; changed && pass < validRules.length * 2 + 1; pass++) {
      changed = false;
      for (const rule of validRules) {
        const parentFactor = factorToBase.get(rule.from);
        const childFactor = factorToBase.get(rule.to);
        if (parentFactor == null && childFactor != null) {
          factorToBase.set(rule.from, childFactor * rule.factor);
          changed = true;
        }
        if (childFactor == null && parentFactor != null) {
          factorToBase.set(rule.to, parentFactor / rule.factor);
          changed = true;
        }
      }
    }
    for (const rule of validRules) {
      const parentFactor = factorToBase.get(rule.from);
      const childFactor = factorToBase.get(rule.to);
      if (parentFactor != null && childFactor != null
        && Math.abs(parentFactor - childFactor * rule.factor) > 1e-6) {
        errors.rules[rule.index] = { row: this.translate.instant('products.unit_config.rule_conflict') };
      }
    }
  }

  private hierarchyUnitFamily(unit: string): { family: string; tier: number } | null {
    const definitions: Record<string, { family: string; tier: number }> = {
      PALETTE: { family: 'count', tier: 40 },
      KILOGRAMME: { family: 'weight', tier: 40 },
      LITRE: { family: 'volume', tier: 40 },
      CARTON: { family: 'count', tier: 30 },
      GRAMME: { family: 'weight', tier: 30 },
      MILLILITRE: { family: 'volume', tier: 30 },
      PACKET: { family: 'count', tier: 20 },
      PIECE: { family: 'count', tier: 10 },
    };
    return definitions[toUiUnit(unit)] ?? null;
  }

  private hasCycle(): boolean {

    const visiting = new Set<string>();
    const visited = new Set<string>();
    const nextByTo = new Map<string, string>();
    for (const rule of this.form.rules) {
      const from = toBackendUnit(rule.fromUnit);
      const to = toBackendUnit(rule.toUnit);
      if (from && to && from !== to) {
        nextByTo.set(to, from);
      }
    }

    const walk = (unit: string): boolean => {
      if (visiting.has(unit)) return true;
      if (visited.has(unit)) return false;
      visiting.add(unit);
      const next = nextByTo.get(unit);
      const cycle = next ? walk(next) : false;
      visiting.delete(unit);
      visited.add(unit);
      return cycle;
    };

    return Array.from(nextByTo.keys()).some((unit) => walk(unit));
  }

  private isOptionalPositiveNumber(value: unknown): boolean {
    if (value == null || value === '') return true;
    try {
      return MoneyDecimal.fromString(String(value), 6).unscaled >= 0n;
    } catch {
      return false;
    }
  }

  private exactFormPrices(exact: Record<string, string> | undefined,
                          compatibility: Record<string, number> | undefined): Record<string, string> {
    if (exact && Object.keys(exact).length) return { ...exact };
    return Object.fromEntries(Object.entries(compatibility ?? {}).map(([unit, value]) => [unit, String(value)]));
  }

  private priceRequestMap(values: Record<string, string>): Record<string, string> {
    const base = toBackendUnit(this.form.baseUnit);
    return Object.fromEntries(Object.entries(values)
      .filter(([unit, amount]) => toBackendUnit(unit) !== base && amount.trim() !== '')
      .map(([unit, amount]) => [toBackendUnit(unit), amount.trim()]));
  }

  private loadHierarchy(): void {
    if (!this.product?.id) {
      this.hierarchy.set(null);
      return;
    }
    if (this.product.unitHierarchy) {
      this.hierarchy.set(this.product.unitHierarchy);
      return;
    }
    this.repository
      .getUnitHierarchy(this.product.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (hierarchy) => {
          this.hierarchy.set(hierarchy);
          this.resetForm();
        },
        error: () => this.hierarchy.set(null),
      });
  }

  private loadAvailability(): void {
    if (!this.product?.id) {
      this.stockAvailability.set(null);
      return;
    }
    this.repository
      .getStockAvailability(this.product.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (availability) => {
          this.stockAvailability.set(availability);
          this.emitDraftSnapshot();
        },
        error: () => {
          this.stockAvailability.set(null);
          this.emitDraftSnapshot();
        },
      });
  }

  trackByIndex(index: number): number {
    return index;
  }
}
