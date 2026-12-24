import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { signal } from '@angular/core';
import { LocationSelectorComponent } from './location-selector.component';
import { LocationStore } from '../../../features/stock/stores/location.store';
import { LocationTreeNode } from '../../../features/stock/models/location.model';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';

class FakeLoader implements TranslateLoader { getTranslation(_lang: string) { return of({}); } }

const locationTree: LocationTreeNode[] = [
  { id: '1', code: 'MAG', label: 'Magasin', type: 'STORE', active: true, displayOrder: 1, children: [] },
];

describe('LocationSelectorComponent additional states', () => {
  let fixture: ComponentFixture<LocationSelectorComponent>;

  it('shows loading placeholder when store.loading is true', fakeAsync(() => {
    const treeSignal = signal<LocationTreeNode[]>([]);
    const mock = {
      loadTree: jasmine.createSpy('loadTree'),
      get tree() { return treeSignal; },
      get loading() { return signal(true); },
      get error() { return signal(null); },
    } as unknown as LocationStore;

    TestBed.configureTestingModule({
      imports: [LocationSelectorComponent, TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } })],
      providers: [{ provide: LocationStore, useValue: mock }],
    }).compileComponents();

    fixture = TestBed.createComponent(LocationSelectorComponent);
    const comp = fixture.componentInstance;
    comp.showDropdown = true;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ls-loading')).toBeTruthy();
  }));

  it('shows empty when no locations available', fakeAsync(() => {
    const treeSignal = signal<LocationTreeNode[]>([]);
    const mock = {
      loadTree: jasmine.createSpy('loadTree'),
      get tree() { return treeSignal; },
      get loading() { return signal(false); },
      get error() { return signal(null); },
    } as unknown as LocationStore;

    TestBed.configureTestingModule({
      imports: [LocationSelectorComponent, TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } })],
      providers: [{ provide: LocationStore, useValue: mock }],
    }).compileComponents();

    fixture = TestBed.createComponent(LocationSelectorComponent);
    const comp = fixture.componentInstance;
    comp.showDropdown = true;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ls-empty')).toBeTruthy();
  }));

  it('shows error state when store.error is set', fakeAsync(() => {
    const treeSignal = signal<LocationTreeNode[]>([]);
    const mock = {
      loadTree: jasmine.createSpy('loadTree'),
      get tree() { return treeSignal; },
      get loading() { return signal(false); },
      get error() { return signal('Load failed'); },
    } as unknown as LocationStore;

    TestBed.configureTestingModule({
      imports: [LocationSelectorComponent, TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } })],
      providers: [{ provide: LocationStore, useValue: mock }],
    }).compileComponents();

    fixture = TestBed.createComponent(LocationSelectorComponent);
    const comp = fixture.componentInstance;
    comp.showDropdown = true;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ls-error')).toBeTruthy();
  }));

  it('does not auto-select any location by itself', () => {
    const treeSignal = signal<LocationTreeNode[]>(locationTree);
    const mock = {
      loadTree: jasmine.createSpy('loadTree'),
      get tree() { return treeSignal; },
      get loading() { return signal(false); },
      get error() { return signal(null); },
    } as unknown as LocationStore;

    TestBed.configureTestingModule({
      imports: [LocationSelectorComponent, TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } })],
      providers: [{ provide: LocationStore, useValue: mock }],
    }).compileComponents();

    fixture = TestBed.createComponent(LocationSelectorComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    expect(comp.selectedCode).toBeNull();
  });
});