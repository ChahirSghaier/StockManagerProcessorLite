import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SmpButtonComponent } from './smp-button.component';

export type NumericPadMode = 'MONEY' | 'QUANTITY';

@Component({
  selector: 'app-numeric-pad',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, SmpButtonComponent],
  template: `
    <section class="numeric-pad" [class.money]="mode === 'MONEY'" [class.quantity]="mode === 'QUANTITY'"
      role="group" [attr.aria-label]="'shared.numeric_pad_aria' | translate">
      <header class="pad-header">
        <div class="pad-context" *ngIf="contextLabel || contextDescription">
          <strong *ngIf="contextLabel">{{ contextLabel }}</strong>
          <span *ngIf="contextDescription" dir="auto">{{ contextDescription }}</span>
        </div>
        <div class="pad-reading" [class.has-error]="error || limitReached || precisionExceeded">
          <strong dir="ltr" aria-live="polite" aria-atomic="true">{{ renderedValue() }}</strong>
          <span *ngIf="unit" dir="auto">{{ unit }}</span>
        </div>
      </header>

      <p class="pad-limit" *ngIf="max !== null">
        <span>{{ maxLabel || ('shared.numeric_pad_available' | translate) }}</span>
        <bdi dir="ltr">{{ max }}<ng-container *ngIf="unit"> {{ unit }}</ng-container></bdi>
      </p>

      <div class="pad-keys" role="group" [attr.aria-label]="'shared.numeric_pad_keys' | translate">
        <button *ngFor="let digit of digits; trackBy: trackByIndex" type="button" class="pad-key"
          [disabled]="disabled" (click)="appendDigit(digit)">{{ digit }}</button>
        <button type="button" class="pad-key pad-utility" [disabled]="disabled"
          [attr.aria-label]="'shared.numeric_pad_backspace' | translate"
          [attr.title]="'shared.numeric_pad_backspace' | translate" (click)="removeLastDigit()">⌫</button>
        <button type="button" class="pad-key" [disabled]="disabled" (click)="appendDigit('0')">0</button>
        <button *ngIf="canUseDecimals(); else integerSpacer" type="button" class="pad-key pad-utility"
          [disabled]="disabled" [attr.aria-label]="'shared.numeric_pad_decimal' | translate"
          [attr.title]="'shared.numeric_pad_decimal' | translate" (click)="appendDecimal()">{{ decimalSeparator }}</button>
        <ng-template #integerSpacer><span class="pad-spacer" aria-hidden="true"></span></ng-template>
      </div>

      <div class="pad-footer">
        <p class="pad-error" *ngIf="error" role="alert" aria-live="polite">{{ error }}</p>
        <p class="pad-error" *ngIf="limitReached" role="alert" aria-live="polite">
          {{ 'shared.numeric_pad_limit_error' | translate: { max: max } }}
        </p>
        <p class="pad-error" *ngIf="precisionExceeded" role="alert" aria-live="polite">
          {{ 'shared.numeric_pad_precision_error' | translate: { digits: maxFractionDigits } }}
        </p>
        <button smpButton variant="secondary" type="button" class="pad-clear" [disabled]="disabled"
          (click)="clearValue()">{{ 'shared.numeric_pad_clear' | translate }}</button>
      </div>
    </section>
  `,
  styles: [
    `
      .numeric-pad { display:grid; gap:var(--smp-space-3); min-width:0; }
      .pad-header { display:grid; gap:var(--smp-space-2); min-width:0; }
      .pad-context { display:grid; gap:4px; min-width:0; }
      .pad-context strong { color:var(--smp-text); font-size:var(--smp-text-sm); font-weight:700; }
      .pad-context span { color:var(--smp-muted); font-size:var(--smp-text-sm); line-height:1.45; unicode-bidi:plaintext; }
      .pad-reading { display:flex; align-items:baseline; justify-content:flex-end; gap:var(--smp-space-2); min-width:0; border:1px solid var(--smp-border); border-radius:var(--smp-radius-sm); background:var(--smp-surface); padding:var(--smp-space-3) var(--smp-space-4); direction:ltr; }
      .pad-reading strong { min-width:0; overflow-wrap:anywhere; color:var(--smp-text); font-size:var(--smp-text-2xl); font-variant-numeric:tabular-nums; font-weight:900; }
      .money .pad-reading strong { color:var(--smp-success); }
      .quantity .pad-reading strong { color:var(--smp-primary); }
      .pad-reading span { color:var(--smp-muted); font-size:var(--smp-text-sm); font-weight:800; }
      .pad-reading.has-error { border-color:var(--smp-danger); }
      .pad-limit { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 12px; margin:0; color:var(--smp-muted); font-size:var(--smp-text-sm); }
      .pad-limit bdi { color:var(--smp-text); font-weight:800; }
      .pad-keys { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--smp-space-2); direction:ltr; }
      .pad-key { min-width:0; min-height:48px; border:1px solid var(--smp-border); border-radius:var(--smp-radius-sm); background:var(--smp-surface); color:var(--smp-text); padding:var(--smp-space-2); font:inherit; font-size:1.1rem; font-variant-numeric:tabular-nums; font-weight:700; cursor:pointer; transition:border-color 140ms ease,box-shadow 140ms ease,background 140ms ease; }
      .pad-key:hover:not(:disabled) { border-color:var(--smp-primary); background:var(--smp-surface-soft); box-shadow:var(--smp-shadow-soft); }
      .pad-key:focus-visible { outline:3px solid var(--smp-primary-soft); outline-offset:2px; }
      .pad-key:disabled { cursor:not-allowed; opacity:.55; }
      .pad-utility { background:var(--smp-primary-soft); color:var(--smp-primary); }
      .pad-spacer { min-height:48px; }
      .pad-footer { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:var(--smp-space-2); min-width:0; }
      .pad-error { flex:1 1 180px; margin:0; color:var(--smp-danger); font-size:var(--smp-text-sm); font-weight:700; }
      .pad-clear { min-height:40px; }
      @media (max-width:360px) { .pad-key { min-height:44px; } .pad-reading { padding:var(--smp-space-2); } .pad-reading strong { font-size:var(--smp-text-xl); } }
    `,
  ],
})
export class NumericPadComponent implements OnChanges {
  readonly trackByIndex = (i: number) => i;
  readonly digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  @Input() mode: NumericPadMode = 'QUANTITY';
  @Input() contextLabel = '';
  @Input() contextDescription = '';
  @Input() value = 0;
  @Input() displayValue = '';
  @Input() unit = '';
  @Input() max: number | null = null;
  @Input() maxLabel = '';
  @Input() maxFractionDigits = 3;
  @Input() locale = 'fr-TN-u-nu-latn';
  @Input() error: string | null = null;
  @Input() disabled = false;

