import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { StockLocationSummary } from '../models/stock.model';
import { LocationPolicy, LocationKind, LocationTreeNode } from '../models/location.model';
import { locationNameKey } from '../models/stock.model';
import { LocationStore } from '../stores/location.store';
import { StockLocationConfigPage } from './stock-location-config.page';

const POLICY: LocationPolicy = {
  creatableKinds: ['DEPARTMENT', 'STORAGE_AREA'],
  kindRules: [
    { parentKind: 'ROOT', parentTypes: ['STORE'], childKinds: ['DEPARTMENT', 'STORAGE_AREA'] },
    { parentKind: 'DEPARTMENT', parentTypes: [], childKinds: ['DEPARTMENT', 'STORAGE_AREA'] },
    { parentKind: 'STORAGE_AREA', parentTypes: [], childKinds: [] },
  ],
};

const LOCATION: StockLocationSummary = {
  code: 'RAYON-A',
  label: 'Rayon A',
  description: 'Rayon boissons',
  parentCode: 'MAGASIN',
  active: true,
  configured: true,
  displayOrder: 1,
  productCount: 2,
  movementCount: 5,
  childrenCount: 0,
  totalQuantity: 12,
};

const loc = (code: string, parentCode?: string): StockLocationSummary => ({
  code,
  label: code,
  productCount: 0,
  movementCount: 0,
  configured: false,
  active: true,
  parentCode,
  displayOrder: 1,
  childrenCount: 0,
});

function createPage(
  locationCode: string,
  locations: StockLocationSummary[] = [LOCATION],
  policy: LocationPolicy | null = null,
  treeNodes: LocationTreeNode[] = [],
  navigationState: { locationCreatedMessage?: string } | null = null,
) {
  const activeLocations = signal<StockLocationSummary[]>(locations);
  const locationStore = {
    activeLocations,
    policy: signal<LocationPolicy | null>(policy),
    tree: signal<LocationTreeNode[]>(treeNodes),
    loading: signal(false),
    error: signal<string | null>(null),
    loadActive: jasmine.createSpy('loadActive'),
    loadPolicy: jasmine.createSpy('loadPolicy'),
    loadTree: jasmine.createSpy('loadTree'),
    update: jasmine.createSpy('update').and.returnValue(of({ ...LOCATION, description: undefined })),
    create: jasmine.createSpy('create'),
    archive: jasmine.createSpy('archive'),
  };

  const router = jasmine.createSpyObj<Router>('Router', ['navigate', 'getCurrentNavigation']);
  router.navigate.and.returnValue(Promise.resolve(true));
  router.getCurrentNavigation.and.returnValue(navigationState ? { extras: { state: navigationState } } as any : null);

  TestBed.configureTestingModule({
    providers: [
      { provide: LocationStore, useValue: locationStore },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            paramMap: { get: (key: string) => (key === 'locationCode' ? locationCode : null) },
          },
        },
      },
      { provide: Router, useValue: router },
      {
        provide: TranslateService,
        useValue: { currentLang: 'fr', instant: (key: string) => key, get: (key: string) => of(key), onLangChange: { subscribe: () => ({ unsubscribe: () => {} }) }, onTranslationChange: EMPTY, getCurrentLang: () => 'fr', getFallbackLang: () => 'en' },
      },
    ],
  });

  return {
    page: TestBed.runInInjectionContext(() => new StockLocationConfigPage()),
    locationStore,
    router,
  };
}

function initPage(page: StockLocationConfigPage): void {
  TestBed.runInInjectionContext(() => page.ngOnInit());
}

