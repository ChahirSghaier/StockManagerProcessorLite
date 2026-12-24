import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
  duration: number;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly translate = inject(TranslateService);
  readonly toasts = signal<ToastMessage[]>([]);
  private lastToast?: { fingerprint: string; shownAt: number };

  success(message: string, duration = 3000): void {
    this.show(message, 'success', duration);
  }

  error(message: string, duration = 5000): void {
    this.show(message, 'error', duration);
  }

  warning(message: string, duration = 4000): void {
    this.show(message, 'warning', duration);
  }

  info(message: string, duration = 3000): void {
    this.show(message, 'info', duration);
  }

  private show(message: string, type: ToastMessage['type'], duration: number): void {
    const resolvedMessage = this.resolveMessage(message, type);
    const fingerprint = `${type}:${resolvedMessage}`;
    const now = Date.now();
    if (this.lastToast?.fingerprint === fingerprint && now - this.lastToast.shownAt < 750) {
      return;
    }
    this.lastToast = { fingerprint, shownAt: now };

    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.toasts.update((list) => [...list, { id, message: resolvedMessage, type, duration }]);
    setTimeout(() => this.dismiss(id), duration);
  }

  private resolveMessage(message: string, type: ToastMessage['type']): string {
    const value = typeof message === 'string' ? message.trim() : '';
    if (!value || value === 'common.error' || value === 'common.success') {
      return this.fallbackMessage(type);
    }

    const translated = this.translate.instant(value);
    if (typeof translated === 'string' && translated.trim() && translated !== value) {
      return translated;
    }

    // ngx-translate returns the input unchanged when a key is missing or not loaded yet.
    // Never let a dotted technical key escape into a user-facing notification.
    if (/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/.test(value)) {
      return this.fallbackMessage(type);
    }

    return value;
  }

  private fallbackMessage(type: ToastMessage['type']): string {
    const key = `toast.fallback.${type}`;
    const translated = this.translate.instant(key);
    if (typeof translated === 'string' && translated.trim() && translated !== key) {
      return translated;
    }

    const lang = (this.translate.currentLang || this.translate.defaultLang || 'fr').toLowerCase().split('-')[0];
    const messages: Record<string, Record<ToastMessage['type'], string>> = {
      fr: {
        success: 'Opération effectuée avec succès.',
        error: 'Une erreur est survenue lors de l’enregistrement.',
        warning: 'Cette opération nécessite votre attention.',
        info: 'Une information a été mise à jour.',
      },
      en: {
        success: 'The operation completed successfully.',
        error: 'An error occurred while saving.',
        warning: 'This operation needs your attention.',
        info: 'Information has been updated.',
      },
      ar: {
        success: 'تمت العملية بنجاح.',
        error: 'حدث خطأ أثناء الحفظ.',
        warning: 'تتطلب هذه العملية انتباهك.',
        info: 'تم تحديث المعلومات.',
      },
    };
    return messages[lang]?.[type] ?? messages['fr'][type];
  }

  dismiss(id: string): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
