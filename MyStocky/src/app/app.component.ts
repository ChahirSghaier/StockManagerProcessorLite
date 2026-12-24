import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, Renderer2, OnInit, NgZone, Injector } from '@angular/core';
import { RouterOutlet, Router, Event, NavigationEnd } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { IonApp } from '@ionic/angular/standalone';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { SplashScreenComponent } from './shared/ui/splash-screen.component';
import { TranslationService } from './core/services/translation.service';
import { BackendHealthService } from './core/services/backend-health.service';
import { StartupDiagnosticService } from './core/services/startup-diagnostic.service';
import { DefaultLocationService } from './core/services/default-location.service';
import { LocationStore } from './features/stock/stores/location.store';

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, IonApp, RouterOutlet, SplashScreenComponent],
  template: `
    <ion-app>
      <app-splash-screen *ngIf="showSplashScreen()" [diagnostics]="diagnostics()" (retry)="retryBackend()" (quit)="quitApp()" />
      <app-splash-screen *ngIf="showOutroScreen()" mode="outro" />
      <router-outlet />
    </ion-app>
  `,
})
export class AppComponent implements OnInit {
  readonly trackByIndex = (i: number) => i;
  private readonly router = inject(Router);
  private readonly translationService = inject(TranslationService);
  private readonly renderer = inject(Renderer2);
  private readonly destroyRef = inject(DestroyRef);
  private readonly backendHealth = inject(BackendHealthService);
  private readonly ngZone = inject(NgZone);
  private readonly startupDiagnostic = inject(StartupDiagnosticService);
  // Injector used for lazy, conditional resolution of optional startup services (avoids test-time provider issues)
  private readonly injector = inject(Injector);

  readonly showSplashScreen = signal(true);
  readonly showOutroScreen = signal(false);
  readonly diagnostics = this.startupDiagnostic.steps;
  private splashClosing = false;
  private autoRetryCount = 0;
  private readonly MAX_AUTO_RETRIES = 2;

  ngOnInit(): void {
    this.setDocumentDirection();
    this.initializeApp();
    this.listenForAppClosing();
  }

  private setDocumentDirection(): void {
    const currentLang = this.translationService.getCurrentLanguage();
    this.renderer.setAttribute(document.documentElement, 'dir', currentLang === 'ar' ? 'rtl' : 'ltr');
    this.renderer.setAttribute(document.documentElement, 'lang', currentLang);
  }

  private initializeApp(): void {
    const isElectron = !!(window as any).electronAPI;

    this.startupDiagnostic.define([
      { key: 'INIT', label: 'splash.step_init', state: 'WAITING' },
      { key: 'JRE', label: 'splash.step_jre', state: 'WAITING' },
      { key: 'BACKEND', label: 'splash.step_backend', state: 'WAITING' },
      { key: 'DATABASE', label: 'splash.step_database', state: 'WAITING' },
    ]);

    if (isElectron) {
      this.startElectronStartup();
    } else {
      this.startupDiagnostic.update('INIT', 'OK');
      this.startupDiagnostic.update('JRE', 'OK');
      this.startupDiagnostic.update('BACKEND', 'CHECKING');
      this.startBrowserStartup();
    }
  }

  private startElectronStartup(): void {
    const api = (window as any).electronAPI;
    this.startupDiagnostic.update('INIT', 'OK');
    this.startupDiagnostic.update('JRE', 'CHECKING');

    // Step 1: query current state from main process (catches missed IPC)
    if (api?.getStartupState) {
      void api.getStartupState().then((state: { phase: string; backendReady: boolean }) => {
        if (state.phase === 'BACKEND_READY' || state.backendReady) {
          this.startupDiagnostic.update('JRE', 'OK');
          this.startupDiagnostic.update('BACKEND', 'OK');
          this.startupDiagnostic.update('DATABASE', 'CHECKING');
          this.backendHealth.updatePhase('BACKEND_READY');
          this.markBackendReady(true);
        } else if (state.phase === 'BACKEND_FAILED') {
          this.startupDiagnostic.update('JRE', 'OK');
          this.startupDiagnostic.update('BACKEND', 'FAILED', 'splash.backend_failed');
          this.backendHealth.updatePhase('BACKEND_FAILED');
        } else if (state.phase === 'STARTING_BACKEND') {
          this.startupDiagnostic.update('JRE', 'OK');
          this.startupDiagnostic.update('BACKEND', 'CHECKING');
        }
      });
    }

    // Step 2: listen for phase broadcasts from main process (single source of truth)
    if (api?.onStartupPhase) {
      api.onStartupPhase((phase: string) => {
        this.ngZone.run(() => {
          this.backendHealth.updatePhase(phase);
          if (phase === 'STARTING_BACKEND') {
            this.startupDiagnostic.update('JRE', 'OK');
            this.startupDiagnostic.update('BACKEND', 'CHECKING');
          } else if (phase === 'BACKEND_READY') {
            this.startupDiagnostic.update('BACKEND', 'OK');
            this.startupDiagnostic.update('DATABASE', 'CHECKING');
            this.markBackendReady(true);
          } else if (phase === 'BACKEND_FAILED') {
            this.startupDiagnostic.update('BACKEND', 'FAILED', 'splash.backend_failed');
            if (this.autoRetryCount < this.MAX_AUTO_RETRIES) {
              setTimeout(() => this.retryBackend(), 2000);
            }
          }
        });
      });
    }
  }

