import { TestBed } from '@angular/core/testing';
import { InventorySessionCountPage } from './inventory-session-count.page';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { of, Subject, throwError } from 'rxjs';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { LocationStore } from '../../../stores/location.store';
import { InventorySessionResponse, RecordCountRequest } from '../../models/inventory-session.model';
import { InventorySessionLineResponse } from '../../models/inventory-session-line.model';
import { InventoryScope } from '../../models/inventory-scope.enum';
import { InventoryLineTableComponent } from '../../components/inventory-line-table/inventory-line-table.component';
import { ToastService } from '@core/services/toast.service';

const LINES: InventorySessionLineResponse[] = [
  { id: 'l1', productId: 'p1', unit: 'KG', label: 'Farine', sku: 'FAR-001', locationCode: 'ETAGERE_A', expectedQuantity: 100, countedQuantity: null, difference: null },
  { id: 'l2', productId: 'p2', unit: 'KG', label: 'Sucre', sku: 'SUC-001', locationCode: 'ETAGERE_A', expectedQuantity: 50, countedQuantity: 50, difference: 0 },
  { id: 'l3', productId: 'p3', unit: 'L', label: 'Huile', sku: 'HUI-001', locationCode: 'ETAGERE_B', expectedQuantity: 30, countedQuantity: null, difference: null },
  { id: 'l4', productId: 'p4', unit: 'KG', label: 'Sel', sku: 'SEL-001', locationCode: 'ETAGERE_B', expectedQuantity: 20, countedQuantity: 20, difference: 0 },
  { id: 'l5', productId: 'p5', unit: 'PCS', label: 'Orphelin', sku: 'ORP-001', expectedQuantity: 10, countedQuantity: null, difference: null },
];

const SESSION: InventorySessionResponse = {
  id: 'sess-1',
  sessionNumber: 'INV-2024-001',
  status: 'COUNTING' as any,
  scope: InventoryScope.FULL,
  lines: LINES,
  totalExpected: 210,
  totalCounted: 70,
  totalDifference: 0,
  createdAt: '2024-01-01',
  createdBy: 'admin',
};

function createPage() {
  const selectedSession = signal<InventorySessionResponse | null>(SESSION);
  const mockStore = {
    selectedSession,
    loading: signal(false),
    saving: signal(false),
    error: signal(null),
    actionError: signal(null),
    loadById: jasmine.createSpy('loadById'),
    recordCount: jasmine.createSpy('recordCount'),
    submit: jasmine.createSpy('submit'),
  };
  mockStore.recordCount.and.returnValue(of(SESSION));
  const mockToast = {
    error: jasmine.createSpy('error'),
    success: jasmine.createSpy('success'),
  };

  const mockLocationStore = {
    tree: signal([]),
    loading: signal(false),
    error: signal(null),
    loadTree: jasmine.createSpy('loadTree'),
  };

  TestBed.configureTestingModule({
    imports: [InventorySessionCountPage, TranslateModule.forRoot()],
    providers: [
      { provide: InventorySessionStore, useValue: mockStore },
      { provide: LocationStore, useValue: mockLocationStore },
      { provide: ToastService, useValue: mockToast },
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'sess-1' } } } },
    ],
  });

  const fixture = TestBed.createComponent(InventorySessionCountPage);
  const page = fixture.componentInstance;
  fixture.detectChanges();

  return { page, mockStore, fixture, mockToast };
}

