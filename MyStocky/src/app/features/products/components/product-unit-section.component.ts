import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ProductSummary, toUiUnit, unitKey } from '../models/product.model';
import { ProductCompositionService } from '../services/product-composition.service';

@Component({
  selector: 'app-product-unit-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <section class="unit-section detail-card">
      <div class="section-head">
        <div>
          <h3>{{ 'products.unit_config.title' | translate }}</h3>
          <p class="section-desc">{{ 'products.unit_config.desc' | translate }}</p>
        </div>
        <span class="composition-badge" [class.badge-configured]="hasPackaging()" [class.badge-simple]="!hasPackaging()">
          {{ hasPackaging() ? ('products.unit_config.composition_coherent' | translate) : ('products.unit_section.base_only' | translate) }}
        </span>
      </div>

      <div class="base-unit-row">
        <div class="base-info">
          <span class="base-sub">{{ 'products.unit_config.base_label' | translate }}</span>
          <strong class="base-name">{{ unitLabel(product.unitHierarchy?.baseUnit || product.unit || 'PIECE') }}</strong>
        </div>
          <span class="base-pill">{{ 'products.unit_config.base_fundamental' | translate }}</span>
      </div>

      <div class="relation-list" *ngIf="orderedRules().length; else noPackaging" role="list">
        <article class="packaging-relation" *ngFor="let rule of orderedRules(); trackBy: trackByIndex" role="listitem">
          <div class="relation-parent">
            <span>{{ 'products.unit_config.parent_unit' | translate }}</span>
            <strong>1 {{ unitLabel(rule.fromUnit) }}</strong>
          </div>
          <span class="relation-arrow" aria-hidden="true">→</span>
          <div class="relation-child">
            <span>{{ 'products.unit_config.contains_label' | translate }}</span>
            <strong>{{ rule.factor }} {{ unitPluralLabel(rule.toUnit, rule.factor) }}</strong>
          </div>
        </article>
      </div>
      <ng-template #noPackaging>
        <p class="no-packaging-hint">{{ 'products.unit_section.no_packaging' | translate }}</p>
      </ng-template>
    </section>
  `,
  styles: [`
    .detail-card {
      background: var(--smp-surface);
      border: 1px solid var(--smp-border-soft);
      border-radius: 14px;
      padding: var(--smp-space-4) var(--smp-space-5);
      margin-bottom: 24px;
      display: grid;
      gap: 16px;
    }

    .section-head h3 {
      font-size: var(--smp-text-md);
      font-weight: 800;
      margin: 0;
      color: var(--smp-primary);
    }

    .section-desc {
      margin: 2px 0 0;
      font-size: 0.82rem;
      color: var(--smp-muted);
    }

    .composition-view, .simple-unit-view {
      display: grid;
      gap: 14px;
    }

    .base-unit-row {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 16px;
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      border-radius: 12px;
    }

    .base-dot {
      color: var(--smp-primary);
      font-size: 1.2rem;
    }

    .base-info {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .base-name {
      font-size: 0.95rem;
      font-weight: 800;
      color: var(--smp-text);
    }

    .base-sub {
      font-size: 0.78rem;
      color: var(--smp-muted);
    }

    .base-pill {
      font-size: 0.72rem;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--smp-primary-soft);
      color: var(--smp-primary);
    }

    .packaging-cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }

    .packaging-card {
      border: 1px solid var(--smp-border);
      border-radius: 12px;
      padding: 14px;
      background: var(--smp-surface);
      display: grid;
      gap: 8px;
    }

    .card-top {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.9rem;
    }

    .card-icon {
      font-size: 1.1rem;
    }

    .card-top strong {
      flex: 1;
      font-weight: 850;
    }

    .status-active {
      font-size: 0.72rem;
      font-weight: 800;
      padding: 2px 6px;
      border-radius: 999px;
      background: var(--smp-success-soft);
      color: var(--smp-success);
    }

    .card-content {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .contains-text {
      font-size: 0.74rem;
      color: var(--smp-muted);
      font-weight: 700;
      text-transform: uppercase;
    }

    .qty-highlight {
      font-size: 1.1rem;
      font-weight: 900;
      color: var(--smp-primary);
    }

    .summary-sub {
      font-size: 0.76rem;
      color: var(--smp-muted);
      font-weight: 600;
    }

    .flow-preview-box {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 12px 16px;
      background: var(--smp-surface-soft);
      border: 1px dashed var(--smp-border);
      border-radius: 12px;
    }

    .flow-step {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 8px 12px;
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      border-radius: 10px;
      min-width: 80px;
    }

    .step-unit {
      font-size: 0.72rem;
      font-weight: 850;
      color: var(--smp-muted);
    }

    .step-factor {
      font-size: 1.05rem;
      font-weight: 900;
      color: var(--smp-primary);
    }

    .flow-connector {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }

    .connector-txt {
      font-size: 0.72rem;
      font-weight: 800;
      color: var(--smp-accent);
    }

    .connector-arrow {
      font-size: 1.1rem;
      color: var(--smp-muted);
      line-height: 1;
    }

    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }

    .section-head-end {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .composition-badge {
      font-size: 0.76rem;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }

    .badge-configured {
      background: var(--smp-success-soft);
      color: var(--smp-success);
    }

    .badge-simple {
      background: var(--smp-surface-soft);
      color: var(--smp-muted);
      border: 1px solid var(--smp-border);
    }

    .no-packaging-hint {
      padding: 14px;
      text-align: center;
      color: var(--smp-muted);
      font-size: 0.82rem;
      font-weight: 700;
      border: 1px dashed var(--smp-border);
      border-radius: 10px;
      grid-column: 1 / -1;
    }

    .conditioning-summary {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      border-radius: 10px;
    }

    .summary-label {
      font-size: 0.76rem;
      font-weight: 800;
      color: var(--smp-muted);
      text-transform: uppercase;
    }

    .summary-value {
      font-size: 0.88rem;
      font-weight: 750;
      color: var(--smp-text);
    }
    .relation-list { display: grid; gap: var(--smp-space-2); }
    .packaging-relation { display: grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); align-items: center; gap: var(--smp-space-3); padding: var(--smp-space-3); border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface); }
    .relation-parent, .relation-child { display: grid; gap: 4px; min-width: 0; }
    .relation-parent span, .relation-child span { color: var(--smp-muted); font-size: .75rem; }
    .relation-parent strong, .relation-child strong { overflow-wrap: anywhere; }
    .relation-arrow { color: var(--smp-primary); font-weight: 800; }
    @media (max-width: 540px) { .packaging-relation { gap: var(--smp-space-2); padding: var(--smp-space-2); } }
  `],
})
export class ProductUnitSectionComponent {
  private readonly compositionService = inject(ProductCompositionService);
  private readonly translate = inject(TranslateService);

  @Input({ required: true }) product!: ProductSummary;

  readonly unitLabel = (unit: string): string => this.translate.instant(unitKey(toUiUnit(unit)));
  readonly unitPluralLabel = (unit: string, count: number): string => Math.abs(count) === 1
    ? this.unitLabel(unit)
    : this.translate.instant(`products.unit_plural.${toUiUnit(unit)}`);
  readonly trackByIndex = (index: number): number => index;

  hasPackaging(): boolean {
    const hierarchy = this.product?.unitHierarchy;
    return Boolean(hierarchy?.rules?.length);
  }

  orderedRules() {
    const hierarchy = this.product?.unitHierarchy;
    return this.compositionService.orderRulesForDisplay(
      hierarchy?.rules ?? [],
      hierarchy?.baseUnit ?? this.product?.unit ?? 'PIECE',
    );
  }
}
