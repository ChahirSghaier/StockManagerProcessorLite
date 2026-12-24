import { NavItem } from './nav-item.model';

export const AGENT_NAV: NavItem[] = [
  {
    id: 'dashboard', labelKey: 'nav.dashboard', route: '/app/dashboard', icon: 'DB', roles: ['AGENT'],
    children: [
      { labelKey: 'nav.dashboard', route: '/app/dashboard', icon: 'DB', roles: ['AGENT'] },
    ],
  },
  {
    id: 'catalog', labelKey: 'nav.catalog', route: '/app/products', icon: 'PR', roles: ['AGENT'],
    children: [
      { labelKey: 'nav.products', route: '/app/products', icon: 'PR', roles: ['AGENT'] },
    ],
  },
  {
    id: 'sales', labelKey: 'nav.sales', route: '/app/invoices', icon: 'FA', roles: ['AGENT'],
    children: [
      { labelKey: 'nav.sale', route: '/app/invoices/sale', icon: 'PAY', roles: ['AGENT'] },
      { labelKey: 'nav.invoiceHistory', route: '/app/invoices/history', icon: 'HIST', roles: ['AGENT'] },
      { labelKey: 'nav.receipts', route: '/app/invoices/receipts', icon: 'RP', roles: ['AGENT'] },
      { labelKey: 'nav.invoiceReturns', route: '/app/invoices/returns', icon: 'RTN', roles: ['AGENT'] },
      { labelKey: 'nav.cashSession', route: '/app/pos-management/daily-session', icon: 'CASH', roles: ['AGENT'] },
    ],
  },
  {
    id: 'stock', labelKey: 'nav.stock', route: '/app/stock/dashboard', icon: 'ST', roles: ['AGENT'],
    children: [
      { labelKey: 'nav.stock_view', route: '/app/stock/dashboard', icon: 'DB', roles: ['AGENT'] },
      { labelKey: 'nav.stock_organization', route: '/app/stock/organization', icon: 'ORG', roles: ['AGENT'] },
      { labelKey: 'stock.movement.operation_out', route: '/app/stock/exit', icon: 'OUT', roles: ['AGENT'] },
      { labelKey: 'nav.stock_inventory_sessions', route: '/app/stock/inventory', icon: 'IS', roles: ['AGENT'] },
    ],
  },
];

