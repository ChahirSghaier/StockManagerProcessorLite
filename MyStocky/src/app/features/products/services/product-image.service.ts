import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, switchMap, tap } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { ProductSummary } from '../models/product.model';

export interface ProductImageMeta {
  id: string;
  produitId?: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  uploadedAt?: string;
}

@Injectable({ providedIn: 'root' })
export class ProductImageService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly cache = new Map<string, Observable<string | null>>();
  private readonly objectUrls = new Set<string>();
  readonly defaultAsset = 'assets/product/produit.svg';

  thumbnail$(product: ProductSummary | null | undefined, size = 260): Observable<string | null> {
    if (!product) {
      return of(null);
    }

    if (product.imageUrl && this.looksLikeDirectImageUrl(product.imageUrl)) {
      return of(product.imageUrl);
    }

    const imageId = this.firstImageId(product);
    if (!product.id || !imageId) {
      return of(null);
    }

    const key = `thumb:${product.id}:${imageId}:${size}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const url = this.api.url(
      `/produits/${encodeURIComponent(product.id)}/images/${encodeURIComponent(imageId)}/thumbnail?size=${size}`,
    );
    const request$ = this.http.get(url, { responseType: 'blob' }).pipe(
      map((blob) => this.createObjectUrl(blob)),
      catchError(() => of(null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.cache.set(key, request$);
    return request$;
  }

  thumbnailById$(productId: string, imageId: string, size = 260): Observable<string | null> {
    if (!productId.trim() || !imageId.trim()) {
      return of(null);
    }

    const key = `thumb:${productId}:${imageId}:${size}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const url = this.api.url(
      `/produits/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}/thumbnail?size=${size}`,
    );
    const request$ = this.http.get(url, { responseType: 'blob' }).pipe(
      map((blob) => this.createObjectUrl(blob)),
      catchError(() => of(null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.cache.set(key, request$);
    return request$;
  }

  originalImage$(productId: string, imageId: string): Observable<Blob> {
    const url = this.api.url(
      `/produits/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`,
    );
    return this.http.get(url, { responseType: 'blob' });
  }

  thumbnailByProductId$(productId: string | null | undefined, size = 260): Observable<string | null> {
    const normalizedProductId = productId?.trim();
    if (!normalizedProductId) {
      return of(null);
    }

    const key = `thumb:first:${normalizedProductId}:${size}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const request$ = this.list(normalizedProductId).pipe(
      switchMap((images) => (images[0]?.id ? this.thumbnailById$(normalizedProductId, images[0].id, size) : of(null))),
      catchError(() => of(null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.cache.set(key, request$);
    return request$;
  }

  list(productId: string): Observable<ProductImageMeta[]> {
    if (!productId.trim()) {
      return of([]);
    }
    return this.http
      .get<ProductImageMeta[]>(this.api.url(`/produits/${encodeURIComponent(productId)}/images`))
      .pipe(catchError(() => of([])));
  }

  upload(productId: string, files: FileList | File[]): Observable<ProductImageMeta[]> {
    const normalizedFiles = Array.from(files);
    if (!productId.trim() || !normalizedFiles.length) {
      return of([]);
    }
    const body = new FormData();
    normalizedFiles.forEach((file) => body.append('files', file));
    return this.http
      .post<unknown>(this.api.url(`/produits/${encodeURIComponent(productId)}/images`), body, { observe: 'response' })
      .pipe(
        map((response) => {
          if (response.status === 202 || !Array.isArray(response.body) || response.body.length !== normalizedFiles.length) {
            throw new Error('The image upload was not confirmed by the product API');
          }
          return response.body as ProductImageMeta[];
        }),
        tap(() => this.clearCache()),
      );
  }

  delete(productId: string, imageId: string): Observable<void> {
    return this.http
      .delete<void>(this.api.url(`/produits/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`))
      .pipe(tap(() => this.clearCache()));
  }

  getById(productId: string, imageId: string): Observable<ProductImageMeta | null> {
    if (!productId.trim() || !imageId.trim()) return of(null);
    return this.http
      .get<ProductImageMeta>(this.api.url(`/produits/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`))
      .pipe(catchError(() => of(null)));
  }

  hasImage(product: ProductSummary | null | undefined): boolean {
    return Boolean(product?.imageUrl || product?.imageIds?.length);
  }

  clearCache(): void {
    this.cache.clear();
    for (const objectUrl of this.objectUrls) URL.revokeObjectURL(objectUrl);
    this.objectUrls.clear();
  }

  private createObjectUrl(blob: Blob): string {
    const objectUrl = URL.createObjectURL(blob);
    this.objectUrls.add(objectUrl);
    return objectUrl;
  }

  private firstImageId(product: ProductSummary): string | undefined {
    return product.imageIds?.[0] ?? (product.imageUrl && !this.looksLikeDirectImageUrl(product.imageUrl) ? product.imageUrl : undefined);
  }

  private looksLikeDirectImageUrl(value: string): boolean {
    return value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:') || value.startsWith('blob:');
  }
}
