import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { TransferStore } from '@stores/transfer.store';
import { TransferService } from '@services/transfer.service';
import { LocationService } from '@services/location.service';
import { LocationStore } from './location.store';
import { TransferResponse } from '@models/transfer.model';
import { StockIntentFactory } from '../services/stock-intent.factory';

describe('TransferStore', () => {
  let store: TransferStore;
  let service: jasmine.SpyObj<TransferService>;
  let intentFactory: jasmine.SpyObj<StockIntentFactory>;

  beforeEach(() => {
    service = jasmine.createSpyObj<TransferService>('TransferService', ['transfer']);
    intentFactory = jasmine.createSpyObj<StockIntentFactory>('StockIntentFactory', ['transfer']);
    TestBed.configureTestingModule({
      providers: [
        TransferStore,
        LocationStore,
        { provide: TransferService, useValue: service },
        { provide: StockIntentFactory, useValue: intentFactory },
        { provide: LocationService, useValue: jasmine.createSpyObj<LocationService>('LocationService', ['listActive', 'getTree']) },
        provideHttpClient(),
      ],
    });
    store = TestBed.inject(TransferStore);
  });

  it('transfer sets lastTransfer signal', (done) => {
    const mock: TransferResponse = {
      transferId: 't1', status: 'COMPLETED', fromLocationCode: 'A', toLocationCode: 'B', items: [],
    };
    service.transfer.and.returnValue(of(mock));
    store.transfer({ fromLocationCode: 'A', toLocationCode: 'B', items: [{ productId: 'p1', quantity: 5 }] }).subscribe(() => {
      expect(store.lastTransfer()).toEqual(mock);
      done();
    });
  });

  it('records the canonical base unit on the transfer intent (P2-6)', (done) => {
    const mock: TransferResponse = {
      transferId: 't1', status: 'COMPLETED', fromLocationCode: 'A', toLocationCode: 'B', items: [],
    };
    service.transfer.and.returnValue(of(mock));
    store.transfer(
      { fromLocationCode: 'A', toLocationCode: 'B', items: [{ productId: 'p1', quantity: 5 }] },
      'carton',
    ).subscribe(() => {
      expect(intentFactory.transfer).toHaveBeenCalledWith('A', 'B', [
        { productId: 'p1', unit: 'carton', quantity: 5 },
      ]);
      done();
    });
  });

  it('defaults the transfer intent unit to piece when none is provided (P2-6)', (done) => {
    const mock: TransferResponse = {
      transferId: 't1', status: 'COMPLETED', fromLocationCode: 'A', toLocationCode: 'B', items: [],
    };
    service.transfer.and.returnValue(of(mock));
    store.transfer(
      { fromLocationCode: 'A', toLocationCode: 'B', items: [{ productId: 'p1', quantity: 5 }] },
    ).subscribe(() => {
      expect(intentFactory.transfer).toHaveBeenCalledWith('A', 'B', [
        { productId: 'p1', unit: 'piece', quantity: 5 },
      ]);
      done();
    });
  });
});
