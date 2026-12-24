import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StatusBadgeComponent, StatusTone } from '@shared/ui/status-badge.component';
import { InventorySessionStatus } from '../../models/inventory-session-status.enum';

const STATUS_TONE: Record<InventorySessionStatus, StatusTone> = {
  [InventorySessionStatus.DRAFT]: 'secondary',
  [InventorySessionStatus.OPEN]: 'primary',
  [InventorySessionStatus.COUNTING]: 'warning',
  [InventorySessionStatus.REVIEW]: 'violet',
  [InventorySessionStatus.APPROVED]: 'success',
  [InventorySessionStatus.CANCELLED]: 'danger',
};

@Component({
  selector: 'app-inventory-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, StatusBadgeComponent],
  template: `
    <app-status-badge
      [label]="label"
      [tone]="STATUS_TONE[status]"
      [showIndicator]="true"
    />
  `,
})
export class InventoryStatusBadgeComponent {
  @Input({ required: true }) status!: InventorySessionStatus;
  @Input() label = '';
  readonly STATUS_TONE = STATUS_TONE;
}
