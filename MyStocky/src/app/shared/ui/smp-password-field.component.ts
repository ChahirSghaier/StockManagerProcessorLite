import { ChangeDetectionStrategy, Component, Input, forwardRef, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-smp-password-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => SmpPasswordFieldComponent),
    multi: true,
  }],
  template: `
    <div class="password-wrap">
      <input
        [type]="visible ? 'text' : 'password'"
        [value]="value"
        (input)="onInput($event)"
        (blur)="onBlur()"
        [disabled]="disabled"
        [attr.autocomplete]="autocomplete"
        [placeholder]="placeholder" />
      <button class="eye-btn" type="button" (click)="visible = !visible" tabindex="-1" [attr.aria-label]="visible ? ('common.hide_password' | translate) : ('common.show_password' | translate)">
        <svg *ngIf="!visible" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
        </svg>
        <svg *ngIf="visible" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18">
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>
        </svg>
      </button>
    </div>
    <div class="strength-meter" *ngIf="showStrength && value.length > 0">
      <div class="strength-bar">
        <div class="strength-fill" [class.weak]="strength === 'weak'" [class.medium]="strength === 'medium'" [class.strong]="strength === 'strong'" [style.width.%]="strengthPct"></div>
      </div>
      <span class="strength-label" [class.weak]="strength === 'weak'" [class.medium]="strength === 'medium'" [class.strong]="strength === 'strong'">{{ strengthLabel }}</span>
    </div>
  `,
  styles: [`
    .password-wrap { position:relative; display:flex; align-items:center; }
    .password-wrap input { width:100%; padding-inline-end:44px; }
    .eye-btn { position:absolute; inset-inline-end:10px; background:none; border:none; color:var(--smp-muted,#6B7280); cursor:pointer; padding:6px; border-radius:8px; display:flex; align-items:center; justify-content:center; transition:all .15s; }
    .eye-btn:hover { color:var(--smp-text,#1E293B); background:var(--smp-surface,#fff); }
    .strength-meter { display:flex; align-items:center; gap:8px; margin-top:4px; }
    .strength-bar { flex:1; height:4px; border-radius:999px; background:var(--smp-border,#E2E8F0); overflow:hidden; }
    .strength-fill { height:100%; border-radius:inherit; background:var(--smp-danger,#EF4444); transition:width .3s, background .3s; }
    .strength-fill.medium { background:var(--smp-warning,#F59E0B); }
    .strength-fill.strong { background:var(--smp-success,#10B981); }
    .strength-label { font-size:.75rem; font-weight:700; color:var(--smp-danger,#EF4444); white-space:nowrap; }
    .strength-label.medium { color:var(--smp-warning,#F59E0B); }
    .strength-label.strong { color:var(--smp-success,#10B981); }
  `],
})
export class SmpPasswordFieldComponent implements ControlValueAccessor {
  private readonly translate = inject(TranslateService);

  @Input() showStrength = false;
  @Input() autocomplete = 'current-password';
  @Input() placeholder = '';

  value = '';
  disabled = false;
  visible = false;

  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  get strength(): 'weak' | 'medium' | 'strong' {
    const pwd = this.value;
    if (pwd.length < 6) return 'weak';
    if (pwd.length >= 10 && /[a-z]/.test(pwd) && /[A-Z]/.test(pwd) && /\d/.test(pwd)) return 'strong';
    if (pwd.length >= 8 && /[a-zA-Z]/.test(pwd) && /\d/.test(pwd)) return 'medium';
    return 'weak';
  }

  get strengthPct(): number {
    const pwd = this.value;
    if (pwd.length === 0) return 0;
    if (pwd.length >= 10 && /[a-z]/.test(pwd) && /[A-Z]/.test(pwd) && /\d/.test(pwd)) return 100;
    if (pwd.length >= 8 && /[a-zA-Z]/.test(pwd) && /\d/.test(pwd)) return 66;
    if (pwd.length >= 6) return 33;
    return 10;
  }

  get strengthLabel(): string {
    switch (this.strength) {
      case 'strong': return this.translate.instant('setup_wizard.password_strong');
      case 'medium': return this.translate.instant('setup_wizard.password_medium');
      default: return this.value.length < 6 ? this.translate.instant('setup_wizard.password_too_short') : this.translate.instant('setup_wizard.password_weak');
    }
  }

  writeValue(v: string): void { this.value = v ?? ''; }
  registerOnChange(fn: any): void { this.onChange = fn; }
  registerOnTouched(fn: any): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; }

  onInput(e: Event): void {
    this.value = (e.target as HTMLInputElement).value;
    this.onChange(this.value);
  }

  onBlur(): void { this.onTouched(); }
}
