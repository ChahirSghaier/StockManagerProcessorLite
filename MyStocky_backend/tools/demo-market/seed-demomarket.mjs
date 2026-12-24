#!/usr/bin/env node

/**
 * DemoMarket Tunisia generator.
 *
 * All business rows are created through the running SMP Lite HTTP API. This tool
 * intentionally has no SQLite dependency and never writes business tables
 * directly. Run it only against a disposable, dedicated DEMO database.
 */

const BASE_URL = (option('--base-url') ?? 'http://127.0.0.1:8181').replace(/\/$/, '');
const EXECUTE = process.argv.includes('--execute');
const CONFIRM = option('--confirm-demo');
const ADMIN_USERNAME = 'demomarket.admin';
const AGENT_USERNAME = 'demomarket.agent';
const COMPANY_NAME = 'DemoMarket Tunisia';
const STORE_NAME = 'DemoMarket Tunisia';
const STORE_CODE = 'MAGASIN';
const MACHINE_ID = 'SMP-DEMOMARKET-TN-20261221';
const DATASET_VERSION = 'demomarket-tunisia-2026-11-21_2026-12-20-v1';
const ADMIN_PASSWORD = process.env.SMP_DEMO_ADMIN_PASSWORD ?? '';
const AGENT_PASSWORD = process.env.SMP_DEMO_AGENT_PASSWORD ?? '';
const VAT_RATE = '0.190';

