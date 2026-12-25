import { A11yModule } from '@angular/cdk/a11y';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { CurrencyService } from '../../../core/services/currency.service';

let dialogId = 0;

@Component({
  selector: 'app-service-price-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, A11yModule],
  template: `
    <div *ngIf="isOpen" class="modal-overlay" (click)="onCancel()" [attr.role]="'alertdialog'" [attr.aria-modal]="'true'" [attr.aria-labelledby]="'spd-title-' + uid" [attr.aria-describedby]="'spd-desc-' + uid">
      <div class="modal-box" (click)="$event.stopPropagation()" cdkTrapFocus [cdkTrapFocusAutoCapture]="true">
        
        <div class="modal-icon warning" aria-hidden="true">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
        </div>

        <div class="modal-content">
          <h3 [id]="'spd-title-' + uid">{{ 'invoices.service_price_dialog.title' | translate }}</h3>
          <p [id]="'spd-desc-' + uid">{{ 'invoices.service_price_dialog.message' | translate: { name: serviceName } }}</p>
          <div class="price-field">
            <label [for]="'spd-input-' + uid">{{ 'invoices.service_price_dialog.price_label' | translate }}</label>
            <div class="price-input-wrapper">
              <input
                [id]="'spd-input-' + uid"
                type="number"
                [ngModel]="price"
                (ngModelChange)="onPriceChange($event)"
                class="price-input"
                min="0"
                step="0.001"
                (keydown.enter)="onConfirm()"
                cdkFocusInitial
                #priceInput
              />
              <span class="currency-symbol" aria-hidden="true">{{ currencySvc.symbol() }}</span>
            </div>
          </div>
        </div>

        <div class="modal-actions">
          <button class="smp-action-secondary" type="button" (click)="onCancel()" [attr.aria-label]="'common.cancel' | translate">
            {{ 'common.cancel' | translate }}
          </button>
          <button 
            class="smp-action-primary" 
            type="button" 
            (click)="onConfirm()" 
            [disabled]="!isValid()"
            [attr.aria-label]="'invoices.service_price_dialog.confirm' | translate">
            {{ 'invoices.service_price_dialog.confirm' | translate }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-overlay {
      position: fixed; inset: 0; z-index: 2000;
      display: grid; place-items: center;
      padding: 16px;
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(4px);
      animation: fadeIn 0.2s ease-out;
    }
    .modal-box {
      width: min(420px, 100%);
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      border: 1px solid var(--smp-border);
      border-radius: 18px;
      background: var(--smp-surface-raised);
      padding: 18px;
      display: grid;
      gap: 12px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.15);
      animation: slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .modal-icon {
      width: 40px; height: 40px;
      border-radius: 50%;
      display: grid; place-items: center;
      margin-bottom: -4px;
    }
    .modal-icon svg { width: 20px; height: 20px; }
    .modal-icon.warning { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .modal-content h3 {
      margin: 0 0 8px 0; font-size: var(--smp-text-xl);
      letter-spacing: -0.04em; color: var(--smp-text);
    }
    .modal-content p { margin: 0 0 10px 0; color: var(--smp-muted); line-height: 1.45; font-size: var(--smp-density-text-body); }
    .price-field { display: grid; gap: 4px; }
    .price-field label { font-size: var(--smp-density-text-body); font-weight: 700; color: var(--smp-text); }
    .price-input-wrapper {
      display: flex; align-items: center;
      border: 1px solid var(--smp-border);
      min-height: var(--smp-density-control-height);
      border-radius: 10px;
      background: var(--smp-surface);
      overflow: hidden;
      transition: border-color 0.2s;
    }
    .price-input-wrapper:focus-within { border-color: var(--smp-primary); }
    .price-input {
      flex: 1; border: none; outline: none;
      min-height: var(--smp-density-control-height);
      padding: 8px 10px;
      font-size: var(--smp-density-text-body);
      font-weight: 800;
      background: transparent;
      color: var(--smp-text);
      min-width: 0;
    }
    .price-input::-webkit-outer-spin-button,
    .price-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
    .price-input[type=number] { -moz-appearance: textfield; }
    .currency-symbol {
      padding: 0 10px;
      font-weight: 700;
      color: var(--smp-muted);
      font-size: var(--smp-density-text-body);
    }
    .modal-actions { display: flex; flex-wrap: wrap; gap: var(--smp-space-2); justify-content: flex-end; margin-top: 4px; }
    :host-context(html[dir="rtl"]) .modal-actions { flex-direction: row-reverse; }
    :host-context(html[dir="rtl"]) .price-input-wrapper { flex-direction: row-reverse; }
    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes slideUp { from { opacity: 0; transform: translateY(16px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
  `]
})
export class ServicePriceDialogComponent {
  readonly currencySvc = inject(CurrencyService);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private previousFocus: HTMLElement | null = null;
  readonly uid = `spd-${++dialogId}`;

  @ViewChild('priceInput', { read: ElementRef }) priceInputRef!: ElementRef<HTMLInputElement>;

  @Input() set isOpen(v: boolean) {
    this._isOpen = v;
    if (v) {
      this.price = 0;
      this.previousFocus = document.activeElement as HTMLElement;
      requestAnimationFrame(() => this.priceInputRef?.nativeElement?.focus());
    }
  }
  get isOpen(): boolean { return this._isOpen; }
  private _isOpen = false;

  @Input() serviceName = '';

  @Output() confirm = new EventEmitter<number>();
  @Output() cancel = new EventEmitter<void>();

  price = 0;

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen) this.onCancel();
  }

  onPriceChange(value: number): void {
    this.price = value;
  }

  isValid(): boolean {
    return this.price > 0;
  }

  onConfirm(): void {
    if (!this.isValid()) return;
    this.confirm.emit(this.price);
    this.previousFocus?.focus();
    this.previousFocus = null;
  }

  onCancel(): void {
    this.cancel.emit();
    this.previousFocus?.focus();
    this.previousFocus = null;
  }
}