export const ADMIN_NAV: NavItem[] = [
  {
    id: 'dashboard', labelKey: 'nav.dashboard', route: '/app/dashboard', icon: 'DB', roles: ['ADMIN'],
    children: [
      { labelKey: 'nav.dashboard', route: '/app/dashboard', icon: 'DB', roles: ['ADMIN'] },
      { labelKey: 'nav.reports', route: '/app/reports', icon: 'RP', roles: ['ADMIN'] },
      { labelKey: 'nav.crm_dashboard', route: '/app/admin/crm-dashboard', icon: 'CL', roles: ['ADMIN'] },
      { labelKey: 'nav.pricingAnalytics', route: '/app/admin/pricing-analytics', icon: 'ANALYTICS', roles: ['ADMIN'] },
    ],
  },
  {
    id: 'catalog', labelKey: 'nav.catalog', route: '/app/products', icon: 'PR', roles: ['ADMIN'],
    children: [
      { labelKey: 'nav.products', route: '/app/products', icon: 'PR', roles: ['ADMIN'] },
      { labelKey: 'nav.productCreate', route: '/app/products/create', icon: 'PLUS', roles: ['ADMIN'] },
      { labelKey: 'nav.productCategories', route: '/app/products/categories', icon: 'CAT', roles: ['ADMIN'] },
    ],
  },
  {
    id: 'sales', labelKey: 'nav.sales', route: '/app/invoices', icon: 'FA', roles: ['ADMIN'],
    children: [
      { labelKey: 'nav.sale', route: '/app/invoices/sale', icon: 'PAY', roles: ['ADMIN'] },
      { labelKey: 'nav.invoiceHistory', route: '/app/invoices/history', icon: 'HIST', roles: ['ADMIN'] },
      { labelKey: 'nav.receipts', route: '/app/invoices/receipts', icon: 'RP', roles: ['ADMIN'] },
      { labelKey: 'nav.invoicePrint', route: '/app/invoices/print', icon: 'PRN', roles: ['ADMIN'] },
      { labelKey: 'nav.invoiceReturns', route: '/app/invoices/returns', icon: 'RTN', roles: ['ADMIN'] },
      { labelKey: 'nav.cashSession', route: '/app/pos-management/daily-session', icon: 'CASH', roles: ['ADMIN'] },
      { labelKey: 'nav.agentSessions', route: '/app/agent-sessions', icon: 'USR', roles: ['ADMIN'] },
    ],
  },
  {
    id: 'purchases', labelKey: 'nav.purchases', route: '/app/stock/receiving', icon: 'RCV', roles: ['ADMIN'],
    children: [
      { labelKey: 'nav.suppliers', route: '/app/admin/suppliers', icon: 'USR', roles: ['ADMIN'] },
      { labelKey: 'nav.receiving_list', route: '/app/stock/receiving', icon: 'RCV', roles: ['ADMIN'] },
      { labelKey: 'nav.receiving_new', route: '/app/stock/receiving/new', icon: 'PLUS', roles: ['ADMIN'] },
    ],
  },
  {
    id: 'stock', labelKey: 'nav.stock', route: '/app/stock/dashboard', icon: 'ST', roles: ['ADMIN'],
    children: [
      { labelKey: 'nav.stock_view', route: '/app/stock/dashboard', icon: 'DB', roles: ['ADMIN'] },
      { labelKey: 'nav.stock_organization', route: '/app/stock/organization', icon: 'ORG', roles: ['ADMIN', 'AGENT'] },
      { labelKey: 'nav.stock_locations_config', route: '/app/stock/locations', icon: 'LOC', roles: ['ADMIN'] },
      { labelKey: 'nav.stock_entry', route: '/app/stock/entry', icon: 'IN', roles: ['ADMIN'] },
      { labelKey: 'stock.movement.operation_out', route: '/app/stock/exit', icon: 'OUT', roles: ['ADMIN'] },
      { labelKey: 'nav.stock_transfers', route: '/app/stock/transfers', icon: 'TR', roles: ['ADMIN'] },
      { labelKey: 'nav.stock_inventory_sessions', route: '/app/stock/inventory', icon: 'IS', roles: ['ADMIN', 'AGENT'] },
      { labelKey: 'nav.stock_reservations', route: '/app/stock/reservations', icon: 'RSV', roles: ['ADMIN'] },
      { labelKey: 'nav.stock_returns', route: '/app/stock/returns', icon: 'RTN', roles: ['ADMIN'] },
      { labelKey: 'nav.stock_movements', route: '/app/causal/timeline', icon: 'HIST', roles: ['ADMIN'] },
    ],
  },
  {
    id: 'services', labelKey: 'nav.adminServices', route: '/app/admin/services', icon: 'SV', roles: ['ADMIN'],
    children: [
      { labelKey: 'nav.adminServices', route: '/app/admin/services', icon: 'SV', roles: ['ADMIN'] },
      { labelKey: 'nav.service_executions', route: '/app/admin/service-executions', icon: 'HIST', roles: ['ADMIN'] },
    ],
  },
  {
    id: 'company', labelKey: 'nav.company', route: '/app/settings/company', icon: 'WH', roles: ['ADMIN'],
    children: [
      { labelKey: 'nav.company_profile', route: '/app/settings/company', icon: 'WH', roles: ['ADMIN'] },
      { labelKey: 'nav.company_stamp', route: '/app/settings/stamp', icon: 'STAMP', roles: ['ADMIN'] },
      { labelKey: 'nav.company_peripherals', route: '/app/settings', icon: 'CFG', roles: ['ADMIN'] },
    ],
  },
  {
    id: 'settings', labelKey: 'nav.settings', route: '/app/settings', icon: 'CFG', roles: ['ADMIN'],
    children: [
      { labelKey: 'nav.customers', route: '/app/admin/customers', icon: 'CL', roles: ['ADMIN'] },
      { labelKey: 'nav.users', route: '/app/users', icon: 'USR', roles: ['ADMIN'] },
      { labelKey: 'nav.system', route: '/app/settings/system', icon: 'SYS', roles: ['ADMIN'] },
    ],
  },
];
