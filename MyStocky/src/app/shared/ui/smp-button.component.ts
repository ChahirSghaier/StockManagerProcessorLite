import { booleanAttribute, ChangeDetectionStrategy, Component, Input, HostBinding, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';

export type SmpButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'ghost'
  | 'outline'
  | 'danger'
  | 'success'
  | 'warning'
  | 'icon'
  | 'link';

export type SmpButtonSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'button[smpButton]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <svg *ngIf="loading" class="smp-spinner" viewBox="0 0 24 24" fill="none" width="16" height="16" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-dasharray="31.4 31.4" stroke-linecap="round"/>
    </svg>
    <ng-content></ng-content>
  `,
  styles: [`
    :host {
      box-sizing: border-box;
      min-width: var(--smp-btn-height-md, 36px);
      min-height: var(--smp-btn-height-md, 36px);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--smp-space-2);
      border: 1px solid transparent;
      border-radius: var(--smp-btn-radius, 8px);
      padding: 6px var(--smp-btn-px-md, 14px);
      font-weight: var(--smp-btn-font-weight, 600);
      font-size: var(--smp-density-text-body, 0.875rem);
      cursor: pointer;
      white-space: nowrap;
      user-select: none;
      transition: transform var(--smp-transition-fast), box-shadow var(--smp-transition-fast), background var(--smp-transition-fast), border-color var(--smp-transition-fast), color var(--smp-transition-fast);
      line-height: 1.2;
    }
    :host([data-size="sm"]) {
      min-width: var(--smp-btn-height-sm, 32px);
      min-height: var(--smp-btn-height-sm, 32px);
      padding: 4px var(--smp-btn-px-sm, 10px);
      font-size: var(--smp-text-sm);
      border-radius: var(--smp-radius-xs, 6px);
    }
    :host([data-size="lg"]) {
      min-width: var(--smp-btn-height-lg, 42px);
      min-height: var(--smp-btn-height-lg, 42px);
      padding: 8px var(--smp-btn-px-lg, 18px);
      font-size: var(--smp-text-base);
      border-radius: var(--smp-radius-md, 10px);
    }
    @media (max-width: 860px) {
      :host { min-height: var(--smp-density-touch-target, 38px); }
    }
    :host([variant="primary"]) {
      background: linear-gradient(135deg, var(--smp-primary), var(--smp-primary-deep));
      border-color: var(--smp-primary);
      color: #fff;
      box-shadow: var(--smp-shadow-primary);
    }
    :host-context(html[dir="rtl"]):host([variant="primary"]) {
      background: linear-gradient(225deg, var(--smp-primary), var(--smp-primary-deep));
    }
    :host([variant="primary"]):hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: var(--smp-shadow-soft);
    }
    :host([variant="secondary"]) {
      background: var(--smp-surface);
      color: var(--smp-text);
      border-color: var(--smp-border);
    }
    :host([variant="secondary"]):hover:not(:disabled) {
      background: var(--smp-surface-soft);
      border-color: var(--smp-border-strong);
    }
    :host([variant="tertiary"]),
    :host([variant="ghost"]) {
      background: transparent;
      color: var(--smp-text-secondary);
      border-color: transparent;
    }
    :host([variant="tertiary"]):hover:not(:disabled),
    :host([variant="ghost"]):hover:not(:disabled) {
      background: var(--smp-surface-soft);
      color: var(--smp-text);
    }
    :host([variant="outline"]) {
      background: transparent;
      color: var(--smp-primary);
      border-color: color-mix(in srgb, var(--smp-primary) 45%, var(--smp-border));
    }
    :host([variant="outline"]):hover:not(:disabled) {
      background: var(--smp-primary-soft);
      border-color: var(--smp-primary);
    }
    :host([variant="danger"]) {
      background: var(--smp-danger-soft);
      color: var(--smp-danger);
      border-color: color-mix(in srgb, var(--smp-danger) 28%, var(--smp-border));
    }
    :host([variant="danger"]):hover:not(:disabled) {
      border-color: var(--smp-danger);
      box-shadow: var(--smp-shadow-soft);
    }
    :host([variant="success"]) {
      background: var(--smp-success-soft);
      color: var(--smp-success-deep);
      border-color: color-mix(in srgb, var(--smp-success) 30%, var(--smp-border));
    }
    :host([variant="success"]):hover:not(:disabled) {
      border-color: var(--smp-success);
      box-shadow: var(--smp-shadow-soft);
    }
    :host([variant="warning"]) {
      background: var(--smp-warning-soft);
      color: var(--smp-warning-deep);
      border-color: color-mix(in srgb, var(--smp-warning) 35%, var(--smp-border));
    }
    :host([variant="warning"]):hover:not(:disabled) {
      border-color: var(--smp-warning);
      box-shadow: var(--smp-shadow-soft);
    }
    :host([variant="icon"]) {
      padding: 0;
      width: 36px;
      height: 36px;
      min-width: 36px;
      min-height: 36px;
      background: var(--smp-surface);
      color: var(--smp-text-secondary);
      border-color: var(--smp-border);
    }
    :host([variant="icon"][data-size="sm"]) { width: 32px; height: 32px; min-width: 32px; min-height: 32px; }
    :host([variant="icon"][data-size="lg"]) { width: 44px; height: 44px; min-width: 44px; min-height: 44px; }
    :host([variant="icon"]):hover:not(:disabled) {
      color: var(--smp-primary);
      border-color: var(--smp-primary);
      background: var(--smp-primary-soft);
    }
    :host([variant="link"]) {
      min-width: auto;
      min-height: auto;
      padding: 2px 4px;
      background: transparent;
      border-color: transparent;
      color: var(--smp-primary);
    }
    :host([variant="link"]):hover:not(:disabled) {
      text-decoration: underline;
    }
    :host(:disabled), :host([aria-disabled="true"]) {
      opacity: .55;
      cursor: not-allowed;
      transform: none;
      box-shadow: none;
    }
    :host(:focus-visible) {
      outline: 2px solid var(--smp-focus-ring, var(--smp-primary));
      outline-offset: 2px;
    }
    :host(:active:not(:disabled)) { transform: translateY(0); }
    .smp-spinner { animation: smp-spin .6s linear infinite; display: inline-block; flex-shrink: 0; }
    @keyframes smp-spin { to { transform: rotate(360deg); } }
  `],
})
export class SmpButtonComponent {
  @Input() loading = false;
  @Input({ transform: booleanAttribute }) disabled = false;
  @HostBinding('attr.variant') @Input() variant: SmpButtonVariant = 'primary';
  @HostBinding('attr.data-size') @Input() size: SmpButtonSize = 'md';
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
