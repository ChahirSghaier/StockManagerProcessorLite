import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { NEVER, of } from 'rxjs';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { StockBalanceStore } from '../../stores/stock-balance.store';
import { DashboardPage } from './dashboard.page';

function createStore() {
  const store = {
    loading: signal(false),
    error: signal<string | null>(null),
    summary: signal(null),
    summaryError: signal<string | null>(null),
    perLocation: signal([]),
    perLocationError: signal<string | null>(null),
    load: jasmine.createSpy('load'),
    refresh: jasmine.createSpy('refresh'),
  } as unknown as StockBalanceStore;

  return store as unknown as StockBalanceStore;
}

function createPage(role: 'ADMIN' | 'AGENT' = 'ADMIN') {
  const store = createStore();
  TestBed.configureTestingModule({
    providers: [
      { provide: StockBalanceStore, useValue: store },
      { provide: AuthSessionService, useValue: { role: signal(role) } },
    ],
  });

  const page: DashboardPage = TestBed.runInInjectionContext(() => new DashboardPage());

  return { page, store };
}

async function createFixture(role: 'ADMIN' | 'AGENT') {
  const store = createStore();
  TestBed.configureTestingModule({
    imports: [DashboardPage],
    providers: [
      provideRouter([]),
      { provide: StockBalanceStore, useValue: store },
      { provide: AuthSessionService, useValue: { role: signal(role) } },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: NEVER,
          onTranslationChange: NEVER,
          onFallbackLangChange: NEVER,
          get: (key: string) => of(key),
          instant: (key: string) => key,
        },
      },
    ],
  });
  await TestBed.compileComponents();
  const fixture = TestBed.createComponent(DashboardPage);
  fixture.detectChanges();
  return { fixture, store, host: fixture.nativeElement as HTMLElement };
}

describe('Stock DashboardPage (S9.2 P2-9)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('loads stock data on init and exposes the refresh entry point (P2-9)', () => {
    const { page, store } = createPage();
    page.ngOnInit();

    expect(store.load).toHaveBeenCalledTimes(1);
    expect(page.store.refresh).toBeDefined();
  });

  it('shows Agent shortcuts only for existing stock routes and uses the Agent description', async () => {
    const { fixture, host } = await createFixture('AGENT');
    const links = host.querySelectorAll<HTMLAnchorElement>('.quick-action');

    expect(host.textContent).toContain('stock.dashboard.desc_agent');
    expect(host.querySelector('[data-stock-action="exit"]')?.getAttribute('href')).toContain('/app/stock/exit');
    expect(host.querySelector('[data-stock-action="inventory"]')?.getAttribute('href')).toContain('/app/stock/inventory');
    expect(host.querySelector('[data-stock-action="locations"]')?.getAttribute('href')).toContain('/app/stock/organization');
    expect(host.querySelector('.locations-section h2')).not.toBeNull();
    expect(host.querySelector('.location-grid')).not.toBeNull();
    expect(host.querySelector('[data-stock-action="entry"]')).toBeNull();
    expect(host.querySelector('[data-stock-action="transfer"]')).toBeNull();
    expect(links.length).toBe(5);
    fixture.destroy();
  });

  it('shows Admin management shortcuts on the established Admin routes', async () => {
    const { fixture, host } = await createFixture('ADMIN');

    expect(host.textContent).toContain('stock.dashboard.desc_admin');
    expect(host.querySelector('[data-stock-action="entry"]')?.getAttribute('href')).toContain('/app/stock/entry');
    expect(host.querySelector('[data-stock-action="transfer"]')?.getAttribute('href')).toContain('/app/stock/transfers');
    expect(host.querySelector('[data-stock-action="locations"]')?.getAttribute('href')).toContain('/app/stock/locations');
    expect(host.querySelector('[data-stock-action="exit"]')).toBeTruthy();
    fixture.destroy();
  });
});
