import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SetupRepository } from '../repositories/setup.repository';
import { LocalConfigService } from '../services/local-config.service';

export const setupGuard: CanActivateFn = () => {
  const config = inject(LocalConfigService);
  const router = inject(Router);
  const setup = inject(SetupRepository);
  if (!config.hasConfig()) {
    return router.createUrlTree(['/setup']);
  }
  return setup.status().pipe(
    map((status) => status.completed && !status.setupRequired ? true : router.createUrlTree(['/setup'])),
    catchError(() => of(router.createUrlTree(['/setup']))),
  );
};
