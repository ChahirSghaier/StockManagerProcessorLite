import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../services/api-url.service';
import type {
  WhyResponse,
  WhatCausedResponse,
  WhoOverruledResponse,
  TracePathResponse,
  EffectAtResponse,
  CausalDiffResponse,
} from './kernel.types';

@Injectable({ providedIn: 'root' })
export class CausalKernelService {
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
}
