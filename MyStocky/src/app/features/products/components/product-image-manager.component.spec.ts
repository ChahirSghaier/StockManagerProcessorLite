import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { ProductSummary } from '../models/product.model';
import { ProductImageMeta, ProductImageService } from '../services/product-image.service';
import { ProductImageManagerComponent } from './product-image-manager.component';

describe('ProductImageManagerComponent gallery', () => {
  let fixture: ComponentFixture<ProductImageManagerComponent>;
  let component: ProductImageManagerComponent;
  let imageService: jasmine.SpyObj<ProductImageService>;
  let listResponse: ProductImageMeta[];

  const image = (id: string): ProductImageMeta => ({
    id,
    produitId: 'product-1',
    fileName: `${id}.jpg`,
    contentType: 'image/jpeg',
    sizeBytes: 1024,
    uploadedAt: '2026-11-01T10:00:00',
  });

  beforeEach(() => {
    listResponse = [];
    imageService = jasmine.createSpyObj<ProductImageService>(
      'ProductImageService',
      ['list', 'thumbnailById$', 'originalImage$', 'delete', 'upload', 'setPrimary', 'reorder', 'replace'],
      { defaultAsset: 'assets/product/produit.svg' },
    );
    imageService.list.and.callFake(() => of([...listResponse]));
    imageService.thumbnailById$.and.callFake((_productId, imageId, size = 260) => of(`blob:${imageId}:${size}`));
    imageService.originalImage$.and.callFake((_productId, imageId) => of(new Blob([imageId], { type: 'image/jpeg' })));
    imageService.delete.and.returnValue(of(void 0));
    imageService.upload.and.returnValue(of([]));
    imageService.setPrimary.and.returnValue(of([]));
    imageService.reorder.and.returnValue(of([]));
    imageService.replace.and.returnValue(of(image('image-1')));

    const changes = new Subject<unknown>();
    const translate = {
      currentLang: 'fr',
      get: (key: string, params?: Record<string, unknown>) => of(resolveTranslation(key, params)),
      instant: (key: string, params?: Record<string, unknown>) => resolveTranslation(key, params),
      onTranslationChange: changes,
      onLangChange: changes,
      onFallbackLangChange: changes,
      getCurrentLang: () => 'fr',
      getFallbackLang: () => 'en',
    };

    TestBed.configureTestingModule({
      imports: [ProductImageManagerComponent],
      providers: [
        { provide: ProductImageService, useValue: imageService },
        { provide: TranslateService, useValue: translate as unknown as TranslateService },
      ],
    });
    fixture = TestBed.createComponent(ProductImageManagerComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  it('shows the default product asset when there are no images', () => {
    loadProduct([]);

    const fallback = fixture.nativeElement.querySelector('.default-product-asset') as HTMLImageElement;
    expect(fallback.getAttribute('src')).toBe('assets/product/produit.svg');
    expect(fixture.nativeElement.querySelector('.gallery-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('.image-list')).toBeNull();
  });

  it('shows one photo with a 1 / 1 position and disabled navigation', () => {
    loadProduct([image('image-1')]);

    expect(component.images().length).toBe(1);
    expect(component.selectedImageIndex()).toBe(0);
    expect(fixture.nativeElement.querySelector('.gallery-position').textContent.trim()).toBe('1 / 1');
    expect((fixture.nativeElement.querySelector('.gallery-nav') as HTMLButtonElement).disabled).toBeTrue();
    expect(fixture.nativeElement.querySelectorAll('.thumbnail-select').length).toBe(1);
  });

  it('selects intermediate and last photos and stops at both ends', () => {
    loadProduct([image('image-1'), image('image-2'), image('image-3')]);
    const thumbnails = fixture.nativeElement.querySelectorAll('.thumbnail-select') as NodeListOf<HTMLButtonElement>;

    thumbnails[1].click();
    fixture.detectChanges();
    expect(component.selectedImageIndex()).toBe(1);
    expect(fixture.nativeElement.querySelector('.gallery-position').textContent.trim()).toBe('2 / 3');
    expect((fixture.nativeElement.querySelector('.preview-image') as HTMLImageElement).getAttribute('src')).toBe('blob:image-2:520');

    component.previousImage();
    component.nextImage();
    component.nextImage();
    fixture.detectChanges();
    expect(component.selectedImageIndex()).toBe(2);
    expect(fixture.nativeElement.querySelector('.gallery-position').textContent.trim()).toBe('3 / 3');
    const controls = fixture.nativeElement.querySelectorAll('.gallery-nav') as NodeListOf<HTMLButtonElement>;
    expect(controls[0].disabled).toBeFalse();
    expect(controls[1].disabled).toBeTrue();
    component.nextImage();
    expect(component.selectedImageIndex()).toBe(2);
  });

  it('keeps the nearest remaining photo selected after deleting the current one', () => {
    const original = [image('image-1'), image('image-2'), image('image-3')];
    listResponse = original;
    imageService.list.and.returnValues(of(original), of([original[0], original[2]]));
    fixture.componentRef.setInput('product', { id: 'product-1', designation: 'Test product' } as ProductSummary);
    fixture.detectChanges();
    component.selectImage(1);

    component.deleteImage(original[1]);
    fixture.detectChanges();

    expect(component.images().map((item) => item.id)).toEqual(['image-1', 'image-3']);
    expect(component.selectedImageIndex()).toBe(1);
    expect((fixture.nativeElement.querySelector('.preview-image') as HTMLImageElement).getAttribute('src')).toBe('blob:image-3:520');
  });

  it('opens the selected original photo and closes the enlarged view with Escape', () => {
    loadProduct([image('image-1'), image('image-2')]);
    component.selectImage(1);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:full-image-2');
    const revoke = spyOn(URL, 'revokeObjectURL');

    component.openFullscreen();
    fixture.detectChanges();

    expect(imageService.originalImage$).toHaveBeenCalledWith('product-1', 'image-2');
    expect(fixture.nativeElement.querySelector('.fullscreen-overlay')).not.toBeNull();
    expect((fixture.nativeElement.querySelector('.fullscreen-content img') as HTMLImageElement).getAttribute('src')).toBe('blob:full-image-2');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.fullscreen-overlay')).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:full-image-2');
  });

  it('loads the newly selected original while the enlarged view is open', () => {
    loadProduct([image('image-1'), image('image-2')]);
    const urls: string[] = [];
    spyOn(URL, 'createObjectURL').and.callFake(() => {
      const url = `blob:full-image-${urls.length + 1}`;
      urls.push(url);
      return url;
    });
    const revoke = spyOn(URL, 'revokeObjectURL');

    component.openFullscreen();
    fixture.detectChanges();
    component.nextImage();
    fixture.detectChanges();

    expect(imageService.originalImage$).toHaveBeenCalledWith('product-1', 'image-1');
    expect(imageService.originalImage$).toHaveBeenCalledWith('product-1', 'image-2');
    expect((fixture.nativeElement.querySelector('.fullscreen-content img') as HTMLImageElement).getAttribute('src')).toBe('blob:full-image-2');
    expect(revoke).toHaveBeenCalledWith('blob:full-image-1');
  });

  it('shows the product fallback when loading the selected original fails', () => {
    loadProduct([image('image-1')]);
    imageService.originalImage$.and.returnValue(throwError(() => new Error('offline')));
    component.openFullscreen();
    fixture.detectChanges();

    const fallback = fixture.nativeElement.querySelector('.fullscreen-content img') as HTMLImageElement;
    expect(fallback.getAttribute('src')).toBe('assets/product/produit.svg');
    expect(component.fullscreenError()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.fullscreen-content [role="alert"]').textContent).toContain('Cette photo est indisponible. La photo par défaut est affichée.');
  });

  it('falls back to the supplied asset when the selected photo is unavailable', () => {
    listResponse = [image('image-1')];
    imageService.thumbnailById$.and.returnValue(of(null));
    fixture.componentRef.setInput('product', { id: 'product-1', designation: 'Test product' } as ProductSummary);
    fixture.detectChanges();

    expect(component.selectedImageUnavailable()).toBeTrue();
    expect((fixture.nativeElement.querySelector('.default-product-asset') as HTMLImageElement).getAttribute('src')).toBe('assets/product/produit.svg');
    expect(fixture.nativeElement.textContent).toContain('Cette photo est indisponible. La photo par défaut est affichée.');
  });

  function loadProduct(images: ProductImageMeta[]): void {
    listResponse = images;
    fixture.componentRef.setInput('product', { id: 'product-1', designation: 'Test product' } as ProductSummary);
    fixture.detectChanges();
  }
});

function resolveTranslation(key: string, params?: Record<string, unknown>): string {
  const messages: Record<string, string> = {
    'products.image_manager.position': '{{current}} / {{total}}',
    'products.image_manager.msg_image_unavailable': 'Cette photo est indisponible. La photo par défaut est affichée.',
  };
  return Object.entries(params ?? {}).reduce(
    (message, [name, value]) => message.replaceAll(`{{${name}}}`, String(value)),
    messages[key] ?? key,
  );
}
