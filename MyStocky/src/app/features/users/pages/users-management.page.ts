import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { SmpRole } from '../../../core/models/smp.types';
import { ToastService } from '../../../core/services/toast.service';

import { BusinessSearchToolbarComponent } from '../../../shared/business-search/business-search-toolbar.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { StatusBadgeComponent, type StatusTone } from '../../../shared/ui/status-badge.component';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { AdminUserStore } from '../stores/admin-user.store';
import { AdminUserRepository } from '../data/admin-user.repository';
import { AdminUserIntentFactory } from '../services/admin-user-intent.factory';
import { AdminUser, AdminUserStatus } from '../models/admin-user.model';

@Component({
  selector: 'app-users-management-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, SkeletonListComponent, ConfirmModalComponent, TranslatePipe, StatusBadgeComponent, SmpEnumPipe, BusinessSearchToolbarComponent],
  template: `
    <app-page-header
      [eyebrow]="'users.management.eyebrow' | translate"
      [title]="'users.management.title' | translate"
      [description]="'users.management.description' | translate"
    >
      <button class="smp-action-secondary" type="button" (click)="store.reload()" [disabled]="store.loading()">{{ 'users.management.refresh_btn' | translate }}</button>
      <a class="smp-action-primary" routerLink="/app/users/create">{{ 'users.management.new_account_btn' | translate }}</a>
    </app-page-header>

    <section class="users-kpi-row">
      <app-kpi-card [label]="'users.management.kpi_users' | translate" [value]="userCount()" [hint]="'users.management.kpi_users_hint' | translate" trend="annuaire" tone="primary" />
      <app-kpi-card [label]="'users.management.kpi_active' | translate" [value]="activeUserCount()" [hint]="'users.management.kpi_active_hint' | translate" trend="present" tone="success" />
      <app-kpi-card [label]="'users.management.kpi_suspended' | translate" [value]="suspendedUserCount()" [hint]="'users.management.kpi_suspended_hint' | translate" trend="controle" tone="warning" />
    </section>

    <section class="users-layout">
      <article class="smp-card users-directory-card">
        <div class="users-section-head">
          <div>
            <span class="smp-pill">{{ 'users.management.directory_pill' | translate }}</span>
            <h3>{{ 'users.management.directory_title' | translate }}</h3>
            <p>{{ 'users.management.directory_desc' | translate }}</p>
          </div>
        </div>

        <div class="filter-pills">
          <div class="filter-group" role="group" [attr.aria-label]="'users.management.filter_role' | translate">
            <button type="button" [class.active]="roleFilter() === ''" [attr.aria-pressed]="roleFilter() === ''" (click)="setRoleFilter('')">{{ 'users.management.filter_all' | translate }}</button>
            <button type="button" [class.active]="roleFilter() === 'ADMIN'" [attr.aria-pressed]="roleFilter() === 'ADMIN'" (click)="setRoleFilter('ADMIN')">{{ 'users.management.role_admin' | translate }}</button>
            <button type="button" [class.active]="roleFilter() === 'AGENT'" [attr.aria-pressed]="roleFilter() === 'AGENT'" (click)="setRoleFilter('AGENT')">{{ 'users.management.role_agent' | translate }}</button>
          </div>
          <div class="filter-group" role="group" [attr.aria-label]="'users.management.filter_status' | translate">
            <button type="button" [class.active]="statusFilter() === ''" [attr.aria-pressed]="statusFilter() === ''" (click)="setStatusFilter('')">{{ 'users.management.filter_all' | translate }}</button>
            <button type="button" [class.active]="statusFilter() === 'active'" [attr.aria-pressed]="statusFilter() === 'active'" (click)="setStatusFilter('active')">{{ 'users.management.status_active' | translate }}</button>
            <button type="button" [class.active]="statusFilter() === 'suspended'" [attr.aria-pressed]="statusFilter() === 'suspended'" (click)="setStatusFilter('suspended')">{{ 'users.management.status_suspended' | translate }}</button>
            <button type="button" [class.active]="statusFilter() === 'disabled'" [attr.aria-pressed]="statusFilter() === 'disabled'" (click)="setStatusFilter('disabled')">{{ 'users.management.status_disabled' | translate }}</button>
          </div>
        </div>

        <app-business-search-toolbar
          [searchTerm]="search()"
          [totalElements]="store.totalElements()"
          [totalPages]="store.totalPages()"
          [page]="store.query().page"
          [pageSize]="store.query().pageSize"
          [placeholder]="'users.management.search_ph' | translate"
          (searchChange)="onSearch($event)"
          (pageChange)="changePage($event)"
        />

        <app-skeleton-list *ngIf="store.loading()" [rows]="6" />

        <div class="users-table" *ngIf="!store.loading() && store.users().length; else emptyUsers">
          <div class="users-row users-row-head">
            <span>{{ 'users.management.col_user' | translate }}</span>
            <span>{{ 'users.management.col_role' | translate }}</span>
            <span>{{ 'users.management.col_status' | translate }}</span>
            <span>{{ 'users.management.col_access' | translate }}</span>
            <span>{{ 'users.management.col_actions' | translate }}</span>
          </div>

          <div class="users-row" *ngFor="let user of store.users(); trackBy: trackByIndex">
            <div class="users-identity-cell">
              <img [src]="roleIcon(user.role)" class="user-list-icon" alt="" aria-hidden="true" />
              <div>
                <strong>{{ user.fullName || user.username }}</strong>
                <span>{{ user.username }} - {{ user.email }}</span>
              </div>
            </div>

            <span class="users-role-badge" [ngClass]="roleTone(user.role)">{{ user.role | smpEnum:'role' }}</span>

            <div class="users-status-cell">
              <app-status-badge [label]="user.status | smpEnum:'status'" [tone]="statusToneValue(user.status)"></app-status-badge>
              <small>{{ statusHint(user.status) }}</small>
            </div>

            <div class="users-access-cell">
              <strong>{{ accessTitle(user) }}</strong>
              <span>{{ user.lastLogin ? (user.lastLogin | date: 'short') : ('users.management.never_connected' | translate) }}</span>
            </div>

            <div class="users-row-actions">
              <a class="smp-action-secondary" [routerLink]="['/app/users', user.id]">{{ 'users.management.open_btn' | translate }}</a>
              <button class="smp-action-secondary" type="button" [disabled]="saving()" (click)="promptToggleStatus(user)">
                {{ normalizeStatus(user.status) === 'active' ? ('users.management.suspend_btn' | translate) : ('users.management.activate_btn' | translate) }}
              </button>
            </div>
          </div>
        </div>

        <ng-template #emptyUsers>
          <app-empty-state
            *ngIf="!store.loading()"
            icon="USR"
            [title]="'users.management.empty_title' | translate"
            [description]="'users.management.empty_desc' | translate"
          />
        </ng-template>
      </article>

    </section>

    <app-confirm-modal
      [isOpen]="showStatusModal()"
      [title]="statusModalTitle()"
      [message]="statusModalMessage()"
      tone="warning"
      [confirmLabel]="statusModalConfirmLabel()"
      [cancelLabel]="'users.management.cancel_label' | translate"
      [processing]="saving()"
      (confirm)="confirmToggle()"
      (cancel)="cancelToggle()"
    />
  `,
  styles: [
    `
      .user-list-icon { width:36px; height:36px; border-radius:11px; object-fit:contain; }
      .filter-pills { display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; margin-bottom:16px; }
      .filter-group { display:flex; flex-wrap:wrap; gap:6px; }
      .filter-pills button { box-sizing:border-box; min-width:44px; min-height:40px; padding:7px 12px; border:1px solid var(--smp-border); border-radius:999px; background:var(--smp-surface); color:var(--smp-muted); font-weight:700; font-size:.875rem; line-height:1.25; cursor:pointer; transition:color .15s,background .15s,border-color .15s; }
      .filter-pills button.active { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
      .filter-pills button:hover:not(.active) { border-color:var(--smp-primary); color:var(--smp-primary); }
      .filter-pills button:focus-visible { outline:2px solid var(--smp-focus-ring,var(--smp-primary)); outline-offset:2px; }
      @media (max-width:860px) { .filter-pills button { min-height:44px; } }
    `,
  ],
})
export class UsersManagementPage implements OnInit {
  readonly store = inject(AdminUserStore);
  private readonly usersRepository = inject(AdminUserRepository);
  private readonly adminUserIntentFactory = inject(AdminUserIntentFactory);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly trackByIndex = (i: number) => i;

