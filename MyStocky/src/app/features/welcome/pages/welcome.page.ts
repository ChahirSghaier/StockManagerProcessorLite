import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { APP_VERSION } from '../../../core/config/version';

const WELCOME_INTENT_KEY = 'smp.welcome.intent.v1';

@Component({
  selector: 'app-welcome',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="welcome-screen">
      <div class="welcome-card">

        <div class="brand">
          <img src="assets/icone_512.webp" alt="SMP Lite" class="logo-img" />
          <div class="logo-text">
            <span class="logo-smp">SMP</span>
            <span class="logo-lite">Lite</span>
          </div>
          <p class="subtitle">{{ 'welcome.subtitle' | translate }}</p>
          <p class="tagline">{{ 'welcome.tagline' | translate }}</p>
        </div>

        <ng-container *ngIf="isFirstInstall(); else returningUser">
          <div class="actions">
            <button class="action-card action-primary" type="button" (click)="startNewInstall()">
              <svg class="card-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                <polyline points="9 22 9 12 15 12 15 22"/>
              </svg>
              <div class="card-body">
                <span class="card-title">{{ 'welcome.btn_new_install' | translate }}</span>
                <span class="card-desc">{{ 'welcome.new_install_desc' | translate }}</span>
              </div>
            </button>
          </div>
        </ng-container>

        <ng-template #returningUser>
          <div class="summary" *ngIf="companyName()">
            <div class="summary-row">
              <span class="summary-label">{{ 'welcome.company_label' | translate }}</span>
              <strong>{{ companyName() }}</strong>
            </div>
          </div>
          <div class="actions">
            <button class="action-card action-primary" type="button" (click)="continueToApp()">
              <svg class="card-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 18l6-6-6-6"/>
              </svg>
              <div class="card-body">
                <span class="card-title">{{ 'welcome.btn_continue' | translate }}</span>
              </div>
            </button>
          </div>
        </ng-template>

        <div class="footer">
          <span>v{{ version }}</span>
          <span class="footer-sep">&middot;</span>
          <span>{{ 'app.developer_credit' | translate }}</span>
        </div>

      </div>
    </div>
  `,
  styles: [`
    .welcome-screen {
      height: 100dvh; display: flex; align-items: center; justify-content: center;
      background: radial-gradient(ellipse at 50% 30%, rgba(29,78,216,.06), transparent 60%), var(--smp-bg, #F8FAFC);
      padding: 24px;
    }
    .welcome-card {
      width: 100%; max-width: 420px;
      display: flex; flex-direction: column; align-items: center; gap: 24px;
      text-align: center;
    }
    .brand { display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .logo-img { width: 88px; height: 88px; object-fit: contain; }
    .logo-text { display: flex; align-items: baseline; gap: 6px; margin-top: 4px; }
    .logo-smp { font-size: 2rem; font-weight: 900; color: var(--smp-primary, #1D4ED8); letter-spacing: -0.04em; }
    .logo-lite { font-size: 1.4rem; font-weight: 600; color: var(--smp-muted, #6B7280); letter-spacing: -0.02em; }
    .subtitle { margin: 0; font-size: 1.1rem; font-weight: 700; color: var(--smp-text, #1E293B); }
    .tagline { margin: -4px 0 0; font-size: .85rem; color: var(--smp-muted, #6B7280); letter-spacing: .02em; }

    .actions { display: flex; flex-direction: column; gap: 12px; width: 100%; }
    .action-card {
      display: flex; align-items: center; gap: 14px;
      width: 100%; padding: 18px; border-radius: 18px;
      cursor: pointer; transition: all .2s; border: 0;
      text-align: start;
    }
    .action-primary { background: var(--smp-primary, #1D4ED8); color: #fff; }
    .action-primary:hover { background: var(--smp-primary-deep, #1E40AF); transform: translateY(-2px); box-shadow: 0 12px 28px rgba(29,78,216,.3); }
    .action-primary:active { transform: translateY(0); }
    .card-icon { width: 32px; height: 32px; flex-shrink: 0; opacity: .85; }
    .action-primary .card-icon { color: rgba(255,255,255,.85); }
    .card-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .card-title { font-weight: 800; font-size: 1rem; }
    .card-desc { font-weight: 600; font-size: .82rem; opacity: .7; }

    .summary { width: 100%; padding: 16px; border-radius: 14px; background: var(--smp-surface-soft, #F1F5F9); display: grid; gap: 8px; }
    .summary-row { display: flex; justify-content: space-between; font-size: .9rem; }
    .summary-label { color: var(--smp-muted, #6B7280); }
    .summary strong { color: var(--smp-text, #1E293B); }

    .footer { display: flex; align-items: center; gap: 6px; font-size: .78rem; color: var(--smp-muted, #94A3B8); padding-top: 4px; }
    .footer-sep { opacity: .4; }
  `],
})
export class WelcomePage {
  readonly version = APP_VERSION;
  private readonly config = inject(LocalConfigService);
  private readonly router = inject(Router);

  readonly companyName = computed(() => {
    const cfg = this.config.config();
    const stored = localStorage.getItem('smp.welcome.company');
    return cfg?.server ? (stored || null) : null;
  });

  isFirstInstall(): boolean {
    return !this.config.hasConfig();
  }

  startNewInstall(): void {
    localStorage.setItem(WELCOME_INTENT_KEY, 'new-install');
    void this.router.navigate(['/setup']);
  }

  continueToApp(): void {
    void this.router.navigate(['/app/dashboard']);
  }
}
