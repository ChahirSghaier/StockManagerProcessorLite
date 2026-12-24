import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY, Subject } from 'rxjs';
import { SmpAlertBannerComponent } from './smp-alert-banner.component';

describe('SmpAlertBannerComponent language refresh', () => {
  let fixture: ComponentFixture<SmpAlertBannerComponent>;
  let activeLanguage: 'fr' | 'ar';
  let languageChanges: Subject<{ lang: string; translations: Record<string, unknown> }>;

  beforeEach(async () => {
    activeLanguage = 'ar';
    languageChanges = new Subject();

    await TestBed.configureTestingModule({
      imports: [SmpAlertBannerComponent],
      providers: [{
        provide: TranslateService,
        useValue: {
          currentLang: activeLanguage,
          onLangChange: languageChanges,
          onTranslationChange: EMPTY,
          onFallbackLangChange: EMPTY,
          instant: (key: string, params?: Record<string, unknown>) => {
            const value = activeLanguage === 'ar'
              ? key === 'dashboard.alerts.stock_alerts' ? 'تنبيه مخزون {{count}}' : 'عرض المخزون'
              : key === 'dashboard.alerts.stock_alerts' ? 'Stock alert {{count}}' : 'View stock';
            return value.replace('{{count}}', String(params?.['count'] ?? ''));
          },
        },
      }, provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(SmpAlertBannerComponent);
    fixture.componentInstance.alerts = [{ productName: 'Demo item', status: 'warning' }];
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('recomputes translated alert text when the active language changes', () => {
    expect(fixture.nativeElement.textContent).toContain('تنبيه مخزون 1');

    activeLanguage = 'fr';
    languageChanges.next({ lang: 'fr', translations: {} });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Stock alert 1');
    expect(fixture.nativeElement.textContent).toContain('View stock');
  });
});
