import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthSessionService } from '../../../core/services/auth-session.service';

@Component({
  selector: 'app-invoices-shell-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe],
  template: `
    <nav class="commercial-nav" [attr.aria-label]="'commercial.nav.aria' | translate">
      <div class="nav-group">
        <a routerLink="/app/invoices/sale" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">
          {{ 'commercial.nav.sale' | translate }}
        </a>
        <a routerLink="/app/invoices/drafts" routerLinkActive="active">
          {{ 'commercial.nav.drafts' | translate }}
        </a>
        <a routerLink="/app/invoices/history" routerLinkActive="active">
          {{ 'commercial.nav.history' | translate }}
        </a>
        <a routerLink="/app/invoices/receipts" routerLinkActive="active">
          {{ 'commercial.nav.receipts' | translate }}
        </a>
        <a routerLink="/app/invoices/returns" routerLinkActive="active">
          {{ 'commercial.nav.returns' | translate }}
        </a>
        <a *ngIf="isAdmin()" routerLink="/app/invoices/print" routerLinkActive="active">
          {{ 'commercial.nav.print' | translate }}
        </a>
      </div>
      <div class="nav-group secondary" *ngIf="isAdmin()">
        <a routerLink="/app/stock/receiving" routerLinkActive="active">
          {{ 'commercial.nav.purchases' | translate }}
        </a>
        <a routerLink="/app/admin/customers" routerLinkActive="active">
          {{ 'commercial.nav.customers' | translate }}
        </a>
        <a routerLink="/app/admin/suppliers" routerLinkActive="active">
          {{ 'commercial.nav.suppliers' | translate }}
        </a>
      </div>
    </nav>
    <section class="route-stage">
      <router-outlet />
    </section>
  `,
  styles: [`
    :host{display:grid;gap:12px;width:100%;min-width:0}
    .commercial-nav{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:6px 10px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-md);background:var(--smp-surface)}
    .nav-group{display:flex;align-items:center;flex-wrap:wrap;gap:4px}
    .nav-group.secondary{padding-inline-start:8px;border-inline-start:1px solid var(--smp-border)}
    .commercial-nav a{display:inline-flex;align-items:center;min-height:32px;padding:0 11px;border-radius:var(--smp-radius-sm);color:var(--smp-muted);font-size:.82rem;font-weight:600;text-decoration:none;white-space:nowrap;transition:background .15s,color .15s}
    .commercial-nav a:hover{background:var(--smp-surface-soft);color:var(--smp-text)}
    .commercial-nav a.active{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .route-stage{min-height:200px;min-width:0}
    @media(max-width:960px){.nav-group.secondary{padding-inline-start:0;border-inline-start:0;border-top:1px solid var(--smp-border-soft);padding-top:6px;width:100%}}
  `],
})
export class InvoicesShellPage {
  private readonly session = inject(AuthSessionService);
  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
}
