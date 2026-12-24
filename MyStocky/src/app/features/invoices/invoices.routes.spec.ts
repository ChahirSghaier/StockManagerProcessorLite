import { ADMIN_NAV, AGENT_NAV } from '../../core/navigation/navigation.config';
import { INVOICE_ROUTES } from './invoices.routes';

describe('invoice receipt and document routes', () => {
  const invoiceChildren = INVOICE_ROUTES[0].children ?? [];

  it('separates product catalogue, cart and persisted invoice detail routes', async () => {
    const catalogue = invoiceChildren.find((route) => route.path === 'sale');
    const cart = invoiceChildren.find((route) => route.path === 'sale/cart');
    const detail = invoiceChildren.find((route) => route.path === 'sale/:invoiceId');
    const { SalesProductCatalogPage } = await import('./pages/sales-product-catalog.page');
    const { SalesInvoicePage } = await import('./pages/sales-invoice.page');
    const { SalesInvoiceDetailPage } = await import('./pages/sales-invoice-detail.page');

    expect(await catalogue?.loadComponent?.()).toBe(SalesProductCatalogPage);
    expect(await cart?.loadComponent?.()).toBe(SalesInvoicePage);
    expect(await detail?.loadComponent?.()).toBe(SalesInvoiceDetailPage);
  });

  it('keeps receipts available to Admin and Agent while protecting document management for Admin', () => {
    const receipts = invoiceChildren.find((route) => route.path === 'receipts');
    const printList = invoiceChildren.find((route) => route.path === 'print');
    const printDetail = invoiceChildren.find((route) => route.path === 'print/:invoiceId');

    expect(receipts?.canActivate?.length).toBeGreaterThan(0);
    expect(printList?.canActivate?.length).toBeGreaterThan(0);
    expect(printDetail?.canActivate?.length).toBeGreaterThan(0);
  });

  it('exposes Reçus to Agent and Admin but invoice-document management to Admin only', () => {
    const childrenFor = (items: typeof ADMIN_NAV) => items.find((item) => item.id === 'sales')?.children ?? [];
    const agentItems = childrenFor(AGENT_NAV);
    const adminItems = childrenFor(ADMIN_NAV);
    const agentReceipts = agentItems.find((item) => item.route === '/app/invoices/receipts');
    const adminReceipts = adminItems.find((item) => item.route === '/app/invoices/receipts');
    const agentPrint = agentItems.find((item) => item.route === '/app/invoices/print');
    const adminPrint = adminItems.find((item) => item.route === '/app/invoices/print');

    expect(agentReceipts?.roles).toEqual(['AGENT']);
    expect(adminReceipts?.roles).toEqual(['ADMIN']);
    expect(agentPrint).toBeUndefined();
    expect(adminPrint?.roles).toEqual(['ADMIN']);
  });
});
