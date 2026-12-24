import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { ToastService } from '@core/services/toast.service';
import { InventoryScope } from '../../models/inventory-scope.enum';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { InventorySessionCreatePage } from './inventory-session-create.page';

function createPage() {
  const store = {
    create: jasmine.createSpy('create'),
  };
  store.create.and.returnValue(of({ id: 's-1', sessionNumber: 'IS-001' }));

  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

  TestBed.configureTestingModule({
    providers: [
      { provide: InventorySessionStore, useValue: store },
      { provide: Router, useValue: router },
      { provide: ToastService, useValue: toast },
      { provide: TranslateService, useValue: { currentLang: 'fr', instant: (key: string) => key } },
    ],
  });

  const page: InventorySessionCreatePage = TestBed.runInInjectionContext(() => new InventorySessionCreatePage());
  return { page, store };
}

describe('InventorySessionCreatePage (L-C R10)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('blocks a LOCATION-scoped session without a real location selection (L-C R10)', () => {
    const { page } = createPage();
    page.selectedScope = InventoryScope.LOCATION;

    expect(page.canSubmit()).toBeFalse();

    page.onLocationSelected({ code: 'MAGASIN', label: 'Magasin' });
    expect(page.locationCode()).toBe('MAGASIN');
    expect(page.canSubmit()).toBeTrue();
  });

  it('sends the selected location code for a LOCATION-scoped session (L-C R10)', () => {
    const { page, store } = createPage();
    page.selectedScope = InventoryScope.LOCATION;
    page.onLocationSelected({ code: 'MAGASIN', label: 'Magasin' });

    page.onSubmit();

    expect(store.create).toHaveBeenCalledWith({ scope: InventoryScope.LOCATION, scopeLocationCode: 'MAGASIN' });
  });

  it('uses a location step only for location-scoped inventories and preserves the selection while navigating', () => {
    const { page } = createPage();
    page.selectedScope = InventoryScope.LOCATION;

    expect(page.summaryStep()).toBe(2);
    page.nextStep();
    expect(page.currentStep()).toBe(1);
    expect(page.canAdvance()).toBeFalse();

    page.onLocationSelected({ code: 'RAYON_A', label: 'Rayon A' });
    expect(page.canAdvance()).toBeTrue();
    page.nextStep();
    expect(page.currentStep()).toBe(2);
    page.previousStep();
    expect(page.currentStep()).toBe(1);
    expect(page.locationCode()).toBe('RAYON_A');
  });

  it('skips the location step for a full inventory', () => {
    const { page } = createPage();

    expect(page.summaryStep()).toBe(1);
    page.nextStep();
    expect(page.currentStep()).toBe(1);
  });
});
