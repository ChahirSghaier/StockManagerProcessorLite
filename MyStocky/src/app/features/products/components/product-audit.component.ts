import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Input, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { CurrencyService } from '../../../core/services/currency.service';
import { ProductAuditService } from '../services/product-audit.service';
import { ProductAuditEvent } from '../models/product-audit.model';
import { toUiUnit } from '../models/product.model';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';

@Component({
  selector: 'app-product-audit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, KpiCardComponent, TranslatePipe],
  template: `
    <section class="audit-root">
      <div class="kpi-strip" *ngIf="service.summary() as s">
        <app-kpi-card [label]="t_total_in()" [value]="s.totalIn.toString()" [hint]="t_total_in_hint()" trend="IN" tone="success" />
        <app-kpi-card [label]="t_total_out()" [value]="s.totalOut.toString()" [hint]="t_total_out_hint()" trend="OUT" tone="danger" />
        <app-kpi-card [label]="t_net_stock()" [value]="s.netStock.toString()" [hint]="t_net_stock_hint()" trend="NET" tone="primary" />
        <app-kpi-card [label]="t_linked_invoices()" [value]="s.linkedInvoices.toString()" [hint]="t_linked_invoices_hint()" trend="DOC" tone="violet" />
        <app-kpi-card [label]="t_movements()" [value]="s.movementCount.toString()" [hint]="t_movements_hint()" trend="ALL" tone="warning" />
      </div>

      <div class="filter-row">
        <select [ngModel]="filterType()" (ngModelChange)="filterType.set($event)">
          <option value="all">{{ t_filter_all() }}</option>
          <option value="IN">{{ t_filter_in() }}</option>
          <option value="OUT">{{ t_filter_out() }}</option>
          <option value="TRANSFER">{{ t_filter_transfer() }}</option>
          <option value="ADJUSTMENT">{{ t_filter_adjustment() }}</option>
          <option value="INVOICE">{{ t_filter_invoice() }}</option>
        </select>
        <input type="date" [value]="filterDateFrom()" (change)="filterDateFrom.set($any($event.target).value)" [placeholder]="t_date_from()" />
        <input type="date" [value]="filterDateTo()" (change)="filterDateTo.set($any($event.target).value)" [placeholder]="t_date_to()" />
        <button type="button" class="audit-refresh" (click)="service.refresh()">⟳</button>
      </div>

      <div class="event-list" *ngIf="filteredEvents().length; else emptyState">
        <article class="event-row" *ngFor="let event of filteredEvents(); trackBy: trackByIndex">
          <div class="event-marker" [class]="markerClass(event)"></div>
          <div class="event-body">
            <div class="event-head">
              <b class="event-type-badge" [class]="typeClass(event)">{{ eventLabel(event) }}</b>
              <span class="event-date">{{ event.createdAt | date:'short' }}</span>
            </div>
            <div class="event-detail">
              <span *ngIf="event.quantity !== undefined"><strong>{{ event.quantity }}</strong> {{ ('products.unit.' + toUiUnit(event.unit ?? 'PIECE')) | translate }}</span>
              <span *ngIf="event.source || event.destination">
                {{ event.source || '—' }} → {{ event.destination || '—' }}
              </span>
              <span *ngIf="event.performedBy">{{ event.performedBy }}</span>
            </div>
            <div class="event-foot" *ngIf="event.referenceNumber || event.notes">
              <a *ngIf="event.referenceNumber" [routerLink]="invoiceRoute(event)" class="event-ref">
                {{ event.referenceType || translate.instant('products.audit.invoice') }} {{ event.referenceNumber }}
              </a>
              <small *ngIf="event.notes" class="event-notes">{{ event.notes }}</small>
            </div>
          </div>
          <div class="event-qty" [class.positive]="isInbound(event)" [class.negative]="isOutbound(event)">
            {{ isInbound(event) ? '+' : isOutbound(event) ? '-' : '' }}{{ event.quantity ?? 0 }}
          </div>
        </article>
      </div>

      <div class="event-pagination" *ngIf="service.events().length > 0">
        <small>{{ service.events().length }} {{ t_events() }}</small>
      </div>

      <ng-template #emptyState>
        <div class="empty-state"><p>{{ t_empty() }}</p></div>
      </ng-template>
    </section>
  `,
  styles: [`
    .audit-root{display:grid;gap:20px}
    .kpi-strip{display:grid;grid-template-columns:repeat(5,1fr);gap:14px}
    .filter-row{display:flex;gap:var(--smp-space-3);flex-wrap:wrap;align-items:center}
    .filter-row select,.filter-row input{padding:10px 14px;border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface-soft);color:var(--smp-text);font-size:var(--smp-text-base);outline:0}
    .filter-row select:focus,.filter-row input:focus{border-color:var(--smp-primary)}
    .audit-refresh{padding:var(--smp-space-2) var(--smp-space-4);border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface-soft);cursor:pointer;font-size:1.1rem}
    .audit-refresh:hover{background:var(--smp-primary-soft);border-color:var(--smp-primary)}
    .event-list{display:grid;gap:8px}
    .event-row{display:grid;grid-template-columns:auto 1fr auto;gap:14px;padding:14px 16px;border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface-raised)}
    .event-row:hover{border-color:var(--smp-primary-soft)}
    .event-marker{width:4px;border-radius:999px;flex-shrink:0}
    .event-marker.in,.event-marker.entree,.event-marker.initialization{background:var(--smp-success)}
    .event-marker.out,.event-marker.sortie{background:var(--smp-danger)}
    .event-marker.transfer,.event-marker.transfert{background:var(--smp-primary)}
    .event-marker.adjustment{background:var(--smp-warning)}
    .event-marker.invoice{background:var(--smp-violet)}
    .event-body{display:grid;gap:6px;min-width:0}
    .event-head{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .event-type-badge{font-size:var(--smp-text-xs);font-weight:900;padding:3px 8px;border-radius:999px;text-transform:uppercase;letter-spacing:.03em}
    .event-type-badge.in,.event-type-badge.entree,.event-type-badge.initialization{background:var(--smp-success-soft);color:var(--smp-success)}
    .event-type-badge.out,.event-type-badge.sortie{background:var(--smp-danger-soft);color:var(--smp-danger)}
    .event-type-badge.transfer,.event-type-badge.transfert{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .event-type-badge.adjustment{background:var(--smp-warning-soft);color:var(--smp-warning)}
    .event-type-badge.invoice{background:var(--smp-violet-soft);color:var(--smp-violet)}
    .event-date{font-size:var(--smp-text-sm);color:var(--smp-muted);font-weight:800}
    .event-detail{display:flex;gap:14px;flex-wrap:wrap;font-size:.85rem;color:var(--smp-text)}
    .event-detail strong{font-weight:900}
    .event-foot{display:flex;gap:10px;flex-wrap:wrap}
    .event-ref{font-size:var(--smp-text-sm);color:var(--smp-primary);font-weight:850;text-decoration:none}
    .event-ref:hover{text-decoration:underline}
    .event-notes{font-size:.75rem;color:var(--smp-muted)}
    .event-qty{font-size:1.1rem;font-weight:900;letter-spacing:-.04em;align-self:center;padding:4px 10px;border-radius:10px;background:var(--smp-surface-soft)}
    .event-qty.positive{color:var(--smp-success)}
    .event-qty.negative{color:var(--smp-danger)}
    .event-pagination{padding:8px 0;text-align:center;color:var(--smp-muted);font-size:.82rem}
    .empty-state{padding:40px;text-align:center;color:var(--smp-muted);border:2px dashed var(--smp-border);border-radius:18px}
    @media(max-width:900px){.kpi-strip{grid-template-columns:repeat(3,1fr)}}
    @media(max-width:640px){.kpi-strip{grid-template-columns:1fr}}
  `],
})
export class ProductAuditComponent {
  readonly trackByIndex = (i: number) => i;
  readonly service = inject(ProductAuditService);
  readonly currencySvc = inject(CurrencyService);
  readonly translate = inject(TranslateService);
  readonly toUiUnit = toUiUnit;

