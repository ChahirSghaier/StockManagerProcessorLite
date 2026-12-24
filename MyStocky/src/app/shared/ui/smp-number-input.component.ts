import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { unitIcon, unitLabel } from '../../features/products/models/product.model';

export function resolveStep(unit?: string): number {
  if (!unit) return 0.001;
  const u = unit.toLowerCase();
  if (u === 'piece' || u === 'pieces' || u === 'unite' || u === 'unites' || u === 'carton' || u === 'cartons') return 1;
  if (u === 'g' || u === 'gramme' || u === 'grammes') return 1;
  if (u === 'ml' || u === 'millilitre' || u === 'millilitres') return 1;
  if (u === 'kg' || u === 'kilogramme' || u === 'kilogrammes') return 0.1;
  if (u === 'l' || u === 'litre' || u === 'litres') return 0.1;
  return 0.001;
}

export function clampNumber(value: number, min?: number, max?: number): number {
  let v = value;
  if (min !== undefined && v < min) v = min;
  if (max !== undefined && v > max) v = max;
  return v;
}

export function roundToStep(value: number, step: number): number {
  const factor = 1 / step;
  return Math.round(value * factor) / factor;
}

@Component({
  selector: 'app-smp-number-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  template: `
    <label class="smp-num-wrap" [class.has-unit]="!!unit">
      <span class="smp-num-label" *ngIf="label">{{ label }}</span>
      <div class="smp-num-control">
        <button
          type="button"
          class="smp-num-btn"
          (click)="stepDown()"
          [disabled]="disabled || (min !== null && modelValue() <= min)"
          aria-label="Decrease"
        >−</button>
        <input
          type="number"
          [ngModel]="modelValue()"
          (ngModelChange)="onInput($event)"
          [step]="effectiveStep"
          [min]="min"
          [max]="max"
          [disabled]="disabled"
          [placeholder]="placeholder"
          class="smp-num-input"
        />
        <button
          type="button"
          class="smp-num-btn"
          (click)="stepUp()"
          [disabled]="disabled || (max !== null && modelValue() >= max)"
          aria-label="Increase"
        >+</button>
      </div>
      <span class="smp-num-unit" *ngIf="unit">
        <img [src]="unitIcon(unit)" class="unit-icon-sm" alt="" />
        {{ unitLabel(unit) }}
      </span>
    </label>
  `,
  styles: [
    `
      .smp-num-wrap { display: flex; flex-direction: column; gap: 4px; }
      .smp-num-label { font-size: .82rem; font-weight: 700; color: var(--smp-muted); }
      .smp-num-control { display: flex; align-items: center; gap: 0; border: 1px solid var(--smp-border); border-radius: 12px; overflow: hidden; background: var(--smp-surface); }
      .smp-num-control:focus-within { border-color: var(--smp-primary); box-shadow: 0 0 0 2px var(--smp-primary-soft); }
      .smp-num-btn { display: grid; place-items: center; width: 36px; min-height: 38px; border: none; background: var(--smp-surface-soft); color: var(--smp-text); font-size: 1.2rem; font-weight: 700; cursor: pointer; transition: background .15s; flex: 0 0 auto; }
      .smp-num-btn:hover:not(:disabled) { background: var(--smp-primary-soft); color: var(--smp-primary); }
      .smp-num-btn:disabled { opacity: .4; cursor: not-allowed; }
      .smp-num-input { flex: 1; min-width: 0; border: none; padding: 8px 6px; text-align: center; font-size: 1rem; font-weight: 700; background: transparent; color: var(--smp-text); outline: none; -moz-appearance: textfield; }
      .smp-num-input::-webkit-inner-spin-button, .smp-num-input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
      .smp-num-unit { display: inline-flex; align-items: center; gap: 4px; font-size: .78rem; font-weight: 700; color: var(--smp-muted); padding: 0 2px; }
      .unit-icon-sm { width: 18px; height: 18px; object-fit: contain; }
    `,
  ],
})
export class SmpNumberInputComponent {
  @Input({ required: true }) value!: number;
  @Input() label = '';
  @Input() unit?: string;
  @Input() step?: number;
  @Input() min: number | null = null;
  @Input() max: number | null = null;
  @Input() disabled = false;
  @Input() placeholder = '0';

  @Output() valueChange = new EventEmitter<number>();

  readonly unitIcon = unitIcon;
  readonly unitLabel = unitLabel;

  private readonly internal = signal(0);
  readonly modelValue = computed(() => this.internal());

  get effectiveStep(): number {
    return this.step ?? resolveStep(this.unit);
  }

  onInput(raw: number | string): void {
    const num = typeof raw === 'string' ? parseFloat(raw) : raw;
    if (isNaN(num)) return;
    const clamped = clampNumber(num, this.min ?? undefined, this.max ?? undefined);
    const rounded = roundToStep(clamped, this.effectiveStep);
    this.internal.set(rounded);
    this.valueChange.emit(rounded);
  }

  stepUp(): void {
    const next = clampNumber(this.internal() + this.effectiveStep, this.min ?? undefined, this.max ?? undefined);
    const rounded = roundToStep(next, this.effectiveStep);
    this.internal.set(rounded);
    this.valueChange.emit(rounded);
  }

  stepDown(): void {
    const next = clampNumber(this.internal() - this.effectiveStep, this.min ?? undefined, this.max ?? undefined);
    const rounded = roundToStep(next, this.effectiveStep);
    this.internal.set(rounded);
    this.valueChange.emit(rounded);
  }
}
