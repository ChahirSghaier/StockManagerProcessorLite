import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';

@Component({
  selector: 'app-stock',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stock-page">
      <app-page-header
        [eyebrow]="'nav.stock' | translate"
        [title]="'nav.stock' | translate"
        [description]="'nav.stock_desc' | translate"
        [hasActions]="false"
      />

      <nav class="stock-cards" [attr.aria-label]="'nav.stock' | translate">
        <a class="stock-card" data-tone="dashboard" routerLink="/app/stock/dashboard">
          <span class="card-index" aria-hidden="true">01</span>
          <div class="card-copy">
            <strong>{{ 'stock.dashboard.title' | translate }}</strong>
            <small>{{ isAdmin() ? ('stock.dashboard.desc_admin' | translate) : ('stock.dashboard.desc_agent' | translate) }}</small>
          </div>
          <span class="card-arrow" aria-hidden="true">›</span>
        </a>

        <a class="stock-card" data-tone="overview" routerLink="/app/stock-info">
          <span class="card-index" aria-hidden="true">02</span>
          <div class="card-copy">
            <strong>{{ 'nav.stockInfo' | translate }}</strong>
            <small>{{ 'nav.stockInfo_desc' | translate }}</small>
          </div>
          <span class="card-arrow" aria-hidden="true">›</span>
        </a>

        <a class="stock-card" data-tone="locations" [routerLink]="isAdmin() ? '/app/stock/locations' : '/app/stock/organization'">
          <span class="card-index" aria-hidden="true">03</span>
          <div class="card-copy">
            <strong>{{ 'nav.stockLocations' | translate }}</strong>
            <small>{{ 'nav.stockLocations_desc' | translate }}</small>
          </div>
          <span class="card-arrow" aria-hidden="true">›</span>
        </a>

        <a class="stock-card" data-tone="movements" routerLink="/app/causal/timeline">
          <span class="card-index" aria-hidden="true">04</span>
          <div class="card-copy">
            <strong>{{ 'nav.stock_movements' | translate }}</strong>
            <small>{{ 'nav.stockMovements_desc' | translate }}</small>
          </div>
          <span class="card-arrow" aria-hidden="true">›</span>
        </a>
      </nav>
    </div>
  `,
  styles: [
    `
      .stock-page { width: min(100% - 32px, 1080px); margin-inline: auto; padding-block: 8px 32px; }
      .stock-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--smp-space-3); }
      .stock-card { display: grid; grid-template-columns: 42px minmax(0, 1fr) 20px; align-items: center; gap: var(--smp-space-3); min-height: 104px; padding: var(--smp-space-4); border: 1px solid var(--smp-border); border-inline-start: 3px solid var(--card-accent, var(--smp-primary)); border-radius: 8px; background: var(--smp-surface); color: var(--smp-text); text-decoration: none; transition: border-color 140ms ease, background 140ms ease, box-shadow 140ms ease; }
      .stock-card[data-tone="dashboard"] { --card-accent: var(--smp-primary); }
      .stock-card[data-tone="overview"] { --card-accent: var(--smp-success); }
      .stock-card[data-tone="locations"] { --card-accent: var(--smp-violet); }
      .stock-card[data-tone="movements"] { --card-accent: var(--smp-warning); }
      .stock-card:hover { border-color: var(--card-accent); background: var(--smp-surface-soft); box-shadow: var(--smp-shadow-soft); }
      .stock-card:focus-visible { outline: 3px solid var(--smp-focus-ring, var(--smp-primary)); outline-offset: 3px; }
      .card-index { display: grid; place-items: center; width: 40px; aspect-ratio: 1; border-radius: 8px; background: color-mix(in srgb, var(--card-accent) 12%, var(--smp-surface)); color: var(--card-accent); font-size: .78rem; font-weight: 850; font-variant-numeric: tabular-nums; }
      .card-copy { display: grid; gap: 5px; min-width: 0; }
      .stock-card strong { font-size: var(--smp-text-md); line-height: 1.3; overflow-wrap: anywhere; }
      .stock-card small { color: var(--smp-muted); font-size: var(--smp-text-sm); line-height: 1.45; overflow-wrap: anywhere; }
      .card-arrow { color: var(--card-accent); font-size: 1.6rem; line-height: 1; text-align: end; }
      @media (max-width: 640px) {
        .stock-page { width: min(100% - 24px, 1080px); }
        .stock-cards { grid-template-columns: minmax(0, 1fr); }
        .stock-card { min-height: 88px; }
      }
    `,
  ],
})
export class StockPage {
  private readonly session = inject(AuthSessionService);
  readonly isAdmin = computed(() => (this.session.role() ?? 'ADMIN') === 'ADMIN');
}
