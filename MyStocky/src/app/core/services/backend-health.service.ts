import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal, computed } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { LocalServerConfig, SetupStatusResponse } from '../models/smp.types';
import { LocalConfigService } from './local-config.service';

export type BackendHealthState = 'UNKNOWN' | 'INITIALIZING' | 'READY' | 'FAILED';

export interface BackendHealthStatus {
  state: BackendHealthState | string;
  apiBaseUrl: string;
  latencyMs?: number;
  setupRequired?: boolean;
  adminExists?: boolean;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class BackendHealthService {
  private readonly http = inject(HttpClient);
  private readonly localConfig = inject(LocalConfigService);

  private readonly stateSignal = signal<BackendHealthState>('UNKNOWN');

  readonly state = this.stateSignal.asReadonly();
  readonly isConnected = computed(() => this.stateSignal() === 'READY');
  readonly isOffline = computed(() => this.stateSignal() === 'FAILED');
  readonly isInitializing = computed(() => this.stateSignal() === 'INITIALIZING');
  readonly apiBaseUrl = this.localConfig.apiBaseUrl;

  // Legacy full status — updated only by explicit check() (test connection in settings)
  private readonly statusSignal = signal<BackendHealthStatus>({
    state: 'UNKNOWN',
    apiBaseUrl: this.localConfig.apiBaseUrl(),
    message: 'Backend diagnosis not started.',
  });
  readonly status = this.statusSignal.asReadonly();

  updatePhase(phase: string): void {
    switch (phase) {
      case 'BACKEND_READY':
        this.stateSignal.set('READY');
        break;
      case 'BACKEND_FAILED':
        this.stateSignal.set('FAILED');
        break;
      case 'STARTING_BACKEND':
      case 'BOOTING':
        this.stateSignal.set('INITIALIZING');
        break;
    }
  }

  check(server?: LocalServerConfig): Observable<BackendHealthStatus> {
    const apiBaseUrl = this.toApiBaseUrl(server);
    const startedAt = performance.now();

    return this.http.get<SetupStatusResponse>(`${apiBaseUrl}/setup/status`).pipe(
      map((response) => {
        this.stateSignal.set(response.state === 'READY' ? 'READY' : 'INITIALIZING');
        const status: BackendHealthStatus = {
          state: response.state ?? 'READY',
          apiBaseUrl,
          latencyMs: Math.round(performance.now() - startedAt),
          setupRequired: response.setupRequired,
          adminExists: response.adminExists,
          message: response.setupRequired
            ? 'Backend reachable, proprietary setup required.'
            : 'Backend reachable and already configured.',
        };
        this.statusSignal.set(status);
        return status;
      }),
      catchError(() => {
        this.stateSignal.set('FAILED');
        const status: BackendHealthStatus = {
          state: 'FAILED',
          apiBaseUrl,
          latencyMs: Math.round(performance.now() - startedAt),
          message: 'Backend unreachable. Check IP, port, HTTPS and local certificate.',
        };
        this.statusSignal.set(status);
        return of(status);
      }),
    );
  }

  checkCurrent(): Observable<BackendHealthStatus> {
    return this.check(this.localConfig.config()?.server);
  }

  private toApiBaseUrl(server?: LocalServerConfig): string {
    if (!server || server.host === 'relative' || server.port === 0) {
      return this.localConfig.apiBaseUrl();
    }
    const protocol = server.secure ? 'https' : 'http';
    return `${protocol}://${server.host || 'localhost'}:${Number(server.port || 8080)}/api`;
  }
}
