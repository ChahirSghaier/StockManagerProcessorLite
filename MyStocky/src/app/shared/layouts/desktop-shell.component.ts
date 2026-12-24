import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, filter, of, timeout } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SmpRole } from '../../core/models/smp.types';
import { AuthRepository } from '../../core/repositories/auth.repository';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { LocalConfigService } from '../../core/services/local-config.service';
import { ThemeService } from '../../core/services/theme.service';
import { UserContextService } from '../../core/services/user-context.service';
import { AgentDailySessionRepository } from '../../features/pos-management/data/agent-daily-session.repository';
import { LanguageSwitcherComponent } from '../ui/language-switcher.component';
import { routeTransition } from '../animations/dashboard.animations';
import { SmpEnumPipe } from '../pipes/smp-enum.pipe';
import { ToastContainerComponent } from '../ui/toast-container.component';
import { NavItem } from '../../core/navigation/nav-item.model';
import { AGENT_NAV, ADMIN_NAV } from '../../core/navigation/navigation.config';
import { LocationStore } from '../../features/stock/stores/location.store';
import { DefaultLocationService } from '../../core/services/default-location.service';

interface FlatNavItem extends NavItem {
  depth: number;
  hasChildren: boolean;
  parentRoute?: string;
  parentId?: string;
}

