import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SetupRepository } from '../repositories/setup.repository';
import { LocalConfigService } from '../services/local-config.service';

const WELCOME_INTENT_KEY = 'smp.welcome.intent.v1';

/**
 * A packaged, preconfigured database can be ready before Electron has a local
 * API configuration in localStorage. In that case setup must reuse the existing
 * backend configuration instead of asking for company/admin creation again.
 */
export const setupEntryGuard: CanActivateFn = () => {
  const config = inject(LocalConfigService);
  const router = inject(Router);
  const setup = inject(SetupRepository);

  if (config.hasConfig()) {
    return true;
  }

  return setup.status().pipe(
    map((status) => {
      if (!status.completed || status.setupRequired) {
        return true;
      }

      config.markSetupCompleted({
        country: status.country ?? status.fiscalCountry ?? 'TN',
        currency: status.currency,
        language: 'fr',
        vatRate: typeof status.defaultTaxRate === 'number'
          ? status.defaultTaxRate * 100
          : undefined,
      });
      localStorage.removeItem(WELCOME_INTENT_KEY);
      return router.createUrlTree(['/login']);
    }),
    // A genuinely new/offline installation must still be able to start setup.
    catchError(() => of(true)),
  );
};
