import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { EMPTY } from 'rxjs';
import { DefaultLocationService } from '../../../core/services/default-location.service';
import { LocationTreeNode } from '../models/location.model';
import { StockLocationSummary } from '../models/stock.model';
import { LocationStore } from '../stores/location.store';
import { StockLocationListPage } from './stock-location-list.page';

const tree = (): LocationTreeNode[] => [
  {
    id: '1', code: 'MAGASIN', label: 'Mon Magasin', type: 'STORE', kind: 'ROOT', active: true, displayOrder: 1,
    children: [
      { id: '2', code: 'RAYON-A', label: 'Rayon A', type: 'RAYON', kind: 'DEPARTMENT', active: true, displayOrder: 1, children: [] },
      {
        id: '3', code: 'RAYON-B', label: '', type: 'RAYON', kind: 'DEPARTMENT', active: false, displayOrder: 2,
        children: [
          { id: '4', code: 'ZONE-1', label: 'Zone 1', type: 'CUSTOM', kind: 'STORAGE_AREA', active: true, displayOrder: 1, children: [] },
        ],
      },
    ],
  },
  { id: '5', code: 'DOMICILE', label: 'Domicile', type: 'HOME', kind: 'ROOT', active: true, displayOrder: 2, children: [] },
];

const locations = (): StockLocationSummary[] => [
  { code: 'MAGASIN', label: 'Mon Magasin', type: 'STORE', kind: 'ROOT', active: true, configured: true, productCount: 3, movementCount: 0, displayOrder: 1, childrenCount: 2, totalQuantity: 40 },
  { code: 'RAYON-A', label: 'Rayon A', type: 'RAYON', kind: 'DEPARTMENT', active: true, configured: true, productCount: 2, movementCount: 0, displayOrder: 1, childrenCount: 0, totalQuantity: 12, parentCode: 'MAGASIN' },
  { code: 'RAYON-B', label: '', type: 'RAYON', kind: 'DEPARTMENT', active: false, configured: true, productCount: 0, movementCount: 0, displayOrder: 2, childrenCount: 1, totalQuantity: 0, parentCode: 'MAGASIN' },
  { code: 'ZONE-1', label: 'Zone 1', type: 'CUSTOM', kind: 'STORAGE_AREA', active: true, configured: true, productCount: 1, movementCount: 0, displayOrder: 1, childrenCount: 0, totalQuantity: 3, parentCode: 'RAYON-B' },
  { code: 'DOMICILE', label: 'Domicile', type: 'HOME', kind: 'ROOT', active: true, configured: true, productCount: 0, movementCount: 0, displayOrder: 2, childrenCount: 0, totalQuantity: 0 },
];

function renderPage(
  navigationState: { locationCreatedMessage?: string } | null = null,
  defaultLocationStatus: 'configured' | 'not-configured' | 'error' = 'configured',
) {
  TestBed.resetTestingModule();
  const locationStore = {
    activeLocations: signal(locations()),
    tree: signal(tree()),
    loading: signal(false),
    error: signal<string | null>(null),
    loadActive: jasmine.createSpy('loadActive'),
    loadTree: jasmine.createSpy('loadTree'),
  };
  const router = {
    events: EMPTY,
    getCurrentNavigation: () => navigationState ? { extras: { state: navigationState } } : null,
    createUrlTree: () => null as unknown as any,
    serializeUrl: (value: any) => String(value),
  };
  const defaultLocation = {
    status: signal(defaultLocationStatus),
    load: jasmine.createSpy('load'),
  };

  TestBed.configureTestingModule({
    imports: [StockLocationListPage, TranslateModule.forRoot()],
    providers: [
      { provide: LocationStore, useValue: locationStore },
      { provide: DefaultLocationService, useValue: defaultLocation },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
      { provide: Router, useValue: router },
    ],
  });

  const fixture = TestBed.createComponent(StockLocationListPage);
  fixture.detectChanges();
  return { fixture, locationStore, defaultLocation };
}

