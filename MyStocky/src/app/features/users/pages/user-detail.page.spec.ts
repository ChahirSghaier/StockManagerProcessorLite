import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { AdminUserRepository } from '../data/admin-user.repository';
import { AdminUserIntentFactory } from '../services/admin-user-intent.factory';
import { AuditRepository } from '../../../core/repositories/audit.repository';
import { PackAccessService } from '../../../core/services/pack-access.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { UserDetailPage } from './user-detail.page';
import { AdminUser } from '../models/admin-user.model';
import { SmpRole } from '../../../core/models/smp.types';

const USER: AdminUser = {
  id: 'u-1',
  username: 'agent1',
  email: 'agent1@ex.com',
  fullName: 'Agent Un',
  role: 'AGENT',
  status: 'active',
  gender: 'masculin',
  preferredLanguage: 'fr',
};

function createPage() {
  const usersRepository = {
    getById: jasmine.createSpy('getById').and.returnValue(of(USER)),
    update: jasmine.createSpy('update').and.returnValue(of(USER)),
    updateStatus: jasmine.createSpy('updateStatus').and.returnValue(of(USER)),
  } as unknown as AdminUserRepository;
  const auditRepository = {
    list: jasmine.createSpy('list').and.returnValue(of({ content: [], totalElements: 0, totalPages: 0, page: 0, size: 8, hasNext: false, hasPrevious: false })),
    export: jasmine.createSpy('export'),
  } as unknown as AuditRepository;
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);

  TestBed.configureTestingModule({
    providers: [
      { provide: AdminUserRepository, useValue: usersRepository },
      { provide: AdminUserIntentFactory, useValue: { update: jasmine.createSpy('update'), updateStatus: jasmine.createSpy('updateStatus') } },
      { provide: AuditRepository, useValue: auditRepository },
      { provide: PackAccessService, useValue: { visibleRoles: () => [{ key: 'ADMIN', label: 'Admin' }, { key: 'AGENT', label: 'Agent' }] } },
      { provide: CurrencyService, useValue: { currency: 'TND', format: (v: number) => `${v}` } },
      { provide: ToastService, useValue: toast },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: (key: string) => (key === 'userId' ? 'u-1' : null) } } },
      },
      { provide: TranslateService, useValue: { instant: (k: string) => k } },
    ],
  });

  const page: UserDetailPage = TestBed.runInInjectionContext(() => new UserDetailPage());
  page.editDraft = { username: USER.username, email: USER.email, fullName: USER.fullName, role: USER.role as SmpRole, status: USER.status, gender: USER.gender || 'masculin', preferredLanguage: USER.preferredLanguage || 'fr' };
  return { page, usersRepository, toast };
}

describe('UserDetailPage (Lot E R31)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('announces a successful profile save with a toast', () => {
    const { page, usersRepository, toast } = createPage();
    (usersRepository.update as jasmine.Spy).and.returnValue(of(USER));

    page.saveUser(USER);

    expect(toast.success).toHaveBeenCalledWith('users.detail.save_success');
  });

  it('announces a successful password reset with a toast', () => {
    const { page, usersRepository, toast } = createPage();
    (usersRepository.update as jasmine.Spy).and.returnValue(of(USER));
    page.resetPasswordValue = 'nouveau-mot-de-passe';

    page.resetPassword(USER);

    expect(toast.success).toHaveBeenCalledWith('users.detail.password_reset_success');
    expect(page.resetPasswordValue).toBe('');
  });

  it('announces a successful status toggle with a toast', () => {
    const { page, usersRepository, toast } = createPage();
    (usersRepository.updateStatus as jasmine.Spy).and.returnValue(of({ ...USER, status: 'suspended' }));

    page.toggleStatus(USER);

    expect(toast.success).toHaveBeenCalledWith('users.detail.status_change_success');
  });

  it('does not announce a success toast when the mutation errors (inline feedback instead)', () => {
    const { page, usersRepository, toast } = createPage();
    (usersRepository.update as jasmine.Spy).and.returnValue(throwError(() => new Error('boom')));

    page.saveUser(USER);

    expect(toast.success).not.toHaveBeenCalled();
    expect(page.error()).toEqual(jasmine.any(String));
  });

  it('preserves a legacy retired role when editing an existing account', () => {
    const { page, usersRepository } = createPage();
    const legacyUser: AdminUser = { ...USER, role: 'CAISSIER' };
    (usersRepository.update as jasmine.Spy).and.returnValue(of(legacyUser));
    page.user.set(legacyUser);
    page.resetDraft(legacyUser);

    page.saveUser(legacyUser);

    expect(page.editDraft.role).toBe('CAISSIER');
    expect((usersRepository.update as jasmine.Spy).calls.mostRecent().args[1].role).toBe('CAISSIER');
  });
});