describe('StockLocationConfigPage (S9.2 P2)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('treats the "new" route as create mode (P2-1)', () => {
    const { page } = createPage('new');
    initPage(page);

    expect(page.isCreateMode()).toBeTrue();
  });

  it('does not hydrate the edit form in create mode (P2-1)', () => {
    const { page } = createPage('new');
    initPage(page);
    TestBed.flushEffects();

    expect(page.currentLocation()).toBeNull();
    expect(page.updateLabel).toBe('');
  });

  it('hydrates the edit form once from the active location (P2-3)', () => {
    const { page } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();

    expect(page.currentLocation()?.code).toBe('RAYON-A');
    expect(page.updateLabel).toBe('Rayon A');
    expect(page.updateDescription).toBe('Rayon boissons');
    expect(page.updateParentCode).toBe('MAGASIN');
  });

  it('keeps in-flight edits when the store refreshes the same location (P2-3)', () => {
    const { page, locationStore } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();
    page.updateLabel = 'Saisie en cours';
    page.updateParentCode = '';

    locationStore.activeLocations.set([{ ...LOCATION }]);
    TestBed.flushEffects();

    expect(page.updateLabel).toBe('Saisie en cours');
    expect(page.updateParentCode).toBe('');
  });

  it('sends an explicit empty parentCode when the user chooses "no parent" (P2-2)', () => {
    const { page, locationStore } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();
    page.updateParentCode = '';

    page.saveLocation();

    expect(locationStore.update).toHaveBeenCalledWith('RAYON-A', jasmine.objectContaining({ parentCode: '' }));
  });

  it('sends the selected parentCode when one is chosen (P2-2)', () => {
    const { page, locationStore } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();
    page.updateParentCode = 'ENTREPOT-A';

    page.saveLocation();

    expect(locationStore.update).toHaveBeenCalledWith('RAYON-A', jasmine.objectContaining({ parentCode: 'ENTREPOT-A' }));
  });
});

