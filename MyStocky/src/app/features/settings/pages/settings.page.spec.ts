import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LocalAppConfig } from '../../../core/models/smp.types';
import { SetupRepository } from '../../../core/repositories/setup.repository';
import { BackendHealthService } from '../../../core/services/backend-health.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { ThemeService } from '../../../core/services/theme.service';
import { SettingsPage } from './settings.page';

const CONFIG: LocalAppConfig = {
  server: { host: 'localhost', port: 8080, secure: true },
  pack: '',
  enabledModules: [],
  configuredAt: '2026-01-01T00:00:00.000Z',
};

function createPage() {
  const localConfig = {
    config: signal<LocalAppConfig | null>(CONFIG),
    saveConfig: jasmine.createSpy('saveConfig'),
    clear: jasmine.createSpy('clear'),
  };

  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  TestBed.configureTestingModule({
    providers: [
      { provide: LocalConfigService, useValue: localConfig },
      {
        provide: BackendHealthService,
        useValue: {
          status: signal({ state: 'UNKNOWN', message: '', apiBaseUrl: 'http://localhost:8080/api', latencyMs: undefined }),
          check: jasmine.createSpy('check').and.returnValue(of(null)),
        },
      },
      { provide: SetupRepository, useValue: { getCompany: () => of(null) } },
      { provide: ThemeService, useValue: { theme: signal('light'), setTheme: () => {} } },
      { provide: Router, useValue: router },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
    ],
  });

  return {
    page: TestBed.runInInjectionContext(() => new SettingsPage()),
    localConfig,
    router,
  };
}

describe('SettingsPage (L-B R-36)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('rejects saving when the host is empty without persisting (R-36)', () => {
    const { page, localConfig } = createPage();
    page.serverDraft.host = '   ';

    page.saveServer();

    expect(page.serverError()).toBe('settings.server_host_required');
    expect(localConfig.saveConfig).not.toHaveBeenCalled();
  });

  it('rejects saving when the port is out of range without persisting (R-36)', () => {
    const { page, localConfig } = createPage();
    page.serverDraft.host = '10.0.0.5';
    page.serverDraft.port = 0;

    page.saveServer();

    expect(page.serverError()).toBe('settings.server_port_invalid');
    expect(localConfig.saveConfig).not.toHaveBeenCalled();
  });

  it('persists trimmed host and port when the draft is valid (R-36)', () => {
    const { page, localConfig } = createPage();
    page.serverDraft.host = '  10.0.0.5  ';
    page.serverDraft.port = 9090;

    page.saveServer();

    expect(page.serverError()).toBeNull();
    expect(localConfig.saveConfig).toHaveBeenCalledWith(
      jasmine.objectContaining({ server: jasmine.objectContaining({ host: '10.0.0.5', port: 9090, secure: true }) }),
    );
  });

  it('does not run resetSetup without an explicit confirmation (F R-34)', () => {
    const { page, localConfig, router } = createPage();

    page.showResetConfirm.set(true);

    expect(localConfig.clear).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('clears the local config and navigates to the setup wizard after confirmation (F R-34)', () => {
    const { page, localConfig, router } = createPage();

    page.confirmResetSetup();

    expect(page.showResetConfirm()).toBeFalse();
    expect(localConfig.clear).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/setup']);
  });
});
