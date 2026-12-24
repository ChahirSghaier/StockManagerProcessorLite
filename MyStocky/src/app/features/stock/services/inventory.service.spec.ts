import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { InventoryService } from '@services/inventory.service';
import { ApiUrlService } from '@core/services/api-url.service';

describe('InventoryService', () => {
  let service: InventoryService;
  let httpMock: HttpTestingController;
  let api: ApiUrlService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), InventoryService],
    });
    service = TestBed.inject(InventoryService);
    httpMock = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ApiUrlService);
  });

  afterEach(() => httpMock.verify());

  it('getInventory calls GET /admin/stock/inventory/{id}', () => {
    service.getInventory('loc-1').subscribe();
    const req = httpMock.expectOne(api.url('/admin/stock/inventory/loc-1'));
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('adjust calls POST /admin/stock/inventory/adjust', () => {
    const body = { locationId: 'loc-1', items: [{ productId: 'p1', countedQuantity: 5 }] };
    service.adjust(body).subscribe();
    const req = httpMock.expectOne(api.url('/admin/stock/inventory/adjust'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({} as any);
  });
});
