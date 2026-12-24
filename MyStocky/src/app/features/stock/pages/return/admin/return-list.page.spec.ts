import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { NEVER } from 'rxjs';
import { ReturnStore } from '../../../stores/return.store';
import { ReturnListPage } from './return-list.page';

describe('ReturnListPage', () => {
  const store = {
    updateQuery: jasmine.createSpy('updateQuery'),
    reload: jasmine.createSpy('reload'),
  };

  beforeEach(() => {
    store.updateQuery.calls.reset();
    store.reload.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        { provide: ReturnStore, useValue: store },
        {
          provide: TranslateService,
          useValue: {
            onLangChange: NEVER,
            instant: (key: string) => key,
          },
        },
      ],
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('resets pagination and applies the selected return status filter', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnListPage());

    page.setStatusFilter('CONFIRMED');

    expect(page.statusFilter()).toBe('CONFIRMED');
    expect(store.updateQuery).toHaveBeenCalledWith({
      page: 0,
      search: undefined,
      status: 'CONFIRMED',
    });
    expect(store.reload).toHaveBeenCalledTimes(1);
  });

  it('preserves the current search when changing status', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnListPage());
    page.search.set('return-42');

    page.setStatusFilter('COMPLETED');

    expect(store.updateQuery).toHaveBeenCalledWith({
      page: 0,
      search: 'return-42',
      status: 'COMPLETED',
    });
  });
});
