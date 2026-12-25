import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const DIST_DIR = path.join(__dirname, 'MyStocky', 'dist', 'my-stocky', 'browser');

// Ensure the Angular bundle exists before serving.
if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.log('[server] Angular build not found — building MyStocky...');
  execSync('node build.mjs', { stdio: 'inherit', cwd: __dirname });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

// In-memory store replacing the Java/Spring Boot + SQLite backend in this Node.js runtime.
const nowIso = () => new Date().toISOString();
const daysAgoIso = (days) => new Date(Date.now() - days * 86400000).toISOString();

const state = {
  startedAt: Date.now(),
  company: {
    companyName: 'SMP Lite Demo Store',
    storeName: 'Magasin Principal',
    address: '12 Avenue Habib Bourguiba, Tunis',
    phone: '+216 71 000 000',
    email: 'contact@smplite.local',
    vatRate: 19,
    currency: 'TND',
    currencyDecimals: 3,
    country: 'TN',
    language: 'fr',
  },
  setup: {
    state: 'READY',
    setupRequired: false,
    adminExists: true,
    companySetupExists: true,
    completed: true,
    step: 'COMPLETED',
    country: 'TN',
    fiscalCountry: 'TN',
    currency: 'TND',
    defaultTaxRate: 0.19,
  },
  users: [
    {
      id: 'usr-admin-1',
      username: 'admin',
      email: 'admin@smplite.local',
      fullName: 'Administrateur Principal',
      role: 'ADMIN',
      status: 'ACTIVE',
      preferredLanguage: 'fr',
      gender: 'MALE',
      createdAt: daysAgoIso(90),
      lastLogin: nowIso(),
    },
    {
      id: 'usr-agent-1',
      username: 'agent',
      email: 'agent@smplite.local',
      fullName: 'Agent Caisse 1',
      role: 'AGENT',
      status: 'ACTIVE',
      preferredLanguage: 'fr',
      gender: 'FEMALE',
      createdAt: daysAgoIso(45),
      lastLogin: daysAgoIso(1),
    },
    {
      id: 'usr-agent-2',
      username: 'agent2',
      email: 'agent2@smplite.local',
      fullName: 'Agent Caisse 2',
      role: 'AGENT',
      status: 'ACTIVE',
      preferredLanguage: 'fr',
      gender: 'MALE',
      createdAt: daysAgoIso(32),
      lastLogin: daysAgoIso(2),
    },
  ],
  categories: [
    {
      id: 'cat-1',
      nom: 'Boissons',
      description: 'Eaux, sodas, jus et boissons chaudes',
      icon: 'droplet',
      nombreProduits: 2,
      valeurStockTotal: 1450.0,
      valeurCommercialeTotal: 2180.0,
      dateCreation: daysAgoIso(60),
      dateModification: daysAgoIso(2),
    },
    {
      id: 'cat-2',
      nom: 'Épicerie',
      description: 'Produits alimentaires de base',
      icon: 'package',
      nombreProduits: 2,
      valeurStockTotal: 1920.0,
      valeurCommercialeTotal: 2760.0,
      dateCreation: daysAgoIso(60),
      dateModification: daysAgoIso(5),
    },
    {
      id: 'cat-3',
      nom: 'Hygiène & Entretien',
      description: 'Produits ménagers et soins quotidiens',
      icon: 'sparkles',
      nombreProduits: 1,
      valeurStockTotal: 320.0,
      valeurCommercialeTotal: 495.0,
      dateCreation: daysAgoIso(30),
      dateModification: daysAgoIso(1),
    },
  ],
  locations: [
    {
      id: 'loc-store',
      code: 'MAGASIN_PRINCIPAL',
      label: 'Magasin Principal',
      description: 'Surface de vente principale',
      type: 'STORE',
      kind: 'ROOT',
      parentCode: null,
      active: true,
      configured: true,
      displayOrder: 1,
      productCount: 5,
      movementCount: 18,
      totalQuantity: 485,
      childrenCount: 2,
    },
    {
      id: 'loc-aisle-1',
      code: 'RAYON_BOISSONS',
      label: 'Rayon Boissons',
      description: 'Allée A — boissons et liquides',
      type: 'AISLE',
      kind: 'DEPARTMENT',
      parentCode: 'MAGASIN_PRINCIPAL',
      active: true,
      configured: true,
      displayOrder: 2,
      productCount: 2,
      movementCount: 9,
      totalQuantity: 290,
      childrenCount: 0,
    },
    {
      id: 'loc-aisle-2',
      code: 'RAYON_EPICERIE',
      label: 'Rayon Épicerie',
      description: 'Allée B — alimentation sèche',
      type: 'AISLE',
      kind: 'DEPARTMENT',
      parentCode: 'MAGASIN_PRINCIPAL',
      active: true,
      configured: true,
      displayOrder: 3,
      productCount: 3,
      movementCount: 9,
      totalQuantity: 195,
      childrenCount: 0,
    },
  ],
  products: [
    {
      id: 'prod-1',
      sku: 'BOI-001',
      nom: 'Eau Minérale 1.5L',
      description: 'Pack d’eau minérale naturelle 1.5L',
      categorie: 'Boissons',
      categorieId: 'cat-1',
      prixVente: 1.25,
      stockTotal: 210,
      valeurStock: 168.0,
      valeurCommerciale: 262.5,
      statut: 'EN_STOCK',
      actif: true,
      codeBarres: '6191234560011',
      images: [],
      conditioningSummary: ['1 carton = 6 pièces'],
      taxCode: 'TVA19',
      taxName: 'TVA 19%',
      unitHierarchy: {
        baseUnit: 'piece',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'carton', fromUnitLabel: 'Carton', toUnit: 'piece', toUnitLabel: 'Pièce', factor: 6, factorToBase: 6 }],
        availableUnits: ['piece', 'carton'],
        salesAllowedUnits: ['piece', 'carton'],
        defaultSaleUnit: 'piece',
        salePrices: { piece: 1.25, carton: 7.2 },
        purchasePrices: { piece: 0.8, carton: 4.5 },
        currencyCode: 'TND',
      },
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 210,
          statut: 'EN_STOCK',
          localisation: 'RAYON_BOISSONS',
          quantitesParLocalisation: { RAYON_BOISSONS: 210 },
        },
      },
      pricing: {
        prixAchat: 0.8,
        prixAchatHt: 0.672,
        prixVente: 1.05,
        prixVenteTaxe: 1.25,
        margePercentage: 36,
        tvaInclusePrixAchat: false,
        tvaApplicable: true,
        tauxTva: 19,
        taxCode: 'TVA19',
        taxName: 'TVA 19%',
        devise: 'TND',
        dateLastUpdate: daysAgoIso(2),
      },
    },
    {
      id: 'prod-2',
      sku: 'BOI-002',
      nom: 'Jus d’Orange Pur 1L',
      description: 'Brique 1L sans sucre ajouté',
      categorie: 'Boissons',
      categorieId: 'cat-1',
      prixVente: 3.9,
      stockTotal: 80,
      valeurStock: 216.0,
      valeurCommerciale: 312.0,
      statut: 'EN_STOCK',
      actif: true,
      codeBarres: '6191234560028',
      images: [],
      conditioningSummary: ['1 carton = 12 pièces'],
      taxCode: 'TVA19',
      taxName: 'TVA 19%',
      unitHierarchy: {
        baseUnit: 'piece',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'carton', fromUnitLabel: 'Carton', toUnit: 'piece', toUnitLabel: 'Pièce', factor: 12, factorToBase: 12 }],
        availableUnits: ['piece', 'carton'],
        salesAllowedUnits: ['piece', 'carton'],
        defaultSaleUnit: 'piece',
        salePrices: { piece: 3.9, carton: 44.5 },
        purchasePrices: { piece: 2.7, carton: 31.0 },
        currencyCode: 'TND',
      },
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 80,
          statut: 'EN_STOCK',
          localisation: 'RAYON_BOISSONS',
          quantitesParLocalisation: { RAYON_BOISSONS: 80 },
        },
      },
      pricing: {
        prixAchat: 2.7,
        prixAchatHt: 2.269,
        prixVente: 3.277,
        prixVenteTaxe: 3.9,
        margePercentage: 31,
        tvaInclusePrixAchat: false,
        tvaApplicable: true,
        tauxTva: 19,
        taxCode: 'TVA19',
        taxName: 'TVA 19%',
        devise: 'TND',
        dateLastUpdate: daysAgoIso(3),
      },
    },
    {
      id: 'prod-3',
      sku: 'EPI-001',
      nom: 'Huile d’Olive Vierge 1L',
      description: 'Huile d’olive extra vierge première pression',
      categorie: 'Épicerie',
      categorieId: 'cat-2',
      prixVente: 24.5,
      stockTotal: 55,
      valeurStock: 990.0,
      valeurCommerciale: 1347.5,
      statut: 'EN_STOCK',
      actif: true,
      codeBarres: '6191234560035',
      images: [],
      conditioningSummary: ['1 carton = 6 pièces'],
      taxCode: 'TVA7',
      taxName: 'TVA 7%',
      unitHierarchy: {
        baseUnit: 'piece',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'carton', fromUnitLabel: 'Carton', toUnit: 'piece', toUnitLabel: 'Pièce', factor: 6, factorToBase: 6 }],
        availableUnits: ['piece', 'carton'],
        salesAllowedUnits: ['piece', 'carton'],
        defaultSaleUnit: 'piece',
        salePrices: { piece: 24.5, carton: 142.0 },
        purchasePrices: { piece: 18.0, carton: 105.0 },
        currencyCode: 'TND',
      },
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 55,
          statut: 'EN_STOCK',
          localisation: 'RAYON_EPICERIE',
          quantitesParLocalisation: { RAYON_EPICERIE: 55 },
        },
      },
      pricing: {
        prixAchat: 18.0,
        prixAchatHt: 16.822,
        prixVente: 22.897,
        prixVenteTaxe: 24.5,
        margePercentage: 26,
        tvaInclusePrixAchat: false,
        tvaApplicable: true,
        tauxTva: 7,
        taxCode: 'TVA7',
        taxName: 'TVA 7%',
        devise: 'TND',
        dateLastUpdate: daysAgoIso(1),
      },
    },
    {
      id: 'prod-4',
      sku: 'EPI-002',
      nom: 'Café Moulu Premium 250g',
      description: 'Torréfaction artisanale',
      categorie: 'Épicerie',
      categorieId: 'cat-2',
      prixVente: 11.8,
      stockTotal: 8,
      valeurStock: 68.0,
      valeurCommerciale: 94.4,
      statut: 'STOCK_FAIBLE',
      actif: true,
      codeBarres: '6191234560042',
      images: [],
      conditioningSummary: ['1 paquet = 1 pièce'],
      taxCode: 'TVA19',
      taxName: 'TVA 19%',
      unitHierarchy: {
        baseUnit: 'piece',
        baseUnitLabel: 'Pièce',
        rules: [],
        availableUnits: ['piece'],
        salesAllowedUnits: ['piece'],
        defaultSaleUnit: 'piece',
        salePrices: { piece: 11.8 },
        purchasePrices: { piece: 8.5 },
        currencyCode: 'TND',
      },
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 8,
          statut: 'STOCK_FAIBLE',
          localisation: 'RAYON_EPICERIE',
          quantitesParLocalisation: { RAYON_EPICERIE: 8 },
        },
      },
      pricing: {
        prixAchat: 8.5,
        prixAchatHt: 7.143,
        prixVente: 9.916,
        prixVenteTaxe: 11.8,
        margePercentage: 28,
        tvaInclusePrixAchat: false,
        tvaApplicable: true,
        tauxTva: 19,
        taxCode: 'TVA19',
        taxName: 'TVA 19%',
        devise: 'TND',
        dateLastUpdate: daysAgoIso(4),
      },
    },
    {
      id: 'prod-5',
      sku: 'HYG-001',
      nom: 'Lessive Liquide 2L',
      description: 'Formule concentrée fraîcheur longue durée',
      categorie: 'Hygiène & Entretien',
      categorieId: 'cat-3',
      prixVente: 16.5,
      stockTotal: 0,
      valeurStock: 0.0,
      valeurCommerciale: 0.0,
      statut: 'RUPTURE',
      actif: true,
      codeBarres: '6191234560059',
      images: [],
      conditioningSummary: ['1 carton = 4 pièces'],
      taxCode: 'TVA19',
      taxName: 'TVA 19%',
      unitHierarchy: {
        baseUnit: 'piece',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'carton', fromUnitLabel: 'Carton', toUnit: 'piece', toUnitLabel: 'Pièce', factor: 4, factorToBase: 4 }],
        availableUnits: ['piece', 'carton'],
        salesAllowedUnits: ['piece', 'carton'],
        defaultSaleUnit: 'piece',
        salePrices: { piece: 16.5, carton: 62.0 },
        purchasePrices: { piece: 11.2, carton: 42.5 },
        currencyCode: 'TND',
      },
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 0,
          statut: 'RUPTURE',
          localisation: 'RAYON_EPICERIE',
          quantitesParLocalisation: {},
        },
      },
      pricing: {
        prixAchat: 11.2,
        prixAchatHt: 9.412,
        prixVente: 13.866,
        prixVenteTaxe: 16.5,
        margePercentage: 32,
        tvaInclusePrixAchat: false,
        tvaApplicable: true,
        tauxTva: 19,
        taxCode: 'TVA19',
        taxName: 'TVA 19%',
        devise: 'TND',
        dateLastUpdate: daysAgoIso(1),
      },
    },
  ],
  customers: [
    {
      id: 1,
      code: '1234567A',
      fullName: 'Café des Arts',
      email: 'contact@cafedesarts.tn',
      phone: '+216 71 222 333',
      segment: 'VIP',
      loyaltyLevel: 'LOYALTY_GOLD',
      active: true,
      createdAt: daysAgoIso(80),
      updatedAt: daysAgoIso(3),
    },
    {
      id: 2,
      code: '7654321B',
      fullName: 'Épicerie Moderne',
      email: 'achats@epiceriemoderne.tn',
      phone: '+216 71 444 555',
      segment: 'REGULAR',
      loyaltyLevel: 'LOYALTY_SILVER',
      active: true,
      createdAt: daysAgoIso(50),
      updatedAt: daysAgoIso(1),
    },
    {
      id: 3,
      code: '9988776C',
      fullName: 'Bistro du Port',
      email: 'compta@bistroport.tn',
      phone: '+216 72 555 888',
      segment: 'WHOLESALE',
      loyaltyLevel: '',
      active: false,
      createdAt: daysAgoIso(120),
      updatedAt: daysAgoIso(30),
    },
  ],
  suppliers: [
    {
      id: 'sup-1',
      name: 'DistriMed Tunisie',
      code: 'SUP-001',
      matriculeFiscal: '1122334D',
      contactEmail: 'commandes@distrimed.tn',
      phone: '+216 71 800 900',
      active: true,
    },
    {
      id: 'sup-2',
      name: 'AgroPack Nord',
      code: 'SUP-002',
      matriculeFiscal: '4455667E',
      contactEmail: 'sales@agropack.tn',
      phone: '+216 72 300 400',
      active: true,
    },
  ],
  purchaseOrders: [
    {
      id: 'PO-2026-001',
      supplierId: 'sup-1',
      supplierName: 'DistriMed Tunisie',
      supplierCode: 'SUP-001',
      supplierInvoiceRef: 'FF-DM-2026-084',
      totalTTC: 316.0,
      locationCode: 'RAYON_BOISSONS',
      currency: 'TND',
      status: 'CLOSED',
      lines: [
        {
          productId: 'prod-1',
          productName: 'Eau Minérale 1.5L',
          productSku: 'BOI-001',
          unit: 'piece',
          baseUnit: 'piece',
          factorToBase: 1,
          orderedQuantity: 120,
          receivedQuantity: 120,
          unitPriceHT: 0.672,
          grossHT: 80.64,
          discountType: null,
          discountValue: null,
          discountAmount: 0,
          netHT: 80.64,
          vatApplicable: true,
          vatRate: 19,
          vatAmount: 15.32,
          totalTTC: 95.96,
          status: 'COMPLETE',
          remainingQuantity: 0,
          receivable: false,
        },
        {
          productId: 'prod-4',
          productName: 'Café Moulu Premium 250g',
          productSku: 'EPI-002',
          unit: 'piece',
          baseUnit: 'piece',
          factorToBase: 1,
          orderedQuantity: 20,
          receivedQuantity: 20,
          unitPriceHT: 7.143,
          grossHT: 142.86,
          discountType: null,
          discountValue: null,
          discountAmount: 0,
          netHT: 142.86,
          vatApplicable: true,
          vatRate: 19,
          vatAmount: 27.14,
          totalTTC: 170.0,
          status: 'COMPLETE',
          remainingQuantity: 0,
          receivable: false,
        },
      ],
      receiptHistory: [],
      createdAt: daysAgoIso(12),
      approvedAt: daysAgoIso(11),
      closedAt: daysAgoIso(9),
      createdBy: 'Administrateur Principal',
    },
    {
      id: 'PO-2026-002',
      supplierId: 'sup-1',
      supplierName: 'DistriMed Tunisie',
      supplierCode: 'SUP-001',
      supplierInvoiceRef: '',
      totalTTC: 294.0,
      locationCode: 'RAYON_EPICERIE',
      currency: 'TND',
      status: 'APPROVED',
      lines: [
        {
          productId: 'prod-3',
          productName: 'Huile d’Olive Vierge 1L',
          productSku: 'EPI-001',
          unit: 'piece',
          baseUnit: 'piece',
          factorToBase: 1,
          orderedQuantity: 15,
          receivedQuantity: 0,
          unitPriceHT: 16.822,
          grossHT: 252.33,
          discountType: null,
          discountValue: null,
          discountAmount: 0,
          netHT: 252.33,
          vatApplicable: true,
          vatRate: 7,
          vatAmount: 17.66,
          totalTTC: 269.99,
          status: 'PENDING',
          remainingQuantity: 15,
          receivable: true,
        },
      ],
      receiptHistory: [],
      createdAt: daysAgoIso(2),
      approvedAt: daysAgoIso(1),
      closedAt: null,
      createdBy: 'Administrateur Principal',
    },
  ],
  inbox: [
    {
      intentId: 'int-1001',
      kind: 'PURCHASE_ORDER_APPROVED',
      correlationId: 'PO-2026-002',
      source: 'PROCUREMENT',
      userId: 'usr-admin-1',
      success: true,
      emittedAt: daysAgoIso(1),
      completedAt: daysAgoIso(1),
      movementCount: 0,
      edgeCount: 1,
      hasCausalClosure: true,
      hasMovements: false,
      chainBroken: false,
    },
    {
      intentId: 'int-1002',
      kind: 'INVOICE_CREATED',
      correlationId: 'FAC-2026-0002',
      source: 'SALES',
      userId: 'usr-agent-1',
      success: true,
      emittedAt: daysAgoIso(1),
      completedAt: daysAgoIso(1),
      movementCount: 1,
      edgeCount: 2,
      hasCausalClosure: true,
      hasMovements: true,
      chainBroken: false,
    },
  ],
  invoices: [
    {
      id: 'inv-1',
      numeroFacture: 'FAC-2026-0001',
      type: 'VENTE',
      nature: 'STANDARD',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      dateCreation: daysAgoIso(3),
      dateEmission: daysAgoIso(3),
      montantHT: 205.88,
      montantTVA: 39.12,
      montantTTC: 245.0,
      remiseGlobale: 0,
      netAEncaisser: 245.0,
      montantPaye: 245.0,
      resteAPayer: 0,
      tvaApplicable: true,
      stockImpacting: true,
      hasDocument: true,
      acheteur: { id: 1, nom: 'Café des Arts' },
      agentId: 'usr-admin-1',
      agentName: 'Administrateur Principal',
      origin: 'OUT_OF_SESSION',
      lignes: [
        {
          id: 'l-1',
          produitId: 'prod-3',
          sku: 'EPI-001',
          nomProduit: 'Huile d’Olive Vierge 1L',
          quantite: 10,
          unite: 'piece',
          prixUnitaire: 24.5,
          totalTTC: 245.0,
        },
      ],
      historiqueRetours: [],
      paiements: [{ id: 'pay-1', mode: 'CASH', montant: 245.0, date: daysAgoIso(3) }],
    },
    {
      id: 'inv-2',
      numeroFacture: 'FAC-2026-0002',
      type: 'VENTE',
      nature: 'STANDARD',
      statut: 'EN_ATTENTE',
      paymentStatus: 'PENDING',
      dateCreation: daysAgoIso(1),
      dateEmission: daysAgoIso(1),
      montantHT: 99.16,
      montantTVA: 18.84,
      montantTTC: 118.0,
      remiseGlobale: 0,
      netAEncaisser: 118.0,
      montantPaye: 0,
      resteAPayer: 118.0,
      tvaApplicable: true,
      stockImpacting: true,
      hasDocument: true,
      acheteur: { id: 2, nom: 'Épicerie Moderne' },
      agentId: 'usr-agent-1',
      agentName: 'Agent Caisse 1',
      origin: 'SESSION',
      sessionId: 'sess-1',
      lignes: [
        {
          id: 'l-2',
          produitId: 'prod-4',
          sku: 'EPI-002',
          nomProduit: 'Café Moulu Premium 250g',
          quantite: 10,
          unite: 'piece',
          prixUnitaire: 11.8,
          totalTTC: 118.0,
        },
      ],
      historiqueRetours: [],
      paiements: [],
    },
    {
      id: 'inv-ach-1',
      numeroFacture: 'ACH-2026-0001',
      type: 'ACHAT',
      nature: 'STANDARD',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      dateCreation: daysAgoIso(9),
      dateEmission: daysAgoIso(9),
      montantHT: 223.5,
      montantTVA: 42.46,
      montantTTC: 265.96,
      remiseGlobale: 0,
      netAEncaisser: 265.96,
      montantPaye: 265.96,
      resteAPayer: 0,
      tvaApplicable: true,
      stockImpacting: true,
      hasDocument: true,
      supplierId: 'sup-1',
      fournisseur: 'DistriMed Tunisie',
      agentId: 'usr-admin-1',
      agentName: 'Administrateur Principal',
      origin: 'OUT_OF_SESSION',
      lignes: [
        {
          id: 'la-1',
          produitId: 'prod-1',
          sku: 'BOI-001',
          nomProduit: 'Eau Minérale 1.5L',
          quantite: 120,
          unite: 'piece',
          prixUnitaire: 0.8,
          totalTTC: 95.96,
        },
        {
          id: 'la-2',
          produitId: 'prod-4',
          sku: 'EPI-002',
          nomProduit: 'Café Moulu Premium 250g',
          quantite: 20,
          unite: 'piece',
          prixUnitaire: 8.5,
          totalTTC: 170.0,
        },
      ],
      historiqueRetours: [],
      paiements: [{ id: 'pay-a1', mode: 'BANK_TRANSFER', montant: 265.96, date: daysAgoIso(9) }],
    },
  ],
  movements: [
    {
      id: 'mov-1',
      produitId: 'prod-1',
      productName: 'Eau Minérale 1.5L',
      sku: 'BOI-001',
      unite: 'piece',
      quantite: 120,
      type: 'ENTREE',
      localisationDestination: 'RAYON_BOISSONS',
      origin: 'PURCHASE',
      referenceNumber: 'REC-2026-001',
      performedBy: 'Administrateur Principal',
      previousBalance: 90,
      newBalance: 210,
      createdAt: daysAgoIso(2),
    },
    {
      id: 'mov-2',
      produitId: 'prod-3',
      productName: 'Huile d’Olive Vierge 1L',
      sku: 'EPI-001',
      unite: 'piece',
      quantite: 10,
      type: 'SORTIE',
      localisationSource: 'RAYON_EPICERIE',
      origin: 'SALE',
      referenceNumber: 'FAC-2026-0001',
      performedBy: 'Administrateur Principal',
      previousBalance: 65,
      newBalance: 55,
      createdAt: daysAgoIso(3),
    },
  ],
  audits: [
    {
      id: 'aud-1',
      action: 'LOGIN',
      category: 'SECURITY',
      entity: 'AUTH',
      entityType: 'AUTH',
      entityId: 'usr-admin-1',
      reference: 'admin',
      userId: 'usr-admin-1',
      user: 'Administrateur Principal',
      username: 'admin',
      role: 'ADMIN',
      userRole: 'ADMIN',
      result: 'SUCCESS',
      status: 'SUCCESS',
      details: 'Connexion administrateur réussie depuis le poste principal.',
      description: 'Connexion administrateur réussie',
      changes: null,
      partial: false,
      source: 'auth_service',
      timestamp: nowIso(),
    },
    {
      id: 'aud-2',
      action: 'INVOICE_CREATED',
      category: 'BUSINESS',
      entity: 'FACTURE',
      entityType: 'FACTURE',
      entityId: 'inv-2',
      reference: 'FAC-2026-0002',
      userId: 'usr-agent-1',
      user: 'Agent Caisse 1',
      username: 'agent',
      role: 'AGENT',
      userRole: 'AGENT',
      result: 'SUCCESS',
      status: 'SUCCESS',
      details: 'Création de la facture vente FAC-2026-0002 rattachée à la session sess-1.',
      description: 'Création de la facture FAC-2026-0002',
      changes: [
        { field: 'statut', before: null, after: 'EN_ATTENTE' },
        { field: 'montantTTC', before: null, after: '118.000 TND' },
      ],
      partial: false,
      source: 'invoice_service',
      timestamp: daysAgoIso(1),
    },
    {
      id: 'aud-3',
      action: 'ACCESS_DENIED',
      category: 'SECURITY',
      entity: 'ROUTE',
      entityType: 'ROUTE',
      entityId: '/api/audits',
      reference: 'GET /api/audits',
      userId: 'usr-agent-1',
      user: 'Agent Caisse 1',
      username: 'agent',
      role: 'AGENT',
      userRole: 'AGENT',
      result: 'DENIED',
      status: 'DENIED',
      details: 'Tentative de consultation du journal d’audit réservée au rôle ADMIN.',
      description: 'Accès refusé au journal d’audit (AGENT)',
      changes: null,
      partial: false,
      source: 'rbac_guard',
      timestamp: daysAgoIso(1),
    },
    {
      id: 'aud-4',
      action: 'SESSION_CLOSED',
      category: 'BUSINESS',
      entity: 'SESSION',
      entityType: 'SESSION',
      entityId: 'sess-2',
      reference: 'sess-2',
      userId: 'usr-agent-2',
      user: 'Agent Caisse 2',
      username: 'agent2',
      role: 'AGENT',
      userRole: 'AGENT',
      result: 'SUCCESS',
      status: 'SUCCESS',
      details: 'Clôture automatique en fin de plage avec écart de caisse négatif (-15.000 TND).',
      description: 'Clôture automatique sess-2 (écart −15.000 TND)',
      changes: [
        { field: 'status', before: 'OPEN', after: 'CLOSED' },
        { field: 'declaredCash', before: null, after: '185.000 TND' },
        { field: 'cashDifference', before: null, after: '-15.000 TND' },
      ],
      partial: false,
      source: 'session_scheduler',
      timestamp: daysAgoIso(1),
    },
    {
      id: 'aud-5',
      action: 'STOCK_ADJUSTED',
      category: 'STOCK',
      entity: 'PRODUIT',
      entityType: 'PRODUIT',
      entityId: 'prod-1',
      reference: 'BOI-001',
      userId: 'usr-admin-1',
      user: 'Administrateur Principal',
      username: 'admin',
      role: 'ADMIN',
      userRole: 'ADMIN',
      result: 'SUCCESS',
      status: 'SUCCESS',
      details: 'Réajustement inventaire sur Eau Minérale 1.5L.',
      description: 'Ajustement stock BOI-001',
      changes: [
        { field: 'stockTotal', before: '65', after: '55' },
      ],
      partial: false,
      source: 'stock_service',
      timestamp: daysAgoIso(3),
    },
    {
      id: 'aud-6',
      action: 'PRODUCT_UPDATED',
      category: 'SYSTEM',
      entity: 'PRODUIT',
      entityType: 'PRODUIT',
      entityId: 'prod-legacy-1',
      reference: 'LEGACY-IMPORT',
      userId: 'usr-admin-1',
      user: 'Administrateur Principal',
      username: 'admin',
      role: 'ADMIN',
      userRole: 'ADMIN',
      result: 'SUCCESS',
      status: 'SUCCESS',
      details: 'Événement historique importé sans instantané avant/après (données source incomplètes).',
      description: 'Événement historique partiel (produit)',
      changes: null,
      partial: true,
      source: 'legacy_log',
      timestamp: daysAgoIso(12),
    },
  ],
  backups: [
    {
      id: 'bkp-1',
      label: 'Initial Demo Snapshot',
      createdAt: daysAgoIso(1),
      type: 'FULL_SNAPSHOT',
      sizeBytes: 245760,
      counts: { products: 5, categories: 3, customers: 2, suppliers: 2, invoices: 2 },
    },
  ],
  exchangeHistory: [],
  sessions: [
    {
      id: 'sess-1',
      agentId: 'usr-agent-1',
      agentName: 'Agent Caisse 1',
      sessionDate: nowIso().slice(0, 10),
      status: 'OPEN',
      presenceStatus: 'PRESENT',
      autoClosed: false,
      legacySnapshot: false,
      openedAt: daysAgoIso(0),
      closedAt: null,
      scheduledStart: daysAgoIso(0),
      scheduledEnd: null,
      expectedOpenAt: daysAgoIso(0),
      expectedCloseAt: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
      openingCash: 200,
      currentCash: 200,
      declaredCash: null,
      cashDifference: 0,
      cashStatus: 'UNVERIFIED',
      salesInvoiceCount: 1,
      paymentCount: 0,
      returnCount: 0,
      stockTransferCount: 0,
      totalSalesAmount: 118,
      totalRevenue: 0,
      remainingToCollect: 118,
      durationMinutes: 145,
      notes: 'Vacation matin — caisse principale',
    },
    {
      id: 'sess-2',
      agentId: 'usr-agent-2',
      agentName: 'Agent Caisse 2',
      sessionDate: daysAgoIso(1).slice(0, 10),
      status: 'CLOSED',
      presenceStatus: 'PRESENT',
      autoClosed: true,
      legacySnapshot: false,
      openedAt: daysAgoIso(1),
      closedAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
      scheduledStart: daysAgoIso(1),
      scheduledEnd: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
      expectedOpenAt: daysAgoIso(1),
      expectedCloseAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
      openingCash: 100,
      currentCash: 200,
      declaredCash: 185,
      actualCash: 185,
      cashDifference: -15,
      cashStatus: 'SHORTAGE',
      closeNote: 'Clôture automatique — écart de caisse à contrôler par administrateur.',
      salesInvoiceCount: 0,
      paymentCount: 0,
      returnCount: 0,
      stockTransferCount: 1,
      totalSalesAmount: 0,
      totalRevenue: 0,
      remainingToCollect: 0,
      durationMinutes: 360,
      notes: 'Vacation après-midi — caisse secondaire',
    },
    {
      id: 'sess-3',
      agentId: 'usr-agent-1',
      agentName: 'Agent Caisse 1',
      sessionDate: new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10),
      status: 'SCHEDULED',
      presenceStatus: 'ABSENT',
      autoClosed: false,
      legacySnapshot: false,
      openedAt: null,
      closedAt: null,
      scheduledStart: new Date(Date.now() + 86400 * 1000).toISOString(),
      scheduledEnd: new Date(Date.now() + 86400 * 1000 + 8 * 3600 * 1000).toISOString(),
      openingCash: 0,
      currentCash: 0,
      cashStatus: 'UNVERIFIED',
      salesInvoiceCount: 0,
      paymentCount: 0,
      returnCount: 0,
      stockTransferCount: 0,
      totalSalesAmount: 0,
      totalRevenue: 0,
      remainingToCollect: 0,
      notes: 'Planning demain matin',
    },
    {
      id: 'sess-4',
      agentId: 'usr-agent-2',
      agentName: 'Agent Caisse 2',
      sessionDate: daysAgoIso(4).slice(0, 10),
      status: 'CLOSED',
      presenceStatus: 'ABSENT',
      autoClosed: false,
      legacySnapshot: true,
      openedAt: daysAgoIso(4),
      closedAt: daysAgoIso(4),
      openingCash: null,
      currentCash: null,
      cashStatus: 'UNVERIFIED',
      salesInvoiceCount: null,
      paymentCount: null,
      returnCount: 0,
      stockTransferCount: 0,
      totalSalesAmount: null,
      totalRevenue: null,
      remainingToCollect: null,
      closeNote: 'Archive historique partielle importée sans détail des ventes liées.',
    },
  ],
};

