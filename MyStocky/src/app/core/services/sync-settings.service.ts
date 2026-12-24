import { Injectable, signal } from '@angular/core';

export interface SyncSettings {
  replayIntervalSeconds: number;
  maxRetries: number;
  autoRetry: boolean;
  archiveRetentionDays: number;
}

const SETTINGS_KEY = 'smp.offline.sync.v1';

const DEFAULTS: SyncSettings = {
  replayIntervalSeconds: 3,
  maxRetries: 10,
  autoRetry: true,
  archiveRetentionDays: 30,
};

@Injectable({ providedIn: 'root' })
export class SyncSettingsService {
  private readonly settingsSignal = signal<SyncSettings>(this.read());

  readonly settings = this.settingsSignal.asReadonly();

  update(partial: Partial<SyncSettings>): void {
    const current = this.settingsSignal();
    const next = { ...current, ...partial };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    this.settingsSignal.set(next);
  }

  reset(): void {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULTS));
    this.settingsSignal.set(DEFAULTS);
  }

  private read(): SyncSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...DEFAULTS, ...parsed };
      }
    } catch {}
    return { ...DEFAULTS };
  }
}
