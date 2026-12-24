import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';

const CASH_MOVEMENTS_DEFERRED = 'Cash movement endpoints are deferred for SMP Lite RC1.';

export interface CashMovementRequest {
  type: 'IN' | 'OUT';
  amount: number;
  reason?: string;
}

export interface CashMovement {
  id: string;
  sessionId: string;
  agentId: string;
  eventType: string;
  entityType: string;
  entityId: string;
  label: string;
  details: string;
  amount: number;
  timestamp: string;
}

@Injectable({ providedIn: 'root' })
export class CashMovementService {
  recordMovement(request: CashMovementRequest): Observable<CashMovement[]> {
    return throwError(() => new Error(CASH_MOVEMENTS_DEFERRED));
  }

  getMovements(): Observable<CashMovement[]> {
    return throwError(() => new Error(CASH_MOVEMENTS_DEFERRED));
  }
}
