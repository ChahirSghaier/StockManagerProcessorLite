import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { ProductRepository } from '../data/product.repository';
import { ProductSummary } from '../models/product.model';
import { ProductAuditComponent } from '../components/product-audit.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';

@Component({
  selector: 'app-product-audit-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, ProductAuditComponent, SkeletonListComponent],
  template: `
    <div class="page">
      <header class="page-head">
        <a class="back-link" [routerLink]="['/app/products', productId()]">{{ 'products.audit.back_btn' | translate }}</a>
        <div *ngIf="product() as p">
          <h2>{{ p.designation }}</h2>
          <p>{{ p.reference }} — {{ 'products.audit.title_desc' | translate }}</p>
        </div>
        <app-skeleton-list *ngIf="loading()" [rows]="1" />
      </header>

      <app-product-audit [productId]="productId()" />
    </div>
  `,
  styles: [`
    .page{display:grid;gap:var(--smp-space-6);padding:var(--smp-space-6);max-width:1200px}
    .page-head{display:grid;gap:8px}
    .back-link{font-size:.85rem;color:var(--smp-primary);font-weight:850;text-decoration:none}
    .back-link:hover{text-decoration:underline}
    .back-link::before{content:'\\2190';display:inline-block;margin-inline-end:6px}
    :host-context(html.rtl) .back-link::before{transform:scaleX(-1)}
    h2{margin:0;font-size:1.5rem;letter-spacing:-.04em}
    p{margin:0;color:var(--smp-muted)}
  `],
})
export class ProductAuditPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly productRepository = inject(ProductRepository);

  readonly productId = signal<string | null>(null);
  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(true);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('productId');
    if (!id) return;
    this.productId.set(id);
    this.productRepository.getById(id).pipe(
      catchError(() => of(null)),
    ).subscribe((p) => {
      this.product.set(p);
      this.loading.set(false);
    });
  }
}
