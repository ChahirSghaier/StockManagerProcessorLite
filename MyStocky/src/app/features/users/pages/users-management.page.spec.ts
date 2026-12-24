import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY, of } from 'rxjs';
import { ToastService } from '../../../core/services/toast.service';
import { AdminUserRepository } from '../data/admin-user.repository';
import { AdminUserIntentFactory } from '../services/admin-user-intent.factory';
import { AdminUserStore } from '../stores/admin-user.store';
import { UsersManagementPage } from './users-management.page';

describe('UsersManagementPage filters', () => {
  let fixture: ComponentFixture<UsersManagementPage>;
  let updateQuery: jasmine.Spy;
  let reload: jasmine.Spy;

  beforeEach(async () => {
    updateQuery = jasmine.createSpy('updateQuery');
    reload = jasmine.createSpy('reload');

    await TestBed.configureTestingModule({
      imports: [UsersManagementPage],
      providers: [
        provideRouter([]),
        {
          provide: AdminUserStore,
          useValue: {
            users: () => [],
            loading: () => false,
            totalElements: () => 0,
            totalPages: () => 1,
            query: () => ({ page: 0, pageSize: 20 }),
            reload,
            updateQuery,
          },
        },
        { provide: AdminUserRepository, useValue: { updateStatus: jasmine.createSpy('updateStatus') } },
        { provide: AdminUserIntentFactory, useValue: { updateStatus: jasmine.createSpy('updateStatus') } },
        { provide: ToastService, useValue: { success: jasmine.createSpy('success'), error: jasmine.createSpy('error') } },
        {
          provide: TranslateService,
          useValue: {
            currentLang: 'en',
            onLangChange: EMPTY,
            onTranslationChange: EMPTY,
            onFallbackLangChange: EMPTY,
            get: (key: string) => of(key),
            instant: (key: string) => key,
            getParsedResult: (key: string) => key,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UsersManagementPage);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('announces role and status filter groups and their selected choices', () => {
    const groups = fixture.nativeElement.querySelectorAll('.filter-group[role="group"]') as NodeListOf<HTMLElement>;
    const pressed = fixture.nativeElement.querySelectorAll('.filter-pills button[aria-pressed="true"]') as NodeListOf<HTMLButtonElement>;

    expect(groups.length).toBe(2);
    expect(groups[0].getAttribute('aria-label')).toBe('users.management.filter_role');
    expect(groups[1].getAttribute('aria-label')).toBe('users.management.filter_status');
    expect(pressed.length).toBe(2);
  });

  it('keeps role and status filters independent when the user selects them', () => {
    const buttons = fixture.nativeElement.querySelectorAll('.filter-group button') as NodeListOf<HTMLButtonElement>;
    buttons[1].click();
    buttons[5].click();

    expect(updateQuery).toHaveBeenCalledWith(jasmine.objectContaining({ page: 0, role: 'ADMIN' }));
    expect(updateQuery).toHaveBeenCalledWith(jasmine.objectContaining({ page: 0, status: 'suspended' }));
    expect(reload).toHaveBeenCalledTimes(3); // initial page load plus the two filter changes
  });
});
