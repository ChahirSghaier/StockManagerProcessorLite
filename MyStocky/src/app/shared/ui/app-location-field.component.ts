import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SmpFieldComponent } from './smp-field.component';
import { LocationSelectorComponent } from '../business-selectors/location-selector/location-selector.component';

@Component({
  selector: 'app-location-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, SmpFieldComponent, LocationSelectorComponent],
  template: `
    <app-smp-field
      [label]="label"
      [required]="required"
      [error]="error"
      [hint]="hint"
      [disabled]="disabled"
      [readonly]="readonly"
      [locked]="locked"
      [lockedReason]="lockedReason">
      <app-location-selector
        [selectedCode]="selectedCode"
        [selectableKind]="selectableKind"
        [excludeCodes]="excludeCodes"
        [placeholder]="placeholder"
        [disabled]="disabled"
        [stockMap]="stockMap"
        (locationSelected)="onLocationSelected($event)">
      </app-location-selector>
    </app-smp-field>
  `,
})
export class AppLocationFieldComponent {
  @Input() selectedCode: string | null = null;
  @Input() label = 'Emplacement';
  @Input() required = false;
  @Input() error: string | null = null;
  @Input() hint = '';
  @Input() disabled = false;
  @Input() readonly = false;
  @Input() locked = false;
  @Input() lockedReason = '';
  @Input() selectableKind = '';
  @Input() excludeCodes: string[] = [];
  @Input() placeholder = '';
  @Input() stockMap: Record<string, number> | null = null;
  @Output() selectedCodeChange = new EventEmitter<string>();

  onLocationSelected(event: { code: string; label: string }): void {
    this.selectedCode = event.code;
    this.selectedCodeChange.emit(event.code);
  }
}
