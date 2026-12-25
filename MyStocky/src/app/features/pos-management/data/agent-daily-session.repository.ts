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
  AgentSessionOverview,
  AgentSessionPagedResponse,
  CashReconciliationDTO,
  ScheduleSessionRequest,
} from '../models/agent-daily-session.model';

const CASH_RECONCILIATION_DEFERRED = 'Cash reconciliation endpoints are deferred for SMP Lite RC1.';

@Injectable({ providedIn: 'root' })
export class AgentDailySessionRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  /** Ouvre la session du jour ou une session planifiee */
  openSession(request: AgentDailySessionRequest = {}): Observable<AgentDailySession> {
    return this.http.post<AgentDailySession>(this.api.url('/agent/daily-sessions/open'), request);
  }

  /** Ferme la session ouverte */
  closeSession(request: AgentDailySessionRequest = {}): Observable<AgentDailySession> {
    return this.http.post<AgentDailySession>(this.api.url('/agent/daily-sessions/close'), request);
  }

  /** Recupere la session ouverte du jour, null si aucune */
  getCurrentSession(): Observable<AgentDailySession | null> {
    return this.http.get<AgentDailySession | null>(this.api.url('/agent/daily-sessions/current'));
  }

  /** Cockpit Agent : session active, prochaines sessions, ventes du jour */
  getOverview(): Observable<AgentSessionOverview> {
    return this.http.get<AgentSessionOverview>(this.api.url('/agent/daily-sessions/overview'));
  }

  /** Historique de mes sessions */
  getHistory(page = 0, size = 10, filter: AgentDailySessionFilter = {}): Observable<AgentSessionPagedResponse> {
    const params = this.toParams({ ...filter, page, size });
    return this.http.get<AgentSessionPagedResponse>(this.api.url('/agent/daily-sessions/history'), { params });
  }

  /** Detail d'une de mes sessions (Agent) ou quelconque (Admin) */
  getAgentSessionDetail(sessionId: string, page = 0, size = 10): Observable<AgentDailySessionDetail> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<AgentDailySessionDetail>(this.api.url(`/agent/daily-sessions/${sessionId}`), { params });
  }

  /** Admin : toutes les sessions avec summary global */
  getAllSessions(page = 0, size = 20, filter: AgentDailySessionFilter = {}): Observable<AgentSessionPagedResponse> {
    const params = this.toParams({ ...filter, page, size });
    return this.http.get<AgentSessionPagedResponse>(this.api.url('/admin/daily-sessions'), { params });
  }

  /** Admin : planifier une session pour un agent */
  scheduleSession(request: ScheduleSessionRequest): Observable<AgentDailySession> {
    return this.http.post<AgentDailySession>(this.api.url('/admin/daily-sessions'), request);
  }

  /** Admin : modifier une session */
  updateSession(sessionId: string, request: Partial<ScheduleSessionRequest>): Observable<AgentDailySession> {
    return this.http.patch<AgentDailySession>(this.api.url(`/admin/daily-sessions/${sessionId}`), request);
  }

  /** Admin : annuler une session planifiee */
  cancelSession(sessionId: string, reason?: string): Observable<AgentDailySession> {
    return this.http.post<AgentDailySession>(this.api.url(`/admin/daily-sessions/${sessionId}/cancel`), { reason });
  }

  /** Admin : cloturer une session ouverte */
  adminCloseSession(sessionId: string, request: AgentDailySessionRequest = {}): Observable<AgentDailySession> {
    return this.http.post<AgentDailySession>(this.api.url(`/admin/daily-sessions/${sessionId}/close`), request);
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

  /** Admin : resume de presence du jour */
  getPresenceSummary(date?: string): Observable<AgentPresenceSummary> {
    let params = new HttpParams();
    if (date) {
      params = params.set('date', date);
    }
    return this.http.get<AgentPresenceSummary>(this.api.url('/admin/daily-sessions/presence-summary'), { params });
  }

  /** Export PDF ou CSV du rapport de cloture d'une session */
  downloadSessionReport(sessionId: string, format: 'PDF' | 'CSV' = 'PDF'): Observable<Blob> {
    return this.http.post(
      this.api.url(`/export/sessions/${encodeURIComponent(sessionId)}/report?format=${format}`),
      {},
      { responseType: 'blob' },
    );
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
