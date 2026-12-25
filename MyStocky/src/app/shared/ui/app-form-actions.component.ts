import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SmpButtonComponent } from './smp-button.component';

@Component({
  selector: 'app-form-actions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, SmpButtonComponent],
  template: `
    <div class="form-actions">
      <button smpButton variant="secondary" type="button" [disabled]="loading" (click)="cancel.emit()">
        {{ cancelLabel }}
      </button>
      <button smpButton [variant]="submitVariant" type="submit" [loading]="loading" [disabled]="disabled || loading">
        {{ submitLabel }}
      </button>
    </div>
  `,
  styles: [`
    .form-actions {
      display: flex; justify-content: flex-end; gap: var(--smp-space-3);
      flex-wrap: wrap;
      padding-top: var(--smp-space-3); border-top: 1px solid var(--smp-border, #E2E8F0);
      margin-top: var(--smp-space-3);
    }
    :host-context(html[dir="rtl"]) .form-actions { justify-content: flex-start; }
    @media (max-width: 520px) {
      .form-actions { flex-direction: column; }
      .form-actions button { width: 100%; }
    }
  `],
})
export class AppFormActionsComponent {
  @Input() cancelLabel = 'Annuler';
  @Input() submitLabel = 'Enregistrer';
  @Input() disabled = false;
  @Input() loading = false;
  @Input() submitVariant: 'primary' | 'danger' | 'warning' | 'success' = 'primary';
  @Output() cancel = new EventEmitter<void>();
}
