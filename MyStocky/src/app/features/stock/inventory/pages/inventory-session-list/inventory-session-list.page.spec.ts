import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AuthSessionService } from '@core/services/auth-session.service';
import { ToastService } from '@core/services/toast.service';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { InventorySessionListPage } from './inventory-session-list.page';

describe('InventorySessionListPage role-aware actions', () => {
  let fixture: ComponentFixture<InventorySessionListPage>;
  let store: any;
  let router: Router;

  async function render(role: 'ADMIN' | 'AGENT'): Promise<HTMLElement> {
    store = {
      sessions: signal([]),
      filteredSessions: signal([]),
      loading: signal(false),
      saving: signal(false),
      actionError: signal(null),
      filters: signal({}),
      search: signal(''),
      pagination: signal({ page: 0, size: 20, total: 45 }),
      load: jasmine.createSpy('load'),
      setSearch: jasmine.createSpy('setSearch'),
      setFilters: jasmine.createSpy('setFilters'),
      setPage: jasmine.createSpy('setPage'),
      open: jasmine.createSpy('open').and.returnValue(of({})),
      cancel: jasmine.createSpy('cancel').and.returnValue(of({})),
    };

    await TestBed.configureTestingModule({
      imports: [InventorySessionListPage, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: InventorySessionStore, useValue: store },
        { provide: AuthSessionService, useValue: { role: signal(role) } },
        { provide: ToastService, useValue: { success: jasmine.createSpy('success'), error: jasmine.createSpy('error') } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InventorySessionListPage);
    fixture.detectChanges();
    router = TestBed.inject(Router);
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('shows inventory creation controls to Admin in the toolbar and empty state', async () => {
    const host = await render('ADMIN');

    expect(host.querySelector('[data-stock-action="create-inventory-session"]')).toBeTruthy();
    expect(host.querySelector('[data-stock-action="create-inventory-session-empty"]')).toBeTruthy();
    expect(host.textContent).toContain('inventory.session.desc');
    expect(store.load).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it('hides creation controls from Agent and presents the role-specific empty state', async () => {
    const host = await render('AGENT');

    expect(host.querySelector('[data-stock-action="create-inventory-session"]')).toBeNull();
    expect(host.querySelector('[data-stock-action="create-inventory-session-empty"]')).toBeNull();
    expect(host.textContent).toContain('inventory.session.desc_agent');
    expect(host.textContent).toContain('inventory.session.list_empty_desc_agent');

    const navigate = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));
    fixture.componentInstance.onCreate();
    expect(navigate).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('exposes independent status and scope filters with accessible group labels', async () => {
    const host = await render('ADMIN');
    const groups = host.querySelectorAll('.filter-group[role="group"]') as NodeListOf<HTMLElement>;
    expect(groups.length).toBe(2);
    expect(groups[0].getAttribute('aria-label')).toBe('inventory.session.filter_status');
    expect(groups[1].getAttribute('aria-label')).toBe('inventory.session.filter_scope');

    const scopeButtons = groups[1].querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    scopeButtons[2].click();
    expect(fixture.componentInstance.activeScopeFilter()).toBe('LOCATION');
    expect(store.setFilters).toHaveBeenCalledWith(jasmine.objectContaining({ scope: 'LOCATION' }));
    fixture.destroy();
  });

  it('loads adjacent pages and resets search together with filters', async () => {
    const host = await render('ADMIN');
    const next = host.querySelector('.pagination-controls button:last-child') as HTMLButtonElement;
    expect(next.disabled).toBeFalse();
    next.click();
    expect(store.setPage).toHaveBeenCalledWith(1);
    expect(store.load).toHaveBeenCalledTimes(2);

    fixture.componentInstance.clearFilters();
    expect(store.setSearch).toHaveBeenCalledWith('');
    expect(store.setFilters).toHaveBeenCalledWith({});
    fixture.destroy();
  });
});
