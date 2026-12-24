import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-inventory-difference-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <span class="diff-chip" [class]="tone">
      {{ difference >= 0 ? '+' : '' }}{{ difference | number }}
    </span>
  `,
  styles: [`
    .diff-chip {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 12px;
      font-size: 0.875rem;
      font-weight: 500;
    }
    .green { background: #e6f7e6; color: #1b7a1b; }
    .orange { background: #fff3e0; color: #b76500; }
    .red { background: #fde8e8; color: #b91c1c; }
  `],
})
export class InventoryDifferenceChipComponent {
  @Input({ required: true }) difference!: number;

  get tone(): string {
    if (this.difference === 0) return 'green';
    if (Math.abs(this.difference) < 10) return 'orange';
    return 'red';
  }
}