describe('StockLocationListPage (UX-A)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('loads the active summaries and canonical hierarchy through the shared store', () => {
    const { locationStore } = renderPage();

    expect(locationStore.loadActive).toHaveBeenCalledTimes(1);
    expect(locationStore.loadTree).toHaveBeenCalledTimes(1);
  });

  it('renders the hierarchy and balances without embedding a creation form', () => {
    const { fixture } = renderPage();
    const rows = fixture.nativeElement.querySelectorAll('.loc-row') as NodeListOf<HTMLElement>;

    expect(fixture.nativeElement.querySelector('.location-tree')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.create-card')).toBeNull();
    expect(rows.length).toBe(5);
    expect(fixture.nativeElement.querySelectorAll('.loc-row.child').length).toBe(3);
    expect(rows[0].textContent).toContain('Mon Magasin');
    expect(rows[4].textContent).toContain('Domicile');
    expect(rows[0].querySelector('.loc-stock-value')?.textContent).toBe('40');
    expect(rows[1].querySelector('.loc-stock-value')?.textContent).toBe('12');
    expect(rows[3].querySelector('.loc-stock-value')?.textContent).toBe('3');
    expect(rows[1].querySelector('.loc-stock-label')?.textContent).toContain('stock.location_config.stock_own_label');
    expect(rows[1].textContent).toContain('Rayon A');
  });

  it('keeps the system, status and type indicators on tree rows', () => {
    const { fixture } = renderPage();
    const rows = fixture.nativeElement.querySelectorAll('.loc-row') as NodeListOf<HTMLElement>;

    expect(rows[0].querySelectorAll('.system-chip').length).toBe(1);
    expect(rows[4].querySelectorAll('.system-chip').length).toBe(1);
    expect(rows[1].querySelectorAll('.system-chip').length).toBe(0);
    expect(rows[0].querySelector('.tier-chip')?.textContent).toContain('stock.location_config.tier_site');
    expect(rows[1].querySelector('.tier-chip')?.textContent).toContain('stock.location_config.tier_zone');
    expect(rows[3].querySelector('.tier-chip')?.textContent).toContain('stock.location_config.tier_storage_area');
    expect(rows[1].textContent).toContain('stock.location_names.aisle');
    expect(rows[2].textContent).toContain('stock.location_config.tier_zone');
    expect(rows[2].querySelector('.status-chip')?.classList.contains('on')).toBeFalse();
    expect(rows[1].querySelector('.status-chip')?.classList.contains('on')).toBeTrue();
    expect(rows[3].querySelector('.loc-stock-value')?.textContent).toBe('3');
  });

  it('keeps row actions compact and labelled for assistive technology', () => {
    const { fixture } = renderPage();
    const actions = fixture.nativeElement.querySelector('.loc-actions') as HTMLDetailsElement;

    expect(actions).not.toBeNull();
    expect(actions.querySelector('summary')?.getAttribute('aria-label')).toContain('stock.location_config.actions_aria');
    expect(actions.querySelectorAll('.loc-action-menu a').length).toBe(2);
    expect(fixture.nativeElement.querySelector('.stock-scope-note')?.textContent).toContain('stock.location_config.stock_scope_hint');
  });

  it('shows the creation confirmation on return to the list', () => {
    const { fixture } = renderPage({ locationCreatedMessage: 'Emplacement Zone A créé.' });

    expect(fixture.nativeElement.querySelector('.success')?.textContent).toContain('Emplacement Zone A créé.');
  });

  it('shows a distinct status when no default location is configured', () => {
    const { fixture } = renderPage(null, 'not-configured');

    expect(fixture.nativeElement.querySelector('.default-location-state.missing')?.textContent)
      .toContain('stock.location_config.default_location_missing_title');
    expect(fixture.nativeElement.querySelector('.default-location-state.error')).toBeNull();
  });

  it('shows a retryable error for server or network failures', () => {
    const { fixture, defaultLocation } = renderPage(null, 'error');

    expect(fixture.nativeElement.querySelector('.default-location-state.error')?.textContent)
      .toContain('stock.location_config.default_location_error_title');
    expect(fixture.nativeElement.querySelector('.default-location-state.missing')).toBeNull();

    (fixture.nativeElement.querySelector('.default-location-state.error button') as HTMLButtonElement).click();
    expect(defaultLocation.load).toHaveBeenCalledTimes(1);
  });
});
