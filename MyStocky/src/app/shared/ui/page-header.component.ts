import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <section class="page-header">
      <div class="copy">
        <span class="smp-pill" *ngIf="eyebrow">{{ eyebrow }}</span>
        <h2 class="smp-section-title">{{ title }}</h2>
        <h3 class="smp-section-subtitle" *ngIf="subtitle">{{ subtitle }}</h3>
        <p class="smp-muted" *ngIf="description">{{ description }}</p>
      </div>
      <div class="actions" *ngIf="hasActions">
        <ng-content />
      </div>
    </section>
  `,
  styles: [
    `
      .page-header { position:relative; display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:12px; padding:12px 14px; border:1px solid var(--smp-role-border,var(--smp-border)); border-radius:var(--smp-radius-md); background:var(--smp-surface-raised); background-image:var(--smp-role-gradient); box-shadow:var(--smp-shadow-soft); overflow:hidden; }
      .page-header::before { content:''; position:absolute; inset-inline-start:0; top:12px; bottom:12px; width:3px; border-radius:999px; background:var(--smp-role-accent,var(--smp-primary)); }
      .copy { display: grid; gap: var(--smp-space-2); }
      .smp-section-subtitle { margin: -2px 0 2px; font-size: var(--smp-text-lg); color: var(--smp-primary); font-weight: 700; letter-spacing: -0.02em; }
      p { margin: 0; max-width: 780px; font-size: var(--smp-density-text-body); line-height: 1.45; }
      .actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
      @media (max-width: 820px) { .page-header { display: grid; } .actions { justify-content: flex-start; } }
    `,
  ],
})
export class PageHeaderComponent {
  @Input({ required: true }) title = '';
  @Input() subtitle = '';
  @Input() eyebrow = '';
  @Input() description = '';
  @Input() hasActions = true;
}
