import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, ViewChild, ElementRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CurrencyService } from '../../../../core/services/currency.service';
import { MoneyAmount } from '../../../../core/models/money.model';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';
import { getCurrency } from '../../../../core/config/geo-currency.registry';

@Component({
  selector: 'app-price-cell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="price-cell" [class.compact]="compact">
      <label class="price-label" *ngIf="!editable; else editMode">
        <span>{{ exactValue ? currencySvc.format(exactValue) : value == null ? emptyLabel : formattedValue }}</span>
      </label>
      <ng-template #editMode>
        <div class="price-input-wrapper">
          <input
            *ngIf="exactValue; else legacyInput"
            type="text"
            inputmode="decimal"
            [(ngModel)]="exactInput"
            (keydown.enter)="onEnter()"
            (blur)="onBlur()"
            [disabled]="disabled"
            class="price-input"
            [attr.aria-label]="ariaLabel"
            [attr.aria-invalid]="invalid ? 'true' : null"
            [attr.aria-describedby]="describedBy || null"
          />
          <ng-template #legacyInput>
          <input
            #priceInput
            type="number"
            [ngModel]="value"
            (ngModelChange)="onValueChange($event)"
            (keydown.enter)="onEnter()"
            (blur)="onBlur()"
            [min]="0"
            [step]="0.001"
            [disabled]="disabled"
            class="price-input"
            [attr.aria-label]="ariaLabel"
            [attr.aria-invalid]="invalid ? 'true' : null"
            [attr.aria-describedby]="describedBy || null"
          />
          </ng-template>
          <span class="currency-suffix">{{ exactValue ? exactCurrencyLabel : currencySvc.symbol() }}</span>
        </div>
      </ng-template>
    </div>
  `,
  styles: [`
    .price-cell { min-width: 0; }
    .price-label {
      display: block;
      font-weight: 700;
      font-size: 0.95rem;
      color: var(--smp-text);
      padding: 6px 4px;
    }
    .price-input-wrapper {
      display: flex;
      align-items: center;
      border: 1px solid var(--smp-border);
      border-radius: 12px;
      background: var(--smp-surface);
      overflow: hidden;
      transition: border-color 0.15s;
      min-height: 44px;
    }
    .price-input-wrapper:focus-within {
      border-color: var(--smp-primary);
      box-shadow: 0 0 0 2px var(--smp-primary-soft);
    }
    .price-input {
      flex: 1;
      border: none;
      outline: none;
      padding: 8px 10px;
      font-weight: 700;
      font-size: 0.95rem;
      background: transparent;
      color: var(--smp-text);
      min-width: 0;
      height: 44px;
    }
    .price-input::-webkit-outer-spin-button,
    .price-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
    .price-input[type=number] { -moz-appearance: textfield; }
    .currency-suffix {
      padding: 0 10px;
      font-weight: 700;
      color: var(--smp-muted);
      font-size: 0.85rem;
      white-space: nowrap;
    }

    /* Compact B2B commercial row mode: 34px height, right-aligned tabular */
    .price-cell.compact .price-label {
      font-size: 0.84rem;
      padding: 4px 2px;
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
    .price-cell.compact .price-input-wrapper {
      min-height: 34px;
      height: 34px;
      border-radius: 7px;
    }
    .price-cell.compact .price-input {
      height: 34px;
      padding: 0 6px;
      font-size: 0.84rem;
      font-weight: 700;
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
    .price-cell.compact .currency-suffix {
      padding: 0 7px 0 2px;
      font-size: 0.7rem;
      font-weight: 700;
    }
    :host-context(html[dir="rtl"]) .price-cell.compact .currency-suffix {
      padding: 0 2px 0 7px;
    }
    :host-context(html[dir="rtl"]) .price-input-wrapper { flex-direction: row-reverse; }
  `]
})
export class PriceCellComponent {
  readonly currencySvc = inject(CurrencyService);

  @Input() value: number | null = null;
  private currentExactValue: MoneyAmount | null = null;
  exactInput = '';
  @Input()
  set exactValue(value: MoneyAmount | null | undefined) {
    this.currentExactValue = value ?? null;
    this.exactInput = value?.value?.toString() ?? '';
  }
  get exactValue(): MoneyAmount | null { return this.currentExactValue; }
  get exactCurrencyLabel(): string {
    const code = this.exactValue?.currency;
    return getCurrency(code)?.symbol ?? code ?? '';
  }
  @Input() editable: boolean = false;
  @Input() disabled: boolean = false;
  @Input() compact: boolean = false;
  @Input() ariaLabel = 'Price';
  @Input() emptyLabel = '—';
  @Input() invalid = false;
  @Input() describedBy = '';

  @Output() valueChange = new EventEmitter<number>();
  @Output() exactValueChange = new EventEmitter<string>();
  @Output() enter = new EventEmitter<void>();
  @Output() blur = new EventEmitter<void>();

  @ViewChild('priceInput') private readonly priceInput?: ElementRef<HTMLInputElement>;

  get formattedValue(): string {
    return this.currencySvc.format(this.value);
  }

  onValueChange(newValue: number): void {
    this.valueChange.emit(newValue);
  }

  onEnter(): void {
    if (!this.disabled) {
      this.commitExactValue();
      this.enter.emit();
    }
  }

  onBlur(): void {
    this.commitExactValue();
    this.blur.emit();
  }

  private commitExactValue(): void {
    if (!this.exactValue) return;
    const raw = this.exactInput.trim();
    const normalized = raw.includes(',') && !raw.includes('.') ? raw.replace(',', '.') : raw;
    try {
      MoneyDecimal.fromString(normalized);
      this.exactValueChange.emit(normalized);
    } catch {
      this.exactInput = this.exactValue.value?.toString() ?? '';
    }
  }

  focusInput(): void {
    this.priceInput?.nativeElement.focus();
    this.priceInput?.nativeElement.select();
  }
}
