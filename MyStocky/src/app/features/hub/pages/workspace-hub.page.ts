import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { WorkspaceHubService, WorkspaceHubSummary } from '../../../core/services/workspace-hub.service';
import { WorkspaceDefinition, WorkspaceId, workspaceHomeRouteForRole, workspacesForRole } from '../../../core/navigation/workspaces.config';

interface HubMetric {
  label: string;
  value: string;
  alert?: boolean;
}

@Component({
  selector: 'app-workspace-hub-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <div class="hub-page">
      <header class="hub-hero">
        <div class="hero-copy">
          <div class="hero-badges">
            <img src="assets/icone_512.webp" alt="SMP Lite" class="hero-logo" />
            <span class="version-badge">V1.0.0</span>
            <span class="role-badge">{{ session.role() === 'ADMIN' ? ('workspaces.hub.role_admin' | translate) : ('workspaces.hub.role_agent' | translate) }}</span>
          </div>
          <h1>{{ 'workspaces.hub.title' | translate }}</h1>
          <p>{{ 'workspaces.hub.subtitle' | translate }}</p>
        </div>
        <div class="hero-greeting" *ngIf="session.user() as user">
          <span class="greeting-label">{{ 'workspaces.hub.connected_as' | translate }}</span>
          <strong>{{ user.fullName }}</strong>
        </div>
      </header>

      <section class="workspace-grid" [attr.aria-label]="'workspaces.hub.grid_aria' | translate">
        <article
          *ngFor="let ws of visibleWorkspaces(); trackBy: trackById"
          class="workspace-card"
          [ngClass]="'tone-' + ws.tone"
        >
          <a class="card-header-link" [routerLink]="workspaceHome(ws)">
            <div class="card-top">
              <div class="ws-icon" [ngSwitch]="ws.icon" aria-hidden="true">
                <svg *ngSwitchCase="'STATS'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                  <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
                </svg>
                <svg *ngSwitchCase="'ENT'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                  <path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/>
                  <line x1="9" y1="9" x2="9" y2="9.01"/><line x1="9" y1="12" x2="9" y2="12.01"/><line x1="9" y1="15" x2="9" y2="15.01"/>
                </svg>
                <svg *ngSwitchCase="'ST'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                  <polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>
                </svg>
                <svg *ngSwitchCase="'CASH'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                  <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
                <svg *ngSwitchDefault viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                  <polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/>
                  <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
                </svg>
              </div>
              <span class="open-indicator">
                {{ 'workspaces.hub.open' | translate }}
                <svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true">
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </span>
            </div>
            <h2>{{ ws.labelKey | translate }}</h2>
            <p class="ws-desc">{{ ws.descriptionKey | translate }}</p>
          </a>

          <div class="metrics-row" *ngIf="metricsFor(ws.id) as metrics">
            <div class="metric-item" *ngFor="let m of metrics" [class.is-alert]="m.alert">
              <span class="metric-val">{{ m.value }}</span>
              <span class="metric-lbl">{{ m.label }}</span>
            </div>
          </div>

          <div class="quick-links">
            <a
              *ngFor="let item of visibleNavFor(ws)"
              [routerLink]="item.route"
              class="quick-link"
            >
              <span>{{ item.labelKey | translate }}</span>
            </a>
          </div>
        </article>
      </section>
    </div>
  `,
  styles: [`
    .hub-page {
      max-width: 1480px;
      margin: 0 auto;
      padding: 8px 4px 28px;
      display: grid;
      gap: 20px;
    }

    .hub-hero {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      padding: 22px 26px;
      border-radius: 12px;
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      box-shadow: var(--smp-shadow-sm);
    }

    .hero-copy { display: grid; gap: 6px; min-width: 0; }
    .hero-badges { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .hero-logo { width: 34px; height: 34px; border-radius: 10px; object-fit: cover; }

    .version-badge, .role-badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.74rem;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .version-badge {
      background: var(--smp-primary-soft);
      color: var(--smp-primary);
    }
    .role-badge {
      background: var(--smp-surface-soft);
      color: var(--smp-text-secondary);
      border: 1px solid var(--smp-border);
    }

    .hub-hero h1 {
      margin: 2px 0 0;
      font-size: clamp(1.5rem, 2.2vw, 2.05rem);
      font-weight: 900;
      letter-spacing: -0.03em;
      color: var(--smp-text);
    }
    .hub-hero p {
      margin: 0;
      font-size: 0.94rem;
      color: var(--smp-text-secondary);
      max-width: 680px;
      line-height: 1.5;
    }

    .hero-greeting {
      display: grid;
      gap: 2px;
      text-align: end;
      padding: 10px 14px;
      border-radius: 14px;
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      flex-shrink: 0;
    }
    .greeting-label { font-size: 0.72rem; color: var(--smp-muted); font-weight: 600; }
    .hero-greeting strong { font-size: 0.92rem; color: var(--smp-text); font-weight: 800; }

    .workspace-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }

    .workspace-card {
      --ws-accent: var(--smp-primary);
      --ws-soft: var(--smp-primary-soft);
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 20px;
      border-radius: 12px;
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      box-shadow: var(--smp-shadow-sm);
      transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
    }
    .workspace-card:hover {
      transform: translateY(-2px);
      border-color: color-mix(in srgb, var(--ws-accent) 45%, var(--smp-border));
      box-shadow: var(--smp-shadow-md);
    }

    .workspace-card.tone-primary { --ws-accent: #1d4ed8; --ws-soft: #dbeafe; }
    .workspace-card.tone-success { --ws-accent: #047857; --ws-soft: #d1fae5; }
    .workspace-card.tone-warning { --ws-accent: #b45309; --ws-soft: #fef3c7; }
    .workspace-card.tone-violet { --ws-accent: #6d28d9; --ws-soft: #ede9fe; }
    .workspace-card.tone-slate { --ws-accent: #334155; --ws-soft: #e2e8f0; }

    :host-context(:root[data-theme='dark']) .workspace-card.tone-primary { --ws-accent: #60a5fa; --ws-soft: rgba(59, 130, 246, 0.18); }
    :host-context(:root[data-theme='dark']) .workspace-card.tone-success { --ws-accent: #34d399; --ws-soft: rgba(16, 185, 129, 0.18); }
    :host-context(:root[data-theme='dark']) .workspace-card.tone-warning { --ws-accent: #fbbf24; --ws-soft: rgba(245, 158, 11, 0.18); }
    :host-context(:root[data-theme='dark']) .workspace-card.tone-violet { --ws-accent: #a78bfa; --ws-soft: rgba(124, 58, 237, 0.18); }
    :host-context(:root[data-theme='dark']) .workspace-card.tone-slate { --ws-accent: #cbd5e1; --ws-soft: rgba(148, 163, 184, 0.18); }

    .card-header-link {
      text-decoration: none;
      color: inherit;
      display: grid;
      gap: 8px;
    }
    .card-header-link:focus-visible {
      outline: 2px solid var(--ws-accent);
      outline-offset: 4px;
      border-radius: 10px;
    }

    .card-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }

    .ws-icon {
      width: 46px;
      height: 46px;
      border-radius: 14px;
      display: grid;
      place-items: center;
      background: var(--ws-soft);
      color: var(--ws-accent);
    }

    .open-indicator {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.78rem;
      font-weight: 800;
      color: var(--ws-accent);
      padding: 4px 8px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--ws-soft) 65%, transparent);
    }
    :host-context(html[dir='rtl']) .arrow { transform: scaleX(-1); }

    .workspace-card h2 {
      margin: 2px 0 0;
      font-size: 1.2rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--smp-text);
    }
    .ws-desc {
      margin: 0;
      font-size: 0.86rem;
      line-height: 1.45;
      color: var(--smp-text-secondary);
      min-height: 2.5em;
    }

    .metrics-row {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      padding: 10px;
      border-radius: 12px;
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border-soft, var(--smp-border));
    }
    .metric-item { display: grid; gap: 2px; min-width: 0; }
    .metric-val {
      font-size: 0.96rem;
      font-weight: 700;
      color: var(--smp-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .metric-item.is-alert .metric-val { color: var(--smp-danger); }
    .metric-lbl {
      font-size: 0.7rem;
      color: var(--smp-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .quick-links {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: auto;
      padding-top: 2px;
    }
    .quick-link {
      display: inline-flex;
      align-items: center;
      padding: 5px 10px;
      border-radius: 9px;
      font-size: 0.76rem;
      font-weight: 700;
      text-decoration: none;
      color: var(--smp-text);
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
    }
    .quick-link:hover {
      background: var(--ws-soft);
      border-color: color-mix(in srgb, var(--ws-accent) 40%, var(--smp-border));
      color: var(--ws-accent);
    }

    @media (max-width: 1180px) {
      .workspace-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 720px) {
      .hub-hero { flex-direction: column; align-items: flex-start; padding: 18px; }
      .hero-greeting { text-align: start; width: 100%; }
      .workspace-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class WorkspaceHubPage implements OnInit {
  readonly session = inject(AuthSessionService);
  private readonly hubService = inject(WorkspaceHubService);
  private readonly currency = inject(CurrencyService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly summary = signal<WorkspaceHubSummary | null>(null);
  readonly visibleWorkspaces = computed(() => workspacesForRole(this.session.role()));

  workspaceHome(ws: WorkspaceDefinition): string {
    return workspaceHomeRouteForRole(ws, this.session.role());
  }
  readonly trackById = (_i: number, ws: WorkspaceDefinition) => ws.id;

  ngOnInit(): void {
    this.hubService
      .getSummary()
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        if (data) this.summary.set(data);
      });
  }

  visibleNavFor(ws: WorkspaceDefinition) {
    const role = this.session.role();
    if (!role) return [];
    return ws.navItems.filter((item) => item.roles.includes(role));
  }

  metricsFor(id: WorkspaceId): HubMetric[] | null {
    const s = this.summary();
    if (!s) return null;
    switch (id) {
      case 'statistiques':
        return [
          { label: this.translate.instant('workspaces.statistiques.m_revenue'), value: this.currency.formatShort(s.stats.monthlyRevenue) },
          { label: this.translate.instant('workspaces.statistiques.m_sales'), value: String(s.stats.salesInvoicesCount) },
          { label: this.translate.instant('workspaces.statistiques.m_audit'), value: String(s.stats.auditEvents) },
        ];
      case 'entreprise':
        return [
          { label: this.translate.instant('workspaces.entreprise.m_customers'), value: String(s.enterprise.customersCount) },
          { label: this.translate.instant('workspaces.entreprise.m_suppliers'), value: String(s.enterprise.suppliersCount) },
          { label: this.translate.instant('workspaces.entreprise.m_pending'), value: String(s.enterprise.pendingInvoices), alert: s.enterprise.pendingInvoices > 0 },
        ];
      case 'stock':
        return [
          { label: this.translate.instant('workspaces.stock.m_products'), value: String(s.stock.productsCount) },
          { label: this.translate.instant('workspaces.stock.m_locations'), value: String(s.stock.locationsCount) },
          { label: this.translate.instant('workspaces.stock.m_alerts'), value: String(s.stock.alertsCount), alert: s.stock.alertsCount > 0 },
        ];
      case 'sessions':
        return [
          { label: this.translate.instant('workspaces.sessions.m_open'), value: String(s.sessions.openSessions) },
          { label: this.translate.instant('workspaces.sessions.m_total'), value: String(s.sessions.totalSessions) },
          { label: this.translate.instant('workspaces.sessions.m_agents'), value: String(s.sessions.agentsCount) },
        ];
      case 'data-exchange':
        return [
          { label: this.translate.instant('workspaces.dataExchange.m_backups'), value: String(s.dataExchange.backupsCount) },
          { label: this.translate.instant('workspaces.dataExchange.m_ops'), value: String(s.dataExchange.operationsCount) },
          { label: this.translate.instant('workspaces.dataExchange.m_mode'), value: 'SQLite / JSON' },
        ];
    }
  }
}
