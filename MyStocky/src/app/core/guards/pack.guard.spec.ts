import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, GuardResult, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Observable } from 'rxjs';
import { SmpRole } from '../models/smp.types';
import { AuthSessionService } from '../services/auth-session.service';
import { PackAccessService } from '../services/pack-access.service';
import { roleGuard } from './pack.guard';

describe('roleGuard', () => {
  function configure(sessionRole: SmpRole | null, packRoleEnabled: boolean): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthSessionService, useValue: { role: () => sessionRole } },
        { provide: PackAccessService, useValue: { roleEnabled: () => packRoleEnabled, moduleEnabled: () => true } },
      ],
    });
  }

  function guardResult(allowedRoles: SmpRole[]): GuardResult | Promise<GuardResult> | Observable<GuardResult> {
    return TestBed.runInInjectionContext(() =>
      roleGuard(allowedRoles)({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it('autorise ADMIN sur roleGuard([ADMIN, AGENT])', () => {
    configure('ADMIN', true);
    expect(guardResult(['ADMIN', 'AGENT'])).toBe(true);
  });

  it('autorise AGENT sur roleGuard([ADMIN, AGENT])', () => {
    configure('AGENT', true);
    expect(guardResult(['ADMIN', 'AGENT'])).toBe(true);
  });

  it('refuse un role hors liste (redirect explicite vers forbidden)', () => {
    configure('CAISSIER' as unknown as SmpRole, true);
    const result = guardResult(['ADMIN', 'AGENT']);
    expect(result instanceof UrlTree).toBeTrue();
    expect((result as UrlTree).toString()).toContain('/app/forbidden');
  });

  it('refuse un role non active par le pack', () => {
    configure('ADMIN', false);
    expect(guardResult(['ADMIN', 'AGENT']) instanceof UrlTree).toBeTrue();
  });

  it('refuse une session sans role', () => {
    configure(null, true);
    expect(guardResult(['ADMIN', 'AGENT']) instanceof UrlTree).toBeTrue();
  });
});
