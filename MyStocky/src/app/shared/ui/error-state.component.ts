import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-error-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <section class="error-state" role="alert">
      <div class="error-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="36" height="36" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      </div>
      <strong>{{ title }}</strong>
      <p *ngIf="description">{{ description }}</p>
      <ng-content />
      <button *ngIf="retryLabel" class="smp-action-primary" type="button" (click)="retry.emit()">{{ retryLabel }}</button>
    </section>
  `,
  styles: [`
    .error-state { display: grid; place-items: center; text-align: center; gap: 10px; padding: 36px 28px; border: 1px solid var(--smp-danger-border, #FECACA); border-radius: var(--smp-radius-lg); background: var(--smp-danger-soft, #FEF2F2); color: var(--smp-muted); }
    .error-icon { width: 52px; height: 52px; display: grid; place-items: center; border-radius: 50%; background: var(--smp-danger-soft, #FEF2F2); color: var(--smp-danger, #DC2626); }
    strong { color: var(--smp-danger, #DC2626); font-size: var(--smp-text-md); }
    p { margin: 0; max-width: 460px; line-height: 1.5; color: var(--smp-muted, #64748B); }
  `],
})
export class ErrorStateComponent {
  @Input({ required: true }) title = '';
  @Input() description = '';
  @Input() retryLabel = '';
  @Output() retry = new EventEmitter<void>();
}
