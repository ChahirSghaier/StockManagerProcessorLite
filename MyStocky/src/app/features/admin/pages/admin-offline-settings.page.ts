import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SyncSettingsService } from '../../../core/services/sync-settings.service';

@Component({
  selector: 'app-admin-offline-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, PageHeaderComponent],
  template: `
    <app-page-header
      title="Offline Synchronization"
      subtitle="Settings"
      description="Configure how the app behaves when offline and how it replays queued requests."
    />

    <section class="smp-card">
      <div class="field">
        <label for="interval">Replay interval (seconds)</label>
        <input id="interval" type="number" min="1" max="60"
          [ngModel]="settings().replayIntervalSeconds"
          (ngModelChange)="update('replayIntervalSeconds', $event)" />
        <p class="hint">How long to wait between replay attempts (1–60s). Lower = faster retry, higher = less CPU.</p>
      </div>
      <div class="field">
        <label for="retries">Max retries per entry</label>
        <input id="retries" type="number" min="0" max="100"
          [ngModel]="settings().maxRetries"
          (ngModelChange)="update('maxRetries', $event)" />
        <p class="hint">Maximum number of times an entry is retried before being archived as poison.</p>
      </div>
      <div class="field toggle">
        <label>
          <input type="checkbox"
            [checked]="settings().autoRetry"
            (change)="toggleAutoRetry()" />
          <span>Auto-retry when back online</span>
        </label>
        <p class="hint">When enabled, queued requests are replayed automatically once connectivity is restored.</p>
      </div>
    </section>

    <section class="smp-card">
      <h3>Archive & Purge</h3>
      <div class="field">
        <label for="retention">Archive retention (days)</label>
        <input id="retention" type="number" min="1" max="365"
          [ngModel]="settings().archiveRetentionDays"
          (ngModelChange)="update('archiveRetentionDays', $event)" />
        <p class="hint">Archived entries older than this are eligible for purge (1–365 days).</p>
      </div>
      <div class="field">
        <button type="button" class="smp-action-secondary" (click)="purgeArchive()" [disabled]="purging()">
          {{ purging() ? 'Purging...' : 'Purge Archive Now' }}
        </button>
        <p class="hint" *ngIf="purgeResult() as r">{{ r }}</p>
      </div>
    </section>

  <section class="smp-card actions">
      <p class="info">Settings are stored in the browser's local storage and persist across restarts.</p>
      <button type="button" class="smp-action-secondary" (click)="reset()">Reset to defaults</button>
    </section>
  `,
  styles: [`
    .field { margin-bottom: 20px; }
    .field label { display: block; font-weight: 600; margin-bottom: 4px; font-size: 0.9rem; }
    .field input[type="number"] { width: 120px; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--smp-border, #333); background: var(--smp-bg-card, #1e1e1e); color: inherit; font-size: 0.9rem; }
    .field.toggle label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
    .field.toggle input[type="checkbox"] { width: 18px; height: 18px; accent-color: var(--smp-primary, #4fc3f7); }
    .hint { margin: 4px 0 0; font-size: 0.78rem; color: var(--smp-text-muted, #999); }
    .info { font-size: 0.82rem; color: var(--smp-text-muted, #999); margin: 0 0 12px; }
    .actions { display: flex; flex-direction: column; align-items: flex-start; }
  `],
})
export class AdminOfflineSettingsPage {
  private readonly syncSettings = inject(SyncSettingsService);
  readonly settings = this.syncSettings.settings;
  readonly purging = signal(false);
  readonly purgeResult = signal<string | null>(null);
  private readonly api = () => (window as any).electronAPI as ElectronApi | null;

  update(key: 'replayIntervalSeconds' | 'maxRetries' | 'archiveRetentionDays', value: number): void {
    const max = key === 'archiveRetentionDays' ? 365 : (key === 'replayIntervalSeconds' ? 60 : 100);
    const num = Math.max(1, Math.min(max, Math.floor(value)));
    this.syncSettings.update({ [key]: num });
  }

  toggleAutoRetry(): void {
    this.syncSettings.update({ autoRetry: !this.settings().autoRetry });
  }

  async purgeArchive(): Promise<void> {
    const api = this.api();
    if (!api) { this.purgeResult.set('Electron API not available'); return; }
    this.purging.set(true);
    this.purgeResult.set(null);
    try {
      await api.purgeStaleEntries();
      this.purgeResult.set(`Archived entries older than ${this.settings().archiveRetentionDays} days purged.`);
    } catch (e: unknown) {
      this.purgeResult.set(e instanceof Error ? e.message : 'Purge failed');
    } finally {
      this.purging.set(false);
    }
  }

  reset(): void {
    this.syncSettings.reset();
  }
}
