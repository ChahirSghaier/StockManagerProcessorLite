import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, switchMap, tap } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { ProductImageMeta } from '../models/product-image.model';
import { ProductSummary } from '../models/product.model';

export type { ProductImageMeta } from '../models/product-image.model';

@Injectable({ providedIn: 'root' })
export class ProductImageService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly cache = new Map<string, Observable<string | null>>();
  private readonly objectUrlsByKey = new Map<string, string>();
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

    return this.thumbnailById$(product.id, imageId, size);
  }

  thumbnailById$(productId: string, imageId: string, size = 260): Observable<string | null> {
    const pid = productId.trim();
    const iid = imageId.trim();
    if (!pid || !iid) {
      return of(null);
    }

    const key = `thumb:${pid}:${iid}:${size}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const url = this.api.url(
      `/produits/${encodeURIComponent(pid)}/images/${encodeURIComponent(iid)}/thumbnail?size=${size}`,
    );
    const request$ = this.http.get(url, { responseType: 'blob' }).pipe(
      map((blob) => this.createObjectUrl(key, blob)),
      catchError(() => {
        this.cache.delete(key);
        return of(null);
      }),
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
      switchMap((images) => {
        const primary = images.find((img) => img.isPrimary) ?? images[0];
        return primary?.id ? this.thumbnailById$(normalizedProductId, primary.id, size) : of(null);
      }),
      catchError(() => {
        this.cache.delete(key);
        return of(null);
      }),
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
        tap(() => this.invalidateProduct(productId)),
      );
  }

  setPrimary(productId: string, imageId: string): Observable<ProductImageMeta[]> {
    return this.http
      .put<ProductImageMeta[]>(
        this.api.url(`/produits/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}/primary`),
        {},
      )
      .pipe(tap(() => this.invalidateProductPrimaryCache(productId)));
  }

  reorder(productId: string, imageIds: string[]): Observable<ProductImageMeta[]> {
    return this.http
      .put<ProductImageMeta[]>(
        this.api.url(`/produits/${encodeURIComponent(productId)}/images/order`),
        { imageIds },
      )
      .pipe(tap(() => this.invalidateProductPrimaryCache(productId)));
  }

  replace(productId: string, imageId: string, file: File): Observable<ProductImageMeta> {
    const body = new FormData();
    body.append('files', file);
    return this.http
      .put<ProductImageMeta>(
        this.api.url(`/produits/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}/replace`),
        body,
      )
      .pipe(tap(() => this.invalidateProductImage(productId, imageId)));
  }

  delete(productId: string, imageId: string): Observable<void> {
    return this.http
      .delete<void>(this.api.url(`/produits/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`))
      .pipe(tap(() => this.invalidateProductImage(productId, imageId)));
  }

  getById(productId: string, imageId: string): Observable<ProductImageMeta | null> {
    if (!productId.trim() || !imageId.trim()) return of(null);
    return this.http
      .get<ProductImageMeta>(this.api.url(`/produits/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}?meta=1`))
      .pipe(catchError(() => of(null)));
  }

  hasImage(product: ProductSummary | null | undefined): boolean {
    return Boolean(product?.imageUrl || product?.imageIds?.length);
  }

  invalidateProduct(productId: string): void {
    const pid = productId.trim();
    this.invalidateProductPrimaryCache(pid);
    for (const key of Array.from(this.cache.keys())) {
      if (key.startsWith(`thumb:${pid}:`)) {
        this.cache.delete(key);
        this.revokeKeyUrl(key);
      }
    }
  }

  invalidateProductImage(productId: string, imageId: string): void {
    const pid = productId.trim();
    const iid = imageId.trim();
    this.invalidateProductPrimaryCache(pid);
    const prefix = `thumb:${pid}:${iid}:`;
    for (const key of Array.from(this.cache.keys())) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
        this.revokeKeyUrl(key);
      }
    }
  }

  private invalidateProductPrimaryCache(productId: string): void {
    const pid = productId.trim();
    const prefix = `thumb:first:${pid}:`;
    for (const key of Array.from(this.cache.keys())) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  clearCache(): void {
    this.cache.clear();
    for (const objectUrl of this.objectUrlsByKey.values()) {
      URL.revokeObjectURL(objectUrl);
    }
    this.objectUrlsByKey.clear();
  }

  private createObjectUrl(key: string, blob: Blob): string {
    this.revokeKeyUrl(key);
    const objectUrl = URL.createObjectURL(blob);
    this.objectUrlsByKey.set(key, objectUrl);
    return objectUrl;
  }

  private revokeKeyUrl(key: string): void {
    const existing = this.objectUrlsByKey.get(key);
    if (existing) {
      URL.revokeObjectURL(existing);
      this.objectUrlsByKey.delete(key);
    }
  }

  private firstImageId(product: ProductSummary): string | undefined {
    return product.imageIds?.[0] ?? (product.imageUrl && !this.looksLikeDirectImageUrl(product.imageUrl) ? product.imageUrl : undefined);
  }

  private looksLikeDirectImageUrl(value: string): boolean {
    return value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:') || value.startsWith('blob:');
  }
}
