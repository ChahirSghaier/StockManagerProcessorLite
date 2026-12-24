import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

export type SmpTheme = 'light' | 'dark' | 'system';

const THEME_KEY = 'smp.theme.v1';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly themeSignal = signal<SmpTheme>(this.readTheme());

  readonly theme = this.themeSignal.asReadonly();
  readonly effectiveTheme = computed(() => {
    const selected = this.themeSignal();
    if (selected !== 'system') {
      return selected;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  constructor() {
    this.apply(this.themeSignal());
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.apply(this.themeSignal()));
  }

  setTheme(theme: SmpTheme): void {
    localStorage.setItem(THEME_KEY, theme);
    this.themeSignal.set(theme);
    this.apply(theme);
  }

  toggle(): void {
    this.setTheme(this.effectiveTheme() === 'dark' ? 'light' : 'dark');
  }

  private readTheme(): SmpTheme {
    const raw = localStorage.getItem(THEME_KEY);
    return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
  }

  private apply(theme: SmpTheme): void {
    const effective = theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : theme === 'system' ? 'light' : theme;
    this.document.documentElement.dataset['theme'] = effective;
  }
}