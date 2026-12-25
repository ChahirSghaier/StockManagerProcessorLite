import { ChangeDetectionStrategy, Component, Input, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-validation-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="validation-summary" *ngIf="errors.length > 0" role="alert" aria-live="assertive" tabindex="-1" [attr.aria-labelledby]="headerId">
      <div class="summary-header" [attr.id]="headerId">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <span>{{ headerText() }}</span>
      </div>
      <ul class="summary-list">
        <li *ngFor="let err of errors; trackBy: trackByIndex">{{ err }}</li>
      </ul>
    </div>
  `,
  styles: [`
    .validation-summary {
      background: var(--smp-danger-soft, #FEE2E2); border: 1px solid var(--smp-danger, #EF4444);
      border-radius: var(--smp-radius-sm, 8px); padding: var(--smp-space-3, 12px) var(--smp-space-4, 16px);
      margin-bottom: var(--smp-space-3, 12px);
    }
    .summary-header {
      display: flex; align-items: center; gap: var(--smp-space-2, 8px);
      font-weight: 800; font-size: .85rem; color: var(--smp-danger, #EF4444); margin-bottom: var(--smp-space-2, 8px);
    }
    .summary-list {
      margin: 0; padding-inline-start: var(--smp-space-5, 20px); font-size: .8rem; font-weight: 600;
      color: var(--smp-text, #1E293B);
    }
    .summary-list li { margin-bottom: 2px; }
  `],
})
export class AppValidationSummaryComponent {
  @Input() errors: string[] = [];
  @Input() ariaId = 'form-validation-summary';

  private readonly translate = inject(TranslateService);
  private readonly _uid = Math.random().toString(36).slice(2, 8);
  readonly headerId = `validation-header-${this._uid}`;

  readonly headerText = computed(() => this.translate.instant('form.validation.errors_present'));

  trackByIndex(index: number): number {
    return index;
  }
}
