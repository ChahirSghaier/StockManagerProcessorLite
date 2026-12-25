import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, QueryList, ViewChildren } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { InvoiceLineRowComponent } from '../invoice-line-row/invoice-line-row.component';
import { InvoiceLineDraft } from '../../../../features/invoices/models/invoice.model';
import { ProductSummary } from '../../../../features/products/models/product.model';
import { SmpButtonComponent } from '../../smp-button.component';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';

@Component({
  selector: 'app-invoice-line-grid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, InvoiceLineRowComponent, SmpButtonComponent],
  template: `
    <div class="line-grid business-items sale-items" *ngIf="lines.length; else emptyCart">
      <div class="table-head business-head">
        <span>{{ 'invoices.sale_page.col_product' | translate }}</span>
        <span>{{ 'invoices.sale_page.col_qty' | translate }}</span>
        <span>{{ 'invoices.sale_page.col_unit' | translate }}</span>
        <span>{{ 'invoices.business_item.price_label_ttc' | translate }}</span>
        <span>{{ 'invoices.sale_page.col_action' | translate }}</span>
      </div>

      <app-invoice-line-row
        *ngFor="let line of lines; trackBy: trackByClientLineId; let i = index"
        [line]="line"
        [lineSubtotal]="lineSubtotals[i] ?? null"
        [index]="i"
        [locked]="locked"
        [active]="line.clientLineId === activeClientLineId"
        [suggestions]="lineSuggestions[i] || []"
        (changed)="onLineChanged(i)"
        (unitChanged)="onLineUnitChanged(i)"
        (designationChanged)="onLineDesignationChanged(i)"
        (search)="onLineSearch(i)"
        (linkProduct)="onLineLinkProduct(i, $event)"
        (increment)="onLineIncrement(i)"
        (decrement)="onLineDecrement(i)"
        (quantityEnter)="onLineQuantityEnter(i)"
        (priceEnter)="onLinePriceEnter(i)"
        (priceSubmit)="priceSubmit.emit()"
        (remove)="onLineRemove(i)"
        (focused)="lineFocused.emit($event)"
      />
    </div>

    <ng-template #emptyCart>
      <div class="empty-cart">
        <p>{{ 'invoices.sale_page.empty_cart' | translate }}</p>
        <button smpButton variant="secondary" type="button" *ngIf="emptyActionLabel" (click)="emptyAction.emit()">
          {{ emptyActionLabel }}
        </button>
      </div>
    </ng-template>

    <div class="line-footer">
      <span>{{ lines.length }} {{ 'invoices.sale_page.line_footer' | translate }}</span>
      <button type="button" (click)="addManualLine.emit()" [disabled]="locked || addManualLineDisabled">{{ 'invoices.sale_page.add_item' | translate }}</button>
    </div>
  `,
  styles: [`
    .line-grid { display: grid; gap: var(--smp-space-2); min-width: 0; max-width: 100%; padding-bottom: 4px; }
    .business-items { gap: var(--smp-space-2); overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: thin; }
    .business-head {
      display: grid;
      grid-template-columns: minmax(260px, 1.45fr) minmax(150px, .72fr) minmax(120px, .52fr) minmax(160px, .72fr) 40px;
      gap: 12px;
      align-items: center;
      color: var(--smp-muted);
      font-size: .73rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: .03em;
      padding: 0 16px;
    }
    :host-context(html[dir="rtl"]) .business-head { direction: rtl; }
    .line-footer {
      display: flex;
      justify-content: space-between;
      gap: var(--smp-space-3);
      align-items: center;
      border-radius: 20px;
      padding: 14px;
      border: 1px solid var(--smp-success);
      background: var(--smp-success-soft);
    }
    .line-footer span { color: var(--smp-success); font-weight: 700; }
    .line-footer button {
      border: 0;
      border-radius: var(--smp-radius-pill);
      padding: var(--smp-space-3) var(--smp-space-4);
      background: var(--smp-success);
      color: white;
      font-weight: 700;
      cursor: pointer;
    }
    .line-footer button:disabled { opacity: .5; cursor: not-allowed; }
    .empty-cart {
      display:grid;
      justify-items:center;
      gap:var(--smp-space-3);
      border: 1px dashed var(--smp-border-strong);
      border-radius: 18px;
      padding: 28px;
      text-align: center;
      background: var(--smp-surface-soft);
    }
    .empty-cart p{margin:0}
    @media (max-width: 980px) {
      .business-head { display: none; }
      .line-footer { display: grid; }
    }
  `]
})
export class InvoiceLineGridComponent {
  @Input() lines: InvoiceLineDraft[] = [];
  @Input() lineSubtotals: Array<number | MoneyDecimal | null> = [];
  @Input() lineSuggestions: Record<number, ProductSummary[]> = {};
  @Input() locked = false;
  @Input() activeClientLineId: string | null = null;
  @Input() addManualLineDisabled = false;
  @Input() emptyActionLabel = '';

  @Output() lineChanged = new EventEmitter<number>();
  @Output() lineUnitChanged = new EventEmitter<number>();
  @Output() lineDesignationChanged = new EventEmitter<number>();
  @Output() lineSearch = new EventEmitter<number>();
  @Output() lineLinkProduct = new EventEmitter<{ index: number; product: ProductSummary }>();
  @Output() lineIncrement = new EventEmitter<number>();
  @Output() lineDecrement = new EventEmitter<number>();
  @Output() lineQuantityEnter = new EventEmitter<number>();
  @Output() linePriceEnter = new EventEmitter<number>();
  @Output() lineRemove = new EventEmitter<number>();
  @Output() priceSubmit = new EventEmitter<void>();
  @Output() addManualLine = new EventEmitter<void>();
  @Output() emptyAction = new EventEmitter<void>();
  @Output() lineFocused = new EventEmitter<string>();

  @ViewChildren(InvoiceLineRowComponent) private readonly items?: QueryList<InvoiceLineRowComponent>;

  /** Keep row-local focus and editor state attached to the line, not its index. */
  readonly trackByClientLineId = (_index: number, line: InvoiceLineDraft): string | InvoiceLineDraft => line.clientLineId ?? line;

  focusLineQuantity(index: number): void {
    this.items?.toArray()[index]?.focusQuantity();
  }

  focusLinePrice(index: number): void {
    this.items?.toArray()[index]?.focusPrice();
  }

  onLineChanged(i: number): void { this.lineChanged.emit(i); }
  onLineUnitChanged(i: number): void { this.lineUnitChanged.emit(i); }
  onLineDesignationChanged(i: number): void { this.lineDesignationChanged.emit(i); }
  onLineSearch(i: number): void { this.lineSearch.emit(i); }
  onLineLinkProduct(i: number, product: ProductSummary): void { this.lineLinkProduct.emit({ index: i, product }); }
  onLineIncrement(i: number): void { this.lineIncrement.emit(i); }
  onLineDecrement(i: number): void { this.lineDecrement.emit(i); }
  onLineQuantityEnter(i: number): void { this.lineQuantityEnter.emit(i); }
  onLinePriceEnter(i: number): void { this.linePriceEnter.emit(i); }
  onLineRemove(i: number): void { this.lineRemove.emit(i); }
}
