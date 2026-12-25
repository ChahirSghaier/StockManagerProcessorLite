import { CommonModule } from '@angular/common';
import { Component, computed, effect, EffectRef, inject, Injector, Input, OnInit, signal, untracked } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { StockMovementStore } from '@stores/stock-movement.store';
import { StockMovement, StockMovementFilter } from '@models/stock.model';
import { matchesPeriod, matchesSource } from '../../utils/stock-utils';
import { normalizeUnit, unitKey } from '../../../products/models/product.model';

export interface MovementContext {
  location?: string;
  period?: string;
  source?: string;
}

interface MovementConfig {
  label: string;
  color: string;
}

interface GroupedMovements {
  dateLabel: string;
  movements: StockMovement[];
}

function qtySign(type?: string, qty?: number): string {
  if (qty == null) return '—';
  if (type === 'OUT' || type === 'SORTIE' || type === 'TRANSFER' || type === 'TRANSFERT') {
    return `-${Math.abs(qty)}`;
  }
  if (type === 'ADJUSTMENT') {
    return qty >= 0 ? `+${qty}` : `${qty}`;
  }
  return `+${Math.abs(qty)}`;
}

@Component({
  selector: 'app-product-movements-view',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  providers: [StockMovementStore],
  template: `
    <div class="timeline">
      <ng-container *ngIf="!loading(); else loadingTpl">
        <ng-container *ngIf="groups().length > 0; else emptyTpl">
          <div class="timeline-group" *ngFor="let group of groups()">
            <div class="timeline-date-separator">
              <span>{{ group.dateLabel }}</span>
            </div>
            <div class="timeline-card" *ngFor="let m of group.movements">
              <div class="timeline-card-left">
                <span class="mvt-pill" [style.background]="cfg(m.type).color">{{ cfg(m.type).label }}</span>
              </div>
              <div class="timeline-card-body">
                <div class="mvt-top">
                  <span class="mvt-qty" [style.color]="cfg(m.type).color">{{ qtySign(m.type, m.quantite) }} <span *ngIf="m.unite">{{ ('products.unit.' + normalizeUnit(m.unite)) | translate }}</span></span>
                  <span class="mvt-time">{{ formatRelativeTime(m.createdAt!) }}</span>
                </div>
                <div class="mvt-detail">
                  <span class="mvt-ref" *ngIf="m.referenceNumber">{{ m.referenceNumber }}</span>
                  <span class="mvt-performer" *ngIf="m.performedBy">{{ m.performedBy }}</span>
                </div>
                <div class="mvt-location">
                  <span *ngIf="m.localisationSource">{{ m.localisationSource }}</span>
                  <span *ngIf="m.localisationDestination && m.localisationDestination !== m.localisationSource">
                    → {{ m.localisationDestination }}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div class="load-more" *ngIf="hasMore()">
            <button class="smp-action-secondary" type="button" (click)="loadNextPage()" [disabled]="loading()">
              {{ loading() ? ('products.detail.movements.loading_more' | translate) : ('products.detail.movements.load_more' | translate) }}
            </button>
          </div>
        </ng-container>
      </ng-container>

      <ng-template #loadingTpl>
        <div class="timeline-empty">{{ 'products.detail.movements.loading' | translate }}</div>
      </ng-template>
      <ng-template #emptyTpl>
        <div class="timeline-empty">{{ 'products.detail.movements.empty' | translate }}</div>
      </ng-template>
    </div>
  `,
  styles: [`
    .timeline { max-width: 680px }
    .timeline-date-separator { display:flex; align-items:center; gap:12px; margin:24px 0 12px; font-size:.78rem; font-weight:700; text-transform:uppercase; letter-spacing:.05em; color:var(--smp-muted) }
    .timeline-date-separator::after { content:''; flex:1; height:1px; background:var(--smp-border-soft) }
    .timeline-card { display:flex; gap:14px; padding:14px 16px; margin-bottom:8px; background:var(--smp-surface); border-radius:12px; border:1px solid var(--smp-border-soft); transition:box-shadow .15s }
    .timeline-card:hover { box-shadow:0 1px 4px rgba(0,0,0,.06) }
    .timeline-card-left { flex-shrink:0; padding-top:2px }
    .mvt-pill { display:inline-block; padding:3px 10px; border-radius:20px; font-size:.7rem; font-weight:700; color:#fff; white-space:nowrap }
    .timeline-card-body { flex:1; min-width:0; display:grid; gap:4px }
    .mvt-top { display:flex; justify-content:space-between; align-items:baseline; gap:8px }
    .mvt-qty { font-size:1.1rem; font-weight:800; letter-spacing:-.02em }
    .mvt-time { font-size:.78rem; color:var(--smp-muted); white-space:nowrap }
    .mvt-detail { display:flex; gap:8px; font-size:.82rem; color:var(--smp-muted) }
    .mvt-detail > :not(:last-child)::after { content:'·'; margin-inline-start:8px; color:var(--smp-border-strong) }
    .mvt-location { font-size:.82rem; color:var(--smp-muted) }
    .load-more { display:grid; place-items:center; margin-top:20px }
    .timeline-empty { display:grid; place-items:center; min-height:160px; color:var(--smp-muted); font-size:.9rem }
  `],
})
export class ProductMovementsViewComponent implements OnInit {
  @Input() productId!: string;

