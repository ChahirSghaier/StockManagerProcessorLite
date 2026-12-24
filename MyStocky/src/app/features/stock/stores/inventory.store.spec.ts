import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { InventoryStore } from '@stores/inventory.store';
import { InventoryService } from '@services/inventory.service';
import { LocationService } from '@services/location.service';
import { LocationStore } from './location.store';
import { InventoryLine, InventoryAdjustmentResponse } from '@models/inventory.model';

describe('InventoryStore', () => {
  let store: InventoryStore;
  let service: jasmine.SpyObj<InventoryService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<InventoryService>('InventoryService', ['getInventory', 'adjust']);
    TestBed.configureTestingModule({
      providers: [
        InventoryStore,
        LocationStore,
        { provide: InventoryService, useValue: service },
        { provide: LocationService, useValue: jasmine.createSpyObj<LocationService>('LocationService', ['listActive', 'getTree']) },
        provideHttpClient(),
      ],
    });
    store = TestBed.inject(InventoryStore);
  });

  it('loadInventory sets lines signal', () => {
    const mock: InventoryLine[] = [{ productId: 'p1', sku: 'S01', label: 'Prod 1', expectedQuantity: 10, unit: 'pcs' }];
    service.getInventory.and.returnValue(of(mock));
    store.loadInventory('loc-1');
    expect(store.lines()).toEqual(mock);
    expect(store.loading()).toBeFalse();
  });

  it('adjust sets lastAdjustment signal', () => {
    const mock: InventoryAdjustmentResponse = { adjustmentId: 'a1', locationId: 'loc-1', lines: [] };
    service.adjust.and.returnValue(of(mock));
    store.adjust({ locationId: 'loc-1', items: [{ productId: 'p1', countedQuantity: 5 }] }).subscribe();
    expect(store.lastAdjustment()).toEqual(mock);
    expect(store.loading()).toBeFalse();
  });
});
