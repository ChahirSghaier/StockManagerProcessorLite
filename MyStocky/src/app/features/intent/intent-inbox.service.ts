import { Injectable, inject, signal } from '@angular/core';
import { IntentKernelService } from '../../core/kernel/intent-kernel.service';
import type { IntentInboxEntry } from './intent.model';

@Injectable({ providedIn: 'root' })
export class IntentInboxService {
  private readonly kernel = inject(IntentKernelService);
  readonly entries = signal<IntentInboxEntry[]>([]);

  load(): void {
    this.kernel.inbox().subscribe((data) => {
      const response = data as { entries?: IntentInboxEntry[] };
      this.entries.set(response.entries ?? []);
    });
  }
}
