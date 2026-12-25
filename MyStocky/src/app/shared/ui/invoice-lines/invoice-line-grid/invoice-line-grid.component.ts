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
    <div class="commercial-table-shell" [attr.aria-label]="'invoices.sale_page.workspace.table_aria' | translate">
      <div class="line-grid business-items sale-items" *ngIf="lines.length; else emptyCart">
        <div class="table-head business-head">
          <span>{{ 'invoices.sale_page.col_product' | translate }}</span>
          <span>{{ 'invoices.sale_page.col_qty' | translate }}</span>
          <span>{{ 'invoices.sale_page.col_unit' | translate }}</span>
          <span class="head-num">{{ 'invoices.sale_page.workspace.col_unit_price' | translate }}</span>
          <span class="head-num">{{ 'invoices.sale_page.workspace.col_line_total' | translate }}</span>
          <span aria-hidden="true"></span>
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
          <button smpButton variant="secondary" size="sm" type="button" *ngIf="emptyActionLabel" (click)="emptyAction.emit()">
            {{ emptyActionLabel }}
          </button>
        </div>
      </ng-template>

      <div class="line-footer">
        <span class="tabular">{{ lines.length }} {{ 'invoices.sale_page.line_footer' | translate }}</span>
        <button smpButton variant="secondary" size="sm" type="button" (click)="addManualLine.emit()" [disabled]="locked || addManualLineDisabled">
          + {{ 'invoices.sale_page.add_item' | translate }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .commercial-table-shell {
      display: grid;
      min-width: 0;
      border-top: 1px solid var(--smp-border);
      background: var(--smp-surface);
    }
    .line-grid { display: grid; gap: 0; min-width: 0; max-width: 100%; }
    .business-items { overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: thin; }
    .business-head {
      display: grid;
      grid-template-columns: minmax(220px, 1.55fr) minmax(134px, .68fr) minmax(112px, .54fr) minmax(118px, .56fr) minmax(98px, .46fr) 36px;
      gap: 10px;
      align-items: center;
      color: var(--smp-muted);
      font-size: .7rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: .04em;
      padding: 9px 12px;
      background: var(--smp-surface-soft);
      border-bottom: 1px solid var(--smp-border-strong);
    }
    .head-num { text-align: end; }
    :host-context(html[dir="rtl"]) .business-head { direction: rtl; }
    .line-footer {
      display: flex;
      justify-content: space-between;
      gap: var(--smp-space-3);
      align-items: center;
      padding: 9px 12px;
      border-top: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
    }
    .line-footer span { color: var(--smp-muted); font-size: .78rem; font-weight: 600; }
    .tabular { font-variant-numeric: tabular-nums; }
    .empty-cart {
      display: grid;
      justify-items: center;
      gap: var(--smp-space-3);
      padding: 32px 20px;
      text-align: center;
      background: var(--smp-surface);
      color: var(--smp-muted);
      font-size: .86rem;
    }
    .empty-cart p { margin: 0; }
    @media (max-width: 1180px) {
      .business-head { display: none; }
    }
    @media (max-width: 640px) {
      .line-footer { flex-wrap: wrap; }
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
