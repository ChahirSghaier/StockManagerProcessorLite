import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { SmpModuleKey, SmpRole } from '../models/smp.types';
import { AuthSessionService } from '../services/auth-session.service';
import { PackAccessService } from '../services/pack-access.service';

export function moduleGuard(moduleKey: SmpModuleKey): CanActivateFn {
  return (): boolean | UrlTree => {
    const access = inject(PackAccessService);
    const router = inject(Router);
    if (access.moduleEnabled(moduleKey)) {
      return true;
    }
    return router.createUrlTree(['/app/forbidden']);
  };
}

export function roleGuard(allowedRoles: SmpRole[]): CanActivateFn {
  return (): boolean | UrlTree => {
    const access = inject(PackAccessService);
    const session = inject(AuthSessionService);
    const router = inject(Router);
    const role = session.role();
    if (role && allowedRoles.includes(role) && access.roleEnabled(role)) {
      return true;
    }
    return router.createUrlTree(['/app/forbidden']);
  };
}
