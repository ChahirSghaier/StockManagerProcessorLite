import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="toast-container">
      <div
        *ngFor="let toast of toastService.toasts()"
        class="toast"
        [class]="'toast-' + toast.type"
        [attr.role]="toast.type === 'error' ? 'alert' : 'status'"
        aria-atomic="true"
      >
        <span class="toast-icon" aria-hidden="true">
          <svg *ngIf="toast.type === 'success'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          <svg *ngIf="toast.type === 'error'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
          <svg *ngIf="toast.type === 'warning'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <svg *ngIf="toast.type === 'info'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        </span>
        <span class="toast-message">{{ toast.message }}</span>
        <button class="toast-close" type="button" (click)="toastService.dismiss(toast.id)" [attr.aria-label]="'toast.dismiss' | translate">&times;</button>
      </div>
    </div>
  `,
  styles: [
    `
      .toast-container { position: fixed; top: 16px; inset-inline-end: 16px; z-index: 9999; display: grid; gap: 8px; width: min(400px, calc(100vw - 32px)); }
      .toast { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; border: 1px solid; box-shadow: 0 4px 16px rgba(0,0,0,0.1); cursor: pointer; transition: opacity 0.3s, transform 0.3s; animation: slideIn 0.3s ease-out; background: var(--smp-surface); }
      .toast:hover { opacity: 0.9; }
      .toast-success { border-color: var(--smp-success); color: var(--smp-success); }
      .toast-error { border-color: var(--smp-danger); color: var(--smp-danger); }
      .toast-warning { border-color: var(--smp-warning); color: var(--smp-warning); }
      .toast-info { border-color: var(--smp-primary); color: var(--smp-primary); }
      .toast-icon { flex-shrink: 0; width: 32px; height: 32px; display: grid; place-items: center; border-radius: 8px; background: color-mix(in srgb, currentColor 12%, transparent); }
      .toast-message { flex: 1; font-size: var(--smp-text-sm); font-weight: 600; color: var(--smp-text); line-height: 1.4; }
      .toast-close { flex-shrink: 0; width: 24px; height: 24px; border: none; background: transparent; cursor: pointer; font-size: 18px; line-height: 1; color: var(--smp-muted); display: grid; place-items: center; border-radius: 6px; }
      .toast-close:hover { background: var(--smp-surface-soft); }
      @keyframes slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      :host-context(html[dir="rtl"]) .toast-container { inset-inline-end: auto; inset-inline-start: 16px; }
      :host-context(html[dir="rtl"]) .toast { animation-name: slideInRtl; }
      @keyframes slideInRtl { from { transform: translateX(-100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      @media (max-width: 600px) { .toast-container { top: 12px; inset-inline-end: 12px; width: calc(100vw - 24px); } }
      @media (prefers-reduced-motion: reduce) { .toast, :host-context(html[dir="rtl"]) .toast { animation: none; transition: none; } }
    `,
  ],
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
