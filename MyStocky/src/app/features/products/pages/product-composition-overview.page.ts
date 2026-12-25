import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CompanyService } from '../../../core/services/company.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ProductRepository } from '../data/product.repository';
import { ProductSummary, UnitConversionRule, toUiUnit, unitLabel } from '../models/product.model';
import { ProductCompositionService } from '../services/product-composition.service';

@Component({
  selector: 'app-product-composition-overview-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    SkeletonListComponent,
    EmptyStateComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'workspaces.composition.eyebrow' | translate"
      [title]="'workspaces.composition.title' | translate"
      [description]="'workspaces.composition.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/products">
        {{ 'workspaces.stock.nav.catalog' | translate }}
      </a>
      <a class="smp-action-secondary" routerLink="/app/stock/receiving" *ngIf="isAdmin()">
        {{ 'workspaces.entreprise.nav.purchases' | translate }}
      </a>
    </app-page-header>

    <section class="rule-banner smp-card">
      <div class="rule-banner-icon" aria-hidden="true">⇄</div>
      <div>
        <strong>{{ 'workspaces.composition.history_rule_title' | translate }}</strong>
        <p>{{ 'workspaces.composition.history_rule_body' | translate }}</p>
      </div>
    </section>

    <section class="comp-toolbar smp-card">
      <input
        type="search"
        class="comp-search"
        [ngModel]="search()"
        (ngModelChange)="search.set($event)"
        [placeholder]="'workspaces.composition.search_ph' | translate"
      />
      <div class="filter-pills" role="group">
        <button type="button" [class.active]="filter() === 'ALL'" (click)="filter.set('ALL')">
          {{ 'workspaces.composition.filter_all' | translate }} ({{ products().length }})
        </button>
        <button type="button" [class.active]="filter() === 'MULTI'" (click)="filter.set('MULTI')">
          {{ 'workspaces.composition.filter_multi' | translate }} ({{ multiCount() }})
        </button>
        <button type="button" [class.active]="filter() === 'SIMPLE'" (click)="filter.set('SIMPLE')">
          {{ 'workspaces.composition.filter_simple' | translate }} ({{ simpleCount() }})
        </button>
      </div>
    </section>

    <app-skeleton-list *ngIf="loading()" [rows]="5" />

    <section class="comp-grid" *ngIf="!loading() && filteredProducts().length">
      <article class="comp-card smp-card" *ngFor="let p of filteredProducts(); trackBy: trackById">
        <header class="comp-card-head">
          <div>
            <span class="sku-tag">{{ p.reference || p.id }}</span>
            <h3>{{ p.designation }}</h3>
            <small class="cat-text" *ngIf="p.category">{{ p.category }}</small>
          </div>
          <a
            *ngIf="isAdmin()"
            class="smp-action-primary sm-btn"
            [routerLink]="['/app/products', p.id, 'units']"
          >
            {{ 'workspaces.composition.configure_btn' | translate }}
          </a>
        </header>

        <div class="equiv-tiles">
          <div class="eq-tile base">
            <span>{{ 'workspaces.composition.base_unit_label' | translate }}</span>
            <strong>{{ baseUnitLabel(p) }}</strong>
            <small>{{ 'workspaces.composition.stock_unit_hint' | translate }}</small>
          </div>

          <div class="eq-tile rule" *ngFor="let rule of orderedRules(p)">
            <span>{{ ruleLabel(rule.fromUnit) }}</span>
            <strong>{{ rule.factor }}</strong>
            <small>{{ equivalenceLine(rule, p) }}</small>
          </div>

          <div class="eq-tile stock">
            <span>{{ 'workspaces.composition.stock_label' | translate }}</span>
            <strong>{{ formatQty(p.stockTotal ?? 0) }} {{ baseUnitLabel(p) }}</strong>
            <small *ngIf="stockEquivalence(p) as eq">{{ eq }}</small>
          </div>
        </div>

        <footer class="comp-card-foot">
          <div class="unit-chips">
            <span class="chip-lbl">{{ 'workspaces.composition.allowed_sales' | translate }} :</span>
            <span class="unit-chip" *ngFor="let u of salesUnits(p)">{{ labelFor(u) }}</span>
          </div>
          <div class="price-chips">
            <span class="price-chip" *ngFor="let u of availableUnits(p)">
              {{ labelFor(u) }} :
              <strong>{{ formatPrice(purchasePrice(p, u)) }}</strong>
              <small>{{ 'workspaces.composition.buy_short' | translate }}</small>
            </span>
          </div>
        </footer>
      </article>
    </section>

    <app-empty-state
      *ngIf="!loading() && !filteredProducts().length"
      icon="PR"
      [title]="'workspaces.composition.empty_title' | translate"
      [description]="'workspaces.composition.empty_desc' | translate"
    />
  `,
  styles: [`
    .rule-banner { display:flex; gap:14px; align-items:flex-start; padding:14px 18px; margin-bottom:14px; border:1px solid color-mix(in srgb, var(--smp-warning, #f59e0b) 35%, var(--smp-border)); background:var(--smp-warning-soft, rgba(245,158,11,.08)); border-radius:var(--smp-radius-md); }
    .rule-banner-icon { width:34px; height:34px; flex:0 0 34px; display:grid; place-items:center; border-radius:10px; background:var(--smp-surface); border:1px solid color-mix(in srgb, var(--smp-warning, #f59e0b) 40%, var(--smp-border)); color:var(--smp-warning, #d97706); font-weight:900; }
    .rule-banner strong { display:block; color:var(--smp-text); font-size:.9rem; margin-bottom:3px; }
    .rule-banner p { margin:0; color:var(--smp-muted); font-size:.82rem; line-height:1.45; }
    .comp-toolbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding:14px 16px; margin-bottom:16px; border-radius:var(--smp-radius-md); }
    .comp-search { flex:1 1 260px; min-height:40px; padding:8px 12px; border:1px solid var(--smp-border-strong); border-radius:10px; background:var(--smp-surface); color:var(--smp-text); font:inherit; }
    .filter-pills { display:flex; flex-wrap:wrap; gap:6px; }
    .filter-pills button { min-height:36px; padding:6px 12px; border:1px solid var(--smp-border); border-radius:8px; background:var(--smp-surface-soft); color:var(--smp-muted); font-weight:750; font-size:.8rem; cursor:pointer; }
    .filter-pills button.active { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .comp-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(420px, 1fr)); gap:16px; }
    .comp-card { display:grid; gap:14px; padding:18px; border-radius:var(--smp-radius-md); border:1px solid var(--smp-border); }
    .comp-card-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
    .comp-card-head h3 { margin:4px 0 2px; font-size:1.1rem; color:var(--smp-text); }
    .sku-tag { display:inline-block; padding:2px 8px; border-radius:6px; background:var(--smp-primary-soft); color:var(--smp-primary); font-size:.72rem; font-weight:800; }
    .cat-text { color:var(--smp-muted); font-size:.78rem; }
    .sm-btn { padding:7px 12px; font-size:.8rem; white-space:nowrap; }
    .equiv-tiles { display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:10px; }
    .eq-tile { display:grid; gap:4px; padding:12px; border-radius:12px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); }
    .eq-tile span { font-size:.7rem; font-weight:800; text-transform:uppercase; color:var(--smp-muted); letter-spacing:.04em; }
    .eq-tile strong { font-size:1.25rem; font-weight:900; color:var(--smp-text); font-variant-numeric:tabular-nums; }
    .eq-tile small { font-size:.75rem; color:var(--smp-muted); line-height:1.3; }
    .eq-tile.base { border-color:color-mix(in srgb, var(--smp-primary) 30%, var(--smp-border)); background:color-mix(in srgb, var(--smp-primary) 6%, var(--smp-surface)); }
    .eq-tile.base strong { color:var(--smp-primary); }
    .eq-tile.stock { border-color:color-mix(in srgb, var(--smp-success, #10b981) 35%, var(--smp-border)); background:color-mix(in srgb, var(--smp-success, #10b981) 6%, var(--smp-surface)); }
    .eq-tile.stock strong { color:var(--smp-success, #10b981); }
    .comp-card-foot { display:grid; gap:8px; padding-top:10px; border-top:1px solid var(--smp-border-soft, var(--smp-border)); }
    .unit-chips, .price-chips { display:flex; flex-wrap:wrap; align-items:center; gap:6px; font-size:.76rem; }
    .chip-lbl { color:var(--smp-muted); font-weight:700; }
    .unit-chip { padding:3px 8px; border-radius:999px; background:var(--smp-surface-soft); border:1px solid var(--smp-border); color:var(--smp-text); font-weight:700; }
    .price-chip { padding:3px 8px; border-radius:8px; background:var(--smp-surface); border:1px solid var(--smp-border); color:var(--smp-muted); }
    .price-chip strong { color:var(--smp-text); }
    @media (max-width: 640px) { .comp-grid { grid-template-columns:1fr; } }
  `],
})
export class ProductCompositionOverviewPage implements OnInit {
  private readonly repo = inject(ProductRepository);
  private readonly session = inject(AuthSessionService);
  private readonly composition = inject(ProductCompositionService);
  private readonly company = inject(CompanyService);

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly products = signal<ProductSummary[]>([]);
  readonly loading = signal(false);
  readonly search = signal('');
  readonly filter = signal<'ALL' | 'MULTI' | 'SIMPLE'>('ALL');

  readonly multiCount = computed(() =>
    this.products().filter((p) => (p.unitHierarchy?.rules?.length ?? 0) > 0).length
  );
  readonly simpleCount = computed(() =>
    this.products().filter((p) => (p.unitHierarchy?.rules?.length ?? 0) === 0).length
  );

  readonly filteredProducts = computed(() => {
    const q = this.search().trim().toLowerCase();
    const f = this.filter();
    return this.products().filter((p) => {
      const hasRules = (p.unitHierarchy?.rules?.length ?? 0) > 0;
      if (f === 'MULTI' && !hasRules) return false;
      if (f === 'SIMPLE' && hasRules) return false;
      if (!q) return true;
      return `${p.designation} ${p.reference ?? ''} ${p.category ?? ''}`.toLowerCase().includes(q);
    });
  });

  readonly trackById = (_i: number, p: ProductSummary) => p.id;

  ngOnInit(): void {
    this.loading.set(true);
    this.repo.search('', 0, 100).pipe(
      catchError(() => of({ content: [] as ProductSummary[], totalElements: 0, totalPages: 0, number: 0, size: 100 })),
      finalize(() => this.loading.set(false)),
    ).subscribe((res) => this.products.set(res.content ?? []));
  }

  baseUnitLabel(p: ProductSummary): string {
    return p.unitHierarchy?.baseUnitLabel || unitLabel(p.unitHierarchy?.baseUnit ?? p.unit);
  }

  labelFor(u: string): string {
    return unitLabel(u);
  }

  ruleLabel(u: string): string {
    return unitLabel(u);
  }

  orderedRules(p: ProductSummary): UnitConversionRule[] {
    const base = p.unitHierarchy?.baseUnit ?? 'piece';
    return this.composition.orderRulesForDisplay(p.unitHierarchy?.rules ?? [], base).slice().reverse();
  }

  equivalenceLine(rule: UnitConversionRule, p: ProductSummary): string {
    const base = p.unitHierarchy?.baseUnit ?? 'piece';
    const baseLbl = this.baseUnitLabel(p);
    const baseEq = toUiUnit(rule.toUnit) !== toUiUnit(base) && rule.factorToBase
      ? ` (= ${this.formatQty(rule.factorToBase)} ${baseLbl})`
      : '';
    return `1 ${unitLabel(rule.fromUnit)} = ${this.formatQty(rule.factor)} ${unitLabel(rule.toUnit)}${baseEq}`;
  }

  stockEquivalence(p: ProductSummary): string | null {
    const total = Number(p.stockTotal ?? 0);
    const rules = p.unitHierarchy?.rules ?? [];
    if (!rules.length) return null;
    const base = p.unitHierarchy?.baseUnit ?? 'piece';
    const parts: string[] = [];
    for (const r of rules) {
      const factor = this.composition.getBaseFactor(rules, r.fromUnit, base);
      if (factor && factor > 1) {
        parts.push(`${this.formatQty(total / factor)} ${unitLabel(r.fromUnit)}`);
      }
    }
    return parts.length ? `≈ ${parts.join(' · ')}` : null;
  }

  availableUnits(p: ProductSummary): string[] {
    return p.unitHierarchy?.availableUnits ?? [p.unitHierarchy?.baseUnit ?? 'piece'];
  }

  salesUnits(p: ProductSummary): string[] {
    return p.unitHierarchy?.salesAllowedUnits ?? this.availableUnits(p);
  }

  purchasePrice(p: ProductSummary, unit: string): number | null {
    const prices = p.unitHierarchy?.purchasePrices ?? {};
    const key = Object.keys(prices).find((k) => toUiUnit(k) === toUiUnit(unit));
    if (!key) return unit.toLowerCase() === (p.unitHierarchy?.baseUnit ?? 'piece').toLowerCase() ? (p.purchasePrice ?? null) : null;
    const v = Number(prices[key]);
    return Number.isFinite(v) ? v : null;
  }

  formatQty(v: number): string {
    const rounded = Math.round(v * 1e6) / 1e6;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  }

  formatPrice(v: number | null): string {
    if (v == null) return '—';
    return this.company.format(v);
  }
}
