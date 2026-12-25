import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { ProductImageService } from '../services/product-image.service';

@Component({
  selector: 'app-product-image-carousel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <!-- Static compact thumbnail mode (list rows, cart, payment, invoice detail) -->
    <div
      *ngIf="staticOnly; else carouselMode"
      class="thumb-box"
      [style.width.px]="thumbSize"
      [style.height.px]="thumbSize"
    >
      <img
        *ngIf="staticSrc() as src; else fallbackThumb"
        [src]="src"
        [alt]="alt"
        class="thumb-img"
        loading="lazy"
        (error)="onStaticError()"
      />
      <ng-template #fallbackThumb>
        <img
          [src]="defaultAsset"
          alt=""
          aria-hidden="true"
          class="thumb-fallback"
        />
      </ng-template>
    </div>

    <!-- Full catalog 6s auto-rotating carousel mode -->
    <ng-template #carouselMode>
      <div
        class="carousel-frame"
        [class.is-empty]="!hasSlides()"
        [class.reduced-motion]="reducedMotion()"
        [style.height.px]="height"
        tabindex="0"
        (mouseenter)="onPause()"
        (mouseleave)="onResume()"
        (focusin)="onPause()"
        (focusout)="onFocusOut($event)"
        (keydown)="onKeydown($event)"
        [attr.aria-roledescription]="canRotate() ? 'carousel' : null"
        [attr.aria-label]="alt"
      >
        <ng-container *ngIf="hasSlides(); else emptySlide">
          <div class="slide-stage">
            <img
              *ngFor="let slideId of effectiveImageIds(); let i = index; trackBy: trackById"
              class="slide-img"
              [class.is-active]="i === activeIndex()"
              [src]="slideUrl(slideId) || defaultAsset"
              [alt]="i === activeIndex() ? alt : ''"
              [attr.aria-hidden]="i !== activeIndex()"
              loading="lazy"
              (error)="onSlideError(slideId)"
            />
          </div>

          <ng-container *ngIf="canRotate()">
            <span class="counter-badge tabular" aria-live="off">
              {{ activeIndex() + 1 }} / {{ effectiveImageIds().length }}
            </span>

            <button
              type="button"
              class="nav-btn nav-prev"
              (click)="prev($event)"
              [attr.aria-label]="'products.image_manager.prev_slide' | translate"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>

            <button
              type="button"
              class="nav-btn nav-next"
              (click)="next($event)"
              [attr.aria-label]="'products.image_manager.next_slide' | translate"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>

            <div class="dots" role="tablist" [attr.aria-label]="'products.image_manager.gallery' | translate">
              <button
                *ngFor="let slideId of effectiveImageIds(); let i = index; trackBy: trackById"
                type="button"
                class="dot"
                [class.active]="i === activeIndex()"
                role="tab"
                [attr.aria-selected]="i === activeIndex()"
                [attr.aria-label]="'products.image_manager.select_image' | translate:{ current: i + 1, total: effectiveImageIds().length, name: alt }"
                (click)="goTo(i, $event)"
              ></button>
            </div>
          </ng-container>
        </ng-container>

        <ng-template #emptySlide>
          <img
            class="empty-asset"
            [src]="defaultAsset"
            alt=""
            aria-hidden="true"
          />
        </ng-template>
      </div>
    </ng-template>
  `,
  styles: [`
    :host {
      display: block;
      min-width: 0;
    }

    /* Compact static thumbnail */
    .thumb-box {
      position: relative;
      display: grid;
      place-items: center;
      border: 1px solid var(--smp-border-soft);
      border-radius: 7px;
      background: var(--smp-surface-soft);
      overflow: hidden;
      flex-shrink: 0;
    }
    .thumb-img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
      background: var(--smp-surface);
    }
    .thumb-fallback {
      width: 58%;
      height: 58%;
      object-fit: contain;
      opacity: 0.72;
    }

    /* Full catalog carousel */
    .carousel-frame {
      position: relative;
      width: 100%;
      border: 1px solid var(--smp-border-soft);
      border-radius: 8px;
      background: var(--smp-surface-soft);
      overflow: hidden;
      display: grid;
      place-items: center;
      outline: none;
    }
    .carousel-frame:focus-visible {
      box-shadow: 0 0 0 2px var(--smp-primary);
    }
    .slide-stage {
      position: relative;
      width: 100%;
      height: 100%;
      background: var(--smp-surface);
    }
    .slide-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
      padding: 6px;
      opacity: 0;
      transition: opacity 420ms ease;
      pointer-events: none;
      box-sizing: border-box;
    }
    .slide-img.is-active {
      opacity: 1;
      z-index: 1;
    }
    .reduced-motion .slide-img {
      transition: none;
    }

    .empty-asset {
      width: 44px;
      height: 44px;
      object-fit: contain;
      opacity: 0.68;
    }

    .counter-badge {
      position: absolute;
      inset-block-start: 6px;
      inset-inline-end: 6px;
      z-index: 3;
      padding: 1px 6px;
      border-radius: 5px;
      background: color-mix(in srgb, #0f172a 72%, transparent);
      color: #fff;
      font-size: 0.66rem;
      font-weight: 600;
      line-height: 1.45;
      pointer-events: none;
    }

    .nav-btn {
      position: absolute;
      inset-block-start: 50%;
      transform: translateY(-50%);
      z-index: 3;
      width: 24px;
      height: 24px;
      border: 1px solid color-mix(in srgb, var(--smp-border-strong) 80%, transparent);
      border-radius: 50%;
      background: color-mix(in srgb, var(--smp-surface) 90%, transparent);
      color: var(--smp-text);
      display: grid;
      place-items: center;
      padding: 0;
      cursor: pointer;
      opacity: 0;
      transition: opacity 150ms ease, background 120ms ease;
    }
    .carousel-frame:hover .nav-btn,
    .carousel-frame:focus-within .nav-btn {
      opacity: 1;
    }
    .nav-btn:hover {
      background: var(--smp-surface);
    }
    .nav-btn svg {
      width: 14px;
      height: 14px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .nav-prev { inset-inline-start: 6px; }
    .nav-next { inset-inline-end: 6px; }
    :host-context([dir='rtl']) .nav-btn svg {
      transform: rotate(180deg);
    }

    .dots {
      position: absolute;
      inset-block-end: 6px;
      inset-inline: 0;
      z-index: 3;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 4px;
      pointer-events: none;
    }
    .dot {
      pointer-events: auto;
      width: 6px;
      height: 6px;
      border-radius: 999px;
      border: 0;
      padding: 0;
      background: color-mix(in srgb, var(--smp-text) 28%, transparent);
      cursor: pointer;
      transition: width 160ms ease, background 160ms ease;
    }
    .dot.active {
      width: 14px;
      background: var(--smp-primary);
    }
    .tabular { font-variant-numeric: tabular-nums; }

    @media (hover: none) {
      .nav-btn { opacity: 0.9; }
    }
  `],
})
export class ProductImageCarouselComponent implements AfterViewInit, OnChanges, OnDestroy {
  private static readonly ROTATION_INTERVAL_MS = 6000;

  @Input() productId: string | null | undefined = null;
  @Input() imageIds: readonly string[] | null | undefined = null;
  @Input() alt = '';
  @Input() height = 132;
  @Input() thumbSize = 36;
  @Input() size = 320;
  @Input() autoRotate = true;
  @Input() staticOnly = false;

  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly imageService = inject(ProductImageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly defaultAsset = this.imageService.defaultAsset;
  readonly activeIndex = signal(0);
  readonly staticSrc = signal<string | null>(null);
  readonly reducedMotion = signal(this.detectReducedMotion());

  private readonly normalizedIds = signal<string[]>([]);
  private readonly loadedUrls = signal<Record<string, string>>({});
  private readonly failedIds = signal<Set<string>>(new Set());

  readonly effectiveImageIds = computed(() => {
    const failed = this.failedIds();
    return this.normalizedIds().filter((id) => !failed.has(id));
  });
  readonly hasSlides = computed(() => this.effectiveImageIds().length > 0);
  readonly canRotate = computed(() => !this.staticOnly && this.effectiveImageIds().length >= 2);

  private isVisible = false;
  private isPaused = false;
  private observer: IntersectionObserver | null = null;
  private rotationTimer: ReturnType<typeof setInterval> | null = null;
  private mediaQuery: MediaQueryList | null = null;
  private mediaListener: ((e: MediaQueryListEvent) => void) | null = null;
  private readonly fetchSubs = new Map<string, Subscription>();
  private staticSub: Subscription | null = null;

  readonly trackById = (_index: number, id: string) => id;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['imageIds'] || changes['productId'] || changes['staticOnly']) {
      this.syncInputs();
    }
    if (changes['autoRotate']) {
      this.syncRotationTimer();
    }
  }

  ngAfterViewInit(): void {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion.set(this.mediaQuery.matches);
      this.mediaListener = (e: MediaQueryListEvent) => {
        this.reducedMotion.set(e.matches);
        this.syncRotationTimer();
      };
      this.mediaQuery.addEventListener?.('change', this.mediaListener);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this.isVisible = Boolean(entry?.isIntersecting);
          if (this.isVisible) {
            this.ensureCurrentAssetsLoaded();
          }
          this.syncRotationTimer();
        },
        { rootMargin: '80px 0px', threshold: 0.05 },
      );
      this.observer.observe(this.hostRef.nativeElement);
    } else {
      this.isVisible = true;
      this.ensureCurrentAssetsLoaded();
      this.syncRotationTimer();
    }
  }

  ngOnDestroy(): void {
    this.stopTimer();
    this.observer?.disconnect();
    this.observer = null;
    if (this.mediaQuery && this.mediaListener) {
      this.mediaQuery.removeEventListener?.('change', this.mediaListener);
    }
    this.cancelSubscriptions();
  }

  slideUrl(imageId: string): string | null {
    return this.loadedUrls()[imageId] ?? null;
  }

  onPause(): void {
    this.isPaused = true;
    this.stopTimer();
  }

  onResume(): void {
    this.isPaused = false;
    this.syncRotationTimer();
  }

  onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !this.hostRef.nativeElement.contains(next)) {
      this.onResume();
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.canRotate()) return;
    const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      isRtl ? this.advance(1) : this.advance(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      isRtl ? this.advance(-1) : this.advance(1);
    }
  }

  prev(event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    this.advance(-1);
    this.restartTimerIfRunning();
  }

  next(event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    this.advance(1);
    this.restartTimerIfRunning();
  }

  goTo(index: number, event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    const total = this.effectiveImageIds().length;
    if (!total) return;
    const bounded = ((index % total) + total) % total;
    this.activeIndex.set(bounded);
    this.ensureCurrentAssetsLoaded();
    this.restartTimerIfRunning();
  }

  onSlideError(imageId: string): void {
    const nextFailed = new Set(this.failedIds());
    nextFailed.add(imageId);
    this.failedIds.set(nextFailed);
    const total = this.effectiveImageIds().length;
    if (total === 0) {
      this.activeIndex.set(0);
    } else if (this.activeIndex() >= total) {
      this.activeIndex.set(0);
    }
    this.syncRotationTimer();
  }

  onStaticError(): void {
    this.staticSrc.set(null);
  }

  private syncInputs(): void {
    const cleanIds = Array.isArray(this.imageIds)
      ? this.imageIds.map((id) => String(id).trim()).filter(Boolean)
      : [];
    this.normalizedIds.set(cleanIds);
    this.failedIds.set(new Set());
    this.loadedUrls.set({});
    this.activeIndex.set(0);
    this.staticSrc.set(null);
    this.cancelSubscriptions();
    if (this.isVisible) {
      this.ensureCurrentAssetsLoaded();
    }
    this.syncRotationTimer();
  }

  private ensureCurrentAssetsLoaded(): void {
    const pid = this.productId?.trim();
    if (!pid) return;

    if (this.staticOnly) {
      if (this.staticSrc() || this.staticSub) return;
      const firstId = this.normalizedIds()[0];
      const obs$ = firstId
        ? this.imageService.thumbnailById$(pid, firstId, Math.max(96, this.thumbSize * 2))
        : this.imageService.thumbnailByProductId$(pid, Math.max(96, this.thumbSize * 2));
      this.staticSub = obs$
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((url) => {
          this.staticSrc.set(url);
        });
      return;
    }

    const ids = this.effectiveImageIds();
    if (!ids.length) return;
    const current = ids[this.activeIndex()] ?? ids[0];
    if (current) this.loadSlide(pid, current);

    // Preload next slide smoothly so cross-fade never flashes
    if (ids.length > 1) {
      const nextId = ids[(this.activeIndex() + 1) % ids.length];
      if (nextId) this.loadSlide(pid, nextId);
    }
  }

  private loadSlide(productId: string, imageId: string): void {
    if (this.loadedUrls()[imageId] || this.fetchSubs.has(imageId)) return;
    const sub = this.imageService
      .thumbnailById$(productId, imageId, this.size)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((url) => {
        this.fetchSubs.delete(imageId);
        if (!url) {
          this.onSlideError(imageId);
          return;
        }
        this.loadedUrls.update((map) => ({ ...map, [imageId]: url }));
      });
    this.fetchSubs.set(imageId, sub);
  }

  private advance(delta: number): void {
    const total = this.effectiveImageIds().length;
    if (total < 2) return;
    const nextIdx = (this.activeIndex() + delta + total) % total;
    this.activeIndex.set(nextIdx);
    this.ensureCurrentAssetsLoaded();
  }

  private syncRotationTimer(): void {
    this.stopTimer();
    if (!this.canRotate() || !this.autoRotate || !this.isVisible || this.isPaused || this.reducedMotion()) {
      return;
    }
    this.rotationTimer = setInterval(() => {
      if (this.isVisible && !this.isPaused && this.canRotate() && !this.reducedMotion()) {
        this.advance(1);
      }
    }, ProductImageCarouselComponent.ROTATION_INTERVAL_MS);
  }

  private restartTimerIfRunning(): void {
    if (this.rotationTimer) {
      this.syncRotationTimer();
    }
  }

  private stopTimer(): void {
    if (this.rotationTimer) {
      clearInterval(this.rotationTimer);
      this.rotationTimer = null;
    }
  }

  private cancelSubscriptions(): void {
    this.staticSub?.unsubscribe();
    this.staticSub = null;
    for (const sub of this.fetchSubs.values()) {
      sub.unsubscribe();
    }
    this.fetchSubs.clear();
  }

  private detectReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
