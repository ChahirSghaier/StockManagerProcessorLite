import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { LocalConfigService } from '../services/local-config.service';

const WELCOME_INTENT_KEY = 'smp.welcome.intent.v1';

export const welcomeGuard: CanActivateFn = () => {
  const config = inject(LocalConfigService);
  const router = inject(Router);

  if (config.hasConfig()) {
    return true;
  }

  if (localStorage.getItem(WELCOME_INTENT_KEY)) {
    return true;
  }

  return router.createUrlTree(['/welcome']);
};
