import { ChangeDetectionStrategy, Component, Input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

let nextId = 0;

@Component({
  selector: 'app-smp-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <label class="smp-field"
           [class.has-error]="!!error"
           [class.is-locked]="locked"
           [class.is-disabled]="disabled"
           [class.is-readonly]="readonly">
      <span *ngIf="label" class="field-label">
        <ng-content select="[icon]"></ng-content>
        {{ label }}
        <span class="required-badge" *ngIf="required">*</span>
        <span class="locked-badge" *ngIf="locked" [attr.title]="lockedReason || null">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
        </span>
      </span>
      <ng-content></ng-content>
      <span class="field-hint" *ngIf="hint && !error" [attr.id]="hintId()">{{ hint }}</span>
      <span class="field-error" role="alert" aria-live="polite" *ngIf="error" [attr.id]="resolvedErrorId()">{{ error }}</span>
    </label>
  `,
  styles: [`
    .smp-field { display:grid; gap:5px; color:var(--smp-text,#0F172A); font-weight:600; font-size:var(--smp-text-sm, .78rem); }
    .field-label { display:flex; align-items:center; gap:4px; }
    .required-badge { color:var(--smp-danger,#DC2626); font-size:.75rem; vertical-align:super; }
    .locked-badge { color:var(--smp-warning,#D97706); display:inline-flex; align-items:center; }
    :host ::ng-deep input:not([type="checkbox"]):not([type="radio"]):not([type="file"]),
    :host ::ng-deep select, :host ::ng-deep textarea {
      box-sizing:border-box; min-height:var(--smp-density-control-height, 36px);
      border:1px solid var(--smp-border,#E2E8F0); border-radius:var(--smp-radius-sm, 8px); padding:7px 10px;
      background:var(--smp-bg-input, var(--smp-surface,#FFFFFF)); color:var(--smp-text,#0F172A);
      font-weight:500; outline:0; font-size:var(--smp-density-text-body, .875rem); line-height:1.3;
      transition:border-color var(--smp-transition-fast), box-shadow var(--smp-transition-fast), background var(--smp-transition-fast);
    }
    :host ::ng-deep input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):focus,
    :host ::ng-deep select:focus, :host ::ng-deep textarea:focus {
      border-color:var(--smp-primary,#1D4ED8); box-shadow:0 0 0 3px var(--smp-primary-soft,#EFF6FF);
    }
    .has-error ::ng-deep input, .has-error ::ng-deep select, .has-error ::ng-deep textarea {
      border-color:var(--smp-danger,#DC2626); box-shadow:0 0 0 3px var(--smp-danger-soft,#FEF2F2);
    }
    .is-locked ::ng-deep input, .is-locked ::ng-deep select,
    .is-disabled ::ng-deep input, .is-disabled ::ng-deep select,
    .is-readonly ::ng-deep input, .is-readonly ::ng-deep select {
      background:var(--smp-surface-disabled,#F8FAFC); border-color:var(--smp-border,#E2E8F0);
      cursor:not-allowed; opacity:.7;
    }
    .field-hint { font-size:var(--smp-text-xs, .7rem); line-height:1.35; font-weight:500; color:var(--smp-text-muted,#64748B); }
    .field-error { font-size:var(--smp-text-xs, .7rem); line-height:1.35; font-weight:600; color:var(--smp-danger,#DC2626); display:flex; align-items:center; gap:4px; }
    @media (max-width:860px) {
      :host ::ng-deep input:not([type="checkbox"]):not([type="radio"]):not([type="file"]),
      :host ::ng-deep select, :host ::ng-deep textarea { min-height:var(--smp-density-touch-target, 38px); }
    }
  `],
})
export class SmpFieldComponent {
  @Input() label = '';
  @Input() required = false;
  @Input() errorId = '';
  @Input() error: string | null = null;
  @Input() hint = '';
  @Input() locked = false;
  @Input() lockedReason = '';
  @Input() disabled = false;
  @Input() readonly = false;
  @Input() loading = false;

  private readonly _uid = nextId++;

  readonly resolvedErrorId = computed(() => this.errorId || `smp-field-error-${this._uid}`);
  readonly hintId = computed(() => `smp-field-hint-${this._uid}`);
}
