import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, finalize, of, tap } from 'rxjs';
import { ProductSummary } from '../models/product.model';
import { ProductImageMeta, ProductImageService } from '../services/product-image.service';

@Component({
  selector: 'app-product-image-manager',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <section class="image-manager smp-card">
      <div class="head">
        <div>
          <span class="smp-pill">{{ 'products.image_manager.eyebrow' | translate }}</span>
          <h3>{{ 'products.image_manager.title' | translate }}</h3>
          <p>{{ product?.id ? ('products.image_manager.desc_with_id' | translate) : ('products.image_manager.desc_without_id' | translate) }}</p>
        </div>
        <button class="smp-action-secondary" type="button" *ngIf="canEdit" (click)="fileInput.click()" [disabled]="loading()">
          {{ 'products.image_manager.add_photo' | translate }}
        </button>
      </div>

      <input #fileInput class="file-input" type="file" accept="image/webp,image/png,image/jpeg" multiple (change)="onFilesSelected($event)" />

      <div class="preview" [class.empty]="!primaryImage() && !pendingFiles().length">
        <ng-container *ngIf="primaryImage() as image; else fallbackVisual">
          <img class="preview-image" *ngIf="!images().length; else openPreview" [src]="image" [alt]="'products.image_manager.alt_primary' | translate" />
          <ng-template #openPreview>
            <button class="preview-trigger" type="button" (click)="openFullscreen()" [attr.aria-label]="'products.image_manager.open_fullscreen' | translate">
              <img class="preview-image" [src]="image" [alt]="'products.image_manager.alt_primary' | translate" />
            </button>
          </ng-template>
        </ng-container>
        <ng-template #fallbackVisual>
          <img class="default-product-asset" [src]="defaultProductAsset" alt="" aria-hidden="true" />
          <span *ngIf="selectedImageLoading()">{{ 'products.image_manager.msg_loading_image' | translate }}</span>
          <span *ngIf="!selectedImageLoading() && selectedImageUnavailable()">{{ 'products.image_manager.msg_image_unavailable' | translate }}</span>
          <span *ngIf="!selectedImageLoading() && !selectedImageUnavailable()">{{ pendingFiles().length ? ('products.image_manager.pending_count' | translate:{count: pendingFiles().length}) : ('products.image_manager.no_photo' | translate) }}</span>
        </ng-template>
      </div>

      <div class="gallery-controls" *ngIf="images().length" [attr.aria-label]="'products.image_manager.gallery' | translate">
        <button type="button" class="gallery-nav" (click)="previousImage()" [disabled]="selectedImageIndex() === 0 || loading()" [attr.aria-label]="'products.image_manager.previous_image' | translate">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <span class="gallery-position" aria-live="polite">{{ 'products.image_manager.position' | translate:{current: selectedImageIndex() + 1, total: images().length} }}</span>
        <button type="button" class="gallery-nav" (click)="nextImage()" [disabled]="selectedImageIndex() >= images().length - 1 || loading()" [attr.aria-label]="'products.image_manager.next_image' | translate">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </div>

      <div class="pending" *ngIf="pendingFiles().length">
        <span *ngFor="let file of pendingFiles(); trackBy: trackByIndex">{{ file.name }}</span>
      </div>
      <button class="smp-action-secondary" type="button" *ngIf="canEdit && product?.id && pendingFiles().length" (click)="retryUpload()" [disabled]="loading()">
        {{ 'products.image_manager.retry_upload' | translate }}
      </button>

      <div class="image-list" *ngIf="images().length" role="list" [attr.aria-label]="'products.image_manager.gallery' | translate">
        <article *ngFor="let image of images(); let i = index; trackBy: trackByImage" [class.selected]="i === selectedImageIndex()" role="listitem">
          <button class="thumbnail-select" type="button" (click)="selectImage(i)" [disabled]="loading()" [attr.aria-pressed]="i === selectedImageIndex()" [attr.aria-label]="'products.image_manager.select_image' | translate:{current: i + 1, total: images().length, name: image.fileName || ('products.image_manager.alt_image' | translate)}">
            <img *ngIf="thumbnail(image) | async as src; else imageFallback" [src]="src" [alt]="image.fileName || ('products.image_manager.alt_image' | translate)" loading="lazy" />
            <ng-template #imageFallback><img class="image-fallback" [src]="defaultProductAsset" alt="" aria-hidden="true" /></ng-template>
            <span class="thumb-copy">
              <strong>{{ image.fileName || ('products.image_manager.alt_image' | translate) }}</strong>
              <small>{{ sizeLabel(image.sizeBytes) }} - {{ image.uploadedAt | date: 'short' }}</small>
            </span>
          </button>
          <button class="image-delete" type="button" *ngIf="canEdit" (click)="deleteImage(image)" [disabled]="loading()" [attr.aria-label]="'products.image_manager.delete_named' | translate:{name: image.fileName || ('products.image_manager.alt_image' | translate)}">{{ 'products.image_manager.delete' | translate }}</button>
        </article>
      </div>

      <div class="fullscreen-overlay" *ngIf="fullscreenOpen()" role="dialog" aria-modal="true" [attr.aria-label]="product?.designation || ('products.image_manager.title' | translate)" tabindex="-1" (click)="closeFullscreen()">
        <button type="button" class="fullscreen-close" (click)="closeFullscreen()" [attr.aria-label]="'products.image_manager.close_fullscreen' | translate">×</button>
        <button type="button" class="fullscreen-nav previous" (click)="$event.stopPropagation(); previousImage()" [disabled]="selectedImageIndex() === 0" [attr.aria-label]="'products.image_manager.previous_image' | translate">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <div class="fullscreen-content" (click)="$event.stopPropagation()">
          <img *ngIf="fullscreenUrl() as fullImage; else fullscreenFallback" [src]="fullImage" [alt]="'products.image_manager.alt_primary' | translate" />
          <ng-template #fullscreenFallback>
            <img [src]="defaultProductAsset" alt="" aria-hidden="true" />
            <span *ngIf="fullscreenLoading()">{{ 'products.image_manager.msg_loading_image' | translate }}</span>
            <span *ngIf="fullscreenError()" role="alert">{{ 'products.image_manager.msg_image_unavailable' | translate }}</span>
          </ng-template>
          <span class="fullscreen-position" aria-live="polite">{{ 'products.image_manager.position' | translate:{current: selectedImageIndex() + 1, total: images().length} }}</span>
        </div>
        <button type="button" class="fullscreen-nav next" (click)="$event.stopPropagation(); nextImage()" [disabled]="selectedImageIndex() >= images().length - 1" [attr.aria-label]="'products.image_manager.next_image' | translate">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </div>

      <p class="message" [class.error]="messageTone() === 'error'" *ngIf="message()" [attr.role]="messageTone() === 'error' ? 'alert' : 'status'">{{ message() }}</p>
    </section>
  `,
  styles: [
    `
      .image-manager{padding:18px;display:grid;gap:14px}.head{display:flex;justify-content:space-between;gap:14px;align-items:start}.head h3{margin:8px 0 4px;font-size:1.22rem;letter-spacing:-.04em}.head p{margin:0;color:var(--smp-muted);line-height:1.45}.file-input{display:none}.preview{min-height:220px;height:clamp(220px,38vw,440px);border:1px solid var(--smp-border);border-radius:22px;background:var(--smp-surface-soft);display:grid;place-items:center;overflow:hidden;text-align:center;padding:12px}.preview-image{width:100%;height:100%;max-height:440px;object-fit:contain}.preview-trigger{width:100%;height:100%;min-width:0;min-height:0;display:grid;place-items:center;border:0;padding:0;background:transparent;cursor:zoom-in}.default-product-asset{width:72px;height:72px;object-fit:contain}.image-fallback{width:52px;height:52px;border-radius:14px;object-fit:contain;background:var(--smp-surface);display:block}.preview.empty{border-style:dashed}.preview span{display:block;color:var(--smp-muted);font-weight:850;margin-top:6px}.gallery-controls{display:flex;align-items:center;justify-content:center;gap:18px}.gallery-position{min-width:5ch;text-align:center;color:var(--smp-muted);font-weight:900;font-variant-numeric:tabular-nums}.gallery-nav,.fullscreen-nav,.fullscreen-close{display:grid;place-items:center;border:1px solid var(--smp-border);border-radius:50%;background:var(--smp-surface);color:var(--smp-text);width:40px;height:40px;cursor:pointer}.gallery-nav svg,.fullscreen-nav svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.gallery-nav:focus-visible,.fullscreen-nav:focus-visible,.fullscreen-close:focus-visible,.thumbnail-select:focus-visible,.preview-trigger:focus-visible{outline:3px solid var(--smp-primary);outline-offset:2px}.image-list{display:flex;gap:10px;overflow-x:auto;padding:3px 2px 8px;scroll-snap-type:x mandatory}.image-list article{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:stretch;min-width:190px;max-width:260px;border:1px solid var(--smp-border);border-radius:16px;background:var(--smp-surface-soft);padding:7px;scroll-snap-align:start}.image-list article.selected{border-color:var(--smp-primary);box-shadow:0 0 0 2px var(--smp-primary-soft)}.thumbnail-select{display:flex;gap:9px;align-items:center;min-width:0;border:0;border-radius:12px;padding:3px;background:transparent;color:var(--smp-text);text-align:start;cursor:pointer}.thumbnail-select img{width:58px;height:58px;flex:0 0 58px;border-radius:10px;object-fit:contain;background:var(--smp-surface);display:block}.thumb-copy{min-width:0;display:grid;gap:4px}.thumb-copy strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.82rem}.thumb-copy small{color:var(--smp-muted);font-size:.7rem;line-height:1.25}.image-delete{align-self:start;border:1px solid var(--smp-border);background:var(--smp-surface);color:var(--smp-danger);border-radius:10px;padding:7px 9px;font-size:.75rem;font-weight:850;cursor:pointer}.pending{display:flex;flex-wrap:wrap;gap:7px}.pending span{border:1px solid var(--smp-border);border-radius:999px;background:var(--smp-primary-soft);color:var(--smp-primary);padding:6px 9px;font-size:var(--smp-text-sm);font-weight:900}.message{margin:0;color:var(--smp-success);font-weight:900}.message.error{color:var(--smp-danger)}button:disabled{opacity:.55;cursor:not-allowed}.fullscreen-overlay{position:fixed;inset:0;z-index:1400;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:clamp(10px,3vw,32px);padding:clamp(16px,4vw,48px);background:rgba(8,12,22,.94);color:#fff}.fullscreen-content{display:grid;justify-items:center;gap:14px;min-width:0;max-height:90vh}.fullscreen-content img{max-width:min(100%,1400px);max-height:82vh;object-fit:contain;border-radius:8px}.fullscreen-content span{color:#fff;font-weight:800}.fullscreen-close{position:absolute;inset-block-start:18px;inset-inline-end:18px;width:44px;height:44px;font-size:1.8rem}.fullscreen-nav{width:48px;height:48px;background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.4);color:#fff}.fullscreen-nav:disabled{opacity:.35;cursor:not-allowed}.fullscreen-close{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.4);color:#fff}.fullscreen-overlay svg{width:24px;height:24px}.fullscreen-overlay .previous{grid-column:1}.fullscreen-content{grid-column:2;grid-row:1}.fullscreen-overlay .next{grid-column:3;grid-row:1}:host-context([dir='rtl']) .gallery-nav svg,:host-context([dir='rtl']) .fullscreen-nav svg{transform:rotate(180deg)}@media(max-width:760px){.image-manager{padding:14px}.head{align-items:center}.preview{height:clamp(210px,62vw,340px)}.image-list article{min-width:175px;grid-template-columns:minmax(0,1fr) auto}.thumbnail-select img{width:48px;height:48px;flex-basis:48px}.fullscreen-overlay{grid-template-columns:40px minmax(0,1fr) 40px;gap:8px;padding:60px 12px 18px}.fullscreen-nav{width:38px;height:38px}.fullscreen-content img{max-height:75vh}}
    `,
  ],
})
export class ProductImageManagerComponent implements OnChanges, OnDestroy {
  private static readonly MAX_FILES_PER_REQUEST = 6;
  private static readonly MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
  private static readonly ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

  private readonly translate = inject(TranslateService);
  private readonly imagesService = inject(ProductImageService);
  readonly defaultProductAsset = this.imagesService.defaultAsset;
  private readonly destroyRef = inject(DestroyRef);

  readonly trackByIndex = (i: number) => i;
  readonly trackByImage = (_index: number, image: ProductImageMeta) => image.id;

  @Input() product: ProductSummary | null = null;
  @Input() canEdit = false;
  @Output() imagesChanged = new EventEmitter<ProductImageMeta[]>();

  readonly images = signal<ProductImageMeta[]>([]);
  readonly pendingFiles = signal<File[]>([]);
  readonly loading = signal(false);
  readonly message = signal<string | null>(null);
  readonly messageTone = signal<'success' | 'error'>('success');
  readonly primaryImage = signal<string | null>(null);
  readonly selectedImageIndex = signal(0);
  readonly selectedImageLoading = signal(false);
  readonly selectedImageUnavailable = signal(false);
  readonly fullscreenOpen = signal(false);
  readonly fullscreenUrl = signal<string | null>(null);
  readonly fullscreenLoading = signal(false);
  readonly fullscreenError = signal(false);
  private activeImageId: string | null = null;
  private thumbnailRequestId = 0;
  private fullscreenRequestId = 0;
  private fullscreenObjectUrl: string | null = null;
  private pendingPreviewUrl: string | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['product']) {
      const previousId = changes['product'].previousValue?.id;
      const currentId = changes['product'].currentValue?.id;
      if (previousId !== currentId) {
        this.activeImageId = null;
        this.selectedImageIndex.set(0);
      }
      this.loadImages();
    }
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const files = Array.from(input?.files ?? []);
    if (input) input.value = '';
    if (!files.length) {
      return;
    }

    if (this.pendingFiles().length + files.length > ProductImageManagerComponent.MAX_FILES_PER_REQUEST) {
      this.setMessage(this.translate.instant('products.image_manager.msg_too_many_files'), 'error');
      return;
    }
    if (files.some((file) => !ProductImageManagerComponent.ALLOWED_TYPES.has(file.type.toLowerCase()))) {
      this.setMessage(this.translate.instant('products.image_manager.msg_invalid_format'), 'error');
      return;
    }
    if (files.some((file) => file.size > ProductImageManagerComponent.MAX_FILE_SIZE_BYTES)) {
      this.setMessage(this.translate.instant('products.image_manager.msg_file_too_large'), 'error');
      return;
    }

    this.setPendingFiles([...this.pendingFiles(), ...files]);
    this.setMessage(this.translate.instant('products.image_manager.msg_pending'));

    if (this.product?.id) {
      this.uploadPending(this.product.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
  }

  uploadPending(productId: string): Observable<ProductImageMeta[]> {
    const files = this.pendingFiles();
    if (!files.length || !productId.trim()) {
      return of([]);
    }
    return this.uploadFiles(productId, files).pipe(
      tap((uploaded) => {
        if (uploaded.length === files.length) this.clearPendingFiles();
      }),
    );
  }

  retryUpload(): void {
    const productId = this.product?.id;
    if (!productId || this.loading() || !this.pendingFiles().length) return;
    this.uploadPending(productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  hasPendingFiles(): boolean {
    return this.pendingFiles().length > 0;
  }

  discardPendingFiles(): void {
    this.clearPendingFiles();
    this.message.set(null);
  }

  thumbnail(image: ProductImageMeta): Observable<string | null> {
    const productId = this.product?.id || image.produitId || '';
    return this.imagesService.thumbnailById$(productId, image.id, 96);
  }

  selectImage(index: number): void {
    const images = this.images();
    if (!images.length) return;
    const boundedIndex = Math.max(0, Math.min(index, images.length - 1));
    if (boundedIndex === this.selectedImageIndex() && this.activeImageId === images[boundedIndex].id) return;
    this.selectedImageIndex.set(boundedIndex);
    this.loadSelectedImage(images[boundedIndex]);
  }

  previousImage(): void {
    if (this.selectedImageIndex() > 0) this.selectImage(this.selectedImageIndex() - 1);
  }

  nextImage(): void {
    if (this.selectedImageIndex() < this.images().length - 1) this.selectImage(this.selectedImageIndex() + 1);
  }

  openFullscreen(): void {
    const image = this.images()[this.selectedImageIndex()];
    const productId = this.product?.id || image?.produitId;
    if (!image || !productId) return;
    this.fullscreenOpen.set(true);
    this.loadFullscreenImage(productId, image.id);
  }

  closeFullscreen(): void {
    this.fullscreenRequestId++;
    this.fullscreenOpen.set(false);
    this.fullscreenLoading.set(false);
    this.fullscreenError.set(false);
    this.fullscreenUrl.set(null);
    this.revokeFullscreenObjectUrl();
  }

  @HostListener('document:keydown', ['$event'])
  onFullscreenKeydown(event: KeyboardEvent): void {
    if (!this.fullscreenOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeFullscreen();
      return;
    }
    const rtl = document.documentElement.dir === 'rtl';
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      rtl ? this.nextImage() : this.previousImage();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      rtl ? this.previousImage() : this.nextImage();
    }
  }

  deleteImage(image: ProductImageMeta): void {
    const productId = this.product?.id || image.produitId || '';
    if (!productId || !image.id) {
      return;
    }
    this.loading.set(true);
    this.imagesService
      .delete(productId, image.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.setMessage(this.translate.instant('products.image_manager.msg_delete_error'), 'error');
          return of(undefined);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe(() => this.loadImages());
  }

  initials(): string {
    const name = this.product?.designation || this.translate.instant('products.image_manager.photo_fallback');
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part: string) => part[0]?.toUpperCase())
      .join('');
  }

  sizeLabel(size?: number): string {
    const value = Number(size ?? 0);
    if (value <= 0) {
      return this.translate.instant('products.image_manager.size_unknown');
    }
    if (value < 1024 * 1024) {
      return `${Math.round(value / 1024)} KB`;
    }
    return `${(value / 1024 / 1024).toFixed(1)} MB`;
  }

  private loadImages(): void {
    const productId = this.product?.id;
    const previousImageId = this.activeImageId;
    const previousIndex = this.selectedImageIndex();
    this.thumbnailRequestId++;
    this.primaryImage.set(null);
    this.selectedImageLoading.set(false);
    this.selectedImageUnavailable.set(false);
    this.closeFullscreen();
    if (!productId) {
      this.images.set([]);
      this.activeImageId = null;
      this.selectedImageIndex.set(0);
      return;
    }
    this.loading.set(true);
    this.imagesService
      .list(productId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.setMessage(this.translate.instant('products.image_manager.msg_load_error'), 'error');
          return of([]);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((images) => {
        this.images.set(images);
        this.imagesChanged.emit(images);
        const preservedIndex = previousImageId ? images.findIndex((image) => image.id === previousImageId) : -1;
        const nextIndex = preservedIndex >= 0
          ? preservedIndex
          : images.length ? Math.max(0, Math.min(previousIndex, images.length - 1)) : 0;
        this.selectedImageIndex.set(nextIndex);
        const selected = images[nextIndex];
        if (selected) this.loadSelectedImage(selected);
        else this.activeImageId = null;
      });
  }

  private loadSelectedImage(image: ProductImageMeta): void {
    const productId = this.product?.id || image.produitId || '';
    if (!productId) return;
    this.activeImageId = image.id;
    this.selectedImageLoading.set(true);
    this.selectedImageUnavailable.set(false);
    this.primaryImage.set(null);
    const requestId = ++this.thumbnailRequestId;
    this.imagesService.thumbnailById$(productId, image.id, 520)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((src) => {
        if (requestId !== this.thumbnailRequestId || this.activeImageId !== image.id) return;
        this.primaryImage.set(src);
        this.selectedImageUnavailable.set(!src);
        this.selectedImageLoading.set(false);
      });
    if (this.fullscreenOpen()) this.loadFullscreenImage(productId, image.id);
  }

  private loadFullscreenImage(productId: string, imageId: string): void {
    const requestId = ++this.fullscreenRequestId;
    this.fullscreenLoading.set(true);
    this.fullscreenError.set(false);
    this.fullscreenUrl.set(null);
    this.revokeFullscreenObjectUrl();
    this.imagesService.originalImage$(productId, imageId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          if (requestId !== this.fullscreenRequestId || !this.fullscreenOpen()) return;
          this.fullscreenObjectUrl = URL.createObjectURL(blob);
          this.fullscreenUrl.set(this.fullscreenObjectUrl);
          this.fullscreenLoading.set(false);
        },
        error: () => {
          if (requestId !== this.fullscreenRequestId) return;
          this.fullscreenError.set(true);
          this.fullscreenLoading.set(false);
        },
      });
  }

  private uploadFiles(productId: string, files: File[]): Observable<ProductImageMeta[]> {
    this.loading.set(true);
    this.message.set(null);
    return this.imagesService.upload(productId, files).pipe(
      tap((images) => {
        if (!images.length) return;
        this.setMessage(this.translate.instant('products.image_manager.msg_sync_success'));
        this.images.set(images);
        this.loadImages();
      }),
      catchError(() => {
        this.setMessage(this.translate.instant('products.image_manager.msg_upload_error'), 'error');
        return of([]);
      }),
      finalize(() => this.loading.set(false)),
    );
  }

  private setMessage(message: string, tone: 'success' | 'error' = 'success'): void {
    this.messageTone.set(tone);
    this.message.set(message);
  }

  private setPendingFiles(files: File[]): void {
    this.pendingFiles.set(files);
    this.thumbnailRequestId++;
    this.activeImageId = null;
    this.selectedImageLoading.set(false);
    this.selectedImageUnavailable.set(false);
    if (this.pendingPreviewUrl) URL.revokeObjectURL(this.pendingPreviewUrl);
    const first = files[0];
    this.pendingPreviewUrl = first ? URL.createObjectURL(first) : null;
    this.primaryImage.set(this.pendingPreviewUrl);
  }

  private clearPendingFiles(): void {
    this.pendingFiles.set([]);
    if (this.pendingPreviewUrl) URL.revokeObjectURL(this.pendingPreviewUrl);
    this.pendingPreviewUrl = null;
    this.primaryImage.set(null);
  }

  private revokeFullscreenObjectUrl(): void {
    if (!this.fullscreenObjectUrl) return;
    URL.revokeObjectURL(this.fullscreenObjectUrl);
    this.fullscreenObjectUrl = null;
  }

  ngOnDestroy(): void {
    if (this.pendingPreviewUrl) URL.revokeObjectURL(this.pendingPreviewUrl);
    this.revokeFullscreenObjectUrl();
  }
}
