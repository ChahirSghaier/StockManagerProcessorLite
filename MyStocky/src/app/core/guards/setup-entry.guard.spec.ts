import { TestBed } from '@angular/core/testing';
import { GuardResult, Router, UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { SetupRepository } from '../repositories/setup.repository';
import { LocalConfigService } from '../services/local-config.service';
import { SetupStatusResponse } from '../models/smp.types';
import { setupEntryGuard } from './setup-entry.guard';

describe('setupEntryGuard', () => {
  function configure(hasConfig: boolean, status$: Observable<SetupStatusResponse>): {
    config: { markSetupCompleted: jasmine.Spy };
    repository: { status: jasmine.Spy };
  } {
    const config = {
      hasConfig: () => hasConfig,
      markSetupCompleted: jasmine.createSpy('markSetupCompleted'),
    };
    const repository = { status: jasmine.createSpy('status').and.returnValue(status$) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: LocalConfigService, useValue: config },
        { provide: SetupRepository, useValue: repository },
      ],
    });
    return { config, repository };
  }

  function run() {
    return TestBed.runInInjectionContext(() => setupEntryGuard({} as never, {} as never));
  }

  it('reuses a completed seeded setup and sends the user to login', async () => {
    const { config } = configure(false, of({
      state: 'READY', setupRequired: false, adminExists: true, companySetupExists: true,
      completed: true, step: 'DONE', country: 'TN', currency: 'TND', defaultTaxRate: 0.19,
    }));

    const result = await firstValueFrom(run() as Observable<GuardResult>);

    expect(result instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/login');
    expect(config.markSetupCompleted).toHaveBeenCalledWith({
      country: 'TN', currency: 'TND', language: 'fr', vatRate: 19,
    });
  });

  it('keeps the setup wizard available for a database that is not configured', async () => {
    const { config } = configure(false, of({
      state: 'SETUP_REQUIRED', setupRequired: true, adminExists: false, companySetupExists: false,
      completed: false, step: 'COMPANY',
    }));

    expect(await firstValueFrom(run() as Observable<GuardResult>)).toBeTrue();
    expect(config.markSetupCompleted).not.toHaveBeenCalled();
  });

  it('does not probe setup when a local backend config already exists', () => {
    const { repository } = configure(true, of({
      state: 'READY', setupRequired: false, adminExists: true, companySetupExists: true,
    }));

    expect(run()).toBeTrue();
    expect(repository.status).not.toHaveBeenCalled();
  });

  it('keeps setup available when the backend is unavailable', async () => {
    configure(false, throwError(() => new Error('offline')));

    expect(await firstValueFrom(run() as Observable<GuardResult>)).toBeTrue();
  });
});
