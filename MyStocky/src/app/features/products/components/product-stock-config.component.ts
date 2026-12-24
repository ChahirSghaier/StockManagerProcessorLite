import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ProductSummary } from '../models/product.model';

@Component({
  selector: 'app-product-stock-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <section class="smp-card block">
      <div class="head">
        <div>
          <span class="smp-pill">{{ 'products.stock_config.eyebrow' | translate }}</span>
          <h3>{{ 'products.stock_config.title' | translate }}</h3>
          <p>{{ 'products.stock_config.desc' | translate }}</p>
        </div>
        <strong class="qty">{{ product?.stockTotal ?? 0 }}</strong>
      </div>

      <div class="thresholds">
        <div><span>{{ 'products.stock_config.threshold_min' | translate }}</span><strong>{{ product?.stockConfig?.minimumStock ?? 0 }}</strong></div>
        <div><span>{{ 'products.stock_config.threshold_alert' | translate }}</span><strong>{{ product?.stockConfig?.alertStock ?? 0 }}</strong></div>
        <div><span>{{ 'products.stock_config.threshold_recommended' | translate }}</span><strong>{{ product?.stockConfig?.reorderQuantity ?? 0 }}</strong></div>
      </div>

      <footer>
        <p>{{ 'products.stock_config.footer_desc' | translate }}</p>
        <div class="stock-actions">
          <a class="smp-action-primary" [class.disabled]="!product" [routerLink]="product ? ['/app/stock/entry'] : ['/app/stock/dashboard']" [queryParams]="product ? { productId: product.id, operation: 'entry' } : null">{{ 'products.stock_config.stock_in' | translate }}</a>
          <a class="smp-action-secondary" [class.disabled]="!product" [routerLink]="product ? ['/app/stock/exit'] : ['/app/stock/dashboard']" [queryParams]="product ? { productId: product.id } : null">{{ 'products.stock_config.stock_out' | translate }}</a>
          <a class="smp-action-secondary" [class.disabled]="!product" [routerLink]="['/app/stock/transfers']" [queryParams]="{ productId: product?.id }">{{ 'products.stock_config.transfer' | translate }}</a>
        </div>
      </footer>
    </section>
  `,
  styles: [
    `
      .block { padding: 15px; display:grid; gap:10px; min-height:100%; }
      .head { display:flex; justify-content:space-between; gap:var(--smp-space-3); align-items:start; }
      h3 { margin: 8px 0 4px; letter-spacing:-.03em; font-size:1.08rem; }
      .head p, footer p { margin:0; color:var(--smp-muted); line-height:1.4; font-size:.86rem; }
      .qty { font-size: 2rem; letter-spacing: -.06em; color:var(--smp-primary); }
      .thresholds { display:grid; grid-template-columns:repeat(3,1fr); gap:var(--smp-space-2); }
      .thresholds div { padding:10px; border-radius:14px; background:var(--smp-surface-soft); border:1px solid var(--smp-border); }
      span { display:block; color:var(--smp-muted); font-size:var(--smp-text-sm); font-weight:800; }
      footer { display:grid; gap:10px; }
      .stock-actions { display:flex; gap:var(--smp-space-2); flex-wrap:wrap; }
      footer a { justify-self:start; text-decoration:none; }
      footer a.disabled{opacity:.55;pointer-events:none}
      @media(max-width:720px){.thresholds{grid-template-columns:1fr;}}
    `,
  ],
})
export class ProductStockConfigComponent {
  private readonly translate = inject(TranslateService);

  @Input() product: ProductSummary | null = null;
}
