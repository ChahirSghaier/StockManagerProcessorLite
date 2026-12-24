import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

export type StatusTone = 'success' | 'warning' | 'danger' | 'primary' | 'secondary' | 'violet';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <span class="smp-status-badge" [class]="tone">
      <span class="indicator" *ngIf="showIndicator"></span>
      <span class="label" *ngIf="showLabel">{{ label }}</span>
    </span>
  `,
  styles: [`
    .indicator {
      display: inline-block;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex-shrink: 0;
      background-color: currentColor;
      opacity: 0.8;
    }
    .label {
      line-height: 1;
    }
  `]
})
export class StatusBadgeComponent {
  @Input({ required: true }) label = '';
  @Input() tone: StatusTone = 'primary';
  @Input() showIndicator = true;
  @Input() showLabel = true;
}