@Component({
  selector: 'app-desktop-shell',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterOutlet, TranslatePipe, LanguageSwitcherComponent, SmpEnumPipe, ToastContainerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [routeTransition],
  template: `
    <div class="shell" [class.collapsed]="collapsed()" [ngClass]="roleClass()">
      <aside class="sidebar">
        <div class="brand" [routerLink]="['/app/dashboard']" style="cursor: pointer;">
          <img class="brand-mark" src="assets/icone_512.webp" alt="SMP Lite" />
          <div class="brand-copy">
            <strong>{{ 'app.name' | translate }}</strong>
            <span>{{ 'app.tagline' | translate }}</span>
          </div>
        </div>

        <button class="collapse" type="button" (click)="toggleSidebar()" [attr.aria-label]="'shell.toggle_sidebar' | translate">
          <span class="collapse-icon" aria-hidden="true">
            <svg *ngIf="collapsed()" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
            <svg *ngIf="!collapsed()" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </span>
          <span>{{ 'shell.collapse' | translate }}</span>
        </button>

        <nav class="nav" aria-label="Navigation principale">
          <ng-container *ngFor="let item of visibleNavItems(); trackBy: trackByNavItem">
            <!-- Parent group: rendered as a button with business icon + animated chevron -->
            <button *ngIf="item.hasChildren"
              type="button"
              class="nav-btn nav-group"
              [class.nav-open]="isGroupOpen(item)"
              [class.active]="isNavItemActive(item)"
              (click)="handleNavToggle($event, item)"
              (keydown.enter)="handleNavToggle($event, item)"
              (keydown.space)="handleNavToggle($event, item)"
              [attr.aria-expanded]="isGroupOpen(item)"
              [attr.aria-controls]="'submenu-' + (item.id ?? item.route)"
            >
              <ng-container *ngTemplateOutlet="navIcon; context: { icon: item.icon }" />
              <span class="nav-copy"><strong>{{ item.labelKey | translate }}</strong></span>
              <span class="nav-chevron" *ngIf="!collapsed()" [class.open]="isGroupOpen(item)" aria-hidden="true">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15">
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </span>
            </button>

            <!-- Child link: rendered as an anchor with distinct child icon -->
            <a *ngIf="!item.hasChildren"
              [routerLink]="item.route"
              class="nav-child"
              [class.active]="isNavItemActive(item)"
              [style.paddingInlineStart.px]="item.depth > 0 ? 20 + item.depth * 8 : undefined"
              [attr.aria-current]="isNavItemActive(item) ? 'page' : null"
            >
              <ng-container *ngTemplateOutlet="navIcon; context: { icon: item.icon }" />
              <span class="nav-copy"><strong>{{ item.labelKey | translate }}</strong></span>
            </a>
          </ng-container>
        </nav>

        <!-- Reusable Data-Driven Icon Template -->
        <ng-template #navIcon let-icon="icon">
          <b [ngSwitch]="icon">
            <svg *ngSwitchCase="'DB'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
            <svg *ngSwitchCase="'FA'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            <svg *ngSwitchCase="'PR'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><line x1="16.5" y1="9.4" x2="7.5" y2="4.21"></line><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
            <svg *ngSwitchCase="'PLUS'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
            <svg *ngSwitchCase="'CAT'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="12" y1="11" x2="12" y2="17"></line><line x1="9" y1="14" x2="15" y2="14"></line></svg>
            <svg *ngSwitchCase="'ST'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
            <svg *ngSwitchCase="'LOC'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
            <svg *ngSwitchCase="'HIST'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            <svg *ngSwitchCase="'IB'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M22 12h-5l-2 3H9l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
            <svg *ngSwitchCase="'CL'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            <svg *ngSwitchCase="'RP'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
            <svg *ngSwitchCase="'PROM'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
            <svg *ngSwitchCase="'USR'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            <svg *ngSwitchCase="'CFG'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-2.82.33 1.65 1.65 0 0 1-1.5 1.1h-.08a1.65 1.65 0 0 1-1.5-1.1 1.65 1.65 0 0 0-1.82-.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 1-1.1-1.5v-.08a1.65 1.65 0 0 1 1.1-1.5 1.65 1.65 0 0 0 .33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 1 1.5-1.1h.08a1.65 1.65 0 0 1 1.5 1.1 1.65 1.65 0 0 0 1.82.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 1 1.1 1.5v.08a1.65 1.65 0 0 1-1.1 1.5z"></path></svg>
            <svg *ngSwitchCase="'SA'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="10"></circle><path d="M2 12h20"></path><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
            <svg *ngSwitchCase="'SYS'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
            <svg *ngSwitchCase="'PAY'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>
            <svg *ngSwitchCase="'CASH'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="2" y="6" width="20" height="12" rx="2"></rect><circle cx="12" cy="12" r="2"></circle><path d="M6 12h.01M18 12h.01"></path></svg>
            <svg *ngSwitchCase="'IN'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="7 13 12 18 17 13"></polyline><polyline points="12 18 12 6"></polyline><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path></svg>
            <svg *ngSwitchCase="'OUT'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="7 11 12 6 17 11"></polyline><polyline points="12 6 12 18"></polyline><path d="M21 9V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v4"></path></svg>
            <svg *ngSwitchCase="'TR'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
            <svg *ngSwitchCase="'CNT'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect><line x1="9" y1="12" x2="15" y2="12"></line><line x1="9" y1="16" x2="13" y2="16"></line></svg>
            <svg *ngSwitchCase="'WH'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
            <svg *ngSwitchCase="'ORG'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="8.5" y="14" width="7" height="7"></rect><path d="M10 6.5h4"></path><path d="M12 10v4"></path></svg>
            <svg *ngSwitchCase="'RSV'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
            <svg *ngSwitchCase="'RCV'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 8v13H3V8"></path><path d="M1 3h22v5H1z"></path><path d="M10 12h4"></path></svg>
            <svg *ngSwitchCase="'RTN'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>
            <svg *ngSwitchCase="'IS'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M9 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-5"></path><rect x="9" y="3" width="6" height="4" rx="1"></rect><path d="M8 13h8"></path><path d="M8 17h5"></path></svg>
            <svg *ngSwitchCase="'SV'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a6 6 0 0 1-7.8 7.8l-5.7 5.7a2 2 0 0 1-2.8-2.8l5.7-5.7a6 6 0 0 1 7.8-7.8z"></path></svg>
            <svg *ngSwitchCase="'PRN'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
            <svg *ngSwitchCase="'SCAN'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M3 7V5a2 2 0 0 1 2-2h2"></path><path d="M17 3h2a2 2 0 0 1 2 2v2"></path><path d="M21 17v2a2 2 0 0 1-2 2h-2"></path><path d="M7 21H5a2 2 0 0 1-2-2v-2"></path><path d="M7 8v8"></path><path d="M11 8v8"></path><path d="M15 8v8"></path><path d="M18 8v8"></path></svg>
            <svg *ngSwitchCase="'ANALYTICS'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>
            <svg *ngSwitchCase="'STAMP'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><circle cx="12" cy="11" r="3"></circle></svg>
            <svg *ngSwitchCase="'KEY'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path></svg>
            <svg *ngSwitchCase="'BACKUP'" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            <svg *ngSwitchDefault xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
          </b>
        </ng-template>

        <div class="sidebar-footer">
          <div class="role-card">
            <img [src]="persona().icon" class="role-icon" alt="" />
            <div>
              <strong>{{ (session.role() ?? 'AGENT') | smpEnum:'role' }}</strong>
              <span>{{ persona().focusKey | translate }}</span>
            </div>
          </div>
          <button class="logout" type="button" (click)="logout()" [attr.aria-label]="'shell.logout' | translate">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            <span>{{ 'shell.logout' | translate }}</span>
          </button>
          <small class="credit">{{ 'shell.developed_by' | translate }} &mdash; {{ 'shell.en_continue' | translate }}</small>
        </div>
      </aside>

      <main class="main">
        <header class="topbar">
          <section class="session-strip">
            <article>
              <span>{{ persona().sessionLabelKey | translate }}</span>
              <strong>{{ sessionValue() }}</strong>
            </article>
            <article>
              <span>{{ persona().salesLabelKey | translate }}</span>
              <strong>{{ context().dailySales }}</strong>
            </article>
            <article>
              <span>{{ persona().paymentsLabelKey | translate }}</span>
              <strong>{{ context().dailyPayments }}</strong>
            </article>
          </section>

          <section class="role-summary">
            <strong>{{ persona().headlineKey | translate }}</strong>
            <span>{{ persona().descriptionKey | translate }}</span>
          </section>

          <div class="left-zone">
            <button class="mobile-menu" type="button" (click)="toggleSidebar()" [attr.aria-label]="'shell.mobile_menu' | translate">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20" aria-hidden="true">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
            <div>
              <span class="context-pill"><img [src]="persona().icon" class="context-icon" alt="" />{{ persona().labelKey | translate }}</span>
              <h1>{{ activeTitle() | translate }}</h1>
            </div>
            <span class="location-pill" [class.unavailable]="locationContext().state !== 'ok'" [attr.aria-label]="'shell.location_aria' | translate">
              <ng-container *ngIf="locationContext().state === 'ok'">
                <b>{{ locationContext().code }}</b>
                <span>{{ locationContext().label }}</span>
              </ng-container>
              <ng-container *ngIf="locationContext().state !== 'ok'">
                <span class="loc-unavailable">{{ 'shell.location_unavailable' | translate }}</span>
              </ng-container>
            </span>
          </div>

          <div class="profile">
            <app-language-switcher />
            <button type="button" class="theme" (click)="theme.toggle()" [attr.aria-label]="'shell.toggle_theme' | translate">
              <svg *ngIf="theme.effectiveTheme() === 'dark'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true">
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
              <svg *ngIf="theme.effectiveTheme() !== 'dark'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
              </svg>
            </button>
          </div>
        </header>

        <app-toast-container />

        <section class="content">
          <div class="route-wrapper" [@routeTransition]="o.activatedRouteData['animation']">
            <router-outlet #o="outlet" />
          </div>
        </section>
      </main>
    </div>
  `,
  styles: [
    `
      .shell { height: 100dvh; display: grid; grid-template-columns: var(--smp-density-sidebar-width) minmax(0, 1fr); background: var(--smp-bg); transition: grid-template-columns .2s ease; overflow: hidden; }
      .shell.collapsed { grid-template-columns: var(--smp-density-sidebar-collapsed-width) minmax(0, 1fr); }
      .sidebar { height: 100dvh; display: flex; flex-direction: column; gap: var(--smp-space-3); padding: 12px 10px; border-inline-end: 1px solid var(--smp-border); background: linear-gradient(180deg, var(--smp-surface), var(--smp-surface-soft)); overflow: hidden; transition: padding .2s ease; min-height: 0; }
      .collapsed .sidebar { gap: 8px; padding: 12px 6px; }
      .brand { display: flex; gap: 9px; align-items: center; min-height: 44px; padding: 2px 4px 5px; border-bottom: 1px solid var(--smp-border); }
      .collapsed .brand { justify-content: center; padding: 2px 0 8px; gap: 0; }
      .brand-mark { width: 36px; height: 36px; border-radius: 12px; flex: 0 0 auto; object-fit: cover; background: var(--smp-surface); }
      .avatar-icon { width: 36px; height: 36px; border-radius: 12px; object-fit: cover; background: var(--smp-surface); }
      .brand strong, .profile strong { display: block; color: var(--smp-text); }
      .brand span, .profile span, .session-strip span { color: var(--smp-muted); font-size: .8rem; }
      .collapsed .brand-copy, .collapsed .nav-copy, .collapsed .collapse span:not(.collapse-icon), .collapsed .sidebar-footer .smp-pill, .collapsed .logout span, .collapsed .role-card div { display: none; }
      .collapse { display: flex; align-items: center; justify-content: center; gap: var(--smp-space-2); min-height: var(--smp-density-touch-target); border: 1px solid var(--smp-border); color: var(--smp-text); background: var(--smp-surface); border-radius: 12px; padding: 7px 9px; font-weight: 800; cursor: pointer; transition: all 0.2s ease; }
      .collapse:hover { background: var(--smp-surface-raised); border-color: var(--smp-border-strong); }
      .collapse:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
      .collapse-icon { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; background: var(--smp-primary-soft); color: var(--smp-primary); }
      .nav { display: grid; gap: 3px; overflow-y: auto; padding: 2px 3px 4px; min-height: 0; flex: 1; }
      .nav::-webkit-scrollbar { width: 6px; }
      .nav::-webkit-scrollbar-thumb { background: var(--smp-border-strong); border-radius: 999px; }
      .nav a { position: relative; display: grid; grid-template-columns: 34px minmax(0,1fr) auto; gap: 8px; align-items: center; min-height: var(--smp-density-touch-target); padding: 4px 7px; border-radius: 12px; color: var(--smp-text); text-decoration: none; border: 1px solid transparent; }
      .collapsed .nav a { grid-template-columns: 34px; justify-content: center; padding: 4px 0; }
      .nav a::before { content: ''; position: absolute; inset-inline-start: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 999px; background: transparent; }
      .nav b { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 10px; background: var(--smp-surface); color: var(--smp-muted); font-size: .72rem; border: 1px solid var(--smp-border); }
      .nav-copy { display: flex; flex-direction: column; min-width: 0; }
      .nav-copy strong { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .nav-chevron { display: inline-grid; place-items: center; color: var(--smp-muted); transition: transform .16s ease, color .16s ease; }
      .nav-chevron.open { transform: rotate(90deg); color: var(--smp-role-accent, var(--smp-primary)); }
      .nav-divider { margin: 6px 0 2px; border: none; border-top: 1px solid var(--smp-border); opacity: .5; }
      .collapsed .nav-divider { margin: 4px 0; }
      .nav a.active, .nav a:hover { background: var(--smp-role-soft, var(--smp-primary-soft)); border-color: color-mix(in srgb, var(--smp-role-accent, var(--smp-primary)) 22%, var(--smp-border)); }
      .nav a.active::before { background: var(--smp-role-accent, var(--smp-primary)); }
      .nav a.active b, .nav a:hover b { background: white; color: var(--smp-role-accent, var(--smp-primary)); }
      .nav a:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; border-radius: 16px; }
      .nav a.nav-group { cursor: pointer; }
      .nav button.nav-btn { position: relative; display: grid; grid-template-columns: 34px minmax(0,1fr) auto; gap: 8px; align-items: center; min-height: var(--smp-density-touch-target); padding: 4px 7px; border-radius: 12px; color: var(--smp-text); text-decoration: none; border: 1px solid transparent; font: inherit; font-weight: 750; font-size: .9rem; background: none; cursor: pointer; text-align: start; width: 100%; transition: all .15s ease; }
      .nav button.nav-btn::before { content: ''; position: absolute; inset-inline-start: 0; top: 10px; bottom: 10px; width: 3px; border-radius: 999px; background: transparent; }
      .collapsed .nav button.nav-btn { grid-template-columns: 34px; justify-content: center; padding: 4px 0; }
      .nav button.nav-btn.active, .nav button.nav-btn:hover { background: var(--smp-role-soft, var(--smp-primary-soft)); border-color: color-mix(in srgb, var(--smp-role-accent, var(--smp-primary)) 22%, var(--smp-border)); }
      .nav button.nav-btn.active::before { background: var(--smp-role-accent, var(--smp-primary)); }
      .nav button.nav-btn.active b, .nav button.nav-btn:hover b { background: white; color: var(--smp-role-accent, var(--smp-primary)); }
      .nav button.nav-btn:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; border-radius: 15px; }
      .nav button.nav-btn.nav-open { border-color: color-mix(in srgb, var(--smp-role-accent, var(--smp-primary)) 16%, var(--smp-border)); }
      :host-context(:root[data-theme='dark']) .nav button.nav-btn.active b, :host-context(:root[data-theme='dark']) .nav button.nav-btn:hover b { background: var(--smp-surface); }
      .nav a.nav-open { border-color: color-mix(in srgb, var(--smp-role-accent, var(--smp-primary)) 16%, var(--smp-border)); }
      .nav a.nav-child { min-height: var(--smp-density-touch-target); margin-inline-start: 10px; padding: 4px 7px; border-radius: 10px; font-size: .875rem; font-weight: 600; animation: navChildIn .18s ease both; }
      .nav a.nav-child b { width: 28px; height: 28px; font-size: .68rem; border-radius: 8px; }
      .nav a.nav-child::before { top: 8px; bottom: 8px; }
      .collapsed .nav a.nav-child { padding-inline-start: 0 !important; margin-inline-start: 0; }
      .collapsed .nav-chevron { display: none; }
      @keyframes navChildIn { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: translateY(0); } }
      :host-context(:root[data-theme='dark']) .nav a.active b, :host-context(:root[data-theme='dark']) .nav a:hover b { background: var(--smp-surface); }
      .sidebar-footer { margin-top: auto; display: grid; gap: 6px; padding-top: 6px; border-top: 1px solid var(--smp-border); }
      .collapsed .sidebar-footer { gap: var(--smp-space-2); }
      .role-card { display:grid; grid-template-columns:auto 1fr; gap:10px; align-items:center; padding:var(--smp-space-3); border-radius:18px; border:1px solid var(--smp-role-border, var(--smp-border)); background:linear-gradient(135deg,var(--smp-role-soft),transparent); }
      .collapsed .role-card { grid-template-columns:1fr; padding:10px; justify-items:center; text-align:center; }
      .role-icon { width:32px; height:32px; border-radius:10px; object-fit:contain; }
      .role-card strong { display:block; color:var(--smp-text); }
      .role-card span { color:var(--smp-muted); font-size:.76rem; line-height:1.3; }
      .logout { display: flex; align-items: center; justify-content: center; gap: var(--smp-space-2); min-height: var(--smp-density-touch-target); border: 1px solid var(--smp-border); border-radius: 10px; padding: 7px 9px; background: var(--smp-surface-soft); color: var(--smp-text); font-weight: 800; cursor: pointer; transition: all 0.2s ease; }
      .logout:hover { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: color-mix(in srgb, var(--smp-danger) 20%, transparent); }
      .logout:focus-visible { outline: 2px solid var(--smp-danger); outline-offset: 2px; }
      .collapsed .logout { padding: 7px; justify-content: center; }
      .credit { text-align: center; color: var(--smp-muted); font-size: .7rem; line-height: 1.35; opacity: .7; }
      .collapsed .credit { display: none; }
      .main { min-width: 0; height: 100dvh; overflow-y: auto; overflow-x: hidden; position: relative; }
      .topbar { display: grid; grid-template-columns: auto minmax(220px,.9fr) minmax(200px, 1fr) auto; gap: var(--smp-space-4); align-items: center; padding: 10px 14px; background: var(--smp-surface); border-bottom: 1px solid var(--smp-border); margin-bottom: 10px; position: sticky; top: 0; z-index: 100; box-shadow: 0 4px 12px rgba(0,0,0,0.04); transition: padding .2s ease; }
      .shell.collapsed .topbar { padding-inline: 16px; }
      .left-zone { display: flex; align-items: center; gap: var(--smp-space-3); min-width: 0; }
      .shell.collapsed .left-zone { gap: 10px; }
      .mobile-menu { display: none; }
      h1 { margin: 2px 0 0; font-size: var(--smp-text-xl); line-height: 1.2; letter-spacing: -0.04em; color: var(--smp-text); }
      .context-pill { display:inline-flex;align-items:center;gap:var(--smp-space-2);color: var(--smp-role-accent, var(--smp-primary)); background:var(--smp-role-soft, var(--smp-primary-soft)); border-radius:999px; padding:4px 8px; font-weight: 900; font-size: var(--smp-text-sm); }
      .context-icon { width:24px; height:24px; border-radius:9px; object-fit:cover; background:var(--smp-surface); }
      .location-pill { display:inline-flex;align-items:center;gap:6px;border:1px solid var(--smp-border);border-radius:999px;padding:4px 8px;font-size:var(--smp-text-sm);color:var(--smp-text);background:var(--smp-surface-soft);white-space:nowrap; }
      .location-pill b { color:var(--smp-role-accent, var(--smp-primary)); font-weight: 850; letter-spacing:.02em; }
      .location-pill span { color:var(--smp-muted); }
      .location-pill.unavailable { border-style:dashed; opacity:.75; }
      .role-summary { display:grid; gap:2px; min-width:0; padding:7px 9px; border-radius:12px; background:var(--smp-role-soft, var(--smp-primary-soft)); border:1px solid var(--smp-role-border, var(--smp-border)); }
      .role-summary strong { color:var(--smp-text); font-size:var(--smp-text-base); letter-spacing:-.02em; }
      .role-summary span { color:var(--smp-muted); font-size:.76rem; line-height:1.35; }
      .session-strip { display: grid; grid-template-columns: repeat(3, minmax(112px, 1fr)); gap: var(--smp-space-2); }
      .session-strip article { padding: 6px 8px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); }
      .session-strip strong { display: block; margin-top: 2px; font-size: .9rem; }
      .profile { display: flex; align-items: center; gap: 8px; }
      .theme { display: grid; place-items: center; width: var(--smp-density-touch-target); height: var(--smp-density-touch-target); border: 1px solid var(--smp-border); border-radius: 12px; background: var(--smp-surface); color: var(--smp-text); cursor: pointer; transition: background 0.15s ease; }
      .theme:hover { background: var(--smp-surface-raised); }
      .theme:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
      .content { width: 100%; max-width: none; margin: 0; padding: 0 12px 24px; overflow: visible; }
      .shell.collapsed .content { padding-inline: 12px; }
      @media (max-width: 1320px) { .topbar { grid-template-columns: 1fr; } .session-strip { grid-template-columns: repeat(3, 1fr); } }
      @media (max-width: 860px) { .shell, .shell.collapsed { grid-template-columns: 1fr; } .sidebar { position: static; height: auto; } .nav { grid-template-columns: 1fr; max-height: 420px; } .session-strip { grid-template-columns: 1fr; } .mobile-menu { display: inline-flex; align-items: center; justify-content: center; min-width: var(--smp-density-touch-target); min-height: var(--smp-density-touch-target); border: 1px solid var(--smp-border); border-radius: 10px; padding: 7px 9px; background: var(--smp-surface); color: var(--smp-text); } }

      html[dir="rtl"] .topbar { grid-template-columns: auto minmax(220px, 1fr) minmax(240px,.9fr) auto; }
      html[dir="rtl"] .shell { grid-template-columns: minmax(0, 1fr) var(--smp-density-sidebar-width); }
      html[dir="rtl"] .shell.collapsed { grid-template-columns: minmax(0, 1fr) var(--smp-density-sidebar-collapsed-width); }
      html[dir="rtl"] .sidebar { border-inline-end: none; border-inline-start: 1px solid var(--smp-border); }
      html[dir="rtl"] .nav a::before { inset-inline-start: auto; inset-inline-end: 0; }
      html[dir="rtl"] .nav a { grid-template-columns: 34px minmax(0, 1fr) auto; }
      html[dir="rtl"] .collapsed .nav a { grid-template-columns: 34px; }
      html[dir="rtl"] .nav-copy { text-align: end; }
      html[dir="rtl"] .brand { flex-direction: row-reverse; }
      html[dir="rtl"] .collapsed .brand { flex-direction: column; }
      html[dir="rtl"] .profile { flex-direction: row-reverse; }
      html[dir="rtl"] .collapse-icon { transform: scaleX(-1); }
      html[dir="rtl"] .logout svg { transform: scaleX(-1); }
      html[dir="rtl"] .sidebar-footer { text-align: end; }
      html[dir="rtl"] .role-card { direction: rtl; background: linear-gradient(225deg,var(--smp-role-soft),transparent); }
      html[dir="rtl"] .nav { padding-inline: var(--smp-space-1); }
    `,
  ],
})
export class DesktopShellComponent implements OnInit {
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

