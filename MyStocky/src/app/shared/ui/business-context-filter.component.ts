import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';

export interface BusinessContextOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-business-context-filter',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <section class="context-filter smp-card">
      <div class="copy">
        <span class="smp-pill">{{ eyebrow || ('shared.context_filter_pill' | translate) }}</span>
        <h3>{{ title || ('shared.context_filter_title' | translate) }}</h3>
        <p>{{ description || ('shared.context_filter_desc' | translate) }}</p>
      </div>

      <label>
        <span>{{ 'shared.context_period' | translate }}</span>
        <select [ngModel]="period" name="businessPeriod" (ngModelChange)="periodChange.emit($event)">
          <option *ngFor="let option of periodOptions; trackBy: trackByIndex" [value]="option.value">{{ option.label | translate }}</option>
        </select>
      </label>

      <label>
        <span>{{ 'shared.context_source' | translate }}</span>
        <select [ngModel]="source" name="businessSource" (ngModelChange)="sourceChange.emit($event)">
          <option *ngFor="let option of sourceOptions; trackBy: trackByIndex" [value]="option.value">{{ option.label | translate }}</option>
        </select>
      </label>
    </section>
  `,
  styles: [
    `
      .context-filter {
        display: grid;
        grid-template-columns: 1fr 190px 220px;
        gap: 14px;
        align-items: end;
        padding: var(--smp-space-4);
        margin-bottom: 16px;
      }

      .copy {
        display: grid;
        gap: 6px;
      }

      h3 {
        margin: 2px 0 0;
        letter-spacing: -.04em;
        font-size: 1.2rem;
      }

      p {
        margin: 0;
        color: var(--smp-muted);
        line-height: 1.45;
      }

      label {
        display: grid;
        gap: 7px;
        font-weight: 850;
      }

      label span {
        color: var(--smp-muted);
        font-size: .82rem;
      }

      select {
        width: 100%;
        border: 1px solid var(--smp-border);
        background: var(--smp-surface-soft);
        color: var(--smp-text);
        border-radius: 15px;
        padding: 11px;
        font-weight: 850;
        outline: 0;
      }

      select:focus {
        border-color: var(--smp-role-accent, var(--smp-primary));
        box-shadow: 0 0 0 3px var(--smp-role-soft, var(--smp-primary-soft));
      }

      @media (max-width: 1180px) {
        .context-filter {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class BusinessContextFilterComponent {
  readonly trackByIndex = (i: number) => i;
  @Input() eyebrow = '';
  @Input() title = '';
  @Input() description = '';
  @Input() period = 'all';
  @Input() source = 'all';
  @Input() periodOptions: BusinessContextOption[] = [
    { value: 'all', label: 'shared.context_period_all' },
    { value: 'today', label: 'shared.context_period_today' },
    { value: 'week', label: 'shared.context_period_week' },
    { value: 'month', label: 'shared.context_period_month' },
    { value: 'year', label: 'shared.context_period_year' },
  ];
  @Input() sourceOptions: BusinessContextOption[] = [
    { value: 'all', label: 'shared.context_source_all' },
    { value: 'stock', label: 'shared.context_source_stock' },
    { value: 'payment', label: 'shared.context_source_payment' },
    { value: 'document', label: 'shared.context_source_document' },
    { value: 'returns', label: 'shared.context_source_returns' },
  ];

  @Output() periodChange = new EventEmitter<string>();
  @Output() sourceChange = new EventEmitter<string>();
}
