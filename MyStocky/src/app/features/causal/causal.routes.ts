import { Routes } from '@angular/router';

export const CAUSAL_ROUTES: Routes = [
  // ── Causal Shell (new workbench) ──────────────────────────────
  {
    path: '',
    loadComponent: () => import('./shell/causal-shell.page').then((m) => m.CausalShellPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'timeline' },
      {
        path: 'timeline',
        loadComponent: () => import('./pages/causal-timeline.page').then((m) => m.CausalTimelinePage),
      },
      {
        path: 'diff',
        loadComponent: () => import('./pages/causal-diff.page').then((m) => m.CausalDiffPage),
      },
      {
        path: 'trace',
        loadComponent: () => import('./pages/causal-trace.page').then((m) => m.CausalTracePage),
      },
      {
        path: 'explain',
        loadComponent: () => import('./pages/causal-explain.page').then((m) => m.CausalExplainPage),
      },
      {
        path: 'effect',
        loadComponent: () => import('./pages/causal-effect.page').then((m) => m.CausalEffectPage),
      },
    ],
  },

  // ── Legacy redirects (preserve bookmarks during migration) ─────
  {
    path: 'dashboard',
    redirectTo: 'timeline',
  },
  {
    path: 'graph/:intentId',
    redirectTo: 'trace',
  },
  {
    path: 'query',
    redirectTo: 'explain',
  },

  // ── Warehouse → Location migration redirects ──────────────────
  {
    path: 'warehouses',
    redirectTo: 'locations',
  },
  {
    path: 'warehouses/:locationCode',
    redirectTo: 'locations/:locationCode',
  },

  // ── Standalone pages (outside shell) ──────────────────────────
  {
    path: 'timeline/p/:productId',
    redirectTo: '/app/stock/movements/:productId',
  },
  {
    path: 'movements/:movementId',
    loadComponent: () => import('./pages/causal-movement-detail.page').then((m) => m.CausalMovementDetailPage),
  },
  {
    path: 'locations',
    loadComponent: () => import('./pages/causal-location-list.page').then((m) => m.CausalLocationListPage),
  },
  {
    path: 'locations/:locationCode',
    loadComponent: () => import('./pages/causal-location-detail.page').then((m) => m.CausalLocationDetailPage),
  },
];