  @Output() valueChange = new EventEmitter<number>();

  private rawValue = '0';
  private lastEmittedValue: number | null = null;
  private replaceOnNextDigit = true;
  private editing = false;
  limitReached = false;
  precisionExceeded = false;

  get decimalSeparator(): string {
    if (/^ar(?:-|$)/i.test(this.locale) && !this.locale.toLowerCase().includes('nu-latn')) return '٫';
    try {
      return new Intl.NumberFormat(this.locale).formatToParts(1.1).find((part) => part.type === 'decimal')?.value ?? '.';
    } catch {
      return '.';
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['value']) {
      const next = Number(this.value);
      if (Number.isFinite(next) && next !== this.lastEmittedValue) {
        this.rawValue = this.toRawValue(next);
        this.replaceOnNextDigit = true;
        this.editing = false;
        this.limitReached = false;
        this.precisionExceeded = false;
      }
    }
    if (changes['maxFractionDigits'] && this.maxFractionDigits < 0) {
      this.maxFractionDigits = 0;
    }
  }

  canUseDecimals(): boolean {
    return this.maxFractionDigits > 0;
  }

  renderedValue(): string {
    if (this.mode === 'MONEY' && !this.editing && this.displayValue) return this.displayValue;
    return (this.rawValue || '0').replace('.', this.decimalSeparator);
  }

  appendDigit(digit: string): void {
    if (this.disabled || !/^\d$/.test(digit)) return;
    const current = this.replaceOnNextDigit ? '' : this.rawValue;
    let candidate = current ? `${current}${digit}` : digit;
    if (!candidate.includes('.')) candidate = candidate.replace(/^0+(?=\d)/, '');
    if (this.acceptCandidate(candidate)) this.replaceOnNextDigit = false;
  }

  appendDecimal(): void {
    if (this.disabled) return;
    if (!this.canUseDecimals()) {
      this.precisionExceeded = true;
      return;
    }
    const current = this.replaceOnNextDigit ? '' : this.rawValue;
    if (current.includes('.')) return;
    if (this.acceptCandidate(`${current || '0'}.`)) this.replaceOnNextDigit = false;
  }

  removeLastDigit(): void {
    if (this.disabled) return;
    const candidate = this.rawValue.slice(0, -1);
    if (!candidate) {
      this.rawValue = '';
      this.editing = true;
      this.emitValue(0);
      this.replaceOnNextDigit = false;
      this.clearInputErrors();
      return;
    }
    if (this.acceptCandidate(candidate)) this.replaceOnNextDigit = false;
  }

  clearValue(): void {
    if (this.disabled) return;
    this.rawValue = '';
    this.editing = true;
    this.emitValue(0);
    this.replaceOnNextDigit = false;
    this.clearInputErrors();
  }

  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (this.disabled) return;
    const digit = this.normalizeDigit(event.key);
    if (digit !== null) {
      event.preventDefault();
      this.appendDigit(digit);
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      this.removeLastDigit();
      return;
    }
    if (event.key === 'Delete') {
      event.preventDefault();
      this.clearValue();
      return;
    }
    if (event.key === '.' || event.key === ',' || event.key === this.decimalSeparator) {
      event.preventDefault();
      this.appendDecimal();
    }
  }

  private acceptCandidate(candidate: string): boolean {
    if (!/^\d+(?:\.\d*)?$/.test(candidate)) return false;
    const fractionDigits = candidate.split('.')[1]?.length ?? 0;
    if (fractionDigits > this.maxFractionDigits) {
      this.precisionExceeded = true;
      this.limitReached = false;
      return false;
    }
    const parsed = Number(candidate);
    if (!Number.isFinite(parsed)) return false;
    if (this.max !== null && parsed > this.max) {
      this.limitReached = true;
      this.precisionExceeded = false;
      return false;
    }
    this.rawValue = candidate;
    this.editing = true;
    this.clearInputErrors();
    this.emitValue(parsed);
    return true;
  }

  private emitValue(value: number): void {
    this.lastEmittedValue = value;
    this.valueChange.emit(value);
  }

  private clearInputErrors(): void {
    this.limitReached = false;
    this.precisionExceeded = false;
  }

  private normalizeDigit(key: string): string | null {
    if (/^\d$/.test(key)) return key;
    const codePoint = key.codePointAt(0);
    if (codePoint === undefined) return null;
    if (codePoint >= 0x0660 && codePoint <= 0x0669) return String(codePoint - 0x0660);
    if (codePoint >= 0x06f0 && codePoint <= 0x06f9) return String(codePoint - 0x06f0);
    return null;
  }

  private toRawValue(value: number): string {
    return String(value);
  }
}
