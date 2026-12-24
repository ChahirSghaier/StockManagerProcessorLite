import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { StockMovementStore } from './stock-movement.store';
import { StockMovementService } from '../services/stock-movement.service';
import { StockIntentFactory } from '../services/stock-intent.factory';
import { StockEntryRequest, StockMovementResult } from '../models/stock.model';

describe('StockMovementStore', () => {
  let store: StockMovementStore;
  let service: jasmine.SpyObj<StockMovementService>;
  let intentFactory: jasmine.SpyObj<StockIntentFactory>;

  beforeEach(() => {
    service = jasmine.createSpyObj<StockMovementService>('StockMovementService', ['entryStock', 'exitStock', 'initializeStock']);
    intentFactory = jasmine.createSpyObj<StockIntentFactory>('StockIntentFactory', ['entry', 'exit', 'initialize']);
    TestBed.configureTestingModule({
      providers: [
        StockMovementStore,
        { provide: StockMovementService, useValue: service },
        { provide: StockIntentFactory, useValue: intentFactory },
      ],
    });
    store = TestBed.inject(StockMovementStore);
  });

  const request: StockEntryRequest = {
    productId: 'prod-1',
    locationCode: 'MAGASIN',
    quantity: 2,
    unit: 'piece',
    reason: 'Reception',
  };
  const result: StockMovementResult = {
    success: true,
    movementId: 'mov-1',
    productId: 'prod-1',
    locationCode: 'MAGASIN',
    quantity: 2,
    newBalance: 7,
  };

  it('forwards the typed HTTP response to the caller', (done) => {
    service.entryStock.and.returnValue(of(result));

    store.entry(request).subscribe((r) => {
      expect(r).toEqual(result);
      expect(r.movementId).toBe('mov-1');
      done();
    });
  });

  it('emits the intent only after the HTTP call succeeded', (done) => {
    service.entryStock.and.returnValue(of(result));

    store.entry(request).subscribe(() => {
      expect(intentFactory.entry).toHaveBeenCalledWith('prod-1', 2, 'piece', 'MAGASIN', 'Reception');
      done();
    });
  });

  it('does not emit the intent when the HTTP call fails', (done) => {
    service.entryStock.and.returnValue(throwError(() => new Error('HTTP 500')));

    store.entry(request).subscribe({
      error: () => {
        expect(intentFactory.entry).not.toHaveBeenCalled();
        expect(store.error()).not.toBeNull();
        done();
      },
    });
  });
});
