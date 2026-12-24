import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/pack.guard';

export const ADMIN_ROUTES: Routes = [
  {
    path: 'services',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-services.page').then((m) => m.AdminServicesPage),
  },
  {
    path: 'service-executions',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/service-executions/service-execution-list.page').then((m) => m.ServiceExecutionListPage),
  },
  {
    path: 'service-executions/new',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/service-executions/service-execution-create.page').then((m) => m.ServiceExecutionCreatePage),
  },
  {
    path: 'service-executions/:id',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/service-executions/service-execution-detail.page').then((m) => m.ServiceExecutionDetailPage),
  },
  {
    path: 'pricing-analytics',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/pricing-analytics.page').then((m) => m.PricingAnalyticsPage),
  },
  {
    path: 'explain',
    pathMatch: 'full',
    redirectTo: '/app/dashboard',
  },
  {
    path: 'promotions',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-promotions.page').then((m) => m.AdminPromotionsPage),
  },
  {
    path: 'customers',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-customers.page').then((m) => m.AdminCustomersPage),
  },
  {
    path: 'suppliers',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-suppliers.page').then((m) => m.AdminSuppliersPage),
  },
  {
    path: 'decisions',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-decision.page').then((m) => m.AdminDecisionPage),
  },
  {
    path: 'queue',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-queue.page').then((m) => m.AdminQueuePageComponent),
  },
  {
    path: 'health',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-health.page').then((m) => m.AdminHealthPage),
  },
  {
    path: 'stock/consistency',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-consistency.page').then((m) => m.AdminConsistencyPage),
  },
  {
    path: 'crm-dashboard',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-crm-dashboard.page').then((m) => m.AdminCrmDashboardPage),
  },
  {
    path: 'diagnostic',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-diagnostic.page').then((m) => m.AdminDiagnosticPage),
  },
  {
    path: 'backup',
    pathMatch: 'full',
    redirectTo: '/app/dashboard',
  },
  {
    path: 'offline-settings',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/admin-offline-settings.page').then((m) => m.AdminOfflineSettingsPage),
  },
];
