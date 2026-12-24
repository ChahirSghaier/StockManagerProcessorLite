import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastContainerComponent } from '../../shared/ui/toast-container.component';
import { ToastMessage, ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;
  let lang: 'fr' | 'en' | 'ar';
  const messages: Record<string, Record<string, string>> = {
    fr: {
      'products.create.success': 'Produit créé avec succès.',
      'toast.fallback.success': 'Opération effectuée avec succès.',
      'toast.fallback.error': 'Une erreur est survenue lors de l’enregistrement.',
    },
    en: {
      'products.create.success': 'Product created successfully.',
      'toast.fallback.success': 'The operation completed successfully.',
      'toast.fallback.error': 'An error occurred while saving.',
    },
    ar: {
      'products.create.success': 'تم إنشاء المنتج بنجاح.',
      'toast.fallback.success': 'تمت العملية بنجاح.',
      'toast.fallback.error': 'حدث خطأ أثناء الحفظ.',
    },
  };

  const translator = {
    currentLang: 'fr',
    defaultLang: 'fr',
    instant: (key: string) => messages[lang]?.[key] ?? key,
  };

  beforeEach(() => {
    lang = 'fr';
    translator.currentLang = lang;
    TestBed.configureTestingModule({
      providers: [
        ToastService,
        { provide: TranslateService, useValue: translator },
      ],
    });
    service = TestBed.inject(ToastService);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('resolves a translated success key before displaying it in French, English, and Arabic', () => {
    const expected: Record<'fr' | 'en' | 'ar', string> = {
      fr: 'Produit créé avec succès.',
      en: 'Product created successfully.',
      ar: 'تم إنشاء المنتج بنجاح.',
    };

    for (const language of ['fr', 'en', 'ar'] as const) {
      lang = language;
      translator.currentLang = language;
      service.success('products.create.success');
      expect(service.toasts().at(-1)?.message).toBe(expected[language]);
    }
  });

  it('shows localized fallback messages and never exposes unresolved keys', () => {
    const expected: Record<'fr' | 'en' | 'ar', string> = {
      fr: 'Une erreur est survenue lors de l’enregistrement.',
      en: 'An error occurred while saving.',
      ar: 'حدث خطأ أثناء الحفظ.',
    };

    for (const language of ['fr', 'en', 'ar'] as const) {
      lang = language;
      translator.currentLang = language;
      service.error('invoice.save.success');
      expect(service.toasts().at(-1)?.message).toBe(expected[language]);
    }
  });

  it('turns the generic common.error key into an actionable translated message', () => {
    service.error('common.error');

    expect(service.toasts()[0].message).toBe('Une erreur est survenue lors de l’enregistrement.');
  });

  it('suppresses a repeated identical notification in the short deduplication window', () => {
    service.success('products.create.success');
    service.success('Produit créé avec succès.');

    expect(service.toasts()).toHaveSize(1);
  });
});

describe('ToastContainerComponent accessibility', () => {
  it('announces errors as alerts and exposes a translated dismiss control', () => {
    const toasts = signal<ToastMessage[]>([
      { id: 'error-1', message: 'Saving failed.', type: 'error', duration: 5000 },
      { id: 'success-1', message: 'Saved.', type: 'success', duration: 3000 },
    ]);
    const dismiss = jasmine.createSpy('dismiss');

    TestBed.configureTestingModule({
      imports: [ToastContainerComponent, TranslateModule.forRoot()],
      providers: [{ provide: ToastService, useValue: { toasts, dismiss } }],
    });

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { toast: { dismiss: 'Dismiss notification' } });
    translate.use('en');

    const fixture = TestBed.createComponent(ToastContainerComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Saving failed.');
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Saved.');

    const closeButton = host.querySelector<HTMLButtonElement>('.toast-close');
    expect(closeButton?.getAttribute('aria-label')).toBe('Dismiss notification');
    closeButton?.click();
    expect(dismiss).toHaveBeenCalledWith('error-1');

    fixture.destroy();
    TestBed.resetTestingModule();
  });
});
