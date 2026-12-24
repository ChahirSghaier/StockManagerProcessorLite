import { routes } from './app.routes';
import { privacyPolicyGuard } from './core/guards/privacy-policy.guard';
import { setupEntryGuard } from './core/guards/setup-entry.guard';
import { DesktopShellComponent } from './shared/layouts/desktop-shell.component';

describe('application routes', () => {
  it('does not expose a commercial license route', () => {
    const shellRoute = routes.find((route) => route.path === 'app');

    expect(routes.some((route) => route.path === 'license-activation')).toBeFalse();
    expect(shellRoute?.component).toBe(DesktopShellComponent);
    expect(shellRoute?.children?.some((route) => route.path === 'license-activation')).toBeFalse();
  });

  it('keeps the privacy acceptance screen outside the application shell and gates app routes', () => {
    const consentRoute = routes.find((route) => route.path === 'privacy-consent');
    const appRoute = routes.find((route) => route.path === 'app');

    expect(consentRoute?.component).toBeUndefined();
    expect(consentRoute?.canActivate).toBeUndefined();
    expect(appRoute?.canActivate).toContain(privacyPolicyGuard);
  });

  it('routes a preconfigured installation away from the welcome and setup screens', () => {
    const welcomeRoute = routes.find((route) => route.path === 'welcome');
    const setupRoute = routes.find((route) => route.path === 'setup');

    expect(welcomeRoute?.canActivate).toContain(setupEntryGuard);
    expect(setupRoute?.canActivate).toContain(setupEntryGuard);
  });
});
