import { EventEmitter, signal } from '@angular/core';
import { ChangeDetectorRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { EMPTY, Subject, of } from 'rxjs';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { SmpRole } from '../../../core/models/smp.types';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { TranslationService } from '../../../core/services/translation.service';
import { UiFormatterService } from '../../../core/services/ui-formatter.service';
import { ProductImageService } from '../../products/services/product-image.service';
import { StockLocationProductQuantity, StockLocationSummary, StockMovement } from '../models/stock.model';
import { LocationStore } from '../stores/location.store';
import { StockLocationDetailPage } from './stock-location-detail.page';

const LOCATION: StockLocationSummary = {
  code: 'MAGASIN',
  label: 'Magasin',
  productCount: 1,
  movementCount: 5,
  configured: true,
  active: true,
  displayOrder: 1,
  childrenCount: 0,
};

function createPage(sessionRole: SmpRole | null = 'ADMIN') {
  const locationStore = {
    activeLocations: signal<StockLocationSummary[]>([LOCATION]),
    loadActive: jasmine.createSpy('loadActive'),
    loadProducts: jasmine.createSpy('loadProducts'),
    loadMovements: jasmine.createSpy('loadMovements'),
    update: jasmine.createSpy('update').and.returnValue(of({ ...LOCATION, active: false })),
  };

  const productsSubjects: Subject<PagedResponse<StockLocationProductQuantity>>[] = [];
  const movementsSubjects: Subject<PagedResponse<StockMovement>>[] = [];
  locationStore.loadProducts.and.callFake(() => {
    const subject = new Subject<PagedResponse<StockLocationProductQuantity>>();
    productsSubjects.push(subject);
    return subject;
  });
  locationStore.loadMovements.and.callFake(() => {
    const subject = new Subject<PagedResponse<StockMovement>>();
    movementsSubjects.push(subject);
    return subject;
  });

  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  TestBed.configureTestingModule({
    providers: [
      { provide: LocationStore, useValue: locationStore },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: { paramMap: { get: () => 'MAGASIN' } },
          queryParamMap: EMPTY,
        },
      },
      { provide: Router, useValue: router },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          instant: (key: string) => key,
          onLangChange: new EventEmitter(),
        },
      },
      { provide: AuthSessionService, useValue: { role: signal(sessionRole) } },
      { provide: ProductImageService, useValue: {} },
      { provide: UiFormatterService, useValue: {} },
      { provide: TranslationService, useValue: {} },
      { provide: CurrencyService, useValue: {} },
      { provide: ChangeDetectorRef, useValue: { detectChanges: () => undefined } },
    ],
  });

  const page: StockLocationDetailPage = TestBed.runInInjectionContext(() => new StockLocationDetailPage());

  return {
    page,
    locationStore,
    productsSubjects,
    movementsSubjects,
  };
}

function resolvePage(products: Subject<PagedResponse<StockLocationProductQuantity>>, movements: Subject<PagedResponse<StockMovement>>): void {
  products.next(EMPTY_PAGE as PagedResponse<StockLocationProductQuantity>);
  products.complete();
  movements.next(EMPTY_PAGE as PagedResponse<StockMovement>);
  movements.complete();
}

