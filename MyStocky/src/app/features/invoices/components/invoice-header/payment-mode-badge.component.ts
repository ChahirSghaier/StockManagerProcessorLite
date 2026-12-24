import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export type PaymentMode = 'ESPECES' | 'TICKET_RESTAURANT' | 'CARTE_BANCAIRE' | 'CHEQUE' | 'VIREMENT' | 'TRAITE' | 'MOBILE_MONEY' | 'AUTRE';

@Component({
  selector: 'app-payment-mode-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="pmb" [class]="'pmb-' + modeClass">
      <span class="pmb-icon">
        @switch (mode) {
          @case ('ESPECES') {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/></svg>
          }
          @case ('TICKET_RESTAURANT') {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M18 8h1a4 4 0 010 8h-1M6 8v8M10 8v3a3 3 0 006 0V8"/></svg>
          }
          @case ('CARTE_BANCAIRE') {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="9" y1="18" x2="15" y2="18"/></svg>
          }
          @case ('CHEQUE') {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M4 6h16M4 12h16M4 18h12"/><line x1="4" y1="6" x2="4" y2="18" stroke-dasharray="2 2"/></svg>
          }
          @default {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg>
          }
        }
      </span>
      {{ label }}
    </span>
  `,
  styles: [
    `
      .pmb{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-weight:800;font-size:.85rem;letter-spacing:-.01em;white-space:nowrap;border:1px solid var(--smp-border);background:var(--smp-surface-soft)}.pmb-icon{width:16px;height:16px;display:flex;align-items:center;justify-content:center;flex-shrink:0}.pmb-ESPCES{color:var(--smp-success)}.pmb-TICKET_RESTAURANT{color:var(--smp-warning)}.pmb-CARTE_BANCAIRE{color:var(--smp-primary)}.pmb-CHEQUE{color:var(--smp-danger)}
    `,
  ],
})
export class PaymentModeBadgeComponent {
  @Input({ required: true }) label = '';
  @Input() mode: PaymentMode = 'ESPECES';

  get modeClass(): string {
    return this.mode;
  }
}
