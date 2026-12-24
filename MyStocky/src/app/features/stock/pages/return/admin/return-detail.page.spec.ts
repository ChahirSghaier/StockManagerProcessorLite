import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { NEVER } from 'rxjs';
import { ReturnStore } from '../../../stores/return.store';
import { ReturnDetailPage } from './return-detail.page';

describe('ReturnDetailPage', () => {
  const selectedReturn = signal<any>(null);
  const store = { selectedReturn };

  beforeEach(() => {
    selectedReturn.set(null);
    TestBed.configureTestingModule({
      providers: [
        { provide: ReturnStore, useValue: store },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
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

  it('exposes only the action matching the current return status', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnDetailPage());

    selectedReturn.set({ returnOrderId: 'return-1', status: 'DRAFT' });
    expect(page.canConfirm()).toBe(true);
    expect(page.canComplete()).toBe(false);
    expect(page.canCancel()).toBe(true);

    selectedReturn.set({ returnOrderId: 'return-1', status: 'CONFIRMED' });
    expect(page.canConfirm()).toBe(false);
    expect(page.canComplete()).toBe(true);
    expect(page.canCancel()).toBe(true);

    selectedReturn.set({ returnOrderId: 'return-1', status: 'COMPLETED' });
    expect(page.canConfirm()).toBe(false);
    expect(page.canComplete()).toBe(false);
    expect(page.canCancel()).toBe(false);
  });

  it('does not offer actions on a cancelled return', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnDetailPage());
    selectedReturn.set({ returnOrderId: 'return-2', status: 'CANCELLED' });

    expect(page.canConfirm()).toBe(false);
    expect(page.canComplete()).toBe(false);
    expect(page.canCancel()).toBe(false);
  });

  it('keeps the full return identifier in the detail title', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnDetailPage());
    const returnOrderId = 'return-12345678-abcdefgh';
    selectedReturn.set({ returnOrderId, status: 'DRAFT' });

    expect(page.titleLabel()).toBe(`stock.returns.detail.title ${returnOrderId}`);
    expect(page.titleLabel()).not.toContain('...');
  });
});
