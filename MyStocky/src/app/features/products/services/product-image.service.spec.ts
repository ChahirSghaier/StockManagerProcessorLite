import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { ProductImageService } from './product-image.service';

describe('ProductImageService catalogue thumbnails', () => {
  let service: ProductImageService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ProductImageService,
        { provide: ApiUrlService, useValue: { url: (path: string) => path } },
      ],
    });
    service = TestBed.inject(ProductImageService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads a product thumbnail through the image endpoint as a Blob', (done) => {
    spyOn(URL, 'createObjectURL').and.returnValue('blob:catalog-thumbnail');
    const product = { id: 'product/1', imageIds: ['image/2'] } as any;

    service.thumbnail$(product).subscribe((thumbnail) => {
      expect(thumbnail).toBe('blob:catalog-thumbnail');
      expect(URL.createObjectURL).toHaveBeenCalled();
      done();
    });

    const request = http.expectOne('/produits/product%2F1/images/image%2F2/thumbnail?size=260');
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['thumbnail'], { type: 'image/jpeg' }));
  });

  it('returns the fallback signal when the image endpoint is unavailable', (done) => {
    const product = { id: 'product-1', imageIds: ['image-1'] } as any;
    service.thumbnail$(product).subscribe((thumbnail) => {
      expect(thumbnail).toBeNull();
      done();
    });
    http.expectOne('/produits/product-1/images/image-1/thumbnail?size=260').error(
      new ProgressEvent('error'),
      { status: 503, statusText: 'Service Unavailable' },
    );
  });
});
