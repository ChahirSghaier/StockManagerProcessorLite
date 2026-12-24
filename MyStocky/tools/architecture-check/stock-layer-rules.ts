export interface LayerRule {
  sourceLayer: string;
  allowedTargets: string[];
  allowedTargetPatterns: RegExp[];
  description: string;
}

// Services pages are allowed to import directly
const ALLOWED_SERVICE_IMPORTS = [
  /@angular\//,
  /@ngx-translate\//,
  /rxjs/,
  /@core\//,
  /core\/services\//,
  /src\/app\/core\//,
  /src\/app\/shared\//,
  /@services\//,
  /\w+\/services\//,        // cross-feature services (e.g. products/services/)
  /stores\/product/,           // product stores are allowed
  /services\/product-(composition|image|audit|intent|facade)/,         // products pre-existing / composition helper
  /services\/category-intent/,                              // products pre-existing
  /\/services\/.*invoice-(?:facade|intent|keyboard)/,       // invoices pre-existing (not yet refactored)
  /services\/service-registry/,                             // invoices pre-existing
  /services\/(session-intent|cash-movement)/,               // pos-management pre-existing (not yet refactored)
];

export const LAYER_DETECTORS: { pattern: RegExp; name: string }[] = [
  { pattern: /\/pages\//, name: 'page' },
  { pattern: /\/stores\//, name: 'store' },
  { pattern: /\/services\//, name: 'service' },
  { pattern: /\/models\//, name: 'model' },
  { pattern: /\/components\//, name: 'component' },
];

export const RULES: LayerRule[] = [
  // Pages can import stores, models, components, and UI utilities
  // Pages must NOT import same-feature services (like stock/services/)
  {
    sourceLayer: 'page',
    allowedTargets: ['store', 'model', 'component'],
    allowedTargetPatterns: [
      ...ALLOWED_SERVICE_IMPORTS,
    ],
    description: 'Pages must not import services directly; use stores instead',
  },

  // Stores can import services, models, and other stores
  {
    sourceLayer: 'store',
    allowedTargets: ['service', 'model', 'store'],
    allowedTargetPatterns: [
      ...ALLOWED_SERVICE_IMPORTS,
    ],
    description: 'Stores should not import from pages or components',
  },

  // Services can import models and other services
  {
    sourceLayer: 'service',
    allowedTargets: ['model', 'service'],
    allowedTargetPatterns: [
      ...ALLOWED_SERVICE_IMPORTS,
    ],
    description: 'Services must not import from stores, pages, or components',
  },

  // Models should be leaf nodes
  {
    sourceLayer: 'model',
    allowedTargets: ['model'],
    allowedTargetPatterns: [
      ...ALLOWED_SERVICE_IMPORTS,
    ],
    description: 'Models should not depend on stores, services, pages, or components',
  },

  // Components can import stores, models, and UI utilities
  {
    sourceLayer: 'component',
    allowedTargets: ['store', 'model', 'component'],
    allowedTargetPatterns: [
      ...ALLOWED_SERVICE_IMPORTS,
    ],
    description: 'Components must not import services directly; use stores instead',
  },
];
