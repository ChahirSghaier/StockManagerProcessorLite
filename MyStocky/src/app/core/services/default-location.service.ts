import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { AuthSessionService } from './auth-session.service';
import { StockQueryService } from '../../features/stock/services/stock-query.service';
import { DefaultLocationResponse } from '../../features/stock/models/stock.model';

@Injectable({ providedIn: 'root' })
export class DefaultLocationService {
  private readonly stockRepo = inject(StockQueryService);
  private readonly session = inject(AuthSessionService);
  private activeRequest: Subscription | null = null;

  readonly location = signal<DefaultLocationResponse | null>(null);
  readonly status = signal<'loading' | 'configured' | 'not-configured' | 'error'>('loading');

  constructor() {
    effect((onCleanup) => {
      const authenticated = this.session.isAuthenticated();
      const role = this.session.role();

      if (!authenticated || !role) {
        this.activeRequest?.unsubscribe();
        this.activeRequest = null;
        this.location.set(null);
        this.status.set('loading');
        return;
      }

      const request = this.startLoad();
      onCleanup(() => request.unsubscribe());
    }, { allowSignalWrites: true });
  }

  load(): void {
    if (!this.session.isAuthenticated() || !this.session.role()) return;
    this.startLoad();
  }

  private startLoad(): Subscription {
    this.activeRequest?.unsubscribe();
    this.status.set('loading');
    this.location.set(null);
    const request = this.stockRepo.getDefaultLocation().subscribe({
      next: (loc) => {
        this.location.set(loc);
        this.status.set(loc ? 'configured' : 'not-configured');
      },
      error: (error: unknown) => {
        this.location.set(null);
        this.status.set(this.isDefaultLocationMissing(error) ? 'not-configured' : 'error');
      },
    });
    this.activeRequest = request;
    return request;
  }

  private isDefaultLocationMissing(error: unknown): boolean {
    if (!(error instanceof HttpErrorResponse) || error.status !== 400) return false;

    const message = error.error?.message;
    if (typeof message !== 'string') return false;

    const normalized = message.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return normalized.includes('aucun emplacement de stock par defaut configure');
  }

  get defaultCode(): string {
    return this.location()?.code ?? '';
  }
}
