import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type KpiTone = 'primary' | 'success' | 'warning' | 'danger' | 'violet';

@Component({
  selector: 'app-kpi-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink],
  template: `
    <ng-container *ngIf="link; else plain">
      <a class="kpi-card smp-card linkable" [routerLink]="link" [queryParams]="queryParams" [class]="tone">
        <div class="topline">
          <span>{{ label }}</span>
          <b *ngIf="trend">{{ trend }}</b>
        </div>
        <strong>{{ value }}</strong>
        <p *ngIf="hint">{{ hint }}</p>
      </a>
    </ng-container>
    <ng-template #plain>
      <article class="kpi-card smp-card" [class]="tone">
        <div class="topline">
          <span>{{ label }}</span>
          <b *ngIf="trend">{{ trend }}</b>
        </div>
        <strong>{{ value }}</strong>
        <p *ngIf="hint">{{ hint }}</p>
      </article>
    </ng-template>
  `,
  styles: [
    `
      .kpi-card { position: relative; overflow: hidden; padding: var(--smp-space-5); display: grid; gap: var(--smp-space-2); min-height: 126px; }
      .kpi-card.linkable { text-decoration: none; color: inherit; display: grid; transition: transform .15s ease, border-color .15s ease; }
      .kpi-card.linkable:hover { transform: translateY(-2px); border-color: var(--smp-primary); }
      .kpi-card::before { content: ''; position: absolute; inset-block: 0; inset-inline-start: 0; width: 5px; background: var(--smp-primary); }
      .topline { display: flex; justify-content: space-between; gap: var(--smp-space-3); align-items: center; }
      span, p { color: var(--smp-muted); margin: 0; }
      span { font-size: .82rem; font-weight: 700; }
      strong { font-size: clamp(1.5rem, 2.5vw, 2.15rem); letter-spacing: -.04em; line-height: 1.05; font-variant-numeric: tabular-nums; }
      b { border-radius: 999px; padding: 4px 9px; font-size: .74rem; background: var(--smp-primary-soft); color: var(--smp-primary); white-space: nowrap; }
      .success::before { background: var(--smp-success); } .success b { background: var(--smp-success-soft); color: var(--smp-success); }
      .warning::before { background: var(--smp-warning); } .warning b { background: var(--smp-warning-soft); color: var(--smp-warning); }
      .danger::before { background: var(--smp-danger); } .danger b { background: var(--smp-danger-soft); color: var(--smp-danger); }
      .violet::before { background: var(--smp-violet); } .violet b { background: var(--smp-violet-soft); color: var(--smp-violet); }
    `,
  ],
})
export class KpiCardComponent {
  @Input({ required: true }) label = '';
  @Input({ required: true }) value: string | number | null = '';
  @Input() hint = '';
  @Input() trend = '';
  @Input() tone: KpiTone = 'primary';
  @Input() link?: string;
  @Input() queryParams?: Record<string, string>;
}