  readonly collapsed = signal(localStorage.getItem('smp.sidebar.collapsed') === 'true');
  readonly openGroupRoute = signal(localStorage.getItem('smp.sidebar.openGroup') ?? '');
  readonly currentUrl = signal(this.router.url);
  readonly trackByIndex = (i: number) => i;
  readonly trackByNavItem = (_i: number, item: FlatNavItem) => `${item.depth}:${item.parentRoute ?? ''}:${item.route}:${item.labelKey}`;
  readonly config = this.localConfig.config;
  readonly user = this.session.user;
  readonly context = this.userContext.context;

  private readonly navConfig = computed(() => {
    const role = this.session.role();
    if (role === 'ADMIN') { return ADMIN_NAV; }
    return AGENT_NAV;
  });

  readonly flatNavItems = computed(() => {
    const role = this.session.role();
    return this.flattenNav(this.filteredNav(this.navConfig(), role));
  });

  readonly visibleNavItems = computed(() => {
    const role = this.session.role();
    const items = this.filteredNav(this.navConfig(), role);
    const openRoute = this.openGroupRoute();
    const collapsed = this.collapsed();
    const visible: FlatNavItem[] = [];

    for (const item of items) {
      const children = item.children ?? [];
      visible.push({ ...item, depth: 0, hasChildren: children.length > 0 });
      if (!collapsed && children.length > 0 && openRoute === item.route) {
        visible.push(...this.flattenNav(children, 1, item.route));
      }
    }

    return visible;
  });

