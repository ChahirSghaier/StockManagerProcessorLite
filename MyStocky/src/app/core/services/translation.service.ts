import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';

export type LanguageDirection = 'ltr' | 'rtl';
export type SupportedLanguage = 'en' | 'fr' | 'ar';

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly translate = inject(TranslateService);

  readonly currentLang = this.translate.currentLang;
  readonly supportedLanguages: SupportedLanguage[] = ['en', 'fr', 'ar'];
  readonly direction = signal<LanguageDirection>('ltr');

  constructor() {
    this.init();
  }

  private init(): void {
    const savedLang = this.readSavedLanguage();
    this.translate.setDefaultLang('fr');
    this.applyDirection(savedLang);
    this.translate.use(savedLang).subscribe({
      error: (err) => console.error('i18n FAIL:', savedLang, err),
    });
  }

  setLanguage(lang: string): void {
    if (this.supportedLanguages.includes(lang as SupportedLanguage)) {
      this.translate.use(lang).subscribe({
        error: (err) => console.error('i18n FAIL:', lang, err),
      });
      localStorage.setItem('smp.language', lang);
      this.applyDirection(lang);
    }
  }

  getDirection(): LanguageDirection {
    return this.direction();
  }

  getCurrentLanguage(): SupportedLanguage {
    return (this.translate.currentLang as SupportedLanguage) || 'fr';
  }

  instant(key: string, interpolateParams?: Object): string {
    return this.translate.instant(key, interpolateParams);
  }

  get(key: string, interpolateParams?: Object): Observable<string> {
    return this.translate.get(key, interpolateParams);
  }

  private readSavedLanguage(): SupportedLanguage {
    const saved = localStorage.getItem('smp.language');
    return this.supportedLanguages.includes(saved as SupportedLanguage) ? (saved as SupportedLanguage) : 'fr';
  }

  private applyDirection(lang: string): void {
    const isRtl = lang === 'ar';
    const dir: LanguageDirection = isRtl ? 'rtl' : 'ltr';
    this.direction.set(dir);
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.documentElement.classList.toggle('rtl', isRtl);
  }
}
