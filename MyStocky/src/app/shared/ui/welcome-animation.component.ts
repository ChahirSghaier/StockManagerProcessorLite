import { ChangeDetectionStrategy, Component, inject, signal, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { animate, style, transition, trigger } from '@angular/animations';

@Component({
  selector: 'app-welcome-animation',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <div class="welcome-overlay" [@fadeIn]>
      <div class="welcome-card" [@slideUp]>
        <div class="welcome-icon">
          <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="32" cy="32" r="28" fill="#10B981" [@scaleIn] />
            <path d="M20 32L28 40L44 24" stroke="white" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" [@drawCheck] />
          </svg>
        </div>

        <span class="smp-pill success">{{ 'welcome.setup_success' | translate }}</span>
        <h2 class="welcome-title">{{ 'welcome.title' | translate }}</h2>

        <div class="welcome-meta" *ngIf="companyName">
          <div class="meta-row"><span>{{ 'welcome.company' | translate }}</span><strong>{{ companyName }}</strong></div>
          <div class="meta-row"><span>{{ 'welcome.admin' | translate }}</span><strong>{{ adminName }}</strong></div>
          <div class="meta-row"><span>{{ 'welcome.pack' | translate }}</span><strong>{{ packLabel }}</strong></div>
        </div>

        <p class="welcome-message">{{ 'welcome.next_steps' | translate }}</p>

        <div class="welcome-actions">
          <a class="smp-action-primary" routerLink="/app/products/categories">
            <span>📁</span> {{ 'welcome.category' | translate }}
          </a>
          <a class="smp-action-primary" routerLink="/app/products/create">
            <span>📦</span> {{ 'welcome.product' | translate }}
          </a>
          <a class="smp-action-primary" routerLink="/app/stock/dashboard">
            <span>🏪</span> {{ 'welcome.stock' | translate }}
          </a>
          <a class="smp-action-primary" routerLink="/app/invoices/sale">
            <span>🛒</span> {{ 'welcome.sale' | translate }}
          </a>
        </div>

        <button class="smp-action-secondary" type="button" (click)="dismiss()">
          {{ 'welcome.button' | translate }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .welcome-overlay {
      position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
      background: rgba(248, 250, 252, 0.92); backdrop-filter: blur(10px); z-index: 9998;
    }
    .welcome-card {
      display: flex; flex-direction: column; align-items: center; gap: 18px;
      max-width: 460px; width: 90%; padding: 40px 32px;
      background: var(--smp-surface, #fff); border-radius: 24px;
      box-shadow: 0 25px 50px -12px rgba(0,0,0,.15);
    }
    .welcome-icon { width: 72px; height: 72px; }
    .welcome-icon svg { width: 100%; height: 100%; }
    .welcome-title {
      font-size: 1.55rem; font-weight: 800; letter-spacing: -.04em;
      color: var(--smp-text, #1F2937); margin: 0; text-align: center;
    }
    .welcome-meta {
      width: 100%; display: grid; gap: var(--smp-space-2); padding: 14px; border-radius: 14px;
      background: var(--smp-surface-soft, #F8FAFC);
    }
    .meta-row { display: flex; justify-content: space-between; font-size: var(--smp-text-base); }
    .meta-row span { color: var(--smp-muted, #6B7280); }
    .meta-row strong { font-weight: 700; }
    .welcome-message {
      font-size: .95rem; color: var(--smp-muted, #6B7280);
      text-align: center; margin: 0; font-weight: 600;
    }
    .welcome-actions {
      display: grid; grid-template-columns: 1fr 1fr; gap: var(--smp-space-2); width: 100%;
    }
    .welcome-actions a {
      display: flex; align-items: center; gap: var(--smp-space-2); justify-content: center;
      padding: var(--smp-space-3); border-radius: 14px; font-size: .85rem; font-weight: 700;
      text-decoration: none; transition: transform .2s, box-shadow .2s;
    }
    .welcome-actions a:hover { transform: translateY(-2px); box-shadow: 0 8px 16px -4px rgba(29,78,216,.3); }
    .welcome-actions a span { font-size: 1.2rem; }
    :host-context(html.rtl) .welcome-card { direction: rtl; text-align: end; }
    :host-context(html.rtl) .welcome-actions { direction: rtl; }
    :host-context(html.rtl) .meta-row { direction: rtl; }
  `],
  animations: [
    trigger('fadeIn', [
      transition(':enter', [style({ opacity: 0 }), animate('.35s cubic-bezier(.22,1,.36,1)', style({ opacity: 1 }))]),
      transition(':leave', [style({ opacity: 1 }), animate('.25s ease-in', style({ opacity: 0 }))]),
    ]),
    trigger('slideUp', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(24px)' }),
        animate('.5s cubic-bezier(.34,1.56,.64,1)', style({ opacity: 1, transform: 'translateY(0)' })),
      ]),
    ]),
    trigger('scaleIn', [
      transition(':enter', [
        style({ transform: 'scale(0)' }),
        animate('.45s cubic-bezier(.34,1.56,.64,1)', style({ transform: 'scale(1)' })),
      ]),
    ]),
    trigger('drawCheck', [
      transition(':enter', [
        style({ strokeDasharray: '100', strokeDashoffset: '100' }),
        animate('.35s .2s cubic-bezier(.22,1,.36,1)', style({ strokeDasharray: '100', strokeDashoffset: '0' })),
      ]),
    ]),
  ],
})
export class WelcomeAnimationComponent {
  @Output() readonly dismissed = new EventEmitter<void>();

  readonly companyName = localStorage.getItem('smp.welcome.company') ?? '';
  readonly adminName = localStorage.getItem('smp.welcome.admin') ?? '';
  readonly packLabel = localStorage.getItem('smp.welcome.pack') ?? 'STANDARD';

  dismiss(): void {
    localStorage.removeItem('smp.welcome.company');
    localStorage.removeItem('smp.welcome.admin');
    localStorage.removeItem('smp.welcome.pack');
    this.dismissed.emit();
  }
}