  readonly saving = signal(false);
  readonly showStatusModal = signal(false);
  readonly userToToggle = signal<AdminUser | null>(null);

  readonly search = signal('');
  readonly roleFilter = signal('');
  readonly statusFilter = signal('');

  ngOnInit(): void {
    this.store.reload();
  }

  onSearch(term: string): void {
    this.search.set(term);
    this.syncQueryAndLoad(0);
  }

  changePage(page: number): void {
    this.syncQueryAndLoad(page);
  }

  setRoleFilter(role: string): void {
    this.roleFilter.set(role);
    this.syncQueryAndLoad(0);
  }

  setStatusFilter(status: string): void {
    this.statusFilter.set(status);
    this.syncQueryAndLoad(0);
  }

  private syncQueryAndLoad(page: number): void {
    this.store.updateQuery({
      page,
      search: this.search() || undefined,
      role: this.roleFilter() || undefined,
      status: this.statusFilter() || undefined,
    });
    this.store.reload();
  }

  promptToggleStatus(user: AdminUser): void {
    this.userToToggle.set(user);
    this.showStatusModal.set(true);
  }

  cancelToggle(): void {
    this.showStatusModal.set(false);
    this.userToToggle.set(null);
  }

  confirmToggle(): void {
    const user = this.userToToggle();
    if (!user) return;

    const nextStatus: AdminUserStatus = this.normalizeStatus(user.status) === 'active' ? 'suspended' : 'active';
    this.saving.set(true);
    this.adminUserIntentFactory.updateStatus(user.id, nextStatus);
    this.usersRepository.updateStatus(user.id, nextStatus).pipe(
      finalize(() => this.saving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.store.reload();
        this.cancelToggle();
        this.toast.success(this.translate.instant('users.management.toggle_status_success'));
      },
      error: () => {
        this.cancelToggle();
        this.toast.error(this.translate.instant('users.management.toggle_status_error'));
      },
    });
  }

  statusModalTitle(): string {
    const user = this.userToToggle();
    if (!user) return this.translate.instant('users.management.modal_confirmation');
    const isActivating = this.normalizeStatus(user.status) !== 'active';
    return isActivating ? this.translate.instant('users.management.modal_activate_title') : this.translate.instant('users.management.modal_suspend_title');
  }

  statusModalMessage(): string {
    const user = this.userToToggle();
    if (!user) return '';
    const isActivating = this.normalizeStatus(user.status) !== 'active';
    const username = user.fullName || user.username;
    if (isActivating) {
      return this.translate.instant('users.management.modal_activate_message', { username });
    }
    return this.translate.instant('users.management.modal_suspend_message', { username });
  }

  statusModalConfirmLabel(): string {
    const user = this.userToToggle();
    if (!user) return this.translate.instant('users.management.modal_confirm');
    return this.normalizeStatus(user.status) !== 'active' ? this.translate.instant('users.management.modal_yes_activate') : this.translate.instant('users.management.modal_yes_suspend');
  }

  userCount(): string {
    return String(this.store.totalElements());
  }

  activeUserCount(): string {
    return String(this.store.users().filter((user) => this.normalizeStatus(user.status) === 'active').length);
  }

  suspendedUserCount(): string {
    return String(this.store.users().filter((user) => this.normalizeStatus(user.status) === 'suspended').length);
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

  statusHint(status?: string): string {
    const normalized = this.normalizeStatus(status);
    if (normalized === 'suspended') {
      return this.translate.instant('users.management.hint_suspended');
    }
    if (normalized === 'disabled') {
      return this.translate.instant('users.management.hint_disabled');
    }
    return this.translate.instant('users.management.hint_active');
  }

  statusToneValue(status?: string): StatusTone {
    const normalized = this.normalizeStatus(status);
    if (normalized === 'suspended') return 'warning';
    if (normalized === 'disabled') return 'danger';
    return 'success';
  }

  normalizeStatus(status?: string): string {
    return String(status || 'active').toLowerCase();
  }

  normalizeRole(role: string): SmpRole {
    const normalized = String(role || 'AGENT').toUpperCase();
    return normalized === 'ADMIN' ? normalized : 'AGENT';
  }

  accessTitle(user: AdminUser): string {
    if (this.isRetiredRole(user.role)) {
      return this.translate.instant('users.management.retired_role_access');
    }
    const role = this.normalizeRole(user.role);
    if (role === 'ADMIN') {
      return this.translate.instant('users.management.access_admin');
    }
    return this.translate.instant('users.management.access_agent');
  }

  private isRetiredRole(role?: string): boolean {
    return String(role || '').toUpperCase() === 'CAISSIER';
  }
}
