import { CommonModule, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { WorkspaceHubService, WorkspaceHubSummary } from '../../../core/services/workspace-hub.service';
import { SetupRepository } from '../../../core/repositories/setup.repository';
import { WorkspaceDefinition, WorkspaceId, workspaceHomeRouteForRole, workspacesForRole } from '../../../core/navigation/workspaces.config';
import { DashboardRepository } from '../../dashboard/data/dashboard.repository';
import { DashboardActivity } from '../../dashboard/models/dashboard.model';
import { InboxReadService } from '../../inbox/data/inbox-read.service';
import { InboxEntry } from '../../inbox/inbox.model';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';

interface HubMetric {
  label: string;
  value: string;
  alert?: boolean;
}

interface QuickShortcut {
  id: string;
  labelKey: string;
  hintKey: string;
  route: string;
  icon: 'sale' | 'quick' | 'purchase' | 'customers' | 'suppliers' | 'products' | 'session' | 'invoices' | 'inventory';
  tone: 'primary' | 'success' | 'warning' | 'violet' | 'slate';
}

interface UsefulAlert {
  id: string;
  label: string;
  detail: string;
  route: string;
  tone: 'warning' | 'danger' | 'primary' | 'success';
  count?: number;
}

interface EssentialIndicator {
  id: string;
  labelKey: string;
  value: string;
  route: string;
  tone: 'primary' | 'success' | 'warning' | 'danger' | 'violet';
}

@Component({
  selector: 'app-workspace-hub-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, DatePipe, SmpButtonComponent],
  template: `
    <div class="hub-page">
      <!-- 1. COMPACT ORIENTATION HEADER -->
      <header class="hub-hero">
        <div class="hero-left">
          <img src="assets/icone_512.webp" alt="SMP Lite" class="hero-logo" />
          <div class="hero-copy">
            <div class="hero-kicker-row">
              <span class="role-badge" [class.is-admin]="isAdmin()" [class.is-agent]="!isAdmin()">
                {{ isAdmin() ? ('workspaces.hub.role_admin' | translate) : ('workspaces.hub.role_agent' | translate) }}
              </span>
              <span class="context-sep" *ngIf="companyName()">·</span>
              <span class="company-context" *ngIf="companyName()">{{ companyName() }}</span>
              <span class="context-sep">·</span>
              <span class="date-context">{{ today | date:'EEEE d MMMM y' }}</span>
            </div>
            <h1>{{ 'workspaces.hub.welcome_title' | translate }}</h1>
            <p>{{ isAdmin() ? ('workspaces.hub.welcome_subtitle_admin' | translate) : ('workspaces.hub.welcome_subtitle_agent' | translate) }}</p>
          </div>
        </div>

        <div class="hero-right">
          <a smpButton variant="primary" size="sm" routerLink="/app/dashboard">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true">
              <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
            </svg>
            {{ 'welcome_bar.sc_dashboard' | translate }}
          </a>
          <div class="hero-user" *ngIf="session.user() as user">
            <div class="user-avatar" aria-hidden="true">{{ userInitials(user.fullName) }}</div>
            <div class="user-meta">
              <span class="greeting-label">{{ 'workspaces.hub.connected_as' | translate }}</span>
              <strong>{{ user.fullName }}</strong>
            </div>
          </div>
        </div>
      </header>

      <!-- 2. ESSENTIAL INDICATORS (compact, non-dashboard-duplicating) -->
      <section class="indicators-strip" *ngIf="essentialIndicators().length > 0" [attr.aria-label]="'workspaces.hub.indicators_aria' | translate">
        <a
          *ngFor="let ind of essentialIndicators(); trackBy: trackByKey"
          class="indicator-tile"
          [ngClass]="'tone-' + ind.tone"
          [routerLink]="ind.route"
        >
          <span class="ind-value">{{ ind.value }}</span>
          <span class="ind-label">{{ ind.labelKey | translate }}</span>
        </a>
      </section>

      <!-- 3. ROLE-ADAPTED FREQUENT OPERATIONS -->
      <section class="shortcuts-section" [attr.aria-label]="'workspaces.hub.shortcuts_title' | translate">
        <div class="section-head">
          <h2>{{ 'workspaces.hub.shortcuts_title' | translate }}</h2>
          <span class="section-hint">
            {{ isAdmin() ? ('workspaces.hub.shortcuts_hint_admin' | translate) : ('workspaces.hub.shortcuts_hint_agent' | translate) }}
          </span>
        </div>
        <div class="shortcuts-grid">
          <a
            *ngFor="let sc of frequentShortcuts(); trackBy: trackByKey"
            class="shortcut-card"
            [ngClass]="'tone-' + sc.tone"
            [routerLink]="sc.route"
          >
            <span class="sc-icon" [ngSwitch]="sc.icon" aria-hidden="true">
              <svg *ngSwitchCase="'sale'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
              </svg>
              <svg *ngSwitchCase="'quick'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
              </svg>
              <svg *ngSwitchCase="'purchase'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                <polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>
              </svg>
              <svg *ngSwitchCase="'customers'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <svg *ngSwitchCase="'suppliers'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                <circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
              </svg>
              <svg *ngSwitchCase="'products'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
                <line x1="7" y1="7" x2="7.01" y2="7"/>
              </svg>
              <svg *ngSwitchCase="'session'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <rect x="2" y="4" width="20" height="16" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>
              </svg>
              <svg *ngSwitchCase="'invoices'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
              </svg>
              <svg *ngSwitchDefault viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <polyline points="9 11 12 14 22 4"/>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
              </svg>
            </span>
            <span class="sc-body">
              <strong>{{ sc.labelKey | translate }}</strong>
              <small>{{ sc.hintKey | translate }}</small>
            </span>
            <svg class="sc-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </a>
        </div>
      </section>

      <!-- 4. MAIN ORIENTATION LAYOUT: WORKSPACES + ACTIVITY/NOTIFICATIONS -->
      <div class="hub-main-grid">
        <section class="workspaces-column" [attr.aria-label]="'workspaces.hub.grid_aria' | translate">
          <div class="section-head">
            <h2>{{ 'workspaces.hub.spaces_title' | translate }}</h2>
            <span class="section-hint">{{ 'workspaces.hub.spaces_hint' | translate }}</span>
          </div>

          <div class="workspace-grid">
            <article
              *ngFor="let ws of visibleWorkspaces(); trackBy: trackById"
              class="workspace-card"
              [ngClass]="'tone-' + ws.tone"
            >
              <a class="card-header-link" [routerLink]="workspaceHome(ws)">
                <div class="card-top">
                  <div class="ws-icon" [ngSwitch]="ws.icon" aria-hidden="true">
                    <svg *ngSwitchCase="'STATS'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                      <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
                    </svg>
                    <svg *ngSwitchCase="'ENT'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                      <path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/>
                      <line x1="9" y1="9" x2="9" y2="9.01"/><line x1="9" y1="12" x2="9" y2="12.01"/><line x1="9" y1="15" x2="9" y2="15.01"/>
                    </svg>
                    <svg *ngSwitchCase="'ST'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                      <polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>
                    </svg>
                    <svg *ngSwitchCase="'CASH'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                      <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                    </svg>
                    <svg *ngSwitchDefault viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                      <polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/>
                      <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
                    </svg>
                  </div>
                  <span class="open-indicator">
                    {{ 'workspaces.hub.open_short' | translate }}
                    <svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13" aria-hidden="true">
                      <polyline points="9 18 15 12 9 6"/>
                    </svg>
                  </span>
                </div>
                <h3>{{ ws.labelKey | translate }}</h3>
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
                  {{ item.labelKey | translate }}
                </a>
              </div>
            </article>
          </div>
        </section>

        <!-- RIGHT RAIL: NOTIFICATIONS & RECENT ACTIVITY -->
        <aside class="hub-rail">
          <section class="rail-card" [attr.aria-label]="'workspaces.hub.alerts_title' | translate">
            <header class="rail-head">
              <h2>{{ 'workspaces.hub.alerts_title' | translate }}</h2>
              <a *ngIf="isAdmin()" class="rail-link" routerLink="/app/inbox">{{ 'workspaces.hub.view_inbox' | translate }}</a>
            </header>

            <div class="alerts-list" *ngIf="usefulAlerts().length > 0; else noAlerts">
              <a
                *ngFor="let alert of usefulAlerts(); trackBy: trackByKey"
                class="alert-row"
                [ngClass]="'tone-' + alert.tone"
                [routerLink]="alert.route"
              >
                <span class="alert-dot" aria-hidden="true"></span>
                <span class="alert-copy">
                  <strong>{{ alert.label }}</strong>
                  <small>{{ alert.detail }}</small>
                </span>
                <span class="alert-count" *ngIf="alert.count !== undefined">{{ alert.count }}</span>
              </a>
            </div>
            <ng-template #noAlerts>
              <p class="rail-empty">{{ 'workspaces.hub.alerts_empty' | translate }}</p>
            </ng-template>

            <div class="inbox-preview" *ngIf="isAdmin() && inboxItems().length > 0">
              <span class="sub-label">{{ 'workspaces.hub.inbox_recent' | translate }}</span>
              <a
                *ngFor="let item of inboxItems()"
                class="inbox-item"
                routerLink="/app/inbox"
              >
                <strong>{{ item.kind || item.intentId }}</strong>
                <small>{{ (item.emittedAt || item.completedAt) ? ((item.emittedAt || item.completedAt) | date:'dd/MM HH:mm') : '' }}</small>
              </a>
            </div>
          </section>

          <section class="rail-card" [attr.aria-label]="'workspaces.hub.activity_title' | translate">
            <header class="rail-head">
              <h2>{{ 'workspaces.hub.activity_title' | translate }}</h2>
              <a class="rail-link" routerLink="/app/activity">{{ 'workspaces.hub.view_activity' | translate }}</a>
            </header>

            <div class="activity-list" *ngIf="recentActivities().length > 0; else noActivity">
              <a
                *ngFor="let act of recentActivities(); trackBy: trackByActivity"
                class="activity-row"
                [routerLink]="act.route || '/app/activity'"
              >
                <span class="act-marker" aria-hidden="true"></span>
                <span class="act-body">
                  <strong>{{ act.description || act.type }}</strong>
                  <small>
                    <ng-container *ngIf="act.user">{{ act.user }} · </ng-container>
                    {{ act.timestamp ? (act.timestamp | date:'dd/MM HH:mm') : '—' }}
                  </small>
                </span>
              </a>
            </div>
            <ng-template #noActivity>
              <p class="rail-empty">{{ 'workspaces.hub.activity_empty' | translate }}</p>
            </ng-template>
          </section>
        </aside>
      </div>
    </div>
  `,
  styles: [`
    .hub-page {
      max-width: 1600px;
      margin: 0 auto;
      padding: 4px 2px 24px;
      display: grid;
      gap: 16px;
    }

    /* Compact welcome header */
    .hub-hero {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding: 16px 20px;
      border-radius: var(--smp-radius-md);
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      box-shadow: var(--smp-shadow-sm);
      position: relative;
      overflow: hidden;
    }
    .hub-hero::before {
      content: '';
      position: absolute;
      inset-inline-start: 0;
      top: 12px;
      bottom: 12px;
      width: 3px;
      border-radius: 999px;
      background: var(--smp-primary);
    }

    .hero-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .hero-logo { width: 42px; height: 42px; border-radius: 10px; object-fit: cover; flex: 0 0 42px; }
    .hero-copy { display: grid; gap: 3px; min-width: 0; }
    .hero-kicker-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 0.76rem; color: var(--smp-muted); }
    .context-sep { opacity: 0.55; }
    .company-context { font-weight: 700; color: var(--smp-text-secondary); }
    .date-context { text-transform: capitalize; }

    .role-badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .role-badge.is-admin { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .role-badge.is-agent { background: var(--smp-success-soft); color: var(--smp-success-deep, var(--smp-success)); }

    .hub-hero h1 {
      margin: 0;
      font-size: clamp(1.25rem, 1.8vw, 1.6rem);
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--smp-text);
    }
    .hub-hero p {
      margin: 0;
      font-size: 0.85rem;
      color: var(--smp-text-secondary);
      line-height: 1.4;
    }

    .hero-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      flex: 0 0 auto;
    }
    .hero-user {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      border-radius: var(--smp-radius-sm);
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      flex: 0 0 auto;
    }
    .user-avatar {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      display: grid;
      place-items: center;
      background: var(--smp-primary);
      color: #fff;
      font-size: 0.78rem;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .user-meta { display: grid; gap: 1px; }
    .greeting-label { font-size: 0.68rem; color: var(--smp-muted); font-weight: 600; }
    .user-meta strong { font-size: 0.86rem; color: var(--smp-text); font-weight: 700; white-space: nowrap; }

    /* Essential indicators strip */
    .indicators-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .indicator-tile {
      --ind-color: var(--smp-primary);
      --ind-soft: var(--smp-primary-soft);
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 14px;
      border-radius: var(--smp-radius-sm);
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      border-inline-start: 3px solid var(--ind-color);
      text-decoration: none;
      color: inherit;
      transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
    }
    .indicator-tile:hover {
      transform: translateY(-1px);
      box-shadow: var(--smp-shadow-sm);
      background: var(--smp-surface-soft);
    }
    .indicator-tile.tone-primary { --ind-color: var(--smp-primary); }
    .indicator-tile.tone-success { --ind-color: var(--smp-success); }
    .indicator-tile.tone-warning { --ind-color: var(--smp-warning); }
    .indicator-tile.tone-danger { --ind-color: var(--smp-danger); }
    .indicator-tile.tone-violet { --ind-color: var(--smp-violet); }
    .ind-value { font-size: 1.25rem; font-weight: 800; color: var(--smp-text); font-variant-numeric: tabular-nums; }
    .ind-label { font-size: 0.76rem; font-weight: 600; color: var(--smp-muted); text-align: end; }

    /* Section headers */
    .section-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .section-head h2 {
      margin: 0;
      font-size: 0.94rem;
      font-weight: 800;
      color: var(--smp-text);
      letter-spacing: -0.01em;
    }
    .section-hint { font-size: 0.76rem; color: var(--smp-muted); }

    /* Role-adapted frequent shortcuts */
    .shortcuts-grid {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 10px;
    }
    .shortcut-card {
      --sc-accent: var(--smp-primary);
      --sc-soft: var(--smp-primary-soft);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 11px 12px;
      border-radius: var(--smp-radius-sm);
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      text-decoration: none;
      color: inherit;
      min-width: 0;
      transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
    }
    .shortcut-card:hover {
      transform: translateY(-1px);
      border-color: color-mix(in srgb, var(--sc-accent) 45%, var(--smp-border));
      box-shadow: var(--smp-shadow-sm);
    }
    .shortcut-card.tone-primary { --sc-accent: #1d4ed8; --sc-soft: #dbeafe; }
    .shortcut-card.tone-success { --sc-accent: #047857; --sc-soft: #d1fae5; }
    .shortcut-card.tone-warning { --sc-accent: #b45309; --sc-soft: #fef3c7; }
    .shortcut-card.tone-violet { --sc-accent: #6d28d9; --sc-soft: #ede9fe; }
    .shortcut-card.tone-slate { --sc-accent: #334155; --sc-soft: #e2e8f0; }

    :host-context(:root[data-theme='dark']) .shortcut-card.tone-primary { --sc-accent: #60a5fa; --sc-soft: rgba(59, 130, 246, 0.18); }
    :host-context(:root[data-theme='dark']) .shortcut-card.tone-success { --sc-accent: #34d399; --sc-soft: rgba(16, 185, 129, 0.18); }
    :host-context(:root[data-theme='dark']) .shortcut-card.tone-warning { --sc-accent: #fbbf24; --sc-soft: rgba(245, 158, 11, 0.18); }
    :host-context(:root[data-theme='dark']) .shortcut-card.tone-violet { --sc-accent: #a78bfa; --sc-soft: rgba(124, 58, 237, 0.18); }
    :host-context(:root[data-theme='dark']) .shortcut-card.tone-slate { --sc-accent: #cbd5e1; --sc-soft: rgba(148, 163, 184, 0.18); }

    .sc-icon {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      display: grid;
      place-items: center;
      background: var(--sc-soft);
      color: var(--sc-accent);
      flex: 0 0 34px;
    }
    .sc-body { display: grid; gap: 1px; min-width: 0; flex: 1; }
    .sc-body strong { font-size: 0.82rem; font-weight: 700; color: var(--smp-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sc-body small { font-size: 0.7rem; color: var(--smp-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sc-arrow { color: var(--smp-muted); flex: 0 0 auto; }
    :host-context(html[dir='rtl']) .sc-arrow,
    :host-context(html[dir='rtl']) .arrow { transform: scaleX(-1); }

    /* Main 2-column orientation layout */
    .hub-main-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.95fr) minmax(290px, 0.85fr);
      gap: 16px;
      align-items: start;
    }

    .workspace-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .workspace-card {
      --ws-accent: var(--smp-primary);
      --ws-soft: var(--smp-primary-soft);
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 15px 16px;
      border-radius: var(--smp-radius-md);
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      box-shadow: var(--smp-shadow-sm);
      transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
    }
    .workspace-card:hover {
      transform: translateY(-1px);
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

    .card-header-link { text-decoration: none; color: inherit; display: grid; gap: 6px; }
    .card-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .ws-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      background: var(--ws-soft);
      color: var(--ws-accent);
    }
    .open-indicator {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--ws-accent);
      padding: 3px 8px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--ws-soft) 65%, transparent);
    }
    .workspace-card h3 { margin: 0; font-size: 1.02rem; font-weight: 800; color: var(--smp-text); letter-spacing: -0.015em; }
    .ws-desc { margin: 0; font-size: 0.8rem; line-height: 1.4; color: var(--smp-text-secondary); }

    .metrics-row {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      padding: 8px 10px;
      border-radius: var(--smp-radius-sm);
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border-soft, var(--smp-border));
    }
    .metric-item { display: grid; gap: 1px; min-width: 0; }
    .metric-val { font-size: 0.88rem; font-weight: 800; color: var(--smp-text); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .metric-item.is-alert .metric-val { color: var(--smp-danger); }
    .metric-lbl { font-size: 0.67rem; color: var(--smp-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .quick-links { display: flex; flex-wrap: wrap; gap: 5px; margin-top: auto; }
    .quick-link {
      display: inline-flex;
      align-items: center;
      padding: 4px 9px;
      border-radius: 7px;
      font-size: 0.73rem;
      font-weight: 600;
      text-decoration: none;
      color: var(--smp-text-secondary);
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      transition: all 0.12s ease;
    }
    .quick-link:hover {
      background: var(--ws-soft);
      border-color: color-mix(in srgb, var(--ws-accent) 40%, var(--smp-border));
      color: var(--ws-accent);
    }

    /* Right rail */
    .hub-rail { display: grid; gap: 12px; }
    .rail-card {
      padding: 14px 16px;
      border-radius: var(--smp-radius-md);
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      box-shadow: var(--smp-shadow-sm);
      display: grid;
      gap: 10px;
    }
    .rail-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .rail-head h2 { margin: 0; font-size: 0.88rem; font-weight: 800; color: var(--smp-text); }
    .rail-link { font-size: 0.74rem; font-weight: 700; color: var(--smp-primary); text-decoration: none; }
    .rail-link:hover { text-decoration: underline; }
    .rail-empty { margin: 0; font-size: 0.8rem; color: var(--smp-muted); }

    .alerts-list { display: grid; gap: 7px; }
    .alert-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 10px;
      border-radius: var(--smp-radius-sm);
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border-soft, var(--smp-border));
      text-decoration: none;
      color: inherit;
      transition: border-color 0.12s ease, background 0.12s ease;
    }
    .alert-row:hover { border-color: var(--smp-primary); background: var(--smp-surface); }
    .alert-dot { width: 8px; height: 8px; border-radius: 999px; flex: 0 0 8px; background: var(--smp-primary); }
    .alert-row.tone-warning .alert-dot { background: var(--smp-warning); }
    .alert-row.tone-danger .alert-dot { background: var(--smp-danger); }
    .alert-row.tone-success .alert-dot { background: var(--smp-success); }
    .alert-copy { display: grid; gap: 1px; flex: 1; min-width: 0; }
    .alert-copy strong { font-size: 0.8rem; font-weight: 700; color: var(--smp-text); }
    .alert-copy small { font-size: 0.71rem; color: var(--smp-muted); }
    .alert-count {
      min-width: 24px;
      height: 22px;
      padding: 0 7px;
      border-radius: 999px;
      display: inline-grid;
      place-items: center;
      font-size: 0.72rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      color: var(--smp-text);
    }

    .inbox-preview { display: grid; gap: 6px; padding-top: 8px; border-top: 1px solid var(--smp-border-soft, var(--smp-border)); }
    .sub-label { font-size: 0.68rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--smp-muted); }
    .inbox-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 7px;
      background: var(--smp-surface-soft);
      text-decoration: none;
      color: inherit;
      font-size: 0.76rem;
    }
    .inbox-item strong { color: var(--smp-text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .inbox-item small { color: var(--smp-muted); font-variant-numeric: tabular-nums; flex: 0 0 auto; }

    .activity-list { display: grid; gap: 6px; }
    .activity-row {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      padding: 7px 8px;
      border-radius: var(--smp-radius-sm);
      text-decoration: none;
      color: inherit;
      border-bottom: 1px solid var(--smp-border-soft, var(--smp-border));
      transition: background 0.12s ease;
    }
    .activity-row:last-child { border-bottom: none; }
    .activity-row:hover { background: var(--smp-surface-soft); }
    .act-marker { width: 6px; height: 6px; border-radius: 999px; margin-top: 6px; background: var(--smp-primary); flex: 0 0 6px; }
    .act-body { display: grid; gap: 1px; min-width: 0; }
    .act-body strong { font-size: 0.78rem; font-weight: 600; color: var(--smp-text); line-height: 1.35; }
    .act-body small { font-size: 0.7rem; color: var(--smp-muted); font-variant-numeric: tabular-nums; }

    @media (max-width: 1380px) {
      .shortcuts-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (max-width: 1120px) {
      .hub-main-grid { grid-template-columns: 1fr; }
      .indicators-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 720px) {
      .hub-hero { flex-direction: column; align-items: flex-start; }
      .hero-user { width: 100%; }
      .shortcuts-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .workspace-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class WorkspaceHubPage implements OnInit {
  readonly session = inject(AuthSessionService);
  private readonly hubService = inject(WorkspaceHubService);
  private readonly setupRepo = inject(SetupRepository);
  private readonly dashboardRepo = inject(DashboardRepository);
  private readonly inboxService = inject(InboxReadService);
  private readonly currency = inject(CurrencyService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly today = new Date();
  readonly summary = signal<WorkspaceHubSummary | null>(null);
  readonly companyName = signal<string>('');
  readonly recentActivities = signal<DashboardActivity[]>([]);
  readonly inboxItems = signal<InboxEntry[]>([]);

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly visibleWorkspaces = computed(() => workspacesForRole(this.session.role()));

  readonly frequentShortcuts = computed<QuickShortcut[]>(() => {
    if (this.isAdmin()) {
      return [
        { id: 'sc-sale', labelKey: 'workspaces.hub.sc_new_sale', hintKey: 'workspaces.hub.sc_new_sale_hint', route: '/app/invoices/sale', icon: 'sale', tone: 'primary' },
        { id: 'sc-purchase', labelKey: 'workspaces.hub.sc_new_purchase', hintKey: 'workspaces.hub.sc_new_purchase_hint', route: '/app/stock/receiving/new', icon: 'purchase', tone: 'success' },
        { id: 'sc-customers', labelKey: 'workspaces.hub.sc_customers', hintKey: 'workspaces.hub.sc_customers_hint', route: '/app/admin/customers', icon: 'customers', tone: 'primary' },
        { id: 'sc-suppliers', labelKey: 'workspaces.hub.sc_suppliers', hintKey: 'workspaces.hub.sc_suppliers_hint', route: '/app/admin/suppliers', icon: 'suppliers', tone: 'success' },
        { id: 'sc-products', labelKey: 'workspaces.hub.sc_products', hintKey: 'workspaces.hub.sc_products_hint', route: '/app/products', icon: 'products', tone: 'warning' },
        { id: 'sc-sessions', labelKey: 'workspaces.hub.sc_sessions', hintKey: 'workspaces.hub.sc_sessions_hint', route: '/app/sessions', icon: 'session', tone: 'violet' },
      ];
    }
    return [
      { id: 'sc-my-session', labelKey: 'workspaces.hub.sc_my_session', hintKey: 'workspaces.hub.sc_my_session_hint', route: '/app/pos-management/daily-session', icon: 'session', tone: 'violet' },
      { id: 'sc-sale', labelKey: 'workspaces.hub.sc_new_sale', hintKey: 'workspaces.hub.sc_new_sale_hint', route: '/app/invoices/sale', icon: 'sale', tone: 'primary' },
      { id: 'sc-quick', labelKey: 'workspaces.hub.sc_quick_sale', hintKey: 'workspaces.hub.sc_quick_sale_hint', route: '/app/invoices/quick-sale', icon: 'quick', tone: 'success' },
      { id: 'sc-invoices', labelKey: 'workspaces.hub.sc_invoices', hintKey: 'workspaces.hub.sc_invoices_hint', route: '/app/invoices/history', icon: 'invoices', tone: 'primary' },
      { id: 'sc-catalog', labelKey: 'workspaces.hub.sc_catalog', hintKey: 'workspaces.hub.sc_catalog_hint', route: '/app/products', icon: 'products', tone: 'warning' },
      { id: 'sc-inventory', labelKey: 'workspaces.hub.sc_inventory', hintKey: 'workspaces.hub.sc_inventory_hint', route: '/app/stock/inventory', icon: 'inventory', tone: 'slate' },
    ];
  });

  readonly essentialIndicators = computed<EssentialIndicator[]>(() => {
    const s = this.summary();
    if (!s) return [];
    if (this.isAdmin()) {
      return [
        {
          id: 'ind-pending',
          labelKey: 'workspaces.hub.ind_pending_invoices',
          value: String(s.enterprise.pendingInvoices),
          route: '/app/invoices/history',
          tone: s.enterprise.pendingInvoices > 0 ? 'warning' : 'success',
        },
        {
          id: 'ind-alerts',
          labelKey: 'workspaces.hub.ind_stock_alerts',
          value: String(s.stock.alertsCount),
          route: '/app/stock/dashboard',
          tone: s.stock.alertsCount > 0 ? 'danger' : 'success',
        },
        {
          id: 'ind-sessions',
          labelKey: 'workspaces.hub.ind_open_sessions',
          value: String(s.sessions.openSessions),
          route: '/app/sessions',
          tone: 'violet',
        },
        {
          id: 'ind-partners',
          labelKey: 'workspaces.hub.ind_partners',
          value: `${s.enterprise.customersCount} / ${s.enterprise.suppliersCount}`,
          route: '/app/admin/customers',
          tone: 'primary',
        },
      ];
    }
    return [
      {
        id: 'ind-my-sessions',
        labelKey: 'workspaces.hub.ind_open_sessions',
        value: String(s.sessions.openSessions),
        route: '/app/pos-management/daily-session',
        tone: s.sessions.openSessions > 0 ? 'success' : 'warning',
      },
      {
        id: 'ind-catalog',
        labelKey: 'workspaces.hub.ind_products',
        value: String(s.stock.productsCount),
        route: '/app/products',
        tone: 'primary',
      },
      {
        id: 'ind-alerts',
        labelKey: 'workspaces.hub.ind_stock_alerts',
        value: String(s.stock.alertsCount),
        route: '/app/stock/dashboard',
        tone: s.stock.alertsCount > 0 ? 'danger' : 'success',
      },
      {
        id: 'ind-pending',
        labelKey: 'workspaces.hub.ind_pending_invoices',
        value: String(s.enterprise.pendingInvoices),
        route: '/app/invoices/history',
        tone: s.enterprise.pendingInvoices > 0 ? 'warning' : 'success',
      },
    ];
  });

  readonly usefulAlerts = computed<UsefulAlert[]>(() => {
    const s = this.summary();
    if (!s) return [];
    const alerts: UsefulAlert[] = [];
    if (s.stock.alertsCount > 0) {
      alerts.push({
        id: 'al-stock',
        label: this.translate.instant('workspaces.hub.alert_stock_label'),
        detail: this.translate.instant('workspaces.hub.alert_stock_detail'),
        route: '/app/stock/dashboard',
        tone: 'danger',
        count: s.stock.alertsCount,
      });
    }
    if (s.enterprise.pendingInvoices > 0) {
      alerts.push({
        id: 'al-pending',
        label: this.translate.instant('workspaces.hub.alert_pending_label'),
        detail: this.translate.instant('workspaces.hub.alert_pending_detail'),
        route: '/app/invoices/history',
        tone: 'warning',
        count: s.enterprise.pendingInvoices,
      });
    }
    if (s.sessions.openSessions > 0) {
      alerts.push({
        id: 'al-sessions',
        label: this.translate.instant('workspaces.hub.alert_sessions_label'),
        detail: this.translate.instant('workspaces.hub.alert_sessions_detail'),
        route: this.isAdmin() ? '/app/sessions' : '/app/pos-management/daily-session',
        tone: 'success',
        count: s.sessions.openSessions,
      });
    }
    return alerts;
  });

  readonly trackById = (_i: number, ws: WorkspaceDefinition) => ws.id;
  readonly trackByKey = (_i: number, item: { id: string }) => item.id;
  readonly trackByActivity = (i: number, act: DashboardActivity) => act.id ?? `${i}`;

  workspaceHome(ws: WorkspaceDefinition): string {
    return workspaceHomeRouteForRole(ws, this.session.role());
  }

  userInitials(name: string): string {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  ngOnInit(): void {
    this.hubService
      .getSummary()
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        if (data) this.summary.set(data);
      });

    this.setupRepo
      .getCompany()
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((company) => {
        if (company?.companyName) this.companyName.set(company.companyName);
      });

    this.dashboardRepo
      .getActivities(6)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        if (res?.recentActivities) {
          this.recentActivities.set(res.recentActivities.slice(0, 6));
        }
      });

    if (this.isAdmin()) {
      this.inboxService
        .getInbox(0, 4)
        .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
        .subscribe((res) => {
          const list = res?.entries ?? [];
          if (Array.isArray(list)) this.inboxItems.set(list.slice(0, 4));
        });
    }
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
