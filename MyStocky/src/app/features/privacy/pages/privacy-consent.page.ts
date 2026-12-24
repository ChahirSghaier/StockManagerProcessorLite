import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PrivacyPolicyLanguage, PrivacyPolicyService } from '../../../core/services/privacy-policy.service';
import { TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-privacy-consent-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <main class="consent-screen">
      <section class="consent-card" role="dialog" aria-modal="true" aria-labelledby="privacy-title">
        <header class="consent-header">
          <div>
            <p class="eyebrow">{{ 'privacy.eyebrow' | translate }}</p>
            <h1 id="privacy-title">{{ 'privacy.title' | translate }}</h1>
          </div>
          <div class="language-switch" role="group" [attr.aria-label]="'privacy.language_label' | translate">
            <button *ngFor="let item of languages" type="button" [class.active]="language() === item.code" (click)="changeLanguage(item.code)">
              {{ item.label }}
            </button>
          </div>
        </header>

        <p class="intro">{{ 'privacy.intro' | translate }}</p>
        <p class="revision">{{ 'privacy.revision' | translate }}: {{ policy.revision() }}</p>

        <div class="policy-content" [attr.dir]="language() === 'ar' ? 'rtl' : 'ltr'" tabindex="0" [attr.aria-label]="'privacy.policy_text_label' | translate">
          <pre *ngIf="policy.policyText(); else loading">{{ policy.policyText() }}</pre>
          <ng-template #loading>
            <p *ngIf="policy.loading(); else unavailable" role="status">{{ 'privacy.loading' | translate }}</p>
          </ng-template>
          <ng-template #unavailable>
            <p role="alert">{{ 'privacy.load_error' | translate }}</p>
          </ng-template>
        </div>

        <p class="error-message" *ngIf="errorMessage()" role="alert">{{ errorMessage() }}</p>
        <div class="consent-actions">
          <label class="acceptance">
            <input type="checkbox" [(ngModel)]="checked" [disabled]="policy.loading() || !policy.policyText()" />
            <span>{{ 'privacy.accept_checkbox' | translate }}</span>
          </label>
          <div class="buttons">
            <button class="secondary-button" type="button" (click)="closeApplication()">{{ 'privacy.exit' | translate }}</button>
            <button class="primary-button" type="button" [disabled]="!canContinue()" (click)="continue()">
              {{ policy.accepted() ? ('privacy.continue' | translate) : ('privacy.accept_button' | translate) }}
            </button>
          </div>
        </div>
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; min-height:100dvh; }
    .consent-screen { min-height:100dvh; display:grid; place-items:center; padding:24px; background:var(--smp-bg,#f8fafc); color:var(--smp-text,#1e293b); }
    .consent-card { width:min(920px,100%); max-height:calc(100dvh - 48px); display:flex; flex-direction:column; gap:16px; padding:clamp(20px,4vw,36px); border:1px solid var(--smp-border,#e2e8f0); border-radius:24px; background:var(--smp-surface,#fff); box-shadow:0 24px 70px rgba(15,23,42,.14); }
    .consent-header { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; }
    .eyebrow { margin:0 0 6px; color:var(--smp-primary,#1d4ed8); font-size:.78rem; font-weight:800; letter-spacing:.08em; text-transform:uppercase; }
    h1 { margin:0; font-size:clamp(1.35rem,3vw,2rem); }
    .intro { margin:0; line-height:1.55; color:var(--smp-muted,#64748b); }
    .revision { margin:0; font-size:.82rem; color:var(--smp-muted,#64748b); }
    .policy-content { min-height:180px; overflow:auto; border:1px solid var(--smp-border,#e2e8f0); border-radius:14px; padding:16px; background:var(--smp-surface-soft,#f8fafc); }
    pre { margin:0; white-space:pre-wrap; overflow-wrap:anywhere; font:inherit; line-height:1.65; }
    .language-switch,.buttons { display:flex; gap:8px; flex-wrap:wrap; }
    .language-switch button,.primary-button,.secondary-button { min-height:42px; padding:9px 14px; border:1px solid var(--smp-border,#cbd5e1); border-radius:10px; background:var(--smp-surface,#fff); color:inherit; font:inherit; font-weight:700; cursor:pointer; }
    .language-switch button.active { border-color:var(--smp-primary,#1d4ed8); color:var(--smp-primary,#1d4ed8); }
    .primary-button { border-color:var(--smp-primary,#1d4ed8); background:var(--smp-primary,#1d4ed8); color:#fff; }
    button:disabled { cursor:not-allowed; opacity:.55; }
    .consent-actions { display:flex; align-items:center; justify-content:space-between; gap:18px; flex-wrap:wrap; }
    .acceptance { display:flex; align-items:flex-start; gap:10px; line-height:1.5; cursor:pointer; }
    .acceptance input { width:18px; height:18px; margin-top:2px; accent-color:var(--smp-primary,#1d4ed8); }
    .error-message { margin:0; color:var(--smp-danger,#b91c1c); overflow-wrap:anywhere; }
    @media(max-width:640px) { .consent-screen { padding:12px; } .consent-card { max-height:calc(100dvh - 24px); padding:18px; border-radius:16px; } .consent-header { flex-direction:column; } .consent-actions,.buttons { width:100%; } .buttons button { flex:1; } }
  `],
})
export class PrivacyConsentPage {
  readonly policy = inject(PrivacyPolicyService);
  readonly language = signal<PrivacyPolicyLanguage>(inject(TranslationService).getCurrentLanguage());
  readonly languages: readonly { code: PrivacyPolicyLanguage; label: string }[] = [
    { code: 'fr', label: 'FR' },
    { code: 'en', label: 'EN' },
    { code: 'ar', label: 'AR' },
  ];
  readonly errorMessage = signal('');
  checked = false;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translations = inject(TranslationService);

  constructor() {
    void this.loadPolicy();
  }

  async loadPolicy(): Promise<void> {
    this.errorMessage.set('');
    try {
      await this.policy.load(this.language());
      this.checked = this.policy.accepted();
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : String(error));
    }
  }

  changeLanguage(language: PrivacyPolicyLanguage): void {
    this.language.set(language);
    this.translations.setLanguage(language);
    this.policy.setLanguage(language);
  }

  canContinue(): boolean {
    return !this.policy.loading() && !!this.policy.policyText() && (this.policy.accepted() || this.checked);
  }

  async continue(): Promise<void> {
    if (!this.canContinue()) return;
    this.errorMessage.set('');
    try {
      if (!this.policy.accepted()) await this.policy.acceptCurrentRevision();
      await this.router.navigateByUrl(this.returnUrl());
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : String(error));
    }
  }

  closeApplication(): void {
    window.close();
  }

  private returnUrl(): string {
    const value = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/welcome';
    return value.startsWith('/') && !value.startsWith('//') ? value : '/welcome';
  }
}
