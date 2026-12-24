import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../core/services/api-url.service';
import type { CausalGraphResponse } from '../features/causal/causal.model';

export interface WhyResponse {
  readonly query: string;
  readonly from: string;
  readonly to: string;
  readonly productId: string | null;
  readonly snapshotBefore: Record<string, number>;
  readonly snapshotAfter: Record<string, number>;
  readonly delta: Record<string, number>;
  readonly causalExplanation: CausalExplanationEntry[];
  readonly formula: string;
}

export interface CausalExplanationEntry {
  readonly productId: string;
  readonly originType: string;
  readonly movementType: string;
  readonly effect: number;
  readonly edgeType: string | null;
  readonly compensatesMovementId: string | null;
}

export interface WhatCausedResponse {
  readonly query: string;
  readonly productId: string;
  readonly deltaAtEvent: number;
  readonly atTime: string;
  readonly rootIntents: CausalRootEntry[];
  readonly terminationReason: string;
}

export interface CausalRootEntry {
  readonly intentId: string;
  readonly intentKind: string;
  readonly effect: number;
  readonly edgeType: string;
  readonly linkedTo: string;
}

export interface WhoOverruledResponse {
  readonly query: string;
  readonly targetIntentId: string;
  readonly targetIntentKind: string;
  readonly competingIntents: CompetingIntent[];
  readonly resolution: string;
}

export interface CompetingIntent {
  readonly intentId: string;
  readonly intentKind: string;
  readonly priorityClass: string;
  readonly edgeType: string;
}

export interface TracePathResponse {
  readonly query: string;
  readonly rootId: string;
  readonly graph: CausalGraphResponse;
}

export interface EffectAtResponse {
  readonly query: string;
  readonly productId: string;
  readonly atTime: string;
  readonly stockState: number;
  readonly appliedIntents: AppliedIntent[];
  readonly compensatedDelta: number;
}

export interface AppliedIntent {
  readonly intentId: string;
  readonly intentKind: string;
  readonly movementId: string;
  readonly quantity: number;
  readonly movementType: string;
}

export interface CausalDiffResponse {
  readonly from: string;
  readonly to: string;
  readonly snapshotDiff: Record<string, SnapshotDiff>;
  readonly causalExplanation: CausalExplanationEntry[];
  readonly netComputation: string;
}

export interface SnapshotDiff {
  readonly productId: string;
  readonly delta: number;
}

export interface IntentLogEntry {
  readonly id: string;
  readonly kind: string;
  readonly correlationId: string;
  readonly source: string;
  readonly userId: string;
  readonly success: boolean;
  readonly emittedAt: string;
  readonly completedAt: string;
  readonly payload: string;
  readonly result: string;
  readonly durationMs: number;
}

export interface PagedIntentLog {
  readonly content: IntentLogEntry[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalElements: number;
  readonly totalPages: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
}

@Injectable({ providedIn: 'root' })
export class CausalApiService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  why(productId: string | null, from: string, to: string): Observable<WhyResponse> {
    const params: Record<string, string> = { from, to };
    if (productId) params['productId'] = productId;
    return this.http.get<WhyResponse>(this.api.url('/admin/causal/query/why'), { params });
  }

  whatCaused(productId: string, direction: string, at: string): Observable<WhatCausedResponse> {
    return this.http.get<WhatCausedResponse>(this.api.url('/admin/causal/query/what-caused'), {
      params: { productId, direction, at },
    });
  }

  whoOverruled(intentId: string): Observable<WhoOverruledResponse> {
    return this.http.get<WhoOverruledResponse>(this.api.url('/admin/causal/query/who-overruled'), {
      params: { intentId },
    });
  }

  tracePath(id: string, type: string, maxDepth = 5): Observable<TracePathResponse> {
    return this.http.get<TracePathResponse>(this.api.url('/admin/causal/query/trace-path'), {
      params: { id, type, maxDepth: String(maxDepth) },
    });
  }

  effectAt(productId: string, at: string): Observable<EffectAtResponse> {
    return this.http.get<EffectAtResponse>(this.api.url('/admin/causal/query/effect-at'), {
      params: { productId, at },
    });
  }

  diff(from: string, to: string): Observable<CausalDiffResponse> {
    return this.http.get<CausalDiffResponse>(this.api.url('/admin/causal/diff'), {
      params: { from, to },
    });
  }

  recentIntents(page = 0, size = 20): Observable<PagedIntentLog> {
    return this.http.get<PagedIntentLog>(this.api.url('/admin/intents/recent'), {
      params: { page: String(page), size: String(size) },
    });
  }

  intentById(id: string): Observable<IntentLogEntry> {
    return this.http.get<IntentLogEntry>(this.api.url(`/admin/intents/${id}`));
  }
}