describe('InventorySessionCountPage (S24-U)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('should show no lines when no location is selected', () => {
    const { page } = createPage();
    expect(page.selectedLocationCode()).toBeNull();
    expect(page.filteredLines()).toEqual([]);
  });

  it('should filter lines by selected location', () => {
    const { page } = createPage();
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });

    const lines = page.filteredLines();
    expect(lines.length).toBe(2);
    expect(lines.every(l => l.locationCode === 'ETAGERE_A')).toBeTrue();
  });

  it('should apply text search after location filter', () => {
    const { page } = createPage();
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });
    page.searchTerm.set('farine');

    const lines = page.filteredLines();
    expect(lines.length).toBe(1);
    expect(lines[0].label).toBe('Farine');
  });

  it('should count orphan lines without locationCode', () => {
    const { page } = createPage();
    expect(page.orphanLineCount()).toBe(1);
  });

  it('should compute global counted count', () => {
    const { page } = createPage();
    // 2 lines have countedQuantity !== null (l2 and l4)
    expect(page.globalCountedCount()).toBe(2);
  });

  it('should compute location-specific progress', () => {
    const { page } = createPage();
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });

    expect(page.locationTotalCount()).toBe(2);
    expect(page.locationCountedCount()).toBe(1); // only l2 is counted
  });

  it('exposes bounded global and location progress percentages', () => {
    const { page, fixture } = createPage();
    expect(page.globalProgressPercent()).toBe(40);

    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });
    fixture.detectChanges();
    expect(page.locationProgressPercent()).toBe(50);
    const progressBars = fixture.nativeElement.querySelectorAll('[role="progressbar"]') as NodeListOf<HTMLElement>;
    expect(progressBars.length).withContext(fixture.nativeElement.innerHTML).toBe(2);
    expect(progressBars[0].getAttribute('aria-valuenow')).toBe('40');
    expect(progressBars[1].getAttribute('aria-valuenow')).toBe('50');
  });

  it('returns zero percent for an empty count without producing an invalid progress value', () => {
    const { page, mockStore } = createPage();
    mockStore.selectedSession.set({ ...SESSION, lines: [] });
    expect(page.globalProgressPercent()).toBe(0);
    expect(page.locationProgressPercent()).toBe(0);
  });

  it('should reset search term on location change', () => {
    const { page } = createPage();
    page.searchTerm.set('farine');
    page.onLocationSelected({ code: 'ETAGERE_B', label: 'Étagère B' });

    expect(page.searchTerm()).toBe('');
  });

  it('should update filtered lines when changing location', () => {
    const { page } = createPage();
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });
    expect(page.filteredLines().length).toBe(2);

    page.onLocationSelected({ code: 'ETAGERE_B', label: 'Étagère B' });
    expect(page.filteredLines().length).toBe(2);
    expect(page.filteredLines().every(l => l.locationCode === 'ETAGERE_B')).toBeTrue();
  });

  it('should report allCounted only when every line globally is counted', () => {
    const { page } = createPage();
    // 3 lines are not counted
    expect(page.allCounted()).toBeFalse();
  });

  it('serializes rapid count saves instead of silently dropping edits while a request is in flight', () => {
    const { page, mockStore } = createPage();
    const first = new Subject<InventorySessionResponse>();
    const second = new Subject<InventorySessionResponse>();
    mockStore.recordCount.and.returnValues(first, second);
    const countOne: RecordCountRequest = { sessionId: 'sess-1', productId: 'p1', unit: 'KG', countedQuantity: 101 };
    const countTwo: RecordCountRequest = { sessionId: 'sess-1', productId: 'p2', unit: 'KG', countedQuantity: 52 };

    page.onCountChange(countOne);
    page.onCountChange(countTwo);
    expect(mockStore.recordCount).toHaveBeenCalledTimes(1);

    first.next(SESSION);
    first.complete();
    expect(mockStore.recordCount).toHaveBeenCalledTimes(2);
    expect(mockStore.recordCount.calls.argsFor(1)[0]).toEqual(countTwo);

    second.next(SESSION);
    second.complete();
  });

  it('keeps typed quantities visible after a network error and while switching locations', () => {
    const { page, fixture, mockStore, mockToast } = createPage();
    mockStore.recordCount.and.returnValue(throwError(() => new Error('offline')));
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });
    fixture.detectChanges();

    let table = fixture.debugElement.query(By.directive(InventoryLineTableComponent)).componentInstance as InventoryLineTableComponent;
    table.onCounted('l1', 42);
    expect(mockToast.error).toHaveBeenCalled();
    expect(page.countDrafts()['l1']).toBe(42);

    page.onLocationSelected({ code: 'ETAGERE_B', label: 'Étagère B' });
    fixture.detectChanges();
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });
    fixture.detectChanges();
    table = fixture.debugElement.query(By.directive(InventoryLineTableComponent)).componentInstance as InventoryLineTableComponent;
    expect(table.countValue(LINES[0])).toBe(42);
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('keeps multiple in-progress values through server updates and location switches', () => {
    const { page, fixture, mockStore } = createPage();
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });
    fixture.detectChanges();
    let inputs = fixture.nativeElement.querySelectorAll('.line-counted input') as NodeListOf<HTMLInputElement>;

    inputs[0].value = '42';
    inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = '55';
    inputs[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(page.countDrafts()).toEqual({ l1: 42, l2: 55 });
    expect(mockStore.recordCount).not.toHaveBeenCalled();

    mockStore.selectedSession.set({ ...SESSION, lines: SESSION.lines.map((line) => ({ ...line })) });
    fixture.detectChanges();
    inputs = fixture.nativeElement.querySelectorAll('.line-counted input') as NodeListOf<HTMLInputElement>;
    expect(inputs[0].value).toBe('42');
    expect(inputs[1].value).toBe('55');

    page.onLocationSelected({ code: 'ETAGERE_B', label: 'Étagère B' });
    fixture.detectChanges();
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });
    fixture.detectChanges();
    inputs = fixture.nativeElement.querySelectorAll('.line-counted input') as NodeListOf<HTMLInputElement>;
    expect(inputs[0].value).toBe('42');
    expect(inputs[1].value).toBe('55');
  });

  it('uses the canonical count button and prevents duplicate submits while saving', () => {
    const { page, fixture, mockStore } = createPage();
    mockStore.selectedSession.set({
      ...SESSION,
      lines: SESSION.lines.map((line) => ({ ...line, countedQuantity: line.countedQuantity ?? line.expectedQuantity })),
    });
    page.onLocationSelected({ code: 'ETAGERE_A', label: 'Étagère A' });
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button[smpButton]') as HTMLButtonElement;
    expect(button).not.toBeNull();
    expect(button.textContent).toContain('inventory.session.count.submit_btn');
    expect(button.type).toBe('button');

    mockStore.saving.set(true);
    fixture.detectChanges();
    expect(button.disabled).toBeTrue();
    expect(button.getAttribute('aria-busy')).toBe('true');
    page.onSubmit();
    expect(page.showConfirm()).toBeFalse();
    expect(mockStore.submit).not.toHaveBeenCalled();
  });
});
