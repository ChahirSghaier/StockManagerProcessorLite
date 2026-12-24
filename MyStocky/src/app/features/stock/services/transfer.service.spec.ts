import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TransferService } from '@services/transfer.service';
import { ApiUrlService } from '@core/services/api-url.service';
import { TransferRequest } from '@models/transfer.model';

describe('TransferService', () => {
  let service: TransferService;
  let httpMock: HttpTestingController;
  let api: ApiUrlService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), TransferService],
    });
    service = TestBed.inject(TransferService);
    httpMock = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ApiUrlService);
  });

  afterEach(() => httpMock.verify());

  it('transfer calls POST /admin/stock/transfers', () => {
    const body: TransferRequest = {
      fromLocationCode: 'loc-a',
      toLocationCode: 'loc-b',
      items: [{ productId: 'p1', quantity: 10 }],
    };
    service.transfer(body).subscribe();
    const req = httpMock.expectOne(api.url('/admin/stock/transfers'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({} as any);
  });
});
