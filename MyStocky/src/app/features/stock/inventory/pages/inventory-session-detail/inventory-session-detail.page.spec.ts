import { ComponentFixture, TestBed } from '@angular/core/testing';
import { InventorySessionDetailPage } from './inventory-session-detail.page';
import { TranslateModule } from '@ngx-translate/core';
import { ActivatedRoute } from '@angular/router';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { AuthSessionService } from '@core/services/auth-session.service';
import { ToastService } from '@core/services/toast.service';
import { InventorySessionResponse } from '../../models/inventory-session.model';
import { InventorySessionStatus } from '../../models/inventory-session-status.enum';
import { InventoryScope } from '../../models/inventory-scope.enum';
import { InventorySessionLineResponse } from '../../models/inventory-session-line.model';

const SAMPLE_LINES: InventorySessionLineResponse[] = [
  {
    id: 'l1',
    productId: 'p1',
    unit: 'KG',
    label: 'Farine',
    sku: 'FAR-001',
    locationCode: 'ETAGERE_A',
    expectedQuantity: 100,
    countedQuantity: 100,
    difference: 0,
  },
  {
    id: 'l2',
    productId: 'p2',
    unit: 'KG',
    label: 'Sucre',
    sku: 'SUC-001',
    locationCode: 'ETAGERE_A',
    expectedQuantity: 50,
    countedQuantity: null,
    difference: null,
  },
  {
    id: 'l3',
    productId: 'p3',
    unit: 'L',
    label: 'Huile',
    sku: 'HUI-001',
    locationCode: 'ETAGERE_B',
    expectedQuantity: 30,
    countedQuantity: 30,
    difference: 0,
  },
];

const BASE_SESSION: InventorySessionResponse = {
  id: 'sess-123',
  sessionNumber: 'INV-2026-001',
  status: InventorySessionStatus.COUNTING,
  scope: InventoryScope.LOCATION,
  scopeLocationCode: 'RAYON_EPICERIE',
  lines: SAMPLE_LINES,
  totalExpected: 180,
  totalCounted: 130,
  totalDifference: 0,
  createdAt: '2026-01-01T10:00:00Z',
  startedAt: '2026-01-01T10:30:00Z',
  createdBy: 'user-admin',
  createdByName: 'Alice Admin',
};