function option(name) {
  const prefix = `${name}=`;
  const inline = process.argv.find((value) => value.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function fail(message) {
  console.error(`DEMO SEED REFUSED: ${message}`);
  process.exit(2);
}

const categorySpecs = [
  { name: 'Épicerie', icon: 'shopping_basket', color: '#d97706', base: 1.25, names: ['Semoule fine 1 kg', 'Pâtes courtes 500 g', 'Riz long 1 kg', 'Farine blanche 1 kg', 'Lentilles vertes 500 g', 'Couscous moyen 1 kg'] },
  { name: 'Boissons', icon: 'local_drink', color: '#0284c7', base: 0.75, names: ['Eau minérale 1,5 L', 'Eau gazeuse 1 L', 'Jus d’orange 1 L', 'Thé glacé citron 1 L', 'Boisson maltée 33 cl', 'Sirop de menthe 75 cl'] },
  { name: 'Produits laitiers', icon: 'icecream', color: '#7c3aed', base: 1.10, names: ['Lait demi-écrémé 1 L', 'Yaourt nature x4', 'Fromage fondu x8', 'Lben 1 L', 'Beurre doux 200 g', 'Crème fraîche 20 cl'] },
  { name: 'Conserves', icon: 'inventory_2', color: '#16a34a', base: 1.35, names: ['Tomates concassées 400 g', 'Thon à l’huile 160 g', 'Pois chiches 400 g', 'Maquereau tomate 125 g', 'Haricots blancs 400 g', 'Maïs doux 300 g'] },
  { name: 'Hygiène', icon: 'soap', color: '#db2777', base: 2.20, names: ['Savon doux 100 g', 'Shampooing quotidien 400 ml', 'Dentifrice menthe 75 ml', 'Gel douche 250 ml', 'Déodorant 150 ml', 'Mouchoirs papier x10'] },
  { name: 'Entretien', icon: 'cleaning_services', color: '#0f766e', base: 2.60, names: ['Liquide vaisselle 750 ml', 'Lessive poudre 1 kg', 'Nettoyant multi-usage 1 L', 'Eau de javel 2 L', 'Éponges ménagères x3', 'Sacs poubelle x20'] },
  { name: 'Boulangerie', icon: 'bakery_dining', color: '#b45309', base: 0.45, names: ['Biscottes nature 300 g', 'Biscuits secs 250 g', 'Pain de mie 500 g', 'Madeleines x10', 'Galettes sésame 200 g', 'Croûtons nature 150 g'] },
  { name: 'Papeterie', icon: 'edit_note', color: '#4f46e5', base: 1.40, names: ['Cahier 96 pages', 'Stylo bille bleu x3', 'Crayons graphite x6', 'Bloc-notes A5', 'Enveloppes blanches x10', 'Ruban adhésif 19 mm'] },
  { name: 'Accessoires', icon: 'devices', color: '#475569', base: 5.50, names: ['Câble USB-C 1 m', 'Adaptateur secteur 20 W', 'Écouteurs filaires', 'Lampe LED 9 W', 'Multiprise 3 prises', 'Pile alcaline AA x4'] },
  { name: 'Maison', icon: 'home', color: '#ea580c', base: 3.10, names: ['Boîte alimentaire 1 L', 'Verre transparent x6', 'Torchon coton', 'Pince à linge x20', 'Gobelets réutilisables x4', 'Brosse de nettoyage'] },
];

const supplierSpecs = [
  ['Fournitures du Cap Bon', 'DMT-SUP-01'], ['Distribution Carthage', 'DMT-SUP-02'],
  ['Comptoir du Sahel', 'DMT-SUP-03'], ['Services du Nord', 'DMT-SUP-04'],
  ['Marché Central Démo', 'DMT-SUP-05'], ['Logistique Jasmin', 'DMT-SUP-06'],
  ['Négoce Medina', 'DMT-SUP-07'], ['Approvisionnement Atlas', 'DMT-SUP-08'],
];

const extraStorageAreas = ['Réserve sèche', 'Zone boissons', 'Réserve hygiène'];

const products = categorySpecs.flatMap((category, categoryIndex) => category.names.map((name, itemIndex) => {
  const cost = category.base + itemIndex * 0.375;
  const multiplier = 1.31 + (itemIndex % 3) * 0.035;
  // The purchase price is stored HT and the agent-facing purchase TTC projection
  // is exact (no implicit rounding). With Tunisia's 19% rate, tenths of a TND
  // project to an exact thousandth, which respects the currency's scale of 3.
  const purchase = round1(cost);
  const sale = round3(purchase * multiplier);
  return {
    sku: `DMT-${String(categoryIndex + 1).padStart(2, '0')}-${String(itemIndex + 1).padStart(2, '0')}`,
    name,
    categoryName: category.name,
    unit: 'u',
    purchase,
    sale,
    opening: 26 + ((categoryIndex * 7 + itemIndex * 3) % 13),
  };
}));

function round3(value) { return Math.round((value + Number.EPSILON) * 1000) / 1000; }
function round1(value) { return Math.round((value + Number.EPSILON) * 10) / 10; }
function normalize(value) { return String(value ?? '').trim().toLocaleLowerCase('fr'); }
function unwrapPage(value) { return Array.isArray(value) ? value : (value?.content ?? []); }
function isoDay(offset) {
  const start = Date.UTC(2026, 10, 21);
  return new Date(start + offset * 86400000).toISOString().slice(0, 10);
}

async function request(method, path, body, token) {
  const headers = { Accept: 'application/json', 'X-Machine-Id': MACHINE_ID };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try { payload = JSON.parse(text); } catch { payload = text.slice(0, 2000); }
  }
  if (!response.ok) {
    const safeBody = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const redacted = safeBody.replaceAll(ADMIN_PASSWORD, '[redacted]').replaceAll(AGENT_PASSWORD, '[redacted]');
    throw new Error(`${method} ${path} -> HTTP ${response.status}: ${redacted.slice(0, 1200)}`);
  }
  return payload;
}

async function login(username, password) {
  const result = await request('POST', '/api/auth/login', { username, password });
  if (!result?.token) throw new Error(`Authentication did not return a token for ${username}.`);
  return result.token;
}

async function paged(path, token, pageSize = 100) {
  const items = [];
  for (let page = 0; page < 20; page++) {
    const separator = path.includes('?') ? '&' : '?';
    const result = await request('GET', `${path}${separator}page=${page}&pageSize=${pageSize}`, undefined, token);
    const content = unwrapPage(result);
    items.push(...content);
    if (!result?.hasNext || content.length === 0) break;
  }
  return items;
}

async function ensureBootstrap() {
  let status = await request('GET', '/api/setup/status');
  if (status.step !== 'PENDING') {
    const company = await request('GET', '/api/setup/company');
    if (company?.companyName !== COMPANY_NAME) {
      fail(`existing setup belongs to “${company?.companyName ?? 'unknown'}”; refusing to seed it as ${COMPANY_NAME}.`);
    }
  }
  if (status.completed) {
    const loginToken = await login(ADMIN_USERNAME, ADMIN_PASSWORD);
    const company = await request('GET', '/api/setup/company', undefined, loginToken);
    if (company?.companyName !== COMPANY_NAME) fail(`target already contains company “${company?.companyName ?? 'unknown'}”, expected “${COMPANY_NAME}”.`);
    return loginToken;
  }

  if (status.step === 'PENDING') {
    await request('POST', '/api/setup/company', {
      companyName: COMPANY_NAME,
      storeName: STORE_NAME,
      address: 'Adresse de démonstration, Tunis, Tunisie',
      country: 'TN',
      fiscalCountry: 'TN',
      currency: 'TND',
      language: 'fr',
      vatRate: 19,
    });
    status = await request('GET', '/api/setup/status');
  }
  if (status.step === 'COMPANY' && !status.adminExists) {
    await request('POST', '/api/setup/admin', {
      username: ADMIN_USERNAME,
      password: ADMIN_PASSWORD,
      fullName: 'DemoMarket Administrateur',
      email: 'admin@demomarket.invalid',
      preferredLanguage: 'fr',
    });
    status = await request('GET', '/api/setup/status');
  }
  if (!status.adminExists) fail(`bootstrap cannot continue safely from step ${status.step}.`);
  await request('POST', '/api/setup/quick-finalize', { machineId: MACHINE_ID });
  return login(ADMIN_USERNAME, ADMIN_PASSWORD);
}

async function ensureAgent(token) {
  const users = await paged('/api/admin/users', token, 100);
  const existing = users.find((user) => normalize(user.username) === normalize(AGENT_USERNAME));
  if (existing) {
    if (String(existing.role).toUpperCase() !== 'AGENT' || String(existing.status).toUpperCase() !== 'ACTIVE') {
      fail(`existing ${AGENT_USERNAME} has role/status ${existing.role}/${existing.status}; refusing to rewrite it.`);
    }
    return existing.id;
  }
  const created = await request('POST', '/api/admin/users', {
    username: AGENT_USERNAME,
    email: 'agent@demomarket.invalid',
    fullName: 'DemoMarket Agent',
    password: AGENT_PASSWORD,
    role: 'AGENT',
    status: 'ACTIVE',
    preferredLanguage: 'fr',
  }, token);
  return created.id;
}

async function ensureCategories(token) {
  const existing = await request('GET', '/api/categories/all', undefined, token);
  const byName = new Map(unwrapPage(existing).map((item) => [normalize(item.nom ?? item.name), item]));
  const result = new Map();
  for (const spec of categorySpecs) {
    let category = byName.get(normalize(spec.name));
    if (!category) {
      category = await request('POST', '/api/categories', {
        nom: spec.name,
        description: `Gamme synthétique DemoMarket — ${spec.name}.`,
        icon: spec.icon,
        couleur: spec.color,
      }, token);
    }
    result.set(spec.name, category.id);
  }
  return result;
}

function flattenTree(nodes) {
  return (nodes ?? []).flatMap((node) => [node, ...flattenTree(node.children ?? [])]);
}

async function ensureLocations(token) {
  const tree = await request('GET', '/api/admin/stock/locations/tree', undefined, token);
  const flat = flattenTree(tree);
  const store = flat.find((item) => item.code === STORE_CODE && item.kind === 'ROOT' && item.active);
  if (!store) throw new Error(`Expected active store ${STORE_CODE} was not found after setup.`);

  const defaultLocation = await request('GET', '/api/admin/stock/locations/default', undefined, token);
  if (!defaultLocation?.code) throw new Error('Backend did not resolve a default stock location.');
  const active = await request('GET', '/api/admin/stock/locations/active', undefined, token);
  const storageCodes = new Set(unwrapPage(active)
    .filter((item) => item.active && item.kind === 'STORAGE_AREA' && item.parentCode === STORE_CODE)
    .map((item) => item.code));
  if (!storageCodes.has(defaultLocation.code)) {
    throw new Error(`Resolved default ${defaultLocation.code} is not an active STORAGE_AREA below ${STORE_CODE}.`);
  }

  const knownLabels = new Set(flat.map((item) => normalize(item.label)));
  for (const label of extraStorageAreas) {
    if (knownLabels.has(normalize(label))) continue;
    const created = await request('POST', '/api/admin/stock/locations', {
      label,
      kind: 'STORAGE_AREA',
      parentCode: STORE_CODE,
    }, token);
    if (!created?.code || created.kind !== 'STORAGE_AREA' || created.parentCode !== STORE_CODE) {
      throw new Error(`Created location ${label} does not match the required store/storage hierarchy.`);
    }
    storageCodes.add(created.code);
  }
  if (storageCodes.size < 4) throw new Error(`Expected at least 4 active storage areas under ${STORE_CODE}; found ${storageCodes.size}.`);
  return { defaultCode: defaultLocation.code, storageCodes: [...storageCodes].sort() };
}

async function ensureProducts(token, categories, storageCodes) {
  const existing = await paged('/api/produits', token, 100);
  const bySku = new Map(existing.map((item) => [item.sku, item]));
  const result = new Map();
  for (const [index, spec] of products.entries()) {
    const locationCode = storageCodes[index % storageCodes.length];
    let product = bySku.get(spec.sku);
    if (!product) {
      product = await request('POST', '/api/produits', {
        sku: spec.sku,
        nom: spec.name,
        description: `Produit de démonstration synthétique DemoMarket Tunisia.`,
        categorieId: categories.get(spec.categoryName),
        prix: {
          prixAchat: spec.purchase.toFixed(3),
          prixVente: spec.sale.toFixed(3),
          devise: 'TND',
          tvaApplicable: true,
          tauxTva: VAT_RATE,
        },
        taxCode: 'TVA_19',
        stock: {
          [spec.unit]: {
            unite: spec.unit,
            quantiteDelta: spec.opening,
            quantiteMin: 4,
            quantiteMax: 100,
            localisation: locationCode,
          },
        },
        codeBarres: `DMT${String(products.indexOf(spec) + 1).padStart(8, '0')}`,
      }, token);
    }
    if (!product?.id) throw new Error(`Product ${spec.sku} was created/read without an id.`);
    result.set(spec.sku, { ...spec, id: product.id, locationCode });
  }
  return result;
}

async function ensureSuppliers(token) {
  const existing = await paged('/api/admin/procurement/suppliers?active=true', token, 100);
  const byCode = new Map(existing.map((supplier) => [supplier.code, supplier]));
  const result = [];
  for (const [name, code] of supplierSpecs) {
    let supplier = byCode.get(code);
    if (!supplier) {
      supplier = await request('POST', '/api/admin/procurement/suppliers', {
        name,
        code,
        matriculeFiscal: `DEMO-TN-${code.slice(-2)}`,
        contactEmail: `contact.${code.toLowerCase()}@demomarket.invalid`,
        phone: null,
      }, token);
    }
    result.push(supplier);
  }
  return result;
}

function plannedPurchaseOrders(productBySku, suppliers, storageCodes) {
  const productsByLocation = new Map(storageCodes.map((code) => [code, []]));
  for (const product of productBySku.values()) productsByLocation.get(product.locationCode)?.push(product);
  return Array.from({ length: 12 }, (_, index) => {
    const supplier = suppliers[index % suppliers.length];
    const locationCode = storageCodes[index % storageCodes.length];
    const locationProducts = productsByLocation.get(locationCode) ?? [];
    const lines = Array.from({ length: 5 }, (_, lineIndex) => {
      const skuIndex = (index * 4 + lineIndex * 2) % locationProducts.length;
      const spec = locationProducts[skuIndex];
      return { productId: spec.id, unit: spec.unit, quantity: 8 + ((index + lineIndex) % 5), unitPrice: spec.purchase.toFixed(3), discountType: null, discountValue: '0.000', vatApplicable: true, vatRate: VAT_RATE };
    });
    return { supplierId: supplier.id, locationCode, currency: 'TND', lines };
  });
}

function poSignature(order) {
  const lines = (order.lines ?? []).map((line) => `${line.productId}:${Number(line.orderedQuantity)}:${line.unit}`).sort();
  return `${order.supplierId}|${order.locationCode}|${lines.join('|')}`;
}

function plannedPoSignature(order) {
  const lines = order.lines.map((line) => `${line.productId}:${Number(line.quantity)}:${line.unit}`).sort();
  return `${order.supplierId}|${order.locationCode}|${lines.join('|')}`;
}

async function completePurchaseOrder(token, order) {
  if (order.status === 'DRAFT') {
    await request('POST', `/api/admin/procurement/purchase-orders/${order.id}/submit`, {}, token);
    order = await request('GET', `/api/admin/procurement/purchase-orders/${order.id}`, undefined, token);
  }
  if (order.status === 'PENDING') {
    await request('POST', `/api/admin/procurement/purchase-orders/${order.id}/approve`, {}, token);
    order = await request('GET', `/api/admin/procurement/purchase-orders/${order.id}`, undefined, token);
  }
  if (order.status === 'APPROVED' || order.status === 'RECEIVING') {
    for (let index = 0; index < (order.lines ?? []).length; index++) {
      const remaining = Number(order.lines[index].remainingQuantity ?? 0);
      if (remaining > 0) {
        const result = await request('POST', `/api/admin/procurement/receiving/${order.id}/receive-line`, { lineIndex: index, quantity: remaining }, token);
        if (!result?.success) throw new Error(`Receipt failed for purchase order ${order.id}, line ${index}.`);
      }
    }
  }
}

async function ensurePurchases(token, productBySku, suppliers, storageCodes) {
  const expected = plannedPurchaseOrders(productBySku, suppliers, storageCodes);
  const existing = await paged('/api/admin/procurement/purchase-orders', token, 100);
  const bySignature = new Map(existing.map((order) => [poSignature(order), order]));
  for (const plan of expected) {
    let order = bySignature.get(plannedPoSignature(plan));
    if (!order) {
      order = await request('POST', '/api/admin/procurement/purchase-orders', plan, token);
    }
    await completePurchaseOrder(token, order);
  }
}

function salePlan(dayIndex, saleIndex, productBySku) {
  const values = [...productBySku.values()];
  const first = values[(dayIndex * 7 + saleIndex * 13) % values.length];
  const second = values[(dayIndex * 7 + saleIndex * 13 + 19) % values.length];
  const lineSpecs = [first, second].map((product, lineIndex) => ({
    produitId: product.id,
    nomProduit: product.name,
    quantite: 1 + ((dayIndex + saleIndex + lineIndex) % 2),
    unite: product.unit,
    localisation: product.locationCode,
    prixUnitaire: product.sale.toFixed(3),
    // Catalog sale prices are Money v2 TTC amounts (PriceBasis.TTC).
    prixTtcSaisi: true,
    horsStock: false,
  }));
  const numeroFacture = `DMT-${isoDay(dayIndex).replaceAll('-', '')}-${String(saleIndex + 1).padStart(2, '0')}`;
  return { numeroFacture, dateEmission: isoDay(dayIndex), typeFacture: 'VENTE', creationEnAttente: true, lignes: lineSpecs };
}

async function ensureSales(token, productBySku) {
  const existing = await paged('/api/factures', token, 100);
  const byNumber = new Map(existing.map((invoice) => [invoice.numeroFacture, invoice]));
  let completed = 0;
  for (let dayIndex = 0; dayIndex < 30; dayIndex++) {
    for (let saleIndex = 0; saleIndex < 4; saleIndex++) {
      const plan = salePlan(dayIndex, saleIndex, productBySku);
      let invoice = byNumber.get(plan.numeroFacture);
      if (!invoice) {
        invoice = await request('POST', '/api/factures', plan, token);
      }
      const id = invoice.id;
      if (!id) throw new Error(`Invoice ${plan.numeroFacture} has no id.`);
      if (invoice.statut === 'EN_ATTENTE' || invoice.statut === 'BROUILLON') {
        invoice = await request('PATCH', `/api/factures/${id}/validation`, {}, token);
      }
      const remaining = Number(invoice.resteAPayer ?? invoice.montantTTC ?? 0);
      if (remaining > 0.0001) {
        invoice = await request('PATCH', `/api/factures/${id}/paiement`, {
          modePaiement: saleIndex % 4 === 0 ? 'CARTE_BANCAIRE' : 'ESPECES',
          montant: remaining.toFixed(3),
          reference: `DMT-${plan.numeroFacture}`,
          idempotencyKey: `DMT-PAY-${plan.numeroFacture}`,
        }, token);
      }
      const final = await request('GET', `/api/factures/${id}`, undefined, token);
      if (Math.abs(Number(final.resteAPayer ?? 0)) > 0.001) throw new Error(`Invoice ${plan.numeroFacture} is not fully paid.`);
      if (Number(final.totalPaid ?? final.montantPaye ?? 0) <= 0) throw new Error(`Invoice ${plan.numeroFacture} has no payment record.`);
      byNumber.set(plan.numeroFacture, final);
      completed++;
    }
  }
  return completed;
}

async function main() {
  const initialStatus = await request('GET', '/api/setup/status');
  const dryRun = !EXECUTE;
  console.log(`Target: ${COMPANY_NAME}`);
  console.log(`Service: ${BASE_URL}`);
  console.log(`Mode: ${dryRun ? 'DRY RUN (read-only)' : 'EXECUTE'}`);
  console.log(`Plan: 10 categories, 60 products, 8 suppliers, 4 storage areas, 12 purchase orders, opening stock per product, 120 dated sales, zero customers.`);
  console.log(`Initial setup: ${initialStatus.step}; completed=${initialStatus.completed}; adminExists=${initialStatus.adminExists}`);
  if (dryRun) return;
  if (CONFIRM !== 'DemoMarket Tunisia') fail('execution requires --confirm-demo="DemoMarket Tunisia".');
  if (!ADMIN_PASSWORD || !AGENT_PASSWORD) fail('set SMP_DEMO_ADMIN_PASSWORD and SMP_DEMO_AGENT_PASSWORD in the process environment.');
  if (ADMIN_PASSWORD.length < 12 || AGENT_PASSWORD.length < 12) fail('both temporary passwords must be at least 12 characters.');

  const adminToken = await ensureBootstrap();
  const agentId = await ensureAgent(adminToken);
  const customerPage = await paged('/api/customers', adminToken, 100);
  if (customerPage.length !== 0) fail(`database already has ${customerPage.length} customer(s); refusing to add demo history.`);
  const locations = await ensureLocations(adminToken);
  const categories = await ensureCategories(adminToken);
  const productBySku = await ensureProducts(adminToken, categories, locations.storageCodes);
  const suppliers = await ensureSuppliers(adminToken);
  await ensurePurchases(adminToken, productBySku, suppliers, locations.storageCodes);
  const invoiceCount = await ensureSales(adminToken, productBySku);

  console.log(JSON.stringify({
    dataset: DATASET_VERSION,
    company: COMPANY_NAME,
    adminUsername: ADMIN_USERNAME,
    agentUsername: AGENT_USERNAME,
    agentId,
    categories: categories.size,
    products: productBySku.size,
    suppliers: suppliers.length,
    storageAreas: locations.storageCodes.length,
    purchaseOrders: 12,
    sales: invoiceCount,
    customers: 0,
    period: { from: '2026-11-21', to: '2026-12-20' },
  }, null, 2));
}

main().catch((error) => {
  console.error(`DEMO SEED FAILED: ${error.message}`);
  process.exitCode = 1;
});
