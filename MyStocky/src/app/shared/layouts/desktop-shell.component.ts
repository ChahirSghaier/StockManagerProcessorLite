import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, filter, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SmpRole } from '../../core/models/smp.types';
import { ApiUrlService } from '../../core/services/api-url.service';
import { AuthRepository } from '../../core/repositories/auth.repository';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { LocalConfigService } from '../../core/services/local-config.service';
import { ThemeService } from '../../core/services/theme.service';
import { ShellLayoutService } from '../../core/services/shell-layout.service';
import { UserContextService } from '../../core/services/user-context.service';
import { AgentDailySessionRepository } from '../../features/pos-management/data/agent-daily-session.repository';
import { LanguageSwitcherComponent } from '../ui/language-switcher.component';
import { SmpButtonComponent } from '../ui/smp-button.component';
import { routeTransition } from '../animations/dashboard.animations';
import { SmpEnumPipe } from '../pipes/smp-enum.pipe';
import { ToastContainerComponent } from '../ui/toast-container.component';
import {
  WorkspaceDefinition,
  WorkspaceNavItem,
  resolveWorkspaceForUrl,
  workspaceHomeRouteForRole,
  workspacesForRole,
} from '../../core/navigation/workspaces.config';
import { LocationStore } from '../../features/stock/stores/location.store';
import { DefaultLocationService } from '../../core/services/default-location.service';
import { EnterpriseConfigService } from '../../core/services/enterprise-config.service';

import { SmpCommandPaletteComponent } from '../../design-system';

export interface ShellNotificationItem {
  id?: string | number;
  title?: string;
  message?: string;
  createdAt?: string;
  read?: boolean;
  route?: string;
}

