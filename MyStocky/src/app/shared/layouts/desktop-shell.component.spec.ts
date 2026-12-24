import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { AuthRepository } from '../../core/repositories/auth.repository';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { LocalConfigService } from '../../core/services/local-config.service';
import { ThemeService } from '../../core/services/theme.service';
import { UserContextService } from '../../core/services/user-context.service';
import { AgentDailySessionRepository } from '../../features/pos-management/data/agent-daily-session.repository';
import { LocationStore } from '../../features/stock/stores/location.store';
import { DefaultLocationService } from '../../core/services/default-location.service';
import { DesktopShellComponent } from './desktop-shell.component';

type TestRole = 'ADMIN' | 'AGENT';

const MAGASIN = { code: 'MAGASIN', label: 'Magasin principal', type: 'MAGASIN' };
const ENTREPOT = { code: 'ENTREPOT', label: 'Entrepôt secondaire', type: 'ENTREPOT' };

function navEvent(): Event {
  return { preventDefault: jasmine.createSpy('preventDefault') } as unknown as Event;
}

function createShell(
  role: TestRole,
  url = '/app/dashboard',
  location: { code: string; label: string; type: string } | null = MAGASIN,
  activeLocations: { code: string; label: string; type: string }[] = [MAGASIN],
) {
  const routerEvents = new Subject<NavigationEnd>();
  const router = {
    url,
    events: routerEvents.asObservable(),
    navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)),
  };

  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: router },
      { provide: LocalConfigService, useValue: { config: signal({}).asReadonly() } },
      { provide: AuthRepository, useValue: { logout: jasmine.createSpy('logout') } },
      {
        provide: AuthSessionService,
        useValue: {
          role: signal(role).asReadonly(),
          user: signal({ id: 'u-1' }).asReadonly(),
        },
      },
      {
        provide: ThemeService,
        useValue: {
          effectiveTheme: signal('light').asReadonly(),
          toggle: jasmine.createSpy('toggle'),
        },
      },
      {
        provide: UserContextService,
        useValue: {
          context: signal({
            pendingApprovals: 0,
            dailySales: 0,
            dailyPayments: 0,
            cash: { status: 'AUCUNE' },
          }).asReadonly(),
          roleTone: signal(role.toLowerCase()).asReadonly(),
          rolePersona: signal({
            icon: '',
            focusKey: 'shell.admin_focus',
            sessionLabelKey: 'shell.admin_session',
            salesLabelKey: 'shell.admin_sales',
            paymentsLabelKey: 'shell.admin_payments',
            headlineKey: 'shell.admin_headline',
            descriptionKey: 'shell.admin_desc',
            labelKey: 'shell.admin_label',
          }).asReadonly(),
          updateContext: jasmine.createSpy('updateContext'),
        },
      },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          instant: (key: string) => key,
        },
      },
      { provide: AgentDailySessionRepository, useValue: { getCurrentSession: () => of(null) } },
      {
        provide: LocationStore,
        useValue: {
          activeLocations: signal(activeLocations).asReadonly(),
          loadActive: jasmine.createSpy('loadActive'),
        },
      },
      {
        provide: DefaultLocationService,
        useValue: {
          location: signal(location).asReadonly(),
          defaultCode: location?.code ?? '',
        },
      },
    ],
  });

  const shell = TestBed.runInInjectionContext(() => new DesktopShellComponent());
  return { shell, routerEvents, router };
}

