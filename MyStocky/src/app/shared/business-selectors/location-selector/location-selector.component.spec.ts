import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { signal } from '@angular/core';
import { LocationSelectorComponent } from './location-selector.component';
import { LocationStore } from '../../../features/stock/stores/location.store';
import { LocationTreeNode } from '../../../features/stock/models/location.model';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) { return of({}); }
}

const locationTree: LocationTreeNode[] = [
  {
    id: '1', code: 'MAG', label: 'Magasin', type: 'STORE', active: true, displayOrder: 1,
    children: [
      { id: '2', code: 'RAY-A', label: 'Rayon A', type: 'AISLE', active: true, displayOrder: 1, children: [] },
      { id: '3', code: 'RAY-B', label: 'Rayon B', type: 'AISLE', active: true, displayOrder: 2, children: [] },
    ],
  },
  {
    id: '4', code: 'DOM', label: 'Domicile', type: 'HOME', active: true, displayOrder: 2, children: [],
  },
];

describe('LocationSelectorComponent', () => {
  let component: LocationSelectorComponent;
  let fixture: ComponentFixture<LocationSelectorComponent>;
  let mockStore: any;

  beforeEach(fakeAsync(() => {
    const treeSignal = signal<LocationTreeNode[]>(locationTree);
    mockStore = {
      loadTree: jasmine.createSpy('loadTree'),
      get tree() { return treeSignal; },
      get loading() { return signal(false); },
      get error() { return signal(null); },
      treeSignal,
    };

    TestBed.configureTestingModule({
      imports: [
        LocationSelectorComponent,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [
        { provide: LocationStore, useValue: mockStore },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LocationSelectorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  }));

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('focuses the dropdown search programmatically without a competing autofocus attribute', fakeAsync(() => {
    fixture.nativeElement.querySelector('.ls-pill').click();
    fixture.detectChanges();

    const search = fixture.nativeElement.querySelector('.ls-search-input') as HTMLInputElement;
    expect(search).not.toBeNull();
    expect(search.hasAttribute('autofocus')).toBeFalse();

    tick();
    expect(document.activeElement).toBe(search);
  }));

  it('loads tree on init', () => {
    expect(mockStore.loadTree).toHaveBeenCalled();
  });

  it('displays tree data after opening dropdown', () => {
    const rows = component.tree();
    expect(rows.length).toBe(2);
    expect(rows[0].label).toBe('Magasin');
    expect(rows[1].label).toBe('Domicile');
    expect(rows[0].children.length).toBe(2);
    expect(rows[0].children[0].label).toBe('Rayon A');
    expect(rows[0].children[1].label).toBe('Rayon B');
  });

  it('emits on location selection', () => {
    spyOn(component.locationSelected, 'emit');
    component.selectLocation(locationTree[0].children[0]);
    expect(component.locationSelected.emit).toHaveBeenCalledWith({ code: 'RAY-A', label: 'Rayon A' });
  });

  it('emits child location selection', () => {
    spyOn(component.locationSelected, 'emit');
    component.selectLocation(locationTree[0].children[1]);
    expect(component.locationSelected.emit).toHaveBeenCalledWith({ code: 'RAY-B', label: 'Rayon B' });
  });

  it('allows active store sites, zones and storage areas, but excludes home and inactive locations', () => {
    const root = { ...locationTree[0], kind: 'ROOT' };
    const department = { ...locationTree[0].children[0], kind: 'DEPARTMENT' };
    const storageArea = { ...locationTree[0].children[1], kind: 'STORAGE_AREA' };
    const inactiveDepartment = { ...department, active: false };
    const homeRoot = { ...locationTree[1], kind: 'ROOT' };

    expect(component.isSelectable(root)).toBeTrue();
    expect(component.isSelectable(department)).toBeTrue();
    expect(component.isSelectable(storageArea)).toBeTrue();
    expect(component.isSelectable(inactiveDepartment)).toBeFalse();
    expect(component.isSelectable(homeRoot)).toBeFalse();
  });

  it('keeps explicit kind filters for non-stock parent selection', () => {
    component.selectableKinds = ['DEPARTMENT'];

    expect(component.isSelectable({ ...locationTree[0], kind: 'ROOT' })).toBeFalse();
    expect(component.isSelectable({ ...locationTree[0].children[0], kind: 'DEPARTMENT' })).toBeTrue();
  });

  it('shows each location balance independently instead of adding descendant balances', () => {
    component.stockMap = { MAG: 2, 'RAY-A': 5 };

    expect(component.getStock(locationTree[0])).toBe(2);
    expect(component.getStock(locationTree[0].children[0])).toBe(5);
  });

  it('allows selecting a site directly from the dropdown', () => {
    (mockStore as any).treeSignal.set([
      {
        ...locationTree[0],
        kind: 'ROOT',
        children: [
          { ...locationTree[0].children[0], kind: 'DEPARTMENT' },
          { ...locationTree[0].children[1], kind: 'STORAGE_AREA' },
        ],
      },
    ]);
    spyOn(component.locationSelected, 'emit');
    fixture.nativeElement.querySelector('.ls-pill').click();
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('.ls-node');

    rows[0].click();
    expect(component.locationSelected.emit).toHaveBeenCalledWith({ code: 'MAG', label: 'Magasin' });
  });

  it('explains when there is no active stock-assignable location', () => {
    (mockStore as any).treeSignal.set([
      {
        ...locationTree[1],
        kind: 'ROOT',
        children: [{ ...locationTree[0].children[0], kind: 'DEPARTMENT', active: false }],
      },
    ]);
    fixture.nativeElement.querySelector('.ls-pill').click();
    fixture.detectChanges();

    expect(component.showDropdown).toBeTrue();
    expect(component.flattenedTree().length).toBe(2);
    expect(component.hasSelectableLocation()).toBeFalse();
    expect(fixture.nativeElement.innerHTML).toContain('ls-selection-hint');
  });

  it('hides the no-storage-area hint when a storage area is available', () => {
    (mockStore as any).treeSignal.set([
      {
        ...locationTree[0],
        kind: 'ROOT',
        children: [{ ...locationTree[0].children[0], kind: 'STORAGE_AREA' }],
      },
    ]);
    fixture.nativeElement.querySelector('.ls-pill').click();
    fixture.detectChanges();

    expect(component.hasSelectableLocation()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.ls-selection-hint')).toBeNull();
  });

  it('clears selection', () => {
    spyOn(component.locationSelected, 'emit');
    component.selectedCode = 'RAY-A';
    component.clearSelection();
    expect(component.locationSelected.emit).toHaveBeenCalledWith({ code: '', label: '' });
    expect(component.selectedCode).toBeNull();
  });

  it('flattens the full tree depth (L-C R19)', () => {
    const deepTree: LocationTreeNode[] = [
      {
        id: '1', code: 'MAG', label: 'Magasin', type: 'STORE', active: true, displayOrder: 1,
        children: [
          {
            id: '2', code: 'RAY', label: 'Rayon', type: 'AISLE', active: true, displayOrder: 1,
            children: [
              { id: '3', code: 'AISLE-1', label: 'Aisle 1', type: 'AISLE', active: true, displayOrder: 1, children: [] },
            ],
          },
        ],
      },
    ];
    (mockStore as any).treeSignal.set(deepTree);
    fixture.detectChanges();

    const entries = component.flattenedTree();
    expect(entries.length).toBe(3);
    expect(entries[2].depth).toBe(2);
    expect(entries[2].node.code).toBe('AISLE-1');
  });

  it('maps location types to business label keys and ignores unknown types (L-C R49)', () => {
    expect(component.typeLabelKey('STORE')).toBe('stock.location_names.store');
    expect(component.typeLabelKey('AISLE')).toBe('stock.location_names.aisle');
    expect(component.typeLabelKey('HOME')).toBe('stock.location_names.home');
    expect(component.typeLabelKey('UNKNOWN')).toBe('');
    expect(component.typeLabelKey(undefined)).toBe('');
  });

  describe('S16 Dual-Mode & Path-Aware Search', () => {
    it('activates search mode when searchQuery has text', () => {
      expect(component.isSearchActive()).toBeFalse();
      component.searchQuery.set('rayon');
      expect(component.isSearchActive()).toBeTrue();
    });

    it('filters matching items path-aware across labels and codes', () => {
      component.searchQuery.set('rayon a');
      const results = component.matchingSearchResults();
      expect(results.length).toBe(1);
      expect(results[0].node.code).toBe('RAY-A');
    });

    it('renders full canonical breadcrumbs in search results', () => {
      component.searchQuery.set('rayon');
      const results = component.matchingSearchResults();
      expect(results.length).toBe(2);
      expect(results[0].breadcrumb).toContain('Magasin');
      expect(results[0].breadcrumb).toContain('Rayon A');
    });

    it('renders full canonical breadcrumb in closed pill when selected', () => {
      component.selectedCode = 'RAY-A';
      fixture.detectChanges();
      expect(component.displayLabel()).toContain('Magasin');
      expect(component.displayLabel()).toContain('Rayon A');
    });
  });
});
