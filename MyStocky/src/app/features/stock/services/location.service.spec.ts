import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { LocationService } from '@services/location.service';
import { ApiUrlService } from '@core/services/api-url.service';
import { AuthSessionService } from '@core/services/auth-session.service';
import { CreateLocationCommand, LocationKind } from '@models/location.model';
import { signal } from '@angular/core';

describe('LocationService', () => {
  let service: LocationService;
  let httpMock: HttpTestingController;
  let api: ApiUrlService;

  function configure(role: 'ADMIN' | 'AGENT' | null = 'ADMIN') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        LocationService,
        { provide: AuthSessionService, useValue: { role: signal(role) } },
      ],
    });
    service = TestBed.inject(LocationService);
    httpMock = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ApiUrlService);
  }

  afterEach(() => httpMock.verify());

  it('getTree calls GET /admin/stock/locations/tree for ADMIN', () => {
    configure('ADMIN');
    service.getTree().subscribe();
    const req = httpMock.expectOne(api.url('/admin/stock/locations/tree'));
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('getTree calls GET /agent/stock/locations/tree for AGENT (E4 : séparation stricte, pas de fallback)', () => {
    configure('AGENT');
    service.getTree().subscribe();
    const req = httpMock.expectOne(api.url('/agent/stock/locations/tree'));
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('getPolicy calls GET /admin/stock/locations/policy', () => {
    configure('ADMIN');
    service.getPolicy().subscribe();
    const req = httpMock.expectOne(api.url('/admin/stock/locations/policy'));
    expect(req.request.method).toBe('GET');
    req.flush({ creatableKinds: ['DEPARTMENT'], kindRules: [] });
  });

  it('create calls POST /admin/stock/locations', () => {
    configure('ADMIN');
    const body: CreateLocationCommand = { label: 'Loc 1', kind: LocationKind.DEPARTMENT, parentCode: 'MAGASIN' };
    service.create(body).subscribe();
    const req = httpMock.expectOne(api.url('/admin/stock/locations'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({} as any);
  });

  it('update calls PATCH /admin/stock/locations/{code}', () => {
    configure('ADMIN');
    service.update('L-01', { label: 'Updated' }).subscribe();
    const req = httpMock.expectOne(api.url('/admin/stock/locations/L-01'));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ label: 'Updated' });
    req.flush(null);
  });

  it('archive calls DELETE /admin/stock/locations/{code}', () => {
    configure('ADMIN');
    service.archive('L-01').subscribe();
    const req = httpMock.expectOne(api.url('/admin/stock/locations/L-01'));
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
