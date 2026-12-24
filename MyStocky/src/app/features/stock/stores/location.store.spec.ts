import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { LocationStore } from '@stores/location.store';
import { LocationService } from '@services/location.service';
import { CreateLocationCommand, LocationKind } from '@models/location.model';

describe('LocationStore', () => {
  let store: LocationStore;
  let service: jasmine.SpyObj<LocationService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<LocationService>(
      'LocationService',
      ['getTree', 'listActive', 'getPolicy', 'create', 'update', 'archive'],
    );
    TestBed.configureTestingModule({
      providers: [LocationStore, { provide: LocationService, useValue: service }, provideHttpClient()],
    });
    store = TestBed.inject(LocationStore);
  });

  it('loadTree sets tree signal', () => {
    const mock = [{ id: '1', code: 'L-01', label: 'Loc 1', type: 'STORE', active: true, displayOrder: 0, children: [] }];
    service.getTree.and.returnValue(of(mock));
    store.loadTree();
    expect(store.tree()).toEqual(mock);
    expect(store.loading()).toBeFalse();
  });

  it('create reloads tree and activeLocations', (done) => {
    service.create.and.returnValue(of({ code: 'L-02', label: '', totalQuantity: 0, quantitySummary: '', productCount: 0, active: true, movementCount: 0, configured: false, displayOrder: 0, childrenCount: 0 }));
    service.getTree.and.returnValue(of([]));
    service.listActive.and.returnValue(of([]));
    const command: CreateLocationCommand = { label: 'Loc 2', kind: LocationKind.DEPARTMENT, parentCode: 'MAGASIN' };
    store.create(command).subscribe(() => {
      expect(service.create).toHaveBeenCalledWith(command);
      expect(service.getTree).toHaveBeenCalled();
      expect(service.listActive).toHaveBeenCalled();
      done();
    });
  });
});
