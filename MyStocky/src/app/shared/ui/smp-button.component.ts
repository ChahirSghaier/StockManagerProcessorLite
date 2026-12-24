import { booleanAttribute, ChangeDetectionStrategy, Component, Input, HostBinding, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'button[smpButton]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <svg *ngIf="loading" class="smp-spinner" viewBox="0 0 24 24" fill="none" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-dasharray="31.4 31.4" stroke-linecap="round"/>
    </svg>
    <ng-content></ng-content>
  `,
  styles: [`
    :host {
      box-sizing: border-box; min-width: 44px; min-height: 44px;
      display: inline-flex; align-items: center; justify-content: center; gap: var(--smp-space-2);
      border: 1px solid transparent; border-radius: 10px; padding: 8px 14px;
      font-weight: 800; font-size: var(--smp-text-base); cursor: pointer;
      transition: transform var(--smp-transition-fast), box-shadow var(--smp-transition-fast), background var(--smp-transition-fast);
      line-height: 1.2;
    }
    :host([variant=primary]) { background:linear-gradient(135deg, var(--smp-primary), var(--smp-primary-deep)); border-color:var(--smp-primary); color:#fff; box-shadow:var(--smp-shadow-primary); }
    :host-context(html[dir="rtl"]):host([variant=primary]) { background:linear-gradient(225deg, var(--smp-primary), var(--smp-primary-deep)); }
    :host([variant=primary]):hover:not(:disabled) { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); }
    :host([variant=secondary]) { background:var(--smp-surface); color:var(--smp-text); border-color:var(--smp-border); }
    :host([variant=secondary]):hover:not(:disabled) { background:var(--smp-primary-soft); }
    :host([variant=danger]) { background:var(--smp-danger-soft); color:var(--smp-danger); border-color:color-mix(in srgb, var(--smp-danger) 25%, var(--smp-border)); }
    :host([variant=danger]):hover:not(:disabled) { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); }
    :host(:disabled), :host([aria-disabled="true"]) { opacity:.55; cursor:not-allowed; transform:none; box-shadow:none; }
    :host(:focus-visible) { outline:2px solid var(--smp-focus-ring, var(--smp-primary)); outline-offset:3px; }
    :host(:active:not(:disabled)) { transform:translateY(0); }
    .smp-spinner { animation:smp-spin .6s linear infinite; display:inline-block; flex-shrink:0; }
    @keyframes smp-spin { to { transform:rotate(360deg); } }
  `],
})
export class SmpButtonComponent {
  @Input() loading = false;
  @Input({ transform: booleanAttribute }) disabled = false;
  @HostBinding('attr.variant') @Input() variant: 'primary' | 'secondary' | 'danger' = 'primary';
  @HostBinding('disabled') get nativeDisabled(): boolean {
    return this.disabled || this.loading;
  }
  @HostBinding('attr.aria-busy') get ariaBusy(): string | undefined {
    return this.loading ? 'true' : undefined;
  }
  @HostBinding('attr.aria-disabled') get ariaDisabled(): string | undefined {
    return this.nativeDisabled ? 'true' : undefined;
  }

  constructor(el: ElementRef<HTMLButtonElement>) {
    if (el.nativeElement.getAttribute('type') !== 'submit') {
      el.nativeElement.type = 'button';
    }
  }
}
