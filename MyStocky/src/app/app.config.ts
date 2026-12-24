import { ApplicationConfig, ErrorHandler } from '@angular/core';
import { provideHttpClient, withInterceptors, HttpClient } from '@angular/common/http';
import { PreloadAllModules, provideRouter, withComponentInputBinding, withHashLocation, withPreloading } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { provideAnimations } from '@angular/platform-browser/animations';
import { routes } from './app.routes';
import { authInterceptor } from './core/http/auth.interceptor';
import { offlineQueueInterceptor } from './core/http/offline-queue.interceptor';
import { provideTranslateService, TranslateLoader } from '@ngx-translate/core';
import { ElectronTranslateLoader } from './core/services/electron-translation.loader';
import { GlobalErrorHandler } from './core/services/global-error-handler.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideIonicAngular({ mode: 'md' }),
    provideAnimations(),
    provideRouter(routes, withComponentInputBinding(), withHashLocation(), withPreloading(PreloadAllModules)),
    provideHttpClient(withInterceptors([authInterceptor, offlineQueueInterceptor])),
    provideTranslateService({
      fallbackLang: 'fr',
      loader: { provide: TranslateLoader, useFactory: (http: HttpClient) => new ElectronTranslateLoader(http), deps: [HttpClient] },
    }),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
  ],
};
