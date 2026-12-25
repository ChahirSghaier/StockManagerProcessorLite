import { AsyncPipe, CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CompanyService } from '../../../core/services/company.service';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ProductUnitConfigComponent, UnitHierarchyDraftSnapshot } from '../components/product-unit-config.component';
import { ProductRepository } from '../data/product.repository';
import { ProductSummary, ProductUnitHierarchy, toBackendUnit, toUiUnit, unitIcon, unitKey } from '../models/product.model';
import { ProductCompositionService } from '../services/product-composition.service';
import { ProductImageService } from '../services/product-image.service';

interface EquivalenceRow {
  unit: string;
  label: string;
  icon: string;
  factorToBase: number | null;
  isBase: boolean;
  salePrice: number | null;
  purchasePrice: number | null;
  convertedStockLabel: string;
}

@Component({
  selector: 'app-product-units-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    PageHeaderComponent,
    ErrorStateComponent,
    SkeletonListComponent,
    ProductUnitConfigComponent,
    TranslatePipe,
    AsyncPipe,
  ],
  template: `
    <app-page-header
      [eyebrow]="'products.units.eyebrow' | translate"
      [title]="product()?.designation || ('products.units.defaultTitle' | translate)"
      [description]="'products.units.description' | translate"
    >
      <a class="smp-action-secondary smp-action-sm" routerLink="/app/products">{{ 'products.units.catalog' | translate }}</a>
      <a class="smp-action-secondary smp-action-sm" *ngIf="product()" [routerLink]="['/app/products', product()?.id]">{{ 'products.units.backToSheet' | translate }}</a>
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
        <div class="hero-copy">
          <div class="hero-meta">
            <span class="sku-tag">{{ current.reference || current.sku || ('products.units.sku' | translate) }}</span>
            <span class="status-tag" [class.valid]="previewValid()" [class.invalid]="!previewValid()">
              {{ (previewValid() ? 'products.unit_preview.status_valid' : 'products.unit_preview.status_invalid') | translate }}
              <ng-container *ngIf="!previewValid() && previewErrorCount() > 0"> ({{ previewErrorCount() }})</ng-container>
            </span>
          </div>
          <h3>{{ current.designation }}</h3>
          <p>{{ 'products.units.stockDescription' | translate:{ unitLabel: baseUnitLabel() } }}</p>
        </div>
        <div class="hero-stock" *ngIf="stockQtyInBase() !== null">
          <span>{{ 'products.unit_preview.current_stock' | translate }}</span>
          <strong>{{ stockQtyInBase() | number:'1.0-3' }} {{ baseUnitLabel() }}</strong>
        </div>
      </section>

      <section class="units-workspace">
        <app-product-unit-config
          [product]="current"
          [canConfigure]="isAdmin()"
          [autoEdit]="true"
          (hierarchySaved)="applyHierarchyUpdate($event)"
          (draftSnapshot)="onDraftSnapshot($event)"
        />

        <aside class="smp-card live-preview-panel" aria-live="polite">
          <header class="panel-head">
            <div>
              <span class="eyebrow">{{ 'products.unit_preview.eyebrow' | translate }}</span>
              <h3>{{ 'products.unit_preview.title' | translate }}</h3>
            </div>
            <span class="lock-chip" [class.locked]="baseLocked()">
              {{ (baseLocked() ? 'products.unit_preview.base_locked' : 'products.unit_preview.base_editable') | translate }}
            </span>
          </header>

          <!-- Visual Hierarchy Chain -->
          <section class="chain-box">
            <span class="section-caption">{{ 'products.unit_preview.chain_label' | translate }}</span>
            <div class="chain-equation" *ngIf="chainEquation(); else singleBaseEq">
              {{ chainEquation() }}
            </div>
            <ng-template #singleBaseEq>
              <div class="chain-equation muted">
                1 {{ baseUnitLabel() }} ({{ 'products.unit_preview.single_unit' | translate }})
              </div>
            </ng-template>
            <div class="chain-warning" *ngIf="draft()?.hasCycle" role="alert">
              {{ 'products.unit_config.rule_cycle' | translate }}
            </div>
          </section>

          <!-- Equivalences Table -->
          <section class="equiv-section">
            <span class="section-caption">{{ 'products.unit_preview.table_title' | translate }}</span>
            <div class="table-wrap">
              <table class="equiv-table">
                <thead>
                  <tr>
                    <th>{{ 'products.unit_preview.col_unit' | translate }}</th>
                    <th class="num">{{ 'products.unit_preview.col_factor' | translate }}</th>
                    <th class="num">{{ 'products.unit_preview.col_sale' | translate }}</th>
                    <th class="num">{{ 'products.unit_preview.col_purchase' | translate }}</th>
                    <th class="num">{{ 'products.unit_preview.col_stock' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let row of equivalenceRows(); trackBy: trackByUnit" [class.is-base]="row.isBase">
                    <td>
                      <div class="unit-cell">
                        <img [src]="row.icon" class="unit-icon-xs" alt="" />
                        <span class="unit-name">{{ row.label }}</span>
                        <small class="base-mark" *ngIf="row.isBase">{{ 'products.unit_preview.base_tag' | translate }}</small>
                      </div>
                    </td>
                    <td class="num">
                      <span *ngIf="row.factorToBase !== null" class="factor-chip" dir="ltr">×{{ row.factorToBase | number:'1.0-4' }}</span>
                      <span *ngIf="row.factorToBase === null" class="muted-cell">—</span>
                    </td>
                    <td class="num">
                      <span *ngIf="row.salePrice !== null">{{ company.format(row.salePrice) }}</span>
                      <span *ngIf="row.salePrice === null" class="muted-cell">—</span>
                    </td>
                    <td class="num">
                      <span *ngIf="row.purchasePrice !== null">{{ company.format(row.purchasePrice) }}</span>
                      <span *ngIf="row.purchasePrice === null" class="muted-cell">—</span>
                    </td>
                    <td class="num stock-cell">{{ row.convertedStockLabel }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <footer class="rule-note">
            <strong>{{ 'products.units.smpRule' | translate }}</strong>
            <p>{{ 'products.unit_preview.rule_note' | translate }}</p>
          </footer>
        </aside>
      </section>
    </ng-container>
  `,
  styles: [
    `
      .units-hero { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--smp-space-4); align-items: center; padding: 16px 18px; margin-bottom: 16px; border-radius: 10px; }
      .visual { width: 72px; height: 72px; display: grid; place-items: center; border-radius: 10px; background: var(--smp-surface-soft); color: var(--smp-primary); font-weight: 900; font-size: 1.2rem; overflow: hidden; border: 1px solid var(--smp-border); }
      .visual-img { width: 100%; height: 100%; object-fit: cover; }
      .visual-fallback { display: grid; place-items: center; width: 100%; height: 100%; background: var(--smp-primary-soft); }
      .hero-copy { min-width: 0; }
      .hero-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .sku-tag { display: inline-flex; padding: 2px 8px; border-radius: 6px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); color: var(--smp-muted); font-size: 0.74rem; font-weight: 800; font-variant-numeric: tabular-nums; }
      .status-tag { display: inline-flex; padding: 2px 8px; border-radius: 6px; font-size: 0.74rem; font-weight: 800; border: 1px solid transparent; }
      .status-tag.valid { background: var(--smp-success-soft); color: var(--smp-success); border-color: color-mix(in srgb, var(--smp-success) 25%, transparent); }
      .status-tag.invalid { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: color-mix(in srgb, var(--smp-danger) 25%, transparent); }
      h3 { margin: 6px 0 4px; font-size: 1.25rem; letter-spacing: -0.02em; color: var(--smp-text); }
      p { margin: 0; color: var(--smp-muted); font-size: 0.86rem; line-height: 1.45; }
      .hero-stock { display: grid; gap: 2px; text-align: end; padding: 10px 14px; border-radius: 10px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); }
      .hero-stock span { font-size: 0.72rem; font-weight: 800; text-transform: uppercase; color: var(--smp-muted); letter-spacing: 0.04em; }
      .hero-stock strong { font-size: 1.05rem; font-weight: 900; color: var(--smp-text); font-variant-numeric: tabular-nums; }

      .units-workspace { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(360px, 0.85fr); gap: var(--smp-space-4); align-items: start; }
      .live-preview-panel { padding: 18px; display: grid; gap: 16px; border-radius: 10px; position: sticky; top: 14px; }
      .panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
      .panel-head .eyebrow { display: block; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--smp-primary); }
      .panel-head h3 { margin: 2px 0 0; font-size: 1.05rem; }
      .lock-chip { padding: 3px 8px; border-radius: 6px; font-size: 0.72rem; font-weight: 800; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); color: var(--smp-muted); white-space: nowrap; }
      .lock-chip.locked { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }

      .section-caption { display: block; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--smp-muted); margin-bottom: 6px; }
      .chain-box { display: grid; gap: 6px; }
      .chain-equation { padding: 12px 14px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--smp-primary) 28%, var(--smp-border)); background: var(--smp-primary-soft); color: var(--smp-text); font-size: 0.92rem; font-weight: 850; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
      .chain-equation.muted { background: var(--smp-surface-soft); border-color: var(--smp-border); color: var(--smp-muted); font-weight: 700; }
      .chain-warning { padding: 8px 10px; border-radius: 8px; background: var(--smp-danger-soft); color: var(--smp-danger); font-size: 0.8rem; font-weight: 800; }

      .table-wrap { overflow-x: auto; border: 1px solid var(--smp-border); border-radius: 8px; }
      .equiv-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
      .equiv-table th { padding: 9px 10px; text-align: start; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; color: var(--smp-muted); background: var(--smp-surface-soft); border-bottom: 1px solid var(--smp-border); white-space: nowrap; }
      .equiv-table td { padding: 10px; border-bottom: 1px solid var(--smp-border-soft); vertical-align: middle; color: var(--smp-text); }
      .equiv-table tr:last-child td { border-bottom: 0; }
      .equiv-table tr.is-base td { background: color-mix(in srgb, var(--smp-primary-soft) 35%, transparent); }
      .equiv-table .num { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .unit-cell { display: inline-flex; align-items: center; gap: 6px; }
      .unit-icon-xs { width: 18px; height: 18px; object-fit: contain; flex-shrink: 0; }
      .unit-name { font-weight: 800; }
      .base-mark { padding: 1px 6px; border-radius: 4px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: 0.68rem; font-weight: 800; }
      .factor-chip { display: inline-flex; padding: 2px 6px; border-radius: 5px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); font-weight: 850; font-size: 0.76rem; color: var(--smp-primary); }
      .stock-cell { font-weight: 800; color: var(--smp-success); }
      .muted-cell { color: var(--smp-muted); }

      .rule-note { padding: 12px 14px; border-radius: 8px; background: var(--smp-surface-soft); border-inline-start: 3px solid var(--smp-primary); display: grid; gap: 4px; }
      .rule-note strong { font-size: 0.78rem; color: var(--smp-text); }
      .rule-note p { font-size: 0.8rem; }

      @media (max-width: 1180px) {
        .units-workspace { grid-template-columns: 1fr; }
        .live-preview-panel { position: static; }
      }
      @media (max-width: 760px) {
        .units-hero { grid-template-columns: 1fr; }
        .hero-stock { text-align: start; }
      }
    `,
  ],
})
export class ProductUnitsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly repository = inject(ProductRepository);
  private readonly translate = inject(TranslateService);
  private readonly session = inject(AuthSessionService);
  private readonly compositionService = inject(ProductCompositionService);
  readonly company = inject(CompanyService);
  readonly productImage = inject(ProductImageService);

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');

  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly draft = signal<UnitHierarchyDraftSnapshot | null>(null);

  readonly baseUnit = computed(() => toBackendUnit(
    this.draft()?.baseUnit ?? this.product()?.unitHierarchy?.baseUnit ?? 'PIECE',
  ));

  readonly baseUnitLabel = computed(() => this.translate.instant(unitKey(toUiUnit(this.baseUnit()))));

  readonly baseLocked = computed(() => {
    const snap = this.draft();
    if (snap) return snap.baseLocked;
    const p = this.product();
    return Boolean(p && ((p as any).stockQuantity > 0 || (p as any).quantiteStock > 0 || (p as any).hasStockHistory));
  });

  readonly previewValid = computed(() => this.draft()?.valid ?? true);
  readonly previewErrorCount = computed(() => this.draft()?.errorCount ?? 0);

  readonly stockQtyInBase = computed<number | null>(() => {
    const avail = this.draft()?.stockAvailability?.quantityInBase;
    if (avail != null && Number.isFinite(Number(avail))) return Number(avail);
    const p = this.product();
    const raw = (p as any)?.stockQuantity ?? (p as any)?.quantiteStock;
    return raw != null && Number.isFinite(Number(raw)) ? Number(raw) : null;
  });

  readonly equivalenceRows = computed<EquivalenceRow[]>(() => {
    const snap = this.draft();
    const hierarchy = this.product()?.unitHierarchy;
    const base = this.baseUnit();
    const rules = (snap?.rules ?? hierarchy?.rules ?? []).map((r) => ({
      fromUnit: toBackendUnit(r.fromUnit),
      toUnit: toBackendUnit(r.toUnit),
      factor: Number(r.factor),
    }));

    const unitSet = new Set<string>([base]);
    for (const rule of rules) {
      if (rule.fromUnit) unitSet.add(rule.fromUnit);
      if (rule.toUnit) unitSet.add(rule.toUnit);
    }

    const saleMap = snap?.salePrices ?? hierarchy?.salePricesExact ?? {};
    const purchaseMap = snap?.purchasePrices ?? hierarchy?.purchasePricesExact ?? {};
    const baseSalePrice = this.toNumberOrNull(this.product()?.salePrice);
    const baseStock = this.stockQtyInBase();

    const rows: EquivalenceRow[] = Array.from(unitSet).map((unit) => {
      const isBase = unit === base;
      const factor = isBase ? 1 : this.compositionService.getBaseFactor(rules, unit, base);
      const saleEntry = Object.entries(saleMap).find(([k]) => toBackendUnit(k) === unit)?.[1];
      const purchaseEntry = Object.entries(purchaseMap).find(([k]) => toBackendUnit(k) === unit)?.[1];
      const salePrice = isBase
        ? (this.toNumberOrNull(saleEntry) ?? baseSalePrice)
        : this.toNumberOrNull(saleEntry);
      const purchasePrice = this.toNumberOrNull(purchaseEntry);

      return {
        unit,
        label: this.translate.instant(unitKey(toUiUnit(unit))),
        icon: unitIcon(toUiUnit(unit)),
        factorToBase: factor != null && Number.isFinite(factor) && factor > 0 ? factor : null,
        isBase,
        salePrice,
        purchasePrice,
        convertedStockLabel: this.formatConvertedStock(baseStock, unit, factor, base),
      };
    });

    return rows.sort((a, b) => (b.factorToBase ?? 0) - (a.factorToBase ?? 0));
  });

  readonly chainEquation = computed<string>(() => {
    const rows = this.equivalenceRows().filter((r) => r.factorToBase != null && r.factorToBase > 0);
    if (rows.length <= 1) return '';
    const top = rows[0];
    if (!top || top.factorToBase == null) return '';
    return rows.map((row) => {
      const qty = Math.round((top.factorToBase! / row.factorToBase!) * 1000) / 1000;
      return `${qty} ${row.label}`;
    }).join(' = ');
  });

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

  onDraftSnapshot(snapshot: UnitHierarchyDraftSnapshot): void {
    this.draft.set(snapshot);
  }

  applyHierarchyUpdate(hierarchy: ProductUnitHierarchy): void {
    const current = this.product();
    if (!current) return;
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

  readonly trackByUnit = (_i: number, row: EquivalenceRow) => row.unit;

  private formatConvertedStock(baseStock: number | null, unit: string, factor: number | null, base: string): string {
    if (baseStock === null) return '—';
    if (!factor || factor <= 0) return '—';
    const baseLabel = this.translate.instant(unitKey(toUiUnit(base)));
    const label = this.translate.instant(unitKey(toUiUnit(unit)));
    if (unit === base || factor === 1) {
      return `${this.formatQty(baseStock)} ${baseLabel}`;
    }
    const whole = Math.floor(baseStock / factor);
    const rem = Math.round((baseStock - whole * factor) * 1000) / 1000;
    if (whole === 0) return `0 ${label} (${this.formatQty(baseStock)} ${baseLabel})`;
    return rem > 0
      ? `${whole} ${label} + ${this.formatQty(rem)} ${baseLabel}`
      : `${whole} ${label}`;
  }

  private formatQty(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/\.?0+$/, '');
  }

  private toNumberOrNull(value: unknown): number | null {
    if (value == null || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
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
