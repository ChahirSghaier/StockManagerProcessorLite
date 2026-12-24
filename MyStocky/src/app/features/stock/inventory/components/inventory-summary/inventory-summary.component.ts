import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { KpiCardComponent } from '@shared/ui/kpi-card.component';
import { InventorySessionResponse } from '../../models/inventory-session.model';

@Component({
  selector: 'app-inventory-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, KpiCardComponent],
  template: `
    <div class="summary-grid">
      <app-kpi-card
        [label]="'inventory.session.detail.kpi_expected' | translate"
        [value]="session.totalExpected | number"
        tone="primary"
      />
      <app-kpi-card
        [label]="'inventory.session.detail.kpi_counted' | translate"
        [value]="session.totalCounted | number"
        tone="primary"
      />
      <app-kpi-card
        [label]="'inventory.session.detail.kpi_difference' | translate"
        [value]="session.totalDifference | number"
        [tone]="diffTone"
      />
    </div>
  `,
  styles: [`
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 1rem;
    }
  `],
})
export class InventorySummaryComponent {
  @Input({ required: true }) session!: InventorySessionResponse;

  get diffTone(): 'success' | 'danger' | 'warning' {
    const d = this.session.totalDifference;
    if (d === 0) return 'success';
    if (Math.abs(d) < 10) return 'warning';
    return 'danger';
  }
}
