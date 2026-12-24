import { AsyncPipe, CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of, map } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ProductUnitConfigComponent } from '../components/product-unit-config.component';
import { ProductRepository } from '../data/product.repository';
import { ProductSummary, ProductUnitHierarchy } from '../models/product.model';
import { ProductImageService } from '../services/product-image.service';

@Component({
  selector: 'app-product-units-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, PageHeaderComponent, ErrorStateComponent, SkeletonListComponent, ProductUnitConfigComponent, TranslatePipe, AsyncPipe],
  template: `
    <app-page-header
      [eyebrow]="'products.units.eyebrow' | translate"
      [title]="product()?.designation || ('products.units.defaultTitle' | translate)"
      [description]="'products.units.description' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/products">{{ 'products.units.catalog' | translate }}</a>
      <a class="smp-action-secondary" *ngIf="product()" [routerLink]="['/app/products', product()?.id]">{{ 'products.units.backToSheet' | translate }}</a>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="4" />

    <div class="smp-card" *ngIf="!loading() && error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="retry()" />
    </div>

    <ng-container *ngIf="!loading() && product() as current">
      <section class="units-hero smp-card">
        <div class="visual">
          <img *ngIf="productImage.thumbnail$(current, 120) | async as thumb" [src]="thumb" class="visual-img" alt="" />
          <span *ngIf="!(productImage.thumbnail$(current, 120) | async)" class="visual-fallback">{{ initials(current) }}</span>
        </div>
        <div>
          <span class="smp-pill">{{ current.reference || ('products.units.sku' | translate) }}</span>
          <h3>{{ current.designation }}</h3>
          <p>{{ 'products.units.stockDescription' | translate:{ unitLabel: current.unitHierarchy?.baseUnitLabel || ('products.units.baseUnit' | translate) } }}</p>
        </div>
      </section>

      <section class="units-workspace">
        <app-product-unit-config
          [product]="current"
          [canConfigure]="isAdmin()"
          [autoEdit]="true"
          (hierarchySaved)="applyHierarchyUpdate($event)"
        />

        <article class="smp-card units-guide">
          <span class="smp-pill">{{ 'products.units.smpRule' | translate }}</span>
          <h3>{{ 'products.units.conversionVsPricing' | translate }}</h3>
          <p>{{ 'products.units.example' | translate }}</p>
          <div><b>1</b><span>{{ 'products.units.step1' | translate }}</span></div>
          <div><b>2</b><span>{{ 'products.units.step2' | translate }}</span></div>
          <div><b>3</b><span>{{ 'products.units.step3' | translate }}</span></div>
        </article>
      </section>
    </ng-container>
  `,
  styles: [
    `
      .units-hero { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--smp-space-4); align-items: center; padding: 18px; margin-bottom: 16px; }
      .visual { width: 84px; height: 84px; display: grid; place-items: center; border-radius: 22px; background: var(--smp-surface-soft); color: var(--smp-primary); font-weight: 950; font-size: 1.3rem; overflow: hidden; border: 1px solid var(--smp-border); }
      .visual-img { width: 100%; height: 100%; object-fit: cover; }
      .visual-fallback { display: grid; place-items: center; width: 100%; height: 100%; background: var(--smp-primary-soft); }
      h3 { margin: 8px 0 5px; font-size: 1.45rem; letter-spacing: -0.04em; }
      p { margin: 0; color: var(--smp-muted); line-height: 1.5; }
      .units-workspace { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(300px, 0.8fr); gap: var(--smp-space-4); align-items: start; }
      .units-guide { padding: 18px; display: grid; gap: var(--smp-space-3); }
      .units-guide div { display: grid; grid-template-columns: auto 1fr; gap: 10px; align-items: center; border: 1px solid var(--smp-border); border-radius: 15px; padding: 11px; background: var(--smp-surface-soft); }
      .units-guide b { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 11px; background: var(--smp-primary-soft); color: var(--smp-primary); }
      .units-guide span { color: var(--smp-muted); font-weight: 850; }
      @media (max-width: 1080px) { .units-hero, .units-workspace { grid-template-columns: 1fr; } }
    `,
  ],
})
export class ProductUnitsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly repository = inject(ProductRepository);
  private readonly translate = inject(TranslateService);
  private readonly session = inject(AuthSessionService);
  readonly productImage = inject(ProductImageService);

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');

  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const productId = this.route.snapshot.paramMap.get('productId');
    if (!productId) {
      this.error.set(this.translate.instant('products.units.missingProductId'));
      return;
    }
    this.loadProduct(productId);
  }

  retry(): void {
    const productId = this.route.snapshot.paramMap.get('productId');
    if (productId) this.loadProduct(productId);
  }

  applyHierarchyUpdate(hierarchy: ProductUnitHierarchy): void {
    const current = this.product();
    if (!current) {
      return;
    }
    this.product.set({ ...current, unitHierarchy: hierarchy, conditioningSummary: hierarchy.conditioningSummary ?? current.conditioningSummary });
  }

  initials(product: ProductSummary): string {
    return product.designation
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }

  private loadProduct(productId: string): void {
    this.loading.set(true);
    this.repository
      .getById(productId)
      .pipe(
        catchError(() => {
          this.error.set(this.translate.instant('products.units.productNotFound'));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((product) => this.product.set(product));
  }
}