describe('InventorySessionDetailPage (S24-V)', () => {
  let fixture: ComponentFixture<InventorySessionDetailPage>;
  let component: InventorySessionDetailPage;
  let selectedSessionSignal: ReturnType<typeof signal<InventorySessionResponse | null>>;
  let userRoleSignal: ReturnType<typeof signal<string>>;
  let mockStore: any;
  let mockToast: any;

  beforeEach(async () => {
    selectedSessionSignal = signal<InventorySessionResponse | null>({ ...BASE_SESSION });
    userRoleSignal = signal<string>('ADMIN');

    mockStore = {
      selectedSession: selectedSessionSignal,
      loading: signal(false),
      saving: signal(false),
      error: signal(null),
      actionError: signal(null),
      loadById: jasmine.createSpy('loadById'),
      open: jasmine.createSpy('open').and.returnValue(of({})),
      submit: jasmine.createSpy('submit').and.returnValue(of({})),
      cancel: jasmine.createSpy('cancel').and.returnValue(of({})),
    };

    mockToast = {
      success: jasmine.createSpy('success'),
      error: jasmine.createSpy('error'),
    };

    await TestBed.configureTestingModule({
      imports: [InventorySessionDetailPage, TranslateModule.forRoot()],
      providers: [
        { provide: InventorySessionStore, useValue: mockStore },
        { provide: ToastService, useValue: mockToast },
        { provide: AuthSessionService, useValue: { role: userRoleSignal } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'sess-123' } } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InventorySessionDetailPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('S24-V.1: Sécurité métier de la soumission (allCounted)', () => {
    it('detects incomplete session when not all lines have countedQuantity', () => {
      // Line l2 has countedQuantity: null
      expect(component.allCounted()).toBeFalse();
      expect(component.countedCount()).toBe(2);
    });

    it('does not allow submit when session is incomplete', () => {
      component.onSubmit();
      expect(component.showConfirmSubmit()).toBeFalse();
      expect(mockStore.submit).not.toHaveBeenCalled();
    });

    it('allows submit when all lines are counted', () => {
      const allCountedLines = SAMPLE_LINES.map(l => ({
        ...l,
        countedQuantity: l.countedQuantity ?? 50,
      }));
      selectedSessionSignal.set({
        ...BASE_SESSION,
        lines: allCountedLines,
      });
      fixture.detectChanges();

      expect(component.allCounted()).toBeTrue();
      component.onSubmit();
      expect(component.showConfirmSubmit()).toBeTrue();

      component.confirmSubmit();
      expect(mockStore.submit).toHaveBeenCalledWith('sess-123');
      expect(mockToast.success).toHaveBeenCalled();
    });

    it('handles store error on submit confirmation', () => {
      selectedSessionSignal.set({
        ...BASE_SESSION,
        lines: SAMPLE_LINES.map(line => ({ ...line, countedQuantity: line.countedQuantity ?? 0 })),
      });
      mockStore.submit.and.returnValue(throwError(() => new Error('Submit failed')));
      mockStore.actionError.set('Erreur serveur');

      component.confirmSubmit();
      expect(mockToast.error).toHaveBeenCalledWith('Erreur serveur');
    });
  });

  describe('S24-V.2: Chronologie et gestion de CANCELLED', () => {
    it('computes normal timeline steps without negative indexes in COUNTING state', () => {
      const steps = component.timelineSteps();
      expect(steps.length).toBe(5);

      const createdStep = steps.find(s => s.key === 'created');
      const openedStep = steps.find(s => s.key === 'opened');
      const countingStep = steps.find(s => s.key === 'counted');

      expect(createdStep?.completed).toBeTrue();
      expect(openedStep?.completed).toBeTrue();
      expect(countingStep?.current).toBeTrue();
    });

    it('handles CANCELLED status safely with dedicated cancellation banner', () => {
      selectedSessionSignal.set({
        ...BASE_SESSION,
        status: InventorySessionStatus.CANCELLED,
        cancelledAt: '2026-01-02T12:00:00Z',
        cancelReason: 'Inventaire annulé pour panne',
      });
      fixture.detectChanges();

      expect(component.isCancelled()).toBeTrue();
      const steps = component.timelineSteps();
      expect(steps.length).toBe(5);
      // No step should have current=true when cancelled
      expect(steps.some(s => s.current)).toBeFalse();

      const banner = fixture.nativeElement.querySelector('.cancelled-banner');
      expect(banner).toBeTruthy();
      expect(banner.textContent).toContain('Inventaire annulé pour panne');
    });

    it('handles unknown or unexpected status gracefully without crashing', () => {
      selectedSessionSignal.set({
        ...BASE_SESSION,
        status: 'UNKNOWN_STATUS' as any,
      });
      fixture.detectChanges();

      const steps = component.timelineSteps();
      expect(steps.length).toBe(5);
      expect(steps.some(s => s.current)).toBeFalse();
    });
  });

  describe('S24-V.3: Métadonnées & Traçabilité', () => {
    it('displays scopeLocationCode when scope is LOCATION', () => {
      expect(component.scopeLabel()).toContain('RAYON_EPICERIE');
    });

    it('displays user full name or fallback', () => {
      expect(fixture.nativeElement.textContent).toContain('Alice Admin');
    });

    it('displays cancellation details in metadata grid when cancelled', () => {
      selectedSessionSignal.set({
        ...BASE_SESSION,
        status: InventorySessionStatus.CANCELLED,
        cancelledAt: '2026-01-02T12:00:00Z',
        cancelReason: 'Erreur de saisie',
      });
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('Erreur de saisie');
    });
  });

  describe('S24-V.4: Filtrage des lignes par emplacement', () => {
    it('extracts unique available location codes from lines', () => {
      expect(component.availableLocations()).toEqual(['ETAGERE_A', 'ETAGERE_B']);
    });

    it('shows all lines when filter is ALL', () => {
      component.selectedLocationFilter.set('ALL');
      expect(component.filteredLines().length).toBe(3);
    });

    it('filters lines strictly by selected location', () => {
      component.selectedLocationFilter.set('ETAGERE_A');
      expect(component.filteredLines().length).toBe(2);
      expect(component.filteredLines().every(l => l.locationCode === 'ETAGERE_A')).toBeTrue();

      component.selectedLocationFilter.set('ETAGERE_B');
      expect(component.filteredLines().length).toBe(1);
      expect(component.filteredLines()[0].locationCode).toBe('ETAGERE_B');
    });

    it('computes correct location line count', () => {
      expect(component.getLocationLineCount('ETAGERE_A')).toBe(2);
      expect(component.getLocationLineCount('ETAGERE_B')).toBe(1);
    });
  });

  describe('Rôles et permissions', () => {
    it('restricts admin actions when role is AGENT', () => {
      userRoleSignal.set('AGENT');
      fixture.detectChanges();

      expect(component.isAdmin()).toBeFalse();
      const actions = fixture.nativeElement.querySelector('.header-actions');
      // No admin action buttons rendered
      expect(actions.querySelectorAll('button').length).toBe(0);
    });
  });
});
