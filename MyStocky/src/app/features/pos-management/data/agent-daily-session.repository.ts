import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { ApiUrlService } from '../../../core/services/api-url.service';
import {
  AgentDailySession,
  AgentDailySessionDetail,
  AgentDailySessionFilter,
  AgentDailySessionRequest,
  AgentPresenceSummary,
  CashReconciliationDTO,
} from '../models/agent-daily-session.model';

const CASH_RECONCILIATION_DEFERRED = 'Cash reconciliation endpoints are deferred for SMP Lite RC1.';

@Injectable({ providedIn: 'root' })
export class AgentDailySessionRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  /** Ouvre la session du jour (idempotent) */
  openSession(request: AgentDailySessionRequest = {}): Observable<AgentDailySession> {
    return this.http.post<AgentDailySession>(this.api.url('/agent/daily-sessions/open'), request);
  }

  /** Ferme la session du jour */
  closeSession(request: AgentDailySessionRequest = {}): Observable<AgentDailySession> {
    return this.http.post<AgentDailySession>(this.api.url('/agent/daily-sessions/close'), request);
  }

  /** Récupère la session ouverte du jour, null si aucune */
  getCurrentSession(): Observable<AgentDailySession | null> {
    return this.http.get<AgentDailySession | null>(this.api.url('/agent/daily-sessions/current'));
  }

  /** Historique de mes sessions */
  getHistory(page = 0, size = 10): Observable<PagedResponse<AgentDailySession>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PagedResponse<AgentDailySession>>(this.api.url('/agent/daily-sessions/history'), { params });
  }

  /** Admin : toutes les sessions */
  getAllSessions(page = 0, size = 20, filter: AgentDailySessionFilter = {}): Observable<PagedResponse<AgentDailySession>> {
    const params = this.toParams({ ...filter, page, size });
    return this.http.get<PagedResponse<AgentDailySession>>(this.api.url('/admin/daily-sessions'), { params });
  }

  /** Admin : detail operationnel d'une session agent */
  getSessionDetail(sessionId: string, page = 0, size = 10): Observable<AgentDailySessionDetail> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<AgentDailySessionDetail>(this.api.url(`/admin/daily-sessions/${sessionId}`), { params });
  }

  /** Admin : reconciliation de caisse */
  getReconciliation(sessionId: string): Observable<CashReconciliationDTO> {
    return throwError(() => new Error(CASH_RECONCILIATION_DEFERRED));
  }

  /** Admin : verification caisse par admin */
  verifyCash(sessionId: string, data: CashReconciliationDTO): Observable<AgentDailySession> {
    return throwError(() => new Error(CASH_RECONCILIATION_DEFERRED));
  }

  /** Admin : résumé de présence du jour */
  getPresenceSummary(date?: string): Observable<AgentPresenceSummary> {
    let params = new HttpParams();
    if (date) {
      params = params.set('date', date);
    }
    return this.http.get<AgentPresenceSummary>(this.api.url('/admin/daily-sessions/presence-summary'), { params });
  }

  private toParams(filter: AgentDailySessionFilter): HttpParams {
    return Object.entries(filter).reduce((params, [key, value]) => {
      if (value === undefined || value === null || value === '') {
        return params;
      }
      if (key === 'period' && value === 'CUSTOM') {
        return params;
      }
      return params.set(key, String(value));
    }, new HttpParams());
  }
}
