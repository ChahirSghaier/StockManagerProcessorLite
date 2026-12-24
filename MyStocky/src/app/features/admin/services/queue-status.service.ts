import { Injectable, signal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class QueueStatusService {
  private readonly statusSignal = signal<QueueStatus>({
    pending: 0, retrying: 0, poisoned: 0, archived: 0,
    total: 0, totalToday: 0, avgRetryCount: 0, oldestAgeSec: 0,
    lastSuccess: null, lastFailure: null,
  });
  private readonly entriesSignal = signal<QueueEntry[]>([]);
  private readonly archiveSignal = signal<QueueEntry[]>([]);
  private readonly loadingSignal = signal(false);
  private readonly errorSignal = signal<string | null>(null);

  readonly status = this.statusSignal.asReadonly();
  readonly entries = this.entriesSignal.asReadonly();
  readonly archivedEntries = this.archiveSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();

  // Legacy observable API (for existing subscribers)
  readonly status$ = new BehaviorSubject<QueueStatus>(this.statusSignal());
  readonly entries$ = new BehaviorSubject<QueueEntry[]>([]);
  readonly loading$ = new BehaviorSubject(false);
  readonly error$ = new BehaviorSubject<string | null>(null);

  private get api(): ElectronApi | null {
    return (window as any).electronAPI ?? null;
  }

  async refreshStatus(): Promise<void> {
    const api = this.api;
    if (!api) return;
    this.loadingSignal.set(true);
    this.loading$.next(true);
    this.errorSignal.set(null);
    this.error$.next(null);
    try {
      const [s, list, archive] = await Promise.all([
        api.getQueueStatus(),
        api.getQueueList(),
        api.getQueueArchiveList(),
      ]);
      this.statusSignal.set(s);
      this.status$.next(s);
      this.entriesSignal.set(list);
      this.entries$.next(list);
      this.archiveSignal.set(archive);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load queue';
      this.errorSignal.set(msg);
      this.error$.next(msg);
    } finally {
      this.loadingSignal.set(false);
      this.loading$.next(false);
    }
  }

  async discard(entryId: string): Promise<void> {
    const api = this.api;
    if (!api) return;
    await api.discardQueueEntry(entryId);
    await this.refreshStatus();
  }

  async archive(entryId: string): Promise<void> {
    const api = this.api;
    if (!api) return;
    await api.archiveQueueEntry(entryId);
    await this.refreshStatus();
  }

  async retrySingle(entryId: string): Promise<void> {
    const api = this.api;
    if (!api) return;
    await api.retryQueueEntry(entryId);
    await this.refreshStatus();
  }

  async flushAll(): Promise<void> {
    const api = this.api;
    if (!api) return;
    await api.retryQueue();
    await this.refreshStatus();
  }

  async purgeStale(): Promise<void> {
    const api = this.api;
    if (!api) return;
    await api.purgeStaleEntries();
    await this.refreshStatus();
  }
}
