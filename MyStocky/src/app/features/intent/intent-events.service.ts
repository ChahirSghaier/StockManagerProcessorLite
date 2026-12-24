import { Injectable, signal } from '@angular/core';
import type { IntentStatus } from './intent.model';

@Injectable({ providedIn: 'root' })
export class IntentEventsService {
  readonly lastEvent = signal<IntentStatus | null>(null);

  emit(status: IntentStatus): void {
    this.lastEvent.set(status);
  }
}
