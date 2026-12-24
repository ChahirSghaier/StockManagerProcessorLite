import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { SmpRole } from '../../../core/models/smp.types';
import { PackAccessService } from '../../../core/services/pack-access.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { AdminUserRepository } from '../data/admin-user.repository';
import { AdminUserIntentFactory } from '../services/admin-user-intent.factory';
import { AdminUserStatus, AdminUserUpsertRequest } from '../models/admin-user.model';
import { parseError } from '../../../core/utils/store-error.util';
import { focusFirstError } from '../../../shared/forms/focus-first-error';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { AppValidationSummaryComponent } from '../../../shared/ui/app-validation-summary.component';

@Component({
  selector: 'app-user-create-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, PageHeaderComponent, TranslatePipe, SmpEnumPipe,
    SmpFieldComponent, AppValidationSummaryComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'users.create.eyebrow' | translate"
      [title]="'users.create.title' | translate"
      [description]="'users.create.description' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/users">{{ 'users.create.back_btn' | translate }}</a>
    </app-page-header>

    <section class="create-layout">
      <article class="smp-card create-card">
        <div class="card-head">
          <div>
            <span class="smp-pill">{{ 'users.create.form_pill' | translate }}</span>
            <h3>{{ 'users.create.form_title' | translate }}</h3>
            <p>{{ 'users.create.form_desc' | translate }}</p>
          </div>
          <strong class="role-badge">{{ draft.role | smpEnum:'role' }}</strong>
        </div>

        <div class="role-strip" aria-label="Roles">
          <button *ngFor="let role of creatableRoles(); trackBy: trackByIndex" type="button" [class.active]="draft.role === role.key" (click)="selectRole(role.key)">
            <b>{{ role.key }}</b>
            <span>{{ role.description }}</span>
          </button>
        </div>

        <app-validation-summary [errors]="globalErrors()" />

        <div class="form-grid">
          <app-smp-field
            [label]="'users.create.full_name_label' | translate"
            [required]="true"
            [error]="fieldError('fullName')"
            [errorId]="fieldErrorId('fullName')">
            <input
              name="fullName"
              [ngModel]="draft.fullName"
              (ngModelChange)="updateTextField('fullName', $event)"
              [placeholder]="'users.create.full_name_ph' | translate"
              required
              autofocus
              [attr.aria-invalid]="fieldError('fullName') ? 'true' : null"
              [attr.aria-describedby]="fieldError('fullName') ? fieldErrorId('fullName') : null" />
          </app-smp-field>

          <app-smp-field
            [label]="'users.create.username_label' | translate"
            [required]="true"
            [error]="fieldError('username')"
            [errorId]="fieldErrorId('username')">
            <input
              name="username"
              [ngModel]="draft.username"
              (ngModelChange)="updateTextField('username', $event)"
              [placeholder]="'users.create.username_ph' | translate"
              required
              autocomplete="username"
              [attr.aria-invalid]="fieldError('username') ? 'true' : null"
              [attr.aria-describedby]="fieldError('username') ? fieldErrorId('username') : null" />
          </app-smp-field>

          <app-smp-field
            [label]="'users.create.email_label' | translate"
            [required]="true"
            [error]="fieldError('email')"
            [errorId]="fieldErrorId('email')">
            <input
              type="email"
              name="email"
              [ngModel]="draft.email"
              (ngModelChange)="updateTextField('email', $event)"
              [placeholder]="'users.create.email_ph' | translate"
              required
              autocomplete="email"
              [attr.aria-invalid]="fieldError('email') ? 'true' : null"
              [attr.aria-describedby]="fieldError('email') ? fieldErrorId('email') : null" />
          </app-smp-field>

          <app-smp-field
            [label]="'users.create.password_label' | translate"
            [required]="true"
            [error]="fieldError('password')"
            [errorId]="fieldErrorId('password')">
            <input
              type="password"
              name="password"
              [ngModel]="draft.password"
              (ngModelChange)="updateTextField('password', $event)"
              [placeholder]="'users.create.password_ph' | translate"
              required
              autocomplete="new-password"
              [attr.aria-invalid]="fieldError('password') ? 'true' : null"
              [attr.aria-describedby]="fieldError('password') ? fieldErrorId('password') : null" />
          </app-smp-field>

          <app-smp-field [label]="'users.create.status_label' | translate" [required]="true">
            <select [(ngModel)]="draft.status" name="status" required>
              <option value="active">{{ 'users.create.status_active' | translate }}</option>
              <option value="disabled">{{ 'users.create.status_disabled' | translate }}</option>
            </select>
          </app-smp-field>

          <app-smp-field [label]="'users.gender' | translate" [required]="true">
            <select [(ngModel)]="draft.gender" name="gender" required>
              <option value="masculin">{{ 'users.gender_masculin' | translate }}</option>
              <option value="feminin">{{ 'users.gender_feminin' | translate }}</option>
            </select>
          </app-smp-field>

          <app-smp-field [label]="'users.preferredLanguage' | translate" [required]="true">
            <select [(ngModel)]="draft.preferredLanguage" name="preferredLanguage" required>
              <option value="fr">{{ 'language.fr' | translate }}</option>
              <option value="en">{{ 'language.en' | translate }}</option>
              <option value="ar">{{ 'language.ar' | translate }}</option>
            </select>
          </app-smp-field>
        </div>

        <p class="help-text">{{ 'users.create.help_text' | translate }}</p>
        <p class="success-text" *ngIf="successMessage()">{{ successMessage() }}</p>

        <div class="form-actions">
          <a class="smp-action-secondary" routerLink="/app/users">{{ 'users.create.cancel_btn' | translate }}</a>
          <button class="smp-action-secondary" type="button" [disabled]="saving()" (click)="createAndContinue()">
            {{ saving() ? ('users.create.saving_btn' | translate) : ('users.create.save_continue_btn' | translate) }}
          </button>
          <button class="smp-action-primary" type="button" [disabled]="saving()" (click)="createAndRedirect()">
            {{ saving() ? ('users.create.saving_btn' | translate) : ('users.create.save_btn' | translate) }}
          </button>
        </div>
      </article>

      <article class="smp-card quick-card">
        <div class="card-head">
          <span class="smp-pill accent">{{ 'users.create.quick_pill' | translate }}</span>
          <h3>{{ 'users.create.quick_title' | translate }}</h3>
          <p>{{ 'users.create.quick_desc' | translate }}</p>
        </div>
        <ul class="quick-tips">
          <li>{{ 'users.create.quick_tip_1' | translate }}</li>
          <li>{{ 'users.create.quick_tip_2' | translate }}</li>
          <li>{{ 'users.create.quick_tip_3' | translate }}</li>
        </ul>
      </article>
    </section>
  `,
  styles: [`
    .create-layout { display:grid; grid-template-columns:1fr 280px; gap:var(--smp-space-4); align-items:start; }
    .create-card,.quick-card { padding:var(--smp-space-5); display:grid; gap:var(--smp-space-4); }
    .card-head { display:flex; gap:var(--smp-space-3); align-items:flex-start; }
    .card-head h3 { margin:8px 0 4px; font-size:1.2rem; letter-spacing:-.04em; }
    .card-head p { margin:0; color:var(--smp-muted); line-height:1.4; }
    .role-badge { border-radius:999px; padding:6px 14px; background:var(--smp-primary-soft); color:var(--smp-primary); font-size:.85rem; white-space:nowrap; }
    .role-strip { display:flex; flex-wrap:wrap; gap:8px; }
    .role-strip button { flex:1; min-width:120px; padding:10px 14px; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); cursor:pointer; text-align:start; transition:all .2s; }
    .role-strip button.active { border-color:var(--smp-primary); background:var(--smp-primary-soft); box-shadow:var(--smp-shadow-soft); }
    .role-strip button b { display:block; font-size:.9rem; color:var(--smp-text); }
    .role-strip button span { display:block; font-size:.78rem; color:var(--smp-muted); margin-top:2px; }
    .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-3); }
    .form-grid app-smp-field { min-width:0; }
    .form-grid input,.form-grid select { width:100%; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); color:var(--smp-text); padding:11px 12px; outline:0; }
    .form-grid input:focus,.form-grid select:focus { border-color:var(--smp-primary); box-shadow:0 0 0 3px var(--smp-primary-soft); }
    .help-text { margin:0; color:var(--smp-muted); font-size:.85rem; font-weight:700; }
    .success-text { margin:0; color:var(--smp-success); font-weight:900; }
    .form-actions { display:flex; gap:var(--smp-space-2); flex-wrap:wrap; }
    .quick-tips { margin:0; padding:0 0 0 18px; display:grid; gap:10px; }
    .quick-tips li { color:var(--smp-muted); font-size:.88rem; line-height:1.5; }
    @media(max-width:860px){ .create-layout{grid-template-columns:1fr} .form-grid{grid-template-columns:1fr} }
  `],
})
export class UserCreatePage implements OnInit {
  private readonly usersRepository = inject(AdminUserRepository);
  private readonly adminUserIntentFactory = inject(AdminUserIntentFactory);
  readonly packAccess = inject(PackAccessService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  readonly trackByIndex = (i: number) => i;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly fieldErrors = signal<Partial<Record<UserCreateTextField, string>>>({});
  readonly validationErrors = signal<string[]>([]);

  readonly globalErrors = computed(() => {
    const fieldErrors = Object.values(this.fieldErrors()).filter((message): message is string => !!message);
    const error = this.error();
    return [
      ...this.validationErrors(),
      ...fieldErrors,
      ...(error ? [error] : []),
    ];
  });

  readonly creatableRoles = computed(() =>
    this.packAccess.visibleRoles().filter((role) => role.key !== 'ADMIN'),
  );

  draft: UserDraft = this.emptyDraft();

  ngOnInit(): void {
    if (this.creatableRoles().length === 0) {
      this.error.set(this.translate.instant('users.create.no_role_error'));
    }
  }

  selectRole(role: SmpRole): void {
    this.draft.role = role;
    this.error.set(null);
    this.validationErrors.set([]);
  }

  createAndContinue(): void {
    this.createUser(false);
  }

  createAndRedirect(): void {
    this.createUser(true);
  }

  fieldError(field: UserCreateTextField): string | null {
    return this.fieldErrors()[field] ?? null;
  }

  fieldErrorId(field: UserCreateTextField): string {
    return `user-create-${field}-error`;
  }

  updateTextField(field: UserCreateTextField, value: string): void {
    this.draft[field] = value;
    this.clearFieldError(field);
    this.successMessage.set(null);
  }

  private clearFieldError(field: UserCreateTextField): void {
    this.fieldErrors.update((errors) => {
      if (!errors[field]) return errors;
      const next = { ...errors };
      delete next[field];
      return next;
    });
  }

  private createUser(redirect: boolean): void {
    const validation = this.validateDraft();
    this.fieldErrors.set(validation.fieldErrors);
    this.validationErrors.set(validation.globalErrors);
    if (Object.keys(validation.fieldErrors).length > 0 || validation.globalErrors.length > 0) {
      this.error.set(null);
      focusFirstError();
      return;
    }

    const request: AdminUserUpsertRequest = {
      username: this.draft.username.trim(),
      email: this.draft.email.trim(),
      fullName: this.draft.fullName.trim(),
      password: this.draft.password,
      role: this.draft.role,
      status: this.draft.status,
      gender: this.draft.gender,
      preferredLanguage: this.draft.preferredLanguage,
    };

    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    this.validationErrors.set([]);
    this.successMessage.set(null);

    this.adminUserIntentFactory.create(request);
    this.usersRepository.create(request).pipe(
      finalize(() => this.saving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        if (redirect) {
          this.router.navigate(['/app/users']);
        } else {
          this.successMessage.set(this.translate.instant('users.create.success_message', { username: request.username }));
          this.draft = this.emptyDraft();
          this.fieldErrors.set({});
          this.validationErrors.set([]);
        }
      },
      error: (err: unknown) => {
        this.error.set(parseError(err, this.translate.instant('users.create.create_error')));
      },
    });
  }

  private validateDraft(): UserCreateValidationResult {
    const fieldErrors: Partial<Record<UserCreateTextField, string>> = {};
    const globalErrors: string[] = [];

    if (!this.draft.fullName.trim()) {
      fieldErrors.fullName = this.translate.instant('users.create.err_full_name_required');
    }
    if (!this.draft.username.trim()) {
      fieldErrors.username = this.translate.instant('users.create.err_username_required');
    }
    if (!this.draft.email.trim()) {
      fieldErrors.email = this.translate.instant('users.create.err_email_required');
    }
    if (!this.draft.password || this.draft.password.length < 6) {
      fieldErrors.password = this.translate.instant('users.create.err_password_length');
    }
    if (!this.creatableRoles().some((role) => role.key === this.draft.role)) {
      globalErrors.push(this.translate.instant('users.create.err_role_not_allowed'));
    }
    return { fieldErrors, globalErrors };
  }

  private emptyDraft(): UserDraft {
    const firstRole = this.creatableRoles().at(0)?.key ?? 'AGENT';
    return {
      username: '',
      email: '',
      fullName: '',
      password: '',
      role: firstRole,
      status: 'active',
      gender: 'masculin',
      preferredLanguage: 'fr',
    };
  }
}

interface UserDraft {
  username: string;
  email: string;
  fullName: string;
  password: string;
  role: SmpRole;
  status: AdminUserStatus;
  gender: string;
  preferredLanguage: string;
}

type UserCreateTextField = 'fullName' | 'username' | 'email' | 'password';

interface UserCreateValidationResult {
  fieldErrors: Partial<Record<UserCreateTextField, string>>;
  globalErrors: string[];
}
