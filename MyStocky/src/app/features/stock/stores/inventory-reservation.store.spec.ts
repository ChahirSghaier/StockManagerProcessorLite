import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { InventoryReservationService } from '../services/inventory-reservation.service';
import { InventoryReservationStore } from './inventory-reservation.store';
import { InventoryAvailabilityResponse } from '../models/reservation.model';

describe('InventoryReservationStore (L-D R11)', () => {
  let service: jasmine.SpyObj<InventoryReservationService>;
  let store: InventoryReservationStore;

  const availability = (availableQuantity: number) => ({
    productId: 'p-1',
    unit: 'piece',
    physicalQuantity: 10,
    reservedQuantity: 10 - availableQuantity,
    availableQuantity,
    reservationCount: 1,
    computedAt: '2026-01-01T00:00:00Z',
  });

  beforeEach(() => {
    service = jasmine.createSpyObj<InventoryReservationService>('InventoryReservationService', ['getAvailability', 'create']);
    TestBed.configureTestingModule({
      providers: [
        { provide: InventoryReservationService, useValue: service },
      ],
    });
    store = TestBed.inject(InventoryReservationStore);
  });

  it('exposes loading state while checking availability', () => {
    const subject = new Subject<InventoryAvailabilityResponse>();
    service.getAvailability.and.returnValue(subject.asObservable());

    store.loadAvailability('p-1', 'piece');

    expect(store.availabilityLoading()).toBeTrue();

    subject.next(availability(5));
    subject.complete();
    expect(store.availabilityLoading()).toBeFalse();
  });

  it('stores availability on success', () => {
    service.getAvailability.and.returnValue(of(availability(5)));

    store.loadAvailability('p-1', 'piece');

    expect(store.availability()).toEqual(jasmine.objectContaining({ availableQuantity: 5 }));
    expect(store.availabilityError()).toBeNull();
  });

  it('stores a parseable error message on failure', () => {
    service.getAvailability.and.returnValue(throwError(() => new Error('boom')));

    store.loadAvailability('p-1', 'piece');

    expect(store.availability()).toBeNull();
    expect(store.availabilityError()).toContain('boom');
  });

  it('ignores stale responses when a newer request was issued', () => {
    const first = new Subject<InventoryAvailabilityResponse>();
    service.getAvailability.and.returnValues(first.asObservable(), of(availability(9)));

    store.loadAvailability('p-1', 'piece');
    store.loadAvailability('p-1', 'piece');

    first.next(availability(1));
    first.complete();

    expect(store.availability()?.availableQuantity).toBe(9);
    expect(store.availabilityLoading()).toBeFalse();
  });
});
