import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/pack.guard';

export const INVOICE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/invoices-shell.page').then((m) => m.InvoicesShellPage),
    children: [
      { path: 'quick-sale', loadComponent: () => import('./pages/quick-sale.page').then((m) => m.QuickSalePage) },
      { path: 'drafts', loadComponent: () => import('./pages/invoice-drafts.page').then((m) => m.InvoiceDraftsPage) },
      { path: 'sale/cart', loadComponent: () => import('./pages/sales-invoice.page').then((m) => m.SalesInvoicePage) },
      { path: 'sale/:invoiceId', loadComponent: () => import('./pages/sales-invoice-detail.page').then((m) => m.SalesInvoiceDetailPage) },
      { path: 'purchase/create', loadComponent: () => import('./pages/purchase-invoice-create.page').then((m) => m.PurchaseInvoiceCreatePage) },
      { path: 'sale', loadComponent: () => import('./pages/sales-product-catalog.page').then((m) => m.SalesProductCatalogPage) },
      { path: 'history', loadComponent: () => import('./pages/invoice-history.page').then((m) => m.InvoiceHistoryPage) },
      { path: 'receipts', canActivate: [roleGuard(['ADMIN', 'AGENT'])], loadComponent: () => import('./pages/invoice-receipts.page').then((m) => m.InvoiceReceiptsPage) },
      { path: 'returns', loadComponent: () => import('./pages/invoice-return.page').then((m) => m.InvoiceReturnPage) },
      { path: 'returns/:invoiceId', loadComponent: () => import('./pages/invoice-return.page').then((m) => m.InvoiceReturnPage) },
      { path: 'print/:invoiceId', canActivate: [roleGuard(['ADMIN'])], loadComponent: () => import('./pages/invoice-print.page').then((m) => m.InvoicePrintPage) },
      { path: 'print', canActivate: [roleGuard(['ADMIN'])], loadComponent: () => import('./pages/invoice-print.page').then((m) => m.InvoicePrintPage) },
      { path: '', pathMatch: 'full', redirectTo: 'sale' },
    ],
  },
];