describe('DesktopShellComponent navigation', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem('smp.sidebar.openGroup');
    localStorage.removeItem('smp.sidebar.collapsed');
  });

  it('opens the matching parent when loading a deep catalogue route', () => {
    const { shell } = createShell('ADMIN', '/app/products/categories');

    shell.ngOnInit();

    expect(shell.openGroupRoute()).toBe('/app/products');
    expect(shell.activeTitle()).toBe('nav.productCategories');
    expect(shell.visibleNavItems().map((item) => item.labelKey)).toContain('nav.productCategories');
    expect(shell.isNavItemActive(shell.visibleNavItems().find((item) => item.labelKey === 'nav.catalog')!)).toBeTrue();
  });

  it('keeps only one sidebar group open at a time', () => {
    const { shell } = createShell('ADMIN');
    shell.ngOnInit();

    const stock = shell.visibleNavItems().find((item) => item.labelKey === 'nav.stock')!;
    shell.handleNavToggle(navEvent(), stock);
    expect(shell.openGroupRoute()).toBe('/app/stock/dashboard');
    expect(shell.visibleNavItems().map((item) => item.labelKey)).toContain('nav.stock_entry');

    const catalog = shell.visibleNavItems().find((item) => item.labelKey === 'nav.catalog')!;
    shell.handleNavToggle(navEvent(), catalog);
    const labels = shell.visibleNavItems().map((item) => item.labelKey);

    expect(shell.openGroupRoute()).toBe('/app/products');
    expect(labels).toContain('nav.productCreate');
    expect(labels).not.toContain('nav.stock_entry');
  });

  it('persists the open group and expands a collapsed sidebar before opening it', () => {
    const { shell } = createShell('ADMIN');
    shell.ngOnInit();
    shell.collapsed.set(true);

    const services = shell.visibleNavItems().find((item) => item.labelKey === 'nav.adminServices')!;
    shell.handleNavToggle(navEvent(), services);

    expect(shell.collapsed()).toBeFalse();
    expect(shell.openGroupRoute()).toBe('/app/admin/services');
    expect(localStorage.getItem('smp.sidebar.openGroup')).toBe('/app/admin/services');
    expect(localStorage.getItem('smp.sidebar.collapsed')).toBe('false');
  });

  it('keeps agent navigation aligned with agent routes only', () => {
    const { shell } = createShell('AGENT', '/app/products');
    shell.ngOnInit();

    const labels = shell.visibleNavItems().map((item) => item.labelKey);
    expect(labels).toContain('nav.products');
    expect(labels).not.toContain('nav.productCategories');

    const stock = shell.visibleNavItems().find((item) => item.labelKey === 'nav.stock')!;
    shell.handleNavToggle(navEvent(), stock);
    const stockLabels = shell.visibleNavItems().map((item) => item.labelKey);

    expect(stockLabels).toContain('stock.movement.operation_out');
    expect(stockLabels).not.toContain('nav.stock_transfers');
    expect(stockLabels).not.toContain('nav.stock_entry');
  });

  it('groups the existing company page for admins and keeps its route active', () => {
    const { shell } = createShell('ADMIN', '/app/settings/company');
    shell.ngOnInit();

    const society = shell.visibleNavItems().find((item) => item.id === 'company')!;
    expect(society.labelKey).toBe('nav.company');
    expect(society.route).toBe('/app/settings/company');
    expect(shell.isNavItemActive(society)).toBeTrue();
    const companyChildren = shell.visibleNavItems().filter((item) => [
      'nav.company_profile',
      'nav.company_stamp',
      'nav.company_peripherals',
    ].includes(item.labelKey));
    expect(companyChildren.map((item) => item.route)).toEqual([
      '/app/settings/company',
      '/app/settings/stamp',
      '/app/settings',
    ]);
    expect(companyChildren.map((item) => item.labelKey)).toEqual([
      'nav.company_profile',
      'nav.company_stamp',
      'nav.company_peripherals',
    ]);
    expect(shell.visibleNavItems().filter((item) => item.labelKey === 'nav.company')).toHaveSize(1);

    shell.handleNavToggle(navEvent(), society);
    expect(shell.visibleNavItems().map((item) => item.labelKey)).not.toContain('nav.company_profile');
    expect(shell.isNavItemActive(society)).toBeTrue();

  });

  it('does not expose the company group to agents', () => {
    const { shell } = createShell('AGENT', '/app/dashboard');
    shell.ngOnInit();

    expect(shell.visibleNavItems().map((item) => item.id)).not.toContain('company');
    expect(shell.flatNavItems().map((item) => item.route)).not.toContain('/app/settings/company');
  });

  it('shows one location context when the default matches the active list (C11)', () => {
    const { shell } = createShell('ADMIN');
    shell.ngOnInit();

    const ctx = shell.locationContext();
    expect(ctx.state).toBe('ok');
    expect(ctx.code).toBe('MAGASIN');
    expect(ctx.label).toBe('Magasin principal');
    expect(ctx.type).toBe('MAGASIN');
  });

  it('marks location context unavailable when the default is missing (agent 403 / backend down, N2)', () => {
    const { shell } = createShell('AGENT', '/app/dashboard', null);
    shell.ngOnInit();

    expect(shell.locationContext().state).toBe('unavailable');
  });

  it('marks location context unavailable when default is not in the active list (divergence D1)', () => {
    const { shell } = createShell('ADMIN', '/app/dashboard', ENTREPOT, [MAGASIN]);
    shell.ngOnInit();

    expect(shell.locationContext().state).toBe('unavailable');
  });

  it('updates the active parent when the router navigates to another deep route', () => {
    const { shell, routerEvents } = createShell('ADMIN', '/app/dashboard');
    shell.ngOnInit();

    const routes = [
      ['/app/settings/company', 'nav.company_profile', '/app/settings/company'],
      ['/app/settings/stamp', 'nav.company_stamp', '/app/settings/stamp'],
      ['/app/settings', 'nav.company_peripherals', '/app/settings'],
      ['/app/settings/printer', 'nav.company_peripherals', '/app/settings'],
      ['/app/settings/scanner', 'nav.company_peripherals', '/app/settings'],
    ];
    routes.forEach(([route, title, menuRoute], index) => {
      routerEvents.next(new NavigationEnd(index + 1, route, route));

      expect(shell.openGroupRoute()).toBe('/app/settings/company');
      expect(shell.activeTitle()).toBe(title);
      expect(shell.visibleNavItems().map((item) => item.route)).toContain(menuRoute);
      expect(shell.isNavItemActive(shell.visibleNavItems().find((item) => item.id === 'company')!)).toBeTrue();
    });
  });

  it('closes open group when clicked a second time (accordion toggle to null)', () => {
    const { shell } = createShell('ADMIN');
    shell.ngOnInit();

    const stock = shell.visibleNavItems().find((item) => item.labelKey === 'nav.stock')!;
    // 1st click: opens stock
    shell.handleNavToggle(navEvent(), stock);
    expect(shell.openGroupRoute()).toBe('/app/stock/dashboard');
    expect(shell.isGroupOpen(stock)).toBeTrue();

    // 2nd click: closes stock
    shell.handleNavToggle(navEvent(), stock);
    expect(shell.openGroupRoute()).toBe('');
    expect(shell.isGroupOpen(stock)).toBeFalse();
  });

  it('ensures every nav item has a non-empty icon code defined', () => {
    const { shell } = createShell('ADMIN');
    shell.ngOnInit();

    for (const item of shell.flatNavItems()) {
      expect(item.icon).toBeDefined();
      expect(item.icon.trim().length).toBeGreaterThan(0);
    }
  });
});
