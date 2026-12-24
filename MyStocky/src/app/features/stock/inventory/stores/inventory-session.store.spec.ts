import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { PagedResponse } from '../../../../core/models/paged-response.model';
import { InventorySessionStore } from './inventory-session.store';
import { InventorySessionService } from '../services/inventory-session.service';
import { InventorySessionResponse, RecordCountRequest } from '../models/inventory-session.model';
import { InventorySessionStatus } from '../models/inventory-session-status.enum';
import { InventoryScope } from '../models/inventory-scope.enum';

const SESSION: InventorySessionResponse = {
  id: 's1',
  sessionNumber: 'INV-2026-0001',
  status: InventorySessionStatus.OPEN,
  scope: InventoryScope.LOCATION,
  lines: [],
  totalExpected: 0,
  totalCounted: 0,
  totalDifference: 0,
  createdAt: '2026-08-03T10:00:00',
  createdBy: 'admin',
};

const EMPTY_PAGE: PagedResponse<InventorySessionResponse> = {
  content: [],
  page: 0,
  pageSize: 20,
  totalElements: 0,
  totalPages: 0,
  hasNext: false,
  hasPrevious: false,
};

describe('InventorySessionStore (S9.2 P2)', () => {
  let store: InventorySessionStore;
  let service: jasmine.SpyObj<InventorySessionService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<InventorySessionService>('InventorySessionService', [
      'list', 'getById', 'create', 'open', 'recordCount', 'submit', 'approve', 'cancel',
    ]);
    service.list.and.returnValue(of(EMPTY_PAGE));
    TestBed.configureTestingModule({
      providers: [
        InventorySessionStore,
        { provide: InventorySessionService, useValue: service },
        provideHttpClient(),
      ],
    });
    store = TestBed.inject(InventorySessionStore);
  });

  it('ignores a second recordCount while one is in flight (P2-7)', () => {
    const pending = new Subject<InventorySessionResponse>();
    service.recordCount.and.returnValue(pending);

    const first = store.recordCount({ sessionId: 's1', productId: 'p1', unit: 'PIECE', countedQuantity: 5 } as RecordCountRequest);
    const second = store.recordCount({ sessionId: 's1', productId: 'p2', unit: 'PIECE', countedQuantity: 9 } as RecordCountRequest);

    let emissions = 0;
    first.subscribe(() => emissions++);
    second.subscribe(() => emissions++);

    expect(service.recordCount).toHaveBeenCalledTimes(1);
    expect(store.saving()).toBeTrue();

    pending.next(SESSION);
    pending.complete();

    expect(emissions).toBe(1);
    expect(store.saving()).toBeFalse();
  });

  it('updates the selected session after a count without reloading page data', () => {
    const updated = { ...SESSION, totalCounted: 5 };
    service.recordCount.and.returnValue(of(updated));
    store.selectedSession.set(SESSION);
    const refresh = spyOn(store, 'refresh');

    store.recordCount({ sessionId: 's1', productId: 'p1', unit: 'PIECE', countedQuantity: 5 } as RecordCountRequest).subscribe();

    expect(store.selectedSession()).toBe(updated);
    expect(refresh).not.toHaveBeenCalled();
    expect(service.list).not.toHaveBeenCalled();
  });
});
