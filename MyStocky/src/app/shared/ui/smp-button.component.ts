import { booleanAttribute, ChangeDetectionStrategy, Component, ElementRef, HostBinding, HostListener, Input } from '@angular/core';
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
  selector: 'button[smpButton], a[smpButton]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <svg *ngIf="loading" class="smp-spinner" viewBox="0 0 24 24" fill="none" width="15" height="15" aria-hidden="true">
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
      gap: var(--smp-space-2, 8px);
      border: 1px solid transparent;
      border-radius: var(--smp-btn-radius, 8px);
      padding: 6px var(--smp-btn-px-md, 14px);
      font-family: inherit;
      font-weight: var(--smp-btn-font-weight, 600);
      font-size: var(--smp-density-text-body, 0.875rem);
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      user-select: none;
      transition: transform var(--smp-transition-fast, 140ms ease), box-shadow var(--smp-transition-fast, 140ms ease), background var(--smp-transition-fast, 140ms ease), border-color var(--smp-transition-fast, 140ms ease), color var(--smp-transition-fast, 140ms ease);
      line-height: 1.2;
    }
    :host([data-size="sm"]) {
      min-width: var(--smp-btn-height-sm, 32px);
      min-height: var(--smp-btn-height-sm, 32px);
      padding: 4px var(--smp-btn-px-sm, 10px);
      font-size: var(--smp-text-sm, 0.8rem);
      border-radius: var(--smp-radius-xs, 6px);
    }
    :host([data-size="lg"]) {
      min-width: var(--smp-btn-height-lg, 42px);
      min-height: var(--smp-btn-height-lg, 42px);
      padding: 8px var(--smp-btn-px-lg, 18px);
      font-size: var(--smp-text-base, 0.95rem);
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
    :host([variant="primary"]):hover:not(:disabled):not([aria-disabled="true"]) {
      transform: translateY(-1px);
      box-shadow: var(--smp-shadow-soft);
    }
    :host([variant="secondary"]) {
      background: var(--smp-surface);
      color: var(--smp-text);
      border-color: var(--smp-border);
    }
    :host([variant="secondary"]):hover:not(:disabled):not([aria-disabled="true"]) {
      background: var(--smp-surface-soft);
      border-color: var(--smp-border-strong);
    }
    :host([variant="tertiary"]),
    :host([variant="ghost"]) {
      background: transparent;
      color: var(--smp-text-secondary);
      border-color: transparent;
    }
    :host([variant="tertiary"]):hover:not(:disabled):not([aria-disabled="true"]),
    :host([variant="ghost"]):hover:not(:disabled):not([aria-disabled="true"]) {
      background: var(--smp-surface-soft);
      color: var(--smp-text);
    }
    :host([variant="outline"]) {
      background: transparent;
      color: var(--smp-primary);
      border-color: color-mix(in srgb, var(--smp-primary) 45%, var(--smp-border));
    }
    :host([variant="outline"]):hover:not(:disabled):not([aria-disabled="true"]) {
      background: var(--smp-primary-soft);
      border-color: var(--smp-primary);
    }
    :host([variant="danger"]) {
      background: var(--smp-danger-soft);
      color: var(--smp-danger);
      border-color: color-mix(in srgb, var(--smp-danger) 28%, var(--smp-border));
    }
    :host([variant="danger"]):hover:not(:disabled):not([aria-disabled="true"]) {
      border-color: var(--smp-danger);
      box-shadow: var(--smp-shadow-soft);
    }
    :host([variant="success"]) {
      background: var(--smp-success-soft);
      color: var(--smp-success-deep, var(--smp-success));
      border-color: color-mix(in srgb, var(--smp-success) 30%, var(--smp-border));
    }
    :host([variant="success"]):hover:not(:disabled):not([aria-disabled="true"]) {
      border-color: var(--smp-success);
      box-shadow: var(--smp-shadow-soft);
    }
    :host([variant="warning"]) {
      background: var(--smp-warning-soft);
      color: var(--smp-warning-deep, var(--smp-warning));
      border-color: color-mix(in srgb, var(--smp-warning) 35%, var(--smp-border));
    }
    :host([variant="warning"]):hover:not(:disabled):not([aria-disabled="true"]) {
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
    :host([variant="icon"][data-size="lg"]) { width: 42px; height: 42px; min-width: 42px; min-height: 42px; }
    :host([variant="icon"]):hover:not(:disabled):not([aria-disabled="true"]) {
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
    :host([variant="link"]):hover:not(:disabled):not([aria-disabled="true"]) {
      text-decoration: underline;
    }
    :host(:disabled),
    :host([aria-disabled="true"]),
    :host([aria-busy="true"]) {
      opacity: .55;
      cursor: not-allowed;
      transform: none;
      box-shadow: none;
    }
    :host(a[aria-disabled="true"]) {
      pointer-events: none;
    }
    :host(:focus-visible) {
      outline: 2px solid var(--smp-focus-ring, var(--smp-primary));
      outline-offset: 2px;
    }
    :host(:active:not(:disabled):not([aria-disabled="true"])) {
      transform: translateY(0);
    }
    .smp-spinner {
      animation: smp-spin .6s linear infinite;
      display: inline-block;
      flex-shrink: 0;
    }
    @keyframes smp-spin { to { transform: rotate(360deg); } }
  `],
})
export class SmpButtonComponent {
  private readonly isAnchor: boolean;

  @Input() loading = false;
  @Input({ transform: booleanAttribute }) disabled = false;
  @HostBinding('attr.variant') @Input() variant: SmpButtonVariant = 'primary';
  @HostBinding('attr.data-size') @Input() size: SmpButtonSize = 'md';

  @HostBinding('attr.disabled') get nativeDisabled(): '' | null {
    return !this.isAnchor && (this.disabled || this.loading) ? '' : null;
  }

  @HostBinding('attr.tabindex') get tabIndex(): number | null {
    return this.isAnchor && (this.disabled || this.loading) ? -1 : null;
  }

  @HostBinding('attr.aria-busy') get ariaBusy(): string | undefined {
    return this.loading ? 'true' : undefined;
  }

  @HostBinding('attr.aria-disabled') get ariaDisabled(): string | undefined {
    return this.disabled || this.loading ? 'true' : undefined;
  }

  @HostListener('click', ['$event'])
  onHostClick(event: Event): void {
    if (this.disabled || this.loading) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  constructor(el: ElementRef<HTMLElement>) {
    this.isAnchor = el.nativeElement.tagName.toLowerCase() === 'a';
    if (!this.isAnchor && el.nativeElement.getAttribute('type') !== 'submit') {
      (el.nativeElement as HTMLButtonElement).type = 'button';
    }
  }
}