describe('StockLocationDetailPage (S9.2 P2)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('shows a movements loading state until both panels resolve (P2-4)', () => {
    const { page, productsSubjects, movementsSubjects } = createPage();
    page.ngOnInit();

    expect(page.loading()).toBeTrue();
    expect(page.movementsLoading()).toBeTrue();

    resolvePage(productsSubjects[0], movementsSubjects[0]);

    expect(page.loading()).toBeFalse();
    expect(page.movementsLoading()).toBeFalse();
  });

  it('sets the movements loading state during pagination (P2-4)', () => {
    const { page, productsSubjects, movementsSubjects } = createPage();
    page.ngOnInit();
    resolvePage(productsSubjects[0], movementsSubjects[0]);
    expect(page.movementsLoading()).toBeFalse();

    page.loadMovements(1);

    expect(page.movementsLoading()).toBeTrue();

    movementsSubjects[1].next(EMPTY_PAGE as PagedResponse<StockMovement>);
    movementsSubjects[1].complete();

    expect(page.movementsLoading()).toBeFalse();
  });

  it('clears the movements loading state when movements fail (P2-4)', () => {
    const { page, productsSubjects, movementsSubjects } = createPage();
    page.ngOnInit();
    resolvePage(productsSubjects[0], movementsSubjects[0]);

    page.loadMovements(1);
    expect(page.movementsLoading()).toBeTrue();

    movementsSubjects[1].error(new Error('boom'));

    expect(page.movementsLoading()).toBeFalse();
    expect(page.movementsError()).not.toBeNull();
  });

  it('keeps the products loading state during filter application (P2-5)', () => {
    const { page, productsSubjects, movementsSubjects } = createPage();
    page.ngOnInit();
    resolvePage(productsSubjects[0], movementsSubjects[0]);
    expect(page.loading()).toBeFalse();

    page.loadProducts(0);

    expect(page.loading()).toBeTrue();

    productsSubjects[1].next(EMPTY_PAGE as PagedResponse<StockLocationProductQuantity>);
    productsSubjects[1].complete();

    expect(page.loading()).toBeFalse();
  });

  it('tones purchase invoice movements as purchase and keeps sale default (P3-3)', () => {
    const { page } = createPage();
    const tone = (page as any).invoiceTone as (movement: StockMovement) => string;

    expect(tone({ factureType: 'ACHAT' } as StockMovement)).toBe('purchase');
    expect(tone({ origin: 'PURCHASE_RECEIPT' } as StockMovement)).toBe('purchase');
    expect(tone({ factureNature: 'ACHAT' } as StockMovement)).toBe('purchase');
    expect(tone({ factureType: 'VENTE' } as StockMovement)).toBe('sale');
    expect(tone({ origin: 'SALES_FULFILLMENT' } as StockMovement)).toBe('sale');
    expect(tone({} as StockMovement)).toBe('sale');
  });

  it('resolves movement location chips from the real location type and label (L-C R05/R49)', () => {
    const { page } = createPage();
    (page.locationStore.activeLocations as any).set([
      { ...LOCATION, code: 'MAGASIN', label: 'Magasin', type: 'STORE' },
      { ...LOCATION, code: 'RAY-A', label: 'Rayon A', type: 'AISLE', parentCode: 'MAGASIN' },
      { ...LOCATION, code: 'UNKNOWN', label: 'Emplacement', type: 'CUSTOM' },
    ]);

    const chips = page.movementLocationsHtml({ localisationSource: 'RAY-A', localisationDestination: 'MAGASIN', id: 'm1' } as StockMovement);
    expect(chips.length).toBe(2);
    expect(chips[0]).toEqual({ icon: 'assets/files/rayon.svg', label: 'Rayon A' });
    expect(chips[1]).toEqual({ icon: 'assets/files/magasin.svg', label: 'Magasin' });

    const single = page.movementLocationsHtml({ localisationDestination: 'UNKNOWN', id: 'm2' } as StockMovement);
    expect(single).toEqual([{ icon: 'assets/files/domicile.svg', label: 'Emplacement' }]);
  });

  it('builds a hierarchical path label for the current location (L-C R50)', () => {
    const { page } = createPage();
    (page.locationStore.activeLocations as any).set([
      { ...LOCATION, code: 'MAGASIN', label: 'Magasin', type: 'STORE' },
      { ...LOCATION, code: 'RAY-A', label: 'Rayon A', type: 'AISLE', parentCode: 'MAGASIN' },
      { ...LOCATION, code: 'AISLE-1', label: 'Aisle 1', type: 'AISLE', parentCode: 'RAY-A' },
    ]);
    page.locationCode = 'AISLE-1';

    expect(page.locationPathLabel()).toBe('Magasin / Rayon A / Aisle 1');
  });

  it('treats a null role as not admin, never defaulting to ADMIN (F R-48 D4)', () => {
    const { page } = createPage(null);

    expect(page.isAdmin()).toBeFalse();
  });

  it('keeps isAdmin true only for the ADMIN role (F R-48 D4)', () => {
    const { page } = createPage('ADMIN');
    expect(page.isAdmin()).toBeTrue();
  });

  it('denies admin capabilities to AGENT (F R-48 D4)', () => {
    const { page } = createPage('AGENT');
    expect(page.isAdmin()).toBeFalse();
  });
});

