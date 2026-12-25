import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, forkJoin, of } from 'rxjs';
import { SmpRole } from '../core/models/smp.types';
import { WORKSPACES } from '../core/navigation/workspaces.config';
import { ApiUrlService } from '../core/services/api-url.service';

interface PaletteItem {
  id: string;
  group: 'actions' | 'navigation' | 'products' | 'purchases' | 'suppliers';
  title: string;
  subtitle?: string;
  route: string;
  badge?: string;
}

@Component({
  selector: 'app-smp-command-palette',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cp-root" *ngIf="open" role="dialog" aria-modal="true" [attr.aria-label]="'workspaces.palette.title' | translate">
      <div class="cp-backdrop" (click)="closePalette()" aria-hidden="true"></div>
      <div class="cp-dialog">
        <div class="cp-input-row">
          <svg class="cp-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            #searchInput
            type="text"
            class="cp-input"
            [ngModel]="query()"
            (ngModelChange)="onQueryChange($event)"
            [placeholder]="'workspaces.palette.placeholder' | translate"
            autocomplete="off"
          />
          <kbd class="cp-kbd">Esc</kbd>
        </div>

        <div class="cp-results" role="listbox">
          <div class="cp-empty" *ngIf="!visibleItems().length">
            {{ 'workspaces.palette.empty' | translate }}
          </div>

          <ng-container *ngFor="let grp of groupedItems()">
            <div class="cp-group-label">{{ ('workspaces.palette.group_' + grp.group) | translate }}</div>
            <button
              *ngFor="let item of grp.items"
              type="button"
              class="cp-item"
              [class.selected]="selectedId() === item.id"
              (mouseenter)="selectedId.set(item.id)"
              (click)="selectItem(item)"
              role="option"
              [attr.aria-selected]="selectedId() === item.id"
            >
              <div class="cp-item-main">
                <strong>{{ item.title }}</strong>
                <small *ngIf="item.subtitle">{{ item.subtitle }}</small>
              </div>
              <span class="cp-item-badge" *ngIf="item.badge">{{ item.badge }}</span>
              <svg class="cp-enter-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
                <polyline points="9 10 4 15 9 20" />
                <path d="M20 4v7a4 4 0 0 1-4 4H4" />
              </svg>
            </button>
          </ng-container>
        </div>

        <footer class="cp-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> {{ 'workspaces.palette.hint_move' | translate }}</span>
          <span><kbd>↵</kbd> {{ 'workspaces.palette.hint_open' | translate }}</span>
          <span><kbd>Ctrl</kbd>+<kbd>K</kbd> {{ 'workspaces.palette.hint_toggle' | translate }}</span>
        </footer>
      </div>
    </div>
  `,
  styles: [`
    .cp-root { position: fixed; inset: 0; z-index: 500; display: grid; justify-items: center; align-items: start; padding-top: min(14vh, 110px); }
    .cp-backdrop { position: absolute; inset: 0; background: rgba(15, 23, 42, 0.38); backdrop-filter: blur(2px); }
    .cp-dialog {
      position: relative; z-index: 1;
      width: min(92vw, 600px);
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      border-radius: var(--smp-radius-lg);
      box-shadow: var(--smp-shadow-xl);
      overflow: hidden;
      display: grid;
      max-height: 74vh;
      grid-template-rows: auto minmax(0, 1fr) auto;
    }
    .cp-input-row { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--smp-border); }
    .cp-search-icon { color: var(--smp-primary); flex: 0 0 auto; }
    .cp-input { flex: 1; border: none; background: transparent; color: var(--smp-text); font: inherit; font-size: .95rem; outline: none; min-width: 0; }
    .cp-kbd, .cp-footer kbd {
      display: inline-grid; place-items: center; min-width: 22px; height: 20px; padding: 0 5px;
      font-family: inherit; font-size: .66rem; font-weight: 700;
      color: var(--smp-muted); background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border); border-radius: 5px;
    }
    .cp-results { overflow-y: auto; padding: 6px; display: grid; gap: 2px; align-content: start; }
    .cp-group-label { padding: 8px 10px 4px; font-size: .66rem; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; color: var(--smp-muted); }
    .cp-item {
      width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 10px;
      padding: 8px 10px; border: 1px solid transparent; border-radius: var(--smp-radius-sm);
      background: transparent; color: var(--smp-text); text-align: start; cursor: pointer;
    }
    .cp-item.selected { background: var(--smp-primary-soft); border-color: color-mix(in srgb, var(--smp-primary) 22%, transparent); }
    .cp-item-main { min-width: 0; display: grid; gap: 1px; }
    .cp-item-main strong { font-size: .86rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cp-item-main small { font-size: .74rem; color: var(--smp-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cp-item-badge { padding: 2px 7px; border-radius: 999px; font-size: .68rem; font-weight: 700; background: var(--smp-muted-soft); color: var(--smp-text-secondary); }
    .cp-enter-icon { color: var(--smp-muted); opacity: 0; }
    .cp-item.selected .cp-enter-icon { opacity: 1; color: var(--smp-primary); }
    .cp-empty { padding: 28px 16px; text-align: center; color: var(--smp-muted); font-size: .86rem; }
    .cp-footer { display: flex; flex-wrap: wrap; gap: 14px; padding: 8px 14px; border-top: 1px solid var(--smp-border); background: var(--smp-surface-soft); font-size: .72rem; color: var(--smp-muted); }
    .cp-footer span { display: inline-flex; align-items: center; gap: 4px; }
  `],
})
export class SmpCommandPaletteComponent implements OnChanges {
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  @Input() open = false;
  @Input() role: SmpRole | null = null;
  @Output() readonly close = new EventEmitter<void>();
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  readonly query = signal('');
  readonly selectedId = signal<string>('');
  private readonly loaded = signal(false);
  private readonly dynamicItems = signal<PaletteItem[]>([]);

  private readonly staticItems = computed<PaletteItem[]>(() => {
    const role = this.role;
    const list: PaletteItem[] = [
      { id: 'act-sale', group: 'actions', title: this.translate.instant('workspaces.entreprise.cta_new_sale'), subtitle: '/app/invoices/sale', route: '/app/invoices/sale', badge: 'Action' },
    ];
    if (role === 'ADMIN') {
      list.push(
        { id: 'act-po', group: 'actions', title: this.translate.instant('workspaces.entreprise.cta_new_purchase'), subtitle: '/app/stock/receiving/new', route: '/app/stock/receiving/new', badge: 'Action' },
        { id: 'act-comp', group: 'actions', title: this.translate.instant('workspaces.stock.nav.composition'), subtitle: '/app/products/composition', route: '/app/products/composition' },
        { id: 'act-sage', group: 'actions', title: this.translate.instant('workspaces.dataExchange.nav.sage'), subtitle: '/app/data-exchange/sage', route: '/app/data-exchange/sage' },
      );
    }
    list.push({ id: 'nav-home', group: 'navigation', title: this.translate.instant('workspaces.hub.home_nav'), subtitle: '/app/home', route: '/app/home' });
    for (const ws of WORKSPACES) {
      if (!role || !ws.roles.includes(role)) continue;
      for (const item of ws.navItems) {
        if (!item.roles.includes(role)) continue;
        list.push({
          id: `nav-${item.id}`,
          group: 'navigation',
          title: this.translate.instant(item.labelKey),
          subtitle: this.translate.instant(ws.labelKey),
          route: item.route,
        });
      }
    }
    return list;
  });

  readonly visibleItems = computed<PaletteItem[]>(() => {
    const q = this.query().trim().toLowerCase();
    const all = [...this.staticItems(), ...this.dynamicItems()];
    if (!q) return all.slice(0, 14);
    return all.filter((i) => `${i.title} ${i.subtitle ?? ''} ${i.route}`.toLowerCase().includes(q)).slice(0, 18);
  });

  readonly groupedItems = computed(() => {
    const order: PaletteItem['group'][] = ['actions', 'navigation', 'products', 'purchases', 'suppliers'];
    const items = this.visibleItems();
    return order
      .map((group) => ({ group, items: items.filter((i) => i.group === group) }))
      .filter((g) => g.items.length > 0);
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['open']?.currentValue) {
      this.query.set('');
      this.ensureDataLoaded();
      setTimeout(() => {
        this.searchInput?.nativeElement.focus();
        const first = this.visibleItems()[0];
        if (first) this.selectedId.set(first.id);
      }, 20);
    }
  }

  onQueryChange(val: string): void {
    this.query.set(val);
    const first = this.visibleItems()[0];
    this.selectedId.set(first?.id ?? '');
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (!this.open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closePalette();
      return;
    }
    const items = this.visibleItems();
    if (!items.length) return;
    const idx = Math.max(0, items.findIndex((i) => i.id === this.selectedId()));
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.selectedId.set(items[(idx + 1) % items.length].id);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.selectedId.set(items[(idx - 1 + items.length) % items.length].id);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.selectItem(items[idx] ?? items[0]);
    }
  }

  selectItem(item: PaletteItem): void {
    this.closePalette();
    void this.router.navigateByUrl(item.route);
  }

  closePalette(): void {
    this.close.emit();
  }

  private ensureDataLoaded(): void {
    if (this.loaded()) return;
    this.loaded.set(true);
    const isAdmin = this.role === 'ADMIN';
    forkJoin({
      products: this.http.get<{ content?: Array<{ id: string; nom: string; sku: string }> }>(this.api.url('/produits?page=0&pageSize=30')).pipe(catchError(() => of({ content: [] }))),
      pos: isAdmin
        ? this.http.get<{ content?: Array<{ id: string; supplierName?: string; status: string }> }>(this.api.url('/admin/procurement/purchase-orders?page=0&pageSize=20')).pipe(catchError(() => of({ content: [] })))
        : of({ content: [] }),
      suppliers: isAdmin
        ? this.http.get<{ content?: Array<{ id: string; name: string; code?: string }> }>(this.api.url('/admin/procurement/suppliers?page=0&pageSize=20')).pipe(catchError(() => of({ content: [] })))
        : of({ content: [] }),
    }).subscribe(({ products, pos, suppliers }) => {
      const next: PaletteItem[] = [];
      for (const p of products.content ?? []) {
        next.push({ id: `prod-${p.id}`, group: 'products', title: p.nom, subtitle: p.sku, route: `/app/products/${p.id}`, badge: 'Produit' });
      }
      for (const po of pos.content ?? []) {
        next.push({ id: `po-${po.id}`, group: 'purchases', title: po.id, subtitle: po.supplierName ?? '', route: `/app/stock/receiving/${po.id}`, badge: po.status });
      }
      for (const s of suppliers.content ?? []) {
        next.push({ id: `sup-${s.id}`, group: 'suppliers', title: s.name, subtitle: s.code ?? '', route: '/app/admin/suppliers', badge: 'Fournisseur' });
      }
      this.dynamicItems.set(next);
    });
  }
}