  readonly activeLeafItem = computed(() => {
    const path = this.currentPath();
    return this.flatNavItems()
      .filter((item) => !item.hasChildren && this.routeMatches(path, item.route))
      .sort((a, b) => (b.route.length - a.route.length) || (b.depth - a.depth))[0] ?? null;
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
    this.locationStore.loadActive();
    this.syncOpenGroupWithRoute();
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((event) => {
      this.currentUrl.set(event.urlAfterRedirects);
      this.syncOpenGroupWithRoute();
    });
    this.loadBusinessContext();
  }

  activeTitle(): string {
    return this.activeLeafItem()?.labelKey ?? 'shell.console';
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
    this.collapsed.update((value) => {
      const next = !value;
      localStorage.setItem('smp.sidebar.collapsed', String(next));
      return next;
    });
  }

  handleNavToggle(event: Event, item: FlatNavItem): void {
    if (!item.hasChildren) {
      return;
    }

    event.preventDefault();
    if (this.collapsed()) {
      this.collapsed.set(false);
      localStorage.setItem('smp.sidebar.collapsed', 'false');
      this.setOpenGroup(item.route);
      return;
    }

    this.setOpenGroup(this.openGroupRoute() === item.route ? '' : item.route);
  }

  isGroupOpen(item: FlatNavItem): boolean {
    return item.hasChildren && !this.collapsed() && this.openGroupRoute() === item.route;
  }

  isNavItemActive(item: FlatNavItem): boolean {
    if (item.hasChildren) {
      return this.hasActiveDescendant(item, this.currentPath());
    }
    const active = this.activeLeafItem();
    return !!active && this.trackByNavItem(0, active) === this.trackByNavItem(0, item);
  }

  @HostListener('document:keydown', ['$event'])
  handleKeyboardShortcut(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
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
      const saleLink = document.querySelector<HTMLAnchorElement>('a[routerLink="/app/invoices/sale"], [href*="/app/invoices/sale"]');
      if (saleLink) {
        saleLink.click();
        event.preventDefault();
      }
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
              ? { status: 'OUVERTE', sessionId: dailySession.id, registerName: 'shell.session_register', openedAt: dailySession.openedAt }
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

  private syncOpenGroupWithRoute(): void {
    const activeGroup = this.findActiveGroupRoute(this.filteredNav(this.navConfig(), this.session.role()), this.currentPath());
    if (activeGroup) {
      this.setOpenGroup(activeGroup);
    }
  }

  private setOpenGroup(route: string): void {
    this.openGroupRoute.set(route);
    localStorage.setItem('smp.sidebar.openGroup', route);
  }

  private currentPath(): string {
    return this.currentUrl().split(/[?#]/)[0] || '/';
  }

  private findActiveGroupRoute(items: NavItem[], path: string): string | null {
    for (const item of items) {
      if ((item.children ?? []).length > 0 && this.hasActiveDescendant(item, path)) {
        return item.route;
      }
    }
    return null;
  }

  private hasActiveDescendant(item: NavItem, path: string): boolean {
    return (item.children ?? []).some((child) =>
      this.routeMatches(path, child.route) || this.hasActiveDescendant(child, path)
    );
  }

  private routeMatches(path: string, route: string): boolean {
    return path === route || path.startsWith(`${route}/`);
  }

  private filteredNav(items: NavItem[], role: string | null | undefined): NavItem[] {
    return items
      .filter((item) => role && item.roles.includes(role as SmpRole))
      .map((item) => ({
        ...item,
        children: item.children ? this.filteredNav(item.children, role) : undefined,
      }));
  }

  private flattenNav(items: NavItem[], depth = 0, parentRoute?: string, parentId?: string): FlatNavItem[] {
    const result: FlatNavItem[] = [];
    for (const item of items) {
      const children = item.children ?? [];
      result.push({ ...item, depth, parentRoute, parentId, hasChildren: children.length > 0 });
      if (item.children && item.children.length > 0) {
        result.push(...this.flattenNav(item.children, depth + 1, item.route, item.id));
      }
    }
    return result;
  }
}

function isVisible(el: HTMLElement): boolean {
  return el.offsetParent !== null && getComputedStyle(el).display !== 'none';
}

function isNotInInput(event: KeyboardEvent): boolean {
  const tag = (event.target as HTMLElement)?.tagName;
  return tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT';
}
