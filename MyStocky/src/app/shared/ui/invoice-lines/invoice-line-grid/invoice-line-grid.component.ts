import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, QueryList, ViewChildren } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
  imports: [CommonModule, FormsModule, TranslatePipe, InvoiceLineRowComponent, SmpButtonComponent],
  template: `
    <div class="commercial-table-shell" [attr.aria-label]="'invoices.sale_page.workspace.table_aria' | translate">
      <!-- Filter strip for large invoices (6+ lines) -->
      <div class="line-filter-bar" *ngIf="lines.length >= 6">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input
          type="search"
          [(ngModel)]="filterQuery"
          [placeholder]="'invoices.sale_page.workspace.filter_lines_ph' | translate"
          [attr.aria-label]="'invoices.sale_page.workspace.filter_lines_ph' | translate"
        />
        <span class="filter-count tabular" *ngIf="filterQuery.trim()">
          {{ filteredEntries().length }} / {{ lines.length }}
        </span>
      </div>

      <div class="line-grid business-items sale-items" *ngIf="lines.length; else emptyCart">
        <div class="table-head business-head">
          <span>{{ 'invoices.sale_page.col_product' | translate }}</span>
          <span>{{ 'invoices.sale_page.col_qty' | translate }}</span>
          <span>{{ 'invoices.sale_page.col_unit' | translate }}</span>
          <span class="head-num">{{ 'invoices.sale_page.workspace.col_unit_price' | translate }}</span>
          <span class="head-num">{{ 'invoices.sale_page.workspace.col_line_total' | translate }}</span>
          <span class="head-num">{{ 'invoices.sale_page.workspace.col_actions' | translate }}</span>
        </div>

        <div class="line-rows-scroll" [class.scrollable]="lines.length > 8">
          <app-invoice-line-row
            *ngFor="let entry of filteredEntries(); trackBy: trackByEntry"
            [line]="entry.line"
            [lineSubtotal]="lineSubtotals[entry.index] ?? null"
            [index]="entry.index"
            [locked]="locked"
            [active]="entry.line.clientLineId === activeClientLineId"
            [suggestions]="lineSuggestions[entry.index] || []"
            (changed)="onLineChanged(entry.index)"
            (unitChanged)="onLineUnitChanged(entry.index)"
            (designationChanged)="onLineDesignationChanged(entry.index)"
            (search)="onLineSearch(entry.index)"
            (linkProduct)="onLineLinkProduct(entry.index, $event)"
            (increment)="onLineIncrement(entry.index)"
            (decrement)="onLineDecrement(entry.index)"
            (quantityEnter)="onLineQuantityEnter(entry.index)"
            (priceEnter)="onLinePriceEnter(entry.index)"
            (priceSubmit)="priceSubmit.emit()"
            (remove)="onLineRemove(entry.index)"
            (duplicate)="onLineDuplicate(entry.index)"
            (focused)="lineFocused.emit($event)"
            (fieldFocused)="lineFieldFocused.emit($event)"
          />

          <div class="filter-empty" *ngIf="filterQuery.trim() && filteredEntries().length === 0">
            {{ 'invoices.sale_page.workspace.filter_lines_empty' | translate }}
          </div>
        </div>
      </div>

      <ng-template #emptyCart>
        <div class="empty-cart">
          <div class="empty-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/>
              <line x1="3" y1="6" x2="21" y2="6"/>
              <path d="M16 10a4 4 0 0 1-8 0"/>
            </svg>
          </div>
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
    .line-filter-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-bottom: 1px solid var(--smp-border-soft);
      background: var(--smp-surface-soft);
      color: var(--smp-muted);
    }
    .line-filter-bar input {
      flex: 1;
      min-width: 0;
      height: 30px;
      border: 0;
      background: transparent;
      color: var(--smp-text);
      font: inherit;
      font-size: .8rem;
      outline: none;
    }
    .filter-count {
      font-size: .72rem;
      font-weight: 700;
      color: var(--smp-muted);
    }
    .line-grid { display: grid; gap: 0; min-width: 0; max-width: 100%; }
    .business-items { overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: thin; }
    .line-rows-scroll.scrollable {
      max-height: 520px;
      overflow-y: auto;
      scrollbar-width: thin;
    }
    .business-head {
      display: grid;
      grid-template-columns: minmax(180px, 1fr) 110px 104px 112px 92px 92px;
      gap: 8px;
      align-items: center;
      color: var(--smp-muted);
      font-size: .68rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: .04em;
      padding: 7px 10px;
      background: var(--smp-surface-soft);
      border-bottom: 1px solid var(--smp-border-strong);
      position: sticky;
      top: 0;
      z-index: 2;
    }
    .head-num { text-align: end; }
    :host-context(html[dir="rtl"]) .business-head { direction: rtl; }
    .filter-empty {
      padding: 20px 14px;
      text-align: center;
      color: var(--smp-muted);
      font-size: .82rem;
    }
    .line-footer {
      display: flex;
      justify-content: space-between;
      gap: var(--smp-space-3);
      align-items: center;
      padding: 8px 12px;
      border-top: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
    }
    .line-footer span { color: var(--smp-muted); font-size: .78rem; font-weight: 600; }
    .tabular { font-variant-numeric: tabular-nums; }
    .empty-cart {
      display: grid;
      justify-items: center;
      gap: 10px;
      padding: 40px 20px;
      text-align: center;
      background: var(--smp-surface);
      color: var(--smp-muted);
      font-size: .86rem;
    }
    .empty-icon {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      display: grid;
      place-items: center;
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      color: var(--smp-muted);
    }
    .empty-cart p { margin: 0; max-width: 340px; line-height: 1.45; }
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

  filterQuery = '';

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
  @Output() lineDuplicate = new EventEmitter<number>();
  @Output() priceSubmit = new EventEmitter<void>();
  @Output() addManualLine = new EventEmitter<void>();
  @Output() emptyAction = new EventEmitter<void>();
  @Output() lineFocused = new EventEmitter<string>();
  @Output() lineFieldFocused = new EventEmitter<{ clientLineId: string; field: 'quantity' | 'price' }>();

  @ViewChildren(InvoiceLineRowComponent) private readonly items?: QueryList<InvoiceLineRowComponent>;

  /** Keep row-local focus and editor state attached to the line, not its index. */
  readonly trackByEntry = (_i: number, entry: { index: number; line: InvoiceLineDraft }): string | InvoiceLineDraft =>
    entry.line.clientLineId ?? entry.line;

  filteredEntries(): Array<{ index: number; line: InvoiceLineDraft }> {
    const query = this.filterQuery.trim().toLowerCase();
    const entries = this.lines.map((line, index) => ({ index, line }));
    if (!query) return entries;
    return entries.filter(({ line }) =>
      (line.designation || '').toLowerCase().includes(query)
      || (line.productId || '').toLowerCase().includes(query)
      || (line.locationCode || '').toLowerCase().includes(query)
      || (line.unit || '').toLowerCase().includes(query),
    );
  }

  focusLineQuantity(index: number): void {
    const target = this.items?.find((item) => item.index === index);
    target?.focusQuantity();
  }

  focusLinePrice(index: number): void {
    const target = this.items?.find((item) => item.index === index);
    target?.focusPrice();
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
  onLineDuplicate(i: number): void { this.lineDuplicate.emit(i); }
}
