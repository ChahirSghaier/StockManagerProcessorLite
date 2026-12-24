import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { InventoryReservationStore } from '../../stores/inventory-reservation.store';
import { ReservationCreatePage } from './reservation-create.page';
import { InventoryAvailabilityResponse } from '../../models/reservation.model';

function createPage() {
  const store = {
    saving: signal(false),
    actionError: signal<string | null>(null),
    availabilityLoading: signal(false),
    availabilityError: signal<string | null>(null),
    availability: signal<InventoryAvailabilityResponse | null>(null),
    loadAvailability: jasmine.createSpy('loadAvailability'),
    create: jasmine.createSpy('create'),
  };
  store.create.and.returnValue(of({ id: 'r-1' }));

  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  TestBed.configureTestingModule({
    providers: [
      { provide: InventoryReservationStore, useValue: store },
      { provide: Router, useValue: router },
      { provide: TranslateService, useValue: { currentLang: 'fr', instant: (key: string) => key } },
    ],
  });

  const page: ReservationCreatePage = TestBed.runInInjectionContext(() => new ReservationCreatePage());
  return { page, store };
}

function fillForm(page: ReservationCreatePage) {
  page.form.productId = 'p-1';
  page.form.unit = 'piece';
  page.form.quantity = 2;
  page.onLocationSelected({ code: 'MAGASIN', label: 'Magasin' });
}

const availability = (availableQuantity: number): InventoryAvailabilityResponse => ({
  productId: 'p-1',
  unit: 'piece',
  physicalQuantity: 10,
  reservedQuantity: 8,
  availableQuantity,
  reservationCount: 2,
  computedAt: '2026-01-01T00:00:00Z',
});

describe('ReservationCreatePage (L-C R10)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('requires a real location selection before submission (L-C R10)', () => {
    const { page, store } = createPage();
    page.form.productId = 'p-1';
    page.form.unit = 'piece';
    page.form.quantity = 2;
    store.availability.set(availability(10));

    expect(page.isValid()).toBeFalse();

    page.onLocationSelected({ code: 'MAGASIN', label: 'Magasin' });
    expect(page.locationCode()).toBe('MAGASIN');
    expect(page.isValid()).toBeTrue();
  });

  it('sends the selected location code on submit instead of a DEFAULT fallback (L-C R10)', () => {
    const { page, store } = createPage();
    fillForm(page);
    store.availability.set(availability(10));

    page.submit();

    expect(store.create).toHaveBeenCalledWith(jasmine.objectContaining({ locationCode: 'MAGASIN' }));
  });

  it('blocks submission while availability is unknown (L-D R11)', () => {
    const { page, store } = createPage();
    fillForm(page);

    expect(page.isValid()).toBeFalse();

    store.availability.set(availability(10));
    expect(page.isValid()).toBeTrue();
  });

  it('blocks submission when quantity exceeds availability (L-D R11)', () => {
    const { page, store } = createPage();
    fillForm(page);
    store.availability.set(availability(1));

    expect(page.isValid()).toBeFalse();
  });

  it('does not submit when quantity exceeds availability (L-D R11)', () => {
    const { page, store } = createPage();
    fillForm(page);
    store.availability.set(availability(1));

    page.submit();

    expect(store.create).not.toHaveBeenCalled();
  });
});
