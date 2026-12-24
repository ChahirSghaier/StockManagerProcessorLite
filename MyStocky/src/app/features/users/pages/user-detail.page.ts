import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuditLog } from '../../../core/models/audit.model';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { SmpRole } from '../../../core/models/smp.types';
import { AuditRepository } from '../../../core/repositories/audit.repository';
import { PackAccessService } from '../../../core/services/pack-access.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { StatusBadgeComponent, type StatusTone } from '../../../shared/ui/status-badge.component';
import { SmpAuditPipe } from '../../../shared/pipes/smp-audit.pipe';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { AdminUserRepository } from '../data/admin-user.repository';
import { AdminUserIntentFactory } from '../services/admin-user-intent.factory';
import { AdminUser, AdminUserStatus, AdminUserUpsertRequest } from '../models/admin-user.model';
import { parseError } from '../../../core/utils/store-error.util';

interface EditUserDraft {
  username: string;
  email: string;
  fullName: string;
  role: string;
  status: AdminUserStatus;
  gender: string;
  preferredLanguage: string;
}

@Component({
  selector: 'app-user-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, SkeletonListComponent, TranslatePipe, StatusBadgeComponent, SmpAuditPipe, SmpEnumPipe],
  template: `
    <app-page-header
      [eyebrow]="'users.detail.eyebrow' | translate"
      [title]="user()?.fullName || ('users.detail.title_fallback' | translate)"
      [description]="'users.detail.description' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/users">{{ 'users.detail.back_btn' | translate }}</a>
      <button class="smp-action-secondary" type="button" (click)="loadAll()" [disabled]="loading()">{{ 'users.detail.refresh_btn' | translate }}</button>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />

    <section class="kpi-row" *ngIf="!loading() && user() as current">
      <app-kpi-card [label]="'users.detail.kpi_role' | translate" [value]="current.role | smpEnum:'role'" [hint]="'users.detail.kpi_role_hint' | translate" trend="access" tone="primary" />
      <app-kpi-card [label]="'users.detail.kpi_status' | translate" [value]="current.status | smpEnum:'status'" [hint]="'users.detail.kpi_status_hint' | translate" trend="security" [tone]="current.status === 'active' ? 'success' : 'danger'" />
      <app-kpi-card [label]="'users.detail.kpi_audit_ok' | translate" [value]="String(auditSuccessCount())" [hint]="'users.detail.kpi_audit_ok_hint' | translate" trend="trace" tone="success" />
      <app-kpi-card [label]="'users.detail.kpi_audit_alerts' | translate" [value]="String(auditAlertCount())" [hint]="'users.detail.kpi_audit_alerts_hint' | translate" trend="risk" [tone]="auditAlertCount() ? 'danger' : 'primary'" />
    </section>

    <section class="workspace" *ngIf="!loading() && user() as current">
      <article class="smp-card identity-card">
        <img [src]="roleIcon(current.role)" class="user-detail-avatar" alt="" aria-hidden="true" />
        <div>
          <div class="user-detail-badges">
            <span class="users-role-badge" [ngClass]="roleTone(current.role)">{{ current.role | smpEnum:'role' }}</span>
            <app-status-badge [label]="current.status | smpEnum:'status'" [tone]="statusToneValue(current.status)"></app-status-badge>
          </div>
          <h3>{{ current.fullName || current.username }}</h3>
          <p>{{ current.email }} - {{ current.username }}</p>
        </div>
        <div class="identity-actions">
          <button class="smp-action-secondary" type="button" [disabled]="saving()" (click)="exportUserAudit('PDF')">{{ 'users.detail.export_pdf_btn' | translate }}</button>
          <button class="smp-action-secondary" type="button" [disabled]="saving()" (click)="exportUserAudit('EXCEL')">{{ 'users.detail.export_excel_btn' | translate }}</button>
          <button class="smp-action-secondary" type="button" [disabled]="saving()" (click)="toggleStatus(current)">
            {{ current.status === 'active' ? ('users.detail.suspend_btn' | translate) : ('users.detail.activate_btn' | translate) }}
          </button>
        </div>
      </article>

      <article class="smp-card edit-card">
        <div class="section-head">
          <div>
            <span class="smp-pill">{{ 'users.detail.edit_pill' | translate }}</span>
            <h3>{{ 'users.detail.edit_title' | translate }}</h3>
            <p>{{ 'users.detail.edit_desc' | translate }}</p>
          </div>
          <strong>{{ editDraft.role | smpEnum:'role' }}</strong>
        </div>

        <div class="form-grid">
          <label>
            <span>{{ 'users.detail.full_name_label' | translate }}</span>
            <input [(ngModel)]="editDraft.fullName" name="fullName" />
          </label>
          <label>
            <span>{{ 'users.detail.username_label' | translate }}</span>
            <input [(ngModel)]="editDraft.username" name="username" />
          </label>
          <label>
            <span>{{ 'users.detail.email_label' | translate }}</span>
            <input type="email" [(ngModel)]="editDraft.email" name="email" />
          </label>
          <label>
            <span>{{ 'users.detail.role_label' | translate }}</span>
            <select [(ngModel)]="editDraft.role" name="role" (change)="syncRoleWithPack()">
              <option *ngIf="isRetiredRole(current.role)" [value]="editDraft.role" disabled>{{ current.role | smpEnum:'role' }}</option>
              <option *ngFor="let role of roleChoices(); trackBy: trackByIndex" [value]="role.key">{{ role.label }}</option>
            </select>
          </label>
          <label>
            <span>{{ 'users.detail.status_label' | translate }}</span>
            <select [(ngModel)]="editDraft.status" name="status">
              <option value="active">{{ 'users.detail.status_active' | translate }}</option>
              <option value="suspended">{{ 'users.detail.status_suspended' | translate }}</option>
              <option value="disabled">{{ 'users.detail.status_disabled' | translate }}</option>
            </select>
          </label>
          <label>
            <span>{{ 'users.gender' | translate }}</span>
            <select [(ngModel)]="editDraft.gender" name="gender">
              <option value="masculin">{{ 'users.gender_masculin' | translate }}</option>
              <option value="feminin">{{ 'users.gender_feminin' | translate }}</option>
            </select>
          </label>
          <label>
            <span>{{ 'users.preferredLanguage' | translate }}</span>
            <select [(ngModel)]="editDraft.preferredLanguage" name="preferredLanguage">
              <option value="fr">{{ 'language.fr' | translate }}</option>
              <option value="en">{{ 'language.en' | translate }}</option>
              <option value="ar">{{ 'language.ar' | translate }}</option>
            </select>
          </label>
        </div>

        <p class="pack-help" *ngIf="isRetiredRole(current.role)">{{ 'users.detail.retired_role_notice' | translate }}</p>

        <p class="error" *ngIf="error()">{{ error() }}</p>
        <div class="actions">
          <button class="smp-action-secondary" type="button" (click)="resetDraft(current)">{{ 'users.detail.cancel_btn' | translate }}</button>
          <button class="smp-action-primary" type="button" [disabled]="saving()" (click)="saveUser(current)">{{ 'users.detail.save_btn' | translate }}</button>
        </div>
      </article>

      <article class="smp-card password-card">
        <div class="section-head">
          <div>
            <span class="smp-pill">{{ 'users.detail.security_pill' | translate }}</span>
            <h3>{{ 'users.detail.security_title' | translate }}</h3>
            <p>{{ 'users.detail.security_desc' | translate }}</p>
          </div>
          <strong>{{ 'users.management.role_admin' | translate }}</strong>
        </div>

        <div class="form-grid compact">
          <label>
            <span>{{ 'users.detail.new_password_label' | translate }}</span>
            <input type="password" [(ngModel)]="resetPasswordValue" name="resetPasswordValue" [placeholder]="'users.detail.password_ph' | translate" />
          </label>
          <button class="smp-action-primary" type="button" [disabled]="saving()" (click)="resetPassword(current)">{{ 'users.detail.reset_password_btn' | translate }}</button>
        </div>
      </article>

      <article class="smp-card audit-card">
        <div class="section-head">
          <div>
            <span class="smp-pill">{{ 'users.detail.audit_pill' | translate }}</span>
            <h3>{{ 'users.detail.audit_title' | translate }}</h3>
          </div>
          <small>{{ audits().totalElements }} {{ 'users.detail.audit_count' | translate }}</small>
        </div>

        <div class="audit-list user-detail-table" *ngIf="audits().content.length; else emptyAudits">
          <div class="audit-row table-head">
            <span>{{ 'users.detail.col_action' | translate }}</span>
            <span>{{ 'users.detail.col_context' | translate }}</span>
            <span>{{ 'users.detail.col_date' | translate }}</span>
            <span>{{ 'users.detail.col_status' | translate }}</span>
          </div>
          <div class="audit-row" *ngFor="let item of audits().content; trackBy: trackByIndex">
            <b>{{ (item.action || 'ACTION') | smpAudit:'action' }}</b>
            <div>
              <strong>{{ (item.entityType || 'SMPL') | smpAudit:'entity' }}</strong>
              <span>{{ item.details ? (item.details | smpAudit:'details') : ('users.detail.audited_action' | translate) }}</span>
            </div>
            <span>{{ item.timestamp | date: 'short' }}</span>
            <span [class.success]="item.status === 'SUCCESS'" [class.danger]="item.status && item.status !== 'SUCCESS'">{{ (item.status | smpEnum:'status') || '-' }}</span>
          </div>
        </div>

        <div class="audit-pagination" *ngIf="audits().totalPages > 1">
          <button class="smp-action-secondary" (click)="loadAudits(audits().page - 1)" [disabled]="!audits().hasPrevious">{{ 'users.detail.audit_prev' | translate }}</button>
          <span>{{ audits().page + 1 }} / {{ audits().totalPages }}</span>
          <button class="smp-action-secondary" (click)="loadAudits(audits().page + 1)" [disabled]="!audits().hasNext">{{ 'users.detail.audit_next' | translate }}</button>
        </div>

        <ng-template #emptyAudits>
          <app-empty-state icon="AUD" [title]="'users.detail.no_audit_title' | translate" [description]="'users.detail.no_audit_desc' | translate" />
        </ng-template>
      </article>
    </section>
  `,
  styles: [
    `
      .kpi-row { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:14px; margin-bottom:16px; }
      .workspace { display:grid; grid-template-columns:minmax(0,1fr) minmax(360px,.75fr); gap:var(--smp-space-4); align-items:start; }
      .smp-card { padding:18px; }
      .identity-card { grid-column:1 / -1; display:grid; grid-template-columns:auto 1fr auto; gap:14px; align-items:center; }
      .insight-card { grid-column:1 / -1; display:grid; gap:14px; }
      .insight-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; }
      .insight-grid div { display:grid; gap:5px; border:1px solid var(--smp-border); border-radius:16px; padding:var(--smp-space-3); background:var(--smp-surface-soft); }
      .insight-grid b { font-size:1.25rem; color:var(--smp-role-accent,var(--smp-primary)); }
      .insight-grid span { color:var(--smp-muted); font-weight:800; line-height:1.35; }
      .user-detail-avatar { width:62px; height:62px; border-radius:22px; object-fit:contain; }
      h3 { margin:8px 0 5px; font-size:var(--smp-text-xl); letter-spacing:-.04em; }
      p, small { margin:0; color:var(--smp-muted); line-height:1.55; }
      .identity-actions, .actions { display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap; }
      .section-head { display:flex; justify-content:space-between; align-items:start; gap:14px; }
      .section-head>strong { border-radius:999px; padding:8px 11px; background:var(--smp-role-soft,var(--smp-primary-soft)); color:var(--smp-role-accent,var(--smp-primary)); white-space:nowrap; }
      h4 { margin:0 0 5px; font-size:1.05rem; letter-spacing:-.03em; }
      .form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:11px; margin-top:14px; }
      .form-grid.compact { grid-template-columns:1fr auto; align-items:end; }
      label { display:grid; gap:7px; font-weight:850; }
      label span { color:var(--smp-muted); font-size:.82rem; }
      input, select { width:100%; border:1px solid var(--smp-border); background:var(--smp-surface-soft); color:var(--smp-text); border-radius:15px; padding:var(--smp-space-3); outline:0; font-weight:800; }
      .error, .pack-help { border-radius:15px; padding:11px 12px; margin-top:12px; font-weight:800; }
      .error { background:var(--smp-danger-soft); color:var(--smp-danger); }
      .pack-help { background:var(--smp-warning-soft); color:var(--smp-warning); }
      button[disabled] { opacity:.55; cursor:not-allowed; }
      .register-current { display:grid; grid-template-columns:1fr auto; gap:var(--smp-space-2) var(--smp-space-3); align-items:center; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:16px; padding:13px; margin-top:14px; }
      .register-current span { color:var(--smp-muted); }
      .session-warning { grid-column:1 / -1; color:var(--smp-warning) !important; background:var(--smp-warning-soft); border-radius:12px; padding:8px 10px; font-weight:900; }
      .transfer-panel { display:grid; gap:var(--smp-space-3); margin-top:14px; border:1px solid color-mix(in srgb, var(--smp-violet) 26%, var(--smp-border)); background:var(--smp-violet-soft); border-radius:18px; padding:13px; }
      .session-list, .audit-list { display:grid; gap:9px; margin-top:14px; }
      .session-row, .audit-row { display:grid; grid-template-columns:auto 1fr auto auto; gap:10px; align-items:center; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:16px; padding:var(--smp-space-3); }
      .session-row b, .audit-row b { justify-self:start; border-radius:999px; padding:7px 9px; font-size:var(--smp-text-xs); background:var(--smp-primary-soft); color:var(--smp-primary); }
      .session-row b.open { background:var(--smp-success-soft); color:var(--smp-success); }
      .session-row b.pending_approval { background:var(--smp-warning-soft); color:var(--smp-warning); }
      .session-row b.closed { background:var(--smp-muted-soft, var(--smp-surface)); color:var(--smp-muted); }
      .session-row span, .audit-row span { color:var(--smp-muted); }
      .audit-row .success { color:var(--smp-success); font-weight:900; }
      .audit-row .danger { color:var(--smp-danger); font-weight:900; }
      .audit-pagination { display:flex; justify-content:space-between; align-items:center; margin-top:14px; padding-top:14px; border-top:1px solid var(--smp-border); }
      .audit-pagination span { font-weight:800; color:var(--smp-muted); }
      @media(max-width:1220px) { .workspace, .kpi-row, .identity-card, .insight-grid, .session-row, .audit-row, .form-grid.compact, .register-current { grid-template-columns:1fr; } .identity-actions, .actions { justify-content:flex-start; } .section-head { display:grid; } }
      @media(max-width:760px) { .form-grid { grid-template-columns:1fr; } }
    `,
  ],
})
export class UserDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly usersRepository = inject(AdminUserRepository);
  private readonly adminUserIntentFactory = inject(AdminUserIntentFactory);
  private readonly auditRepository = inject(AuditRepository);
  readonly packAccess = inject(PackAccessService);
  private readonly translate = inject(TranslateService);
  readonly currencySvc = inject(CurrencyService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly trackByIndex = (i: number) => i;

  readonly user = signal<AdminUser | null>(null);
  readonly audits = signal<PagedResponse<AuditLog>>(EMPTY_PAGE as PagedResponse<AuditLog>);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  editDraft: EditUserDraft = this.emptyDraft();
  resetPasswordValue = '';

  readonly roleChoices = computed(() => this.packAccess.visibleRoles());
  readonly auditSuccessCount = computed(() => this.audits().content.filter((item) => String(item.status || '').toUpperCase() === 'SUCCESS').length);
  readonly auditAlertCount = computed(() => this.audits().content.filter((item) => {
    const status = String(item.status || '').toUpperCase();
    return Boolean(status && status !== 'SUCCESS');
  }).length);

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    const userId = this.route.snapshot.paramMap.get('userId') || '';
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      user: this.usersRepository.getById(userId).pipe(catchError(() => of(null))),
      audits: this.auditRepository.list({ userId, page: 0, pageSize: 8 }).pipe(catchError(() => of(EMPTY_PAGE as PagedResponse<AuditLog>))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ user, audits }) => {
        this.user.set(user);
        this.audits.set(audits);
        if (user) {
          this.resetDraft(user);
        } else {
          this.error.set(this.translate.instant('users.detail.user_not_found'));
        }
      });
  }

  loadAudits(page: number): void {
    const userId = this.user()?.id;
    if (!userId) return;

    this.auditRepository.list({ userId, page, pageSize: 8 }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (audits) => this.audits.set(audits),
    });
  }

  saveUser(user: AdminUser): void {
    const validation = this.validateDraft();
    if (validation) {
      this.error.set(validation);
      return;
    }

    const request: AdminUserUpsertRequest = {
      username: this.editDraft.username.trim(),
      email: this.editDraft.email.trim(),
      fullName: this.editDraft.fullName.trim(),
      role: this.editDraft.role,
      status: this.editDraft.status,
      gender: this.editDraft.gender,
      preferredLanguage: this.editDraft.preferredLanguage,
    };

    this.saving.set(true);
    this.error.set(null);
    this.adminUserIntentFactory.update(user.id, request);
    this.usersRepository
      .update(user.id, request)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.toast.success(this.translate.instant('users.detail.save_success'));
          this.user.set(updated);
          this.resetDraft(updated);
        },
        error: (err: unknown) => this.error.set(parseError(err, this.translate.instant('users.detail.update_rejected'))),
      });
  }

  resetPassword(user: AdminUser): void {
    if (!this.resetPasswordValue || this.resetPasswordValue.length < 6) {
      this.error.set(this.translate.instant('users.detail.password_length_error'));
      return;
    }

    const request: AdminUserUpsertRequest = {
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      password: this.resetPasswordValue,
      role: this.normalizeRoleValue(user.role),
      status: this.normalizeStatus(user.status),
      gender: user.gender || 'masculin',
      preferredLanguage: user.preferredLanguage || 'fr',
    };

    this.saving.set(true);
    this.error.set(null);
    this.adminUserIntentFactory.update(user.id, request);
    this.usersRepository
      .update(user.id, request)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.toast.success(this.translate.instant('users.detail.password_reset_success'));
          this.user.set(updated);
          this.resetPasswordValue = '';
        },
        error: (err: unknown) => this.error.set(parseError(err, this.translate.instant('users.detail.password_reset_error'))),
      });
  }

  exportUserAudit(format: 'PDF' | 'EXCEL'): void {
    const user = this.user();
    if (!user) {
      return;
    }

    this.auditRepository.export({ userId: user.id, limit: 500 }, format).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (blob) => this.downloadBlob(blob, `smp-audit-${user.username}.${format === 'PDF' ? 'pdf' : 'xlsx'}`),
      error: (err: unknown) => this.error.set(parseError(err, this.translate.instant('users.detail.export_error'))),
    });
  }

  toggleStatus(user: AdminUser): void {
    const nextStatus: AdminUserStatus = user.status === 'active' ? 'suspended' : 'active';
    this.saving.set(true);
    this.adminUserIntentFactory.updateStatus(user.id, nextStatus);
    this.usersRepository
      .updateStatus(user.id, nextStatus)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.toast.success(this.translate.instant('users.detail.status_change_success'));
          this.user.set(updated);
          this.resetDraft(updated);
        },
        error: (err: unknown) => this.error.set(parseError(err, this.translate.instant('users.detail.status_change_error'))),
      });
  }

  resetDraft(user: AdminUser): void {
    this.editDraft = {
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: this.normalizeRoleValue(user.role),
      status: this.normalizeStatus(user.status),
      gender: user.gender || 'masculin',
      preferredLanguage: user.preferredLanguage || 'fr',
    };
    this.error.set(null);
  }

  syncRoleWithPack(): void {
    if (!this.roleChoices().some((role) => role.key === this.editDraft.role)) {
      this.editDraft.role = 'AGENT';
    }
  }

  roleIcon(role: string): string {
    const normalized = this.normalizeRole(role);
    if (normalized === 'ADMIN') {
      return 'assets/files/admin.svg';
    }
    return 'assets/files/agent.svg';
  }

  roleTone(role: string): Record<string, boolean> {
    const normalized = this.normalizeRole(role);
    return {
      admin: normalized === 'ADMIN',
      agent: normalized === 'AGENT',
    };
  }

  statusToneValue(status?: string): StatusTone {
    const normalized = this.normalizeStatus(status);
    if (normalized === 'suspended') return 'warning';
    if (normalized === 'disabled') return 'danger';
    return 'success';
  }

  statusTone(status?: string): Record<string, boolean> {
    const normalized = this.normalizeStatus(status);
    return {
      active: normalized === 'active',
      suspended: normalized === 'suspended',
      disabled: normalized === 'disabled',
      inactive: normalized === 'disabled',
    };
  }

  sessionTone(status?: string): Record<string, boolean> {
    const normalized = String(status || '').toLowerCase();
    return {
      open: normalized === 'open',
      pending_approval: normalized === 'pending_approval',
      closed: normalized === 'closed',
    };
  }

  normalizeStatus(status?: string): AdminUserStatus {
    const normalized = String(status || 'active').toLowerCase();
    if (normalized === 'suspended') {
      return 'suspended';
    }
    if (normalized === 'disabled' || normalized === 'inactive') {
      return 'disabled';
    }
    return 'active';
  }

  normalizeRole(role: string): SmpRole {
    const normalized = String(role || 'AGENT').toUpperCase();
    return normalized === 'ADMIN' ? normalized : 'AGENT';
  }

  isRetiredRole(role?: string): boolean {
    return String(role || '').toUpperCase() === 'CAISSIER';
  }

  private normalizeRoleValue(role?: string): string {
    return String(role || 'AGENT').toUpperCase();
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  private validateDraft(): string | null {
    if (!this.editDraft.fullName.trim() || !this.editDraft.username.trim() || !this.editDraft.email.trim()) {
      return this.translate.instant('users.detail.err_required_fields');
    }
    const preservingRetiredRole = this.isRetiredRole(this.user()?.role)
      && this.isRetiredRole(this.editDraft.role);
    if (!preservingRetiredRole && !this.roleChoices().some((role) => role.key === this.editDraft.role)) {
      return this.translate.instant('users.detail.err_role_not_allowed');
    }
    return null;
  }

  private emptyDraft(): EditUserDraft {
    return {
      username: '',
      email: '',
      fullName: '',
      role: 'AGENT',
      status: 'active',
      gender: 'masculin',
      preferredLanguage: 'fr',
    };
  }

  private downloadBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected readonly String = String;
}
