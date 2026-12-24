import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { ToastService } from '@core/services/toast.service';
import { InventorySessionReviewPage } from './inventory-session-review.page';

function createPage() {
  const store = {
    loading: signal(false),
    error: signal<string | null>(null),
    saving: signal(false),
    selectedSession: signal({ id: 'S-1', sessionNumber: 'INV-001', lines: [] }),
    actionError: signal<string | null>(null),
    loadById: jasmine.createSpy('loadById'),
    approve: jasmine.createSpy('approve').and.returnValue(of(null)),
    cancel: jasmine.createSpy('cancel').and.returnValue(of(null)),
  } as unknown as InventorySessionStore;
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);
  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  TestBed.configureTestingModule({
    providers: [
      { provide: InventorySessionStore, useValue: store },
      { provide: ToastService, useValue: toast },
      { provide: Router, useValue: router },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: (key: string) => (key === 'id' ? 'S-1' : null) } } },
      },
      { provide: TranslateService, useValue: { instant: (k: string) => k } },
    ],
  });

  const page: InventorySessionReviewPage = TestBed.runInInjectionContext(() => new InventorySessionReviewPage());
  return { page, store, toast, router };
}

describe('InventorySessionReviewPage (Lot E R38)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('cancels the session without a reason when the field is empty', () => {
    const { page, store } = createPage();
    page.cancelReason = '   ';

    page.onCancel();

    expect(store.cancel).toHaveBeenCalledWith('S-1', undefined);
  });

  it('passes the typed reason to the backend when provided', () => {
    const { page, store } = createPage();
    page.cancelReason = 'Erreur de comptage';

    page.onCancel();

    expect(store.cancel).toHaveBeenCalledWith('S-1', 'Erreur de comptage');
  });

  it('resets the reason and closes the modal after cancelling', () => {
    const { page } = createPage();
    page.cancelReason = 'Raison X';
    page.showCancelConfirm.set(true);

    page.onCancel();

    expect(page.cancelReason).toBe('');
    expect(page.showCancelConfirm()).toBeFalse();
  });

  it('does not submit a cancel when the modal is simply closed', () => {
    const { page, store } = createPage();
    page.cancelReason = 'Raison X';
    page.showCancelConfirm.set(true);

    page.closeCancelReason();

    expect(store.cancel).not.toHaveBeenCalled();
    expect(page.showCancelConfirm()).toBeFalse();
  });

  it('announces the success of the cancel with a toast', () => {
    const { page, toast, router } = createPage();
    page.onCancel();

    expect(toast.success).toHaveBeenCalledWith('inventory.session.toast.cancelled');
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/inventory', 'S-1']);
  });

  it('surfaces the store error message when the cancel fails', () => {
    const { page, store, toast } = createPage();
    (store.cancel as jasmine.Spy).and.returnValue(throwError(() => new Error('boom')));

    page.onCancel();

    expect(toast.error).toHaveBeenCalledWith(jasmine.any(String));
  });
});