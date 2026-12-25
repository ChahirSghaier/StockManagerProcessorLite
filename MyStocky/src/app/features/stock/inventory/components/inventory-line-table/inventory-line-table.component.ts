import { ChangeDetectionStrategy, Component, Input, Output, EventEmitter, ViewChildren, QueryList } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { InventorySessionLineResponse } from '../../models/inventory-session-line.model';
import { normalizeUnit } from '../../../../products/models/product.model';
import { InventoryDifferenceChipComponent } from '../inventory-difference-chip/inventory-difference-chip.component';
import { InventoryCountInputComponent } from '../inventory-count-input/inventory-count-input.component';
import { RecordCountRequest } from '../../models/inventory-session.model';

@Component({
  selector: 'app-inventory-line-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, InventoryDifferenceChipComponent, InventoryCountInputComponent],
  template: `
    <div class="line-table" [class.card-mode]="cardMode">
      @for (line of lines; track line.id) {
        <div class="line-row">
          <div class="line-info">
            <span class="line-label">{{ line.label }}</span>
            <span class="line-sku">{{ line.sku }}</span>
            @if (line.locationCode) {
              <span class="line-loc-pill">📍 {{ line.locationCode }}</span>
            }
          </div>
          <div class="line-unit"><span *ngIf="line.unit">{{ ('products.unit.' + normalizeUnit(line.unit)) | translate }}</span></div>
          <div class="line-expected">{{ line.expectedQuantity | number }}</div>
          @if (showCountInput) {
            <div class="line-counted">
              <app-inventory-count-input
                [line]="line"
                [value]="countValue(line)"
                (valueChange)="onValueChange(line.id, $event)"
                (counted)="onCounted(line.id, $event)"
                (enter)="handleEnter(line.id)"
              />
            </div>
          } @else {
            <div class="line-counted-value">{{ line.countedQuantity !== null ? (line.countedQuantity | number) : '-' }}</div>
          }
          <div class="line-diff">
            <app-inventory-difference-chip
              [difference]="line.countedQuantity !== null ? line.countedQuantity - line.expectedQuantity : 0"
            />
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .line-row {
      display: grid;
      grid-template-columns: minmax(0, 2fr) 80px 100px 120px 100px;
      gap: 0.5rem;
      align-items: center;
      padding: 0.5rem 0;
      border-bottom: 1px solid #eee;
    }
    .line-info { min-width: 0; overflow-wrap: anywhere; }
    .line-label { font-weight: 500; }
    .line-sku { font-size: 0.8rem; color: #666; margin-inline-start: 0.5rem; }
    .line-loc-pill {
      font-size: 0.72rem;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 4px;
      background: var(--smp-bg-subtle, #f1f5f9);
      color: var(--smp-muted, #64748b);
      margin-inline-start: 0.5rem;
      border: 1px solid var(--smp-border, #e2e8f0);
    }
    .line-unit, .line-expected, .line-counted-value { text-align: center; }
    .line-diff { text-align: end; }
    .card-mode .line-row { grid-template-columns: 1fr; }
    @media (max-width: 680px) {
      .line-row { grid-template-columns: minmax(0, 1fr) minmax(90px, 110px); grid-template-areas: "info counted" "unit expected" "diff diff"; gap: 8px 12px; padding: 12px 0; }
      .line-info { grid-area: info; }
      .line-unit { grid-area: unit; text-align: start; }
      .line-expected { grid-area: expected; text-align: end; }
      .line-counted { grid-area: counted; justify-self: end; }
      .line-diff { grid-area: diff; text-align: start; }
      .card-mode .line-row { grid-template-columns: 1fr; grid-template-areas: none; }
    }
  `],
})
export class InventoryLineTableComponent {
  @Input({ required: true }) lines: InventorySessionLineResponse[] = [];
  @Input() showCountInput = false;
  @Input() cardMode = false;
  @Input() countValues: Record<string, number | null> = {};
  @Output() countChange = new EventEmitter<RecordCountRequest>();
  @Output() countValueChange = new EventEmitter<{ lineId: string; value: number | null }>();

  @ViewChildren(InventoryCountInputComponent) countInputs!: QueryList<InventoryCountInputComponent>;

  readonly normalizeUnit = normalizeUnit;

  countValue(line: InventorySessionLineResponse): number | null {
    return Object.prototype.hasOwnProperty.call(this.countValues, line.id)
      ? this.countValues[line.id] ?? null
      : line.countedQuantity;
  }

  handleEnter(lineId: string): void {
    const idx = this.lines.findIndex(l => l.id === lineId);
    if (idx >= 0 && idx + 1 < this.countInputs.length) {
      this.countInputs.get(idx + 1)?.focus();
    }
  }

  onCounted(lineId: string, countedQuantity: number): void {
    this.onValueChange(lineId, countedQuantity);
    const line = this.lines.find(l => l.id === lineId);
    if (line) {
      this.countChange.emit({
        sessionId: '',
        productId: line.productId,
        unit: line.unit,
        countedQuantity,
      });
    }
  }

  onValueChange(lineId: string, value: number | null): void {
    this.countValueChange.emit({ lineId, value });
  }
}
