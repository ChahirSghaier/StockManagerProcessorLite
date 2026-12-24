import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AppComponent } from './app.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { TranslateService } from '@ngx-translate/core';
import { BackendHealthService } from './core/services/backend-health.service';
import { DefaultLocationService } from './core/services/default-location.service';
import { LocationStore } from './features/stock/stores/location.store';

describe('AppComponent', () => {
  beforeEach(async () => {
    const translateSpy = jasmine.createSpyObj('TranslateService', ['instant', 'get', 'use', 'setDefaultLang', 'stream'], {
      currentLang: 'fr',
      defaultLang: 'fr',
    });
    translateSpy.use.and.returnValue(of(''));
    translateSpy.get.and.returnValue(of(''));
    translateSpy.stream.and.returnValue(of(''));

    const backendHealthSpy = jasmine.createSpyObj('BackendHealthService', ['updatePhase', 'checkCurrent', 'check']);


    await TestBed.configureTestingModule({
          imports: [AppComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        provideRouter([]),
        { provide: TranslateService, useValue: translateSpy },
        { provide: BackendHealthService, useValue: backendHealthSpy },
      ],
    })
    // Avoid rendering the full splash screen and its translation pipe in unit tests
    .overrideComponent(AppComponent, { set: { template: '<router-outlet></router-outlet>' } })
    .compileComponents();
  });

  it('should create the app shell', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('bootstraps default location and loads active locations when backend is READY', (done) => {
    // Provide a BackendHealthService that immediately reports READY
    const backendHealthReady = jasmine.createSpyObj('BackendHealthService', ['updatePhase', 'checkCurrent', 'check']);
    backendHealthReady.checkCurrent.and.returnValue(of({ state: 'READY' }));

    // Local spies for translate and machine fingerprint to avoid referencing beforeEach locals
    const translateSpyLocal = jasmine.createSpyObj('TranslateService', ['instant', 'get', 'use', 'setDefaultLang', 'stream'], {
      currentLang: 'fr',
      defaultLang: 'fr',
    });
    translateSpyLocal.use.and.returnValue(of(''));
    translateSpyLocal.get.and.returnValue(of(''));
    translateSpyLocal.stream.and.returnValue(of(''));


    // Spy DefaultLocationService and LocationStore to observe bootstrap behavior
    const defaultLocationSpy = jasmine.createSpyObj('DefaultLocationService', [], { location: null });
    const locationStoreSpy = jasmine.createSpyObj('LocationStore', ['loadActive']);

    TestBed.resetTestingModule();

    TestBed.configureTestingModule({
          imports: [AppComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        provideRouter([]),
        { provide: TranslateService, useValue: translateSpyLocal },
        { provide: BackendHealthService, useValue: backendHealthReady },
        { provide: DefaultLocationService, useValue: defaultLocationSpy },
        { provide: LocationStore, useValue: locationStoreSpy },
      ],
    })
    .overrideComponent(AppComponent, { set: { template: '<router-outlet></router-outlet>' } })
    .compileComponents().then(() => {
      const fixture = TestBed.createComponent(AppComponent);
      // trigger lifecycle hooks and subscriptions
      fixture.detectChanges();
      fixture.whenStable().then(() => {
        // subscription to checkCurrent should have fired and triggered markBackendReady(true)
        // which in turn should have attempted to instantiate DefaultLocationService and call LocationStore.loadActive()
        expect(locationStoreSpy.loadActive).toHaveBeenCalled();
        done();
      });
    });
  });
});