  private readonly contextSignal = signal<MovementContext | undefined>(undefined);
  @Input()
  set context(value: MovementContext | undefined) {
    this.contextSignal.set(value);
  }
  get context(): MovementContext | undefined {
    return this.contextSignal();
  }

  private readonly stockMovementStore = inject(StockMovementStore);
  private readonly injector = inject(Injector);
  private readonly translate = inject(TranslateService);

  readonly loading = this.stockMovementStore.loading;
  private readonly allMovements = signal<StockMovement[]>([]);
  private currentPage = 0;
  private readonly hasMorePages = signal(false);
  private storeEffect: EffectRef | null = null;

  readonly qtySign = qtySign;
  readonly normalizeUnit = normalizeUnit;

  private matchesContext(m: StockMovement): boolean {
    const ctx = this.contextSignal();
    if (!ctx) return true;
    if (ctx.location) {
      const loc = ctx.location.toLowerCase();
      const src = (m.localisationSource ?? '').toLowerCase();
      const dst = (m.localisationDestination ?? '').toLowerCase();
      if (src !== loc && dst !== loc) return false;
    }
    if (ctx.period && !matchesPeriod(m.createdAt, ctx.period)) return false;
    if (ctx.source && !matchesSource(m, ctx.source)) return false;
    return true;
  }

  private readonly MOVEMENT_VARS: Record<string, string> = {
    INITIALIZATION: '--smp-violet',
    IN: '--smp-success',
    ENTREE: '--smp-success',
    OUT: '--smp-danger',
    SORTIE: '--smp-danger',
    TRANSFER: '--smp-warning',
    TRANSFERT: '--smp-warning',
    ADJUSTMENT: '--smp-primary',
  };

  private resolveCSSVar(varname: string, fallback = '#6B7280'): string {
    return getComputedStyle(document.documentElement).getPropertyValue(varname).trim() || fallback;
  }

  private readonly TYPE_I18N_MAP: Record<string, string> = {
    INITIALIZATION: 'products.detail.movements.label_init',
    IN: 'products.detail.movements.label_in',
    ENTREE: 'products.detail.movements.label_in',
    OUT: 'products.detail.movements.label_out',
    SORTIE: 'products.detail.movements.label_out',
    TRANSFER: 'products.detail.movements.label_transfer',
    TRANSFERT: 'products.detail.movements.label_transfer',
    ADJUSTMENT: 'products.detail.movements.label_adjustment',
  };

  movementLabel(type: string): string {
    const key = this.TYPE_I18N_MAP[type];
    if (key) return this.translate.instant(key);
    return this.translate.instant('products.detail.movements.label_fallback', { type: type || '—' });
  }

  movementColor(type: string): string {
    const varName = this.MOVEMENT_VARS[type ?? ''];
    if (varName) return this.resolveCSSVar(varName);
    return '#6B7280';
  }

  cfg(type?: string): MovementConfig {
    const t = type ?? '';
    return { label: this.movementLabel(t), color: this.movementColor(t) };
  }

  formatRelativeTime(dateStr: string): string {
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return this.translate.instant('products.detail.movements.time_now');
    if (diffMin < 60) return this.translate.instant('products.detail.movements.time_min', { min: diffMin });
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return this.translate.instant('products.detail.movements.time_hour', { h: diffH });
    const diffD = Math.floor(diffH / 24);
    if (diffD < 7) return this.translate.instant('products.detail.movements.time_day', { d: diffD });
    const locale = this.translate.currentLang || 'fr';
    return date.toLocaleDateString(locale);
  }

  dateGroupLabel(dateStr: string): string {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today.getTime() - 86400000);
    const date = new Date(dateStr);
    const dateDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (dateDay.getTime() === today.getTime()) return this.translate.instant('products.detail.movements.group_today');
    if (dateDay.getTime() === yesterday.getTime()) return this.translate.instant('products.detail.movements.group_yesterday');
    const locale = this.translate.currentLang || 'fr';
    return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  readonly groups = computed((): GroupedMovements[] => {
    const list = this.allMovements().filter((m) => this.matchesContext(m));
    if (!list.length) return [];
    const map = new Map<string, StockMovement[]>();
    for (const m of list) {
      const key = this.dateGroupLabel(m.createdAt ?? '');
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
    return Array.from(map.entries()).map(([dateLabel, movements]) => ({ dateLabel, movements }));
  });

  readonly hasMore = computed(() => this.hasMorePages());

  ngOnInit(): void {
    this.loadInitialPage();
    this.storeEffect = effect(() => {
      const page = this.stockMovementStore.movements();
      untracked(() => {
        if (!page.content.length) return;
        if (this.currentPage === 0) {
          this.allMovements.set([...page.content]);
        } else {
          this.allMovements.update((prev) => [...prev, ...page.content]);
        }
        this.hasMorePages.set(page.hasNext);
      });
    }, { injector: this.injector });
  }

  loadNextPage(): void {
    if (!this.hasMorePages() || this.loading()) return;
    this.currentPage++;
    this.stockMovementStore.loadProductMovements(this.productId, { page: this.currentPage, size: 20 });
  }

  private loadInitialPage(): void {
    this.currentPage = 0;
    this.allMovements.set([]);
    this.hasMorePages.set(false);
    this.stockMovementStore.loadProductMovements(this.productId, { page: 0, size: 20 });
  }
}
