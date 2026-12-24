import { ChangeDetectionStrategy, Component, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-inventory-toolbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="toolbar">
      <button class="smp-btn smp-btn-primary" (click)="create.emit()">
        + {{ 'inventory.session.create_btn' | translate }}
      </button>
      <button class="smp-btn smp-btn-secondary" (click)="refresh.emit()">
        {{ 'inventory.session.refresh' | translate }}
      </button>
    </div>
  `,
  styles: [`
    .toolbar {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }
  `],
})
export class InventoryToolbarComponent {
  @Output() create = new EventEmitter<void>();
  @Output() refresh = new EventEmitter<void>();
}
