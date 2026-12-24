import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-dashboard-explainer-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="explainer-backdrop" *ngIf="isOpen" (click)="close.emit()">
      <article class="explainer-panel" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" aria-labelledby="explainer-title">

        <header class="explainer-header">
          <div>
            <span class="smp-pill primary">{{ 'dashboard.explainer.pill' | translate }}</span>
            <h2 id="explainer-title">{{ 'dashboard.explainer.title' | translate }}</h2>
          </div>
          <button class="close-btn" (click)="close.emit()" [attr.aria-label]="'common.close' | translate">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </header>

        <div class="explainer-body">

          <section class="explain-block">
            <div class="block-icon revenue-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            </div>
            <div>
              <h3>{{ 'dashboard.explainer.revenue_title' | translate }}</h3>
              <p>{{ 'dashboard.explainer.revenue_body' | translate }}</p>
            </div>
          </section>

          <div class="explain-connector">
            <svg viewBox="0 0 24 40" fill="none" stroke="currentColor" stroke-width="1.5" width="24" height="40" aria-hidden="true"><line x1="12" y1="0" x2="12" y2="40" stroke-dasharray="4 3"/></svg>
          </div>

          <section class="explain-block">
            <div class="block-icon top5-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
            </div>
            <div>
              <h3>{{ 'dashboard.explainer.top5_title' | translate }}</h3>
              <p>{{ 'dashboard.explainer.top5_body' | translate }}</p>
            </div>
          </section>

          <div class="explain-connector">
            <svg viewBox="0 0 24 40" fill="none" stroke="currentColor" stroke-width="1.5" width="24" height="40" aria-hidden="true"><line x1="12" y1="0" x2="12" y2="40" stroke-dasharray="4 3"/></svg>
          </div>

          <section class="explain-block">
            <div class="block-icon alerts-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </div>
            <div>
              <h3>{{ 'dashboard.explainer.alerts_title' | translate }}</h3>
              <p>{{ 'dashboard.explainer.alerts_body' | translate }}</p>
            </div>
          </section>

          <div class="explain-connector">
            <svg viewBox="0 0 24 40" fill="none" stroke="currentColor" stroke-width="1.5" width="24" height="40" aria-hidden="true"><line x1="12" y1="0" x2="12" y2="40" stroke-dasharray="4 3"/></svg>
          </div>

          <section class="explain-block summary-block">
            <div class="block-icon summary-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
            <div>
              <h3>{{ 'dashboard.explainer.summary_title' | translate }}</h3>
              <p>{{ 'dashboard.explainer.summary_body' | translate }}</p>
            </div>
          </section>

        </div>

        <footer class="explainer-footer">
          <button class="smp-action-primary" (click)="close.emit()">{{ 'dashboard.explainer.understood' | translate }}</button>
        </footer>

      </article>
    </div>
  `,
  styles: [`
    .explainer-backdrop {
      position: fixed; inset: 0;
      background: rgba(0,0,0,.45);
      backdrop-filter: blur(6px);
      z-index: 9000;
      display: grid; place-items: center;
      animation: fadeIn .25s ease;
    }
    @keyframes fadeIn { from { opacity: 0; } }

    .explainer-panel {
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      border-radius: 22px;
      width: min(540px, 92vw);
      max-height: 88vh;
      overflow-y: auto;
      box-shadow: 0 24px 64px rgba(0,0,0,.22);
      animation: slideUp .35s cubic-bezier(.22,1,.36,1);
    }
    @keyframes slideUp {
      from { opacity: 0; transform: translateY(32px) scale(.96); }
      to   { opacity: 1; transform: translateY(0) scale(1); }
    }

    .explainer-header {
      display: flex; justify-content: space-between; align-items: start;
      padding: 24px 24px 0;
    }
    .explainer-header h2 {
      margin: 8px 0 0; font-size: 1.2rem; letter-spacing: -.03em;
    }
    .close-btn {
      background: var(--smp-surface-soft); border: 1px solid var(--smp-border);
      border-radius: 10px; padding: 6px; cursor: pointer; color: var(--smp-muted);
      transition: all .15s;
    }
    .close-btn:hover { background: var(--smp-danger-soft); color: var(--smp-danger); }

    .explainer-body { padding: var(--smp-space-5) var(--smp-space-6); display: grid; gap: 0; }

    .explain-block {
      display: flex; gap: var(--smp-space-4); align-items: start;
      padding: var(--smp-space-4); border-radius: 16px;
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      transition: transform .15s ease, box-shadow .15s ease;
    }
    .explain-block:hover {
      transform: translateY(-2px);
      box-shadow: var(--smp-shadow-soft);
    }

    .block-icon {
      width: 44px; height: 44px; min-width: 44px;
      display: grid; place-items: center;
      border-radius: 12px; flex-shrink: 0;
    }
    .revenue-icon { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .top5-icon { background: var(--smp-success-soft); color: var(--smp-success); }
    .alerts-icon { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .summary-icon { background: var(--smp-violet-soft); color: var(--smp-violet); }

    .explain-block h3 {
      margin: 0 0 4px; font-size: .95rem; letter-spacing: -.02em;
    }
    .explain-block p {
      margin: 0; font-size: .82rem; color: var(--smp-muted);
      line-height: 1.55; font-weight: 600;
    }

    .explain-connector {
      display: grid; place-items: center;
      color: var(--smp-border); height: 32px;
    }

    .summary-block {
      border: 1px dashed var(--smp-primary);
      background: var(--smp-primary-soft);
    }

    .explainer-footer {
      padding: var(--smp-space-4) var(--smp-space-6) var(--smp-space-6); display: flex; justify-content: flex-end;
    }
  `],
})
export class DashboardExplainerModalComponent {
  @Input() isOpen = false;
  @Output() readonly close = new EventEmitter<void>();
}
