import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <section class="empty-state">
      <ng-container [ngSwitch]="icon">
        <img *ngSwitchCase="'SVG'" [src]="imgSrc" alt="" class="empty-svg" />
        <img *ngSwitchCase="'WEBP'" [src]="imgSrc" alt="" class="empty-webp" />
        <div *ngSwitchDefault class="icon">{{ icon }}</div>
      </ng-container>
      <strong>{{ title }}</strong>
      <p *ngIf="description">{{ description }}</p>
      <ng-content />
    </section>
  `,
  styles: [`
    .empty-state { display: grid; place-items: center; text-align: center; gap: 9px; padding: 32px 28px; border: 1px dashed var(--smp-border-strong); border-radius: var(--smp-radius-lg); background: var(--smp-surface-soft); color: var(--smp-muted); }
    .icon { width: 46px; height: 46px; display: grid; place-items: center; border-radius: 16px; background: var(--smp-primary-soft); color: var(--smp-primary); font-weight: 900; font-size: 1.1rem; }
    strong { color: var(--smp-text); font-size: var(--smp-text-md); }
    p { margin: 0; max-width: 460px; line-height: 1.5; }
    .empty-svg, .empty-webp { width: 120px; height: auto; margin-bottom: 4px; opacity: 0.7; }
  `],
})
export class EmptyStateComponent {
  @Input() icon = 'SMPL';
  @Input() imgSrc?: string;
  @Input({ required: true }) title = '';
  @Input() description = '';
}
