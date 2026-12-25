import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { WorkspaceHubService, WorkspaceHubSummary } from '../../../core/services/workspace-hub.service';

interface ModuleCard {
  labelKey: string;
  descKey: string;
  route: string;
  roles: Array<'ADMIN' | 'AGENT'>;
  tone: string;
}

@Component({
  selector: 'app-workspace-entreprise-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, PageHeaderComponent],
  template: `
    <app-page-header
      [eyebrow]="'workspaces.entreprise.title' | translate"
      [title]="'workspaces.entreprise.overview_title' | translate"
      [description]="'workspaces.entreprise.desc' | translate"
    >
      <a class="smp-action-primary" [routerLink]="saleRoute()">
        {{ (saleRequiresSession() ? 'workspaces.shell.open_session_cta' : 'workspaces.entreprise.cta_new_sale') | translate }}
      </a>
      <a *ngIf="isAdmin()" class="smp-action-secondary" routerLink="/app/stock/receiving/new">{{ 'workspaces.entreprise.cta_new_purchase' | translate }}</a>
    </app-page-header>

    <section class="kpi-strip" *ngIf="summary() as s">
      <div class="kpi-tile">
        <span>{{ 'workspaces.entreprise.m_invoices' | translate }}</span>
        <strong>{{ s.enterprise.totalInvoices }}</strong>
      </div>
      <div class="kpi-tile">
        <span>{{ 'workspaces.entreprise.m_pending' | translate }}</span>
        <strong [class.warn]="s.enterprise.pendingInvoices > 0">{{ s.enterprise.pendingInvoices }}</strong>
      </div>
      <div class="kpi-tile">
        <span>{{ 'workspaces.entreprise.m_customers' | translate }}</span>
        <strong>{{ s.enterprise.customersCount }}</strong>
      </div>
      <div class="kpi-tile">
        <span>{{ 'workspaces.entreprise.m_suppliers' | translate }}</span>
        <strong>{{ s.enterprise.suppliersCount }}</strong>
      </div>
    </section>

    <section class="cards-grid">
      <a *ngFor="let card of visibleCards()" [routerLink]="card.route === '/app/invoices/sale' ? saleRoute() : card.route" class="module-card" [ngClass]="card.tone">
        <strong>{{ card.labelKey | translate }}</strong>
        <p>{{ card.descKey | translate }}</p>
      </a>
    </section>
  `,
  styles: [`
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .kpi-tile {
      padding: 16px;
      border-radius: 16px;
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      display: grid;
      gap: 4px;
    }
    .kpi-tile span { font-size: 0.76rem; color: var(--smp-muted); font-weight: 700; }
    .kpi-tile strong { font-size: 1.5rem; font-weight: 900; color: var(--smp-text); }
    .kpi-tile strong.warn { color: var(--smp-warning-deep, #b45309); }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }
    .module-card {
      text-decoration: none;
      color: inherit;
      padding: 18px;
      border-radius: 16px;
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      border-inline-start: 4px solid var(--smp-primary);
      display: grid;
      gap: 6px;
      transition: transform 0.14s ease, box-shadow 0.14s ease;
    }
    .module-card:hover { transform: translateY(-2px); box-shadow: var(--smp-shadow-sm); }
    .module-card.success { border-inline-start-color: #10b981; }
    .module-card.warning { border-inline-start-color: #f59e0b; }
    .module-card.violet { border-inline-start-color: #7c3aed; }
    .module-card.slate { border-inline-start-color: #64748b; }
    .module-card strong { font-size: 1rem; font-weight: 800; color: var(--smp-text); }
    .module-card p { margin: 0; font-size: 0.84rem; color: var(--smp-text-secondary); line-height: 1.4; }

    @media (max-width: 1024px) {
      .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .cards-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 600px) {
      .kpi-strip, .cards-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class WorkspaceEntreprisePage implements OnInit {
  private readonly session = inject(AuthSessionService);
  private readonly userContext = inject(UserContextService);
  private readonly hubService = inject(WorkspaceHubService);
  private readonly destroyRef = inject(DestroyRef);

  readonly summary = signal<WorkspaceHubSummary | null>(null);
  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly saleRequiresSession = computed(
    () => this.session.role() === 'AGENT' && this.userContext.context().cash.status !== 'OUVERTE',
  );
  readonly saleRoute = computed(() =>
    this.saleRequiresSession() ? '/app/pos-management/daily-session' : '/app/invoices/sale',
  );

  private readonly cards: ModuleCard[] = [
    { labelKey: 'workspaces.entreprise.nav.sales', descKey: 'workspaces.entreprise.cards.sales', route: '/app/invoices/sale', roles: ['ADMIN', 'AGENT'], tone: 'success' },
    { labelKey: 'workspaces.entreprise.nav.invoices', descKey: 'workspaces.entreprise.cards.invoices', route: '/app/invoices/history', roles: ['ADMIN', 'AGENT'], tone: 'primary' },
    { labelKey: 'nav.receipts', descKey: 'workspaces.entreprise.cards.receipts', route: '/app/invoices/receipts', roles: ['ADMIN', 'AGENT'], tone: 'slate' },
    { labelKey: 'nav.invoiceReturns', descKey: 'workspaces.entreprise.cards.returns', route: '/app/invoices/returns', roles: ['ADMIN', 'AGENT'], tone: 'warning' },
    { labelKey: 'workspaces.entreprise.nav.purchases', descKey: 'workspaces.entreprise.cards.purchases', route: '/app/stock/receiving', roles: ['ADMIN'], tone: 'warning' },
    { labelKey: 'workspaces.entreprise.nav.suppliers', descKey: 'workspaces.entreprise.cards.suppliers', route: '/app/admin/suppliers', roles: ['ADMIN'], tone: 'violet' },
    { labelKey: 'workspaces.entreprise.nav.customers', descKey: 'workspaces.entreprise.cards.customers', route: '/app/admin/customers', roles: ['ADMIN'], tone: 'primary' },
    { labelKey: 'nav.adminServices', descKey: 'workspaces.entreprise.cards.services', route: '/app/admin/services', roles: ['ADMIN'], tone: 'slate' },
    { labelKey: 'workspaces.entreprise.nav.company', descKey: 'workspaces.entreprise.cards.company', route: '/app/settings/company', roles: ['ADMIN'], tone: 'success' },
    { labelKey: 'nav.users', descKey: 'workspaces.entreprise.cards.users', route: '/app/users', roles: ['ADMIN'], tone: 'violet' },
    { labelKey: 'nav.company_stamp', descKey: 'workspaces.entreprise.cards.stamp', route: '/app/settings/stamp', roles: ['ADMIN'], tone: 'slate' },
    { labelKey: 'nav.company_peripherals', descKey: 'workspaces.entreprise.cards.peripherals', route: '/app/settings', roles: ['ADMIN'], tone: 'primary' },
  ];

  readonly visibleCards = computed(() => {
    const role = this.session.role();
    return role ? this.cards.filter((c) => c.roles.includes(role)) : [];
  });

  ngOnInit(): void {
    this.hubService
      .getSummary()
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        if (data) this.summary.set(data);
      });
  }
}
