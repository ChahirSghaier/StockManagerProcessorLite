import { ChangeDetectionStrategy, Component, Input, Output, EventEmitter, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { InventorySessionStatus } from '../../models/inventory-session-status.enum';
import { InventoryScope } from '../../models/inventory-scope.enum';
import { InventorySessionFilters } from '../../models/inventory-session.model';

@Component({
  selector: 'app-inventory-filters',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <div class="filters">
      <select class="smp-input" [(ngModel)]="selectedStatus" (change)="onFilterChange()" [attr.aria-label]="'inventory.session.filter_status' | translate">
        <option value="">{{ 'common.all' | translate }}</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ getStatusKey(s) | translate }}</option>
        }
      </select>
      <select class="smp-input" [(ngModel)]="selectedScope" (change)="onFilterChange()" [attr.aria-label]="'inventory.session.filter_scope' | translate">
        <option value="">{{ 'common.all' | translate }}</option>
        <option value="FULL">{{ 'inventory.session.scope_full' | translate }}</option>
        <option value="LOCATION">{{ 'inventory.session.scope_location' | translate }}</option>
      </select>
      @if (hasActiveFilters) {
        <button class="smp-btn smp-btn-ghost" (click)="clear()">
          {{ 'common.reset' | translate }}
        </button>
      }
    </div>
  `,
  styles: [`
    .filters {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }
    .filters select { width: auto; min-width: 140px; }
  `],
})
export class InventoryFiltersComponent {
  @Input() filters: InventorySessionFilters = {};
  @Output() filterChange = new EventEmitter<InventorySessionFilters>();

  readonly statuses = Object.values(InventorySessionStatus);
  readonly scopes = Object.values(InventoryScope);
  selectedStatus = '';
  selectedScope = '';

  get hasActiveFilters(): boolean {
    return !!this.selectedStatus || !!this.selectedScope;
  }

  onFilterChange(): void {
    this.filterChange.emit({
      status: (this.selectedStatus as InventorySessionStatus) || undefined,
      scope: (this.selectedScope as InventoryScope) || undefined,
    });
  }

  clear(): void {
    this.selectedStatus = '';
    this.selectedScope = '';
    this.filterChange.emit({});
  }

  getStatusKey(status: string): string {
    return 'inventory.session.status_' + status.toLowerCase();
  }
}
