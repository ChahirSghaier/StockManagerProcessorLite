import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { StockBalanceStore } from '../../stores/stock-balance.store';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { KpiCardComponent } from '../../../../shared/ui/kpi-card.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { SmpButtonComponent } from '../../../../shared/ui/smp-button.component';

@Component({
  selector: 'app-stock-dashboard-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    PageHeaderComponent, KpiCardComponent,
    SkeletonListComponent, ErrorStateComponent, EmptyStateComponent, SmpButtonComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="(isAdmin() ? 'stock.dashboard.eyebrow_admin' : 'stock.dashboard.eyebrow_agent') | translate"
      [title]="'stock.dashboard.title' | translate"
      [description]="(isAdmin() ? 'stock.dashboard.desc_admin' : 'stock.dashboard.desc_agent') | translate"
    >
      <button smpButton variant="secondary" type="button" [loading]="store.loading()" [disabled]="store.loading()" (click)="store.refresh()">
        {{ 'stock.dashboard.refresh' | translate }}
      </button>
    </app-page-header>

    <app-skeleton-list *ngIf="store.loading()" [rows]="3" />
    <app-error-state
      *ngIf="!store.loading() && store.error()"
      [title]="'stock.dashboard.empty_loc_title' | translate"
      [description]="store.error()!"
      [retryLabel]="'error.retry_btn' | translate"
      (retry)="store.load()"
    />

    <ng-container *ngIf="!store.loading() && !store.error()">
      <app-error-state
        *ngIf="store.summaryError() as msg"
        [title]="'error.default_title' | translate"
        [description]="msg"
        [retryLabel]="'error.retry_btn' | translate"
        (retry)="store.load()"
      />
      <app-empty-state
        *ngIf="!store.summaryError() && !store.summary()"
        icon="LOC"
        [title]="'stock.dashboard.empty_loc_title' | translate"
        [description]="'stock.dashboard.empty_loc_desc' | translate"
      />
      <ng-container *ngIf="!store.summaryError() && store.summary() as s">
        <div class="kpi-row">
          <app-kpi-card
            [label]="'stock.dashboard.kpi_products' | translate"
            [value]="s.totalProducts"
            [hint]="'stock.dashboard.kpi_products_hint' | translate"
            tone="primary"
            link="/app/products"
          />
          <app-kpi-card
            [label]="'stock.dashboard.summary_movements' | translate"
            [value]="s.totalQuantity"
            [hint]="'stock.dashboard.summary_visible' | translate"
            tone="success"
            link="/app/causal/timeline"
          />
          <app-kpi-card
            [label]="'stock.dashboard.kpi_locations' | translate"
            [value]="s.locationsCount"
            [hint]="'stock.dashboard.kpi_locations_hint' | translate"
            tone="violet"
            link="/app/stock/organization"
          />
        </div>
      </ng-container>

      <section class="locations-section" [attr.aria-labelledby]="'stock-location-summary-title'">
        <div class="section-heading">
          <div>
            <span class="section-kicker">{{ 'nav.stockLocations' | translate }}</span>
            <h2 id="stock-location-summary-title">{{ 'stock.dashboard.location_title' | translate }}</h2>
          </div>
          <a class="section-link" [routerLink]="isAdmin() ? '/app/stock/locations' : '/app/stock/organization'">
            {{ 'nav.stockLocations' | translate }} <span aria-hidden="true">›</span>
          </a>
        </div>
        <app-error-state
          *ngIf="store.perLocationError() as perr"
          [title]="'error.default_title' | translate"
          [description]="perr"
          [retryLabel]="'error.retry_btn' | translate"
          (retry)="store.load()"
        />
        <div class="location-grid" *ngIf="!store.perLocationError()">
          <a class="loc-card" *ngFor="let loc of store.perLocation()" [routerLink]="['/app/stock/locations', loc.locationCode]">
            <div class="loc-head">
              <strong>{{ loc.locationCode }}</strong>
              <span class="loc-badge">{{ loc.totalQuantity }}</span>
            </div>
            <div class="loc-meta">
              <span>{{ loc.productCount }} {{ 'stock.dashboard.summary_locations' | translate }}</span>
              <span *ngIf="loc.lastMovement">{{ 'products.detail.last_movement' | translate }}: {{ loc.lastMovement | date:'short' }}</span>
            </div>
          </a>
          <div class="loc-empty" *ngIf="!store.perLocation().length">
            {{ 'stock.dashboard.empty_loc_desc' | translate }}
          </div>
        </div>
      </section>

      <section class="actions-section" [attr.aria-labelledby]="'stock-quick-actions-title'">
        <h2 id="stock-quick-actions-title">{{ 'stock.dashboard.actions_aria' | translate }}</h2>
        <div class="action-grid" *ngIf="isAdmin(); else agentActions">
          <a class="quick-action" data-stock-action="catalog" routerLink="/app/products">
            <strong>{{ 'stock.dashboard.action_products_label' | translate }}</strong>
            <span>{{ 'stock.dashboard.action_products_desc' | translate }}</span>
          </a>
          <a class="quick-action tone-entry" data-stock-action="entry" routerLink="/app/stock/entry">
            <strong>{{ 'stock.dashboard.action_in_label' | translate }}</strong>
            <span>{{ 'stock.dashboard.action_in_desc' | translate }}</span>
          </a>
          <a class="quick-action tone-exit" data-stock-action="exit" routerLink="/app/stock/exit">
            <strong>{{ 'stock.dashboard.action_out_label' | translate }}</strong>
            <span>{{ 'stock.dashboard.action_out_desc' | translate }}</span>
          </a>
          <a class="quick-action tone-transfer" data-stock-action="transfer" routerLink="/app/stock/transfers">
            <strong>{{ 'stock.dashboard.action_transfer_label' | translate }}</strong>
            <span>{{ 'stock.dashboard.action_transfer_desc' | translate }}</span>
          </a>
          <a class="quick-action tone-inventory" data-stock-action="inventory" routerLink="/app/stock/inventory">
            <strong>{{ 'nav.stock_inventory_sessions' | translate }}</strong>
            <span>{{ 'nav.stock_inventory_sessions_desc' | translate }}</span>
          </a>
          <a class="quick-action tone-locations" data-stock-action="locations" routerLink="/app/stock/locations">
            <strong>{{ 'nav.stock_locations_config' | translate }}</strong>
            <span>{{ 'stock.dashboard.action_locations_desc' | translate }}</span>
          </a>
        </div>
        <ng-template #agentActions>
          <div class="action-grid">
            <a class="quick-action tone-exit" data-stock-action="exit" routerLink="/app/stock/exit">
              <strong>{{ 'stock.dashboard.action_out_label' | translate }}</strong>
              <span>{{ 'stock.dashboard.action_agent_exit_desc' | translate }}</span>
            </a>
            <a class="quick-action tone-inventory" data-stock-action="inventory" routerLink="/app/stock/inventory">
              <strong>{{ 'nav.stock_inventory_sessions' | translate }}</strong>
              <span>{{ 'stock.dashboard.action_agent_inventory_desc' | translate }}</span>
            </a>
            <a class="quick-action tone-locations" data-stock-action="locations" routerLink="/app/stock/organization">
              <strong>{{ 'nav.stock_organization' | translate }}</strong>
              <span>{{ 'stock.dashboard.action_agent_locations_desc' | translate }}</span>
            </a>
            <a class="quick-action tone-movements" data-stock-action="movements" routerLink="/app/causal/timeline">
              <strong>{{ 'nav.stock_movements' | translate }}</strong>
              <span>{{ 'nav.stockMovements_desc' | translate }}</span>
            </a>
            <a class="quick-action" data-stock-action="catalog" routerLink="/app/products">
              <strong>{{ 'stock.dashboard.action_products_label' | translate }}</strong>
              <span>{{ 'stock.dashboard.action_products_desc' | translate }}</span>
            </a>
          </div>
        </ng-template>
      </section>
    </ng-container>
  `,
  styles: [`
    .kpi-row { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap:var(--smp-space-3); margin-bottom:var(--smp-space-5) }
    .locations-section { padding-block:var(--smp-space-4); border-block:1px solid var(--smp-border-soft); }
    .section-heading { display:flex; justify-content:space-between; align-items:center; gap:var(--smp-space-3); margin-bottom:var(--smp-space-3); }
    .section-kicker { color:var(--smp-muted); font-size:var(--smp-text-xs); font-weight:800; text-transform:uppercase; }
    .section-heading h2,.actions-section h2 { margin:4px 0 0; font-size:var(--smp-text-lg); font-weight:800; letter-spacing:0; }
    .section-link { display:inline-flex; align-items:center; gap:6px; color:var(--smp-primary); font-size:var(--smp-text-sm); font-weight:800; text-decoration:none; white-space:nowrap; }
    .section-link:hover { text-decoration:underline; }
    .location-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap:var(--smp-space-2); }
    .loc-card { display:grid; align-content:start; gap:6px; min-width:0; padding:var(--smp-space-3) var(--smp-space-4); border:1px solid var(--smp-border); border-radius:8px; background:var(--smp-surface); text-decoration:none; color:inherit; transition:border-color .15s ease, background .15s ease, box-shadow .15s ease }
    .loc-card:hover { border-color:var(--smp-primary); background:var(--smp-surface-soft); box-shadow:var(--smp-shadow-soft); }
    .loc-card:focus-visible,.quick-action:focus-visible { outline:3px solid var(--smp-focus-ring, var(--smp-primary)); outline-offset:2px }
    .loc-head { display:flex; justify-content:space-between; align-items:center }
    .loc-head strong { font-size:.95rem }
    .loc-badge { font-weight:800; font-size:1.05rem; color:var(--smp-primary) }
    .loc-meta { display:flex; flex-wrap:wrap; gap:6px 12px; font-size:var(--smp-text-xs); color:var(--smp-muted) }
    .loc-empty { grid-column:1 / -1; padding:var(--smp-space-4); border:1px dashed var(--smp-border); border-radius:8px; color:var(--smp-muted); font-size:var(--smp-text-sm) }
    .actions-section { margin-top:var(--smp-space-5) }
    .action-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr)); gap:var(--smp-space-3) }
    .quick-action { display:grid; align-content:start; gap:6px; min-width:0; min-height:88px; padding:var(--smp-space-3) var(--smp-space-4); border:1px solid var(--smp-border); border-inline-start:4px solid var(--smp-primary); border-radius:8px; background:var(--smp-surface); color:var(--smp-text); text-decoration:none; transition:border-color 140ms ease,background 140ms ease,box-shadow 140ms ease }
    .quick-action strong { overflow-wrap:anywhere; font-size:var(--smp-text-base); font-weight:850 }
    .quick-action span { color:var(--smp-muted); font-size:var(--smp-text-sm); line-height:1.4; overflow-wrap:anywhere }
    .quick-action:hover { border-color:var(--smp-primary); background:var(--smp-surface-soft); box-shadow:var(--smp-shadow-soft) }
    .tone-entry { border-inline-start-color:var(--smp-success) }
    .tone-exit { border-inline-start-color:var(--smp-danger) }
    .tone-transfer { border-inline-start-color:var(--smp-warning) }
    .tone-inventory { border-inline-start-color:var(--smp-primary) }
    .tone-locations { border-inline-start-color:var(--smp-violet) }
    .tone-movements { border-inline-start-color:var(--smp-warning) }
    @media(max-width:640px) {
      .section-heading { align-items:flex-start; }
      .section-link { white-space:normal; text-align:end; }
      .quick-action { min-height:76px; }
    }
  `],
})
export class DashboardPage implements OnInit {
  readonly store = inject(StockBalanceStore);
  private readonly session = inject(AuthSessionService);
  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');

  ngOnInit(): void {
    this.store.load();
  }
}