function paginate(items, page = 0, pageSize = 20) {
  const safePage = Math.max(0, Number(page) || 0);
  const safeSize = Math.max(1, Number(pageSize) || 20);
  const totalElements = items.length;
  const totalPages = Math.max(1, Math.ceil(totalElements / safeSize));
  const start = safePage * safeSize;
  const content = items.slice(start, start + safeSize);
  return {
    content,
    page: safePage,
    pageSize: safeSize,
    number: safePage,
    size: safeSize,
    totalElements,
    totalPages,
    hasNext: safePage + 1 < totalPages,
    hasPrevious: safePage > 0,
    first: safePage === 0,
    last: safePage + 1 >= totalPages,
    empty: content.length === 0,
  };
}

function buildLocationTree() {
  const map = new Map(
    state.locations.map((loc) => [
      loc.code,
      {
        id: loc.id,
        code: loc.code,
        label: loc.label,
        type: loc.type,
        kind: loc.kind,
        active: loc.active,
        displayOrder: loc.displayOrder,
        children: [],
      },
    ]),
  );
  const roots = [];
  for (const loc of state.locations) {
    const node = map.get(loc.code);
    if (loc.parentCode && map.has(loc.parentCode)) {
      map.get(loc.parentCode).children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

function resolveAuth(req) {
  const header = String(req.headers['authorization'] || '');
  if (!header) {
    return { authenticated: false, invalidToken: false, user: null, role: null };
  }
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { authenticated: false, invalidToken: true, user: null, role: null };
  }
  const token = match[1].trim();
  const tokenMatch = token.match(/^mock-jwt-(.+)-\d+$/);
  if (!tokenMatch) {
    return { authenticated: false, invalidToken: true, user: null, role: null };
  }
  const userId = tokenMatch[1];
  const user = state.users.find((u) => u.id === userId);
  if (!user) {
    return { authenticated: false, invalidToken: true, user: null, role: null };
  }
  return { authenticated: true, invalidToken: false, user, role: user.role };
}

function buildSessionsSummary(list) {
  return {
    total: list.length,
    open: list.filter((s) => s.status === 'OPEN').length,
    scheduled: list.filter((s) => s.status === 'SCHEDULED').length,
    closed: list.filter((s) => s.status === 'CLOSED').length,
    cancelled: list.filter((s) => s.status === 'CANCELLED').length,
    present: list.filter((s) => String(s.presenceStatus || '').toUpperCase() === 'PRESENT').length,
    absent: list.filter((s) => String(s.presenceStatus || '').toUpperCase() === 'ABSENT').length,
    suspended: list.filter((s) => String(s.presenceStatus || '').toUpperCase() === 'SUSPENDED').length,
    autoClosed: list.filter((s) => !!s.autoClosed).length,
    totalInvoices: list.reduce((sum, s) => sum + Number(s.salesInvoiceCount || 0), 0),
    totalPayments: list.reduce((sum, s) => sum + Number(s.paymentCount || 0), 0),
    totalReturns: list.reduce((sum, s) => sum + Number(s.returnCount || 0), 0),
    totalRevenue: Number(list.reduce((sum, s) => sum + Number(s.totalRevenue || 0), 0).toFixed(3)),
  };
}

function buildDashboard(auth) {
  const isAgent = auth?.role === 'AGENT' && auth?.user;
  const totalStockValue = state.products.reduce((sum, p) => sum + Number(p.valeurStock || 0), 0);
  const relevantInvoices = isAgent
    ? state.invoices.filter((i) => i.agentId === auth.user.id)
    : state.invoices;
  const relevantSessions = isAgent
    ? state.sessions.filter((s) => s.agentId === auth.user.id)
    : state.sessions;
  const relevantAudits = isAgent
    ? state.audits.filter((a) => a.userId === auth.user.id && a.result !== 'DENIED')
    : state.audits;
  const monthlySalesRevenue = relevantInvoices
    .filter((i) => i.type === 'VENTE')
    .reduce((sum, i) => sum + Number(i.montantTTC || 0), 0);
  const monthlyPurchases = isAgent
    ? 0
    : relevantInvoices
        .filter((i) => i.type === 'ACHAT')
        .reduce((sum, i) => sum + Number(i.montantTTC || 0), 0);
  const pendingInvoices = relevantInvoices.filter((i) => i.paymentStatus === 'PENDING').length;
  return {
    scope: isAgent ? 'PERSONAL' : 'GLOBAL',
    period: 'MONTH',
    periodFrom: daysAgoIso(30),
    periodTo: nowIso(),
    statistics: {
      totalProducts: state.products.length,
      totalStockValue: Number(totalStockValue.toFixed(3)),
      pendingInvoices,
      monthlyRevenue: Number(monthlySalesRevenue.toFixed(3)),
      salesInvoicesCount: relevantInvoices.filter((i) => i.type === 'VENTE').length,
      monthlySalesRevenue: Number(monthlySalesRevenue.toFixed(3)),
      monthlyGrossProfit: Number((monthlySalesRevenue * 0.31).toFixed(3)),
      monthlyNetCashFlow: Number((monthlySalesRevenue * 0.68).toFixed(3)),
      purchaseInvoicesCount: isAgent ? 0 : relevantInvoices.filter((i) => i.type === 'ACHAT').length,
      monthlyPurchases: Number(monthlyPurchases.toFixed(3)),
    },
    financial: {
      collectedAmount: Number(relevantInvoices.reduce((s, i) => s + Number(i.montantPaye || 0), 0).toFixed(3)),
      remainingToCollect: Number(relevantInvoices.reduce((s, i) => s + Number(i.resteAPayer || 0), 0).toFixed(3)),
      returnsCount: 0,
      returnsAmount: 0,
    },
    sessionsSummary: buildSessionsSummary(relevantSessions),
    recentActivities: relevantAudits.slice(0, 8).map((a) => ({
      id: a.id,
      type: a.action,
      description: a.description || a.details,
      timestamp: a.timestamp,
      user: a.user || a.username,
      status: a.result || 'OK',
      route: isAgent ? '/app/activity' : '/app/audit',
    })),
    metrics: {
      productsChangePercent: 12,
      stockChangePercent: 5,
      invoicesChangePercent: 8,
      revenueChangePercent: 14,
      salesInvoicesChangePercent: 8,
      grossProfitChangePercent: 11,
      purchaseInvoicesChangePercent: 0,
    },
    kpiIndicatifs: {
      grossMarginRatePercent: 31,
      marginValuatedCount: state.products.length,
      marginTotalCount: state.products.length,
      marginDataPartial: false,
      paymentRatePercent: 67.5,
      averageTicketTtc: 181.5,
      estimatedRevenueNextMonth: Number((monthlySalesRevenue * 1.12).toFixed(3)),
      estimatedProfitNextMonth: Number((monthlySalesRevenue * 0.35).toFixed(3)),
      stockCoverageDays: 42,
    },
  };
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        req.destroy();
        resolve({});
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function toAsciiPdfText(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function formatReceiptLines(inv, company, notes) {
  const cur = company?.currency || 'TND';
  const fmt = (v) => `${Number(v ?? 0).toFixed(company?.currencyDecimals ?? 3)} ${cur}`;
  const partner = inv.acheteur?.nom || inv.fournisseur || 'Client comptoir';
  const dateStr = (inv.dateEmission || inv.dateCreation || nowIso()).slice(0, 10);
  const lines = [
    company?.companyName || 'SMP Lite',
    company?.storeName || '',
    company?.address || '',
    company?.phone ? `Tel: ${company.phone}` : '',
    '----------------------------------------',
    `FACTURE / RECU : ${inv.numeroFacture || inv.id}`,
    `Date           : ${dateStr}`,
    `Client         : ${partner}`,
    `Statut         : ${inv.statut || inv.paymentStatus || '-'}`,
    '----------------------------------------',
  ].filter(Boolean);

  for (const l of inv.lignes || []) {
    const label = String(l.nomProduit || l.designation || l.produitId || 'Article').slice(0, 28);
    const qty = Number(l.quantite ?? 0);
    const unit = l.unite ? ` ${l.unite}` : '';
    lines.push(`${label}`);
    lines.push(`  ${qty}${unit} x ${fmt(l.prixUnitaire)} = ${fmt(l.totalTTC)}`);
  }

  lines.push('----------------------------------------');
  lines.push(`Total HT       : ${fmt(inv.montantHT)}`);
  lines.push(`Total TVA      : ${fmt(inv.montantTVA)}`);
  if (Number(inv.remiseGlobale ?? 0) > 0) {
    lines.push(`Remise globale : -${fmt(inv.remiseGlobale)}`);
  }
  lines.push(`TOTAL TTC      : ${fmt(inv.netAEncaisser ?? inv.montantTTC)}`);
  lines.push(`Paye           : ${fmt(inv.montantPaye)}`);
  lines.push(`Reste a payer  : ${fmt(inv.resteAPayer)}`);
  if (notes) {
    lines.push('----------------------------------------');
    lines.push(String(notes).slice(0, 60));
  }
  lines.push('----------------------------------------');
  lines.push('Merci de votre confiance.');
  return lines;
}

function buildMinimalPdf(lines, opts = {}) {
  const widthPt = opts.widthPt || 595;
  const heightPt = opts.heightPt || 842;
  const fontSize = opts.fontSize || 11;
  const lineStep = opts.lineStep || 16;
  const marginX = opts.marginX || 48;
  const startY = heightPt - (opts.marginTop || 56);

  const ops = ['BT', `/F1 ${fontSize} Tf`, `${marginX} ${startY} Td`, `${lineStep} TL`];
  lines.forEach((line, idx) => {
    const safe = toAsciiPdfText(line);
    if (idx === 0) {
      ops.push(`(${safe}) Tj`);
    } else {
      ops.push(`T* (${safe}) Tj`);
    }
  });
  ops.push('ET');
  const stream = ops.join('\n');
  const streamBytes = Buffer.byteLength(stream, 'latin1');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    `5 0 obj\n<< /Length ${streamBytes} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'latin1'));
    body += obj;
  }
  const xrefStart = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length + 1}\n`;
  body += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

function handleApi(req, res, parsedUrl) {
  const method = req.method || 'GET';
  const pathname = parsedUrl.pathname.replace(/^\/api/, '') || '/';
  const query = parsedUrl.searchParams;
  const auth = resolveAuth(req);

  const isPublic = pathname.startsWith('/setup') || pathname === '/auth/login' || pathname === '/system/health';
  if (!isPublic && auth.invalidToken) {
    return sendJson(res, 401, { error: 'Unauthorized', message: 'Jeton d’authentification invalide.' });
  }

  // --- Setup ---
  if (pathname === '/setup/status' && method === 'GET') {
    return sendJson(res, 200, state.setup);
  }
  if ((pathname === '/setup/company' || pathname === '/admin/company') && method === 'GET') {
    return sendJson(res, 200, state.company);
  }
  if (pathname === '/setup/company' && method === 'POST') {
    return readJsonBody(req).then((body) => {
      Object.assign(state.company, body);
      state.setup.companySetupExists = true;
      return sendJson(res, 200, state.setup);
    });
  }
  if (pathname === '/admin/company' && method === 'PUT') {
    return readJsonBody(req).then((body) => {
      Object.assign(state.company, body);
      return sendJson(res, 200, state.company);
    });
  }
  if (pathname === '/setup/admin' && method === 'POST') {
    state.setup.adminExists = true;
    return sendJson(res, 200, state.setup);
  }
  if (pathname === '/setup/location' && method === 'POST') {
    return sendJson(res, 200, state.setup);
  }
  if (pathname === '/setup/finalize' && method === 'POST') {
    state.setup.completed = true;
    state.setup.setupRequired = false;
    state.setup.state = 'READY';
    return sendJson(res, 200, state.setup);
  }

  // --- Auth ---
  if (pathname === '/auth/login' && method === 'POST') {
    return readJsonBody(req).then((body) => {
      const username = String(body.username || 'admin').trim().toLowerCase();
      const matched = state.users.find((u) => u.username.toLowerCase() === username) || state.users[0];
      const user = {
        id: matched.id,
        fullName: matched.fullName,
        role: matched.role,
        preferredLanguage: matched.preferredLanguage || 'fr',
        gender: matched.gender || 'MALE',
      };
      return sendJson(res, 200, {
        token: `mock-jwt-${user.id}-${Date.now()}`,
        user,
      });
    });
  }
  if (pathname === '/auth/validate' && method === 'POST') {
    if (!auth.authenticated) {
      return sendJson(res, 401, { valid: false, message: 'Token invalide ou manquant.' });
    }
    return sendJson(res, 200, { valid: true, username: auth.user.username, role: auth.role });
  }

  // --- System health ---
  if (pathname === '/system/health' && method === 'GET') {
    const mem = process.memoryUsage();
    return sendJson(res, 200, {
      status: 'UP',
      uptimeSeconds: Math.floor((Date.now() - state.startedAt) / 1000),
      dbStatus: 'IN_MEMORY_DEMO',
      memory: {
        heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        heapMaxMb: Math.round(mem.heapTotal / 1024 / 1024),
        heapPercent: Math.min(99, Math.round((mem.heapUsed / Math.max(1, mem.heapTotal)) * 100)),
        nonHeapUsedMb: Math.round(mem.rss / 1024 / 1024),
      },
      disk: { freeGb: 10, totalGb: 20, usedPercent: 50 },
      activeThreads: 1,
      warnings: ['Running with in-memory demo backend (Java/SQLite backend is not executed in Node.js preview).'],
      jvmVersion: `Node.js ${process.version}`,
      osInfo: `${process.platform} ${process.arch}`,
    });
  }

  // --- Workspace summary ---
  if (pathname === '/workspace/summary' && method === 'GET') {
    const dashboard = buildDashboard(auth);
    const isAgent = auth.role === 'AGENT' && auth.user;
    const scopedSessions = isAgent
      ? state.sessions.filter((s) => s.agentId === auth.user.id)
      : state.sessions;
    return sendJson(res, 200, {
      stats: {
        monthlyRevenue: dashboard.statistics.monthlySalesRevenue,
        salesInvoicesCount: dashboard.statistics.salesInvoicesCount,
        auditEvents: isAgent ? 0 : state.audits.length,
      },
      enterprise: {
        customersCount: state.customers.length,
        suppliersCount: state.suppliers.length,
        pendingInvoices: dashboard.statistics.pendingInvoices,
        totalInvoices: isAgent
          ? state.invoices.filter((i) => i.agentId === auth.user.id).length
          : state.invoices.length,
      },
      stock: {
        productsCount: state.products.length,
        categoriesCount: state.categories.length,
        locationsCount: state.locations.length,
        alertsCount: state.products.filter((p) => p.statut !== 'EN_STOCK').length,
      },
      sessions: {
        totalSessions: scopedSessions.length,
        openSessions: scopedSessions.filter((s) => s.status === 'OPEN').length,
        agentsCount: state.users.filter((u) => u.role === 'AGENT').length,
      },
      dataExchange: {
        backupsCount: state.backups.length,
        operationsCount: state.exchangeHistory.length,
        lastBackupAt: state.backups[0]?.createdAt ?? null,
      },
    });
  }

  // --- Dashboard ---
  if ((pathname === '/dashboard' || pathname === '/dashboard/activities') && method === 'GET') {
    return sendJson(res, 200, buildDashboard(auth));
  }
  if (pathname === '/dashboard/statistics' && method === 'GET') {
    return sendJson(res, 200, buildDashboard(auth).statistics);
  }
  if (pathname === '/dashboard/aggregate' && method === 'GET') {
    const dashboard = buildDashboard(auth);
    return sendJson(res, 200, {
      scope: dashboard.scope,
      period: query.get('period') || 'MONTH',
      dashboard,
      topSellingProducts: state.products.slice(0, 4).map((p, idx) => ({
        productId: p.id,
        productName: p.nom,
        label: p.nom,
        salesCount: 24 - idx * 5,
        totalRevenue: Number(((24 - idx * 5) * p.prixVente).toFixed(3)),
        sku: p.sku,
        maxSales: 24,
      })),
      stockAlerts: state.products
        .filter((p) => p.statut !== 'EN_STOCK')
        .map((p) => ({
          productId: p.id,
          productName: p.nom,
          currentStock: p.stockTotal,
          alertThreshold: 15,
          status: p.stockTotal === 0 ? 'critical' : 'warning',
          sku: p.sku,
          locationCode: 'RAYON_EPICERIE',
        })),
      revenueChart: [6, 5, 4, 3, 2, 1, 0].map((d, i) => ({
        date: daysAgoIso(d).slice(0, 10),
        value: [180, 240, 195, 310, 265, 340, 363][i],
      })),
      totalProducts: state.products.length,
      totalStockValue: dashboard.statistics.totalStockValue,
    });
  }
  if (pathname === '/dashboard/product-profitability' || pathname === '/dashboard/dead-stock') {
    return sendJson(res, 200, []);
  }
  if (pathname === '/dashboard/product-health') {
    return sendJson(res, 200, paginate([], query.get('page'), query.get('pageSize')));
  }
  if (pathname === '/dashboard/abc-analysis') {
    return sendJson(res, 200, { classes: [], items: [] });
  }
  if (pathname === '/dashboard/recommendations') {
    return sendJson(res, 200, { recommendations: [] });
  }

  // --- Categories ---
  if (pathname === '/categories/all' && method === 'GET') {
    return sendJson(res, 200, state.categories);
  }
  if (pathname === '/categories' && method === 'GET') {
    const q = (query.get('q') || '').toLowerCase();
    const filtered = q ? state.categories.filter((c) => c.nom.toLowerCase().includes(q)) : state.categories;
    return sendJson(res, 200, paginate(filtered, query.get('page'), query.get('pageSize')));
  }
  if (pathname === '/categories' && method === 'POST') {
    return readJsonBody(req).then((body) => {
      const cat = {
        id: `cat-${randomUUID().slice(0, 8)}`,
        nom: body.name || body.nom || 'Nouvelle catégorie',
        description: body.description || '',
        icon: body.icon || 'package',
        nombreProduits: 0,
        valeurStockTotal: 0,
        valeurCommercialeTotal: 0,
        dateCreation: nowIso(),
        dateModification: nowIso(),
      };
      state.categories.unshift(cat);
      return sendJson(res, 201, cat);
    });
  }
  if (pathname.startsWith('/categories/') && pathname.endsWith('/produits') && method === 'GET') {
    const id = pathname.split('/')[2];
    const items = state.products.filter((p) => p.categorieId === id);
    return sendJson(res, 200, paginate(items, query.get('page'), query.get('pageSize')));
  }
  if (pathname.startsWith('/categories/') && method === 'GET') {
    const id = pathname.split('/')[2];
    const cat = state.categories.find((c) => c.id === id);
    return cat ? sendJson(res, 200, cat) : sendJson(res, 404, { message: 'Category not found' });
  }

  // --- Products ---
  if (pathname === '/produits/tax-definitions' && method === 'GET') {
    return sendJson(res, 200, [
      { code: 'TVA19', name: 'TVA 19%', rate: 0.19, defaultTax: true },
      { code: 'TVA7', name: 'TVA 7%', rate: 0.07, defaultTax: false },
      { code: 'TVA0', name: 'Exonéré (0%)', rate: 0, defaultTax: false },
    ]);
  }
  if (pathname === '/produits/check-sku' && method === 'GET') {
    const sku = (query.get('sku') || '').trim().toLowerCase();
    const exists = state.products.some((p) => (p.sku || '').toLowerCase() === sku);
    return sendJson(res, 200, { sku: query.get('sku') || '', available: !exists, archived: false });
  }
  if (pathname === '/produits/stock-movements/recent' && method === 'GET') {
    return sendJson(res, 200, paginate(state.movements, query.get('page'), query.get('size') || query.get('pageSize')));
  }
  if ((pathname === '/produits' || pathname === '/produits/search') && method === 'GET') {
    const stripAccents = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = stripAccents(query.get('q') || query.get('search') || '');
    const categoryId = query.get('categoryId');
    const statut = query.get('statut');
    let items = state.products.slice();
    if (q) {
      items = items.filter((p) =>
        [p.nom, p.sku, p.codeBarres, p.categorie].some((v) => stripAccents(v).includes(q)),
      );
    }
    if (categoryId) items = items.filter((p) => p.categorieId === categoryId);
    if (statut) items = items.filter((p) => p.statut === statut);
    return sendJson(res, 200, paginate(items, query.get('page'), query.get('pageSize')));
  }
  if (pathname === '/produits' && method === 'POST') {
    return readJsonBody(req).then((body) => {
      const id = `prod-${randomUUID().slice(0, 8)}`;
      const salePrice = Number(body.salePrice ?? body.prixVente ?? 0);
      const product = {
        id,
        sku: body.reference || body.sku || `SKU-${Date.now().toString().slice(-4)}`,
        nom: body.designation || body.nom || 'Nouveau produit',
        description: body.description || '',
        categorie: state.categories.find((c) => c.id === body.categoryId)?.nom || 'Général',
        categorieId: body.categoryId || state.categories[0]?.id,
        prixVente: salePrice,
        stockTotal: Number(body.initialStock ?? 0),
        valeurStock: 0,
        valeurCommerciale: salePrice * Number(body.initialStock ?? 0),
        statut: Number(body.initialStock ?? 0) > 0 ? 'EN_STOCK' : 'RUPTURE',
        actif: true,
        codeBarres: body.barcode || '',
        images: [],
        unitHierarchy: {
          baseUnit: 'piece',
          baseUnitLabel: 'Pièce',
          rules: [],
          availableUnits: ['piece'],
          salesAllowedUnits: ['piece'],
          defaultSaleUnit: 'piece',
          salePrices: { piece: salePrice },
          purchasePrices: { piece: Number(body.purchasePrice ?? 0) },
          currencyCode: state.company.currency,
        },
        pricing: {
          prixAchat: Number(body.purchasePrice ?? 0),
          prixVente: salePrice,
          prixVenteTaxe: salePrice,
          tvaApplicable: true,
          tauxTva: state.company.vatRate,
          devise: state.company.currency,
          dateLastUpdate: nowIso(),
        },
      };
      state.products.unshift(product);
      return sendJson(res, 201, product);
    });
  }
  const productDetailMatch = pathname.match(/^\/produits\/([^/]+)$/);
  if (productDetailMatch && method === 'GET') {
    const product = state.products.find((p) => p.id === decodeURIComponent(productDetailMatch[1]));
    return product ? sendJson(res, 200, product) : sendJson(res, 404, { message: 'Product not found' });
  }
  if (productDetailMatch && method === 'DELETE') {
    const id = decodeURIComponent(productDetailMatch[1]);
    state.products = state.products.filter((p) => p.id !== id);
    res.writeHead(204);
    return res.end();
  }
  const productSubMatch = pathname.match(/^\/produits\/([^/]+)\/(.+)$/);
  if (productSubMatch) {
    const id = decodeURIComponent(productSubMatch[1]);
    const sub = productSubMatch[2];
    const product = state.products.find((p) => p.id === id);
    if (!product) return sendJson(res, 404, { message: 'Product not found' });
    if (sub === 'invoice-context') {
      return sendJson(res, 200, {
        ...product,
        availableLocations: state.locations.map((l) => ({
          code: l.code,
          label: l.label,
          unit: 'piece',
          quantity: product.stockTotal,
        })),
        defaultLocation: state.locations[0]?.code,
      });
    }
    if (sub === 'unit-hierarchy') return sendJson(res, 200, product.unitHierarchy);
    if (sub === 'stock-availability') {
      return sendJson(res, 200, {
        produitId: product.id,
        baseUnit: 'piece',
        baseUnitLabel: 'Pièce',
        quantityInBase: product.stockTotal,
        localisation: 'MAGASIN_PRINCIPAL',
        views: [{ unit: 'piece', label: 'Pièce', quantity: product.stockTotal, factorToBase: 1 }],
        displaySummary: `${product.stockTotal} pièces`,
      });
    }
    if (sub === 'stock-movements') {
      return sendJson(
        res,
        200,
        paginate(state.movements.filter((m) => m.produitId === id), query.get('page'), query.get('size') || query.get('pageSize')),
      );
    }
  }

  // --- Stock Locations ---
  if (pathname === '/sales/stock-location' && method === 'GET') {
    const first = state.locations[0];
    return sendJson(res, 200, { locationId: first.id, locationCode: first.code, label: first.label });
  }
  if (/^\/(admin|agent)\/stock\/locations\/tree$/.test(pathname)) {
    return sendJson(res, 200, buildLocationTree());
  }
  if (/^\/(admin|agent)\/stock\/locations\/policy$/.test(pathname)) {
    return sendJson(res, 200, {
      creatableKinds: ['DEPARTMENT', 'STORAGE_AREA'],
      kindRules: [
        { parentKind: 'ROOT', parentTypes: ['STORE'], childKinds: ['DEPARTMENT', 'STORAGE_AREA'] },
        { parentKind: 'DEPARTMENT', parentTypes: [], childKinds: ['STORAGE_AREA'] },
      ],
    });
  }
  if (/^\/(admin|agent)\/stock\/locations\/default$/.test(pathname)) {
    const first = state.locations[0];
    return sendJson(res, 200, { code: first.code, label: first.label, type: first.type, displayOrder: first.displayOrder });
  }
  if (/^\/(admin|agent)\/stock\/locations\/active$/.test(pathname)) {
    return sendJson(res, 200, state.locations.filter((l) => l.active));
  }
  const locProductsMatch = pathname.match(/^\/(admin|agent)\/stock\/locations\/([^/]+)\/products$/);
  if (locProductsMatch) {
    const code = decodeURIComponent(locProductsMatch[2]);
    const loc = state.locations.find((l) => l.code === code) || state.locations[0];
    const rows = state.products.map((p) => ({
      locationCode: loc.code,
      locationLabel: loc.label,
      productId: p.id,
      sku: p.sku,
      codeBarres: p.codeBarres,
      productName: p.nom,
      categorieId: p.categorieId,
      unite: 'piece',
      quantity: p.stockTotal,
      baseUnit: 'piece',
      quantityInBaseUnit: p.stockTotal,
      quantityDisplay: `${p.stockTotal} pcs`,
      lastUpdate: nowIso(),
    }));
    return sendJson(res, 200, paginate(rows, query.get('page'), query.get('size') || query.get('pageSize')));
  }
  const locMovesMatch = pathname.match(/^\/(admin|agent)\/stock\/locations\/([^/]+)\/movements$/);
  if (locMovesMatch) {
    return sendJson(res, 200, paginate(state.movements, query.get('page'), query.get('size') || query.get('pageSize')));
  }

  // --- Invoices ---
  if (pathname === '/factures' && method === 'GET') {
    const type = query.get('type');
    const status = query.get('status');
    const search = (query.get('search') || '').toLowerCase();
    const customerId = query.get('customerId');
    const supplierId = query.get('supplierId');
    let items = state.invoices.slice();
    if (type && type !== 'all') items = items.filter((i) => i.type === type);
    if (status && status !== 'all') {
      const target = status.toUpperCase();
      items = items.filter((i) => String(i.statut || '').toUpperCase() === target || String(i.paymentStatus || '').toUpperCase() === target);
    }
    if (search) items = items.filter((i) => String(i.numeroFacture || '').toLowerCase().includes(search) || String(i.acheteur?.nom || '').toLowerCase().includes(search));
    if (customerId) items = items.filter((i) => String(i.acheteur?.id ?? '') === String(customerId));
    if (supplierId) {
      const sup = state.suppliers.find((s) => s.id === supplierId);
      items = items.filter(
        (i) => i.supplierId === supplierId || (sup && i.fournisseur && i.fournisseur.toLowerCase() === sup.name.toLowerCase()),
      );
    }
    return sendJson(res, 200, paginate(items, query.get('page'), query.get('pageSize')));
  }
  if (pathname === '/factures' && method === 'POST') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized', message: 'Authentification requise.' });
    return readJsonBody(req).then((body) => {
      const activeSession = auth.user
        ? state.sessions.find((s) => s.agentId === auth.user.id && s.status === 'OPEN') || null
        : null;
      if (auth.role === 'AGENT' && !activeSession) {
        return sendJson(res, 409, {
          error: 'SESSION_REQUIRED',
          message: 'Une session ouverte est obligatoire pour créer une vente Agent.',
        });
      }
      const id = `inv-${randomUUID().slice(0, 8)}`;
      const lines = Array.isArray(body.lignes) ? body.lignes : [];
      const total = lines.reduce((sum, l) => sum + Number(l.totalTTC ?? Number(l.prixUnitaire || 0) * Number(l.quantite || 1)), 0);
      const remise = Math.max(0, Math.min(total, Number(body.remiseGlobale || 0)));
      const net = Math.max(0, Number((total - remise).toFixed(3)));
      const invoice = {
        id,
        numeroFacture: `FAC-2026-${String(state.invoices.length + 1).padStart(4, '0')}`,
        type: body.type || 'VENTE',
        nature: body.nature || 'STANDARD',
        statut: 'EN_ATTENTE',
        paymentStatus: 'PENDING',
        dateCreation: nowIso(),
        dateEmission: nowIso(),
        montantHT: Number((net / 1.19).toFixed(3)),
        montantTVA: Number((net - net / 1.19).toFixed(3)),
        montantTTC: Number(total.toFixed(3)),
        remiseGlobale: Number(remise.toFixed(3)),
        netAEncaisser: net,
        montantPaye: 0,
        resteAPayer: net,
        tvaApplicable: true,
        stockImpacting: true,
        hasDocument: true,
        acheteur: body.acheteur || { nom: 'Client comptoir' },
        agentId: auth.user?.id || 'usr-admin-1',
        agentName: auth.user?.fullName || 'Administrateur Principal',
        origin: activeSession ? 'SESSION' : 'OUT_OF_SESSION',
        sessionId: activeSession ? activeSession.id : undefined,
        lignes: lines,
        historiqueRetours: [],
        paiements: [],
      };
      state.invoices.unshift(invoice);
      if (activeSession) {
        activeSession.salesInvoiceCount = Number(activeSession.salesInvoiceCount || 0) + 1;
        activeSession.totalSalesAmount = Number((Number(activeSession.totalSalesAmount || 0) + net).toFixed(3));
        activeSession.remainingToCollect = Number((Number(activeSession.remainingToCollect || 0) + net).toFixed(3));
      }
      state.audits.unshift({
        id: `aud-${randomUUID().slice(0, 8)}`,
        timestamp: nowIso(),
        action: 'INVOICE_CREATED',
        category: 'SALES',
        entityType: 'FACTURE',
        entityId: invoice.id,
        reference: invoice.numeroFacture,
        userId: invoice.agentId,
        user: invoice.agentName,
        role: auth.role,
        result: 'SUCCESS',
        details: `Création ${invoice.numeroFacture} (${invoice.origin}${activeSession ? ` · ${activeSession.id}` : ''}) — ${net} TND`,
        partial: false,
      });
      return sendJson(res, 201, invoice);
    });
  }
  const invoiceMatch = pathname.match(/^\/factures\/([^/]+)$/);
  if (invoiceMatch && method === 'GET') {
    const inv = state.invoices.find((i) => i.id === invoiceMatch[1]);
    return inv ? sendJson(res, 200, inv) : sendJson(res, 404, { message: 'Invoice not found' });
  }
  const invoicePayMatch = pathname.match(/^\/factures\/([^/]+)\/paiement$/);
  if (invoicePayMatch && method === 'PATCH') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized', message: 'Authentification requise.' });
    return readJsonBody(req).then((body) => {
      const inv = state.invoices.find((i) => i.id === invoicePayMatch[1]);
      if (!inv) return sendJson(res, 404, { message: 'Invoice not found' });
      const activeSession = auth.user
        ? state.sessions.find((s) => s.agentId === auth.user.id && s.status === 'OPEN') || null
        : null;
      if (auth.role === 'AGENT') {
        if (!activeSession) {
          return sendJson(res, 409, { error: 'SESSION_REQUIRED', message: 'Une session ouverte est obligatoire pour encaisser.' });
        }
        if (inv.sessionId && inv.sessionId !== activeSession.id) {
          return sendJson(res, 403, { error: 'SESSION_MISMATCH', message: 'Impossible d’encaisser une facture d’une autre session.' });
        }
      }
      const amount = Number(body.montant ?? inv.resteAPayer);
      if (!Number.isFinite(amount) || amount <= 0) {
        return sendJson(res, 400, { error: 'INVALID_AMOUNT', message: 'Le montant du paiement doit être positif.' });
      }
      if (amount > Number(inv.resteAPayer || 0) + 0.001) {
        return sendJson(res, 400, { error: 'OVERPAYMENT', message: 'Le montant dépasse le reste à payer.' });
      }
      const paymentEntry = {
        id: `pay-${randomUUID().slice(0, 8)}`,
        montant: Number(amount.toFixed(3)),
        mode: body.modePaiement || body.mode || 'ESPECES',
        reference: body.reference || undefined,
        date: nowIso(),
        sessionId: inv.sessionId || activeSession?.id,
        agentId: auth.user?.id,
        agentName: auth.user?.fullName,
      };
      inv.paiements = Array.isArray(inv.paiements) ? inv.paiements : [];
      inv.paiements.push(paymentEntry);
      inv.montantPaye = Number((Number(inv.montantPaye || 0) + paymentEntry.montant).toFixed(3));
      inv.resteAPayer = Math.max(0, Number((Number(inv.netAEncaisser || inv.montantTTC) - inv.montantPaye).toFixed(3)));
      inv.paymentStatus = inv.resteAPayer === 0 ? 'PAID' : 'PARTIAL';
      inv.statut = inv.resteAPayer === 0 ? 'PAYEE' : 'PARTIELLE';
      const linkedSess = inv.sessionId ? state.sessions.find((s) => s.id === inv.sessionId) : null;
      if (linkedSess) {
        linkedSess.paymentCount = Number(linkedSess.paymentCount || 0) + 1;
        linkedSess.totalRevenue = Number((Number(linkedSess.totalRevenue || 0) + paymentEntry.montant).toFixed(3));
        linkedSess.remainingToCollect = Math.max(0, Number((Number(linkedSess.remainingToCollect || 0) - paymentEntry.montant).toFixed(3)));
      }
      state.audits.unshift({
        id: `aud-${randomUUID().slice(0, 8)}`,
        timestamp: nowIso(),
        action: 'PAYMENT_RECORDED',
        category: 'PAYMENTS',
        entityType: 'FACTURE',
        entityId: inv.id,
        reference: inv.numeroFacture,
        userId: auth.user?.id || 'usr-admin-1',
        user: auth.user?.fullName || 'Administrateur Principal',
        role: auth.role,
        result: 'SUCCESS',
        details: `Paiement ${paymentEntry.montant} TND (${paymentEntry.mode}) sur ${inv.numeroFacture}${linkedSess ? ` · ${linkedSess.id}` : ''}`,
        partial: false,
      });
      return sendJson(res, 200, inv);
    });
  }

  // --- Receipt & Print Exports (PDF 1.4 & ESC/POS) ---
  const receiptExportMatch = pathname.match(/^\/export\/factures\/([^/]+)\/receipt(\/thermal\.(pdf|escpos))?$/);
  if (receiptExportMatch && method === 'POST') {
    const invId = decodeURIComponent(receiptExportMatch[1]);
    const thermalKind = receiptExportMatch[3] || null; // 'pdf' | 'escpos' | null
    const inv = state.invoices.find((i) => i.id === invId);
    if (!inv) return sendJson(res, 404, { message: 'Invoice not found' });
    return readJsonBody(req).then((body) => {
      const paperWidthMm = Number(body.paperWidthMm) === 58 ? 58 : 80;
      const lines = formatReceiptLines(inv, state.company, body.notes);
      const ref = inv.numeroFacture || inv.id;

      if (thermalKind === 'escpos') {
        const escposInit = Buffer.from([0x1b, 0x40]);
        const escposCut = Buffer.from([0x0a, 0x0a, 0x1d, 0x56, 0x41, 0x00]);
        const textBuf = Buffer.from(`${lines.join('\n')}\n`, 'utf8');
        const payload = Buffer.concat([escposInit, textBuf, escposCut]);
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="ticket-${ref}.escpos"`,
          'Content-Length': String(payload.length),
          'Cache-Control': 'no-store',
        });
        return res.end(payload);
      }

      const isThermal = thermalKind === 'pdf';
      const widthPt = isThermal ? (paperWidthMm === 58 ? 164 : 227) : 595;
      const fontSize = isThermal ? 8 : 11;
      const lineStep = isThermal ? 12 : 16;
      const heightPt = isThermal ? Math.max(240, 60 + lines.length * lineStep) : 842;
      const pdfBuf = buildMinimalPdf(lines, { widthPt, heightPt, fontSize, lineStep, marginX: isThermal ? 12 : 48, marginTop: isThermal ? 24 : 56 });
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${isThermal ? 'ticket' : 'recu'}-${ref}.pdf"`,
        'Content-Length': String(pdfBuf.length),
        'Cache-Control': 'no-store',
      });
      return res.end(pdfBuf);
    });
  }

  // --- Customers & Suppliers ---
  if ((pathname === '/customers/search-paged' || pathname === '/customers/search') && method === 'GET') {
    const q = (query.get('q') || query.get('search') || '').trim().toLowerCase();
    const activeParam = query.get('active');
    let items = state.customers.slice();
    if (q) {
      items = items.filter((c) =>
        [c.fullName, c.code, c.phone, c.email, c.segment].some((v) => String(v || '').toLowerCase().includes(q)),
      );
    }
    if (activeParam === 'true') items = items.filter((c) => c.active);
    if (activeParam === 'false') items = items.filter((c) => !c.active);
    return sendJson(res, 200, paginate(items, query.get('page'), query.get('pageSize')));
  }
  if (pathname === '/customers' && method === 'POST') {
    return readJsonBody(req).then((body) => {
      const nextId = state.customers.reduce((m, c) => Math.max(m, Number(c.id || 0)), 0) + 1;
      const customer = {
        id: nextId,
        code: String(body.code || '').trim().toUpperCase(),
        fullName: String(body.fullName || '').trim(),
        phone: body.phone ? String(body.phone).trim() : '',
        email: body.email ? String(body.email).trim() : '',
        segment: body.segment ? String(body.segment).trim() : '',
        loyaltyLevel: body.loyaltyLevel ? String(body.loyaltyLevel).trim() : '',
        active: body.active !== false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      state.customers.unshift(customer);
      return sendJson(res, 201, customer);
    });
  }
  const customerInsightsMatch = pathname.match(/^\/customers\/(\d+)\/insights$/);
  if (customerInsightsMatch && method === 'GET') {
    const id = Number(customerInsightsMatch[1]);
    const customer = state.customers.find((c) => c.id === id);
    if (!customer) return sendJson(res, 404, { message: 'Customer not found' });
    const invs = state.invoices.filter(
      (i) => i.type === 'VENTE' && Number(i.acheteur?.id) === id && i.paymentStatus !== 'CANCELLED',
    );
    const totalRevenue = invs.reduce((s, i) => s + Number(i.montantTTC || 0), 0);
    const totalInvoices = invs.length;
    const dates = invs.map((i) => i.dateEmission || i.dateCreation).filter(Boolean).sort();
    const productMap = new Map();
    for (const inv of invs) {
      for (const l of inv.lignes || []) {
        const key = l.nomProduit || l.produitId || 'Produit';
        const cur = productMap.get(key) || { productName: key, count: 0, totalAmount: 0 };
        cur.count += Number(l.quantite || 0);
        cur.totalAmount += Number(l.totalTTC || 0);
        productMap.set(key, cur);
      }
    }
    const label = totalInvoices === 0 ? 'NEW' : totalRevenue >= 200 ? 'LOYAL' : 'ACTIVE';
    return sendJson(res, 200, {
      customerId: id,
      customerName: customer.fullName,
      segment: customer.segment || null,
      loyaltyLevel: customer.loyaltyLevel || null,
      totalInvoices,
      totalRevenue: Number(totalRevenue.toFixed(3)),
      averageBasket: totalInvoices > 0 ? Number((totalRevenue / totalInvoices).toFixed(3)) : 0,
      firstPurchaseDate: dates[0] || null,
      lastPurchaseDate: dates[dates.length - 1] || null,
      purchaseFrequencyPerMonth: totalInvoices > 0 ? totalInvoices : 0,
      topProducts: Array.from(productMap.values()).sort((a, b) => b.totalAmount - a.totalAmount).slice(0, 5),
      computedSegment: {
        label,
        confidence: totalInvoices >= 2 ? 'MEDIUM' : 'LOW',
        summary: totalInvoices > 0 ? `${totalInvoices} facture(s) enregistrée(s)` : 'Aucun achat enregistré',
        totalInvoices,
        purchaseFrequencyPerMonth: totalInvoices,
        averageBasket: totalInvoices > 0 ? Number((totalRevenue / totalInvoices).toFixed(3)) : 0,
        daysSinceFirstPurchase: 0,
        daysSinceLastPurchase: 0,
      },
      currencyCode: state.company.currency || 'TND',
    });
  }
  const customerSegmentMatch = pathname.match(/^\/customers\/(\d+)\/segment$/);
  if (customerSegmentMatch && method === 'GET') {
    const id = Number(customerSegmentMatch[1]);
    const customer = state.customers.find((c) => c.id === id);
    if (!customer) return sendJson(res, 404, { message: 'Customer not found' });
    return sendJson(res, 200, { customerId: id, segment: customer.segment || '' });
  }
  const customerDetailMatch = pathname.match(/^\/customers\/(\d+)$/);
  if (customerDetailMatch && method === 'GET') {
    const id = Number(customerDetailMatch[1]);
    const customer = state.customers.find((c) => c.id === id);
    return customer ? sendJson(res, 200, customer) : sendJson(res, 404, { message: 'Customer not found' });
  }
  if (customerDetailMatch && method === 'PUT') {
    return readJsonBody(req).then((body) => {
      const id = Number(customerDetailMatch[1]);
      const customer = state.customers.find((c) => c.id === id);
      if (!customer) return sendJson(res, 404, { message: 'Customer not found' });
      Object.assign(customer, {
        code: body.code !== undefined ? String(body.code).trim().toUpperCase() : customer.code,
        fullName: body.fullName !== undefined ? String(body.fullName).trim() : customer.fullName,
        phone: body.phone !== undefined ? String(body.phone || '').trim() : customer.phone,
        email: body.email !== undefined ? String(body.email || '').trim() : customer.email,
        segment: body.segment !== undefined ? String(body.segment || '').trim() : customer.segment,
        loyaltyLevel: body.loyaltyLevel !== undefined ? String(body.loyaltyLevel || '').trim() : customer.loyaltyLevel,
        active: body.active !== undefined ? Boolean(body.active) : customer.active,
        updatedAt: nowIso(),
      });
      return sendJson(res, 200, customer);
    });
  }
  if (customerDetailMatch && method === 'DELETE') {
    const id = Number(customerDetailMatch[1]);
    state.customers = state.customers.filter((c) => c.id !== id);
    res.writeHead(204);
    return res.end();
  }

  if (pathname === '/admin/procurement/suppliers' && method === 'GET') {
    const q = (query.get('q') || query.get('search') || '').trim().toLowerCase();
    const activeParam = query.get('active');
    let items = state.suppliers.slice();
    if (q) {
      items = items.filter((s) =>
        [s.name, s.code, s.matriculeFiscal, s.contactEmail, s.phone].some((v) => String(v || '').toLowerCase().includes(q)),
      );
    }
    if (activeParam === 'true') items = items.filter((s) => s.active);
    if (activeParam === 'false') items = items.filter((s) => !s.active);
    return sendJson(res, 200, paginate(items, query.get('page'), query.get('pageSize')));
  }
  if (pathname === '/admin/procurement/suppliers' && method === 'POST') {
    return readJsonBody(req).then((body) => {
      const supplier = {
        id: `sup-${randomUUID().slice(0, 6)}`,
        name: String(body.name || '').trim(),
        code: String(body.code || '').trim(),
        matriculeFiscal: String(body.matriculeFiscal || '').trim().toUpperCase(),
        contactEmail: body.contactEmail ? String(body.contactEmail).trim() : '',
        phone: body.phone ? String(body.phone).trim() : '',
        active: true,
      };
      state.suppliers.unshift(supplier);
      return sendJson(res, 201, supplier);
    });
  }
  const supplierActivateMatch = pathname.match(/^\/admin\/procurement\/suppliers\/([^/]+)\/activation$/);
  if (supplierActivateMatch && method === 'PATCH') {
    return readJsonBody(req).then((body) => {
      const id = decodeURIComponent(supplierActivateMatch[1]);
      const supplier = state.suppliers.find((s) => s.id === id);
      if (!supplier) return sendJson(res, 404, { message: 'Supplier not found' });
      supplier.active = Boolean(body.active);
      return sendJson(res, 200, supplier);
    });
  }
  const supplierDetailMatch = pathname.match(/^\/admin\/procurement\/suppliers\/([^/]+)$/);
  if (supplierDetailMatch && method === 'GET') {
    const id = decodeURIComponent(supplierDetailMatch[1]);
    const supplier = state.suppliers.find((s) => s.id === id);
    return supplier ? sendJson(res, 200, supplier) : sendJson(res, 404, { message: 'Supplier not found' });
  }
  if (supplierDetailMatch && method === 'PUT') {
    return readJsonBody(req).then((body) => {
      const id = decodeURIComponent(supplierDetailMatch[1]);
      const supplier = state.suppliers.find((s) => s.id === id);
      if (!supplier) return sendJson(res, 404, { message: 'Supplier not found' });
      Object.assign(supplier, {
        name: body.name !== undefined ? String(body.name).trim() : supplier.name,
        code: body.code !== undefined ? String(body.code).trim() : supplier.code,
        matriculeFiscal: body.matriculeFiscal !== undefined ? String(body.matriculeFiscal).trim().toUpperCase() : supplier.matriculeFiscal,
        contactEmail: body.contactEmail !== undefined ? String(body.contactEmail || '').trim() : supplier.contactEmail,
        phone: body.phone !== undefined ? String(body.phone || '').trim() : supplier.phone,
      });
      return sendJson(res, 200, supplier);
    });
  }

  // --- Purchase Orders & Inbox ---
  if (pathname === '/admin/procurement/purchase-orders' && method === 'GET') {
    const supplierId = query.get('supplierId');
    const status = query.get('status');
    let items = state.purchaseOrders.slice();
    if (supplierId) items = items.filter((po) => po.supplierId === supplierId);
    if (status) items = items.filter((po) => po.status === status);
    return sendJson(res, 200, paginate(items, query.get('page'), query.get('pageSize')));
  }
  const poDetailMatch = pathname.match(/^\/admin\/procurement\/purchase-orders\/([^/]+)$/);
  if (poDetailMatch && method === 'GET') {
    const id = decodeURIComponent(poDetailMatch[1]);
    const po = state.purchaseOrders.find((p) => p.id === id);
    return po ? sendJson(res, 200, po) : sendJson(res, 404, { message: 'Purchase order not found' });
  }
  if (pathname === '/admin/intents/inbox' && method === 'GET') {
    const page = Math.max(0, Number(query.get('page') || 0));
    const size = Math.max(1, Number(query.get('size') || 20));
    const start = page * size;
    const entries = state.inbox.slice(start, start + size);
    return sendJson(res, 200, {
      entries,
      page,
      totalElements: state.inbox.length,
      totalPages: Math.max(1, Math.ceil(state.inbox.length / size)),
    });
  }

  // --- Admin Users ---
  if (pathname === '/admin/users' && method === 'GET') {
    if (auth.role === 'AGENT') {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Accès réservé aux administrateurs.' });
    }
    return sendJson(res, 200, paginate(state.users, query.get('page'), query.get('pageSize')));
  }
  const userMatch = pathname.match(/^\/admin\/users\/([^/]+)$/);
  if (userMatch && method === 'GET') {
    if (auth.role === 'AGENT') {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Accès réservé aux administrateurs.' });
    }
    const user = state.users.find((u) => u.id === userMatch[1]);
    return user ? sendJson(res, 200, user) : sendJson(res, 404, { message: 'User not found' });
  }

  // --- Audits (ADMIN only) ---
  if (pathname === '/audits' && method === 'GET') {
    if (!auth.authenticated) {
      return sendJson(res, 401, { error: 'Unauthorized', message: 'Authentification requise pour le journal d’audit.' });
    }
    if (auth.role !== 'ADMIN') {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Journal d’audit strictement réservé aux administrateurs.' });
    }
    const category = String(query.get('category') || '').toUpperCase();
    const entityType = String(query.get('entityType') || '').toUpperCase();
    const action = String(query.get('action') || '').toUpperCase();
    const resultFilter = String(query.get('result') || '').toUpperCase();
    const userId = String(query.get('userId') || '').trim();
    const dateDebut = String(query.get('dateDebut') || '').trim();
    const dateFin = String(query.get('dateFin') || '').trim();
    const q = String(query.get('q') || '').trim().toLowerCase();

    const filtered = state.audits.filter((a) => {
      if (category && category !== 'ALL' && String(a.category || '').toUpperCase() !== category) return false;
      if (entityType && entityType !== 'ALL' && String(a.entityType || '').toUpperCase() !== entityType) return false;
      if (action && !String(a.action || '').toUpperCase().includes(action)) return false;
      if (resultFilter && resultFilter !== 'ALL' && String(a.result || '').toUpperCase() !== resultFilter) return false;
      if (userId && a.userId !== userId) return false;
      if (dateDebut && String(a.timestamp || '').slice(0, 10) < dateDebut) return false;
      if (dateFin && String(a.timestamp || '').slice(0, 10) > dateFin) return false;
      if (q) {
        const hay = [a.id, a.action, a.user, a.username, a.reference, a.entityType, a.details, a.description].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const pageData = paginate(filtered, query.get('page'), query.get('pageSize') || 25);
    return sendJson(res, 200, {
      ...pageData,
      summary: {
        total: state.audits.length,
        filtered: filtered.length,
        securityCount: filtered.filter((a) => a.category === 'SECURITY').length,
        businessCount: filtered.filter((a) => a.category === 'BUSINESS').length,
        stockCount: filtered.filter((a) => a.category === 'STOCK').length,
        deniedCount: filtered.filter((a) => a.result === 'DENIED').length,
        partialCount: filtered.filter((a) => !!a.partial).length,
      },
      actors: state.users.map((u) => ({ id: u.id, fullName: u.fullName, role: u.role })),
    });
  }

  if (pathname === '/export/audits' && method === 'POST') {
    if (!auth.authenticated) {
      return sendJson(res, 401, { error: 'Unauthorized', message: 'Authentification requise.' });
    }
    if (auth.role !== 'ADMIN') {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Export réservé aux administrateurs.' });
    }
    const format = String(query.get('format') || 'PDF').toUpperCase();
    if (format === 'CSV') {
      const csvLines = ['id;date;utilisateur;role;categorie;action;entite;reference;resultat;partiel;details'];
      for (const a of state.audits) {
        csvLines.push([a.id, a.timestamp, a.user, a.role, a.category, a.action, a.entityType, a.reference, a.result, a.partial ? 'OUI' : 'NON', String(a.details || '').replace(/;/g, ',')].join(';'));
      }
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="journal-audit.csv"',
      });
      return res.end(csvLines.join('\n'));
    }
    const lines = [
      'SMP LITE - JOURNAL D AUDIT (PREVIEW)',
      `Total evenements: ${state.audits.length}`,
      '----------------------------------------',
      ...state.audits.map((a) => `${a.id} | ${String(a.timestamp || '').slice(0, 16)} | ${a.action} | ${a.result} | ${a.username}`),
    ];
    const pdfBuf = buildMinimalPdf(lines, 595, 842);
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="journal-audit.pdf"',
      'Content-Length': pdfBuf.length,
    });
    return res.end(pdfBuf);
  }

  // --- Backups & Data Exchange ---
  if (pathname === '/admin/backups' && method === 'GET') {
    if (auth.role === 'AGENT') {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Accès réservé aux administrateurs.' });
    }
    return sendJson(res, 200, state.backups);
  }
  if (pathname === '/admin/backups' && method === 'POST') {
    if (auth.role === 'AGENT') {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Accès réservé aux administrateurs.' });
    }
    return readJsonBody(req).then((body) => {
      const backup = {
        id: `bkp-${randomUUID().slice(0, 8)}`,
        label: body.label || `Snapshot ${new Date().toLocaleString('fr-FR')}`,
        createdAt: nowIso(),
        type: 'FULL_SNAPSHOT',
        sizeBytes: 262144,
        counts: {
          products: state.products.length,
          categories: state.categories.length,
          customers: state.customers.length,
          suppliers: state.suppliers.length,
          invoices: state.invoices.length,
        },
      };
      state.backups.unshift(backup);
      return sendJson(res, 201, backup);
    });
  }
  if (pathname === '/data-exchange/history' && method === 'GET') {
    if (auth.role === 'AGENT') {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Accès réservé aux administrateurs.' });
    }
    return sendJson(res, 200, state.exchangeHistory);
  }
  if (
    (pathname === '/data-exchange/import' || pathname.startsWith('/data-exchange/sage')) &&
    method === 'POST'
  ) {
    if (!auth.authenticated) {
      return sendJson(res, 401, { error: 'Unauthorized', message: 'Authentification requise.' });
    }
    if (auth.role !== 'ADMIN') {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Import réservé aux administrateurs.' });
    }
    return sendJson(res, 501, {
      error: 'Not persisted in preview mode',
      previewUnsupported: true,
      message: 'Import non enregistré : le serveur de prévisualisation Node.js ne persiste pas encore les imports Sage/CSV (HTTP 501). Aucune donnée n’a été ajoutée.',
      path: pathname,
    });
  }

  // --- Sessions (Admin monitoring & Agent isolated cockpit) ---
  const filterBySessionPeriod = (list, period, dateFrom, dateTo) => {
    const p = String(period || '').toUpperCase();
    const today = nowIso().slice(0, 10);
    return list.filter((s) => {
      const d = String(s.sessionDate || s.openedAt || '').slice(0, 10);
      if (!d) return p === 'ALL' || !p;
      if (p === 'TODAY') return d === today;
      if (p === 'WEEK') {
        const cutoff = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
        return d >= cutoff;
      }
      if (p === 'MONTH') {
        const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        return d >= cutoff;
      }
      if (p === 'CUSTOM') {
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
      }
      return true;
    });
  };

  const buildSessionDetail = (session) => {
    const linkedInvoices = state.invoices.filter((i) => i.sessionId === session.id);
    const linkedPayments = linkedInvoices.flatMap((inv) =>
      (inv.paiements || []).map((p) => ({
        invoiceId: inv.id,
        numeroFacture: inv.numeroFacture,
        modePaiement: p.mode || 'ESPECES',
        reference: p.reference,
        montant: p.montant,
        datePaiement: p.date,
      })),
    );
    const sessionEvents = state.audits
      .filter((a) => a.entityId === session.id || String(a.details || '').includes(session.id) || (a.entityType === 'FACTURE' && linkedInvoices.some((i) => i.id === a.entityId)))
      .map((a) => ({
        id: a.id,
        sessionId: session.id,
        agentId: session.agentId,
        eventType: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        label: a.action,
        details: a.details || a.description,
        timestamp: a.timestamp,
      }));
    const computedDuration = session.openedAt
      ? Math.max(0, Math.round(((session.closedAt ? new Date(session.closedAt).getTime() : Date.now()) - new Date(session.openedAt).getTime()) / 60000))
      : (session.durationMinutes || 0);
    return {
      session,
      invoices: paginate(linkedInvoices, 0, 50),
      payments: paginate(linkedPayments, 0, 50),
      returns: paginate([], 0, 50),
      activity: paginate(sessionEvents, 0, 50),
      auditEvents: sessionEvents,
      provenance: {
        source: 'PREVIEW_MEMORY',
        partial: !!session.legacySnapshot,
        invoicesLinkedBy: 'sessionId',
      },
      firstActivityAt: session.openedAt || null,
      lastActivityAt: session.closedAt || sessionEvents[0]?.timestamp || session.openedAt || null,
      durationMinutes: session.legacySnapshot ? (session.durationMinutes || 0) : computedDuration,
      totalSold: session.legacySnapshot ? null : Number(linkedInvoices.reduce((s, i) => s + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0).toFixed(3)),
      totalCollected: session.legacySnapshot ? null : Number(linkedPayments.reduce((s, p) => s + Number(p.montant || 0), 0).toFixed(3)),
      remainingToCollect: session.legacySnapshot ? null : Number(linkedInvoices.reduce((s, i) => s + Number(i.resteAPayer || 0), 0).toFixed(3)),
    };
  };

  // Export session report
  const exportSessionMatch = pathname.match(/^\/export\/sessions\/([^/]+)\/report$/);
  if (exportSessionMatch && method === 'POST') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized' });
    const session = state.sessions.find((s) => s.id === decodeURIComponent(exportSessionMatch[1]));
    if (!session) return sendJson(res, 404, { message: 'Session non trouvée.' });
    if (auth.role === 'AGENT' && auth.user && session.agentId !== auth.user.id) {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Vous ne pouvez exporter que vos propres sessions.' });
    }
    const detail = buildSessionDetail(session);
    const invList = detail.invoices.content || [];
    const payList = detail.payments.content || [];
    const format = String(query.get('format') || 'PDF').toUpperCase();
    if (format === 'CSV') {
      const rows = [
        'section;reference;date;agent;statut;montant;detail',
        ['SESSION', session.id, session.sessionDate || '', session.agentName || '', session.status || '', session.legacySnapshot ? 'N/D' : String(detail.totalCollected ?? 0), `autoClosed=${session.autoClosed ? 'OUI' : 'NON'};cashStatus=${session.cashStatus || 'UNVERIFIED'};declared=${session.declaredCash ?? 'N/D'}`].join(';'),
        ...invList.map((i) => ['FACTURE', i.numeroFacture || i.id, i.dateCreation || '', i.agentName || '', i.statut || '', String(i.netAEncaisser ?? i.montantTTC ?? 0), `paye=${i.montantPaye ?? 0};reste=${i.resteAPayer ?? 0}`].join(';')),
        ...payList.map((p) => ['PAIEMENT', p.numeroFacture || p.invoiceId, p.datePaiement || '', session.agentName || '', p.modePaiement || '', String(p.montant ?? 0), p.reference || ''].join(';')),
      ];
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="rapport-session-${session.id}.csv"`,
      });
      return res.end(rows.join('\n'));
    }
    const pdfLines = [
      'SMP LITE - RAPPORT DE SESSION',
      `Session: ${session.id}`,
      `Agent: ${session.agentName} (${session.agentId})`,
      `Date: ${session.sessionDate || '-'} | Statut: ${session.status}`,
      `Ouverture: ${session.openedAt || '-'} | Cloture: ${session.closedAt || '-'}`,
      `Auto-cloture: ${session.autoClosed ? 'OUI' : 'NON'} | Caisse: ${session.cashStatus || 'UNVERIFIED'}`,
      `Montant declare: ${session.declaredCash !== undefined ? `${session.declaredCash} TND` : 'N/D'}`,
      `Note cloture: ${session.closeNote || '-'}`,
      session.legacySnapshot ? 'AVERTISSEMENT: Snapshot historique partiel (metriques N/D).' : `Factures liees (sessionId): ${invList.length} | Vendu: ${detail.totalSold} TND | Encaisse: ${detail.totalCollected} TND | Reste: ${detail.remainingToCollect} TND`,
      ...invList.slice(0, 12).map((i) => `- FAC ${i.numeroFacture || i.id} | ${i.statut} | TTC ${i.netAEncaisser ?? i.montantTTC} TND | Paye ${i.montantPaye ?? 0} TND`),
      ...payList.slice(0, 12).map((p) => `- PAY ${p.numeroFacture || p.invoiceId} | ${p.modePaiement} | ${p.montant} TND`),
    ];
    const pdfBuf = buildMinimalPdf(pdfLines, 595, 842);
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="rapport-session-${session.id}.pdf"`,
      'Content-Length': pdfBuf.length,
    });
    return res.end(pdfBuf);
  }

  // Admin daily sessions
  if (pathname === '/admin/daily-sessions/presence-summary' && method === 'GET') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized' });
    if (auth.role !== 'ADMIN') return sendJson(res, 403, { error: 'Forbidden', message: 'Réservé aux administrateurs.' });
    const agents = state.users.filter((u) => u.role === 'AGENT');
    return sendJson(res, 200, {
      agentsPresent: state.sessions.filter((s) => s.status === 'OPEN').length,
      activeAgents: state.sessions.filter((s) => s.status === 'OPEN').length,
      agentsAbsent: Math.max(0, agents.length - state.sessions.filter((s) => s.status === 'OPEN').length),
      agentsSuspended: 0,
      sessionsOpened: state.sessions.filter((s) => s.status === 'OPEN').length,
      sessionsOpen: state.sessions.filter((s) => s.status === 'OPEN').length,
      sessionsScheduledToday: state.sessions.filter((s) => s.status === 'SCHEDULED').length,
      sessionsClosedToday: state.sessions.filter((s) => s.status === 'CLOSED').length,
      sessionsAutoClosed: state.sessions.filter((s) => !!s.autoClosed).length,
      totalAgents: agents.length,
    });
  }

  if (pathname === '/admin/daily-sessions' && method === 'GET') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized' });
    if (auth.role !== 'ADMIN') return sendJson(res, 403, { error: 'Forbidden', message: 'Supervision multi-agents réservée aux administrateurs.' });
    const status = String(query.get('status') || '').toUpperCase();
    const presence = String(query.get('presenceStatus') || '').toUpperCase();
    const agentId = String(query.get('agentId') || '').trim();
    const periodFiltered = filterBySessionPeriod(state.sessions, query.get('period'), query.get('dateFrom'), query.get('dateTo'));
    const filtered = periodFiltered.filter((s) => {
      if (status && status !== 'ALL' && s.status !== status) return false;
      if (presence && String(s.presenceStatus || '').toUpperCase() !== presence) return false;
      if (agentId && s.agentId !== agentId) return false;
      return true;
    });
    const paged = paginate(filtered, query.get('page'), query.get('size') || query.get('pageSize') || 20);
    return sendJson(res, 200, { ...paged, summary: buildSessionsSummary(state.sessions) });
  }

  if (pathname === '/admin/daily-sessions' && method === 'POST') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized' });
    if (auth.role !== 'ADMIN') return sendJson(res, 403, { error: 'Forbidden' });
    return readJsonBody(req).then((body) => {
      const targetUser = state.users.find((u) => u.id === body.agentId);
      const created = {
        id: `sess-${randomUUID().slice(0, 6)}`,
        agentId: body.agentId,
        agentName: targetUser?.fullName || body.agentId,
        sessionDate: String(body.scheduledStart || nowIso()).slice(0, 10),
        status: 'SCHEDULED',
        presenceStatus: 'ABSENT',
        autoClosed: false,
        legacySnapshot: false,
        scheduledStart: body.scheduledStart || null,
        scheduledEnd: body.scheduledEnd || null,
        openedAt: null,
        closedAt: null,
        notes: body.notes || '',
        salesInvoiceCount: 0,
        paymentCount: 0,
        returnCount: 0,
        stockTransferCount: 0,
        totalRevenue: 0,
        cashStatus: 'UNVERIFIED',
      };
      state.sessions.unshift(created);
      return sendJson(res, 201, created);
    });
  }

  const adminSessionActionMatch = pathname.match(/^\/admin\/daily-sessions\/([^/]+)\/(close|cancel)$/);
  if (adminSessionActionMatch && method === 'POST') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized' });
    if (auth.role !== 'ADMIN') return sendJson(res, 403, { error: 'Forbidden' });
    const session = state.sessions.find((s) => s.id === adminSessionActionMatch[1]);
    if (!session) return sendJson(res, 404, { message: 'Session non trouvée.' });
    if (adminSessionActionMatch[2] === 'close') {
      session.status = 'CLOSED';
      session.closedAt = nowIso();
    } else {
      session.status = 'CANCELLED';
      session.cancelledAt = nowIso();
    }
    return sendJson(res, 200, session);
  }

  const adminSessionDetailMatch = pathname.match(/^\/admin\/daily-sessions\/([^/]+)$/);
  if (adminSessionDetailMatch && method === 'GET') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized' });
    if (auth.role !== 'ADMIN') return sendJson(res, 403, { error: 'Forbidden' });
    const session = state.sessions.find((s) => s.id === adminSessionDetailMatch[1]);
    return session ? sendJson(res, 200, buildSessionDetail(session)) : sendJson(res, 404, { message: 'Session non trouvée.' });
  }

  // Agent daily sessions (strictly isolated to authenticated agent)
  if (pathname === '/agent/daily-sessions/current' && method === 'GET') {
    const active = auth.user
      ? state.sessions.find((s) => s.agentId === auth.user.id && s.status === 'OPEN') || null
      : null;
    return sendJson(res, 200, active);
  }

  if (pathname === '/agent/daily-sessions/overview' && method === 'GET') {
    const mine = auth.user ? state.sessions.filter((s) => s.agentId === auth.user.id) : [];
    const active = mine.find((s) => s.status === 'OPEN') || null;
    const todayKey = nowIso().slice(0, 10);
    return sendJson(res, 200, {
      activeSession: active,
      upcomingSessions: mine.filter((s) => s.status === 'SCHEDULED'),
      todaySessions: mine.filter((s) => s.sessionDate === todayKey),
      recentSessions: mine.slice(0, 10),
      summary: buildSessionsSummary(mine),
      todaySales: {
        count: active?.salesInvoiceCount || 0,
        revenue: active?.totalRevenue || 0,
        totalTtc: active?.totalSalesAmount || 0,
      },
    });
  }

  if (pathname === '/agent/daily-sessions/history' && method === 'GET') {
    const mine = auth.role === 'ADMIN'
      ? state.sessions
      : auth.user
        ? state.sessions.filter((s) => s.agentId === auth.user.id)
        : [];
    const status = String(query.get('status') || '').toUpperCase();
    const periodFiltered = filterBySessionPeriod(mine, query.get('period'), query.get('dateFrom'), query.get('dateTo'));
    const filtered = periodFiltered.filter((s) => !status || status === 'ALL' || s.status === status);
    const paged = paginate(filtered, query.get('page'), query.get('size') || query.get('pageSize') || 20);
    return sendJson(res, 200, { ...paged, summary: buildSessionsSummary(mine) });
  }

  if (pathname === '/agent/daily-sessions/open' && method === 'POST') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized' });
    return readJsonBody(req).then((body) => {
      const existing = state.sessions.find((s) => s.agentId === auth.user.id && s.status === 'OPEN');
      if (existing) return sendJson(res, 200, existing);
      if (body.scheduledSessionId) {
        const sched = state.sessions.find((s) => s.id === body.scheduledSessionId && s.agentId === auth.user.id);
        if (sched && sched.status === 'CLOSED') {
          return sendJson(res, 409, { error: 'SESSION_CLOSED', message: 'Une session clôturée ne peut pas être rouverte.' });
        }
        if (sched && sched.status === 'SCHEDULED') {
          sched.status = 'OPEN';
          sched.presenceStatus = 'PRESENT';
          sched.openedAt = nowIso();
          state.audits.unshift({
            id: `aud-${randomUUID().slice(0, 8)}`,
            timestamp: nowIso(),
            action: 'SESSION_OPENED',
            category: 'SESSIONS',
            entityType: 'SESSION',
            entityId: sched.id,
            reference: sched.id,
            userId: auth.user.id,
            user: auth.user.fullName,
            role: auth.role,
            result: 'SUCCESS',
            details: `Ouverture de la session planifiée ${sched.id}`,
            partial: false,
          });
          return sendJson(res, 200, sched);
        }
      }
      const created = {
        id: `sess-${randomUUID().slice(0, 6)}`,
        agentId: auth.user.id,
        agentName: auth.user.fullName,
        sessionDate: nowIso().slice(0, 10),
        status: 'OPEN',
        presenceStatus: 'PRESENT',
        autoClosed: false,
        legacySnapshot: false,
        openedAt: nowIso(),
        closedAt: null,
        openingCash: 0,
        currentCash: 0,
        cashStatus: 'UNVERIFIED',
        salesInvoiceCount: 0,
        paymentCount: 0,
        returnCount: 0,
        stockTransferCount: 0,
        totalSalesAmount: 0,
        totalRevenue: 0,
        remainingToCollect: 0,
      };
      state.sessions.unshift(created);
      state.audits.unshift({
        id: `aud-${randomUUID().slice(0, 8)}`,
        timestamp: nowIso(),
        action: 'SESSION_OPENED',
        category: 'SESSIONS',
        entityType: 'SESSION',
        entityId: created.id,
        reference: created.id,
        userId: auth.user.id,
        user: auth.user.fullName,
        role: auth.role,
        result: 'SUCCESS',
        details: `Ouverture d’une nouvelle session ${created.id}`,
        partial: false,
      });
      return sendJson(res, 201, created);
    });
  }

  if (pathname === '/agent/daily-sessions/close' && method === 'POST') {
    if (!auth.authenticated) return sendJson(res, 401, { error: 'Unauthorized' });
    return readJsonBody(req).then((body) => {
      const existing = state.sessions.find((s) => s.agentId === auth.user.id && s.status === 'OPEN');
      if (!existing) return sendJson(res, 404, { message: 'Aucune session ouverte.' });
      existing.status = 'CLOSED';
      existing.closedAt = nowIso();
      existing.closeNote = body.closeNote || existing.closeNote;
      if (body.declaredCash !== undefined && body.declaredCash !== null && Number.isFinite(Number(body.declaredCash))) {
        existing.declaredCash = Number(body.declaredCash);
      }
      state.audits.unshift({
        id: `aud-${randomUUID().slice(0, 8)}`,
        timestamp: nowIso(),
        action: 'SESSION_CLOSED',
        category: 'SESSIONS',
        entityType: 'SESSION',
        entityId: existing.id,
        reference: existing.id,
        userId: auth.user.id,
        user: auth.user.fullName,
        role: auth.role,
        result: 'SUCCESS',
        details: `Clôture de la session ${existing.id}${existing.declaredCash !== undefined ? ` — déclaré: ${existing.declaredCash} TND` : ''}`,
        partial: false,
      });
      return sendJson(res, 200, existing);
    });
  }

  const agentSessionDetailMatch = pathname.match(/^\/agent\/daily-sessions\/([^/]+)$/);
  if (agentSessionDetailMatch && method === 'GET') {
    const session = state.sessions.find((s) => s.id === agentSessionDetailMatch[1]);
    if (!session) return sendJson(res, 404, { message: 'Session non trouvée.' });
    if (auth.role === 'AGENT' && auth.user && session.agentId !== auth.user.id) {
      return sendJson(res, 403, { error: 'Forbidden', message: 'Accès interdit à la session d’un autre agent.' });
    }
    return sendJson(res, 200, buildSessionDetail(session));
  }

  if (pathname.includes('daily-session')) {
    const mine = auth.role === 'AGENT' && auth.user
      ? state.sessions.filter((s) => s.agentId === auth.user.id)
      : state.sessions;
    if (pathname.endsWith('/current') || pathname.endsWith('/active')) {
      return sendJson(res, 200, mine.find((s) => s.status === 'OPEN') || null);
    }
    return sendJson(res, 200, paginate(mine, query.get('page'), query.get('pageSize')));
  }

  // --- Notifications & safe defaults for secondary routes ---
  if (pathname.startsWith('/notifications')) {
    return sendJson(res, 200, method === 'GET' ? [] : { ok: true });
  }
  if (pathname.startsWith('/charts')) {
    return sendJson(res, 200, {
      stockChart: { labels: ['En stock', 'Stock faible', 'Rupture'], datasets: [{ data: [3, 1, 1], backgroundColor: ['#059669', '#d97706', '#dc2626'] }] },
      invoiceChart: { labels: ['Payées', 'En attente'], datasets: [{ data: [1, 1], backgroundColor: ['#059669', '#d97706'] }] },
      revenueChart: { labels: ['J-6', 'J-5', 'J-4', 'J-3', 'J-2', 'J-1', 'Aujourd’hui'], datasets: [{ label: 'CA', data: [180, 240, 195, 310, 265, 340, 363], borderColor: '#1d4ed8', backgroundColor: 'rgba(29,78,216,0.12)' }] },
      topProductsChart: { labels: state.products.slice(0, 4).map((p) => p.nom), datasets: [{ label: 'Ventes', data: [24, 19, 14, 9], backgroundColor: '#1d4ed8' }], insights: [] },
      appliedPeriod: query.get('period') || 'MONTH',
    });
  }

  if (method === 'GET') {
    return sendJson(res, 200, paginate([], query.get('page'), query.get('pageSize')));
  }

  return sendJson(res, 501, { error: 'Not yet migrated', path: pathname });
}

function serveStatic(req, res, parsedUrl) {
  let reqPath = decodeURIComponent(parsedUrl.pathname);
  if (reqPath === '/') reqPath = '/index.html';

  const safePath = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(DIST_DIR, safePath);

  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (parsedUrl.pathname.startsWith('/api/')) {
    return handleApi(req, res, parsedUrl);
  }
  return serveStatic(req, res, parsedUrl);
});

server.listen(PORT, HOST, () => {
  console.log(`[server] Stock Manager Processor Lite running at http://${HOST}:${PORT}`);
});