describe('StockLocationDetailPage (UC2 - rendu DOM)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  const detailLocations = (): StockLocationSummary[] => [
    { code: 'MAGASIN', label: 'Mon Magasin', description: 'Hall principal', productCount: 3, movementCount: 5, configured: true, active: true, type: 'STORE', kind: 'ROOT', displayOrder: 1, childrenCount: 1, totalQuantity: 40 },
    { code: 'RAYON-A', label: 'Rayon A', type: 'RAYON', kind: 'DEPARTMENT', productCount: 2, movementCount: 1, configured: true, active: false, parentCode: 'MAGASIN', displayOrder: 1, childrenCount: 0 },
  ];

  function renderPage(locationCode: string, sessionRole: SmpRole | null = 'ADMIN', locs: StockLocationSummary[] = detailLocations()) {
    TestBed.resetTestingModule();
    const locationStore = {
      activeLocations: signal(locs),
      loadActive: jasmine.createSpy('loadActive'),
      loadProducts: jasmine.createSpy('loadProducts').and.returnValue(of({ ...EMPTY_PAGE })),
      loadMovements: jasmine.createSpy('loadMovements').and.returnValue(of({ ...EMPTY_PAGE })),
      update: jasmine.createSpy('update').and.callFake((code: string, request: Partial<StockLocationSummary>) => of({
        ...(locs.find((loc) => loc.code === code) ?? LOCATION),
        ...request,
      })),
    };

    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: LocationStore, useValue: locationStore },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: () => locationCode } },
            queryParamMap: EMPTY,
          },
        },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)), events: EMPTY, createUrlTree: () => null as unknown as any, serializeUrl: (t: any) => String(t) } },
        { provide: AuthSessionService, useValue: { role: signal(sessionRole) } },
        { provide: ProductImageService, useValue: {} },
        { provide: UiFormatterService, useValue: {} },
        { provide: TranslationService, useValue: {} },
        { provide: CurrencyService, useValue: {} },
      ],
    });

    const fixture = TestBed.createComponent(StockLocationDetailPage);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the locked vertical section order identity → infos → hierarchy → stock → children → actions (UC2)', () => {
    const fixture = renderPage('MAGASIN');
    const el = fixture.nativeElement as HTMLElement;
    const infoSections = el.querySelectorAll('.loc-section');
    const markers: HTMLElement[] = [
      el.querySelector('.location-identity') as HTMLElement,
      infoSections[0] as HTMLElement,
      infoSections[1] as HTMLElement,
      el.querySelector('.stock-section') as HTMLElement,
      el.querySelector('.child-locations-section') as HTMLElement,
      el.querySelector('.actions-card') as HTMLElement,
    ];
    expect(markers.length).toBe(6);
    for (let i = 0; i < markers.length - 1; i++) {
      expect(markers[i]).not.toBeNull();
      expect(markers[i + 1]).not.toBeNull();
      expect(markers[i].compareDocumentPosition(markers[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('renders system, status and type badges in the identity header, tree vocabulary (UC2 U7)', () => {
    const fixture = renderPage('MAGASIN');
    const identity = fixture.nativeElement.querySelector('.location-identity') as HTMLElement;

    expect(identity.textContent).toContain('Mon Magasin');
    expect(identity.querySelectorAll('.system-chip').length).toBe(1);
    expect(identity.querySelector('.status-chip')?.classList.contains('on')).toBeTrue();
    expect(identity.textContent).toContain('stock.location_config.system_badge');
    expect(identity.textContent).toContain('stock.location_config.status_active');
    expect(identity.textContent).toContain('stock.location_names.store');
  });

  it('shows RACINE for a root location and links the parent otherwise (UC2)', () => {
    const rootFixture = renderPage('MAGASIN');
    const rootInfo = (rootFixture.nativeElement as HTMLElement).querySelectorAll('.loc-section')[1] as HTMLElement;
    expect(rootInfo.textContent).toContain('stock.location_detail.info_root');

    const childFixture = renderPage('RAYON-A');
    const childInfo = (childFixture.nativeElement as HTMLElement).querySelectorAll('.loc-section')[1] as HTMLElement;
    const link = childInfo.querySelector('a.parent-link') as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.textContent).toContain('Mon Magasin');
  });

  it('limits the configure action to ADMIN in the actions section (UC2 - D4)', () => {
    const admin = renderPage('MAGASIN');
    const adminBar = (admin.nativeElement as HTMLElement).querySelector('.actions-card .action-bar') as HTMLElement;
    expect(adminBar.querySelectorAll('.smp-action-primary').length).toBe(1);

    const agent = renderPage('MAGASIN', 'AGENT');
    const agentBar = (agent.nativeElement as HTMLElement).querySelector('.actions-card .action-bar') as HTMLElement;
    expect(agentBar.querySelectorAll('.smp-action-primary').length).toBe(0);
    expect(agentBar.querySelectorAll('.smp-action-secondary').length).toBe(2);
  });

  it('renders a persistent action bar and keeps system roots without active-state action (UC5)', () => {
    const system = renderPage('MAGASIN');
    const systemBar = (system.nativeElement as HTMLElement).querySelector('.location-action-bar') as HTMLElement;

    expect(systemBar).not.toBeNull();
    expect(systemBar.querySelectorAll('.smp-action-primary').length).toBe(1);
    expect(systemBar.textContent).not.toContain('stock.location_config.deactivate_btn');
    expect(systemBar.textContent).not.toContain('stock.location_config.activate_btn');

    const leaf = renderPage('RAYON-A');
    const leafBar = (leaf.nativeElement as HTMLElement).querySelector('.location-action-bar') as HTMLElement;
    expect(leafBar.textContent).toContain('stock.location_config.activate_btn');
  });

  it('confirms active-state changes before calling the store update (UC5)', () => {
    const fixture = renderPage('RAYON-A');
    const store = TestBed.inject(LocationStore) as unknown as { update: jasmine.Spy };

    fixture.componentInstance.showActiveConfirm.set(true);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('app-confirm-modal')).not.toBeNull();
    expect(store.update).not.toHaveBeenCalled();

    fixture.componentInstance.toggleActive();

    expect(fixture.componentInstance.showActiveConfirm()).toBeFalse();
    expect(store.update).toHaveBeenCalledWith('RAYON-A', { active: true });
  });

  it('hides the children section when the location has no children (UC2)', () => {
    const fixture = renderPage('RAYON-A');
    expect(fixture.nativeElement.querySelector('.child-locations-section')).toBeNull();
  });
});
