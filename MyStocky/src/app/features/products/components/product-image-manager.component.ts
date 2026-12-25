import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, finalize, of, tap } from 'rxjs';
import { ProductSummary } from '../models/product.model';
import { ProductImageMeta, ProductImageService } from '../services/product-image.service';

interface PendingFilePreview {
  file: File;
  url: string;
}

@Component({
  selector: 'app-product-image-manager',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <section class="image-manager smp-card">
      <div class="head">
        <div class="head-copy">
          <span class="eyebrow">{{ 'products.image_manager.eyebrow' | translate }}</span>
          <h3>{{ 'products.image_manager.title' | translate }}</h3>
          <p>{{ product?.id ? ('products.image_manager.desc_with_id' | translate) : ('products.image_manager.desc_without_id' | translate) }}</p>
        </div>
        <button class="smp-action-secondary" type="button" *ngIf="canEdit" (click)="fileInput.click()" [disabled]="loading()">
          {{ 'products.image_manager.add_photo' | translate }}
        </button>
      </div>

      <input #fileInput class="file-input" type="file" accept="image/webp,image/png,image/jpeg" multiple (change)="onFilesSelected($event)" />
      <input #replaceInput class="file-input" type="file" accept="image/webp,image/png,image/jpeg" (change)="onReplaceFileSelected($event)" />

      <div class="preview" [class.empty]="!primaryImage() && !pendingPreviews().length">
        <span class="preview-primary-tag" *ngIf="isSelectedPrimary() && primaryImage()">
          {{ 'products.image_manager.primary_badge' | translate }}
        </span>
        <ng-container *ngIf="primaryImage() as image; else fallbackVisual">
          <img class="preview-image" *ngIf="!images().length; else openPreview" [src]="image" [alt]="'products.image_manager.alt_primary' | translate" />
          <ng-template #openPreview>
            <button class="preview-trigger" type="button" (click)="openFullscreen()" [attr.aria-label]="'products.image_manager.open_fullscreen' | translate">
              <img class="preview-image" [src]="image" [alt]="'products.image_manager.alt_primary' | translate" />
            </button>
          </ng-template>
        </ng-container>
        <ng-template #fallbackVisual>
          <div class="fallback-wrap">
            <img class="default-product-asset" [src]="defaultProductAsset" alt="" aria-hidden="true" />
            <span *ngIf="selectedImageLoading()">{{ 'products.image_manager.msg_loading_image' | translate }}</span>
            <span *ngIf="!selectedImageLoading() && selectedImageUnavailable()">{{ 'products.image_manager.msg_image_unavailable' | translate }}</span>
            <span *ngIf="!selectedImageLoading() && !selectedImageUnavailable()">
              {{ pendingPreviews().length ? ('products.image_manager.pending_count' | translate:{ count: pendingPreviews().length }) : ('products.image_manager.no_photo' | translate) }}
            </span>
          </div>
        </ng-template>
      </div>

      <div class="gallery-controls" *ngIf="images().length" [attr.aria-label]="'products.image_manager.gallery' | translate">
        <button type="button" class="gallery-nav" (click)="previousImage()" [disabled]="selectedImageIndex() === 0 || loading()" [attr.aria-label]="'products.image_manager.previous_image' | translate">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <span class="gallery-position" aria-live="polite">{{ 'products.image_manager.position' | translate:{ current: selectedImageIndex() + 1, total: images().length } }}</span>
        <button type="button" class="gallery-nav" (click)="nextImage()" [disabled]="selectedImageIndex() >= images().length - 1 || loading()" [attr.aria-label]="'products.image_manager.next_image' | translate">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </div>

      <!-- Pending file thumbnail previews before product save -->
      <div class="pending-section" *ngIf="pendingPreviews().length">
        <div class="pending-head">
          <span>{{ 'products.image_manager.pending_count' | translate:{ count: pendingPreviews().length } }}</span>
          <button class="smp-action-secondary btn-compact" type="button" *ngIf="canEdit && product?.id" (click)="retryUpload()" [disabled]="loading()">
            {{ 'products.image_manager.retry_upload' | translate }}
          </button>
        </div>
        <div class="pending-strip">
          <figure class="pending-card" *ngFor="let item of pendingPreviews(); let i = index; trackBy: trackByIndex">
            <img [src]="item.url" [alt]="item.file.name" />
            <figcaption [title]="item.file.name">{{ item.file.name }}</figcaption>
            <button
              *ngIf="canEdit"
              type="button"
              class="pending-remove"
              (click)="removePendingFile(i)"
              [attr.aria-label]="'products.image_manager.remove_pending' | translate"
            >×</button>
          </figure>
        </div>
      </div>

      <!-- Existing product images gallery + ADMIN management controls -->
      <div class="image-list" *ngIf="images().length" role="list" [attr.aria-label]="'products.image_manager.gallery' | translate">
        <article
          *ngFor="let image of images(); let i = index; trackBy: trackByImage"
          [class.selected]="i === selectedImageIndex()"
          [class.is-primary]="isPrimary(image, i)"
          role="listitem"
        >
          <div class="thumb-row">
            <button
              class="thumbnail-select"
              type="button"
              (click)="selectImage(i)"
              [disabled]="loading()"
              [attr.aria-pressed]="i === selectedImageIndex()"
              [attr.aria-label]="'products.image_manager.select_image' | translate:{ current: i + 1, total: images().length, name: image.fileName || ('products.image_manager.alt_image' | translate) }"
            >
              <img *ngIf="thumbnail(image) | async as src; else imageFallback" [src]="src" [alt]="image.fileName || ('products.image_manager.alt_image' | translate)" loading="lazy" />
              <ng-template #imageFallback>
                <img class="image-fallback" [src]="defaultProductAsset" alt="" aria-hidden="true" />
              </ng-template>
              <span class="thumb-copy">
                <strong class="thumb-name">{{ image.fileName || ('products.image_manager.alt_image' | translate) }}</strong>
                <small class="thumb-meta">
                  <span class="primary-label" *ngIf="isPrimary(image, i)">{{ 'products.image_manager.primary_badge' | translate }}</span>
                  <span>{{ sizeLabel(image.sizeBytes) }}</span>
                </small>
              </span>
            </button>
          </div>

          <div class="card-actions" *ngIf="canEdit">
            <button
              type="button"
              class="mini-btn"
              *ngIf="!isPrimary(image, i)"
              (click)="setPrimaryImage(image)"
              [disabled]="loading()"
              [title]="'products.image_manager.set_primary' | translate"
            >
              {{ 'products.image_manager.set_primary' | translate }}
            </button>

            <div class="move-group" *ngIf="images().length > 1">
              <button
                type="button"
                class="mini-icon-btn"
                (click)="moveImage(i, -1)"
                [disabled]="i === 0 || loading()"
                [attr.aria-label]="'products.image_manager.move_prev' | translate"
                [title]="'products.image_manager.move_prev' | translate"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
              </button>
              <button
                type="button"
                class="mini-icon-btn"
                (click)="moveImage(i, 1)"
                [disabled]="i >= images().length - 1 || loading()"
                [attr.aria-label]="'products.image_manager.move_next' | translate"
                [title]="'products.image_manager.move_next' | translate"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
              </button>
            </div>

            <button
              type="button"
              class="mini-btn"
              (click)="triggerReplace(image)"
              [disabled]="loading()"
              [title]="'products.image_manager.replace_image' | translate"
            >
              {{ 'products.image_manager.replace_image' | translate }}
            </button>

            <button
              type="button"
              class="mini-btn danger"
              (click)="deleteImage(image)"
              [disabled]="loading()"
              [attr.aria-label]="'products.image_manager.delete_named' | translate:{ name: image.fileName || ('products.image_manager.alt_image' | translate) }"
            >
              {{ 'products.image_manager.delete' | translate }}
            </button>
          </div>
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
          <span class="fullscreen-position" aria-live="polite">{{ 'products.image_manager.position' | translate:{ current: selectedImageIndex() + 1, total: images().length } }}</span>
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
      .image-manager { padding: 16px; display: grid; gap: 12px; }
      .head { display: flex; justify-content: space-between; gap: 12px; align-items: start; flex-wrap: wrap; }
      .head-copy { display: grid; gap: 3px; }
      .eyebrow { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--smp-muted); }
      .head h3 { margin: 0; font-size: 1.05rem; font-weight: 700; letter-spacing: -0.02em; }
      .head p { margin: 0; color: var(--smp-muted); font-size: 0.82rem; line-height: 1.4; }
      .file-input { display: none; }

      .preview { position: relative; min-height: 200px; height: clamp(200px, 32vw, 380px); border: 1px solid var(--smp-border); border-radius: 12px; background: var(--smp-surface-soft); display: grid; place-items: center; overflow: hidden; text-align: center; padding: 10px; }
      .preview.empty { border-style: dashed; }
      .preview-primary-tag { position: absolute; inset-block-start: 10px; inset-inline-start: 10px; z-index: 2; padding: 2px 8px; border-radius: 5px; background: var(--smp-primary); color: #fff; font-size: 0.68rem; font-weight: 700; }
      .preview-image { width: 100%; height: 100%; max-height: 360px; object-fit: contain; }
      .preview-trigger { width: 100%; height: 100%; min-width: 0; min-height: 0; display: grid; place-items: center; border: 0; padding: 0; background: transparent; cursor: zoom-in; }
      .fallback-wrap { display: grid; justify-items: center; gap: 8px; color: var(--smp-muted); font-size: 0.84rem; font-weight: 600; }
      .default-product-asset { width: 64px; height: 64px; object-fit: contain; opacity: 0.75; }
      .image-fallback { width: 50px; height: 50px; border-radius: 8px; object-fit: contain; background: var(--smp-surface); display: block; }

      .gallery-controls { display: flex; align-items: center; justify-content: center; gap: 16px; }
      .gallery-position { min-width: 5ch; text-align: center; color: var(--smp-muted); font-size: 0.82rem; font-weight: 700; font-variant-numeric: tabular-nums; }
      .gallery-nav, .fullscreen-nav, .fullscreen-close { display: grid; place-items: center; border: 1px solid var(--smp-border); border-radius: 50%; background: var(--smp-surface); color: var(--smp-text); width: 34px; height: 34px; cursor: pointer; }
      .gallery-nav svg, .fullscreen-nav svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      .gallery-nav:focus-visible, .fullscreen-nav:focus-visible, .fullscreen-close:focus-visible, .thumbnail-select:focus-visible, .preview-trigger:focus-visible, .mini-btn:focus-visible, .mini-icon-btn:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }

      .pending-section { display: grid; gap: 8px; padding: 10px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface-soft); }
      .pending-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.78rem; font-weight: 600; color: var(--smp-text-secondary); }
      .btn-compact { height: 28px; padding-inline: 10px; font-size: 0.76rem; }
      .pending-strip { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; }
      .pending-card { position: relative; margin: 0; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface); padding: 4px; display: grid; gap: 4px; }
      .pending-card img { width: 100%; height: 68px; object-fit: contain; border-radius: 5px; background: var(--smp-surface-soft); }
      .pending-card figcaption { font-size: 0.68rem; color: var(--smp-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .pending-remove { position: absolute; inset-block-start: 2px; inset-inline-end: 2px; width: 20px; height: 20px; border: 1px solid var(--smp-border); border-radius: 50%; background: var(--smp-surface); color: var(--smp-danger); font-size: 0.85rem; line-height: 1; padding: 0; cursor: pointer; display: grid; place-items: center; }

      .image-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
      .image-list article { display: grid; gap: 6px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface-soft); padding: 7px; min-width: 0; }
      .image-list article.is-primary { border-color: color-mix(in srgb, var(--smp-primary) 55%, var(--smp-border)); }
      .image-list article.selected { border-color: var(--smp-primary); box-shadow: 0 0 0 2px var(--smp-primary-soft); }
      .thumb-row { min-width: 0; }
      .thumbnail-select { width: 100%; display: flex; gap: 8px; align-items: center; min-width: 0; border: 0; border-radius: 8px; padding: 2px; background: transparent; color: var(--smp-text); text-align: start; cursor: pointer; }
      .thumbnail-select img { width: 52px; height: 52px; flex: 0 0 52px; border-radius: 6px; object-fit: contain; background: var(--smp-surface); border: 1px solid var(--smp-border-soft); display: block; }
      .thumb-copy { min-width: 0; display: grid; gap: 3px; }
      .thumb-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.78rem; font-weight: 600; }
      .thumb-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--smp-muted); font-size: 0.68rem; }
      .primary-label { color: var(--smp-primary); font-weight: 700; }

      .card-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding-top: 5px; border-top: 1px solid var(--smp-border-soft); }
      .mini-btn { height: 24px; padding-inline: 7px; border: 1px solid var(--smp-border); border-radius: 5px; background: var(--smp-surface); color: var(--smp-text-secondary); font: inherit; font-size: 0.68rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
      .mini-btn:hover:not(:disabled) { border-color: var(--smp-border-strong); color: var(--smp-text); }
      .mini-btn.danger { color: var(--smp-danger); margin-inline-start: auto; }
      .mini-btn.danger:hover:not(:disabled) { background: var(--smp-danger-soft); border-color: color-mix(in srgb, var(--smp-danger) 40%, transparent); }
      .move-group { display: inline-flex; gap: 2px; }
      .mini-icon-btn { width: 24px; height: 24px; display: grid; place-items: center; border: 1px solid var(--smp-border); border-radius: 5px; background: var(--smp-surface); color: var(--smp-text-secondary); cursor: pointer; padding: 0; }
      .mini-icon-btn svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }

      .message { margin: 0; font-size: 0.8rem; color: var(--smp-success); font-weight: 700; }
      .message.error { color: var(--smp-danger); }
      button:disabled { opacity: 0.45; cursor: not-allowed; }

      .fullscreen-overlay { position: fixed; inset: 0; z-index: 1400; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: clamp(10px, 3vw, 32px); padding: clamp(16px, 4vw, 48px); background: rgba(8, 12, 22, 0.94); color: #fff; }
      .fullscreen-content { display: grid; justify-items: center; gap: 14px; min-width: 0; max-height: 90vh; grid-column: 2; grid-row: 1; }
      .fullscreen-content img { max-width: min(100%, 1400px); max-height: 82vh; object-fit: contain; border-radius: 8px; }
      .fullscreen-content span { color: #fff; font-weight: 700; }
      .fullscreen-close { position: absolute; inset-block-start: 18px; inset-inline-end: 18px; width: 42px; height: 42px; font-size: 1.6rem; background: rgba(255, 255, 255, 0.12); border-color: rgba(255, 255, 255, 0.35); color: #fff; }
      .fullscreen-nav { width: 44px; height: 44px; background: rgba(255, 255, 255, 0.12); border-color: rgba(255, 255, 255, 0.35); color: #fff; }
      .fullscreen-overlay .previous { grid-column: 1; }
      .fullscreen-overlay .next { grid-column: 3; grid-row: 1; }

      :host-context([dir='rtl']) .gallery-nav svg,
      :host-context([dir='rtl']) .fullscreen-nav svg,
      :host-context([dir='rtl']) .mini-icon-btn svg { transform: rotate(180deg); }

      @media (max-width: 760px) {
        .image-manager { padding: 12px; }
        .preview { height: clamp(190px, 58vw, 300px); }
        .image-list { grid-template-columns: 1fr; }
        .fullscreen-overlay { grid-template-columns: 38px minmax(0, 1fr) 38px; gap: 8px; padding: 56px 10px 16px; }
        .fullscreen-nav { width: 36px; height: 36px; }
        .fullscreen-content img { max-height: 75vh; }
      }
    `,
  ],
})
export class ProductImageManagerComponent implements OnChanges, OnDestroy {
  private static readonly MAX_FILES_PER_REQUEST = 12;
  private static readonly MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
  private static readonly ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

  private readonly translate = inject(TranslateService);
  private readonly imagesService = inject(ProductImageService);
  private readonly destroyRef = inject(DestroyRef);
  readonly defaultProductAsset = this.imagesService.defaultAsset;

  @ViewChild('replaceInput') private readonly replaceInput?: ElementRef<HTMLInputElement>;

  readonly trackByIndex = (i: number) => i;
  readonly trackByImage = (_index: number, image: ProductImageMeta) => image.id;

  @Input() product: ProductSummary | null = null;
  @Input() canEdit = false;
  @Output() imagesChanged = new EventEmitter<ProductImageMeta[]>();

  readonly images = signal<ProductImageMeta[]>([]);
  readonly pendingFiles = signal<File[]>([]);
  readonly pendingPreviews = signal<PendingFilePreview[]>([]);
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
  private replaceTargetImage: ProductImageMeta | null = null;
  private thumbnailRequestId = 0;
  private fullscreenRequestId = 0;
  private fullscreenObjectUrl: string | null = null;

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

  isPrimary(image: ProductImageMeta, index: number): boolean {
    if (typeof image.isPrimary === 'boolean') return image.isPrimary;
    return index === 0;
  }

  isSelectedPrimary(): boolean {
    const imgs = this.images();
    const idx = this.selectedImageIndex();
    const current = imgs[idx];
    return current ? this.isPrimary(current, idx) : false;
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const files = Array.from(input?.files ?? []);
    if (input) input.value = '';
    if (!files.length) return;

    if (this.images().length + this.pendingFiles().length + files.length > ProductImageManagerComponent.MAX_FILES_PER_REQUEST) {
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

  removePendingFile(index: number): void {
    const current = this.pendingFiles();
    if (index < 0 || index >= current.length) return;
    const next = current.filter((_, i) => i !== index);
    this.setPendingFiles(next);
    if (!next.length) {
      this.message.set(null);
      if (this.images().length) {
        const selected = this.images()[this.selectedImageIndex()];
        if (selected) this.loadSelectedImage(selected);
      }
    }
  }

  uploadPending(productId: string): Observable<ProductImageMeta[]> {
    const files = this.pendingFiles();
    if (!files.length || !productId.trim()) return of([]);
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

  setPrimaryImage(image: ProductImageMeta): void {
    const productId = this.product?.id || image.produitId || '';
    if (!productId || !image.id || this.loading()) return;
    this.loading.set(true);
    this.imagesService
      .setPrimary(productId, image.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.setMessage(this.translate.instant('products.image_manager.msg_order_error'), 'error');
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((updated) => {
        if (!updated) return;
        this.applyUpdatedList(updated, image.id);
        this.setMessage(this.translate.instant('products.image_manager.msg_primary_updated'));
      });
  }

  moveImage(index: number, delta: -1 | 1): void {
    const productId = this.product?.id;
    const current = this.images();
    const targetIdx = index + delta;
    if (!productId || targetIdx < 0 || targetIdx >= current.length || this.loading()) return;

    const reordered = [...current];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    const orderedIds = reordered.map((item) => item.id);

    this.loading.set(true);
    this.imagesService
      .reorder(productId, orderedIds)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.setMessage(this.translate.instant('products.image_manager.msg_order_error'), 'error');
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((updated) => {
        if (!updated) return;
        this.applyUpdatedList(updated, moved.id);
        this.setMessage(this.translate.instant('products.image_manager.msg_order_updated'));
      });
  }

  triggerReplace(image: ProductImageMeta): void {
    if (!this.canEdit || this.loading()) return;
    this.replaceTargetImage = image;
    this.replaceInput?.nativeElement.click();
  }

  onReplaceFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0] ?? null;
    if (input) input.value = '';
    const target = this.replaceTargetImage;
    this.replaceTargetImage = null;
    const productId = this.product?.id || target?.produitId || '';
    if (!file || !target || !productId) return;

    if (!ProductImageManagerComponent.ALLOWED_TYPES.has(file.type.toLowerCase())) {
      this.setMessage(this.translate.instant('products.image_manager.msg_invalid_format'), 'error');
      return;
    }
    if (file.size > ProductImageManagerComponent.MAX_FILE_SIZE_BYTES) {
      this.setMessage(this.translate.instant('products.image_manager.msg_file_too_large'), 'error');
      return;
    }

    this.loading.set(true);
    this.imagesService
      .replace(productId, target.id, file)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.setMessage(this.translate.instant('products.image_manager.msg_replace_error'), 'error');
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((replaced) => {
        if (!replaced) return;
        this.activeImageId = replaced.id;
        this.setMessage(this.translate.instant('products.image_manager.msg_replace_success'));
        this.loadImages();
      });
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
    if (!productId || !image.id) return;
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

  sizeLabel(size?: number): string {
    const value = Number(size ?? 0);
    if (value <= 0) return this.translate.instant('products.image_manager.size_unknown');
    if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
    return `${(value / 1024 / 1024).toFixed(1)} MB`;
  }

  private applyUpdatedList(updated: ProductImageMeta[], focusImageId?: string): void {
    this.images.set(updated);
    this.imagesChanged.emit(updated);
    const nextIdx = focusImageId
      ? Math.max(0, updated.findIndex((item) => item.id === focusImageId))
      : Math.max(0, Math.min(this.selectedImageIndex(), updated.length - 1));
    this.selectedImageIndex.set(nextIdx);
    const selected = updated[nextIdx];
    if (selected) this.loadSelectedImage(selected);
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
    this.revokePendingPreviews();
    this.pendingFiles.set(files);
    const previews = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    this.pendingPreviews.set(previews);
    this.thumbnailRequestId++;
    this.activeImageId = null;
    this.selectedImageLoading.set(false);
    this.selectedImageUnavailable.set(false);
    this.primaryImage.set(previews[0]?.url ?? null);
  }

  private clearPendingFiles(): void {
    this.revokePendingPreviews();
    this.pendingFiles.set([]);
    this.pendingPreviews.set([]);
    this.primaryImage.set(null);
  }

  private revokePendingPreviews(): void {
    for (const item of this.pendingPreviews()) {
      URL.revokeObjectURL(item.url);
    }
  }

  private revokeFullscreenObjectUrl(): void {
    if (!this.fullscreenObjectUrl) return;
    URL.revokeObjectURL(this.fullscreenObjectUrl);
    this.fullscreenObjectUrl = null;
  }

  ngOnDestroy(): void {
    this.revokePendingPreviews();
    this.revokeFullscreenObjectUrl();
  }
}
