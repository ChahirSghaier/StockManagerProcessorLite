import { LocationKind, LocationPolicy, LocationTreeNode } from '../../models/location.model';
import { LocationCreateModalComponent } from './location-create-modal.component';

const STORE: LocationTreeNode = {
  id: '1',
  code: 'MAGASIN',
  label: 'Magasin',
  type: 'STORE',
  kind: 'ROOT',
  active: true,
  displayOrder: 1,
  children: [],
};

const HOME: LocationTreeNode = {
  id: '2',
  code: 'DOMICILE',
  label: 'Domicile',
  type: 'HOME',
  kind: 'ROOT',
  active: true,
  displayOrder: 2,
  children: [],
};

const POLICY: LocationPolicy = {
  creatableKinds: ['DEPARTMENT', 'STORAGE_AREA'],
  kindRules: [
    { parentKind: 'ROOT', parentTypes: ['STORE'], childKinds: ['DEPARTMENT', 'STORAGE_AREA'] },
    { parentKind: 'DEPARTMENT', parentTypes: [], childKinds: ['STORAGE_AREA'] },
    { parentKind: 'STORAGE_AREA', parentTypes: [], childKinds: [] },
  ],
};

describe('LocationCreateModalComponent (UX-C)', () => {
  it('emits the quick-create command after selecting an allowed parent and type', () => {
    const component = new LocationCreateModalComponent();
    component.tree = [STORE];
    component.policy = POLICY;
    component.onParentSelected({ code: STORE.code, label: STORE.label });
    component.locationLabel.set('Réserve');
    const emit = spyOn(component.createLocation, 'emit');

    expect(component.childKindOptions()).toEqual([LocationKind.DEPARTMENT, LocationKind.STORAGE_AREA]);
    expect(component.isValid()).toBeTrue();
    component.submit();

    expect(emit).toHaveBeenCalledWith({
      label: 'Réserve',
      kind: LocationKind.DEPARTMENT,
      parentCode: STORE.code,
    });
  });

  it('blocks creation until the backend policy is available', () => {
    const component = new LocationCreateModalComponent();
    component.tree = [STORE];
    component.onParentSelected({ code: STORE.code, label: STORE.label });
    component.locationLabel.set('Réserve');
    const emit = spyOn(component.createLocation, 'emit');

    expect(component.childKindOptions()).toEqual([]);
    expect(component.isValid()).toBeFalse();
    component.submit();

    expect(emit).not.toHaveBeenCalled();
  });

  it('keeps system HOME roots out of the child-create policy', () => {
    const component = new LocationCreateModalComponent();
    component.tree = [HOME];
    component.policy = POLICY;
    component.onParentSelected({ code: HOME.code, label: HOME.label });
    component.locationLabel.set('Zone');

    expect(component.childKindOptions()).toEqual([]);
    expect(component.isValid()).toBeFalse();
  });

  it('auto-selects a sole type allowed by the backend policy', () => {
    const component = new LocationCreateModalComponent();
    component.tree = [{ ...STORE, children: [{
      id: '3', code: 'RAYON', label: 'Rayon', type: 'CUSTOM', kind: 'DEPARTMENT', active: true, displayOrder: 1, children: [],
    }] }];
    component.policy = POLICY;
    component.onParentSelected({ code: 'RAYON', label: 'Rayon' });

    expect(component.childKindOptions()).toEqual([LocationKind.STORAGE_AREA]);
    expect(component.selectedKind()).toBe(LocationKind.STORAGE_AREA);
  });
});
