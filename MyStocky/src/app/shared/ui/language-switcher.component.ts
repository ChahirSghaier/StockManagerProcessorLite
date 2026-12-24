import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslationService } from '../../core/services/translation.service';

@Component({
  selector: 'app-language-switcher',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  template: `
    <select class="lang-select" [ngModel]="translationService.getCurrentLanguage()" (ngModelChange)="setLanguage($event)">
      <option *ngFor="let lang of translationService.supportedLanguages; trackBy: trackByIndex" [value]="lang">
        {{ flags[lang] }} {{ labels[lang] }}
      </option>
    </select>
  `,
  styles: [
    `
      .lang-select {
        padding: 6px 10px;
        border: 1px solid var(--smp-border);
        background: var(--smp-surface);
        color: var(--smp-text);
        border-radius: 10px;
        font-weight: 800;
        font-size: var(--smp-text-sm);
        cursor: pointer;
        outline: none;
        transition: all 0.2s ease;
        min-height: 32px;
        max-width: 110px;
      }
      .lang-select:hover {
        background: var(--smp-surface-raised);
        border-color: var(--smp-border-strong);
      }
    `,
  ],
})
export class LanguageSwitcherComponent {
  readonly trackByIndex = (i: number) => i;
  readonly translationService = inject(TranslationService);

  readonly flags: Record<string, string> = { fr: '🇫🇷', ar: '🇹🇳', en: '🇬🇧' };
  readonly labels: Record<string, string> = { fr: 'FR', ar: 'AR', en: 'EN' };

  setLanguage(lang: string): void {
    this.translationService.setLanguage(lang);
  }
}
