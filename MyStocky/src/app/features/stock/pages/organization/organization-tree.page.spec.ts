import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { ToastService } from '../../../../core/services/toast.service';
import { LocationKind, LocationPolicy, LocationTreeNode } from '../../models/location.model';
import { LocationStore } from '../../stores/location.store';
import { OrganizationTreePage } from './organization-tree.page';

const POLICY: LocationPolicy = {
  creatableKinds: ['DEPARTMENT', 'STORAGE_AREA'],
  kindRules: [
    { parentKind: 'ROOT', parentTypes: ['STORE'], childKinds: ['DEPARTMENT', 'STORAGE_AREA'] },
    { parentKind: 'DEPARTMENT', parentTypes: [], childKinds: ['DEPARTMENT', 'STORAGE_AREA'] },
    { parentKind: 'STORAGE_AREA', parentTypes: [], childKinds: [] },
  ],
};

const PARENT: LocationTreeNode = {
  id: 'parent-1',
  code: 'MAGASIN',
  label: 'Magasin',
  type: 'STORE',
  kind: 'ROOT',
  active: true,
  displayOrder: 1,
  children: [],
};

function createPage(role: 'ADMIN' | 'AGENT' = 'ADMIN', policy: LocationPolicy | null = POLICY) {
  const locationStore = {
    tree: signal<LocationTreeNode[]>([]),
    activeLocations: signal<any[]>([]),
    error: signal<string | null>(null),
    loading: signal(false),
    saving: signal(false),
    actionError: signal<string | null>(null),
    policy: signal<LocationPolicy | null>(policy),
    loadTree: jasmine.createSpy('loadTree'),
    loadActive: jasmine.createSpy('loadActive'),
    loadPolicy: jasmine.createSpy('loadPolicy'),
    create: jasmine.createSpy('create'),
    archive: jasmine.createSpy('archive'),
  };

  const toast = {
    success: jasmine.createSpy('toast.success'),
    error: jasmine.createSpy('toast.error'),
  };

  const roleSignal = signal(role);
  const router = { navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)) };

  TestBed.configureTestingModule({
    providers: [
      { provide: LocationStore, useValue: locationStore },
      { provide: ToastService, useValue: toast },
      { provide: AuthSessionService, useValue: { role: roleSignal } },
      { provide: Router, useValue: router },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          instant: (key: string, params?: any) => (params?.label ? key.replace('{{label}}', params.label) : key),
        },
      },
    ],
  });

  const page: OrganizationTreePage = TestBed.runInInjectionContext(() => new OrganizationTreePage());

  return { page, locationStore, toast, roleSignal, router };
}

describe('OrganizationTreePage (S9.2 P3)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('falls back to a translated error message when actionError is empty (P3-4)', () => {
    const { page, locationStore, toast } = createPage();
    locationStore.create.and.returnValue(throwError(() => new Error('boom')));

    page.handleCreateLocation({ label: 'Rayon A', kind: LocationKind.DEPARTMENT, parentCode: 'MAGASIN' });

    expect(toast.error).toHaveBeenCalledWith('stock.organization.create_error');
  });

  it('shows the store actionError when a message is available (P3-4)', () => {
    const { page, locationStore, toast } = createPage();
    locationStore.actionError.set('Code dupliqué');
    locationStore.create.and.returnValue(throwError(() => new Error('boom')));

    page.handleCreateLocation({ label: 'Rayon A', kind: LocationKind.DEPARTMENT, parentCode: 'MAGASIN' });

    expect(toast.error).toHaveBeenCalledWith('Code dupliqué');
  });

  it('opens the full configuration only after quick creation succeeds (UX-C)', () => {
    const { page, locationStore, toast, router } = createPage();
    locationStore.create.and.returnValue(of({ code: 'RAYON-A' }));

    page.openCreateModal('MAGASIN');
    page.handleCreateLocation({ label: 'Rayon A', kind: LocationKind.DEPARTMENT, parentCode: 'MAGASIN' });

    expect(toast.success).toHaveBeenCalledWith('stock.organization.create_success');
    expect(router.navigate).toHaveBeenCalledWith(['/app/stock/locations', 'RAYON-A', 'config']);
    expect(page.showCreateModal()).toBeFalse();
  });



  describe('S16 Master-Detail Relationships & Visual Model', () => {
    it('uses the shared location assets and translated hierarchy tiers', () => {
      const { page } = createPage('ADMIN');

      expect(page.getNodeIcon(PARENT, 0)).toBe('assets/files/magasin.svg');
      expect(page.getTierLabel(0)).toBe('stock.organization.kind_root');
      expect(page.getTierLabel(1)).toBe('stock.organization.kind_department');
      expect(page.getTierLabel(2)).toBe('stock.organization.kind_storage');
    });

    it('computes parent and contains relationships correctly', () => {
      const { page, locationStore } = createPage('ADMIN');
      const testTree: LocationTreeNode[] = [
        {
          id: 'root-1',
          code: 'MAGASIN',
          label: 'Magasin',
          type: 'STORE',
          active: true,
          displayOrder: 1,
          children: [
            {
              id: 'zone-1',
              code: 'MAGASIN_EPICERIE',
              label: 'Épicerie',
              type: 'CUSTOM',
              active: true,
              displayOrder: 1,
              children: [
                {
                  id: 'leaf-1',
                  code: 'MAGASIN_EPICERIE_ETAGERE_A',
                  label: 'Étagère A',
                  type: 'CUSTOM',
                  active: true,
                  displayOrder: 1,
                  children: [],
                },
              ],
            },
          ],
        },
      ];
      locationStore.tree.set(testTree);

      // Select ROOT
      page.selectNode(testTree[0]);
      expect(page.selectedDepth()).toBe(0);
      expect(page.selectedParentBreadcrumb()).toBe('stock.organization.parent_none');
      expect(page.selectedContainsSummary()).toBe('stock.organization.children_zones');

      // Select ZONE
      page.selectNode(testTree[0].children[0]);
      expect(page.selectedDepth()).toBe(1);
      expect(page.selectedParentBreadcrumb()).toContain('Magasin');
      expect(page.selectedContainsSummary()).toBe('stock.organization.children_locations');

      // Select EMPLACEMENT (LEAF)
      page.selectNode(testTree[0].children[0].children[0]);
      expect(page.selectedDepth()).toBe(2);
      expect(page.selectedParentBreadcrumb()).toContain('Épicerie');
      expect(page.selectedContainsSummary()).toBe('stock.organization.children_none');
    });

    it('opens and closes create and archive modals', () => {
      const { page } = createPage('ADMIN');
      expect(page.showCreateModal()).toBeFalse();
      page.openCreateModal('MAGASIN');
      expect(page.showCreateModal()).toBeTrue();
      expect(page.presetParentCode()).toBe('MAGASIN');
      page.closeCreateModal();
      expect(page.showCreateModal()).toBeFalse();
      expect(page.presetParentCode()).toBeNull();
    });
  });
});