  private startBrowserStartup(): void {
    this.backendHealth.checkCurrent().subscribe((status) => {
      if (status.state === 'READY') {
        // Use markBackendReady to centralize backend-ready behavior (includes location bootstrap)
        this.markBackendReady(true);
      }
    });

    this.router.events.pipe(
      filter((e: Event): e is NavigationEnd => e instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => {
      this.startupDiagnostic.complete();
      this.showSplashScreen.set(false);
    });
  }

  private listenForAppClosing(): void {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.onAppClosing) {
      electronAPI.onAppClosing(() => {
        this.ngZone.run(() => {
          this.showSplashScreen.set(false);
          this.showOutroScreen.set(true);
        });
      });
    }
  }

  retryBackend(): void {
    this.autoRetryCount++;
    const api = (window as any).electronAPI;
    this.splashClosing = false;
    this.backendHealth.updatePhase('STARTING_BACKEND');
    const msg = this.autoRetryCount <= this.MAX_AUTO_RETRIES
      ? 'splash.backend_retrying'
      : 'splash.backend_failed';
    this.startupDiagnostic.update('BACKEND', 'CHECKING', msg);

    if (api?.restartBackend) {
      void api.restartBackend().then((result: { ok: boolean }) => {
        if (!result?.ok) {
          this.startupDiagnostic.update('BACKEND', 'FAILED', 'splash.backend_failed');
        }
      }).catch(() => {
        this.startupDiagnostic.update('BACKEND', 'FAILED', 'splash.backend_failed');
      });
      return;
    }

    this.backendHealth.checkCurrent().subscribe((status) => {
      if (status.state === 'READY') {
        this.markBackendReady();
      } else {
        this.startupDiagnostic.update('BACKEND', 'FAILED', 'splash.backend_unreachable');
      }
    });
  }

  quitApp(): void {
    const api = (window as any).electronAPI;
    if (api?.restartApp) {
      api.restartApp();
    } else {
      window.close();
    }
  }

  private markBackendReady(force = false): void {
    if (!force && !this.backendHealth.isConnected()) return;
    this.startupDiagnostic.update('BACKEND', 'OK');
    this.startupDiagnostic.update('DATABASE', 'OK');

    // Ensure default location is requested from backend and active locations are loaded
    // so pages and services relying on them can make decisions (auto-selection, hints) deterministically.
    try {
      // Only attempt bootstrap when HttpClient is present in the injector (avoids unit-test provider errors)
      const httpClient = this.injector.get(HttpClient, null as HttpClient | null);
      if (httpClient) {
        const defaultLocService = this.injector.get(DefaultLocationService, null as DefaultLocationService | null);
        if (defaultLocService) { void defaultLocService; }
        const locStore = this.injector.get(LocationStore, null as LocationStore | null);
        if (locStore) { locStore.loadActive(); }
      }
    } catch (e) {
      // Non-fatal: log and continue; pages will still attempt to load on demand
      // eslint-disable-next-line no-console
      console.warn('Location bootstrap failed during startup', e);
    }

    setTimeout(() => this.closeSplash(), 400);
  }

  private closeSplash(): void {
    if (this.splashClosing) return;
    this.splashClosing = true;
    this.ngZone.run(() => {
      this.startupDiagnostic.complete();
      this.showSplashScreen.set(false);
      void (window as any).electronAPI?.markUiReady?.();
    });
  }
}
