import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { InvoiceBusinessItemComponent } from '../../../../features/invoices/components/invoice-business-item.component';
import { InvoiceLineDraft } from '../../../../features/invoices/models/invoice.model';
import { ProductSummary } from '../../../../features/products/models/product.model';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';

@Component({
  selector: 'app-invoice-line-row',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InvoiceBusinessItemComponent],
  template: `
    <app-invoice-business-item
      [line]="line"
      [lineSubtotal]="lineSubtotal"
      [index]="index"
      mode="sale"
      [locked]="locked"
      [active]="active"
      [suggestions]="suggestions"
      [sku]="sku"
      (changed)="changed.emit()"
      (unitChanged)="unitChanged.emit()"
      (designationChanged)="designationChanged.emit()"
      (search)="search.emit()"
      (linkProduct)="linkProduct.emit($event)"
      (increment)="increment.emit()"
      (decrement)="decrement.emit()"
      (quantityEnter)="quantityEnter.emit()"
      (priceEnter)="priceEnter.emit()"
      (priceSubmit)="priceSubmit.emit()"
      (remove)="remove.emit()"
      (duplicate)="duplicate.emit()"
      (focused)="focused.emit($event)"
      (fieldFocused)="fieldFocused.emit($event)"
    />
  `,
})
export class InvoiceLineRowComponent {
  @Input({ required: true }) line!: InvoiceLineDraft;
  @Input() lineSubtotal: number | MoneyDecimal | null = null;
  @Input() index = 0;
  @Input() locked = false;
  @Input() active = false;
  @Input() suggestions: ProductSummary[] = [];
  @Input() sku?: string;

  @Output() changed = new EventEmitter<void>();
  @Output() unitChanged = new EventEmitter<void>();
  @Output() designationChanged = new EventEmitter<void>();
  @Output() search = new EventEmitter<void>();
  @Output() linkProduct = new EventEmitter<ProductSummary>();
  @Output() increment = new EventEmitter<void>();
  @Output() decrement = new EventEmitter<void>();
  @Output() quantityEnter = new EventEmitter<void>();
  @Output() priceEnter = new EventEmitter<void>();
  @Output() priceSubmit = new EventEmitter<void>();
  @Output() remove = new EventEmitter<void>();
  @Output() duplicate = new EventEmitter<void>();
  @Output() focused = new EventEmitter<string>();
  @Output() fieldFocused = new EventEmitter<{ clientLineId: string; field: 'quantity' | 'price' }>();

  @ViewChild(InvoiceBusinessItemComponent) private readonly item?: InvoiceBusinessItemComponent;

  focusQuantity(): void {
    this.item?.focusQuantity();
  }

  focusPrice(): void {
    this.item?.focusPrice();
  }
}