@Component({
  selector: 'app-desktop-shell',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    RouterOutlet,
    TranslatePipe,
    LanguageSwitcherComponent,
    SmpButtonComponent,
    SmpEnumPipe,
    ToastContainerComponent,
    SmpCommandPaletteComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [routeTransition],
  template: `
    <div class="shell" [class.collapsed]="collapsed()" [class.mobile-open]="mobileNavOpen()" [ngClass]="roleClass()">
      <div class="mobile-backdrop" *ngIf="mobileNavOpen()" (click)="mobileNavOpen.set(false)" aria-hidden="true"></div>

      <aside class="sidebar" [attr.aria-label]="'workspaces.hub.title' | translate">
        <div class="brand" [routerLink]="['/app/home']" [title]="'app.name' | translate">
          <img class="brand-mark" src="assets/icone_512.webp" alt="SMP Lite" />
          <div class="brand-copy">
            <strong>{{ 'app.name' | translate }}</strong>
            <span>{{ 'app.tagline' | translate }}</span>
          </div>
        </div>

        <nav class="nav" [attr.aria-label]="'workspaces.hub.title' | translate">
          <!-- Home mode: compact workspace switcher -->
          <ng-container *ngIf="!activeWorkspace()">
            <a
              [routerLink]="['/app/home']"
              class="nav-ws-link"
              [class.active]="isHomeActive()"
              [attr.aria-current]="isHomeActive() ? 'page' : null"
              [attr.title]="collapsed() ? ('workspaces.hub.home_nav' | translate) : null"
              (click)="closeMobileNav()"
            >
              <ng-container *ngTemplateOutlet="navIcon; context: { icon: 'DB' }" />
              <span class="nav-copy"><strong>{{ 'workspaces.hub.home_nav' | translate }}</strong></span>
            </a>

            <a
              [routerLink]="['/app/dashboard']"
              class="nav-ws-link"
              [attr.title]="collapsed() ? ('welcome_bar.sc_dashboard' | translate) : null"
              (click)="closeMobileNav()"
            >
              <ng-container *ngTemplateOutlet="navIcon; context: { icon: 'STATS' }" />
              <span class="nav-copy"><strong>{{ 'welcome_bar.sc_dashboard' | translate }}</strong></span>
            </a>

            <hr class="nav-divider" />

            <a
              *ngFor="let ws of availableWorkspaces(); trackBy: trackByWorkspace"
              [routerLink]="workspaceHome(ws)"
              class="nav-ws-link"
              [attr.title]="collapsed() ? (ws.labelKey | translate) : null"
              (click)="closeMobileNav()"
            >
              <ng-container *ngTemplateOutlet="navIcon; context: { icon: ws.icon }" />
              <span class="nav-copy"><strong>{{ ws.labelKey | translate }}</strong></span>
            </a>
          </ng-container>

          <!-- Workspace mode: back to hub + contextual secondary nav -->
          <ng-container *ngIf="activeWorkspace() as ws">
            <a
              [routerLink]="['/app/home']"
              class="nav-back-home"
              [attr.title]="collapsed() ? ('workspaces.hub.back_home' | translate) : null"
              (click)="closeMobileNav()"
            >
              <b class="ws-back-arrow" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15">
                  <line x1="19" y1="12" x2="5" y2="12"></line>
                  <polyline points="12 19 5 12 12 5"></polyline>
                </svg>
              </b>
              <span class="nav-copy"><strong>{{ 'workspaces.hub.back_home' | translate }}</strong></span>
            </a>

            <div class="ws-context-card" [attr.data-tone]="ws.tone" *ngIf="!collapsed()">
              <ng-container *ngTemplateOutlet="navIcon; context: { icon: ws.icon }" />
              <div class="ws-context-copy">
                <span class="ws-context-label">{{ 'workspaces.hub.active_space' | translate }}</span>
                <strong>{{ ws.labelKey | translate }}</strong>
              </div>
            </div>

            <hr class="nav-divider" />

            <a
              *ngFor="let item of activeWorkspaceItems(); trackBy: trackByWorkspaceItem"
              [routerLink]="item.route"
              class="nav-ws-item"
              [class.active]="isWorkspaceItemActive(item)"
              [attr.aria-current]="isWorkspaceItemActive(item) ? 'page' : null"
              [attr.title]="collapsed() ? (item.labelKey | translate) : null"
              (click)="closeMobileNav()"
            >
              <ng-container *ngTemplateOutlet="navIcon; context: { icon: item.icon }" />
              <span class="nav-copy"><strong>{{ item.labelKey | translate }}</strong></span>
            </a>
          </ng-container>
        </nav>

        <ng-template #navIcon let-icon="icon">
          <b [ngSwitch]="icon">
            <svg *ngSwitchCase="'STATS'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
            <svg *ngSwitchCase="'ENT'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect><path d="M9 22v-4h6v4"></path><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"></path></svg>
            <svg *ngSwitchCase="'DB'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
            <svg *ngSwitchCase="'FA'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            <svg *ngSwitchCase="'PR'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="16.5" y1="9.4" x2="7.5" y2="4.21"></line><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
            <svg *ngSwitchCase="'PLUS'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
            <svg *ngSwitchCase="'CAT'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="12" y1="11" x2="12" y2="17"></line><line x1="9" y1="14" x2="15" y2="14"></line></svg>
            <svg *ngSwitchCase="'ST'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
            <svg *ngSwitchCase="'LOC'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
            <svg *ngSwitchCase="'HIST'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            <svg *ngSwitchCase="'IB'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M22 12h-5l-2 3H9l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
            <svg *ngSwitchCase="'CL'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            <svg *ngSwitchCase="'RP'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
            <svg *ngSwitchCase="'PROM'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
            <svg *ngSwitchCase="'USR'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            <svg *ngSwitchCase="'CFG'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-2.82.33 1.65 1.65 0 0 1-1.5 1.1h-.08a1.65 1.65 0 0 1-1.5-1.1 1.65 1.65 0 0 0-1.82-.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 1-1.1-1.5v-.08a1.65 1.65 0 0 1 1.1-1.5 1.65 1.65 0 0 0 .33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 1 1.5-1.1h.08a1.65 1.65 0 0 1 1.5 1.1 1.65 1.65 0 0 0 1.82.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 1 1.1 1.5v.08a1.65 1.65 0 0 1-1.1 1.5z"></path></svg>
            <svg *ngSwitchCase="'SA'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"></circle><path d="M2 12h20"></path><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
            <svg *ngSwitchCase="'SYS'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
            <svg *ngSwitchCase="'PAY'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>
            <svg *ngSwitchCase="'CASH'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="2" y="6" width="20" height="12" rx="2"></rect><circle cx="12" cy="12" r="2"></circle><path d="M6 12h.01M18 12h.01"></path></svg>
            <svg *ngSwitchCase="'IN'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="7 13 12 18 17 13"></polyline><polyline points="12 18 12 6"></polyline><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path></svg>
            <svg *ngSwitchCase="'OUT'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="7 11 12 6 17 11"></polyline><polyline points="12 6 12 18"></polyline><path d="M21 9V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v4"></path></svg>
            <svg *ngSwitchCase="'TR'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
            <svg *ngSwitchCase="'CNT'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect><line x1="9" y1="12" x2="15" y2="12"></line><line x1="9" y1="16" x2="13" y2="16"></line></svg>
            <svg *ngSwitchCase="'WH'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
            <svg *ngSwitchCase="'ORG'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="8.5" y="14" width="7" height="7"></rect><path d="M10 6.5h4"></path><path d="M12 10v4"></path></svg>
            <svg *ngSwitchCase="'RSV'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
            <svg *ngSwitchCase="'RCV'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 8v13H3V8"></path><path d="M1 3h22v5H1z"></path><path d="M10 12h4"></path></svg>
            <svg *ngSwitchCase="'RTN'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>
            <svg *ngSwitchCase="'IS'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M9 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-5"></path><rect x="9" y="3" width="6" height="4" rx="1"></rect><path d="M8 13h8"></path><path d="M8 17h5"></path></svg>
            <svg *ngSwitchCase="'SV'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a6 6 0 0 1-7.8 7.8l-5.7 5.7a2 2 0 0 1-2.8-2.8l5.7-5.7a6 6 0 0 1 7.8-7.8z"></path></svg>
            <svg *ngSwitchCase="'PRN'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
            <svg *ngSwitchCase="'SCAN'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 7V5a2 2 0 0 1 2-2h2"></path><path d="M17 3h2a2 2 0 0 1 2 2v2"></path><path d="M21 17v2a2 2 0 0 1-2 2h-2"></path><path d="M7 21H5a2 2 0 0 1-2-2v-2"></path><path d="M7 8v8"></path><path d="M11 8v8"></path><path d="M15 8v8"></path><path d="M18 8v8"></path></svg>
            <svg *ngSwitchCase="'ANALYTICS'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>
            <svg *ngSwitchCase="'STAMP'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><circle cx="12" cy="11" r="3"></circle></svg>
            <svg *ngSwitchCase="'KEY'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path></svg>
            <svg *ngSwitchCase="'BACKUP'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            <svg *ngSwitchDefault viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
          </b>
        </ng-template>

        <div class="sidebar-footer">
          <div class="role-card" [attr.title]="collapsed() ? ((session.role() ?? 'AGENT') | smpEnum:'role') : null">
            <img [src]="persona().icon" class="role-icon" alt="" />
            <div class="role-copy">
              <strong>{{ (session.role() ?? 'AGENT') | smpEnum:'role' }}</strong>
              <span>{{ user()?.fullName || (persona().focusKey | translate) }}</span>
            </div>
          </div>
          <button
            class="logout"
            type="button"
            (click)="logout()"
            [attr.aria-label]="'shell.logout' | translate"
            [attr.title]="collapsed() ? ('shell.logout' | translate) : null"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            <span>{{ 'shell.logout' | translate }}</span>
          </button>
        </div>
      </aside>

      <main class="main">
        <header class="topbar" [class.sidebar-is-collapsed]="collapsed()">
          <div class="topbar-start">
            <button
              smpButton
              variant="icon"
              size="sm"
              class="sidebar-toggle-btn"
              type="button"
              (click)="toggleSidebar()"
              [attr.aria-expanded]="!collapsed()"
              [attr.aria-label]="(collapsed() ? 'shell.sidebar_expand' : 'shell.sidebar_collapse') | translate"
              [title]="(collapsed() ? 'shell.sidebar_expand' : 'shell.sidebar_collapse') | translate"
            >
              <svg *ngIf="!collapsed()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="2"></rect>
                <line x1="9" y1="3" x2="9" y2="21"></line>
                <polyline points="15 10 13 12 15 14"></polyline>
              </svg>
              <svg *ngIf="collapsed()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="2"></rect>
                <line x1="9" y1="3" x2="9" y2="21"></line>
                <polyline points="13 10 15 12 13 14"></polyline>
              </svg>
            </button>

            <button
              smpButton
              variant="icon"
              size="sm"
              class="mobile-menu"
              type="button"
              (click)="toggleMobileNav()"
              [attr.aria-expanded]="mobileNavOpen()"
              [attr.aria-label]="'shell.mobile_menu' | translate"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="17" height="17" aria-hidden="true">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>

            <div class="breadcrumb-block">
              <nav class="breadcrumb" [attr.aria-label]="'shell.breadcrumb_aria' | translate">
                <a [routerLink]="['/app/home']" class="crumb-root">{{ 'app.name' | translate }}</a>
                <ng-container *ngIf="activeWorkspace() as ws">
                  <span class="crumb-sep" aria-hidden="true">/</span>
                  <a [routerLink]="workspaceHome(ws)" class="crumb-ws">{{ ws.labelKey | translate }}</a>
                </ng-container>
              </nav>
              <h1 class="page-heading">{{ activeTitle() | translate }}</h1>
            </div>
          </div>

          <button
            type="button"
            class="cmd-trigger"
            (click)="commandPaletteOpen.set(true)"
            [attr.aria-label]="'workspaces.palette.title' | translate"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <span class="cmd-trigger-label">{{ 'workspaces.shell.search_trigger' | translate }}</span>
            <kbd class="cmd-kbd">Ctrl K</kbd>
          </button>

          <div class="topbar-end">
            <a
              class="session-pill"
              [class.is-open]="context().cash.status === 'OUVERTE'"
              [class.is-required]="saleRequiresSession()"
              [routerLink]="session.role() === 'ADMIN' ? ['/app/pos-management/sessions'] : ['/app/pos-management/daily-session']"
              [title]="context().cash.status === 'OUVERTE' ? ('shell.session_open_short' | translate) : ('shell.session_none_short' | translate)"
            >
              <span class="session-dot" aria-hidden="true"></span>
              <span class="session-pill-label">
                {{ context().cash.status === 'OUVERTE'
                  ? ('shell.session_open_short' | translate)
                  : ('shell.session_none_short' | translate) }}
              </span>
            </a>

            <div class="quick-actions-desktop">
              <a
                smpButton
                [variant]="saleRequiresSession() ? 'warning' : 'primary'"
                size="sm"
                [routerLink]="saleShortcutRoute()"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="13" height="13" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                <span>{{ saleShortcutLabelKey() | translate }}</span>
              </a>
              <a
                smpButton
                variant="secondary"
                size="sm"
                *ngIf="session.role() === 'ADMIN'"
                [routerLink]="['/app/stock/receiving/new']"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="13" height="13" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                <span>{{ 'workspaces.shell.quick_purchase' | translate }}</span>
              </a>
            </div>

            <!-- Overflow actions menu on compact viewports -->
            <div class="menu-anchor actions-overflow-anchor" (click)="$event.stopPropagation()">
              <button
                smpButton
                variant="secondary"
                size="sm"
                type="button"
                (click)="toggleMenu('actions')"
                [attr.aria-expanded]="openMenu() === 'actions'"
              >
                <span>{{ 'shell.more_actions' | translate }}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              <div class="topbar-popover" *ngIf="openMenu() === 'actions'" role="menu">
                <a class="popover-item" role="menuitem" [routerLink]="saleShortcutRoute()" (click)="closeMenus()">
                  <strong>{{ saleShortcutLabelKey() | translate }}</strong>
                </a>
                <a class="popover-item" role="menuitem" *ngIf="session.role() === 'ADMIN'" [routerLink]="['/app/stock/receiving/new']" (click)="closeMenus()">
                  <span>{{ 'workspaces.shell.quick_purchase' | translate }}</span>
                </a>
                <a class="popover-item" role="menuitem" [routerLink]="['/app/pos-management/daily-session']" (click)="closeMenus()">
                  <span>{{ 'shell.session_open_cta' | translate }}</span>
                </a>
              </div>
            </div>

            <span class="location-pill" [class.unavailable]="locationContext().state !== 'ok'" [attr.aria-label]="'shell.location_aria' | translate">
              <ng-container *ngIf="locationContext().state === 'ok'">
                <b>{{ locationContext().code }}</b>
                <span class="loc-label">{{ locationContext().label }}</span>
              </ng-container>
              <ng-container *ngIf="locationContext().state !== 'ok'">
                <span class="loc-unavailable">{{ 'shell.location_unavailable' | translate }}</span>
              </ng-container>
            </span>

            <div class="menu-anchor" (click)="$event.stopPropagation()">
              <button
                smpButton
                variant="icon"
                size="sm"
                class="notif-btn"
                type="button"
                (click)="toggleMenu('notifications')"
                [attr.aria-expanded]="openMenu() === 'notifications'"
                [attr.aria-label]="'shell.notifications' | translate"
                [title]="'shell.notifications' | translate"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                </svg>
                <span class="notif-count tabular" *ngIf="unreadNotificationsCount() > 0">{{ unreadNotificationsCount() }}</span>
              </button>
              <div class="topbar-popover popover-wide" *ngIf="openMenu() === 'notifications'" role="dialog" [attr.aria-label]="'shell.notifications' | translate">
                <div class="popover-head">
                  <strong>{{ 'shell.notifications' | translate }}</strong>
                </div>
                <div class="popover-body" *ngIf="notificationsLoading()">
                  <p class="popover-muted">{{ 'shell.notifications_loading' | translate }}</p>
                </div>
                <div class="popover-body" *ngIf="!notificationsLoading() && notifications().length === 0">
                  <p class="popover-muted">{{ 'shell.notifications_empty' | translate }}</p>
                </div>
                <div class="notif-list" *ngIf="!notificationsLoading() && notifications().length > 0">
                  <ng-container *ngFor="let item of notifications(); trackBy: trackByIndex">
                    <a
                      *ngIf="item.route; else plainNotif"
                      class="notif-item"
                      [routerLink]="item.route"
                      (click)="closeMenus()"
                    >
                      <strong>{{ item.title || ('shell.notifications' | translate) }}</strong>
                      <span *ngIf="item.message">{{ item.message }}</span>
                    </a>
                    <ng-template #plainNotif>
                      <div class="notif-item">
                        <strong>{{ item.title || ('shell.notifications' | translate) }}</strong>
                        <span *ngIf="item.message">{{ item.message }}</span>
                      </div>
                    </ng-template>
                  </ng-container>
                </div>
              </div>
            </div>

            <div class="header-prefs-desktop">
              <app-language-switcher />
              <button
                smpButton
                variant="icon"
                size="sm"
                type="button"
                (click)="theme.toggle()"
                [attr.aria-label]="'shell.toggle_theme' | translate"
                [title]="'shell.toggle_theme' | translate"
              >
                <svg *ngIf="theme.effectiveTheme() === 'dark'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
                  <circle cx="12" cy="12" r="5"></circle>
                  <line x1="12" y1="1" x2="12" y2="3"></line>
                  <line x1="12" y1="21" x2="12" y2="23"></line>
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                  <line x1="1" y1="12" x2="3" y2="12"></line>
                  <line x1="21" y1="12" x2="23" y2="12"></line>
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
                </svg>
                <svg *ngIf="theme.effectiveTheme() !== 'dark'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                </svg>
              </button>
            </div>

            <div class="menu-anchor" (click)="$event.stopPropagation()">
              <button
                type="button"
                class="account-trigger"
                (click)="toggleMenu('account')"
                [attr.aria-expanded]="openMenu() === 'account'"
                [attr.aria-label]="'shell.account_menu' | translate"
              >
                <img [src]="persona().icon" class="account-avatar" alt="" />
                <span class="account-name">{{ user()?.fullName || ((session.role() ?? 'AGENT') | smpEnum:'role') }}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              <div class="topbar-popover popover-account" *ngIf="openMenu() === 'account'" role="menu">
                <div class="account-card-head">
                  <strong>{{ user()?.fullName || ((session.role() ?? 'AGENT') | smpEnum:'role') }}</strong>
                  <span>{{ (session.role() ?? 'AGENT') | smpEnum:'role' }}</span>
                </div>
                <div class="popover-prefs-mobile">
                  <app-language-switcher />
                  <button smpButton variant="secondary" size="sm" type="button" (click)="theme.toggle()">
                    {{ 'shell.toggle_theme' | translate }}
                  </button>
                </div>
                <a class="popover-item" role="menuitem" [routerLink]="['/app/pos-management/daily-session']" (click)="closeMenus()">
                  <span>{{ 'shell.session_open_cta' | translate }}</span>
                </a>
                <a class="popover-item" role="menuitem" *ngIf="session.role() === 'ADMIN'" [routerLink]="['/app/settings/company']" (click)="closeMenus()">
                  <span>{{ 'shell.profile_settings' | translate }}</span>
                </a>
                <button class="popover-item popover-danger" role="menuitem" type="button" (click)="closeMenus(); logout()">
                  <span>{{ 'shell.logout' | translate }}</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        <app-toast-container />

        <section #contentArea class="content">
          <div class="route-wrapper" [@routeTransition]="o.activatedRouteData['animation']">
            <router-outlet #o="outlet" />
          </div>
        </section>
      </main>

      <app-smp-command-palette
        [open]="commandPaletteOpen()"
        [role]="currentRole()"
        (close)="commandPaletteOpen.set(false)"
      />
    </div>
  `,
  styles: [
    `
      .shell {
        height: 100dvh;
        display: grid;
        grid-template-columns: var(--smp-density-sidebar-width) minmax(0, 1fr);
        background: var(--smp-bg);
        transition: grid-template-columns .18s ease;
        overflow: hidden;
      }
      .shell.collapsed {
        grid-template-columns: var(--smp-density-sidebar-collapsed-width) minmax(0, 1fr);
      }

      /* ── Zone 1: Slim Enterprise Sidebar ─────────────────────────────────── */
      .sidebar {
        height: 100dvh;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 10px 8px;
        border-inline-end: 1px solid var(--smp-border);
        background: var(--smp-surface);
        overflow: hidden;
        min-height: 0;
        z-index: 200;
      }
      .collapsed .sidebar { padding: 10px 6px; }

      .brand {
        display: grid;
        grid-template-columns: 32px minmax(0, 1fr);
        gap: 10px;
        align-items: center;
        min-height: 40px;
        padding: 2px 4px 10px;
        border-bottom: 1px solid var(--smp-border-soft);
        cursor: pointer;
      }
      .collapsed .brand {
        grid-template-columns: 1fr;
        justify-items: center;
        gap: 6px;
        padding: 2px 0 8px;
      }
      .brand-mark { width: 32px; height: 32px; border-radius: 8px; object-fit: cover; background: var(--smp-surface-soft); }
      .brand-copy { min-width: 0; display: grid; }
      .brand-copy strong { color: var(--smp-text); font-size: .92rem; font-weight: 800; line-height: 1.15; letter-spacing: -0.02em; }
      .brand-copy span { color: var(--smp-muted); font-size: .68rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .collapsed .brand-copy,
      .collapsed .nav-copy,
      .collapsed .logout span,
      .collapsed .role-copy { display: none; }

      .nav { display: grid; gap: 2px; overflow-y: auto; align-content: start; padding: 2px 1px; min-height: 0; flex: 1; }
      .nav::-webkit-scrollbar { width: 5px; }
      .nav::-webkit-scrollbar-thumb { background: var(--smp-border-strong); border-radius: 999px; }

      .nav a {
        position: relative;
        display: grid;
        grid-template-columns: 30px minmax(0, 1fr);
        gap: 8px;
        align-items: center;
        min-height: 36px;
        padding: 4px 7px;
        border-radius: var(--smp-radius-sm);
        color: var(--smp-text-secondary);
        text-decoration: none;
        border: 1px solid transparent;
        font-size: .84rem;
        font-weight: 600;
        transition: background var(--smp-transition-fast), color var(--smp-transition-fast), border-color var(--smp-transition-fast);
      }
      .collapsed .nav a { grid-template-columns: 30px; justify-content: center; padding: 4px 0; }
      .nav a::before {
        content: '';
        position: absolute;
        inset-inline-start: 0;
        top: 8px;
        bottom: 8px;
        width: 3px;
        border-radius: 999px;
        background: transparent;
      }
      .nav b {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 7px;
        background: transparent;
        color: var(--smp-muted);
      }
      .nav-copy { display: flex; flex-direction: column; min-width: 0; }
      .nav-copy strong { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
      .nav a:hover { background: var(--smp-surface-soft); color: var(--smp-text); }
      .nav a.active {
        background: var(--smp-role-soft, var(--smp-primary-soft));
        color: var(--smp-role-accent, var(--smp-primary));
        border-color: color-mix(in srgb, var(--smp-role-accent, var(--smp-primary)) 18%, transparent);
      }
      .nav a.active strong { font-weight: 700; }
      .nav a.active::before { background: var(--smp-role-accent, var(--smp-primary)); }
      .nav a.active b,
      .nav a:hover b { color: var(--smp-role-accent, var(--smp-primary)); }
      .nav a:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 1px; }

      .nav-divider { margin: 6px 4px; border: none; border-top: 1px solid var(--smp-border-soft); }
      .nav a.nav-back-home {
        background: var(--smp-surface-soft);
        border-color: var(--smp-border);
        color: var(--smp-text);
        font-size: .8rem;
      }
      .nav a.nav-back-home:hover { background: var(--smp-surface-raised); border-color: var(--smp-border-strong); }

      .ws-context-card {
        display: grid;
        grid-template-columns: 28px minmax(0, 1fr);
        gap: 8px;
        align-items: center;
        padding: 8px 9px;
        margin-top: 4px;
        border-radius: var(--smp-radius-sm);
        border: 1px solid color-mix(in srgb, var(--smp-primary) 22%, var(--smp-border));
        background: color-mix(in srgb, var(--smp-primary) 7%, var(--smp-surface));
      }
      .ws-context-card b { color: var(--smp-primary); }
      .ws-context-card[data-tone="success"] { border-color: color-mix(in srgb, #10b981 26%, var(--smp-border)); background: color-mix(in srgb, #10b981 8%, var(--smp-surface)); }
      .ws-context-card[data-tone="success"] b { color: #059669; }
      .ws-context-card[data-tone="warning"] { border-color: color-mix(in srgb, #f59e0b 26%, var(--smp-border)); background: color-mix(in srgb, #f59e0b 8%, var(--smp-surface)); }
      .ws-context-card[data-tone="warning"] b { color: #d97706; }
      .ws-context-card[data-tone="violet"] { border-color: color-mix(in srgb, #8b5cf6 26%, var(--smp-border)); background: color-mix(in srgb, #8b5cf6 8%, var(--smp-surface)); }
      .ws-context-card[data-tone="violet"] b { color: #7c3aed; }
      .ws-context-card[data-tone="slate"] { border-color: color-mix(in srgb, #64748b 26%, var(--smp-border)); background: color-mix(in srgb, #64748b 8%, var(--smp-surface)); }
      .ws-context-card[data-tone="slate"] b { color: #475569; }
      .ws-context-copy { min-width: 0; display: grid; gap: 1px; }
      .ws-context-label { color: var(--smp-muted); font-size: .64rem; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; }
      .ws-context-copy strong { color: var(--smp-text); font-size: .84rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      .sidebar-footer { margin-top: auto; display: grid; gap: 6px; padding-top: 8px; border-top: 1px solid var(--smp-border-soft); }
      .role-card {
        display: grid;
        grid-template-columns: 28px minmax(0, 1fr);
        gap: 8px;
        align-items: center;
        padding: 7px 8px;
        border-radius: var(--smp-radius-sm);
        border: 1px solid var(--smp-border);
        background: var(--smp-surface-soft);
      }
      .collapsed .role-card { grid-template-columns: 1fr; justify-items: center; padding: 6px; }
      .role-icon { width: 26px; height: 26px; border-radius: 7px; object-fit: contain; }
      .role-copy { min-width: 0; display: grid; }
      .role-copy strong { color: var(--smp-text); font-size: .78rem; font-weight: 700; line-height: 1.2; }
      .role-copy span { color: var(--smp-muted); font-size: .7rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .logout {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        height: 34px;
        border: 1px solid var(--smp-border);
        border-radius: var(--smp-radius-sm);
        padding: 0 10px;
        background: var(--smp-surface);
        color: var(--smp-text-secondary);
        font-size: .8rem;
        font-weight: 600;
        cursor: pointer;
        transition: all var(--smp-transition-fast);
      }
      .logout:hover { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: var(--smp-danger-border); }
      .logout:focus-visible { outline: 2px solid var(--smp-danger); outline-offset: 2px; }
      .collapsed .logout { padding: 0; }

      /* ── Zone 2: Synchronized Sticky Topbar ─────────────────────────────── */
      .main { min-width: 0; height: 100dvh; overflow-y: auto; overflow-x: hidden; position: relative; display: flex; flex-direction: column; }
      .topbar {
        min-height: var(--smp-density-topbar-height);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 0 16px;
        background: var(--smp-surface);
        border-bottom: 1px solid var(--smp-border);
        position: sticky;
        top: 0;
        z-index: 120;
        flex: 0 0 auto;
        width: 100%;
        box-sizing: border-box;
      }
      .topbar-start { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 0 1 auto; }
      .sidebar-toggle-btn { flex: 0 0 auto; }
      .mobile-menu { display: none; flex: 0 0 auto; }

      .breadcrumb-block { min-width: 0; display: grid; gap: 0; }
      .breadcrumb { display: flex; align-items: center; gap: 5px; font-size: .69rem; color: var(--smp-muted); line-height: 1.2; }
      .breadcrumb a { color: var(--smp-muted); text-decoration: none; font-weight: 600; white-space: nowrap; }
      .breadcrumb a:hover { color: var(--smp-primary); }
      .crumb-sep { opacity: .55; }
      .page-heading {
        margin: 0;
        font-size: .96rem;
        font-weight: 700;
        line-height: 1.22;
        letter-spacing: -0.02em;
        color: var(--smp-text);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .cmd-trigger {
        flex: 0 1 280px;
        min-width: 130px;
        height: 32px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 10px;
        border: 1px solid var(--smp-border);
        border-radius: var(--smp-radius-sm);
        background: var(--smp-surface-soft);
        color: var(--smp-muted);
        font: inherit;
        font-size: .78rem;
        cursor: pointer;
        transition: border-color var(--smp-transition-fast), background var(--smp-transition-fast), color var(--smp-transition-fast);
      }
      .cmd-trigger:hover { border-color: var(--smp-border-strong); background: var(--smp-surface); color: var(--smp-text); }
      .cmd-trigger:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
      .cmd-trigger-label { flex: 1; text-align: start; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cmd-kbd {
        padding: 2px 5px;
        border-radius: 5px;
        border: 1px solid var(--smp-border);
        background: var(--smp-surface);
        color: var(--smp-muted);
        font-family: inherit;
        font-size: .64rem;
        font-weight: 700;
        white-space: nowrap;
      }

      .topbar-end { display: flex; align-items: center; gap: 7px; flex: 0 0 auto; min-width: 0; }
      .quick-actions-desktop { display: flex; align-items: center; gap: 6px; }
      .actions-overflow-anchor { display: none; }
      .header-prefs-desktop { display: flex; align-items: center; gap: 6px; }

      .session-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 30px;
        padding: 0 9px;
        border: 1px solid var(--smp-border);
        border-radius: var(--smp-radius-sm);
        background: var(--smp-surface-soft);
        color: var(--smp-text-secondary);
        font-size: .74rem;
        font-weight: 600;
        text-decoration: none;
        white-space: nowrap;
      }
      .session-pill:hover { border-color: var(--smp-border-strong); color: var(--smp-text); }
      .session-pill.is-open {
        background: color-mix(in srgb, var(--smp-success) 10%, var(--smp-surface));
        border-color: color-mix(in srgb, var(--smp-success) 32%, var(--smp-border));
        color: var(--smp-success-deep, #065f46);
      }
      .session-pill.is-required {
        background: color-mix(in srgb, var(--smp-warning) 12%, var(--smp-surface));
        border-color: color-mix(in srgb, var(--smp-warning) 40%, var(--smp-border));
        color: var(--smp-warning-deep, #92400e);
      }
      .session-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--smp-muted); flex-shrink: 0; }
      .session-pill.is-open .session-dot { background: var(--smp-success); }
      .session-pill.is-required .session-dot { background: var(--smp-warning); }

      .location-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 30px;
        padding: 0 8px;
        border: 1px solid var(--smp-border);
        border-radius: var(--smp-radius-sm);
        font-size: .72rem;
        color: var(--smp-text-secondary);
        background: var(--smp-surface-soft);
        white-space: nowrap;
      }
      .location-pill b { color: var(--smp-primary); font-weight: 800; }
      .location-pill.unavailable { border-style: dashed; opacity: .75; }

      .menu-anchor { position: relative; }
      .notif-btn { position: relative; }
      .notif-count {
        position: absolute;
        inset-block-start: -4px;
        inset-inline-end: -4px;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;
        border-radius: 999px;
        background: var(--smp-danger);
        color: #fff;
        font-size: .64rem;
        font-weight: 800;
        display: grid;
        place-items: center;
        line-height: 1;
      }

      .account-trigger {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 32px;
        padding: 0 8px 0 4px;
        border: 1px solid var(--smp-border);
        border-radius: var(--smp-radius-sm);
        background: var(--smp-surface);
        color: var(--smp-text);
        font: inherit;
        font-size: .76rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: background var(--smp-transition-fast), border-color var(--smp-transition-fast);
      }
      .account-trigger:hover { background: var(--smp-surface-soft); border-color: var(--smp-border-strong); }
      .account-trigger:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
      .account-avatar { width: 22px; height: 22px; border-radius: 6px; object-fit: contain; }
      .account-name { max-width: 118px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

      .topbar-popover {
        position: absolute;
        inset-block-start: calc(100% + 6px);
        inset-inline-end: 0;
        min-width: 196px;
        padding: 6px;
        border: 1px solid var(--smp-border-strong);
        border-radius: 10px;
        background: var(--smp-surface);
        box-shadow: var(--smp-shadow-xl);
        display: grid;
        gap: 2px;
        z-index: 260;
      }
      .popover-wide { width: min(320px, 86vw); padding: 0; overflow: hidden; }
      .popover-account { min-width: 220px; }
      .popover-head { padding: 10px 12px; border-bottom: 1px solid var(--smp-border-soft); font-size: .8rem; color: var(--smp-text); }
      .popover-body { padding: 14px 12px; }
      .popover-muted { margin: 0; color: var(--smp-muted); font-size: .78rem; }
      .notif-list { display: grid; max-height: 280px; overflow-y: auto; }
      .notif-item {
        display: grid;
        gap: 2px;
        padding: 9px 12px;
        border-bottom: 1px solid var(--smp-border-soft);
        text-decoration: none;
        color: var(--smp-text);
        font-size: .78rem;
      }
      .notif-item:last-child { border-bottom: 0; }
      .notif-item:hover { background: var(--smp-surface-soft); }
      .notif-item span { color: var(--smp-muted); font-size: .73rem; }
      .account-card-head {
        display: grid;
        gap: 1px;
        padding: 8px 10px;
        margin-bottom: 4px;
        border-bottom: 1px solid var(--smp-border-soft);
      }
      .account-card-head strong { font-size: .82rem; color: var(--smp-text); }
      .account-card-head span { font-size: .72rem; color: var(--smp-muted); }
      .popover-prefs-mobile { display: none; gap: 6px; align-items: center; justify-content: space-between; padding: 6px 8px; border-bottom: 1px solid var(--smp-border-soft); margin-bottom: 4px; }
      .popover-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        padding: 7px 10px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--smp-text);
        text-decoration: none;
        font: inherit;
        font-size: .79rem;
        font-weight: 600;
        text-align: start;
        cursor: pointer;
      }
      .popover-item:hover { background: var(--smp-surface-soft); }
      .popover-danger { color: var(--smp-danger); }
      .popover-danger:hover { background: var(--smp-danger-soft); }
      .tabular { font-variant-numeric: tabular-nums; }

      /* ── Zone 3: Workspace Canvas ────────────────────────────────────────── */
      .content { flex: 1; width: 100%; max-width: none; margin: 0; padding: 14px 18px 28px; min-width: 0; box-sizing: border-box; }
      .mobile-backdrop { display: none; }

      @media (max-width: 1400px) {
        .loc-label { display: none; }
        .cmd-trigger { flex: 0 1 210px; min-width: 120px; }
      }
      @media (max-width: 1220px) {
        .header-prefs-desktop { display: none; }
        .popover-prefs-mobile { display: flex; }
        .account-name { max-width: 84px; }
      }
      @media (max-width: 1120px) {
        .quick-actions-desktop { display: none; }
        .actions-overflow-anchor { display: block; }
        .session-pill-label { display: none; }
        .session-pill { padding: 0 8px; }
      }
      @media (max-width: 860px) {
        .shell, .shell.collapsed { grid-template-columns: 1fr; }
        .sidebar-toggle-btn { display: none; }
        .sidebar {
          position: fixed;
          inset-block: 0;
          inset-inline-start: 0;
          width: min(268px, 84vw);
          transform: translateX(-105%);
          transition: transform .2s ease;
          box-shadow: var(--smp-shadow-xl);
        }
        .shell.mobile-open .sidebar { transform: translateX(0); }
        .mobile-backdrop { display: block; position: fixed; inset: 0; background: rgba(15, 23, 42, .35); z-index: 190; }
        .mobile-menu { display: inline-flex; }
        .topbar { padding: 0 12px; gap: 8px; }
        .cmd-trigger { flex: 0 0 auto; min-width: 0; padding: 0 9px; }
        .cmd-trigger-label, .cmd-kbd, .location-pill, .account-name { display: none; }
        .account-trigger { padding: 0 6px; }
        .content { padding: 12px 12px 24px; }
      }

      /* Logical CSS properties (border-inline-end, inset-inline-start) already mirror automatically in RTL.
         Only physical transform/SVG-direction overrides belong here — zero double reversal. */
      :host-context(html[dir="rtl"]) .nav-copy { text-align: end; }
      :host-context(html[dir="rtl"]) .ws-back-arrow svg,
      :host-context(html[dir="rtl"]) .logout svg,
      :host-context(html[dir="rtl"]) .sidebar-toggle-btn svg { transform: scaleX(-1); }
      :host-context(html[dir="rtl"]) .account-trigger { padding: 0 4px 0 8px; }
      @media (max-width: 860px) {
        :host-context(html[dir="rtl"]) .sidebar { transform: translateX(105%); }
        :host-context(html[dir="rtl"]) .shell.mobile-open .sidebar { transform: translateX(0); }
      }
    `,
  ],
})
export class DesktopShellComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly shellLayout = inject(ShellLayoutService);
  private readonly localConfig = inject(LocalConfigService);
  private readonly auth = inject(AuthRepository);
  readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  readonly theme = inject(ThemeService);
  readonly userContext = inject(UserContextService);
  private readonly translate = inject(TranslateService);
  private readonly dailySessionRepository = inject(AgentDailySessionRepository);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locationStore = inject(LocationStore);
  private readonly defaultLocation = inject(DefaultLocationService);
  private readonly enterpriseConfig = inject(EnterpriseConfigService);

  readonly collapsed = this.shellLayout.sidebarCollapsed;
  readonly mobileNavOpen = this.shellLayout.mobileNavOpen;
  @ViewChild('contentArea') private readonly contentArea?: ElementRef<HTMLElement>;
  private contentObserver: ResizeObserver | null = null;
  readonly commandPaletteOpen = signal(false);
  readonly openMenu = signal<'actions' | 'notifications' | 'account' | null>(null);
  readonly notifications = signal<ShellNotificationItem[]>([]);
  readonly notificationsLoading = signal(false);
  readonly unreadNotificationsCount = computed(() =>
    this.notifications().filter((n) => !n.read).length,
  );
  readonly currentUrl = signal(this.router.url);
  readonly trackByIndex = (i: number) => i;
  readonly trackByWorkspace = (_i: number, ws: WorkspaceDefinition) => ws.id;
  readonly trackByWorkspaceItem = (_i: number, item: WorkspaceNavItem) => item.id;
  readonly config = this.localConfig.config;
  readonly user = this.session.user;
  readonly context = this.userContext.context;
  readonly currentRole = computed<SmpRole | null>(() => this.session.role() as SmpRole | null);

  readonly availableWorkspaces = computed(() => workspacesForRole(this.session.role()));
  readonly activeWorkspace = computed(() => resolveWorkspaceForUrl(this.currentUrl()));
  readonly saleRequiresSession = computed(
    () => this.session.role() === 'AGENT' && this.userContext.context().cash.status !== 'OUVERTE',
  );
  readonly saleShortcutRoute = computed(() =>
    this.saleRequiresSession() ? ['/app/pos-management/daily-session'] : ['/app/invoices/sale'],
  );
  readonly saleShortcutLabelKey = computed(() =>
    this.saleRequiresSession() ? 'workspaces.shell.open_session_cta' : 'workspaces.shell.quick_sale',
  );

  workspaceHome(ws: WorkspaceDefinition): string {
    return workspaceHomeRouteForRole(ws, this.session.role());
  }

  readonly activeWorkspaceItems = computed(() => {
    const ws = this.activeWorkspace();
    const role = this.session.role() as SmpRole | null;
    if (!ws || !role) return [];
    return ws.navItems.filter(
      (item) => item.roles.includes(role) && this.enterpriseConfig.hasModule(item.requiredModule),
    );
  });

  readonly activeWorkspaceItem = computed(() => {
    const path = this.currentPath();
    const items = this.activeWorkspaceItems();
    const matches = items.filter((item) => this.workspaceItemMatches(path, item));
    return matches.sort((a, b) => this.workspaceItemMatchScore(path, b) - this.workspaceItemMatchScore(path, a))[0] ?? null;
  });

  readonly roleClass = computed(() => `smp-role-${this.userContext.roleTone()}`);
  readonly persona = this.userContext.rolePersona;

  readonly locationContext = computed<{ state: 'ok' | 'unavailable'; code?: string; label?: string; type?: string }>(() => {
    const def = this.defaultLocation.location();
    if (!def?.code) return { state: 'unavailable' };
    const match = this.locationStore.activeLocations().find((l) => l.code === def.code);
    if (!match) return { state: 'unavailable' };
    return { state: 'ok', code: match.code, label: match.label, type: match.type };
  });

  ngOnInit(): void {
    this.shellLayout.syncCollapsedFromStorage();
    this.locationStore.loadActive();
    this.enterpriseConfig.ensureLoaded();
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((event) => {
      this.currentUrl.set(event.urlAfterRedirects);
      this.closeMenus();
    });
    this.loadBusinessContext();
    this.loadNotifications();
  }

  ngAfterViewInit(): void {
    const el = this.contentArea?.nativeElement;
    if (!el) return;
    this.shellLayout.setWorkspaceWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver !== 'undefined') {
      this.contentObserver = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect?.width;
        if (typeof w === 'number' && w > 0) {
          this.shellLayout.setWorkspaceWidth(w);
        }
      });
      this.contentObserver.observe(el);
    }
  }

  ngOnDestroy(): void {
    this.contentObserver?.disconnect();
    this.contentObserver = null;
  }

  activeTitle(): string {
    if (this.isHomeActive()) return 'workspaces.hub.title';
    return this.activeWorkspaceItem()?.labelKey ?? this.activeWorkspace()?.labelKey ?? 'shell.console';
  }

  isHomeActive(): boolean {
    const path = this.currentPath();
    return path === '/app' || path === '/app/' || path === '/app/home' || path.startsWith('/app/home/');
  }

  isWorkspaceItemActive(item: WorkspaceNavItem): boolean {
    const active = this.activeWorkspaceItem();
    return !!active && active.id === item.id;
  }

  sessionValue(): string {
    if (this.session.role() === 'ADMIN') {
      return `${this.context().pendingApprovals} ${this.translate.instant(this.context().pendingApprovals > 1 ? 'shell.pending_items' : 'shell.pending_item')}`;
    }
    const cash = this.context().cash;
    if (cash.registerName) {
      return this.translate.instant('shell.session_register');
    }
    return this.translate.instant('shell.status_' + cash.status.toLowerCase());
  }

  toggleSidebar(): void {
    this.shellLayout.toggleSidebar();
  }

  toggleMobileNav(): void {
    this.shellLayout.setMobileNavOpen(!this.mobileNavOpen());
  }

  closeMobileNav(): void {
    this.shellLayout.setMobileNavOpen(false);
  }

  toggleMenu(menu: 'actions' | 'notifications' | 'account'): void {
    const next = this.openMenu() === menu ? null : menu;
    this.openMenu.set(next);
    if (next === 'notifications') {
      this.loadNotifications();
    }
  }

  closeMenus(): void {
    this.openMenu.set(null);
  }

  @HostListener('document:click')
  handleDocumentClick(): void {
    if (this.openMenu() !== null) {
      this.openMenu.set(null);
    }
  }

  @HostListener('document:keydown', ['$event'])
  handleKeyboardShortcut(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.closeMenus();
      this.commandPaletteOpen.update((v) => !v);
      return;
    }

    if (event.key === 'Escape') {
      if (this.openMenu() !== null) {
        this.closeMenus();
        event.preventDefault();
        return;
      }
      if (this.commandPaletteOpen()) {
        this.commandPaletteOpen.set(false);
        event.preventDefault();
        return;
      }
      if (this.mobileNavOpen()) {
        this.mobileNavOpen.set(false);
        event.preventDefault();
        return;
      }
      const closeButtons = Array.from(document.querySelectorAll<HTMLElement>(
        '.modal-overlay, .close-btn, [appConfirmModalClose], .cancel-btn'
      ));
      for (const btn of closeButtons) {
        if (isVisible(btn)) {
          btn.click();
          event.preventDefault();
          break;
        }
      }
      return;
    }

    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      const form = document.querySelector<HTMLFormElement>('form:not([hidden])');
      if (form) {
        form.requestSubmit();
        event.preventDefault();
      }
      return;
    }

    if (event.key === 'F2') {
      const searchInput = document.querySelector<HTMLInputElement>(
        'input[type="text"][placeholder*="cherche" i], ' +
        'input[type="text"][placeholder*="search" i], ' +
        'input[placeholder*="بحث" i], ' +
        '.product-search input, ' +
        '.search-input input'
      );
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
        event.preventDefault();
      }
      return;
    }

    if (event.key === 'n' && !event.ctrlKey && !event.metaKey && !event.altKey && isNotInInput(event)) {
      void this.router.navigate(this.saleShortcutRoute());
      event.preventDefault();
      return;
    }
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }

  private loadBusinessContext(): void {
    if (this.session.role() === 'AGENT') {
      this.dailySessionRepository
        .getCurrentSession()
        .pipe(takeUntilDestroyed(this.destroyRef), catchError(() => of(null)))
        .subscribe((dailySession) => {
          this.userContext.updateContext({
            cash: dailySession
              ? { status: 'OUVERTE', sessionId: dailySession.id, registerName: 'shell.session_register', openedAt: dailySession.openedAt ?? undefined }
              : { status: 'AUCUNE' },
            dailySales: dailySession?.salesInvoiceCount ?? 0,
            dailyPayments: dailySession?.paymentCount ?? 0,
          });
        });
      return;
    }

    if (this.session.role() === 'ADMIN') {
      this.userContext.updateContext({ pendingApprovals: 0 });
    }
  }

  private loadNotifications(): void {
    this.notificationsLoading.set(true);
    this.http
      .get<ShellNotificationItem[] | { content?: ShellNotificationItem[] }>(this.api.url('/notifications'))
      .pipe(catchError(() => of([] as ShellNotificationItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        const list = Array.isArray(payload) ? payload : (Array.isArray(payload?.content) ? payload.content : []);
        this.notifications.set(list);
        this.notificationsLoading.set(false);
      });
  }

  private currentPath(): string {
    return this.currentUrl().split(/[?#]/)[0] || '/';
  }

  private workspaceItemMatches(path: string, item: WorkspaceNavItem): boolean {
    if (path === item.route) return true;
    if (!item.exact && path.startsWith(`${item.route}/`)) return true;
    if (item.matchPrefixes?.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return true;
    return false;
  }

  private workspaceItemMatchScore(path: string, item: WorkspaceNavItem): number {
    if (path === item.route) return 10000 + item.route.length;
    let best = 0;
    if (!item.exact && path.startsWith(`${item.route}/`)) best = Math.max(best, item.route.length);
    for (const prefix of item.matchPrefixes ?? []) {
      if (path === prefix || path.startsWith(`${prefix}/`)) {
        best = Math.max(best, prefix.length);
      }
    }
    return best;
  }
}

function isVisible(el: HTMLElement): boolean {
  return el.offsetParent !== null && getComputedStyle(el).display !== 'none';
}

function isNotInInput(event: KeyboardEvent): boolean {
  const tag = (event.target as HTMLElement)?.tagName;
  return tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT';
}
