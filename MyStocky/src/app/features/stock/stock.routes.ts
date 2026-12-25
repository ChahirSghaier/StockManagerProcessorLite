import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/pack.guard';

export const STOCK_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/stock.page').then((m) => m.StockPage),
  },
  {
    path: 'locations',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/stock-location-list.page').then((m) => m.StockLocationListPage),
  },
  {
    path: 'locations/new',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/stock-location-config.page').then((m) => m.StockLocationConfigPage),
  },
  {
    path: 'locations/:locationCode/config',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/stock-location-config.page').then((m) => m.StockLocationConfigPage),
  },
  {
    path: 'locations/:locationCode',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/stock-location-detail.page').then((m) => m.StockLocationDetailPage),
  },
  {
    path: 'organization',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/organization/organization-tree.page').then((m) => m.OrganizationTreePage),
  },
  {
    path: 'transfers/list',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/transfer/admin/transfer-list.page').then((m) => m.TransferListPage),
  },
  {
    path: 'transfers/new',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/transfer/admin/transfer-create.page').then((m) => m.TransferCreatePage),
  },
  {
    path: 'transfers/:id',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/transfer/admin/transfer-detail.page').then((m) => m.TransferDetailPage),
  },
  {
    path: 'transfers',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/transfer/transfer.page').then((m) => m.TransferPage),
  },
  {
    path: 'counts',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/inventory-count/count.page').then((m) => m.CountPage),
  },
  {
    path: 'dashboard',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  {
    path: 'movements/:productId',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/movement/product-movement.page').then((m) => m.ProductMovementPage),
  },
  {
    path: 'entry',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/entry/entry.page').then((m) => m.StockEntryPage),
  },
  {
    path: 'exit',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/exit/exit.page').then((m) => m.StockExitPage),
  },
  {
    path: 'adjustment',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/adjustment/adjustment.page').then((m) => m.StockAdjustmentPage),
  },
  {
    path: 'audit',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/audit/stock-audit.page').then((m) => m.StockAuditPage),
  },
  {
    path: 'inventory',
    children: [
      {
        path: '',
        loadComponent: () => import('./inventory/pages/inventory-session-list/inventory-session-list.page')
          .then(m => m.InventorySessionListPage),
      },
      {
        path: 'new',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./inventory/pages/inventory-session-create/inventory-session-create.page')
          .then(m => m.InventorySessionCreatePage),
      },
      {
        path: ':id',
        loadComponent: () => import('./inventory/pages/inventory-session-detail/inventory-session-detail.page')
          .then(m => m.InventorySessionDetailPage),
      },
      {
        path: ':id/count',
        canActivate: [roleGuard(['ADMIN', 'AGENT'])],
        loadComponent: () => import('./inventory/pages/inventory-session-count/inventory-session-count.page')
          .then(m => m.InventorySessionCountPage),
      },
      {
        path: ':id/review',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () => import('./inventory/pages/inventory-session-review/inventory-session-review.page')
          .then(m => m.InventorySessionReviewPage),
      },
    ],
  },
  {
    path: 'reservations',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/reservations/reservation-list.page').then((m) => m.ReservationListPage),
  },
  {
    path: 'reservations/new',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/reservations/reservation-create.page').then((m) => m.ReservationCreatePage),
  },
  {
    path: 'reservations/:id',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/reservations/reservation-detail.page').then((m) => m.ReservationDetailPage),
  },
  {
    path: 'receiving',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/receiving/receiving-list.page').then((m) => m.ReceivingListPage),
  },
  {
    path: 'receiving/new',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/receiving/receiving-create.page').then((m) => m.ReceivingCreatePage),
  },
  {
    path: 'receiving/:id',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/receiving/receiving-detail.page').then((m) => m.ReceivingDetailPage),
  },
  {
    path: 'returns',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/return/admin/return-list.page').then((m) => m.ReturnListPage),
  },
  {
    path: 'returns/new',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/return/admin/return-create.page').then((m) => m.ReturnCreatePage),
  },
  {
    path: 'returns/:id',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/return/admin/return-detail.page').then((m) => m.ReturnDetailPage),
  },
  {
    path: 'history',
    redirectTo: '/app/causal/timeline',
  },
  // Route aliases (singular forms for UX consistency)
  {
    path: 'transfer',
    redirectTo: 'transfers',
  },
  {
    path: 'count',
    redirectTo: 'counts',
  },
  {
    path: 'location-tree',
    redirectTo: 'organization',
  },
];
