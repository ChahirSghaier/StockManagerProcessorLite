import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiUrlService } from '../../core/services/api-url.service';
import type { BusinessIntent } from './intent.model';

export interface IntentTrace {
  readonly intentKind: string;
  readonly correlationId: string;
  readonly timestamp: string;
  readonly success: boolean;
  readonly durationMs: number;
  readonly origin: string;
}

@Injectable({ providedIn: 'root' })
export class IntentTracer {
  private readonly buffer: IntentTrace[] = [];
  private static readonly MAX_TRACES = 1000;
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  trace(intent: BusinessIntent, success: boolean, durationMs: number, origin: string): void {
    const entry: IntentTrace = {
      intentKind: intent.kind,
      correlationId: intent.ctx.correlationId,
      timestamp: new Date().toISOString(),
      success,
      durationMs,
      origin,
    };
    this.buffer.unshift(entry);
    if (this.buffer.length > IntentTracer.MAX_TRACES) {
      this.buffer.length = IntentTracer.MAX_TRACES;
    }
    this.persistToBackend(intent, success, durationMs, origin);
  }

  recent(count = 50): IntentTrace[] {
    return this.buffer.slice(0, count);
  }

  all(): readonly IntentTrace[] {
    return this.buffer;
  }

  private persistToBackend(intent: BusinessIntent, success: boolean, durationMs: number, origin: string): void {
    this.http.post(this.api.url('/admin/intents'), {
      kind: intent.kind,
      correlationId: intent.ctx.correlationId,
      source: origin,
      userId: intent.ctx.userId,
      warehouseScope: intent.ctx.warehouseScope,
      payload: JSON.stringify(intent),
      result: JSON.stringify({ success }),
      success,
      durationMs,
    }).subscribe({
      error: () => {},
    });
  }
}
