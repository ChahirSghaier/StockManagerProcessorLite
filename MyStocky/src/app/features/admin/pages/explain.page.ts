import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { ProductRepository } from '../../products/data/product.repository';
import type { ProductSummary } from '../../products/models/product.model';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import type { ExplainResponse, EntityType } from '../services/explain.models';
import { ExplainRepository } from '../services/explain.repository';

@Component({
  selector: 'app-explain-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, PageHeaderComponent, EmptyStateComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'admin.explain.eyebrow' | translate"
      [title]="'admin.explain.title' | translate"
      [description]="'admin.explain.description' | translate"
    />

    <section class="explain-workspace">
      <div class="search-hero">
        <span class="search-icon" aria-hidden="true">⌕</span>
        <input class="smp-input" type="search" [(ngModel)]="searchTerm" (ngModelChange)="onSearchChange()"
          [placeholder]="'admin.explain.search_ph' | translate" [attr.aria-label]="'admin.explain.search_ph' | translate" />
        <button class="smp-action-primary" type="button" (click)="searchProducts()" [disabled]="searchLoading() || !searchTerm.trim()">
          {{ 'admin.explain.search_btn' | translate }}
        </button>
      </div>
      <div class="quick-searches">
        <span>{{ 'admin.explain.quick_searches' | translate }}</span>
        <button type="button" (click)="quickSearch('products')">{{ 'admin.explain.quick_products' | translate }}</button>
        <button type="button" (click)="quickSearch('stock')">{{ 'admin.explain.quick_stock' | translate }}</button>
      </div>
      <div class="technical-lookup">
        <select class="smp-select" [(ngModel)]="selectedType" (ngModelChange)="error.set(null)"
          [attr.aria-label]="'admin.explain.entity_type_label' | translate">
          <option value="PRICING">{{ 'admin.explain.type_pricing' | translate }}</option><option value="STOCK">{{ 'admin.explain.type_stock' | translate }}</option><option value="INVOICE">{{ 'admin.explain.type_invoice' | translate }}</option>
        </select>
        <input class="smp-input" type="text" [(ngModel)]="entityId" (ngModelChange)="error.set(null)"
          [attr.aria-label]="'admin.explain.entity_id_label' | translate"
          [placeholder]="'admin.explain.entity_id_ph' | translate" />
        <button class="smp-action-secondary" type="button" (click)="explain()" [disabled]="!canExplain() || loading()">{{ 'admin.explain.explain_btn' | translate }}</button>
      </div>
    </section>

    <section class="search-results" *ngIf="searchPerformed()">
      <div class="results-heading"><strong>{{ 'admin.explain.results_title' | translate }}</strong><span *ngIf="searchLoading()">{{ 'admin.explain.searching' | translate }}</span></div>
      <button class="result-card" type="button" *ngFor="let product of searchResults()" (click)="selectProduct(product)">
        <span class="result-icon" aria-hidden="true">▦</span><span class="result-copy"><strong>{{ product.designation }}</strong><small>{{ 'admin.explain.product_label' | translate }} · {{ product.reference || product.id }}</small><small>{{ stockSummary(product) }}</small></span><span class="result-action">{{ 'admin.explain.view' | translate }} →</span>
      </button>
      <app-empty-state *ngIf="!searchLoading() && !error() && !searchResults().length"
        icon="PRD" [title]="'admin.explain.no_results_title' | translate"
        [description]="'admin.explain.no_results_desc' | translate" />
    </section>

    <section class="explain-guide">
      <span class="smp-pill">{{ 'admin.explain.guide_pill' | translate }}</span>
      <strong>{{ guideTitle() | translate }}</strong>
      <p>{{ guideDescription() | translate }}</p>
    </section>

    <section class="selected-context" *ngIf="selectedProduct()">
      <span class="smp-pill">{{ 'admin.explain.selected' | translate }}</span><strong>{{ selectedProduct()!.designation }}</strong><span>{{ stockSummary(selectedProduct()!) }}</span>
    </section>

    <ng-container *ngIf="result(); else idleOrLoading">
      <article class="smp-card explain-result">
        <div class="result-header">
          <strong class="summary">{{ result()!.summary }}</strong>
          <span class="confidence-badge" [class]="'conf-' + result()!.confidence.toLowerCase()">
            {{ localizeEnum('confidence', result()!.confidence) }}
          </span>
        </div>

        <div class="reasons-list" *ngIf="result()!.reasons.length">
          <h4>{{ 'admin.explain.reasons_title' | translate }}</h4>
          <div class="reason-item" *ngFor="let r of result()!.reasons">
            <span class="domain-tag" [class]="'dom-' + r.domain.toLowerCase()">{{ localizeEnum('domain', r.domain) }}</span>
            <span class="reason-msg">{{ r.message }}</span>
            <span class="impact-tag" [class]="'imp-' + r.impact.toLowerCase()">{{ localizeEnum('impact', r.impact) }}</span>
            <small class="reason-source">{{ r.source }}</small>
          </div>
        </div>

        <div class="events-list" *ngIf="result()!.relatedEvents.length">
          <h4>{{ 'admin.explain.events_title' | translate }}</h4>
          <ul>
            <li *ngFor="let e of result()!.relatedEvents">{{ e }}</li>
          </ul>
        </div>
      </article>
    </ng-container>

    <ng-template #idleOrLoading>
      <app-empty-state *ngIf="!loading() && !result() && !error()"
        icon="SV" [title]="'admin.explain.idle_title' | translate"
        [description]="idleDescription() | translate" />
      <app-empty-state *ngIf="loading()"
        icon="SV" [title]="'admin.services.loading_title' | translate" />
    </ng-template>

    <p class="msg error" *ngIf="error()">{{ error() }}</p>
  `,
  styles: [`
    .explain-workspace { display:grid; gap:10px; margin-bottom:1.25rem; padding:18px; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface); }
    .search-hero { display:flex; align-items:center; gap:.75rem; }
    .search-icon { color:var(--smp-primary); font-size:1.5rem; }
    .quick-searches { display:flex; align-items:center; gap:8px; flex-wrap:wrap; color:var(--smp-muted); font-size:.78rem; }
    .quick-searches button { border:1px solid var(--smp-border); border-radius:999px; padding:5px 10px; background:var(--smp-surface-soft); color:var(--smp-text); cursor:pointer; }
    .technical-lookup { display:flex; gap:.75rem; padding-top:10px; border-top:1px solid var(--smp-border); }
    .smp-select, .smp-input { padding: 8px 12px; border-radius: 8px; border: 1px solid var(--smp-border, #334155); background: var(--smp-surface, #1E293B); color: var(--smp-text, #F1F5F9); font-size: 0.85rem; }
    .smp-input { flex: 1; min-width: 200px; }
    .explain-guide { display:grid; gap:6px; margin:-.75rem 0 1.25rem; padding:12px 14px; border:1px solid var(--smp-border-soft, #1E293B); border-radius:12px; background:var(--smp-surface-soft, #0F172A); }
    .explain-guide strong { color:var(--smp-text, #F1F5F9); font-size:.9rem; }
    .explain-guide p { margin:0; color:var(--smp-text-secondary, #94A3B8); font-size:.82rem; line-height:1.45; }
    .search-results, .selected-context { display:grid; gap:10px; margin-bottom:1.25rem; padding:14px; border:1px solid var(--smp-border); border-radius:12px; background:var(--smp-surface); }
    .results-heading { display:flex; justify-content:space-between; color:var(--smp-muted); font-size:.8rem; }
    .result-card { display:flex; align-items:center; gap:12px; width:100%; padding:12px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface-soft); color:var(--smp-text); text-align:start; cursor:pointer; }
    .result-card:hover { border-color:var(--smp-primary); }
    .result-icon { color:var(--smp-primary); font-size:1.3rem; }
    .result-copy { flex:1; }.result-copy strong, .result-copy small { display:block; }.result-copy small { color:var(--smp-muted); margin-top:3px; }.result-action { color:var(--smp-primary); font-weight:800; }
    .selected-context { display:flex; align-items:center; gap:10px; }.selected-context strong { color:var(--smp-text); }.selected-context span:last-child { color:var(--smp-muted); margin-inline-start:auto; }
    .explain-result { padding: 0.5rem 0; }
    .result-header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1rem; }
    .summary { min-width:0; overflow-wrap:anywhere; font-size: 1rem; }
    .confidence-badge { padding: 3px 10px; border-radius: 20px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; }
    .conf-high { background: var(--smp-success-soft, #064E3B); color: var(--smp-success-text, #D1FAE5); }
    .conf-medium { background: var(--smp-warning-soft, #78350F); color: var(--smp-warning-text, #FDE68A); }
    .conf-low { background: var(--smp-surface-soft, #0F172A); color: var(--smp-text-secondary, #94A3B8); }
    .reasons-list, .events-list { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--smp-border-soft, #1E293B); }
    h4 { font-size: 0.85rem; margin: 0 0 0.75rem; color: var(--smp-text-secondary, #94A3B8); text-transform: uppercase; letter-spacing: 0.5px; }
    .reason-item { display: flex; align-items: flex-start; gap: 0.75rem; padding: 0.5rem 0; flex-wrap: wrap; }
    .domain-tag { padding: 2px 8px; border-radius: 4px; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; }
    .dom-pricing { background: #1E3A5F; color: #93C5FD; }
    .dom-stock { background: #1E3F2F; color: #86EFAC; }
    .dom-invoice { background: #3B2F1E; color: #FCD34D; }
    .dom-payment { background: #3B1F1E; color: #FCA5A5; }
    .reason-msg { flex: 1; font-size: 0.85rem; }
    .impact-tag { padding: 2px 8px; border-radius: 4px; font-size: 0.7rem; font-weight: 700; }
    .imp-high { background: var(--smp-danger-soft, #7F1D1D); color: #FCA5A5; }
    .imp-medium { background: var(--smp-warning-soft, #78350F); color: #FDE68A; }
    .imp-low { background: var(--smp-surface-soft, #0F172A); color: var(--smp-text-secondary, #94A3B8); }
    .reason-source { font-size: 0.72rem; color: var(--smp-text-secondary, #94A3B8); width: 100%; }
    .events-list ul { list-style: none; padding: 0; margin: 0; }
    .events-list li { font-size: 0.82rem; padding: 0.25rem 0; color: var(--smp-text-secondary, #94A3B8); }
    .events-list li::before { content: '• '; color: var(--smp-primary, #3B82F6); }
    .msg { border-radius: 12px; padding: 10px 12px; font-weight: 800; text-align: center; margin-top: 1rem; }
    .msg.error { color: var(--smp-danger, #EF4444); background: var(--smp-danger-soft, #7F1D1D); }
    @media (max-width: 720px) { .search-hero, .technical-lookup { flex-direction:column; align-items:stretch; } .search-icon { display:none; } }
    @media (max-width: 480px) { .result-header { flex-direction:column; align-items:flex-start; } }
  `],
})
export class ExplainPage {
  private readonly repo = inject(ExplainRepository);
  private readonly products = inject(ProductRepository);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translate = inject(TranslateService);

  readonly loading = signal(false);
  readonly result = signal<ExplainResponse | null>(null);
  readonly error = signal<string | null>(null);
  readonly searchLoading = signal(false);
  readonly searchPerformed = signal(false);
  readonly searchResults = signal<ProductSummary[]>([]);
  readonly selectedProduct = signal<ProductSummary | null>(null);

  selectedType: EntityType = 'PRICING';
  searchTerm = '';
  entityId = '';

  onSearchChange(): void {
    this.error.set(null);
    this.searchPerformed.set(false);
    this.searchResults.set([]);
  }

  quickSearch(kind: 'products' | 'stock'): void {
    this.searchTerm = '';
    if (kind === 'stock') this.selectedType = 'STOCK';
    this.selectedProduct.set(null);
    this.result.set(null);
    this.searchResults.set([]);
    this.searchProducts(true);
  }

  searchProducts(includeAll = false): void {
    const term = this.searchTerm.trim();
    if (!term && !includeAll) return;
    this.searchPerformed.set(true);
    this.searchLoading.set(true); this.error.set(null);
    this.products.search(term, 0, 8).pipe(finalize(() => this.searchLoading.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({ next: (page) => this.searchResults.set(page.content), error: () => this.error.set(this.translate.instant('admin.explain.search_failed')) });
  }

  selectProduct(product: ProductSummary): void {
    this.selectedProduct.set(product); this.selectedType = 'STOCK'; this.entityId = product.id; this.searchResults.set([]); this.searchPerformed.set(false); this.explain();
  }

  canExplain(): boolean {
    return this.entityId.trim().length > 0;
  }

  guideTitle(): string {
    return `admin.explain.guide_${this.selectedType.toLowerCase()}_title`;
  }

  guideDescription(): string {
    return `admin.explain.guide_${this.selectedType.toLowerCase()}_desc`;
  }

  idleDescription(): string {
    return this.canExplain() ? 'admin.explain.idle_ready_desc' : 'admin.explain.idle_desc';
  }

  stockSummary(product: ProductSummary): string {
    if (product.stockTotal == null) return this.translate.instant('admin.explain.stock_unavailable');
    return product.unit ? `${product.stockTotal} ${product.unit}` : String(product.stockTotal);
  }

  localizeEnum(kind: 'domain' | 'impact' | 'confidence', value: string): string {
    const key = `admin.explain.${kind}_${value.toLowerCase()}`;
    const translated = this.translate.instant(key);
    return translated === key ? value : translated;
  }

  explain(): void {
    const id = this.entityId.trim();
    if (!id) return;
    this.loading.set(true);
    this.error.set(null);
    this.result.set(null);

    this.repo.getExplanation(this.selectedType, id).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError((err) => {
        this.error.set(err.status === 400
          ? this.translate.instant('admin.explain.error_invalid_type')
          : this.translate.instant('admin.explain.error_request_failed'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe((r) => {
      if (r) this.result.set(r);
    });
  }
}
