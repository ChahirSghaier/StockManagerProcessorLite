import { EventEmitter, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AuditRepository } from '../../../core/repositories/audit.repository';
import { AgentDailySessionRepository } from '../../pos-management/data/agent-daily-session.repository';
import { SessionIntentFactory } from '../../pos-management/services/session-intent.factory';
import { DashboardRepository } from '../data/dashboard.repository';
import { DashboardStore } from '../stores/dashboard.store';
import { DashboardPage } from './dashboard.page';

function createPage() {
  const error = signal<string | null>(null);
  const dashboardStore = {
    error,
    stockLocations: signal([]),
    recentMovements: signal({ content: [] }),
    loading: signal(false),
    loadLocations: jasmine.createSpy('loadLocations'),
    loadRecentMovements: jasmine.createSpy('loadRecentMovements'),
  } as unknown as DashboardStore;

  const repository = jasmine.createSpyObj('DashboardRepository', ['getAggregate', 'getActivities']);
  repository.getAggregate.and.returnValue(of(null));
  repository.getActivities.and.returnValue(of({}));
  const auditRepository = jasmine.createSpyObj('AuditRepository', ['list']);
  auditRepository.list.and.returnValue(of({ content: [] }));
  const dailySessionRepository = jasmine.createSpyObj('AgentDailySessionRepository', ['getAllSessions', 'getPresenceSummary', 'getCurrentSession', 'openSession', 'closeSession']);
  dailySessionRepository.getAllSessions.and.returnValue(of({ content: [] }));
  dailySessionRepository.getPresenceSummary.and.returnValue(of(null));
  dailySessionRepository.getCurrentSession.and.returnValue(of(null));

  TestBed.configureTestingModule({
    providers: [
      { provide: DashboardStore, useValue: dashboardStore },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          instant: (key: string) => key,
          setDefaultLang: jasmine.createSpy('setDefaultLang'),
          use: jasmine.createSpy('use').and.returnValue(of('fr')),
          onLangChange: new EventEmitter(),
        },
      },
      { provide: DashboardRepository, useValue: repository },
      { provide: AuditRepository, useValue: auditRepository },
      { provide: AgentDailySessionRepository, useValue: dailySessionRepository },
      { provide: SessionIntentFactory, useValue: {} },
      { provide: LocalConfigService, useValue: { config: () => signal({}) } },
      { provide: AuthSessionService, useValue: { role: signal('ADMIN') } },
      { provide: CurrencyService, useValue: { format: () => '0', locale: () => 'fr-FR' } },
      { provide: TranslationService, useValue: { currentLang: 'fr', direction: signal('ltr') } },
    ],
  });

  const page: DashboardPage = TestBed.runInInjectionContext(() => new DashboardPage());

  return { page, dashboardStore };
}

describe('DashboardPage (S9.2 P2-8)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('keeps the revenue chart period label aligned with the selected filter', () => {
    const { page } = createPage();

    expect(page.dashboardPeriodLabel()).toBe('dashboard.filters.period_month');
    page.selectedPeriod.set('quarter');
    expect(page.dashboardPeriodLabel()).toBe('dashboard.filters.period_quarter');
  });

  it('surfaces DashboardStore errors in the partial errors banner (P2-8)', () => {
    const { page, dashboardStore } = createPage();
    TestBed.runInInjectionContext(() => page.ngOnInit());
    TestBed.flushEffects();

    expect(page.partialErrors()).toEqual([]);

    dashboardStore.error.set('Failed to load locations');
    TestBed.flushEffects();

    expect(page.partialErrors()).toEqual(['Failed to load locations']);

    dashboardStore.error.set(null);
    dashboardStore.error.set('Failed to load recent movements');
    TestBed.flushEffects();

    expect(page.partialErrors()).toEqual(['Failed to load locations', 'Failed to load recent movements']);
  });
});
