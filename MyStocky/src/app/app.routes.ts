import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/pack.guard';
import { setupGuard } from './core/guards/setup.guard';
import { setupEntryGuard } from './core/guards/setup-entry.guard';
import { welcomeGuard } from './core/guards/welcome.guard';
import { privacyPolicyGuard } from './core/guards/privacy-policy.guard';
import { DesktopShellComponent } from './shared/layouts/desktop-shell.component';

export const routes: Routes = [
  {
    path: 'privacy-consent',
    loadComponent: () => import('./features/privacy/pages/privacy-consent.page').then((m) => m.PrivacyConsentPage),
  },
  {
    path: 'welcome',
    canActivate: [privacyPolicyGuard, setupEntryGuard],
    loadComponent: () => import('./features/welcome/pages/welcome.page').then((m) => m.WelcomePage),
  },
  {
    path: 'setup',
    canActivate: [privacyPolicyGuard, setupEntryGuard],
    loadComponent: () => import('./features/setup/pages/setup-wizard.page').then((m) => m.SetupWizardPage),
  },
  {
    path: 'setup/company',
    canActivate: [privacyPolicyGuard, setupEntryGuard],
    loadComponent: () => import('./features/setup/pages/setup-wizard.page').then((m) => m.SetupWizardPage),
  },
  {
    path: 'login',
    canActivate: [privacyPolicyGuard],
    loadComponent: () => import('./features/auth/pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'app',
    component: DesktopShellComponent,
    canActivate: [privacyPolicyGuard, welcomeGuard, setupGuard, authGuard],
    children: [
      {
        path: 'inventory/locations',
        redirectTo: '/app/stock/organization',
      },
      {
        path: 'inventory/transfers',
        redirectTo: '/app/stock/transfers',
      },
      {
        path: 'inventory/counts',
        redirectTo: '/app/stock/counts',
      },
      {
        path: 'inventory/dashboard',
        redirectTo: '/app/stock/dashboard',
      },
      {
        path: 'home',
        loadComponent: () => import('./features/hub/pages/workspace-hub.page').then((m) => m.WorkspaceHubPage),
      },
      {
        path: 'entreprise',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadComponent: () => import('./features/hub/pages/workspace-entreprise.page').then((m) => m.WorkspaceEntreprisePage),
      },
      {
        path: 'entreprise/configuration',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./features/hub/pages/enterprise-config.page').then((m) => m.EnterpriseConfigPage),
      },
      {
        path: 'sessions',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        data: { mode: 'overview' },
        loadComponent: () => import('./features/sessions/pages/sessions-workspace.page').then((m) => m.SessionsWorkspacePage),
      },
      {
        path: 'sessions/calendar',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        data: { mode: 'calendar' },
        loadComponent: () => import('./features/sessions/pages/sessions-workspace.page').then((m) => m.SessionsWorkspacePage),
      },
      {
        path: 'sessions/by-agent',
        canActivate: [roleGuard(['ADMIN'])],
        data: { mode: 'by-agent' },
        loadComponent: () => import('./features/sessions/pages/sessions-workspace.page').then((m) => m.SessionsWorkspacePage),
      },
      {
        path: 'sessions/:sessionId',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadComponent: () => import('./features/pos-management/pages/agent-session-detail.page').then((m) => m.AgentSessionDetailPage),
      },
      {
        path: 'data-exchange',
        pathMatch: 'full',
        redirectTo: 'data-exchange/sage',
      },
      {
        path: 'data-exchange/sage',
        canActivate: [roleGuard(['ADMIN'])],
        data: { mode: 'sage' },
        loadComponent: () => import('./features/data-exchange/pages/data-import.page').then((m) => m.DataImportPage),
      },
      {
        path: 'data-exchange/import',
        canActivate: [roleGuard(['ADMIN'])],
        data: { mode: 'file' },
        loadComponent: () => import('./features/data-exchange/pages/data-import.page').then((m) => m.DataImportPage),
      },
      {
        path: 'data-exchange/export',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./features/data-exchange/pages/data-export.page').then((m) => m.DataExportPage),
      },
      {
        path: 'data-exchange/database',
        canActivate: [roleGuard(['ADMIN'])],
        data: { view: 'overview' },
        loadComponent: () => import('./features/data-exchange/pages/data-database.page').then((m) => m.DataDatabasePage),
      },
      {
        path: 'data-exchange/backups',
        canActivate: [roleGuard(['ADMIN'])],
        data: { view: 'backups' },
        loadComponent: () => import('./features/data-exchange/pages/data-database.page').then((m) => m.DataDatabasePage),
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/pages/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'forbidden',
        loadComponent: () => import('./shared/pages/forbidden.page').then((m) => m.ForbiddenPage),
      },
      {
        path: 'activity',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadComponent: () => import('./features/activity/pages/activity-today.page').then((m) => m.ActivityTodayPage),
      },
      {
        path: 'audit',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./features/audit/pages/audit-log.page').then((m) => m.AuditLogPage),
      },
      {
        path: 'reports',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadComponent: () => import('./features/reports/pages/reports.page').then((m) => m.ReportsPage),
      },
      {
        path: 'products',
        loadChildren: () => import('./features/products/products.routes').then((m) => m.PRODUCT_ROUTES),
      },
      {
        path: 'invoices',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadChildren: () => import('./features/invoices/invoices.routes').then((m) => m.INVOICE_ROUTES),
      },
      {
        path: 'causal',
        canActivate: [roleGuard(['ADMIN'])],
        loadChildren: () => import('./features/causal/causal.routes').then((m) => m.CAUSAL_ROUTES),
      },
      {
        path: 'entity/:resourceKey',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadComponent: () => import('./features/entity/pages/entity-view.page').then((m) => m.EntityViewPage),
      },
      {
        path: 'inbox',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadChildren: () => import('./features/inbox/inbox.routes').then((m) => m.INBOX_ROUTES),
      },
      {
        path: 'stock',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadChildren: () => import('./features/stock/stock.routes').then((m) => m.STOCK_ROUTES),
      },
      {
        path: 'pos-management',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadChildren: () => import('./features/pos-management/pos-management.routes').then((m) => m.POS_MANAGEMENT_ROUTES),
      },
      {
        path: 'stock-info',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadChildren: () => import('./features/stock-info/stock-info.routes').then((m) => m.STOCK_INFO_ROUTES),
      },
      {
        path: 'daily-session',
        pathMatch: 'full',
        redirectTo: '/app/pos-management/daily-session',
      },
      {
        path: 'agent-sessions/:sessionId',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./features/pos-management/pages/agent-session-detail.page').then((m) => m.AgentSessionDetailPage),
      },
      {
        path: 'agent-sessions',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./features/pos-management/pages/agent-sessions-audit.page').then((m) => m.AgentSessionsAuditPage),
      },
      {
        path: 'users/create',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./features/users/pages/user-create.page').then((m) => m.UserCreatePage),
      },
      {
        path: 'users/:userId',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./features/users/pages/user-detail.page').then((m) => m.UserDetailPage),
      },
      {
        path: 'users',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./features/users/pages/users-management.page').then((m) => m.UsersManagementPage),
      },
      {
        path: 'admin',
        loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
      },
      {
        path: 'settings',
        loadChildren: () => import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },
      { path: '', pathMatch: 'full', redirectTo: 'home' },
    ],
  },
  { path: '', pathMatch: 'full', redirectTo: 'welcome' },
  { path: '**', redirectTo: 'welcome' },
];
