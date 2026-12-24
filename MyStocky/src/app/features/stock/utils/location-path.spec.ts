import { LocationTreeNode } from '../models/location.model';
import { locationNodeIcon, locationTypeIcon } from '../models/stock.model';
import {
  MAX_LOCATION_DEPTH,
  getLocationTierLabel,
  getLocationIcon,
  canHaveChildren,
  getDepthRemaining,
  getDepthRemainingLabel,
  resolveTreePath,
  treePathLabel,
  treePathBreadcrumb,
  getSearchText,
  resolveLocationPath,
  locationPathLabel,
  FlatLocationRef,
} from './location-path';

const mockTree: LocationTreeNode[] = [
  {
    id: '1',
    code: 'MAGASIN',
    label: 'Magasin Principal',
    type: 'STORE',
    active: true,
    displayOrder: 1,
    children: [
      {
        id: '2',
        code: 'MAGASIN_EPICERIE',
        label: 'Épicerie',
        type: 'CUSTOM',
        active: true,
        displayOrder: 1,
        children: [
          {
            id: '3',
            code: 'MAGASIN_EPICERIE_ETAGERE_A',
            label: 'Étagère A',
            type: 'CUSTOM',
            active: true,
            displayOrder: 1,
            children: [],
          },
        ],
      },
      {
        id: '4',
        code: 'MAGASIN_BOISSONS',
        label: 'Boissons',
        type: 'CUSTOM',
        active: true,
        displayOrder: 2,
        children: [
          {
            id: '5',
            code: 'MAGASIN_BOISSONS_ETAGERE_A',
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
  {
    id: '6',
    code: 'ENTREPOT',
    label: 'Entrepôt Central',
    type: 'WAREHOUSE',
    active: true,
    displayOrder: 2,
    children: [],
  },
];

describe('S16 — LocationPath Consistency & Domain Engine', () => {
  it('enforces MAX_LOCATION_DEPTH = 3 as a mirror of the backend domain contract', () => {
    expect(MAX_LOCATION_DEPTH).toBe(3);
  });

  describe('Taxonomy & Tier calculations', () => {
    it('maps human-readable tier labels', () => {
      expect(getLocationTierLabel(0)).toBe('Site');
      expect(getLocationTierLabel(1)).toBe('Zone');
      expect(getLocationTierLabel(2)).toBe('Emplacement');
    });

    it('calculates child creation capability', () => {
      expect(canHaveChildren(0)).toBeTrue(); // Site can have Zone
      expect(canHaveChildren(1)).toBeTrue(); // Zone can have Emplacement
      expect(canHaveChildren(2)).toBeFalse(); // Emplacement is a leaf (level 3/3)
    });

    it('computes remaining levels correctly', () => {
      expect(getDepthRemaining(0)).toBe(2);
      expect(getDepthRemaining(1)).toBe(1);
      expect(getDepthRemaining(2)).toBe(0);
      expect(getDepthRemainingLabel(2)).toContain('Niveau maximal atteint');
    });
  });

  describe('Icons derivation (pure UX, never domain persisted)', () => {
    it('returns contextual icons for roots based on type', () => {
      expect(getLocationIcon('STORE', 0)).toBe('🏪');
      expect(getLocationIcon('WAREHOUSE', 0)).toBe('🏭');
      expect(getLocationIcon('HOME', 0)).toBe('🏠');
      expect(getLocationIcon('VEHICLE', 0)).toBe('🚚');
    });

    it('returns folder icon for zones and pin icon for emplacements', () => {
      expect(getLocationIcon(undefined, 1)).toBe('📁');
      expect(getLocationIcon(undefined, 2)).toBe('📍');
    });

    it('maps domain locations to their supplied SVGs and preserves unrelated icons', () => {
      expect(locationTypeIcon('STORE')).toBe('assets/files/magasin.svg');
      expect(locationTypeIcon('HOME')).toBe('assets/files/domicile.svg');
      expect(locationTypeIcon('RESERVE')).toBe('assets/files/entrepot.svg');
      expect(locationTypeIcon('AISLE')).toBe('assets/files/rayon.svg');
      expect(locationTypeIcon(undefined, 'STORAGE_AREA')).toBe('assets/files/sous_zone.svg');
      expect(locationTypeIcon('VEHICLE')).toBe('assets/files/palette.svg');
      expect(locationNodeIcon('CUSTOM', undefined, 1)).toBe('assets/files/rayon.svg');
      expect(locationNodeIcon('CUSTOM', undefined, 2)).toBe('assets/files/sous_zone.svg');
      expect(locationNodeIcon('VEHICLE', undefined, 0)).toBe('assets/files/palette.svg');
    });
  });

  describe('Tree Path Resolution & Canonical Breadcrumbs (Anti-Ambiguity)', () => {
    it('resolves full ancestor path for deep nodes', () => {
      const path = resolveTreePath('MAGASIN_EPICERIE_ETAGERE_A', mockTree);
      expect(path.length).toBe(3);
      expect(path[0].code).toBe('MAGASIN');
      expect(path[1].code).toBe('MAGASIN_EPICERIE');
      expect(path[2].code).toBe('MAGASIN_EPICERIE_ETAGERE_A');
    });

    it('generates consistent breadcrumbs with icons', () => {
      const breadcrumb = treePathBreadcrumb('MAGASIN_EPICERIE_ETAGERE_A', mockTree);
      expect(breadcrumb).toBe('🏪 Magasin Principal  ›  📁 Épicerie  ›  📍 Étagère A');
    });

    it('differentiates identically-named leaves in different branches', () => {
      const epicerieA = treePathBreadcrumb('MAGASIN_EPICERIE_ETAGERE_A', mockTree);
      const boissonsA = treePathBreadcrumb('MAGASIN_BOISSONS_ETAGERE_A', mockTree);

      expect(epicerieA).toContain('Épicerie');
      expect(boissonsA).toContain('Boissons');
      expect(epicerieA).not.toBe(boissonsA);
    });
  });

  describe('Path-Aware Search Text Generation', () => {
    it('includes label, code and all ancestor labels in search text', () => {
      const path = resolveTreePath('MAGASIN_EPICERIE_ETAGERE_A', mockTree);
      const searchText = getSearchText(path[2], path);

      expect(searchText).toContain('étagère a');
      expect(searchText).toContain('magasin_epicerie_etagere_a');
      expect(searchText).toContain('épicerie');
      expect(searchText).toContain('magasin principal');
    });
  });

  describe('Flat list path resolution consistency', () => {
    const flatLocations: FlatLocationRef[] = [
      { code: 'MAGASIN', label: 'Magasin' },
      { code: 'MAGASIN_EPICERIE', parentCode: 'MAGASIN', label: 'Épicerie' },
      { code: 'MAGASIN_EPICERIE_ETAGERE_A', parentCode: 'MAGASIN_EPICERIE', label: 'Étagère A' },
    ];

    it('produces matching path label from flat list', () => {
      const label = locationPathLabel('MAGASIN_EPICERIE_ETAGERE_A', flatLocations);
      expect(label).toBe('Magasin / Épicerie / Étagère A');
    });
  });
});
