import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, ViewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-quantity-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="qty-stepper" [class.compact]="compact">
      <button
        class="qty-btn"
        type="button"
        (click)="onDecrement()"
        [disabled]="disabled"
        [attr.aria-label]="decrementLabel"
      >
        <svg [attr.width]="compact ? 12 : 16" [attr.height]="compact ? 12 : 16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
          <line x1="3" y1="8" x2="13" y2="8" />
        </svg>
      </button>
      <input
        #qtyInput
        type="number"
        [ngModel]="value"
        (ngModelChange)="onValueChange($event)"
        (keydown.enter)="onEnter()"
        (keydown.arrowup)="onIncrement()"
        (keydown.arrowdown)="onDecrement()"
        [min]="min"
        [step]="step"
        [disabled]="disabled"
        class="qty-input"
        [attr.aria-label]="quantityLabel"
      />
      <button
        class="qty-btn"
        type="button"
        (click)="onIncrement()"
        [disabled]="disabled"
        [attr.aria-label]="incrementLabel"
      >
        <svg [attr.width]="compact ? 12 : 16" [attr.height]="compact ? 12 : 16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
          <line x1="3" y1="8" x2="13" y2="8" />
          <line x1="8" y1="3" x2="8" y2="13" />
        </svg>
      </button>
    </div>
  `,
  styles: [`
    .qty-stepper {
      display: grid;
      grid-template-columns: 44px minmax(70px, 1fr) 44px;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .qty-btn {
      width: 44px;
      height: 44px;
      border: 1px solid var(--smp-border);
      border-radius: 12px;
      background: var(--smp-surface);
      color: var(--smp-text);
      cursor: pointer;
      display: grid;
      place-items: center;
      transition: background 0.15s, border-color 0.15s;
      min-width: 44px;
      min-height: 44px;
      padding: 0;
    }
    .qty-btn:hover:not(:disabled) {
      background: var(--smp-surface-soft);
      border-color: var(--smp-primary);
      color: var(--smp-primary);
    }
    .qty-btn:active:not(:disabled) {
      transform: scale(0.95);
    }
    .qty-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .qty-input {
      text-align: center;
      min-width: 0;
      height: 44px;
      padding: 6px 8px;
      font-weight: 700;
      font-size: 0.95rem;
      border: 1px solid var(--smp-border);
      border-radius: 12px;
      background: var(--smp-surface);
      color: var(--smp-text);
      outline: none;
      transition: border-color 0.15s;
    }
    .qty-input:focus {
      border-color: var(--smp-primary);
      box-shadow: 0 0 0 2px var(--smp-primary-soft);
    }
    .qty-input::-webkit-outer-spin-button,
    .qty-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
    .qty-input[type=number] { -moz-appearance: textfield; }

    /* Compact B2B commercial row mode: 34px height, 56–64px numeric field */
    .qty-stepper.compact {
      grid-template-columns: 26px minmax(52px, 1fr) 26px;
      gap: 2px;
    }
    .qty-stepper.compact .qty-btn {
      width: 26px;
      height: 34px;
      min-width: 26px;
      min-height: 34px;
      border-radius: 7px;
      color: var(--smp-muted);
    }
    .qty-stepper.compact .qty-input {
      height: 34px;
      padding: 0 4px;
      border-radius: 7px;
      font-size: 0.84rem;
      font-variant-numeric: tabular-nums;
    }
    :host-context(html[dir="rtl"]) .qty-stepper { direction: rtl; }
  `]
})
export class QuantityEditorComponent {
  @Input() value: number = 0;
  @Input() min: number = 0;
  @Input() step: number = 1;
  @Input() disabled: boolean = false;
  @Input() compact: boolean = false;
  @Input() quantityLabel = 'Quantity';
  @Input() incrementLabel = 'Increment';
  @Input() decrementLabel = 'Decrement';

  @Output() valueChange = new EventEmitter<number>();
  @Output() increment = new EventEmitter<void>();
  @Output() decrement = new EventEmitter<void>();
  @Output() enter = new EventEmitter<void>();

  @ViewChild('qtyInput') private readonly qtyInput?: ElementRef<HTMLInputElement>;

  onValueChange(newValue: number): void {
    if (newValue >= this.min || isNaN(newValue)) {
      this.valueChange.emit(newValue);
    }
  }

  onIncrement(): void {
    if (!this.disabled) {
      this.increment.emit();
    }
  }

  onDecrement(): void {
    if (!this.disabled) {
      this.decrement.emit();
    }
  }

  onEnter(): void {
    if (!this.disabled) {
      this.enter.emit();
    }
  }

  focusInput(): void {
    this.qtyInput?.nativeElement.focus();
  }
}
