import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/pack.guard';
import { confirmProductDraftDiscard } from './product-draft.guard';

export const PRODUCT_ROUTES: Routes = [
  {
    path: '',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/products-shell.page').then((m) => m.ProductsShellPage),
  },
  {
    path: 'create',
    canActivate: [roleGuard(['ADMIN'])],
    canDeactivate: [confirmProductDraftDiscard],
    loadComponent: () => import('./pages/product-create.page').then((m) => m.ProductCreatePage),
  },
  {
    path: 'categories',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/product-categories.page').then((m) => m.ProductCategoriesPage),
  },
  {
    path: 'universal',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/product-universal-catalog.page').then((m) => m.ProductUniversalCatalogPage),
  },
  {
    path: 'brands',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/product-brands-attributes.page').then((m) => m.ProductBrandsAttributesPage),
  },
  {
    path: 'composition',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/product-composition-overview.page').then((m) => m.ProductCompositionOverviewPage),
  },
  {
    path: ':productId/pricing',
    canActivate: [roleGuard(['ADMIN'])],
    canDeactivate: [confirmProductDraftDiscard],
    loadComponent: () => import('./pages/product-pricing.page').then((m) => m.ProductPricingPage),
  },
  {
    path: ':productId/units',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/product-units.page').then((m) => m.ProductUnitsPage),
  },
  {
    path: ':productId/audit',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/product-audit.page').then((m) => m.ProductAuditPage),
  },
  {
    path: ':productId/edit',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/product-edit.page').then((m) => m.ProductEditPage),
  },
  {
    path: ':productId',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/product-detail.page').then((m) => m.ProductDetailPage),
  },
];
