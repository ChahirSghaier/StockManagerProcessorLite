import { SmpRole } from '../models/smp.types';

export type WorkspaceId =
  | 'statistiques'
  | 'entreprise'
  | 'stock'
  | 'sessions'
  | 'data-exchange';

export type WorkspaceTone = 'primary' | 'success' | 'warning' | 'violet' | 'slate';

export interface WorkspaceNavItem {
  id: string;
  labelKey: string;
  route: string;
  icon: string;
  roles: SmpRole[];
  exact?: boolean;
  matchPrefixes?: string[];
  requiredModule?: string;
}

export interface WorkspaceDefinition {
  id: WorkspaceId;
  labelKey: string;
  descriptionKey: string;
  icon: string;
  tone: WorkspaceTone;
  homeRoute: string;
  roles: SmpRole[];
  routePrefixes: string[];
  navItems: WorkspaceNavItem[];
}

export const WORKSPACES: WorkspaceDefinition[] = [
  {
    id: 'statistiques',
    labelKey: 'workspaces.statistiques.title',
    descriptionKey: 'workspaces.statistiques.desc',
    icon: 'STATS',
    tone: 'primary',
    homeRoute: '/app/dashboard',
    roles: ['ADMIN', 'AGENT'],
    routePrefixes: [
      '/app/dashboard',
      '/app/activity',
      '/app/audit',
      '/app/reports',
      '/app/admin/crm-dashboard',
      '/app/admin/decisions',
      '/app/causal',
      '/app/inbox',
    ],
    navItems: [
      {
        id: 'stats-overview',
        labelKey: 'workspaces.statistiques.nav.overview',
        route: '/app/dashboard',
        icon: 'DB',
        roles: ['ADMIN', 'AGENT'],
        exact: true,
      },
      {
        id: 'stats-today',
        labelKey: 'workspaces.statistiques.nav.today',
        route: '/app/activity',
        icon: 'CL',
        roles: ['ADMIN', 'AGENT'],
        matchPrefixes: ['/app/activity'],
      },
      {
        id: 'stats-reports',
        labelKey: 'workspaces.statistiques.nav.reports',
        route: '/app/reports',
        icon: 'RP',
        roles: ['ADMIN', 'AGENT'],
      },
      {
        id: 'stats-audit',
        labelKey: 'workspaces.statistiques.nav.audit',
        route: '/app/audit',
        icon: 'HIST',
        roles: ['ADMIN'],
        matchPrefixes: ['/app/audit', '/app/causal'],
      },
    ],
  },
  {
    id: 'entreprise',
    labelKey: 'workspaces.entreprise.title',
    descriptionKey: 'workspaces.entreprise.desc',
    icon: 'ENT',
    tone: 'success',
    homeRoute: '/app/entreprise',
    roles: ['ADMIN', 'AGENT'],
    routePrefixes: [
      '/app/entreprise',
      '/app/invoices',
      '/app/admin/customers',
      '/app/admin/suppliers',
      '/app/admin/services',
      '/app/admin/service-executions',
      '/app/admin/promotions',
      '/app/stock/receiving',
      '/app/settings',
      '/app/users',
    ],
    navItems: [
      {
        id: 'ent-overview',
        labelKey: 'workspaces.entreprise.nav.overview',
        route: '/app/entreprise',
        icon: 'DB',
        roles: ['ADMIN', 'AGENT'],
        exact: true,
      },
      {
        id: 'ent-sales',
        labelKey: 'workspaces.entreprise.nav.sales',
        route: '/app/invoices/sale',
        icon: 'PAY',
        roles: ['ADMIN', 'AGENT'],
        matchPrefixes: ['/app/invoices/sale', '/app/invoices/quick-sale', '/app/invoices/drafts'],
      },
      {
        id: 'ent-invoices',
        labelKey: 'workspaces.entreprise.nav.invoices',
        route: '/app/invoices/history',
        icon: 'FA',
        roles: ['ADMIN', 'AGENT'],
        matchPrefixes: ['/app/invoices/history', '/app/invoices/receipts', '/app/invoices/print', '/app/invoices/returns'],
      },
      {
        id: 'ent-purchases',
        labelKey: 'workspaces.entreprise.nav.purchases',
        route: '/app/stock/receiving',
        icon: 'RCV',
        roles: ['ADMIN'],
        matchPrefixes: ['/app/stock/receiving', '/app/invoices/purchase'],
      },
      {
        id: 'ent-suppliers',
        labelKey: 'workspaces.entreprise.nav.suppliers',
        route: '/app/admin/suppliers',
        icon: 'WH',
        roles: ['ADMIN'],
      },
      {
        id: 'ent-customers',
        labelKey: 'workspaces.entreprise.nav.customers',
        route: '/app/admin/customers',
        icon: 'CL',
        roles: ['ADMIN'],
      },
      {
        id: 'ent-company',
        labelKey: 'workspaces.entreprise.nav.company',
        route: '/app/settings/company',
        icon: 'CFG',
        roles: ['ADMIN'],
        matchPrefixes: ['/app/settings', '/app/users'],
      },
      {
        id: 'ent-config',
        labelKey: 'workspaces.entreprise.nav.platformConfig',
        route: '/app/entreprise/configuration',
        icon: 'ORG',
        roles: ['ADMIN'],
        matchPrefixes: ['/app/entreprise/configuration'],
      },
    ],
  },
  {
    id: 'stock',
    labelKey: 'workspaces.stock.title',
    descriptionKey: 'workspaces.stock.desc',
    icon: 'ST',
    tone: 'warning',
    homeRoute: '/app/stock/dashboard',
    roles: ['ADMIN', 'AGENT'],
    routePrefixes: [
      '/app/stock',
      '/app/stock-info',
      '/app/products',
      '/app/admin/stock/consistency',
    ],
    navItems: [
      {
        id: 'stock-overview',
        labelKey: 'workspaces.stock.nav.overview',
        route: '/app/stock/dashboard',
        icon: 'DB',
        roles: ['ADMIN', 'AGENT'],
        exact: true,
      },
      {
        id: 'stock-catalog',
        labelKey: 'workspaces.stock.nav.catalog',
        route: '/app/products',
        icon: 'PR',
        roles: ['ADMIN', 'AGENT'],
        exact: true,
      },
      {
        id: 'stock-products',
        labelKey: 'workspaces.stock.nav.products',
        route: '/app/products/create',
        icon: 'PLUS',
        roles: ['ADMIN'],
      },
      {
        id: 'stock-categories',
        labelKey: 'workspaces.stock.nav.categories',
        route: '/app/products/categories',
        icon: 'CAT',
        roles: ['ADMIN'],
      },
      {
        id: 'stock-universal',
        labelKey: 'workspaces.stock.nav.universalCatalog',
        route: '/app/products/universal',
        icon: 'ORG',
        roles: ['ADMIN', 'AGENT'],
        matchPrefixes: ['/app/products/universal'],
        requiredModule: 'UNIVERSAL_CATALOG',
      },
      {
        id: 'stock-brands',
        labelKey: 'workspaces.stock.nav.brands',
        route: '/app/products/brands',
        icon: 'PROM',
        roles: ['ADMIN', 'AGENT'],
        matchPrefixes: ['/app/products/brands'],
        requiredModule: 'BRANDS_AND_REFERENCES',
      },
      {
        id: 'stock-composition',
        labelKey: 'workspaces.stock.nav.composition',
        route: '/app/products/composition',
        icon: 'TR',
        roles: ['ADMIN', 'AGENT'],
        matchPrefixes: ['/app/products/composition'],
        requiredModule: 'UNIT_COMPOSITION',
      },
      {
        id: 'stock-locations',
        labelKey: 'workspaces.stock.nav.locations',
        route: '/app/stock/organization',
        icon: 'LOC',
        roles: ['ADMIN', 'AGENT'],
        matchPrefixes: ['/app/stock/organization', '/app/stock/locations'],
      },
      {
        id: 'stock-movements',
        labelKey: 'workspaces.stock.nav.movements',
        route: '/app/stock/entry',
        icon: 'TR',
        roles: ['ADMIN'],
        matchPrefixes: ['/app/stock/entry', '/app/stock/exit', '/app/stock/transfers', '/app/stock/reservations', '/app/stock/returns', '/app/stock/movements'],
      },
      {
        id: 'stock-exit-agent',
        labelKey: 'workspaces.stock.nav.exits',
        route: '/app/stock/exit',
        icon: 'OUT',
        roles: ['AGENT'],
      },
      {
        id: 'stock-inventory',
        labelKey: 'workspaces.stock.nav.inventory',
        route: '/app/stock/inventory',
        icon: 'IS',
        roles: ['ADMIN', 'AGENT'],
        matchPrefixes: ['/app/stock/inventory', '/app/stock/counts'],
      },
    ],
  },
  {
    id: 'sessions',
    labelKey: 'workspaces.sessions.title',
    descriptionKey: 'workspaces.sessions.desc',
    icon: 'CASH',
    tone: 'violet',
    homeRoute: '/app/sessions',
    roles: ['ADMIN', 'AGENT'],
    routePrefixes: [
      '/app/sessions',
      '/app/agent-sessions',
      '/app/pos-management',
    ],
    navItems: [
      {
        id: 'sess-history-agent',
        labelKey: 'workspaces.sessions.nav.mySession',
        route: '/app/pos-management/daily-session',
        icon: 'CASH',
        roles: ['AGENT'],
        matchPrefixes: ['/app/pos-management'],
      },
      {
        id: 'sess-overview',
        labelKey: 'workspaces.sessions.nav.overview',
        route: '/app/sessions',
        icon: 'DB',
        roles: ['ADMIN'],
        exact: true,
      },
      {
        id: 'sess-calendar',
        labelKey: 'workspaces.sessions.nav.calendar',
        route: '/app/sessions/calendar',
        icon: 'HIST',
        roles: ['ADMIN', 'AGENT'],
      },
      {
        id: 'sess-by-agent',
        labelKey: 'workspaces.sessions.nav.byAgent',
        route: '/app/sessions/by-agent',
        icon: 'USR',
        roles: ['ADMIN'],
      },
      {
        id: 'sess-history-admin',
        labelKey: 'workspaces.sessions.nav.history',
        route: '/app/agent-sessions',
        icon: 'RP',
        roles: ['ADMIN'],
        matchPrefixes: ['/app/agent-sessions'],
      },
    ],
  },
  {
    id: 'data-exchange',
    labelKey: 'workspaces.dataExchange.title',
    descriptionKey: 'workspaces.dataExchange.desc',
    icon: 'BACKUP',
    tone: 'slate',
    homeRoute: '/app/data-exchange/sage',
    roles: ['ADMIN'],
    routePrefixes: [
      '/app/data-exchange',
      '/app/admin/backup',
      '/app/admin/offline-settings',
      '/app/admin/queue',
    ],
    navItems: [
      {
        id: 'dx-sage',
        labelKey: 'workspaces.dataExchange.nav.sage',
        route: '/app/data-exchange/sage',
        icon: 'TR',
        roles: ['ADMIN'],
      },
      {
        id: 'dx-import',
        labelKey: 'workspaces.dataExchange.nav.importFiles',
        route: '/app/data-exchange/import',
        icon: 'IN',
        roles: ['ADMIN'],
      },
      {
        id: 'dx-export',
        labelKey: 'workspaces.dataExchange.nav.export',
        route: '/app/data-exchange/export',
        icon: 'OUT',
        roles: ['ADMIN'],
      },
      {
        id: 'dx-database',
        labelKey: 'workspaces.dataExchange.nav.database',
        route: '/app/data-exchange/database',
        icon: 'SYS',
        roles: ['ADMIN'],
      },
      {
        id: 'dx-backups',
        labelKey: 'workspaces.dataExchange.nav.backups',
        route: '/app/data-exchange/backups',
        icon: 'BACKUP',
        roles: ['ADMIN'],
      },
    ],
  },
];

export function resolveWorkspaceForUrl(url: string): WorkspaceDefinition | null {
  const path = url.split(/[?#]/)[0] || '/';
  if (path === '/app' || path === '/app/' || path === '/app/home' || path.startsWith('/app/home/')) {
    return null;
  }

  // Prefer the longest matching routePrefix so /app/stock/receiving resolves to Entreprise, not Stock.
  let best: { workspace: WorkspaceDefinition; prefixLen: number } | null = null;
  for (const ws of WORKSPACES) {
    for (const prefix of ws.routePrefixes) {
      if (path === prefix || path.startsWith(`${prefix}/`)) {
        if (!best || prefix.length > best.prefixLen) {
          best = { workspace: ws, prefixLen: prefix.length };
        }
      }
    }
  }
  return best?.workspace ?? null;
}

export function workspacesForRole(role: SmpRole | null | undefined): WorkspaceDefinition[] {
  if (!role) return [];
  return WORKSPACES.filter((ws) => ws.roles.includes(role));
}

export function workspaceHomeRouteForRole(ws: WorkspaceDefinition, role: SmpRole | null | undefined): string {
  if (ws.id === 'sessions' && role === 'AGENT') {
    return '/app/pos-management/daily-session';
  }
  return ws.homeRoute;
}
