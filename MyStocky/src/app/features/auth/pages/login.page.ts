import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal, ViewChildren, QueryList, ElementRef, AfterViewInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { AuthRepository } from '../../../core/repositories/auth.repository';
import { TranslationService } from '../../../core/services/translation.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { SmpPasswordFieldComponent } from '../../../shared/ui/smp-password-field.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';

@Component({
  selector: 'app-login-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, SmpFieldComponent, SmpPasswordFieldComponent, SmpButtonComponent],
  template: `
    <div class="login-screen">
      <div class="login-page">
        <section class="copy">
          <div class="brand-header">
            <img src="assets/icone_512.webp" alt="SMP Lite Logo" class="brand-logo" />
            <span class="smp-pill">{{ 'auth.login.badge' | translate }}</span>
          </div>
          <h1>{{ 'auth.login.title' | translate }}</h1>
          <p>{{ 'auth.login.description' | translate }}</p>
          <small class="login-credit">{{ 'shell.developed_by' | translate }} &mdash; {{ 'shell.en_continue' | translate }}</small>
        </section>

        <form class="login-card smp-card" (ngSubmit)="submit()" #loginForm>
          <h2>{{ 'auth.login.heading' | translate }}</h2>

          <app-smp-field [label]="'auth.login.username_label' | translate" [required]="true" [error]="fieldError('username')">
            <svg icon viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
            </svg>
            <input #usernameInput name="username" [(ngModel)]="username" (input)="clearFieldError('username')" autocomplete="username" placeholder="admin" />
          </app-smp-field>

          <app-smp-field [label]="'auth.login.password_label' | translate" [required]="true" [error]="fieldError('password')">
            <svg icon viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
            <app-smp-password-field name="password" [(ngModel)]="password" (input)="clearFieldError('password')" autocomplete="current-password" />
          </app-smp-field>

          <button smpButton variant="primary" type="submit" [disabled]="loading()" [loading]="loading()">
            {{ loading() ? ('auth.login.logging_in' | translate) : ('auth.login.submit_btn' | translate) }}
          </button>

          <p class="error-msg" *ngIf="error()">{{ error() }}</p>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .login-screen { height: 100dvh; overflow: hidden; background: var(--smp-bg); font-family: var(--smp-font-family); }
    .login-page { height: 100%; display: grid; grid-template-columns: 1fr 440px; gap: 48px; padding: 56px; align-items: center; background: radial-gradient(circle at top left, color-mix(in srgb, var(--smp-primary) 8%, transparent), transparent 40%), var(--smp-bg); }

    .brand-header { display: flex; align-items: center; gap: var(--smp-space-4); margin-bottom: 24px; }
    .brand-logo { width: 48px; height: 48px; object-fit: contain; }
    .smp-pill { display: inline-flex; padding: 6px 12px; background: color-mix(in srgb, var(--smp-primary) 10%, transparent); color: var(--smp-primary); font-size: 0.85rem; font-weight: 800; border-radius: 999px; letter-spacing: -0.01em; }

    .copy h1 { margin: 0 0 16px; max-width: 760px; font-size: clamp(2.2rem, 5vw, 4.2rem); font-weight: 900; line-height: 1.1; color: var(--smp-text); letter-spacing: -0.03em; }
    .copy p { max-width: 620px; color: var(--smp-text-secondary); font-size: var(--smp-text-lg); line-height: 1.6; }
    .login-credit { display: block; margin-top: 48px; color: var(--smp-text-tertiary); font-size: 0.85rem; font-weight: 600; }

    .login-card { padding: 36px; display: grid; gap: 20px; background: var(--smp-surface); border-radius: 24px; box-shadow: var(--smp-shadow-md); border: 1px solid var(--smp-border); }
    .login-card h2 { margin: 0 0 8px; font-size: 1.8rem; font-weight: 800; color: var(--smp-text); letter-spacing: -0.02em; }

    .error-msg { color: var(--smp-danger); background: var(--smp-danger-soft); padding: 12px 14px; border-radius: 12px; font-weight: 700; font-size: .9rem; border: 1px solid var(--smp-danger-border); margin: 0; }

    :host-context(html.rtl) .login-screen { direction: rtl; }
    :host-context(html.rtl) .login-page { grid-template-columns: 440px 1fr; background: radial-gradient(circle at top right, color-mix(in srgb, var(--smp-primary) 8%, transparent), transparent 40%), var(--smp-bg); }
    :host-context(html.rtl) .copy { order: 2; }
    :host-context(html.rtl) .login-card { order: 1; }

    @media (max-width: 960px) { .login-page { grid-template-columns: 1fr; padding: var(--smp-space-7); gap: var(--smp-space-7); } .copy h1 { font-size: 2.8rem; } }
    @media (max-width: 480px) { .login-page { padding: var(--smp-space-5); } .login-card { padding: var(--smp-space-6); } }
  `],
})
export class LoginPage implements AfterViewInit {
  private readonly auth = inject(AuthRepository);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly translationService = inject(TranslationService);
  private readonly session = inject(AuthSessionService);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});

  username = '';
  password = '';

  @ViewChildren('usernameInput') usernameInputRef!: QueryList<ElementRef>;

  ngAfterViewInit(): void {
    setTimeout(() => this.usernameInputRef.first?.nativeElement.focus(), 100);
  }

  fieldError(field: string): string | null {
    return this.fieldErrors()[field] ?? null;
  }

  clearFieldError(field: string): void {
    this.fieldErrors.update(e => { const c = { ...e }; delete c[field]; return c; });
  }

  submit(): void {
    this.error.set(null);

    if (!this.username.trim()) {
      this.fieldErrors.set({ username: this.translate.instant('auth.login.username_required') });
      this.usernameInputRef.first?.nativeElement.focus();
      return;
    }
    if (!this.password) {
      this.fieldErrors.set({ password: this.translate.instant('auth.login.password_required') });
      return;
    }

    this.loading.set(true);
    this.fieldErrors.set({});

    this.auth
      .login({ username: this.username.trim(), password: this.password })
      .pipe(
        catchError((err) => {
          if (err.status === 0 || err.status === 504) {
            this.error.set(this.translate.instant('auth.login.network_error'));
          } else if (err.status === 401) {
            this.error.set(this.translate.instant('auth.login.invalid_credentials'));
          } else {
            this.error.set(this.translate.instant('auth.login.server_error'));
          }
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((result) => {
        if (result) {
          const preferredLang = this.session.user()?.preferredLanguage || 'fr';
          this.translationService.setLanguage(preferredLang);
          const target = this.session.role() === 'AGENT' ? '/app/pos-management/daily-session' : '/app/home';
          void this.router.navigate([target]);
        }
      });
  }
}
