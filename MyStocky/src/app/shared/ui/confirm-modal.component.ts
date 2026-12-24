import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, HostListener, OnChanges } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { A11yModule } from '@angular/cdk/a11y';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, A11yModule],
  template: `
    <div
      class="modal-overlay"
      *ngIf="isOpen"
      (click)="onCancel()"
      role="alertdialog"
      [attr.aria-modal]="isOpen"
      [attr.aria-labelledby]="isOpen ? 'confirm-modal-title' : null"
      [attr.aria-describedby]="isOpen && message ? 'confirm-modal-message' : null"
    >
      <div class="modal-box" (click)="$event.stopPropagation()" cdkTrapFocus [cdkTrapFocusAutoCapture]="true">
        
        <div class="modal-icon" [class]="tone" aria-hidden="true">
          <svg *ngIf="tone === 'danger'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
            <line x1="12" y1="9" x2="12" y2="13"></line>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
          </svg>
          <svg *ngIf="tone === 'warning'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <svg *ngIf="tone === 'success'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
            <polyline points="22 4 12 14.01 9 11.01"></polyline>
          </svg>
          <svg *ngIf="tone === 'info'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
          </svg>
        </div>

        <div class="modal-content">
          <h3 id="confirm-modal-title">{{ title || ('shared.confirm_modal_title' | translate) }}</h3>
          <p *ngIf="message" id="confirm-modal-message">{{ message }}</p>
          <p *ngIf="!message">{{ 'shared.confirm_modal_message' | translate }}</p>
        </div>

        <div class="modal-actions">
          <button
            class="smp-action-secondary"
            type="button"
            (click)="onCancel()"
            [disabled]="processing"
            cdkFocusInitial
            [attr.aria-label]="cancelLabel || ('shared.confirm_modal_cancel' | translate)">
            {{ cancelLabel || ('shared.confirm_modal_cancel' | translate) }}
          </button>
          <button
            #confirmBtn
            class="smp-action-primary"
            [class.danger-fill]="tone === 'danger'"
            type="button"
            (click)="onConfirm()"
            [disabled]="processing"
            [attr.aria-label]="processing ? (processingLabel || ('shared.confirm_modal_processing' | translate)) : (confirmLabel || ('shared.confirm_modal_confirm' | translate))">
            {{ processing ? (processingLabel || ('shared.confirm_modal_processing' | translate)) : (confirmLabel || ('shared.confirm_modal_confirm' | translate)) }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-overlay {
      position: fixed;
      inset: 0;
      z-index: 2000;
      display: grid;
      place-items: center;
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
      width: 40px;
      height: 40px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      margin-bottom: -4px;
    }
    
    .modal-icon svg { width: 20px; height: 20px; }
    
    .modal-icon.danger { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .modal-icon.warning { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .modal-icon.success { background: var(--smp-success-soft); color: var(--smp-success); }
    .modal-icon.info { background: var(--smp-primary-soft); color: var(--smp-primary); }
    
    .modal-content h3 { margin: 0 0 8px 0; font-size: var(--smp-text-xl); letter-spacing: -0.04em; color: var(--smp-text); }
    .modal-content p { margin: 0; color: var(--smp-muted); line-height: 1.45; font-size: var(--smp-density-text-body); }
    
    .modal-actions { display: flex; flex-wrap: wrap; gap: var(--smp-space-2); justify-content: flex-end; margin-top: 4px; }
    
    :host-context(html.rtl) .modal-actions { flex-direction: row-reverse; }
    
    .danger-fill { background: var(--smp-danger) !important; border-color: var(--smp-danger) !important; color: white !important; }
    
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes slideUp {
      from { opacity: 0; transform: translateY(16px) scale(0.96); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
  `]
})
export class ConfirmModalComponent implements OnChanges {
  @Input() isOpen = false;
  @Input() title = '';
  @Input() message = '';
  @Input() cancelLabel = '';
  @Input() confirmLabel = '';
  @Input() processingLabel = '';
  @Input() tone: 'danger' | 'warning' | 'success' | 'info' | 'primary' = 'danger';
  @Input() processing = false;

  @Output() confirm = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();

  private previousFocus: HTMLElement | null = null;

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen && !this.processing) {
      this.onCancel();
    }
  }

  onConfirm() {
    this.confirm.emit();
  }

  onCancel() {
    if (!this.processing) {
      this.cancel.emit();
      this.restoreFocus();
    }
  }

  private restoreFocus(): void {
    if (this.previousFocus) {
      this.previousFocus.focus();
      this.previousFocus = null;
    }
  }

  ngOnChanges(): void {
    if (this.isOpen) {
      this.previousFocus = document.activeElement as HTMLElement;
    }
  }
}
