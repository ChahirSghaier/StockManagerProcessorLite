import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  selector: 'app-invoice-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ih-card" [class.ih-total-card]="accent">
      <span class="ih-label">{{ label }}</span>
      <div class="ih-card-body">
        <ng-content />
      </div>
    </div>
  `,
  styles: [
    `
      .ih-card{display:grid;gap:6px;padding:12px 14px;border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface);min-width:0}.ih-label{color:var(--smp-muted);font-weight:850;font-size:.75rem;text-transform:uppercase;letter-spacing:.04em}.ih-card-body{display:grid;gap:4px;font-size:.95rem;min-width:0}.ih-total-card{background:var(--smp-surface-soft);border-color:var(--smp-role-border,var(--smp-border))}
    `,
  ],
})
export class InvoiceCardComponent {
  @Input({ required: true }) label = '';
  @Input() accent = false;
}