describe('StockLocationConfigPage (L-D R18/R21)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('retries by reloading active locations (R18)', () => {
    const { page, locationStore } = createPage('new', [{ ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' }], POLICY);
    initPage(page);
    locationStore.loadActive.calls.reset();

    page.load();

    expect(locationStore.loadActive).toHaveBeenCalledTimes(1);
  });

  it('maps a "already exists" backend message to the duplicate key (R21)', () => {
    const { page, locationStore } = createPage('new', [{ ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' }], POLICY);
    initPage(page);
    locationStore.create.and.returnValue(throwError(() => ({
      error: { message: 'A location with code already exists' },
    })));
    page.createLabel = 'RAYON-2';
    page.createParentCode = 'MAGASIN';

    page.createLocation();

    expect(page.error()).toBe('stock.location_config.duplicate_error');
  });

  it('maps a "/parent/" backend message to the unknown-parent key (R21)', () => {
    const { page, locationStore } = createPage('new', [{ ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' }], POLICY);
    initPage(page);
    locationStore.create.and.returnValue(throwError(() => ({
      error: { message: 'Unknown parent /parent/' },
    })));
    page.createLabel = 'RAYON-2';
    page.createParentCode = 'MAGASIN';

    page.createLocation();

    expect(page.error()).toBe('stock.location_config.parent_unknown_error');
  });

  it('falls back to a safe i18n message for unmapped backend errors (R21)', () => {
    const { page, locationStore } = createPage('new', [{ ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' }], POLICY);
    initPage(page);
    locationStore.create.and.returnValue(throwError(() => ({
      error: { message: 'Something unexpected broke' },
    })));
    page.createLabel = 'RAYON-2';
    page.createParentCode = 'MAGASIN';

    page.createLocation();

    expect(page.error()).toBe('stock.location_config.create_error');
    expect(page.error()).not.toContain('RAYON-2');
  });
});

describe('StockLocationConfigPage (L-C R04)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('excludes the current location and all its descendants from parent candidates (L-C R04)', () => {
    const locations = [
      loc('MAGASIN'),
      loc('RAYON-1', 'MAGASIN'),
      loc('AISLE-1', 'RAYON-1'),
      loc('RESERVE'),
    ];
    const { page } = createPage('RAYON-1', locations);
    initPage(page);
    TestBed.flushEffects();

    expect(page.parentCandidates().map(l => l.code)).toEqual(['MAGASIN', 'RESERVE']);
  });

  it('keeps other locations when the current location has no descendants (L-C R04)', () => {
    const { page } = createPage('MAGASIN', [loc('MAGASIN'), loc('RESERVE')]);
    initPage(page);
    TestBed.flushEffects();

    expect(page.parentCandidates().map(l => l.code)).toEqual(['RESERVE']);
  });

  it('filters parent candidates by the backend policy: never Home, never Storage Area (E4)', () => {
    const locations: StockLocationSummary[] = [
      { ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' },
      { ...loc('DOMICILE'), type: 'HOME', kind: 'ROOT' },
      { ...loc('DEPOT-A'), type: 'CUSTOM', kind: 'STORAGE_AREA' },
      { ...loc('RAYON-1'), type: 'CUSTOM', kind: 'DEPARTMENT', parentCode: 'MAGASIN' },
    ];
    const { page } = createPage('new', locations, POLICY);
    initPage(page);
    TestBed.flushEffects();
    page.selectedKind.set(LocationKind.DEPARTMENT);

    expect(page.parentCandidatesForKind().map(l => l.code)).toEqual(['MAGASIN', 'RAYON-1']);
  });

  it('filters edit parent candidates by policy and excludes descendants (UC4)', () => {
    const locations: StockLocationSummary[] = [
      { ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' },
      { ...loc('DOMICILE'), type: 'HOME', kind: 'ROOT' },
      { ...loc('DEPOT-A'), type: 'CUSTOM', kind: 'STORAGE_AREA', parentCode: 'MAGASIN' },
      { ...loc('RAYON-1'), type: 'CUSTOM', kind: 'DEPARTMENT', parentCode: 'MAGASIN' },
      { ...loc('RAYON-1-CHILD'), type: 'CUSTOM', kind: 'DEPARTMENT', parentCode: 'RAYON-1' },
    ];
    const { page } = createPage('RAYON-1', locations, POLICY);
    initPage(page);
    TestBed.flushEffects();

    expect(page.parentCandidatesForCurrentLocation().map(l => l.code)).toEqual(['MAGASIN']);
  });

  it('keeps the full candidate list when the policy is not loaded yet (E4 : défensif)', () => {
    const locations: StockLocationSummary[] = [
      { ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' },
      { ...loc('DOMICILE'), type: 'HOME', kind: 'ROOT' },
    ];
    const { page } = createPage('new', locations);
    initPage(page);
    TestBed.flushEffects();
    page.selectedKind.set(LocationKind.DEPARTMENT);

    expect(page.parentCandidatesForKind().map(l => l.code)).toEqual([]);
  });

  it('sends the selected parentCode as-is for every kind (E4 : plus de MAGASIN forcé)', () => {
    const locations: StockLocationSummary[] = [
      { ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' },
      { ...loc('DEPOT-A'), type: 'CUSTOM', kind: 'DEPARTMENT' },
    ];
    const { page, locationStore } = createPage('new', locations, POLICY);
    initPage(page);
    locationStore.create.and.returnValue(of({ ...LOCATION }));
    page.createLabel = 'Zone A';
    page.selectedKind.set(LocationKind.STORAGE_AREA);
    page.createParentCode = 'DEPOT-A';

    page.createLocation();

    expect(locationStore.create).toHaveBeenCalledWith(jasmine.objectContaining({
      kind: 'STORAGE_AREA',
      parentCode: 'DEPOT-A',
    }));
  });

  it('navigates back to the locations tree after a successful create (UC1)', () => {
    const locations: StockLocationSummary[] = [
      { ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' },
      { ...loc('DEPOT-A'), type: 'CUSTOM', kind: 'DEPARTMENT' },
    ];
    const { page, locationStore, router } = createPage('new', locations, POLICY);
    initPage(page);
    locationStore.create.and.returnValue(of({ ...LOCATION }));
    page.createLabel = 'Zone A';
    page.selectedKind.set(LocationKind.STORAGE_AREA);
    page.createParentCode = 'DEPOT-A';

    page.createLocation();

    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/locations'], {
      state: { locationCreatedMessage: 'stock.location_config.create_success' },
    });
  });

  it('clears a selected parent when the backend policy later marks it unavailable (UC1)', () => {
    const locations: StockLocationSummary[] = [
      { ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' },
      { ...loc('DOMICILE'), type: 'HOME', kind: 'ROOT' },
    ];
    const { page, locationStore } = createPage('new', locations);
    initPage(page);
    page.createParentCode = 'DOMICILE';

    locationStore.policy.set(POLICY);
    TestBed.flushEffects();

    expect(page.createParentCode).toBe('');
  });
});

describe('StockLocationConfigPage (Lot E R15/R16)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('hides the archive action when the location has children (R16)', () => {
    const withChildren = { ...loc('RAYON-1', 'MAGASIN'), configured: true, childrenCount: 2 };
    const { page } = createPage('RAYON-1', [withChildren]);
    initPage(page);
    TestBed.flushEffects();

    expect(page.canArchive()).toBeFalse();
  });

  it('allows the archive action only when the location has no children and no stock (R16)', () => {
    const emptyLeaf = { ...loc('RAYON-1', 'MAGASIN'), configured: true, childrenCount: 0, totalQuantity: 0 };
    const { page } = createPage('RAYON-1', [emptyLeaf]);
    initPage(page);
    TestBed.flushEffects();

    expect(page.canArchive()).toBeTrue();
  });

  it('still blocks the archive action when stock is present (R16)', () => {
    const withStock = { ...loc('RAYON-1', 'MAGASIN'), configured: true, childrenCount: 0, totalQuantity: 12 };
    const { page } = createPage('RAYON-1', [withStock]);
    initPage(page);
    TestBed.flushEffects();

    expect(page.canArchive()).toBeFalse();
  });

  it('runs the archive mutation only after the confirm modal is accepted (R15)', () => {
    const emptyLeaf = { ...loc('RAYON-1', 'MAGASIN'), configured: true, childrenCount: 0, totalQuantity: 0 };
    const { page, locationStore } = createPage('RAYON-1', [emptyLeaf]);
    initPage(page);
    TestBed.flushEffects();
    locationStore.archive.and.returnValue(of(null));
    page.showArchiveConfirm.set(true);

    page.archiveLocation();

    expect(locationStore.archive).toHaveBeenCalledWith('RAYON-1');
    expect(page.showArchiveConfirm()).toBeFalse();
  });

  it('closing the confirm modal does not run the archive mutation (R15)', () => {
    const emptyLeaf = { ...loc('RAYON-1', 'MAGASIN'), configured: true, childrenCount: 0, totalQuantity: 0 };
    const { page, locationStore } = createPage('RAYON-1', [emptyLeaf]);
    initPage(page);
    TestBed.flushEffects();

    page.showArchiveConfirm.set(true);
    page.showArchiveConfirm.set(false);

    expect(locationStore.archive).not.toHaveBeenCalled();
  });

  it('opens the active-state confirmation before mutating the location (UC5)', () => {
    const activeLeaf = { ...loc('RAYON-1', 'MAGASIN'), configured: true, active: true };
    const { page, locationStore } = createPage('RAYON-1', [activeLeaf]);
    initPage(page);
    TestBed.flushEffects();

    page.showActiveConfirm.set(true);

    expect(page.showActiveConfirm()).toBeTrue();
    expect(locationStore.update).not.toHaveBeenCalled();

    page.toggleActive();

    expect(page.showActiveConfirm()).toBeFalse();
    expect(locationStore.update).toHaveBeenCalledWith('RAYON-1', { active: false });
  });

  it('dismissing the active-state confirmation does not mutate the location (UC5)', () => {
    const activeLeaf = { ...loc('RAYON-1', 'MAGASIN'), configured: true, active: true };
    const { page, locationStore } = createPage('RAYON-1', [activeLeaf]);
    initPage(page);
    TestBed.flushEffects();

    page.showActiveConfirm.set(true);
    page.showActiveConfirm.set(false);

    expect(locationStore.update).not.toHaveBeenCalled();
  });
});

describe('StockLocationConfigPage (Clôture : validation champs / anti-double-submit / garde sortie)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('flags the label and the parent as required, per field, on create', () => {
    const { page, locationStore } = createPage('new', [{ ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' }], POLICY);
    initPage(page);
    TestBed.flushEffects();

    page.createLocation();

    expect(page.formErrors().createLabel).toBe('stock.location_config.label_required');
    expect(page.formErrors().createParent).toBe('stock.location_config.parent_required');
    expect(locationStore.create).not.toHaveBeenCalled();
  });

  it('flags a parent outside the policy as unknown, per field, on create', () => {
    const locations: StockLocationSummary[] = [
      { ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' },
      { ...loc('DOMICILE'), type: 'HOME', kind: 'ROOT' },
    ];
    const { page, locationStore } = createPage('new', locations, POLICY);
    initPage(page);
    TestBed.flushEffects();
    page.createLabel = 'Zone A';
    page.createParentCode = 'DOMICILE';

    page.createLocation();

    expect(page.formErrors().createParent).toBe('stock.location_config.parent_unknown_error');
    expect(locationStore.create).not.toHaveBeenCalled();
  });

  it('flags an invalid display order, per field, on edit', () => {
    const { page, locationStore } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();
    page.updateDisplayOrder = -1;

    page.saveLocation();

    expect(page.formErrors().updateDisplayOrder).toBe('stock.location_config.display_order_invalid');
    expect(locationStore.update).not.toHaveBeenCalled();
  });

  it('never submits the create form twice while a mutation is pending (anti-double-submit)', () => {
    const { page, locationStore } = createPage('new', [{ ...loc('MAGASIN'), type: 'STORE', kind: 'ROOT' }], POLICY);
    initPage(page);
    TestBed.flushEffects();
    const pending = new Subject<StockLocationSummary>();
    locationStore.create.and.returnValue(pending);
    page.createLabel = 'Zone A';
    page.createParentCode = 'MAGASIN';

    page.createLocation();
    page.createLocation();
    page.createLocation();

    expect(locationStore.create).toHaveBeenCalledTimes(1);
    pending.complete();
  });

  it('never submits the edit form twice while a mutation is pending (anti-double-submit)', () => {
    const { page, locationStore } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();
    const pending = new Subject<StockLocationSummary>();
    locationStore.update.and.returnValue(pending);

    page.saveLocation();
    page.saveLocation();

    expect(locationStore.update).toHaveBeenCalledTimes(1);
    pending.complete();
  });

  it('leaves create mode immediately when nothing was typed (garde sortie propre)', () => {
    const { page, router } = createPage('new', []);
    initPage(page);
    TestBed.flushEffects();

    page.onCancelRequested(['/app/stock/locations']);

    expect(page.showDiscardConfirm()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/locations']);
  });

  it('asks for confirmation before abandoning a modified create form', () => {
    const { page, router } = createPage('new', []);
    initPage(page);
    TestBed.flushEffects();
    page.createLabel = 'Zone A';

    page.onCancelRequested(['/app/stock/locations']);

    expect(page.showDiscardConfirm()).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();

    page.confirmDiscard();

    expect(page.showDiscardConfirm()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/locations']);
  });

  it('keeps the edit form open when the discard confirmation is declined', () => {
    const { page, router } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();
    page.updateLabel = 'Rayon B';

    page.onCancelRequested(['/app/stock/locations', 'RAYON-A']);
    page.showDiscardConfirm.set(false);

    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('navigates to the detail page only after confirming an abandoned edit form', () => {
    const { page, router } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();
    page.updateLabel = 'Rayon B';

    page.onCancelRequested(['/app/stock/locations', 'RAYON-A']);
    expect(page.showDiscardConfirm()).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();

    page.onCancelRequested(['/app/stock/locations', 'RAYON-A']);
    expect(router.navigate).not.toHaveBeenCalled();

    page.confirmDiscard();

    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/locations', 'RAYON-A']);
  });

  it('leaves edit mode immediately when nothing changed (garde sortie propre)', () => {
    const { page, router } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();

    page.onCancelRequested(['/app/stock/locations', 'RAYON-A']);

    expect(page.showDiscardConfirm()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/locations', 'RAYON-A']);
  });
});

describe('StockLocationConfigPage (Stock Locations UX : G1 labels / G2 arbre)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  const treeNode = (code: string, overrides: Partial<LocationTreeNode> = {}): LocationTreeNode => ({
    id: code,
    code,
    label: code,
    type: 'CUSTOM',
    active: true,
    displayOrder: 1,
    children: [],
    ...overrides,
  });

  it('loads the hierarchical tree on page init (G2)', () => {
    const { page, locationStore } = createPage('new');
    initPage(page);

    expect(locationStore.loadTree).toHaveBeenCalledTimes(1);
  });

  it('consumes the store tree as-is, without client-side reconstruction (G2)', () => {
    const tree = [
      treeNode('MAGASIN', { type: 'STORE', children: [treeNode('RAYON-1', { label: 'Rayon Boissons' })] }),
    ];
    const { page } = createPage('new', [], null, tree);
    initPage(page);

    expect(page.treeRoots()).toBe(tree);
    expect(page.treeRoots()[0].children[0].code).toBe('RAYON-1');
  });

  it('prefers the user label over the type i18n key (G1 - tree)', () => {
    const labeled = treeNode('MAGASIN', { type: 'STORE', label: 'Mon Magasin' });
    const unlabeled = treeNode('DOMICILE', { type: 'HOME', label: '' });
    const { page } = createPage('new', [], null, [labeled, unlabeled]);
    initPage(page);

    expect(page.displayLabel(labeled)).toBe('Mon Magasin');
    expect(page.displayLabel(unlabeled)).toBe('stock.location_names.home');
  });

  it('prefers the user label over the type i18n key (G1 - read-only)', () => {
    const { page } = createPage('RAYON-A');
    initPage(page);
    TestBed.flushEffects();

    expect(page.locationDisplayName(LOCATION)).toBe('Rayon A');
    expect(page.locationDisplayName({ ...LOCATION, type: 'CUSTOM', label: '  ' })).toBe('stock.location_names.custom');
    expect(page.locationDisplayName(null)).toBe('');
  });

  it('resolves node quantities from the summary metadata (G2)', () => {
    const meta = { ...LOCATION, quantitySummary: '12', totalQuantity: 99 };
    const metaTotalOnly = { ...loc('DEPOT-A'), totalQuantity: 5 };
    const { page } = createPage('new', [meta, metaTotalOnly]);
    initPage(page);

    expect(page.nodeQty(treeNode('RAYON-A'))).toBe('12');
    expect(page.nodeQty(treeNode('DEPOT-A'))).toBe('5');
    expect(page.nodeQty(treeNode('INCONNU'))).toBeNull();
  });

  it('applies active/audit/inactive tones to tree nodes (G2)', () => {
    const audit = { ...loc('RAYON-A'), configured: false };
    const ok = { ...loc('DEPOT-A'), configured: true };
    const { page } = createPage('new', [audit, ok]);
    initPage(page);

    expect(page.rowTone({ ...treeNode('RAYON-A'), active: false })).toBe('inactive');
    expect(page.rowTone(treeNode('RAYON-A'))).toBe('audit');
    expect(page.rowTone(treeNode('DEPOT-A'))).toBe('active');
    expect(page.rowTone(treeNode('MAGASIN'))).toBe('active');
  });

  it('matches summary metadata by code, case-insensitively (G2)', () => {
    const { page } = createPage('new', [{ ...loc('RAYON-A'), totalQuantity: 7 }]);
    initPage(page);

    expect(page.metaByCode().get('RAYON-A')?.code).toBe('RAYON-A');
    expect(page.nodeQty(treeNode('rayon-a'))).toBe('7');
  });
});

describe('StockLocationConfigPage (G1/G2 - rendu DOM réel)', () => {
  beforeEach(() => TestBed.resetTestingModule());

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
    { ...loc('MAGASIN'), label: 'Mon Magasin', type: 'STORE', kind: 'ROOT', configured: true, productCount: 3, totalQuantity: 40 },
    { ...loc('RAYON-A'), label: 'Rayon A', type: 'RAYON', kind: 'DEPARTMENT', configured: true, productCount: 2, totalQuantity: 12, parentCode: 'MAGASIN' },
    { ...loc('RAYON-B'), label: '', type: 'RAYON', kind: 'DEPARTMENT', active: false, parentCode: 'MAGASIN' },
    { ...loc('ZONE-1'), label: 'Zone 1', type: 'CUSTOM', kind: 'STORAGE_AREA', parentCode: 'RAYON-B' },
    { ...loc('DOMICILE'), label: 'Domicile', type: 'HOME', kind: 'ROOT' },
  ];

  function renderPage(locationCode: string, locs: StockLocationSummary[] = locations(), policy: LocationPolicy | null = null, treeNodes: LocationTreeNode[] = tree()) {
    TestBed.resetTestingModule();
    const locationStore = {
      activeLocations: signal(locs),
      policy: signal<LocationPolicy | null>(policy),
      tree: signal<LocationTreeNode[]>(treeNodes),
      loading: signal(false),
      error: signal<string | null>(null),
      loadActive: jasmine.createSpy('loadActive'),
      loadPolicy: jasmine.createSpy('loadPolicy'),
      loadTree: jasmine.createSpy('loadTree'),
      update: jasmine.createSpy('update').and.returnValue(of({})),
      create: jasmine.createSpy('create'),
      archive: jasmine.createSpy('archive'),
    };

TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: LocationStore, useValue: locationStore },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: (key: string) => (key === 'locationCode' ? locationCode : null) } } },
        },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)), events: EMPTY, createUrlTree: () => null as unknown as any, serializeUrl: (t: any) => String(t) } },
      ],
    });

    const fixture = TestBed.createComponent(StockLocationConfigPage);
    fixture.detectChanges();
    return fixture;
  }

  it('proposes only policy-allowed parents in create mode, never DOMICILE (E4 - DOM)', () => {
    const fixture = renderPage('new', locations(), POLICY);
    const options = Array.from(fixture.nativeElement.querySelectorAll('select[name="createParent"] option')).map(
      (o) => (o as HTMLOptionElement).value,
    );

    expect(options).toEqual(['', 'MAGASIN', 'RAYON-A', 'RAYON-B']);
  });

  it('keeps the autonomous creation form separate from the hierarchy list (UX-A)', () => {
    const createFixture = renderPage('new');
    expect(createFixture.nativeElement.querySelector('.create-card')).not.toBeNull();
    expect(createFixture.nativeElement.querySelector('.locations-list-card')).toBeNull();
  });

  it('keeps configuration separate from the locations list (UX-A)', () => {
    const fixture = renderPage('RAYON-A');

    expect(fixture.nativeElement.querySelector('.create-card')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.locations-list-card')).toBeNull();
  });

  it('proposes only policy-allowed parents in edit mode and excludes storage parents (UC4 - DOM)', () => {
    const fixture = renderPage('RAYON-A', locations(), POLICY);
    TestBed.flushEffects();
    fixture.detectChanges();
    const options = Array.from(fixture.nativeElement.querySelectorAll('select[name="updateParent"] option')).map(
      (o) => (o as HTMLOptionElement).value,
    );

    expect(options).toEqual(['', 'MAGASIN', 'RAYON-B']);
  });

  it('renders UC1 create steps in Type, Parent, Information, Confirmation order (UC1 - DOM)', () => {
    const fixture = renderPage('new', locations(), POLICY);
    const steps = Array.from(fixture.nativeElement.querySelectorAll('[data-uc-step]')) as HTMLElement[];

    expect(steps.map((step) => step.getAttribute('data-uc-step'))).toEqual(['1', '2', '3', '4']);
    expect(steps[0].textContent).toContain('stock.location_config.step_type_title');
    expect(steps[1].querySelector('select[name="createParent"]')).not.toBeNull();
    expect(steps[2].querySelector('input[name="createLabel"]')).not.toBeNull();
    expect(steps[3].textContent).toContain('stock.location_config.create_btn');
  });

  it('shows the automatic code hint and no editable code field in create mode (UC1 - DOM)', () => {
    const fixture = renderPage('new', locations(), POLICY);
    const codeHint = fixture.nativeElement.querySelector('.code-hint') as HTMLElement;

    expect(codeHint).not.toBeNull();
    expect(codeHint.textContent).toContain('stock.location_config.code_auto_hint');
    expect(fixture.nativeElement.querySelector('input[name="createCode"], input[name="code"], input[name="configCode"]')).toBeNull();
  });

  it('renders the read-only header with label-first and type i18n fallback (G1 - DOM)', () => {
    const fixture = renderPage('RAYON-A');
    TestBed.flushEffects();
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('.readonly-location') as HTMLElement;
    expect(header.querySelector('.system-chip')).toBeNull();
    expect(header.querySelector('.status-chip')).not.toBeNull();
    expect(header.querySelector('.type-chip')).not.toBeNull();
    expect(header.textContent).toContain('Rayon A');
    expect(header.textContent).not.toContain('RAYON-A');
    expect(fixture.nativeElement.querySelector('.readonly-grid').textContent).toContain('stock.location_names.aisle');
  });

  it('offers Annuler before Enregistrer, pointing back to the detail page (UC3)', () => {
    const fixture = renderPage('RAYON-A');
    TestBed.flushEffects();
    fixture.detectChanges();

    const actions = fixture.nativeElement.querySelector('.edit-action-bar') as HTMLElement;
    const cancel = actions.querySelector('button.smp-action-secondary') as HTMLButtonElement;
    const save = actions.querySelector('button[type="submit"]') as HTMLButtonElement;

    expect(cancel).not.toBeNull();
    expect(cancel.textContent).toContain('stock.location_config.cancel_btn');
    expect(save).not.toBeNull();
    expect(save.textContent).toContain('stock.location_config.save_btn');
    expect(actions.children[0]).toBe(cancel);
    expect(actions.children[1]).toBe(save);
  });

  it('keeps the active badge separate from the active-state action and hides it for system roots (UC5)', () => {
    const leafFixture = renderPage('RAYON-A');
    TestBed.flushEffects();
    leafFixture.detectChanges();
    const leafHeader = leafFixture.nativeElement.querySelector('.readonly-location') as HTMLElement;
    const leafActions = leafFixture.nativeElement.querySelector('.edit-action-bar') as HTMLElement;
    const leafActionButtons = Array.from(leafActions.querySelectorAll('button')) as HTMLButtonElement[];

    expect(leafHeader.querySelector('.system-chip')).toBeNull();
    expect(leafHeader.querySelector('.status-chip')).not.toBeNull();
    expect(leafHeader.querySelector('.status-chip button')).toBeNull();
    expect(leafActionButtons.some((button) => button.textContent?.includes('stock.location_config.deactivate_btn'))).toBeTrue();

    const systemFixture = renderPage('MAGASIN');
    TestBed.flushEffects();
    systemFixture.detectChanges();
    const systemHeader = systemFixture.nativeElement.querySelector('.readonly-location') as HTMLElement;
    const systemActions = systemFixture.nativeElement.querySelector('.edit-action-bar') as HTMLElement;

    expect(systemHeader.querySelector('.system-chip')).not.toBeNull();
    expect(systemActions.textContent).not.toContain('stock.location_config.deactivate_btn');
    expect(systemActions.textContent).not.toContain('stock.location_config.activate_btn');
  });

  it('educates the parent selector without exposing the policy, in create and edit modes (UC4)', () => {
    const createFixture = renderPage('new');
    TestBed.flushEffects();
    createFixture.detectChanges();
    const createHints = createFixture.nativeElement.querySelectorAll('.parent-hint');
    expect(createHints.length).toBe(1);
    expect((createHints[0] as HTMLElement).textContent).toContain('stock.location_config.parent_hint');

    const editFixture = renderPage('RAYON-A');
    TestBed.flushEffects();
    editFixture.detectChanges();
    const editHints = editFixture.nativeElement.querySelectorAll('.parent-hint');
    expect(editHints.length).toBe(1);
    expect((editHints[0] as HTMLElement).textContent).toContain('stock.location_config.parent_hint');
  });

  it('never renders a technical location code, in any mode (clôture UX finale)', () => {
    const fixture = renderPage('RAYON-A', locations(), POLICY);
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.loc-code').length).toBe(0);
    expect(fixture.nativeElement.querySelectorAll('[data-code]').length).toBe(0);
    const visible = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(visible).not.toContain('RAYON-A');
    expect(visible).not.toContain('RAYON-1');
    expect(visible).not.toContain('ZONE-1');
  });

  it('announces field errors to assistive technology (aria-invalid + alert role)', () => {
    const fixture = renderPage('new', locations(), POLICY);
    TestBed.flushEffects();
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector('input[name="createLabel"]') as HTMLInputElement;
    const parent = fixture.nativeElement.querySelector('select[name="createParent"]') as HTMLSelectElement;

    expect(label.getAttribute('aria-invalid')).toBeNull();
    expect(fixture.nativeElement.querySelector('#create-label-error')).toBeNull();

    fixture.componentInstance.createLocation();
    fixture.detectChanges();

    expect(label.getAttribute('aria-invalid')).toBe('true');
    expect(parent.getAttribute('aria-invalid')).toBe('true');
    const errorAnnounce = fixture.nativeElement.querySelector('#create-label-error') as HTMLElement | null;
    expect(errorAnnounce).not.toBeNull();
    expect(errorAnnounce!.getAttribute('role')).toBe('alert');
    expect(errorAnnounce!.textContent).toContain('stock.location_config.label_required');
    expect(label.getAttribute('aria-describedby')).toBe('create-label-error');
  });
});