  readonly t_total_in = computed(() => { this.langTick(); return this.translate.instant('products.audit.total_in'); });
  readonly t_total_in_hint = computed(() => { this.langTick(); return this.translate.instant('products.audit.total_in_hint'); });
  readonly t_total_out = computed(() => { this.langTick(); return this.translate.instant('products.audit.total_out'); });
  readonly t_total_out_hint = computed(() => { this.langTick(); return this.translate.instant('products.audit.total_out_hint'); });
  readonly t_net_stock = computed(() => { this.langTick(); return this.translate.instant('products.audit.net_stock'); });
  readonly t_net_stock_hint = computed(() => { this.langTick(); return this.translate.instant('products.audit.net_stock_hint'); });
  readonly t_linked_invoices = computed(() => { this.langTick(); return this.translate.instant('products.audit.linked_invoices'); });
  readonly t_linked_invoices_hint = computed(() => { this.langTick(); return this.translate.instant('products.audit.linked_invoices_hint'); });
  readonly t_movements = computed(() => { this.langTick(); return this.translate.instant('products.audit.movements'); });
  readonly t_movements_hint = computed(() => { this.langTick(); return this.translate.instant('products.audit.movements_hint'); });
  readonly t_filter_all = computed(() => { this.langTick(); return this.translate.instant('products.audit.filter_all'); });
  readonly t_filter_in = computed(() => { this.langTick(); return this.translate.instant('products.audit.filter_in'); });
  readonly t_filter_out = computed(() => { this.langTick(); return this.translate.instant('products.audit.filter_out'); });
  readonly t_filter_transfer = computed(() => { this.langTick(); return this.translate.instant('products.audit.filter_transfer'); });
  readonly t_filter_adjustment = computed(() => { this.langTick(); return this.translate.instant('products.audit.filter_adjustment'); });
  readonly t_filter_invoice = computed(() => { this.langTick(); return this.translate.instant('products.audit.filter_invoice'); });
  readonly t_date_from = computed(() => { this.langTick(); return this.translate.instant('products.audit.date_from'); });
  readonly t_date_to = computed(() => { this.langTick(); return this.translate.instant('products.audit.date_to'); });
  readonly t_events = computed(() => { this.langTick(); return this.translate.instant('products.audit.events'); });
  readonly t_empty = computed(() => { this.langTick(); return this.translate.instant('products.audit.empty'); });

