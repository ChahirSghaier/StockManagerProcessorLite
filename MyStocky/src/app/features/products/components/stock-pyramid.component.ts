import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ProductSummary, toUiUnit, unitIcon, unitKey } from '../models/product.model';
import { ProductCompositionService } from '../services/product-composition.service';

interface PyramidLevel {
  unit: string;
  label: string;
  icon: string;
  quantity: number;
  factor: number | null;
  childUnit: string | null;
  isBase: boolean;
}

@Component({
  selector: 'app-stock-pyramid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <article class="pyramid-card" *ngIf="show()">
      <div class="pyramid-header">
        <div class="header-row">
          <span class="pyramid-pill">{{ 'products.pyramid.title' | translate }}</span>
          <small class="hint">{{ 'products.pyramid.hint' | translate }}</small>
        </div>
      </div>

      <div class="pyramid-layers">
        <div *ngFor="let level of levels(); let i = index; trackBy: trackByIndex"
             class="layer" [class.layer-base]="level.isBase">
          <div class="layer-visual">
            <div class="layer-node" [class]="'node-' + level.unit.toLowerCase()">
              <img [src]="level.icon" [alt]="level.label" class="layer-icon" />
            </div>
            <div class="layer-connector" *ngIf="!level.isBase" aria-hidden="true"></div>
          </div>

          <div class="layer-info">
            <strong class="layer-qty">{{ level.quantity || 0 }}</strong>
            <span class="layer-unit">{{ level.label }}</span>
          </div>

          <div class="layer-equivalence" *ngIf="!level.isBase">
            <small *ngIf="level.factor !== null && level.childUnit; else unavailableConversion">
              {{ 'products.unit_config.relation' | translate:{ parent: level.label, factor: formatQuantity(level.factor), child: unitPluralLabel(level.childUnit, level.factor) } }}
            </small>
            <ng-template #unavailableConversion>
              <small>{{ 'products.unit_config.conversion_unavailable' | translate }}</small>
            </ng-template>
          </div>
        </div>
      </div>

      <div class="pyramid-summary" *ngIf="hasMultipleUnits()">
        <div class="summary-line">
          <span>{{ 'products.pyramid.base_total' | translate }}</span>
          <strong>{{ baseQuantity() }} {{ baseLabel() }}</strong>
        </div>
      </div>
    </article>
  `,
  styles: [`
    .pyramid-card {
      display: grid;
      gap: 16px;
      padding: 18px;
      border: 1px solid var(--smp-border);
      border-radius: 18px;
      background: var(--smp-surface-raised);
      box-shadow: var(--smp-shadow-soft);
    }

    .pyramid-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .header-row {
      display: flex;
      align-items: center;
      gap: var(--smp-space-3);
    }

    .pyramid-pill {
      font-size: 0.72rem;
      font-weight: 900;
      color: var(--smp-primary);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .hint {
      font-size: 0.72rem;
      color: var(--smp-muted);
      font-weight: 800;
    }

    .pyramid-layers {
      display: grid;
      gap: 8px;
    }

    .layer {
      display: grid;
      grid-template-columns: auto 1fr auto;
      gap: 14px;
      align-items: center;
      padding: 12px 14px;
      border-radius: 14px;
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      transition: all 0.2s ease;
    }

    .layer:hover {
      background: var(--smp-surface-raised);
      border-color: var(--smp-primary);
      transform: translateX(4px);
    }

    :host-context(html[dir="rtl"]) .layer:hover {
      transform: translateX(-4px);
    }

    .layer-base {
      background: var(--smp-primary-soft);
      border-color: color-mix(in srgb, var(--smp-primary) 20%, transparent);
    }

    .layer-visual {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 6px;
      align-items: center;
    }

    .layer-node {
      width: 42px;
      height: 42px;
      display: grid;
      place-items: center;
      border-radius: 12px;
      background: var(--smp-surface-raised);
      border: 1px solid var(--smp-border);
    }

    .node-palette {
      background: linear-gradient(135deg, var(--smp-warning-soft), var(--smp-surface-raised));
      border-color: var(--smp-warning);
    }

    .node-carton {
      background: linear-gradient(135deg, var(--smp-primary-soft), var(--smp-surface-raised));
      border-color: var(--smp-primary);
    }

    .node-paquet {
      background: linear-gradient(135deg, var(--smp-violet-soft, var(--smp-primary-soft)), var(--smp-surface-raised));
      border-color: var(--smp-violet, var(--smp-primary));
    }

    .node-piece, .node-pièce {
      background: linear-gradient(135deg, var(--smp-success-soft), var(--smp-surface-raised));
      border-color: var(--smp-success);
    }

    .node-kg, .node-kilogramme, .node-g, .node-gramme,
    .node-l, .node-litre, .node-ml, .node-millilitre {
      background: linear-gradient(135deg, var(--smp-violet-soft, var(--smp-primary-soft)), var(--smp-surface-raised));
      border-color: var(--smp-violet, var(--smp-primary));
    }

    .layer-icon {
      width: 24px;
      height: 24px;
      object-fit: contain;
    }

    .layer-connector {
      width: 2px;
      height: 20px;
      background: var(--smp-border);
      margin: 0 auto;
      border-radius: 1px;
    }

    .layer-info {
      display: flex;
      gap: 8px;
      align-items: baseline;
    }

    .layer-qty {
      font-size: 1.35rem;
      font-weight: 900;
      letter-spacing: -0.04em;
      color: var(--smp-text);
    }

    .layer-unit {
      font-size: 0.88rem;
      font-weight: 800;
      color: var(--smp-muted);
    }

    .layer-equivalence small {
      font-size: 0.75rem;
      font-weight: 850;
      color: var(--smp-muted);
      padding: 4px 8px;
      border-radius: 6px;
      background: var(--smp-surface-raised);
      white-space: nowrap;
    }

    .pyramid-summary {
      display: grid;
      gap: 8px;
      padding: 14px;
      border-radius: 12px;
      background: var(--smp-surface-soft);
      border: 1px dashed var(--smp-border);
    }

    .summary-line {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--smp-space-3);
    }

    .summary-line span {
      font-size: 0.82rem;
      font-weight: 850;
      color: var(--smp-muted);
    }

    .summary-line strong {
      font-size: 0.95rem;
      font-weight: 900;
      color: var(--smp-text);
    }

    @media (max-width: 640px) {
      .layer {
        grid-template-columns: 1fr;
        text-align: center;
      }
      .layer-visual {
        justify-self: center;
      }
      .layer-info {
        justify-content: center;
      }
      .layer-equivalence {
        justify-self: center;
      }
    }
  `],
})
export class StockPyramidComponent {
  readonly trackByIndex = (i: number) => i;
  private readonly compositionService = inject(ProductCompositionService);
  private readonly translate = inject(TranslateService);

  @Input() product: ProductSummary | null = null;

  show(): boolean {
    return !!this.product && this.hasMultipleUnits();
  }

  hasMultipleUnits(): boolean {
    return Object.keys(this.product?.stockByUnit ?? {}).length >= 2;
  }

  baseUnit(): string {
    return toUiUnit(this.product?.unitHierarchy?.baseUnit || this.product?.unit || 'PIECE');
  }

  baseLabel(): string {
    return this.unitLabel(this.baseUnit());
  }

  baseQuantity(): number {
    const stock = this.normalizedStockByUnit();
    return stock[this.baseUnit()]?.totalQuantity ?? this.product?.stockTotal ?? 0;
  }

  levels(): PyramidLevel[] {
    const product = this.product;
    if (!product) return [];
    const base = this.baseUnit();
    const stock = this.normalizedStockByUnit();
    const orderedRules = this.compositionService.orderRulesForDisplay(product.unitHierarchy?.rules ?? [], base);
    const orderedUnits = orderedRules.map((rule) => toUiUnit(rule.fromUnit)).filter((unit) => stock[unit]);
    const remainingUnits = Object.keys(stock).filter((unit) => unit !== base && !orderedUnits.includes(unit));
    const units = [...new Set([...orderedUnits, ...remainingUnits, base])];

    return units.map((unit): PyramidLevel => {
      const relation = orderedRules.find((rule) => toUiUnit(rule.fromUnit) === unit);
      const factor = Number(relation?.factor);
      const hasFactor = !!relation && Number.isFinite(factor) && factor > 0;
      return {
        unit,
        label: this.unitLabel(unit),
        icon: unitIcon(unit),
        quantity: stock[unit]?.totalQuantity ?? (unit === base ? product.stockTotal ?? 0 : 0),
        factor: hasFactor ? factor : null,
        childUnit: hasFactor ? toUiUnit(relation!.toUnit) : null,
        isBase: unit === base,
      };
    });
  }

  unitLabel(unit: string): string {
    return this.translate.instant(unitKey(toUiUnit(unit)));
  }

  unitPluralLabel(unit: string, quantity: number): string {
    return Math.abs(quantity) === 1
      ? this.unitLabel(unit)
      : this.translate.instant(`products.unit_plural.${toUiUnit(unit)}`);
  }

  formatQuantity(value: number): string {
    return Number(value).toLocaleString(this.translate.currentLang || 'fr', { maximumFractionDigits: 6 });
  }

  private normalizedStockByUnit(): Record<string, { totalQuantity: number }> {
    return Object.entries(this.product?.stockByUnit ?? {}).reduce<Record<string, { totalQuantity: number }>>((result, [key, value]) => {
      result[toUiUnit(value.unit || key)] = { totalQuantity: value.totalQuantity ?? 0 };
      return result;
    }, {});
  }
}
