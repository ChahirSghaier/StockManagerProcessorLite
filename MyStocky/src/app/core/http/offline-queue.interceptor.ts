import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, of, switchMap } from 'rxjs';
import { BackendHealthService } from '../services/backend-health.service';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const offlineQueueInterceptor: HttpInterceptorFn = (req, next) => {
  if (!MUTATION_METHODS.has(req.method) || !req.url.includes('/api/')) {
    return next(req);
  }

  // The Electron queue persists/replays JSON bodies only. Multipart image uploads must
  // reach the API directly so an unavailable backend becomes a real, retryable error.
  if (typeof FormData !== 'undefined' && req.body instanceof FormData) {
    return next(req);
  }

  // Never intercept login — queuing auth would produce a fake success with no token
  if (req.url.includes('/auth/login')) {
    return next(req);
  }

  // Setup must reach the backend synchronously.
  if (req.url.includes('/api/setup/')) {
    return next(req);
  }

  const health = inject(BackendHealthService);
  if (health.isConnected()) {
    return next(req);
  }

  const electronApi = (window as any).electronAPI;
  if (!electronApi?.enqueueRequest) {
    return next(req);
  }

  const urlObj = new URL(req.url);
  const idempotencyKey = req.headers.get('Idempotency-Key') || undefined;

  // Capture all headers already set by earlier interceptors (auth, idempotency, etc.)
  const headers: Record<string, string> = {};
  req.headers.keys().forEach((key) => {
    const value = req.headers.get(key);
    if (value !== null) headers[key] = value;
  });

  return from(
    electronApi.enqueueRequest({
      method: req.method,
      path: urlObj.pathname + urlObj.search,
      headers,
      body: req.body,
      idempotencyKey,
    }) as Promise<{ queueId: string }>
  ).pipe(
    switchMap((result) => {
      return of(
        new HttpResponse({
          status: 202,
          body: { queued: true, queueId: result.queueId },
        })
      );
    })
  );
};