  private pid = signal<string | null>(null);
  @Input() set productId(value: string | null | undefined) {
    this.pid.set(value ?? null);
  }

  readonly filterType = signal<string>('all');
  readonly filterDateFrom = signal<string>('');
  readonly filterDateTo = signal<string>('');

  readonly filteredEvents = signal<ProductAuditEvent[]>([]);
  private readonly langTick = signal(0);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.langTick.update(v => v + 1));
    effect(() => {
      const id = this.pid();
      if (id) this.service.load(id);
    }, { allowSignalWrites: true });
    effect(() => {
      const all = this.service.events();
      const type = this.filterType();
      const from = this.filterDateFrom();
      const to = this.filterDateTo();
      this.filteredEvents.set(this.applyFilter(all, type, from, to));
    }, { allowSignalWrites: true });
  }

  private applyFilter(events: ProductAuditEvent[], type: string, from: string, to: string): ProductAuditEvent[] {
    return events.filter((e) => {
      if (type !== 'all') {
        if (type === 'INVOICE' && !e.referenceId && !e.referenceNumber) return false;
        if (type !== 'INVOICE' && this.normalizeType(e.movementType) !== type) return false;
      }
      if (from && e.createdAt < from) return false;
      if (to && e.createdAt > to) return false;
      return true;
    });
  }

  eventLabel(event: ProductAuditEvent): string {
    if (event.referenceNumber || event.referenceId) return event.referenceType || this.translate.instant('products.audit.invoice');
    return event.movementType ?? this.translate.instant('products.audit.movement');
  }
  markerClass(event: ProductAuditEvent): string {
    if (event.referenceId || event.referenceNumber) return 'invoice';
    return this.normalizeType(event.movementType).toLowerCase();
  }
  typeClass(event: ProductAuditEvent): string {
    if (event.referenceId || event.referenceNumber) return 'invoice';
    return this.normalizeType(event.movementType).toLowerCase();
  }
  isInbound(event: ProductAuditEvent): boolean {
    const t = this.normalizeType(event.movementType);
    return t === 'IN' || t === 'INITIALIZATION';
  }
  isOutbound(event: ProductAuditEvent): boolean {
    const t = this.normalizeType(event.movementType);
    return t === 'OUT' || t === 'SORTIE';
  }
  invoiceRoute(event: ProductAuditEvent): (string | number)[] {
    if (!event.referenceId) return ['/app/invoices/history'];
    const prefix = event.referenceType === 'VENTE' ? 'sale' : 'history';
    return ['/app/invoices', prefix, event.referenceId];
  }
  private normalizeType(type: string | undefined): string {
    if (!type) return 'MOVEMENT';
    const u = type.toUpperCase();
    if (u === 'ENTREE') return 'IN';
    if (u === 'SORTIE') return 'OUT';
    if (u === 'TRANSFERT') return 'TRANSFER';
    if (u === 'INITIALISATION') return 'INITIALIZATION';
    return u;
  }
}
