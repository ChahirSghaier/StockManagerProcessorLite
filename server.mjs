import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const DIST_DIR = path.join(__dirname, 'MyStocky', 'dist', 'my-stocky', 'browser');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

// In-memory stub store (replaces Java/Spring Boot + SQLite backend in Node.js preview)
const nowIso = () => new Date().toISOString();
const uid = (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const sessions = new Map();

const state = {
  setupCompleted: true,
  company: {
    companyName: 'SMP Lite Demo Store',
    storeName: 'Magasin Principal',
    address: 'Avenue Habib Bourguiba, Tunis',
    phone: '+216 71 000 000',
    email: 'contact@smplite.local',
    vatRate: 19,
    currency: 'TND',
    currencyDecimals: 3,
    country: 'TN',
    language: 'fr',
  },
  users: [
    {
      id: 'user-admin',
      username: 'admin',
      fullName: 'Administrateur',
      email: 'admin@smplite.local',
      role: 'ADMIN',
      preferredLanguage: 'fr',
      gender: 'MALE',
      active: true,
      createdAt: '2026-01-01T08:00:00.000Z',
    },
    {
      id: 'user-agent',
      username: 'agent',
      fullName: 'Agent Caisse',
      email: 'agent@smplite.local',
      role: 'AGENT',
      preferredLanguage: 'fr',
      gender: 'FEMALE',
      active: true,
      createdAt: '2026-01-05T08:00:00.000Z',
    },
  ],
  locations: [
    {
      id: 'loc-mag',
      code: 'MAG-01',
      label: 'Magasin Principal',
      type: 'MAGASIN',
      kind: 'SALES',
      active: true,
      isDefault: true,
      parentCode: null,
      path: 'MAG-01',
    },
    {
      id: 'loc-ent',
      code: 'ENT-01',
      label: 'Entrepôt Central',
      type: 'ENTREPOT',
      kind: 'STORAGE',
      active: true,
      isDefault: false,
      parentCode: null,
      path: 'ENT-01',
    },
    {
      id: 'loc-ray-a',
      code: 'RAY-A',
      label: 'Rayon A',
      type: 'RAYON',
      kind: 'SHELF',
      active: true,
      isDefault: false,
      parentCode: 'MAG-01',
      path: 'MAG-01 / RAY-A',
    },
  ],
  categories: [
    {
      id: 'cat-1',
      nom: 'Alimentation',
      description: 'Produits alimentaires de base et épicerie',
      icon: 'basket',
      parentId: null,
      actif: true,
      couleur: '#2563eb',
      nombreProduits: 0,
      nombreProduitsTotal: 0,
      valeurStockTotal: 0,
      valeurCommercialeTotal: 0,
      dateCreation: '2026-01-10T09:00:00.000Z',
      dateModification: '2026-02-01T09:00:00.000Z',
    },
    {
      id: 'cat-1a',
      nom: 'Huiles & Condiments',
      description: 'Huiles végétales, olive vierge et assaisonnements',
      icon: 'basket',
      parentId: 'cat-1',
      actif: true,
      couleur: '#16a34a',
      nombreProduits: 0,
      nombreProduitsTotal: 0,
      valeurStockTotal: 0,
      valeurCommercialeTotal: 0,
      dateCreation: '2026-01-11T09:00:00.000Z',
      dateModification: '2026-02-02T09:00:00.000Z',
    },
    {
      id: 'cat-1b',
      nom: 'Épicerie sucrée',
      description: 'Sucre, confitures et ingrédients secs',
      icon: 'basket',
      parentId: 'cat-1',
      actif: true,
      couleur: '#d97706',
      nombreProduits: 0,
      nombreProduitsTotal: 0,
      valeurStockTotal: 0,
      valeurCommercialeTotal: 0,
      dateCreation: '2026-01-11T10:00:00.000Z',
      dateModification: '2026-02-02T10:00:00.000Z',
    },
    {
      id: 'cat-2',
      nom: 'Boissons',
      description: 'Eaux minérales, jus et rafraîchissements',
      icon: 'water',
      parentId: null,
      actif: true,
      couleur: '#0284c7',
      nombreProduits: 0,
      nombreProduitsTotal: 0,
      valeurStockTotal: 0,
      valeurCommercialeTotal: 0,
      dateCreation: '2026-01-12T09:00:00.000Z',
      dateModification: '2026-02-01T09:00:00.000Z',
    },
    {
      id: 'cat-2a',
      nom: 'Eaux & Jus',
      description: 'Packs d’eau minérale et jus de fruits',
      icon: 'water',
      parentId: 'cat-2',
      actif: true,
      couleur: '#0ea5e9',
      nombreProduits: 0,
      nombreProduitsTotal: 0,
      valeurStockTotal: 0,
      valeurCommercialeTotal: 0,
      dateCreation: '2026-01-13T09:00:00.000Z',
      dateModification: '2026-02-01T09:00:00.000Z',
    },
    {
      id: 'cat-3',
      nom: 'Hygiène & Maison',
      description: 'Entretien ménager et produits d’hygiène',
      icon: 'sparkles',
      parentId: null,
      actif: true,
      couleur: '#7c3aed',
      nombreProduits: 0,
      nombreProduitsTotal: 0,
      valeurStockTotal: 0,
      valeurCommercialeTotal: 0,
      dateCreation: '2026-01-15T09:00:00.000Z',
      dateModification: '2026-02-01T09:00:00.000Z',
    },
    {
      id: 'cat-4',
      nom: 'Emballages & Consommables',
      description: 'Catégorie vide dédiée aux futurs consommables d’expédition',
      icon: 'cube',
      parentId: null,
      actif: false,
      couleur: '#64748b',
      nombreProduits: 0,
      nombreProduitsTotal: 0,
      valeurStockTotal: 0,
      valeurCommercialeTotal: 0,
      dateCreation: '2026-01-20T09:00:00.000Z',
      dateModification: '2026-02-01T09:00:00.000Z',
    },
  ],
  catalogBrands: [
    { id: 'brand-1', code: 'CHO', name: 'Terra Delyssa', country: 'TN' },
    { id: 'brand-2', code: 'CTA', name: 'Cristal Tunisien', country: 'TN' },
    { id: 'brand-3', code: 'SAF', name: 'Safia', country: 'TN' },
    { id: 'brand-4', code: 'OMO', name: 'Omo Pro', country: 'FR' },
    { id: 'brand-5', code: 'BSH', name: 'Bosch Pro', country: 'DE' },
  ],
  catalogAttributes: [
    { id: 'attr-1', code: 'brand', label: 'Marque', type: 'TEXT', unit: '', sector: 'COMMON', options: [] },
    { id: 'attr-2', code: 'manufacturerRef', label: 'Réf. fabricant', type: 'TEXT', unit: '', sector: 'COMMON', options: [] },
    { id: 'attr-3', code: 'volume', label: 'Volume / Poids', type: 'TEXT', unit: '', sector: 'COMMON', options: [] },
    { id: 'attr-4', code: 'origin', label: 'Origine', type: 'SELECT', unit: '', sector: 'COMMON', options: ['Tunisie', 'France', 'Italie', 'Allemagne'] },
    { id: 'attr-5', code: 'material', label: 'Matière', type: 'TEXT', unit: '', sector: 'QUINCAILLERIE', options: [] },
  ],
  products: [
    {
      id: 'prod-1',
      sku: 'AL-001',
      nom: 'Huile d’olive vierge 1L',
      description: 'Huile d’olive extra vierge première pression à froid, bouteille en verre ambré.',
      categorie: 'Huiles & Condiments',
      categorieId: 'cat-1a',
      brandId: 'brand-1',
      prixVente: 24.5,
      stockTotal: 48,
      valeurStock: 912.0,
      valeurCommerciale: 1176.0,
      statut: 'DISPONIBLE',
      actif: true,
      codeBarres: '6191000000012',
      taxCode: 'TVA_19',
      taxName: 'TVA 19%',
      attributs: { brand: 'Terra Delyssa', manufacturerRef: 'TD-EVOO-1000', oemRef: 'OEM-HO-1L', supplierRef: 'FRN-0142', volume: '1 L', origin: 'Tunisie' },
      references: [
        { id: 'ref-1a', type: 'INTERNAL', code: 'AL-001', brandOrSource: 'SMP Lite', isPrimary: true, notes: 'Référence interne' },
        { id: 'ref-1b', type: 'SUPPLIER', code: 'FRN-0142', brandOrSource: 'Huilerie du Sahel', isPrimary: false, notes: 'Code tarif fournisseur' },
        { id: 'ref-1c', type: 'EAN', code: '6191000000012', brandOrSource: 'GS1', isPrimary: false, notes: 'EAN-13' },
      ],
      compatibilities: [],
      sectors: ['QUINCAILLERIE'],
      fournisseurs: [{ name: 'Huilerie du Sahel', code: 'FRN-0142', leadTimeDays: 3, lastPurchasePrice: 19.0 }],
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 48,
          statut: 'DISPONIBLE',
          localisation: 'MAG-01',
          quantitesParLocalisation: { 'MAG-01': 18, 'ENT-01': 30 },
        },
      },
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12, factorToBase: 12 }],
        availableUnits: ['PIECE', 'CARTON'],
        salesAllowedUnits: ['PIECE', 'CARTON'],
        defaultSaleUnit: 'PIECE',
        salePrices: { PIECE: 24.5, CARTON: 288.0 },
        purchasePrices: { PIECE: 19.0, CARTON: 222.0 },
        currencyCode: 'TND',
        conditioningSummary: ['1 Carton = 12 Pièces'],
      },
      pricing: {
        prixAchat: 19.0,
        prixAchatHt: 19.0,
        prixVente: 24.5,
        prixVenteTaxe: 24.5,
        margePercentage: 28.9,
        tvaApplicable: true,
        tauxTva: 19,
        devise: 'TND',
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    },
    {
      id: 'prod-2',
      sku: 'AL-002',
      nom: 'Sucre raffiné 1kg',
      description: 'Paquet de sucre blanc cristallisé qualité supérieure.',
      categorie: 'Épicerie sucrée',
      categorieId: 'cat-1b',
      brandId: 'brand-2',
      prixVente: 2.1,
      stockTotal: 220,
      valeurStock: 396.0,
      valeurCommerciale: 462.0,
      statut: 'DISPONIBLE',
      actif: true,
      codeBarres: '6191000000029',
      taxCode: 'TVA_7',
      taxName: 'TVA 7%',
      attributs: { brand: 'Cristal Tunisien', manufacturerRef: 'CT-SUC-1KG', supplierRef: 'FRN-0088', volume: '1 kg', origin: 'Tunisie' },
      references: [
        { id: 'ref-2a', type: 'INTERNAL', code: 'AL-002', brandOrSource: 'SMP Lite', isPrimary: true, notes: '' },
        { id: 'ref-2b', type: 'SUPPLIER', code: 'FRN-0088', brandOrSource: 'Tunisie Sucre', isPrimary: false, notes: '' },
      ],
      compatibilities: [],
      sectors: ['QUINCAILLERIE'],
      fournisseurs: [{ name: 'Tunisie Sucre', code: 'FRN-0088', leadTimeDays: 2, lastPurchasePrice: 1.8 }],
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 220,
          statut: 'DISPONIBLE',
          localisation: 'MAG-01',
          quantitesParLocalisation: { 'MAG-01': 100, 'ENT-01': 120 },
        },
      },
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'PAQUET', toUnit: 'PIECE', factor: 10, factorToBase: 10 }],
        availableUnits: ['PIECE', 'PAQUET'],
        salesAllowedUnits: ['PIECE', 'PAQUET'],
        defaultSaleUnit: 'PIECE',
        salePrices: { PIECE: 2.1, PAQUET: 20.5 },
        purchasePrices: { PIECE: 1.8, PAQUET: 17.5 },
        currencyCode: 'TND',
        conditioningSummary: ['1 Paquet = 10 Pièces'],
      },
      pricing: {
        prixAchat: 1.8,
        prixAchatHt: 1.8,
        prixVente: 2.1,
        prixVenteTaxe: 2.1,
        margePercentage: 16.7,
        tvaApplicable: true,
        tauxTva: 7,
        devise: 'TND',
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    },
    {
      id: 'prod-3',
      sku: 'BO-001',
      nom: 'Eau minérale 1.5L (Pack de 6)',
      description: 'Pack de 6 bouteilles d’eau minérale naturelle.',
      categorie: 'Eaux & Jus',
      categorieId: 'cat-2a',
      brandId: 'brand-3',
      prixVente: 5.4,
      stockTotal: 85,
      valeurStock: 357.0,
      valeurCommerciale: 459.0,
      statut: 'DISPONIBLE',
      actif: true,
      codeBarres: '6191000000036',
      taxCode: 'TVA_19',
      taxName: 'TVA 19%',
      attributs: { brand: 'Safia', manufacturerRef: 'SAF-150-P6', volume: '6 × 1.5 L', origin: 'Tunisie' },
      references: [
        { id: 'ref-3a', type: 'INTERNAL', code: 'BO-001', brandOrSource: 'SMP Lite', isPrimary: true, notes: '' },
        { id: 'ref-3b', type: 'EAN', code: '6191000000036', brandOrSource: 'GS1', isPrimary: false, notes: '' },
      ],
      compatibilities: [],
      sectors: ['QUINCAILLERIE'],
      fournisseurs: [{ name: 'Distribution Eaux Tunisie', code: 'FRN-0201', leadTimeDays: 1, lastPurchasePrice: 4.2 }],
      stock: {
        PAQUET: {
          unite: 'PAQUET',
          quantiteActuelle: 85,
          statut: 'DISPONIBLE',
          localisation: 'RAY-A',
          quantitesParLocalisation: { 'RAY-A': 35, 'ENT-01': 50 },
        },
      },
      unitHierarchy: {
        baseUnit: 'PAQUET',
        baseUnitLabel: 'Paquet',
        rules: [{ fromUnit: 'PALETTE', toUnit: 'PAQUET', factor: 84, factorToBase: 84 }],
        availableUnits: ['PAQUET', 'PALETTE'],
        salesAllowedUnits: ['PAQUET', 'PALETTE'],
        defaultSaleUnit: 'PAQUET',
        salePrices: { PAQUET: 5.4, PALETTE: 440.0 },
        purchasePrices: { PAQUET: 4.2, PALETTE: 345.0 },
        currencyCode: 'TND',
        conditioningSummary: ['1 Palette = 84 Paquets'],
      },
      pricing: {
        prixAchat: 4.2,
        prixAchatHt: 4.2,
        prixVente: 5.4,
        prixVenteTaxe: 5.4,
        margePercentage: 28.6,
        tvaApplicable: true,
        tauxTva: 19,
        devise: 'TND',
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    },
    {
      id: 'prod-4',
      sku: 'HY-001',
      nom: 'Lessive liquide 2L',
      description: 'Lessive concentrée professionnelle pour linge couleur.',
      categorie: 'Hygiène & Maison',
      categorieId: 'cat-3',
      brandId: 'brand-4',
      prixVente: 14.9,
      stockTotal: 6,
      valeurStock: 66.0,
      valeurCommerciale: 89.4,
      statut: 'STOCK_FAIBLE',
      actif: true,
      codeBarres: '6191000000043',
      taxCode: 'TVA_19',
      taxName: 'TVA 19%',
      attributs: { brand: 'Omo Pro', manufacturerRef: 'OMO-LIQ-2L', supplierRef: 'FRN-0311', volume: '2 L', origin: 'France' },
      references: [
        { id: 'ref-4a', type: 'INTERNAL', code: 'HY-001', brandOrSource: 'SMP Lite', isPrimary: true, notes: '' },
        { id: 'ref-4b', type: 'OEM', code: 'OMO-LIQ-2L', brandOrSource: 'Unilever Pro', isPrimary: false, notes: 'Réf fabricant' },
      ],
      compatibilities: [],
      sectors: ['INDUSTRIAL'],
      fournisseurs: [{ name: 'ProHygiène Distribution', code: 'FRN-0311', leadTimeDays: 4, lastPurchasePrice: 11.0 }],
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 6,
          statut: 'STOCK_FAIBLE',
          localisation: 'MAG-01',
          quantitesParLocalisation: { 'MAG-01': 6 },
        },
      },
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [],
        availableUnits: ['PIECE'],
        salesAllowedUnits: ['PIECE'],
        defaultSaleUnit: 'PIECE',
        salePrices: { PIECE: 14.9 },
        purchasePrices: { PIECE: 11.0 },
        currencyCode: 'TND',
        conditioningSummary: [],
      },
      pricing: {
        prixAchat: 11.0,
        prixAchatHt: 11.0,
        prixVente: 14.9,
        prixVenteTaxe: 14.9,
        margePercentage: 35.5,
        tvaApplicable: true,
        tauxTva: 19,
        devise: 'TND',
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    },
    {
      id: 'prod-5',
      sku: 'AL-003',
      nom: 'Huile de tournesol raffinée 5L',
      description: 'Bidon alimentaire 5L pour restauration et commerces.',
      categorie: 'Huiles & Condiments',
      categorieId: 'cat-1a',
      brandId: 'brand-1',
      prixVente: 18.75,
      stockTotal: 32,
      valeurStock: 480.0,
      valeurCommerciale: 600.0,
      statut: 'DISPONIBLE',
      actif: true,
      codeBarres: '6191000000050',
      taxCode: 'TVA_19',
      taxName: 'TVA 19%',
      attributs: { brand: 'Terra Delyssa', manufacturerRef: 'TD-SUN-5000', volume: '5 L', origin: 'Tunisie' },
      references: [
        { id: 'ref-5a', type: 'INTERNAL', code: 'AL-003', brandOrSource: 'SMP Lite', isPrimary: true, notes: '' },
      ],
      compatibilities: [],
      sectors: ['QUINCAILLERIE'],
      fournisseurs: [{ name: 'Huilerie du Sahel', code: 'FRN-0142', leadTimeDays: 3, lastPurchasePrice: 15.0 }],
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 32,
          statut: 'DISPONIBLE',
          localisation: 'ENT-01',
          quantitesParLocalisation: { 'MAG-01': 12, 'ENT-01': 20 },
        },
      },
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 4, factorToBase: 4 }],
        availableUnits: ['PIECE', 'CARTON'],
        salesAllowedUnits: ['PIECE', 'CARTON'],
        defaultSaleUnit: 'PIECE',
        salePrices: { PIECE: 18.75, CARTON: 72.0 },
        purchasePrices: { PIECE: 15.0, CARTON: 58.0 },
        currencyCode: 'TND',
        conditioningSummary: ['1 Carton = 4 Pièces'],
      },
      pricing: {
        prixAchat: 15.0,
        prixAchatHt: 15.0,
        prixVente: 18.75,
        prixVenteTaxe: 18.75,
        margePercentage: 25.0,
        tvaApplicable: true,
        tauxTva: 19,
        devise: 'TND',
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    },
    {
      id: 'prod-6',
      sku: 'BO-002',
      nom: 'Jus d’orange naturel 1L',
      description: 'Brique de jus d’orange sans sucres ajoutés.',
      categorie: 'Eaux & Jus',
      categorieId: 'cat-2a',
      brandId: 'brand-3',
      prixVente: 3.9,
      stockTotal: 0,
      valeurStock: 0,
      valeurCommerciale: 0,
      statut: 'RUPTURE',
      actif: true,
      codeBarres: '6191000000067',
      taxCode: 'TVA_19',
      taxName: 'TVA 19%',
      attributs: { brand: 'Safia', manufacturerRef: 'SAF-ORA-1L', volume: '1 L', origin: 'Tunisie' },
      references: [
        { id: 'ref-6a', type: 'INTERNAL', code: 'BO-002', brandOrSource: 'SMP Lite', isPrimary: true, notes: '' },
      ],
      compatibilities: [],
      sectors: ['QUINCAILLERIE'],
      fournisseurs: [{ name: 'Distribution Eaux Tunisie', code: 'FRN-0201', leadTimeDays: 2, lastPurchasePrice: 2.95 }],
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 0,
          statut: 'RUPTURE',
          localisation: 'RAY-A',
          quantitesParLocalisation: { 'RAY-A': 0 },
        },
      },
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12, factorToBase: 12 }],
        availableUnits: ['PIECE', 'CARTON'],
        salesAllowedUnits: ['PIECE', 'CARTON'],
        defaultSaleUnit: 'PIECE',
        salePrices: { PIECE: 3.9, CARTON: 45.0 },
        purchasePrices: { PIECE: 2.95, CARTON: 34.0 },
        currencyCode: 'TND',
        conditioningSummary: ['1 Carton = 12 Pièces'],
      },
      pricing: {
        prixAchat: 2.95,
        prixAchatHt: 2.95,
        prixVente: 3.9,
        prixVenteTaxe: 3.9,
        margePercentage: 32.2,
        tvaApplicable: true,
        tauxTva: 19,
        devise: 'TND',
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    },
    {
      id: 'prod-7',
      sku: 'HY-002',
      nom: 'Détergent multi-surfaces 5L',
      description: 'Solution désinfectante sans rinçage pour sols et plans de travail.',
      categorie: 'Hygiène & Maison',
      categorieId: 'cat-3',
      brandId: 'brand-4',
      prixVente: 22.0,
      stockTotal: 19,
      valeurStock: 313.5,
      valeurCommerciale: 418.0,
      statut: 'DISPONIBLE',
      actif: true,
      codeBarres: '6191000000074',
      taxCode: 'TVA_19',
      taxName: 'TVA 19%',
      attributs: { brand: 'Omo Pro', manufacturerRef: 'OMO-MS-5L', supplierRef: 'FRN-0318', volume: '5 L', origin: 'France' },
      references: [
        { id: 'ref-7a', type: 'INTERNAL', code: 'HY-002', brandOrSource: 'SMP Lite', isPrimary: true, notes: '' },
        { id: 'ref-7b', type: 'AFTERMARKET', code: 'MS-PRO-5000', brandOrSource: 'ProClean', isPrimary: false, notes: 'Équivalence directe' },
      ],
      compatibilities: [],
      sectors: ['INDUSTRIAL', 'CONSTRUCTION'],
      fournisseurs: [{ name: 'ProHygiène Distribution', code: 'FRN-0311', leadTimeDays: 4, lastPurchasePrice: 16.5 }],
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 19,
          statut: 'DISPONIBLE',
          localisation: 'ENT-01',
          quantitesParLocalisation: { 'MAG-01': 7, 'ENT-01': 12 },
        },
      },
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [],
        availableUnits: ['PIECE'],
        salesAllowedUnits: ['PIECE'],
        defaultSaleUnit: 'PIECE',
        salePrices: { PIECE: 22.0 },
        purchasePrices: { PIECE: 16.5 },
        currencyCode: 'TND',
        conditioningSummary: [],
      },
      pricing: {
        prixAchat: 16.5,
        prixAchatHt: 16.5,
        prixVente: 22.0,
        prixVenteTaxe: 22.0,
        margePercentage: 33.3,
        tvaApplicable: true,
        tauxTva: 19,
        devise: 'TND',
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    },
    {
      id: 'prod-8',
      sku: 'AL-004',
      nom: 'Farine pâtissière T45 1kg',
      description: 'Farine fine tamisée spéciale boulangerie et pâtisserie.',
      categorie: 'Alimentation',
      categorieId: 'cat-1',
      brandId: 'brand-2',
      prixVente: 1.95,
      stockTotal: 5,
      valeurStock: 7.5,
      valeurCommerciale: 9.75,
      statut: 'STOCK_FAIBLE',
      actif: true,
      codeBarres: '6191000000081',
      taxCode: 'TVA_7',
      taxName: 'TVA 7%',
      attributs: { brand: 'Cristal Tunisien', manufacturerRef: 'CT-FAR-T45', volume: '1 kg', origin: 'Tunisie' },
      references: [
        { id: 'ref-8a', type: 'INTERNAL', code: 'AL-004', brandOrSource: 'SMP Lite', isPrimary: true, notes: '' },
      ],
      compatibilities: [],
      sectors: ['QUINCAILLERIE'],
      fournisseurs: [{ name: 'Minoterie Centrale', code: 'FRN-0115', leadTimeDays: 2, lastPurchasePrice: 1.5 }],
      stock: {
        PIECE: {
          unite: 'PIECE',
          quantiteActuelle: 5,
          statut: 'STOCK_FAIBLE',
          localisation: 'MAG-01',
          quantitesParLocalisation: { 'MAG-01': 5 },
        },
      },
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [{ fromUnit: 'PAQUET', toUnit: 'PIECE', factor: 10, factorToBase: 10 }],
        availableUnits: ['PIECE', 'PAQUET'],
        salesAllowedUnits: ['PIECE', 'PAQUET'],
        defaultSaleUnit: 'PIECE',
        salePrices: { PIECE: 1.95, PAQUET: 18.9 },
        purchasePrices: { PIECE: 1.5, PAQUET: 14.5 },
        currencyCode: 'TND',
        conditioningSummary: ['1 Paquet = 10 Pièces'],
      },
      pricing: {
        prixAchat: 1.5,
        prixAchatHt: 1.5,
        prixVente: 1.95,
        prixVenteTaxe: 1.95,
        margePercentage: 30.0,
        tvaApplicable: true,
        tauxTva: 7,
        devise: 'TND',
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    },
  ],
  customers: [
    {
      id: 1,
      code: '1234567A',
      fullName: 'Épicerie El Baraka',
      email: 'contact@elbaraka.tn',
      phone: '+216 98 111 222',
      segment: 'VIP',
      loyaltyLevel: 'LOYALTY_GOLD',
      active: true,
      createdAt: '2026-06-15T09:00:00.000Z',
      updatedAt: '2026-12-20T10:30:00.000Z',
    },
    {
      id: 2,
      code: '2345678B',
      fullName: 'Superette Carthage',
      email: 'achats@carthage-market.tn',
      phone: '+216 71 222 333',
      segment: 'WHOLESALE',
      loyaltyLevel: 'LOYALTY_GOLD',
      active: true,
      createdAt: '2026-08-03T10:00:00.000Z',
      updatedAt: '2026-12-18T14:20:00.000Z',
    },
    {
      id: 3,
      code: '3456789C',
      fullName: 'Café Les Berges',
      email: 'gestion@lesberges.tn',
      phone: '+216 55 410 890',
      segment: 'REGULAR',
      loyaltyLevel: 'LOYALTY_SILVER',
      active: true,
      createdAt: '2026-10-12T11:30:00.000Z',
      updatedAt: '2026-12-10T16:10:00.000Z',
    },
    {
      id: 4,
      code: '4567890D',
      fullName: 'Boulangerie Medina',
      email: 'direction@medina-pain.tn',
      phone: '+216 22 654 321',
      segment: 'SILVER',
      loyaltyLevel: 'LOYALTY_BRONZE',
      active: true,
      createdAt: '2026-05-20T08:15:00.000Z',
      updatedAt: '2026-09-02T09:40:00.000Z',
    },
    {
      id: 5,
      code: '5678901E',
      fullName: 'Hôtel Belvédère',
      email: 'economat@belvedere.tn',
      phone: '+216 71 800 900',
      segment: 'GOLD',
      loyaltyLevel: 'LOYALTY_SILVER',
      active: true,
      createdAt: '2026-11-28T13:00:00.000Z',
      updatedAt: '2026-12-22T09:15:00.000Z',
    },
    {
      id: 6,
      code: '6789012F',
      fullName: 'Maison Ben Ali',
      email: 'benali@ancien-client.tn',
      phone: '+216 20 112 233',
      segment: '',
      loyaltyLevel: '',
      active: false,
      createdAt: '2025-11-10T09:00:00.000Z',
      updatedAt: '2026-04-12T17:00:00.000Z',
    },
  ],
  activeDailySession: {
    id: 'sess-demo-001',
    agentId: 'user-admin',
    agentName: 'Administrateur',
    siteId: 'MAG-01',
    sessionDate: new Date().toISOString().slice(0, 10),
    status: 'OPEN',
    presenceStatus: 'PRESENT',
    openedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    salesInvoiceCount: 1,
    paymentCount: 1,
    totalRevenue: 294.0,
    totalSalesAmount: 294.0,
    remainingToCollect: 0,
    linkedCashSessionId: 'cash-demo-001',
    openingCash: 100.0,
    cashStatus: 'UNVERIFIED',
  },
  suppliers: [
    {
      id: 'sup-1',
      name: 'Huilerie du Sahel',
      code: 'FRN-0142',
      matriculeFiscal: '1428901A/P/M/000',
      contactEmail: 'commandes@huilerie-sahel.tn',
      email: 'commandes@huilerie-sahel.tn',
      phone: '+216 73 412 880',
      address: 'Route de Mahdia km 4, Sousse',
      city: 'Sousse',
      paymentTerms: '30 jours fin de mois',
      active: true,
      contacts: [
        { name: 'Mehdi Ben Salah', role: 'Responsable commercial', phone: '+216 73 412 881', email: 'm.bensalah@huilerie-sahel.tn', primary: true },
        { name: 'Sonia Gharbi', role: 'Logistique & expéditions', phone: '+216 73 412 885', email: 'logistique@huilerie-sahel.tn', primary: false },
      ],
      activity: [
        { id: 'sact-1', type: 'SUPPLIER_CREATED', message: 'Fiche fournisseur créée et validée.', timestamp: '2026-01-12T08:30:00.000Z', user: 'admin' },
        { id: 'sact-2', type: 'TERMS_UPDATED', message: 'Conditions commerciales fixées à 30 jours fin de mois.', timestamp: '2026-06-04T11:15:00.000Z', user: 'admin' },
      ],
    },
    {
      id: 'sup-2',
      name: 'Tunisie Sucre',
      code: 'FRN-0088',
      matriculeFiscal: '0883124B/A/M/000',
      contactEmail: 'b2b@tunisiesucre.tn',
      email: 'b2b@tunisiesucre.tn',
      phone: '+216 71 390 120',
      address: 'Zone Industrielle Radès, Ben Arous',
      city: 'Ben Arous',
      paymentTerms: '15 jours net',
      active: true,
      contacts: [
        { name: 'Karim Trabelsi', role: 'Chargé de compte GMS', phone: '+216 71 390 124', email: 'k.trabelsi@tunisiesucre.tn', primary: true },
      ],
      activity: [
        { id: 'sact-3', type: 'SUPPLIER_CREATED', message: 'Fiche fournisseur créée.', timestamp: '2026-01-18T09:00:00.000Z', user: 'admin' },
      ],
    },
    {
      id: 'sup-3',
      name: 'Distribution Eaux Tunisie',
      code: 'FRN-0201',
      matriculeFiscal: '2014450C/P/M/000',
      contactEmail: 'logistique@eauxtunisie.tn',
      email: 'logistique@eauxtunisie.tn',
      phone: '+216 72 288 400',
      address: 'ZI Bouargoub, Nabeul',
      city: 'Nabeul',
      paymentTerms: 'À réception',
      active: true,
      contacts: [
        { name: 'Amira Mansouri', role: 'Coordination livraisons', phone: '+216 72 288 402', email: 'a.mansouri@eauxtunisie.tn', primary: true },
        { name: 'Youssef Khelifi', role: 'Facturation', phone: '+216 72 288 410', email: 'facturation@eauxtunisie.tn', primary: false },
      ],
      activity: [
        { id: 'sact-4', type: 'SUPPLIER_CREATED', message: 'Fiche fournisseur créée.', timestamp: '2026-02-02T10:00:00.000Z', user: 'admin' },
      ],
    },
    {
      id: 'sup-4',
      name: 'ProHygiène Distribution',
      code: 'FRN-0311',
      matriculeFiscal: '3119802D/P/M/000',
      contactEmail: 'adv@prohygiene.tn',
      email: 'adv@prohygiene.tn',
      phone: '+216 71 941 600',
      address: 'Charguia II, Tunis',
      city: 'Tunis',
      paymentTerms: '45 jours fin de mois',
      active: true,
      contacts: [
        { name: 'Nadia Jaziri', role: 'ADV & commandes B2B', phone: '+216 71 941 612', email: 'adv@prohygiene.tn', primary: true },
      ],
      activity: [
        { id: 'sact-5', type: 'SUPPLIER_CREATED', message: 'Fiche fournisseur créée.', timestamp: '2026-03-09T14:20:00.000Z', user: 'admin' },
      ],
    },
    {
      id: 'sup-5',
      name: 'Minoterie Centrale',
      code: 'FRN-0115',
      matriculeFiscal: '1156789E/A/M/000',
      contactEmail: 'ventes@minoterie-centrale.tn',
      email: 'ventes@minoterie-centrale.tn',
      phone: '+216 71 452 310',
      address: 'Zone Industrielle Mégrine, Ben Arous',
      city: 'Mégrine',
      paymentTerms: '30 jours net',
      active: false,
      contacts: [
        { name: 'Walid Hammami', role: 'Direction commerciale', phone: '+216 71 452 311', email: 'ventes@minoterie-centrale.tn', primary: true },
      ],
      activity: [
        { id: 'sact-6', type: 'SUPPLIER_CREATED', message: 'Fiche fournisseur créée.', timestamp: '2025-11-20T09:00:00.000Z', user: 'admin' },
        { id: 'sact-7', type: 'DEACTIVATED', message: 'Fournisseur suspendu temporairement (révision tarifaire).', timestamp: '2026-10-15T16:40:00.000Z', user: 'admin' },
      ],
    },
  ],
  purchaseOrders: [
    {
      id: 'BC-2026-0005',
      supplierId: 'sup-4',
      supplierInvoiceRef: '',
      locationCode: 'ENT-01',
      currency: 'TND',
      status: 'DRAFT',
      expectedDate: '2026-12-30',
      createdAt: '2026-12-24T09:15:00.000Z',
      approvedAt: null,
      closedAt: null,
      createdBy: 'admin',
      lines: [
        {
          productId: 'prod-4',
          productName: 'Lessive liquide 2L',
          productSku: 'HY-004',
          unit: 'PIECE',
          baseUnit: 'PIECE',
          factorToBase: 1,
          orderedQuantity: 24,
          receivedQuantity: 0,
          unitPriceHT: 11.0,
          grossHT: 264.0,
          discountType: null,
          discountValue: null,
          discountAmount: 0,
          netHT: 264.0,
          vatApplicable: true,
          vatRate: 19,
          vatAmount: 50.16,
          totalTTC: 314.16,
          status: 'PENDING',
        },
      ],
      receiptHistory: [],
      events: [
        { id: 'poe-5-1', type: 'CREATED', label: 'Brouillon créé (24 Pièces)', actor: 'admin', timestamp: '2026-12-24T09:15:00.000Z' },
      ],
    },
    {
      id: 'BC-2026-0004',
      supplierId: 'sup-2',
      supplierInvoiceRef: '',
      locationCode: 'MAG-01',
      currency: 'TND',
      status: 'PENDING',
      expectedDate: '2026-12-28',
      createdAt: '2026-12-22T14:20:00.000Z',
      approvedAt: null,
      closedAt: null,
      createdBy: 'admin',
      lines: [
        {
          productId: 'prod-2',
          productName: 'Sucre raffiné 1kg',
          productSku: 'AL-002',
          unit: 'PAQUET',
          baseUnit: 'PIECE',
          factorToBase: 10,
          orderedQuantity: 10,
          receivedQuantity: 0,
          unitPriceHT: 17.5,
          grossHT: 175.0,
          discountType: null,
          discountValue: null,
          discountAmount: 0,
          netHT: 175.0,
          vatApplicable: true,
          vatRate: 7,
          vatAmount: 12.25,
          totalTTC: 187.25,
          status: 'PENDING',
        },
      ],
      receiptHistory: [],
      events: [
        { id: 'poe-4-1', type: 'CREATED', label: 'Brouillon créé', actor: 'admin', timestamp: '2026-12-22T14:20:00.000Z' },
        { id: 'poe-4-2', type: 'SUBMITTED', label: 'Commande soumise pour approbation', actor: 'admin', timestamp: '2026-12-22T15:05:00.000Z' },
      ],
    },
    {
      id: 'BC-2026-0003',
      supplierId: 'sup-3',
      supplierInvoiceRef: 'BL-DET-4410',
      locationCode: 'MAG-01',
      currency: 'TND',
      status: 'APPROVED',
      expectedDate: '2026-12-26',
      createdAt: '2026-12-20T11:00:00.000Z',
      approvedAt: '2026-12-21T08:40:00.000Z',
      closedAt: null,
      createdBy: 'admin',
      lines: [
        {
          productId: 'prod-3',
          productName: 'Eau minérale 1.5L (Pack de 6)',
          productSku: 'BO-003',
          unit: 'PAQUET',
          baseUnit: 'PIECE',
          factorToBase: 6,
          orderedQuantity: 12,
          receivedQuantity: 0,
          unitPriceHT: 4.2,
          grossHT: 50.4,
          discountType: null,
          discountValue: null,
          discountAmount: 0,
          netHT: 50.4,
          vatApplicable: true,
          vatRate: 19,
          vatAmount: 9.576,
          totalTTC: 59.976,
          status: 'PENDING',
        },
      ],
      receiptHistory: [],
      events: [
        { id: 'poe-3-1', type: 'CREATED', label: 'Brouillon créé', actor: 'admin', timestamp: '2026-12-20T11:00:00.000Z' },
        { id: 'poe-3-2', type: 'SUBMITTED', label: 'Commande soumise', actor: 'admin', timestamp: '2026-12-20T16:10:00.000Z' },
        { id: 'poe-3-3', type: 'APPROVED', label: 'Commande approuvée — prête à réceptionner', actor: 'admin', timestamp: '2026-12-21T08:40:00.000Z' },
      ],
    },
    {
      id: 'BC-2026-0002',
      supplierId: 'sup-1',
      supplierInvoiceRef: 'BL-HS-2026-109',
      locationCode: 'ENT-01',
      currency: 'TND',
      status: 'RECEIVING',
      expectedDate: '2026-12-24',
      createdAt: '2026-12-16T08:30:00.000Z',
      approvedAt: '2026-12-16T12:00:00.000Z',
      closedAt: null,
      createdBy: 'admin',
      lines: [
        {
          productId: 'prod-1',
          productName: 'Huile d’olive vierge 1L',
          productSku: 'AL-001',
          unit: 'CARTON',
          baseUnit: 'PIECE',
          factorToBase: 12,
          orderedQuantity: 4,
          receivedQuantity: 2,
          unitPriceHT: 222.0,
          grossHT: 888.0,
          discountType: null,
          discountValue: null,
          discountAmount: 0,
          netHT: 888.0,
          vatApplicable: true,
          vatRate: 19,
          vatAmount: 168.72,
          totalTTC: 1056.72,
          status: 'PARTIAL',
        },
      ],
      receiptHistory: [
        {
          id: 'rec-2026-001',
          lineIndex: 0,
          productId: 'prod-1',
          productName: 'Huile d’olive vierge 1L',
          unit: 'CARTON',
          quantityReceived: 2,
          baseUnit: 'PIECE',
          factorToBase: 12,
          baseQuantityAdded: 24,
          locationCode: 'ENT-01',
          movementId: 'mov-rec-001',
          supplierInvoiceRef: 'BL-HS-2026-109',
          receivedBy: 'Administrateur',
          receivedAt: '2026-12-19T10:15:00.000Z',
        },
      ],
      events: [
        { id: 'poe-2-1', type: 'CREATED', label: 'Brouillon créé', actor: 'admin', timestamp: '2026-12-16T08:30:00.000Z' },
        { id: 'poe-2-2', type: 'SUBMITTED', label: 'Commande soumise', actor: 'admin', timestamp: '2026-12-16T10:00:00.000Z' },
        { id: 'poe-2-3', type: 'APPROVED', label: 'Commande approuvée', actor: 'admin', timestamp: '2026-12-16T12:00:00.000Z' },
        { id: 'poe-2-4', type: 'RECEIVED', label: 'Réception partielle: 2 CARTON (+24 PIECE) sur ENT-01', actor: 'Administrateur', timestamp: '2026-12-19T10:15:00.000Z' },
      ],
    },
    {
      id: 'BC-2026-0001',
      supplierId: 'sup-1',
      supplierInvoiceRef: 'FA-HS-2026-088',
      locationCode: 'MAG-01',
      currency: 'TND',
      status: 'CLOSED',
      expectedDate: '2026-12-10',
      createdAt: '2026-12-05T09:00:00.000Z',
      approvedAt: '2026-12-05T14:00:00.000Z',
      closedAt: '2026-12-09T11:30:00.000Z',
      createdBy: 'admin',
      lines: [
        {
          productId: 'prod-1',
          productName: 'Huile d’olive vierge 1L',
          productSku: 'AL-001',
          unit: 'PIECE',
          baseUnit: 'PIECE',
          factorToBase: 1,
          orderedQuantity: 18,
          receivedQuantity: 18,
          unitPriceHT: 19.0,
          grossHT: 342.0,
          discountType: null,
          discountValue: null,
          discountAmount: 0,
          netHT: 342.0,
          vatApplicable: true,
          vatRate: 19,
          vatAmount: 64.98,
          totalTTC: 406.98,
          status: 'COMPLETE',
        },
      ],
      receiptHistory: [
        {
          id: 'rec-2026-000',
          lineIndex: 0,
          productId: 'prod-1',
          productName: 'Huile d’olive vierge 1L',
          unit: 'PIECE',
          quantityReceived: 18,
          baseUnit: 'PIECE',
          factorToBase: 1,
          baseQuantityAdded: 18,
          locationCode: 'MAG-01',
          movementId: 'mov-rec-000',
          supplierInvoiceRef: 'FA-HS-2026-088',
          receivedBy: 'Administrateur',
          receivedAt: '2026-12-09T11:30:00.000Z',
        },
      ],
      events: [
        { id: 'poe-1-1', type: 'CREATED', label: 'Brouillon créé', actor: 'admin', timestamp: '2026-12-05T09:00:00.000Z' },
        { id: 'poe-1-2', type: 'APPROVED', label: 'Commande approuvée', actor: 'admin', timestamp: '2026-12-05T14:00:00.000Z' },
        { id: 'poe-1-3', type: 'RECEIVED', label: 'Réception complète: 18 PIECE sur MAG-01', actor: 'Administrateur', timestamp: '2026-12-09T11:30:00.000Z' },
        { id: 'poe-1-4', type: 'CLOSED', label: 'Commande clôturée', actor: 'Administrateur', timestamp: '2026-12-09T11:30:00.000Z' },
      ],
    },
  ],
  receivedIdempotencyKeys: {},
  invoices: [
    {
      id: 'inv-1008',
      numeroFacture: 'FAC-2026-0008',
      type: 'VENTE',
      typeFacture: 'VENTE',
      dateEmission: '2026-12-22T09:15:00.000Z',
      dateCreation: '2026-12-22T09:15:00.000Z',
      dateFacture: '2026-12-22T09:15:00.000Z',
      statut: 'PARTIELLEMENT_PAYEE',
      paymentStatus: 'PARTIALLY_PAID',
      acheteur: { nom: 'Hôtel Belvédère', customerId: 5, matriculeFiscal: '5678901E' },
      client: { nom: 'Hôtel Belvédère', customerId: 5 },
      montantTTC: 342.4,
      montantTotalTtc: 342.4,
      totalTtc: 342.4,
      remiseGlobale: 0,
      netAEncaisser: 342.4,
      montantPaye: 200.0,
      resteAPayer: 142.4,
      lignes: [
        { lineId: 1, produitId: 'prod-1', nomProduit: 'Huile d’olive vierge 1L', quantite: 10, unite: 'PIECE', prixUnitaire: 24.5, sousTotal: 245.0 },
        { lineId: 2, produitId: 'prod-3', nomProduit: 'Eau minérale 1.5L (Pack de 6)', quantite: 18, unite: 'PAQUET', prixUnitaire: 5.4, sousTotal: 97.4 },
      ],
      lignesCount: 2,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [
        { id: 'pay-1008-1', datePaiement: '2026-12-22T09:20:00.000Z', montant: 200.0, modePaiement: 'VIREMENT' },
      ],
      historiqueRetours: [],
      retours: [],
      paiements: [{ id: 'pay-1008-1', datePaiement: '2026-12-22T09:20:00.000Z', montant: 200.0, modePaiement: 'VIREMENT' }],
    },
    {
      id: 'inv-1007',
      numeroFacture: 'FAC-2026-0007',
      type: 'VENTE',
      typeFacture: 'VENTE',
      dateEmission: '2026-12-20T10:30:00.000Z',
      dateCreation: '2026-12-20T10:30:00.000Z',
      dateFacture: '2026-12-20T10:30:00.000Z',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      acheteur: { nom: 'Épicerie El Baraka', customerId: 1, matriculeFiscal: '1234567A' },
      client: { nom: 'Épicerie El Baraka', customerId: 1 },
      montantTTC: 294.0,
      montantTotalTtc: 294.0,
      totalTtc: 294.0,
      remiseGlobale: 0,
      netAEncaisser: 294.0,
      montantPaye: 294.0,
      resteAPayer: 0,
      lignes: [
        { lineId: 1, produitId: 'prod-1', nomProduit: 'Huile d’olive vierge 1L', quantite: 12, unite: 'PIECE', prixUnitaire: 24.5, sousTotal: 294.0 },
      ],
      lignesCount: 1,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [
        { id: 'pay-1007-1', datePaiement: '2026-12-20T10:35:00.000Z', montant: 294.0, modePaiement: 'ESPECES' },
      ],
      historiqueRetours: [],
      retours: [],
      paiements: [{ id: 'pay-1007-1', datePaiement: '2026-12-20T10:35:00.000Z', montant: 294.0, modePaiement: 'ESPECES' }],
    },
    {
      id: 'inv-1006',
      numeroFacture: 'FAC-2026-0006',
      type: 'VENTE',
      typeFacture: 'VENTE',
      dateEmission: '2026-12-18T14:20:00.000Z',
      dateCreation: '2026-12-18T14:20:00.000Z',
      dateFacture: '2026-12-18T14:20:00.000Z',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      acheteur: { nom: 'Superette Carthage', customerId: 2, matriculeFiscal: '2345678B' },
      client: { nom: 'Superette Carthage', customerId: 2 },
      montantTTC: 519.6,
      montantTotalTtc: 519.6,
      totalTtc: 519.6,
      remiseGlobale: 0,
      netAEncaisser: 489.8,
      montantPaye: 489.8,
      resteAPayer: 0,
      lignes: [
        { lineId: 1, produitId: 'prod-1', nomProduit: 'Huile d’olive vierge 1L', quantite: 16, unite: 'PIECE', prixUnitaire: 24.5, sousTotal: 392.0 },
        { lineId: 2, produitId: 'prod-4', nomProduit: 'Lessive liquide 2L', quantite: 6, unite: 'PIECE', prixUnitaire: 14.9, sousTotal: 89.4 },
        { lineId: 3, produitId: 'prod-2', nomProduit: 'Sucre raffiné 1kg', quantite: 18, unite: 'PIECE', prixUnitaire: 2.1, sousTotal: 38.2 },
      ],
      lignesCount: 3,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [
        { id: 'pay-1006-1', datePaiement: '2026-12-18T15:00:00.000Z', montant: 489.8, modePaiement: 'CHEQUE' },
      ],
      historiqueRetours: [
        { id: 'ret-1006-1', dateRetour: '2026-12-19T11:00:00.000Z', montantTtcRetour: 29.8, montantAvoir: 29.8, motif: '2 bidons endommagés', actif: true },
      ],
      retours: [{ id: 'ret-1006-1', dateRetour: '2026-12-19T11:00:00.000Z', montantTtcRetour: 29.8, motif: '2 bidons endommagés', actif: true }],
      paiements: [{ id: 'pay-1006-1', datePaiement: '2026-12-18T15:00:00.000Z', montant: 489.8, modePaiement: 'CHEQUE' }],
    },
    {
      id: 'inv-1005',
      numeroFacture: 'FAC-2026-0005',
      type: 'VENTE',
      typeFacture: 'VENTE',
      dateEmission: '2026-12-10T16:10:00.000Z',
      dateCreation: '2026-12-10T16:10:00.000Z',
      dateFacture: '2026-12-10T16:10:00.000Z',
      statut: 'NON_PAYEE',
      paymentStatus: 'UNPAID',
      acheteur: { nom: 'Café Les Berges', customerId: 3, matriculeFiscal: '3456789C' },
      client: { nom: 'Café Les Berges', customerId: 3 },
      montantTTC: 129.0,
      montantTotalTtc: 129.0,
      totalTtc: 129.0,
      remiseGlobale: 0,
      netAEncaisser: 129.0,
      montantPaye: 0,
      resteAPayer: 129.0,
      lignes: [
        { lineId: 1, produitId: 'prod-3', nomProduit: 'Eau minérale 1.5L (Pack de 6)', quantite: 15, unite: 'PAQUET', prixUnitaire: 5.4, sousTotal: 81.0 },
        { lineId: 2, produitId: 'prod-2', nomProduit: 'Sucre raffiné 1kg', quantite: 22, unite: 'PIECE', prixUnitaire: 2.1, sousTotal: 48.0 },
      ],
      lignesCount: 2,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [],
      historiqueRetours: [],
      retours: [],
      paiements: [],
    },
    {
      id: 'inv-1004',
      numeroFacture: 'FAC-2026-0004',
      type: 'VENTE',
      typeFacture: 'VENTE',
      dateEmission: '2026-11-28T11:00:00.000Z',
      dateCreation: '2026-11-28T11:00:00.000Z',
      dateFacture: '2026-11-28T11:00:00.000Z',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      acheteur: { nom: 'Épicerie El Baraka', customerId: 1, matriculeFiscal: '1234567A' },
      client: { nom: 'Épicerie El Baraka', customerId: 1 },
      montantTTC: 423.5,
      montantTotalTtc: 423.5,
      totalTtc: 423.5,
      remiseGlobale: 0,
      netAEncaisser: 423.5,
      montantPaye: 423.5,
      resteAPayer: 0,
      lignes: [
        { lineId: 1, produitId: 'prod-1', nomProduit: 'Huile d’olive vierge 1L', quantite: 14, unite: 'PIECE', prixUnitaire: 24.5, sousTotal: 343.0 },
        { lineId: 2, produitId: 'prod-4', nomProduit: 'Lessive liquide 2L', quantite: 5, unite: 'PIECE', prixUnitaire: 14.9, sousTotal: 74.5 },
        { lineId: 3, produitId: 'prod-2', nomProduit: 'Sucre raffiné 1kg', quantite: 3, unite: 'PIECE', prixUnitaire: 2.0, sousTotal: 6.0 },
      ],
      lignesCount: 3,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [
        { id: 'pay-1004-1', datePaiement: '2026-11-28T11:05:00.000Z', montant: 423.5, modePaiement: 'CARTE_BANCAIRE' },
      ],
      historiqueRetours: [],
      retours: [],
      paiements: [{ id: 'pay-1004-1', datePaiement: '2026-11-28T11:05:00.000Z', montant: 423.5, modePaiement: 'CARTE_BANCAIRE' }],
    },
    {
      id: 'inv-1003',
      numeroFacture: 'FAC-2026-0003',
      type: 'VENTE',
      typeFacture: 'VENTE',
      dateEmission: '2026-11-12T09:45:00.000Z',
      dateCreation: '2026-11-12T09:45:00.000Z',
      dateFacture: '2026-11-12T09:45:00.000Z',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      acheteur: { nom: 'Superette Carthage', customerId: 2, matriculeFiscal: '2345678B' },
      client: { nom: 'Superette Carthage', customerId: 2 },
      montantTTC: 278.0,
      montantTotalTtc: 278.0,
      totalTtc: 278.0,
      remiseGlobale: 0,
      netAEncaisser: 278.0,
      montantPaye: 278.0,
      resteAPayer: 0,
      lignes: [
        { lineId: 1, produitId: 'prod-1', nomProduit: 'Huile d’olive vierge 1L', quantite: 8, unite: 'PIECE', prixUnitaire: 24.5, sousTotal: 196.0 },
        { lineId: 2, produitId: 'prod-3', nomProduit: 'Eau minérale 1.5L (Pack de 6)', quantite: 15, unite: 'PAQUET', prixUnitaire: 5.4, sousTotal: 82.0 },
      ],
      lignesCount: 2,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [
        { id: 'pay-1003-1', datePaiement: '2026-11-12T09:50:00.000Z', montant: 278.0, modePaiement: 'ESPECES' },
      ],
      historiqueRetours: [],
      retours: [],
      paiements: [{ id: 'pay-1003-1', datePaiement: '2026-11-12T09:50:00.000Z', montant: 278.0, modePaiement: 'ESPECES' }],
    },
    {
      id: 'inv-1002',
      numeroFacture: 'FAC-2026-0002',
      type: 'VENTE',
      typeFacture: 'VENTE',
      dateEmission: '2026-10-19T15:30:00.000Z',
      dateCreation: '2026-10-19T15:30:00.000Z',
      dateFacture: '2026-10-19T15:30:00.000Z',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      acheteur: { nom: 'Café Les Berges', customerId: 3, matriculeFiscal: '3456789C' },
      client: { nom: 'Café Les Berges', customerId: 3 },
      montantTTC: 108.0,
      montantTotalTtc: 108.0,
      totalTtc: 108.0,
      remiseGlobale: 0,
      netAEncaisser: 108.0,
      montantPaye: 108.0,
      resteAPayer: 0,
      lignes: [
        { lineId: 1, produitId: 'prod-3', nomProduit: 'Eau minérale 1.5L (Pack de 6)', quantite: 20, unite: 'PAQUET', prixUnitaire: 5.4, sousTotal: 108.0 },
      ],
      lignesCount: 1,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [
        { id: 'pay-1002-1', datePaiement: '2026-10-19T15:35:00.000Z', montant: 108.0, modePaiement: 'ESPECES' },
      ],
      historiqueRetours: [],
      retours: [],
      paiements: [{ id: 'pay-1002-1', datePaiement: '2026-10-19T15:35:00.000Z', montant: 108.0, modePaiement: 'ESPECES' }],
    },
    {
      id: 'inv-1001',
      numeroFacture: 'FAC-2026-0001',
      type: 'VENTE',
      typeFacture: 'VENTE',
      dateEmission: '2026-09-02T09:40:00.000Z',
      dateCreation: '2026-09-02T09:40:00.000Z',
      dateFacture: '2026-09-02T09:40:00.000Z',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      acheteur: { nom: 'Boulangerie Medina', customerId: 4, matriculeFiscal: '4567890D' },
      client: { nom: 'Boulangerie Medina', customerId: 4 },
      montantTTC: 168.0,
      montantTotalTtc: 168.0,
      totalTtc: 168.0,
      remiseGlobale: 0,
      netAEncaisser: 168.0,
      montantPaye: 168.0,
      resteAPayer: 0,
      lignes: [
        { lineId: 1, produitId: 'prod-2', nomProduit: 'Sucre raffiné 1kg', quantite: 80, unite: 'PIECE', prixUnitaire: 2.1, sousTotal: 168.0 },
      ],
      lignesCount: 1,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [
        { id: 'pay-1001-1', datePaiement: '2026-09-02T09:45:00.000Z', montant: 168.0, modePaiement: 'ESPECES' },
      ],
      historiqueRetours: [],
      retours: [],
      paiements: [{ id: 'pay-1001-1', datePaiement: '2026-09-02T09:45:00.000Z', montant: 168.0, modePaiement: 'ESPECES' }],
    },
    {
      id: 'inv-ach-2026-001',
      numeroFacture: 'FA-HS-2026-088',
      type: 'ACHAT',
      typeFacture: 'ACHAT',
      supplierId: 'sup-1',
      purchaseOrderId: 'BC-2026-0001',
      dateEmission: '2026-12-09T12:00:00.000Z',
      dateCreation: '2026-12-09T12:00:00.000Z',
      dateFacture: '2026-12-09T12:00:00.000Z',
      statut: 'PAYEE',
      paymentStatus: 'PAID',
      acheteur: { nom: 'Huilerie du Sahel', supplierId: 'sup-1', matriculeFiscal: '1428901A/P/M/000' },
      fournisseur: { id: 'sup-1', nom: 'Huilerie du Sahel', code: 'FRN-0142' },
      montantTTC: 406.98,
      montantTotalTtc: 406.98,
      totalTtc: 406.98,
      remiseGlobale: 0,
      netAEncaisser: 406.98,
      montantPaye: 406.98,
      resteAPayer: 0,
      lignes: [
        { lineId: 1, produitId: 'prod-1', nomProduit: 'Huile d’olive vierge 1L', quantite: 18, unite: 'PIECE', prixUnitaire: 19.0, sousTotal: 342.0 },
      ],
      lignesCount: 1,
      stockImpacting: false,
      hasDocument: true,
      tvaApplicable: true,
      historiquePaiements: [
        { id: 'pay-ach-1', datePaiement: '2026-12-12T10:00:00.000Z', montant: 406.98, modePaiement: 'VIREMENT' },
      ],
      historiqueRetours: [],
      retours: [],
      paiements: [{ id: 'pay-ach-1', datePaiement: '2026-12-12T10:00:00.000Z', montant: 406.98, modePaiement: 'VIREMENT' }],
    },
  ],
  movements: [
    {
      id: 'mov-rec-001',
      productId: 'prod-1',
      productName: 'Huile d’olive vierge 1L',
      type: 'ENTREE_ACHAT',
      movementType: 'IN',
      direction: 'IN',
      quantite: 24,
      quantity: 24,
      unite: 'PIECE',
      unit: 'PIECE',
      locationCode: 'ENT-01',
      reference: 'BC-2026-0002',
      reason: 'Réception BC-2026-0002 (2 CARTON × 12) — BL-HS-2026-109',
      timestamp: '2026-12-19T10:15:00.000Z',
      createdAt: '2026-12-19T10:15:00.000Z',
      user: 'Administrateur',
    },
    {
      id: 'mov-rec-000',
      productId: 'prod-1',
      productName: 'Huile d’olive vierge 1L',
      type: 'ENTREE_ACHAT',
      movementType: 'IN',
      direction: 'IN',
      quantite: 18,
      quantity: 18,
      unite: 'PIECE',
      unit: 'PIECE',
      locationCode: 'MAG-01',
      reference: 'BC-2026-0001',
      reason: 'Réception BC-2026-0001 (18 PIECE) — FA-HS-2026-088',
      timestamp: '2026-12-09T11:30:00.000Z',
      createdAt: '2026-12-09T11:30:00.000Z',
      user: 'Administrateur',
    },
    {
      id: 'mov-1',
      productId: 'prod-1',
      productName: 'Huile d’olive vierge 1L',
      type: 'SORTIE_VENTE',
      movementType: 'OUT',
      direction: 'OUT',
      quantite: -12,
      quantity: -12,
      unite: 'PIECE',
      unit: 'PIECE',
      locationCode: 'MAG-01',
      reference: 'FAC-2026-0007',
      reason: 'Vente FAC-2026-0007',
      timestamp: '2026-12-20T10:30:00.000Z',
      createdAt: '2026-12-20T10:30:00.000Z',
      user: 'Administrateur',
    },
  ],
  enterpriseConfig: {
    activeProfiles: ['QUINCAILLERIE'],
    enabledModules: [
      'UNIVERSAL_CATALOG',
      'UNIT_COMPOSITION',
      'BRANDS_AND_REFERENCES',
      'TECHNICAL_ATTRIBUTES',
      'WAREHOUSES',
      'QUOTATIONS',
      'PROFESSIONAL_PRICING',
    ],
    layers: [
      { key: 'PROFILE', label: 'Profil métier', description: 'Préconfiguration sectorielle combinable sans exclusivité ni suppression de données.' },
      { key: 'MODULE', label: 'Module fonctionnel', description: 'Capacité activable avec dépendances explicites et préservation des historiques.' },
      { key: 'PERMISSION', label: 'Permission', description: 'Droit d’accès indépendant des profils et modules, appliqué côté serveur.' },
      { key: 'DATA', label: 'Données conservées', description: 'Désactiver un module masque ses écrans sans jamais effacer les enregistrements.' },
    ],
    profiles: [
      { key: 'QUINCAILLERIE', label: 'Quincaillerie', description: 'Outillage, visserie, conditionnements multiples et marques fournisseurs.', recommendedModules: ['UNIVERSAL_CATALOG', 'UNIT_COMPOSITION', 'BRANDS_AND_REFERENCES', 'WAREHOUSES'] },
      { key: 'AUTOMOTIVE', label: 'Automobile', description: 'Pièces détachées, références OEM/équivalences et compatibilités véhicules.', recommendedModules: ['UNIVERSAL_CATALOG', 'BRANDS_AND_REFERENCES', 'TECHNICAL_ATTRIBUTES', 'VEHICLE_COMPATIBILITY'] },
      { key: 'INDUSTRIAL', label: 'Industrie', description: 'Fournitures techniques, lots, traçabilité et tarification professionnelle.', recommendedModules: ['UNIVERSAL_CATALOG', 'TECHNICAL_ATTRIBUTES', 'PROFESSIONAL_PRICING', 'INDUSTRIAL_TRACEABILITY'] },
      { key: 'CONSTRUCTION', label: 'Travaux & fournitures', description: 'Chantiers, devis, multi-entrepôts et suivi des livraisons.', recommendedModules: ['UNIVERSAL_CATALOG', 'UNIT_COMPOSITION', 'WAREHOUSES', 'QUOTATIONS', 'PROJECT_MANAGEMENT'] },
    ],
    modules: [
      { key: 'UNIVERSAL_CATALOG', layer: 'CORE', label: 'Catalogue universel', description: 'Socle articles, SKU, codes-barres et prix.', dependsOn: [], coreLocked: true, preservedRecordCount: 4 },
      { key: 'UNIT_COMPOSITION', layer: 'CORE', label: 'Unités & conditionnements', description: 'Conversions pièce, paquet, carton et palette.', dependsOn: ['UNIVERSAL_CATALOG'], coreLocked: true, preservedRecordCount: 1 },
      { key: 'BRANDS_AND_REFERENCES', layer: 'BUSINESS', label: 'Marques & références', description: 'Références OEM, fournisseurs et équivalences.', dependsOn: ['UNIVERSAL_CATALOG'], coreLocked: false, preservedRecordCount: 0 },
      { key: 'TECHNICAL_ATTRIBUTES', layer: 'BUSINESS', label: 'Attributs techniques', description: 'Dimensions, normes et propriétés dynamiques.', dependsOn: ['UNIVERSAL_CATALOG'], coreLocked: false, preservedRecordCount: 0 },
      { key: 'WAREHOUSES', layer: 'BUSINESS', label: 'Multi-emplacements', description: 'Magasin principal, rayons et entrepôts.', dependsOn: ['UNIVERSAL_CATALOG'], coreLocked: false, preservedRecordCount: 3 },
      { key: 'QUOTATIONS', layer: 'BUSINESS', label: 'Devis commerciaux', description: 'Propositions tarifaires convertibles en factures.', dependsOn: ['UNIVERSAL_CATALOG'], coreLocked: false, preservedRecordCount: 0 },
      { key: 'PROFESSIONAL_PRICING', layer: 'BUSINESS', label: 'Tarification pro', description: 'Grilles de prix et remises B2B contrôlées.', dependsOn: ['UNIVERSAL_CATALOG'], coreLocked: false, preservedRecordCount: 0 },
      { key: 'VEHICLE_COMPATIBILITY', layer: 'EXTENSION', label: 'Compatibilité véhicules', description: 'Affectations marque, modèle, motorisation et années.', dependsOn: ['UNIVERSAL_CATALOG', 'BRANDS_AND_REFERENCES'], coreLocked: false, preservedRecordCount: 0 },
      { key: 'INDUSTRIAL_TRACEABILITY', layer: 'EXTENSION', label: 'Traçabilité industrielle', description: 'Suivi lots, numéros de série et conformité.', dependsOn: ['UNIVERSAL_CATALOG', 'TECHNICAL_ATTRIBUTES'], coreLocked: false, preservedRecordCount: 0 },
      { key: 'PROJECT_MANAGEMENT', layer: 'EXTENSION', label: 'Chantiers & projets', description: 'Ventilation des ventes et sorties par chantier.', dependsOn: ['UNIVERSAL_CATALOG', 'WAREHOUSES'], coreLocked: false, preservedRecordCount: 0 },
    ],
    permissionsMatrix: [
      { key: 'config.manage', label: 'Gérer la configuration plateforme', roles: ['ADMIN'] },
      { key: 'company.manage', label: 'Modifier l’identité entreprise', roles: ['ADMIN'] },
      { key: 'invoice.create', label: 'Créer et encaisser une facture', roles: ['ADMIN', 'AGENT'] },
      { key: 'invoice.discount', label: 'Appliquer une remise commerciale', roles: ['ADMIN', 'AGENT'] },
      { key: 'stock.override', label: 'Autoriser une vente hors stock', roles: ['ADMIN'] },
      { key: 'users.manage', label: 'Gérer les utilisateurs & rôles', roles: ['ADMIN'] },
      { key: 'backup.manage', label: 'Gérer les sauvegardes système', roles: ['ADMIN'] },
    ],
  },
  audits: [
    {
      id: 'aud-1',
      action: 'LOGIN',
      entityType: 'USER',
      entityId: 'user-admin',
      username: 'admin',
      description: 'Session initiale de démonstration',
      timestamp: nowIso(),
    },
  ],
};

function paginate(items, url) {
  const page = Math.max(0, Number(url.searchParams.get('page') ?? 0) || 0);
  const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? url.searchParams.get('size') ?? 20) || 20);
  const start = page * pageSize;
  const content = items.slice(start, start + pageSize);
  const totalElements = items.length;
  const totalPages = Math.max(1, Math.ceil(totalElements / pageSize));
  return {
    content,
    page,
    pageSize,
    number: page,
    size: pageSize,
    totalElements,
    totalPages,
    hasNext: page + 1 < totalPages,
    hasPrevious: page > 0,
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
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

function getSetupStatus() {
  return {
    state: 'READY',
    setupRequired: !state.setupCompleted,
    adminExists: true,
    companySetupExists: state.setupCompleted,
    completed: state.setupCompleted,
    step: state.setupCompleted ? 'DONE' : 'COMPANY',
    country: state.company.country,
    fiscalCountry: state.company.country,
    currency: state.company.currency,
    defaultTaxRate: (state.company.vatRate ?? 19) / 100,
  };
}

const CUSTOMER_TAX_ID_PATTERN = /^[A-Z0-9][A-Z0-9./-]{2,31}$/;

function round3(value) {
  return Number((Number(value) || 0).toFixed(3));
}

function getRequestUser(req) {
  const auth = String(req.headers.authorization || '').trim();
  if (!auth.toLowerCase().startsWith('bearer ')) return { hasHeader: false, user: null };
  const token = auth.slice(7).trim();
  if (!token) return { hasHeader: true, user: null };
  return { hasHeader: true, user: sessions.get(token) || null };
}

function requireAdminIfAuthenticated(req, res) {
  const { hasHeader, user } = getRequestUser(req);
  if (hasHeader && !user) {
    sendJson(res, 401, { error: 'UNAUTHORIZED', message: 'Session expirée ou jeton invalide.' });
    return false;
  }
  if (user && user.role !== 'ADMIN') {
    sendJson(res, 403, { error: 'FORBIDDEN', message: 'Accès réservé au rôle ADMIN.' });
    return false;
  }
  return true;
}

function getInvoiceCustomerId(inv) {
  return Number(inv.acheteur?.customerId ?? inv.client?.customerId ?? 0) || null;
}

function getInvoiceDateMs(inv) {
  const raw = inv.dateEmission || inv.dateFacture || inv.dateCreation;
  const ms = raw ? new Date(raw).getTime() : NaN;
  return Number.isFinite(ms) ? ms : 0;
}

function getInvoiceActiveReturns(inv) {
  const list = inv.historiqueRetours || inv.retours || [];
  return list.filter((r) => r && r.actif !== false);
}

function getInvoiceReturnedAmount(inv) {
  return getInvoiceActiveReturns(inv).reduce(
    (s, r) => s + Number(r.montantTtcRetour ?? r.montantAvoir ?? 0),
    0,
  );
}

function getActiveSalesInvoices() {
  return state.invoices.filter(
    (i) => (i.typeFacture || i.type) === 'VENTE' && i.paymentStatus !== 'CANCELLED' && i.statut !== 'ANNULEE',
  );
}

function computeCustomerSummary() {
  const now = Date.now();
  const ms30 = 30 * 86400000;
  const sales = getActiveSalesInvoices();
  const active30Set = new Set(
    sales.filter((i) => now - getInvoiceDateMs(i) <= ms30).map(getInvoiceCustomerId).filter(Boolean),
  );
  const withBalanceSet = new Set(
    sales.filter((i) => Number(i.resteAPayer || 0) > 0).map(getInvoiceCustomerId).filter(Boolean),
  );
  return {
    totalCustomers: state.customers.length,
    activeCustomers: state.customers.filter((c) => c.active).length,
    inactiveCustomers: state.customers.filter((c) => !c.active).length,
    segmentedCustomers: state.customers.filter((c) => Boolean(c.segment)).length,
    active30d: active30Set.size,
    withBalance: withBalanceSet.size,
  };
}

function computeCustomerInsights(customer) {
  const sales = getActiveSalesInvoices().filter((i) => getInvoiceCustomerId(i) === Number(customer.id));
  const totalInvoices = sales.length;
  const totalRevenue = round3(sales.reduce((s, i) => s + Number(i.montantTTC ?? i.totalTtc ?? 0), 0));
  const collectedAmount = round3(sales.reduce((s, i) => s + Number(i.montantPaye ?? 0), 0));
  const returnedAmount = round3(sales.reduce((s, i) => s + getInvoiceReturnedAmount(i), 0));
  const returnsCount = sales.reduce((s, i) => s + getInvoiceActiveReturns(i).length, 0);
  const remainingBalance = round3(sales.reduce((s, i) => s + Number(i.resteAPayer ?? 0), 0));
  const averageBasket = totalInvoices > 0 ? round3(totalRevenue / totalInvoices) : 0;

  const dates = sales.map(getInvoiceDateMs).filter((t) => t > 0).sort((a, b) => a - b);
  const firstPurchaseDate = dates.length > 0 ? new Date(dates[0]).toISOString() : null;
  const lastPurchaseDate = dates.length > 0 ? new Date(dates[dates.length - 1]).toISOString() : null;

  const now = Date.now();
  const daysSinceFirst = dates.length > 0 ? Math.max(0, Math.floor((now - dates[0]) / 86400000)) : 0;
  const daysSinceLast = dates.length > 0 ? Math.max(0, Math.floor((now - dates[dates.length - 1]) / 86400000)) : 9999;
  const spanMonths = dates.length > 0 ? Math.max(1, daysSinceFirst / 30) : 1;
  const purchaseFrequencyPerMonth = totalInvoices > 0 ? Number((totalInvoices / spanMonths).toFixed(2)) : 0;

  const prodMap = new Map();
  for (const inv of sales) {
    for (const line of inv.lignes || []) {
      const name = line.nomProduit || line.designation || 'Article';
      const qty = Number(line.quantite || 0);
      const amount = Number(line.sousTotal ?? qty * Number(line.prixUnitaire || 0));
      const prev = prodMap.get(name) || { productName: name, count: 0, totalAmount: 0 };
      prev.count += qty;
      prev.totalAmount = round3(prev.totalAmount + amount);
      prodMap.set(name, prev);
    }
  }
  const topProducts = Array.from(prodMap.values())
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, 6);

  let label = 'UNKNOWN';
  let confidence = 'LOW';
  let summary = 'Aucune vente enregistrée sur ce compte.';
  if (totalInvoices > 0) {
    confidence = totalInvoices >= 2 ? 'HIGH' : 'MEDIUM';
    if (daysSinceLast > 90) {
      label = totalInvoices >= 2 ? 'DORMANT' : 'LOST';
      summary = `Aucun achat depuis ${daysSinceLast} jours.`;
    } else if (totalRevenue >= 600 && totalInvoices >= 2) {
      label = 'VIP';
      summary = 'Compte stratégique à forte contribution CA.';
    } else if (totalInvoices >= 2) {
      label = 'LOYAL';
      summary = 'Achats réguliers confirmés sur les 90 derniers jours.';
    } else if (daysSinceFirst <= 35) {
      label = 'NEW';
      summary = 'Client récemment acquis (1re facture).';
    } else {
      label = 'ACTIVE';
      summary = 'Client actif avec historique récent.';
    }
  }

  return {
    customerId: customer.id,
    customerName: customer.fullName,
    segment: customer.segment || null,
    loyaltyLevel: customer.loyaltyLevel || null,
    totalInvoices,
    totalRevenue,
    collectedAmount,
    returnedAmount,
    returnsCount,
    remainingBalance,
    averageBasket,
    firstPurchaseDate,
    lastPurchaseDate,
    purchaseFrequencyPerMonth,
    topProducts,
    currencyCode: state.company.currency,
    computedSegment: {
      label,
      confidence,
      summary,
      totalInvoices,
      purchaseFrequencyPerMonth,
      averageBasket,
      daysSinceFirstPurchase: daysSinceFirst,
      daysSinceLastPurchase: dates.length > 0 ? daysSinceLast : -1,
    },
  };
}

function scoreQuintile(value, sortedValues, invert = false) {
  if (sortedValues.length === 0) return 1;
  const idx = sortedValues.findIndex((v) => value <= v);
  const pos = idx === -1 ? sortedValues.length - 1 : idx;
  const ratio = sortedValues.length === 1 ? 1 : pos / (sortedValues.length - 1);
  const raw = Math.min(5, Math.max(1, Math.round(1 + ratio * 4)));
  return invert ? 6 - raw : raw;
}

function computeCrmDashboard(periodDaysParam) {
  const allowed = [30, 90, 365];
  const parsed = Number(periodDaysParam || 90);
  const periodDays = allowed.includes(parsed) ? parsed : 90;

  const now = Date.now();
  const dayMs = 86400000;
  const ms30 = 30 * dayMs;
  const ms90 = 90 * dayMs;
  const msPeriod = periodDays * dayMs;

  const allSales = getActiveSalesInvoices();
  const cancelledCount = state.invoices.filter(
    (i) => (i.typeFacture || i.type) === 'VENTE' && (i.paymentStatus === 'CANCELLED' || i.statut === 'ANNULEE'),
  ).length;

  const sales30 = allSales.filter((i) => now - getInvoiceDateMs(i) <= ms30);
  const sales90 = allSales.filter((i) => now - getInvoiceDateMs(i) <= ms90);
  const salesPeriod = allSales.filter((i) => now - getInvoiceDateMs(i) <= msPeriod);
  const salesPrevPeriod = allSales.filter((i) => {
    const age = now - getInvoiceDateMs(i);
    return age > msPeriod && age <= msPeriod * 2;
  });

  const sumRevenue = (list) => round3(list.reduce((s, i) => s + Number(i.montantTTC ?? i.totalTtc ?? 0), 0));
  const sumPaid = (list) => round3(list.reduce((s, i) => s + Number(i.montantPaye ?? 0), 0));
  const sumReturns = (list) => round3(list.reduce((s, i) => s + getInvoiceReturnedAmount(i), 0));
  const sumRemaining = (list) => round3(list.reduce((s, i) => s + Number(i.resteAPayer ?? 0), 0));
  const countReturns = (list) => list.reduce((s, i) => s + getInvoiceActiveReturns(i).length, 0);

  const activeSet30 = new Set(sales30.map(getInvoiceCustomerId).filter(Boolean));
  const activeSet90 = new Set(sales90.map(getInvoiceCustomerId).filter(Boolean));
  const activeSetPeriod = new Set(salesPeriod.map(getInvoiceCustomerId).filter(Boolean));
  const activeSetPrev = new Set(salesPrevPeriod.map(getInvoiceCustomerId).filter(Boolean));

  const totalCustomers = state.customers.length;
  const revenue30d = sumRevenue(sales30);
  const revenue90d = sumRevenue(sales90);
  const averageTicket90d = sales90.length > 0 ? round3(revenue90d / sales90.length) : 0;
  const purchaseFrequency90d = activeSet90.size > 0 ? Number((sales90.length / (activeSet90.size * 3)).toFixed(2)) : 0;
  const retentionRate90d = totalCustomers > 0 ? Number(((activeSet90.size / totalCustomers) * 100).toFixed(1)) : 0;

  const newCustomers90d = state.customers.filter((c) => c.createdAt && now - new Date(c.createdAt).getTime() <= ms90).length;
  const newCustomersPeriod = state.customers.filter((c) => c.createdAt && now - new Date(c.createdAt).getTime() <= msPeriod).length;
  const newCustomersPrev = state.customers.filter((c) => {
    if (!c.createdAt) return false;
    const age = now - new Date(c.createdAt).getTime();
    return age > msPeriod && age <= msPeriod * 2;
  }).length;
  const inactiveCustomers90d = state.customers.filter((c) => !activeSet90.has(Number(c.id))).length;

  // Per-customer metrics on selected period (fallback to all sales for ABC/RFM)
  const customerSalesAll = state.customers.map((c) => {
    const cid = Number(c.id);
    const invs = allSales.filter((i) => getInvoiceCustomerId(i) === cid);
    const periodInvs = salesPeriod.filter((i) => getInvoiceCustomerId(i) === cid);
    const revAll = sumRevenue(invs);
    const revPeriod = sumRevenue(periodInvs);
    const dates = invs.map(getInvoiceDateMs).filter((t) => t > 0).sort((a, b) => b - a);
    const daysSinceLast = dates.length > 0 ? Math.max(0, Math.floor((now - dates[0]) / dayMs)) : 999;
    return {
      customer: c,
      invoiceCount: invs.length,
      periodInvoiceCount: periodInvs.length,
      revenueTtc: revAll,
      periodRevenueTtc: revPeriod,
      remainingBalance: sumRemaining(periodInvs),
      daysSinceLast,
      hasSales: invs.length > 0,
    };
  });

  // ABC Segmentation (Pareto over selected period revenue, fallback all if period empty)
  const usePeriod = salesPeriod.length > 0;
  const abcSource = customerSalesAll
    .map((entry) => ({
      customerId: entry.customer.id,
      customerName: entry.customer.fullName,
      revenueTtc: usePeriod ? entry.periodRevenueTtc : entry.revenueTtc,
      invoiceCount: usePeriod ? entry.periodInvoiceCount : entry.invoiceCount,
    }))
    .filter((e) => e.revenueTtc > 0)
    .sort((a, b) => b.revenueTtc - a.revenueTtc);

  const abcTotalRev = round3(abcSource.reduce((s, e) => s + e.revenueTtc, 0));
  let cum = 0;
  const abcItems = abcSource.map((e) => {
    const pct = abcTotalRev > 0 ? Number(((e.revenueTtc / abcTotalRev) * 100).toFixed(1)) : 0;
    cum = Number((cum + pct).toFixed(1));
    const abcClass = cum <= 70 ? 'A' : cum <= 90 ? 'B' : 'C';
    return {
      customerId: e.customerId,
      customerName: e.customerName,
      revenueTtc: e.revenueTtc,
      revenuePercent: pct,
      cumulativePercent: Math.min(100, cum),
      abcClass,
      invoiceCount: e.invoiceCount,
      averageTicket: e.invoiceCount > 0 ? round3(e.revenueTtc / e.invoiceCount) : 0,
    };
  });
  const classACount = abcItems.filter((i) => i.abcClass === 'A').length;
  const classBCount = abcItems.filter((i) => i.abcClass === 'B').length;
  const classCCount = abcItems.filter((i) => i.abcClass === 'C').length;
  const abcLen = Math.max(1, abcItems.length);

  // RFM Scoring (real customers with at least 1 sale)
  const rfmBase = customerSalesAll.filter((e) => e.hasSales);
  const recValues = rfmBase.map((e) => e.daysSinceLast).sort((a, b) => a - b);
  const freqValues = rfmBase.map((e) => e.invoiceCount).sort((a, b) => a - b);
  const monValues = rfmBase.map((e) => e.revenueTtc).sort((a, b) => a - b);

  const rfmScores = rfmBase
    .map((e) => {
      const r = scoreQuintile(e.daysSinceLast, recValues, true);
      const f = scoreQuintile(e.invoiceCount, freqValues, false);
      const m = scoreQuintile(e.revenueTtc, monValues, false);
      const total = r + f + m;
      let seg = 'REGULAR';
      if (e.daysSinceLast > 120) seg = 'LOST';
      else if (e.daysSinceLast > 60) seg = 'AT_RISK';
      else if (total >= 13) seg = 'VIP';
      else if (total >= 10) seg = 'LOYAL';
      return {
        customerId: e.customer.id,
        customerName: e.customer.fullName,
        recencyScore: r,
        frequencyScore: f,
        monetaryScore: m,
        rfmTotal: total,
        rfmSegment: seg,
        daysSinceLastPurchase: e.daysSinceLast,
        invoiceCount: e.invoiceCount,
        revenueTtc: e.revenueTtc,
      };
    })
    .sort((a, b) => b.rfmTotal - a.rfmTotal || b.revenueTtc - a.revenueTtc);

  // Actionable recommendations based strictly on computed facts
  const recommendations = [];
  for (const r of rfmScores) {
    const cust = customerSalesAll.find((e) => e.customer.id === r.customerId);
    if (cust && cust.remainingBalance > 0) {
      recommendations.push({
        customerId: r.customerId,
        customerName: r.customerName,
        action: 'RELANCER_CLIENT',
        priority: 'HIGH',
        urgencyScore: 95,
        reason: `Solde restant à encaisser de ${round3(cust.remainingBalance)} ${state.company.currency} sur la période.`,
        segment: r.rfmSegment,
      });
    } else if (r.rfmSegment === 'AT_RISK' || r.rfmSegment === 'LOST') {
      recommendations.push({
        customerId: r.customerId,
        customerName: r.customerName,
        action: r.rfmSegment === 'LOST' ? 'CLIENT_PERDU' : 'RELANCER_CLIENT',
        priority: 'HIGH',
        urgencyScore: r.rfmSegment === 'LOST' ? 88 : 80,
        reason: `Dernier achat il y a ${r.daysSinceLastPurchase} jours (CA cumulé : ${r.revenueTtc} ${state.company.currency}).`,
        segment: r.rfmSegment,
      });
    } else if (r.rfmSegment === 'VIP') {
      recommendations.push({
        customerId: r.customerId,
        customerName: r.customerName,
        action: 'CLIENT_VIP',
        priority: 'LOW',
        urgencyScore: 45,
        reason: `Top contributeur (${r.invoiceCount} factures, ${r.revenueTtc} ${state.company.currency}). Maintenir le suivi prioritaire.`,
        segment: r.rfmSegment,
      });
    } else if (r.rfmSegment === 'LOYAL') {
      recommendations.push({
        customerId: r.customerId,
        customerName: r.customerName,
        action: 'OFFRE_FIDELITE',
        priority: 'MEDIUM',
        urgencyScore: 60,
        reason: `Fréquence stable (${r.invoiceCount} factures). Opportunité de montée en gamme ou conditionnement carton.`,
        segment: r.rfmSegment,
      });
    }
  }
  recommendations.sort((a, b) => b.urgencyScore - a.urgencyScore);

  // Sales evolution buckets
  const bucketCount = periodDays === 30 ? 6 : periodDays === 90 ? 6 : 6;
  const bucketMs = msPeriod / bucketCount;
  const salesEvolution = Array.from({ length: bucketCount }, (_, idx) => {
    const startMs = now - msPeriod + idx * bucketMs;
    const endMs = startMs + bucketMs;
    const bucketInvoices = salesPeriod.filter((i) => {
      const t = getInvoiceDateMs(i);
      return t >= startMs && (idx === bucketCount - 1 ? t <= endMs + dayMs : t < endMs);
    });
    const d1 = new Date(startMs);
    const d2 = new Date(Math.min(endMs, now));
    const fmt = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {
      label: `${fmt(d1)}–${fmt(d2)}`,
      startDate: d1.toISOString(),
      endDate: d2.toISOString(),
      salesTtc: sumRevenue(bucketInvoices),
      collectedAmount: sumPaid(bucketInvoices),
      returnedAmount: sumReturns(bucketInvoices),
      invoiceCount: bucketInvoices.length,
    };
  });

  // Top products in period
  const prodMap = new Map();
  for (const inv of salesPeriod) {
    const cid = getInvoiceCustomerId(inv);
    for (const line of inv.lignes || []) {
      const name = line.nomProduit || line.designation || 'Article';
      const qty = Number(line.quantite || 0);
      const rev = Number(line.sousTotal ?? qty * Number(line.prixUnitaire || 0));
      const existing = prodMap.get(name) || { productName: name, quantity: 0, revenueTtc: 0, customers: new Set() };
      existing.quantity += qty;
      existing.revenueTtc = round3(existing.revenueTtc + rev);
      if (cid) existing.customers.add(cid);
      prodMap.set(name, existing);
    }
  }
  const topProducts = Array.from(prodMap.values())
    .map((p) => ({ productName: p.productName, quantity: p.quantity, revenueTtc: p.revenueTtc, customerCount: p.customers.size }))
    .sort((a, b) => b.revenueTtc - a.revenueTtc)
    .slice(0, 6);

  // Segment breakdown (only real assigned segments + explicit NON_SEGMENTE)
  const segMap = new Map();
  for (const entry of customerSalesAll) {
    const seg = entry.customer.segment || 'UNASSIGNED';
    const item = segMap.get(seg) || { segment: seg, customerCount: 0, activeCount: 0, revenueTtc: 0, remainingBalance: 0 };
    item.customerCount += 1;
    if (activeSetPeriod.has(Number(entry.customer.id))) item.activeCount += 1;
    item.revenueTtc = round3(item.revenueTtc + entry.periodRevenueTtc);
    item.remainingBalance = round3(item.remainingBalance + entry.remainingBalance);
    segMap.set(seg, item);
  }
  const segmentBreakdown = Array.from(segMap.values()).sort((a, b) => b.revenueTtc - a.revenueTtc || b.customerCount - a.customerCount);

  const grossSalesTtc = sumRevenue(salesPeriod);
  const returnedAmount = sumReturns(salesPeriod);
  const collectedAmount = sumPaid(salesPeriod);
  const remainingBalance = sumRemaining(salesPeriod);
  const prevRevenue = sumRevenue(salesPrevPeriod);

  return {
    generatedAt: nowIso(),
    periodDays,
    dataSource: 'IN_MEMORY_STUB',
    activeDefinitionDays: periodDays,
    kpis: {
      activeCustomers30d: activeSet30.size,
      activeCustomers90d: activeSet90.size,
      activeCustomersPeriod: activeSetPeriod.size,
      totalCustomers,
      revenue30d,
      revenue90d,
      revenuePeriod: grossSalesTtc,
      averageTicket90d,
      averageTicketPeriod: salesPeriod.length > 0 ? round3(grossSalesTtc / salesPeriod.length) : 0,
      purchaseFrequency90d,
      retentionRate90d,
      newCustomers90d,
      newCustomersPeriod,
      inactiveCustomers90d,
    },
    financial: {
      grossSalesTtc,
      netSalesTtc: round3(Math.max(0, grossSalesTtc - returnedAmount)),
      collectedAmount,
      returnedAmount,
      returnsCount: countReturns(salesPeriod),
      remainingBalance,
      cancelledCount,
      invoiceCount: salesPeriod.length,
    },
    previousPeriod: {
      revenueTtc: prevRevenue,
      collectedAmount: sumPaid(salesPrevPeriod),
      activeCustomers: activeSetPrev.size,
      newCustomers: newCustomersPrev,
      invoiceCount: salesPrevPeriod.length,
      averageTicket: salesPrevPeriod.length > 0 ? round3(prevRevenue / salesPrevPeriod.length) : 0,
    },
    salesEvolution,
    topProducts,
    segmentBreakdown,
    abcSegmentation: {
      items: abcItems,
      summary: {
        classACount,
        classBCount,
        classCCount,
        classAPercentOfTotal: Number(((classACount / abcLen) * 100).toFixed(1)),
        classBPercentOfTotal: Number(((classBCount / abcLen) * 100).toFixed(1)),
        classCPercentOfTotal: Number(((classCCount / abcLen) * 100).toFixed(1)),
      },
    },
    rfmScores,
    recommendations,
  };
}

function getDashboardResponse() {
  const totalStockValue = state.products.reduce((s, p) => s + Number(p.valeurStock || 0), 0);
  const sales = getActiveSalesInvoices();
  const salesTotal = round3(sales.reduce((s, i) => s + Number(i.montantTTC ?? i.totalTtc ?? 0), 0));
  const collectedTotal = round3(sales.reduce((s, i) => s + Number(i.montantPaye ?? 0), 0));
  const remainingTotal = round3(sales.reduce((s, i) => s + Number(i.resteAPayer ?? 0), 0));
  const returnsAmount = round3(sales.reduce((s, i) => s + getInvoiceReturnedAmount(i), 0));
  const returnsCount = sales.reduce((s, i) => s + getInvoiceActiveReturns(i).length, 0);
  const pendingInvoices = sales.filter((i) => i.paymentStatus !== 'PAID').length;
  const paymentRate = salesTotal > 0 ? Number(((collectedTotal / salesTotal) * 100).toFixed(1)) : 0;
  return {
    scope: 'GLOBAL',
    period: 'MONTH',
    statistics: {
      totalProducts: state.products.length,
      totalStockValue: round3(totalStockValue),
      pendingInvoices,
      monthlyRevenue: salesTotal,
      salesInvoicesCount: sales.length,
      monthlySalesRevenue: salesTotal,
      monthlyGrossProfit: round3(salesTotal * 0.24),
      monthlyNetCashFlow: round3(collectedTotal - returnsAmount),
      purchaseInvoicesCount: state.invoices.filter((i) => (i.typeFacture || i.type) === 'ACHAT').length,
      monthlyPurchases: 0,
    },
    financial: {
      collectedAmount: collectedTotal,
      remainingToCollect: remainingTotal,
      returnsCount,
      returnsAmount,
    },
    sessionsSummary: {
      total: 1,
      open: 1,
      closed: 0,
      scheduled: 1,
      present: 1,
      totalRevenue: salesTotal,
    },
    recentActivities: state.movements.slice(0, 5).map((m) => ({
      id: m.id,
      type: m.type,
      description: m.reason,
      timestamp: m.timestamp,
      user: m.user,
      status: 'OK',
      route: '/app/stock',
    })),
    metrics: {
      productsChangePercent: 4.5,
      stockChangePercent: 2.1,
      invoicesChangePercent: 8.0,
      revenueChangePercent: 12.3,
    },
    kpiIndicatifs: {
      grossMarginRatePercent: 24.5,
      paymentRatePercent: paymentRate,
      averageTicketTtc: sales.length > 0 ? round3(salesTotal / sales.length) : 0,
      stockCoverageDays: 42,
    },
  };
}

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const apiPath = url.pathname.replace(/^\/api/, '') || '/';

  if (method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  // Setup
  if (apiPath === '/setup/status' && method === 'GET') return sendJson(res, 200, getSetupStatus());
  if (apiPath === '/setup/company' && method === 'GET') return sendJson(res, 200, state.company);
  if (apiPath === '/setup/company' && method === 'POST') {
    const body = await readJsonBody(req);
    Object.assign(state.company, body);
    return sendJson(res, 200, getSetupStatus());
  }
  if (apiPath === '/setup/admin' && method === 'POST') return sendJson(res, 200, getSetupStatus());
  if (apiPath === '/setup/location' && method === 'POST') return sendJson(res, 200, getSetupStatus());
  if (apiPath === '/setup/finalize' && method === 'POST') {
    state.setupCompleted = true;
    return sendJson(res, 200, getSetupStatus());
  }

  // Auth
  if (apiPath === '/auth/login' && method === 'POST') {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || !password) {
      return sendJson(res, 401, { message: 'Invalid credentials' });
    }
    const existing = state.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    const user = existing
      ? { id: existing.id, fullName: existing.fullName, role: existing.role, preferredLanguage: existing.preferredLanguage, gender: existing.gender }
      : { id: uid('user'), fullName: username, role: username.toLowerCase() === 'agent' ? 'AGENT' : 'ADMIN', preferredLanguage: 'fr' };
    const token = `demo-token-${crypto.randomBytes(12).toString('hex')}`;
    sessions.set(token, user);
    return sendJson(res, 200, { token, user });
  }
  if (apiPath === '/auth/validate' && method === 'POST') {
    const body = await readJsonBody(req);
    const user = sessions.get(body.token);
    if (!user) return sendJson(res, 200, { valid: false });
    return sendJson(res, 200, { valid: true, username: user.fullName, role: user.role });
  }

function buildEnterpriseConfigPayload() {
  const ec = state.enterpriseConfig;
  const enabledSet = new Set(ec.enabledModules);
  const activeProfileSet = new Set(ec.activeProfiles);
  const modules = ec.modules.map((m) => ({
    ...m,
    enabled: enabledSet.has(m.key),
    blockingActiveDependents: ec.modules
      .filter((other) => enabledSet.has(other.key) && other.dependsOn.includes(m.key))
      .map((other) => other.key),
  }));
  return {
    layers: ec.layers,
    profiles: ec.profiles.map((p) => ({ ...p, active: activeProfileSet.has(p.key) })),
    modules,
    permissionsMatrix: ec.permissionsMatrix,
    effectivePermissions: ec.permissionsMatrix.filter((p) => p.roles.includes('ADMIN')).map((p) => p.key),
  };
}

function enableWithDependencies(enabledSet, modKey) {
  const def = state.enterpriseConfig.modules.find((m) => m.key === modKey);
  if (!def) return;
  for (const dep of def.dependsOn) enableWithDependencies(enabledSet, dep);
  enabledSet.add(modKey);
}

// Company & System Health
  if (apiPath === '/admin/company' && method === 'GET') return sendJson(res, 200, state.company);
  if (apiPath === '/admin/company' && method === 'PUT') {
    const body = await readJsonBody(req);
    const allowed = ['companyName', 'storeName', 'address', 'phone', 'email', 'country', 'currency', 'language', 'vatRate'];
    for (const key of allowed) {
      if (key in body) state.company[key] = body[key];
    }
    return sendJson(res, 200, state.company);
  }
  if (apiPath === '/enterprise/config' && method === 'GET') {
    return sendJson(res, 200, buildEnterpriseConfigPayload());
  }
  if (apiPath === '/enterprise/config/profiles' && method === 'PUT') {
    const body = await readJsonBody(req);
    const validKeys = new Set(state.enterpriseConfig.profiles.map((p) => p.key));
    const nextProfiles = Array.isArray(body.activeProfiles)
      ? body.activeProfiles.filter((k) => validKeys.has(k))
      : state.enterpriseConfig.activeProfiles;
    state.enterpriseConfig.activeProfiles = nextProfiles;
    if (body.applyRecommended) {
      const enabledSet = new Set(state.enterpriseConfig.enabledModules);
      for (const p of state.enterpriseConfig.profiles) {
        if (nextProfiles.includes(p.key)) {
          for (const mk of p.recommendedModules) enableWithDependencies(enabledSet, mk);
        }
      }
      state.enterpriseConfig.enabledModules = Array.from(enabledSet);
    }
    return sendJson(res, 200, buildEnterpriseConfigPayload());
  }
  const entModMatch = apiPath.match(/^\/enterprise\/config\/modules\/([^/]+)$/);
  if (entModMatch && method === 'PATCH') {
    const modKey = decodeURIComponent(entModMatch[1]);
    const body = await readJsonBody(req);
    const def = state.enterpriseConfig.modules.find((m) => m.key === modKey);
    if (!def) return sendJson(res, 404, { error: `Unknown module: ${modKey}` });
    const enabledSet = new Set(state.enterpriseConfig.enabledModules);
    if (body.enabled) {
      enableWithDependencies(enabledSet, modKey);
    } else {
      if (def.coreLocked) {
        return sendJson(res, 409, { error: `Core module ${modKey} cannot be disabled.` });
      }
      const blockers = state.enterpriseConfig.modules
        .filter((other) => enabledSet.has(other.key) && other.dependsOn.includes(modKey))
        .map((other) => other.key);
      if (blockers.length > 0) {
        return sendJson(res, 409, { error: `Module required by active dependent(s): ${blockers.join(', ')}` });
      }
      enabledSet.delete(modKey);
    }
    state.enterpriseConfig.enabledModules = Array.from(enabledSet);
    return sendJson(res, 200, buildEnterpriseConfigPayload());
  }
  if (apiPath === '/system/health' && method === 'GET') {
    return sendJson(res, 200, {
      status: 'UP',
      uptimeSeconds: Math.floor(process.uptime()),
      dbStatus: 'IN_MEMORY_STUB',
      memory: { heapUsedMb: 42, heapMaxMb: 512, heapPercent: 8, nonHeapUsedMb: 12 },
      disk: { freeGb: 20, totalGb: 40, usedPercent: 50 },
      activeThreads: 4,
      warnings: [],
      jvmVersion: `Node.js ${process.version}`,
      osInfo: `${process.platform} ${process.arch}`,
    });
  }

  // Dashboard
  if (apiPath === '/dashboard' && method === 'GET') return sendJson(res, 200, getDashboardResponse());
  if (apiPath === '/dashboard/aggregate' && method === 'GET') {
    const dashboard = getDashboardResponse();
    return sendJson(res, 200, {
      scope: 'GLOBAL',
      period: url.searchParams.get('period') || 'MONTH',
      dashboard,
      topSellingProducts: state.products.slice(0, 4).map((p, idx) => ({
        productId: p.id,
        productName: p.nom,
        label: p.nom,
        salesCount: 15 - idx * 3,
        totalRevenue: Number((p.prixVente * (15 - idx * 3)).toFixed(3)),
        sku: p.sku,
        maxSales: 15,
      })),
      stockAlerts: state.products
        .filter((p) => p.stockTotal <= 10)
        .map((p) => ({
          productId: p.id,
          productName: p.nom,
          currentStock: p.stockTotal,
          alertThreshold: 10,
          status: p.stockTotal === 0 ? 'critical' : 'warning',
          sku: p.sku,
          locationCode: 'MAG-01',
        })),
      revenueChart: Array.from({ length: 7 }, (_, i) => ({
        date: new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10),
        value: Number((120 + i * 35).toFixed(3)),
      })),
      totalProducts: state.products.length,
      totalStockValue: dashboard.statistics.totalStockValue,
    });
  }
  if (apiPath === '/dashboard/activities' && method === 'GET') return sendJson(res, 200, getDashboardResponse());
  if (apiPath === '/dashboard/statistics' && method === 'GET') return sendJson(res, 200, getDashboardResponse().statistics);
  if (apiPath === '/dashboard/product-profitability' && method === 'GET') return sendJson(res, 200, []);
  if (apiPath === '/dashboard/dead-stock' && method === 'GET') return sendJson(res, 200, []);
  if (apiPath === '/dashboard/rotation-stock' && method === 'GET') return sendJson(res, 200, []);
  if (apiPath === '/dashboard/abc-analysis' && method === 'GET') return sendJson(res, 200, { a: [], b: [], c: [] });
  if (apiPath === '/dashboard/product-health' && method === 'GET') return sendJson(res, 200, paginate([], url));
  if (apiPath === '/dashboard/recommendations' && method === 'GET') return sendJson(res, 200, { recommendations: [] });

  // Catalog brands & technical attribute definitions (shared single repository)
  if (apiPath === '/catalog/brands' && method === 'GET') return sendJson(res, 200, state.catalogBrands);
  if (apiPath === '/catalog/brands' && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const body = await readJsonBody(req);
    const brand = { id: uid('brand'), code: String(body.code || '').toUpperCase() || uid('BR'), name: String(body.name || 'Marque'), country: String(body.country || 'TN') };
    state.catalogBrands.push(brand);
    return sendJson(res, 201, brand);
  }
  if (apiPath === '/catalog/attributes' && method === 'GET') return sendJson(res, 200, state.catalogAttributes);
  if (apiPath === '/catalog/attributes' && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const body = await readJsonBody(req);
    const attr = { id: uid('attr'), code: String(body.code || uid('attr')), label: String(body.label || 'Attribut'), type: body.type || 'TEXT', unit: body.unit || '', sector: body.sector || 'COMMON', options: Array.isArray(body.options) ? body.options : [] };
    state.catalogAttributes.push(attr);
    return sendJson(res, 201, attr);
  }

  // Helper closures for category tree integrity and single-repository projection
  const getCategoryDescendantIds = (rootId) => {
    const visited = new Set([rootId]);
    const queue = [rootId];
    while (queue.length) {
      const curr = queue.shift();
      for (const c of state.categories) {
        if (c.parentId === curr && !visited.has(c.id)) {
          visited.add(c.id);
          queue.push(c.id);
        }
      }
    }
    return visited;
  };
  const enrichCategory = (cat) => {
    const directProducts = state.products.filter((p) => p.categorieId === cat.id);
    const subtreeIds = getCategoryDescendantIds(cat.id);
    const subtreeProducts = state.products.filter((p) => subtreeIds.has(p.categorieId));
    const childCount = state.categories.filter((c) => c.parentId === cat.id).length;
    return {
      ...cat,
      parentId: cat.parentId ?? null,
      actif: cat.actif !== false,
      nombreProduits: directProducts.length,
      nombreProduitsTotal: subtreeProducts.length,
      nombreEnfants: childCount,
      valeurStockTotal: round3(subtreeProducts.reduce((s, p) => s + Number(p.valeurStock || 0), 0)),
      valeurCommercialeTotal: round3(subtreeProducts.reduce((s, p) => s + Number(p.valeurCommerciale || 0), 0)),
    };
  };
  const enrichProduct = (p) => {
    const brandObj = state.catalogBrands.find((b) => b.id === p.brandId) || state.catalogBrands.find((b) => b.name === p.attributs?.brand);
    const refs = Array.isArray(p.references) ? p.references : [];
    const primaryRef = refs.find((r) => r.isPrimary)?.code || p.attributs?.manufacturerRef || p.sku || '';
    const attrs = p.attributs || {};
    const attrCount = Object.values(attrs).filter((v) => v !== '' && v != null).length;
    const comps = Array.isArray(p.compatibilities) ? p.compatibilities : [];
    const cat = state.categories.find((c) => c.id === p.categorieId);
    return {
      ...p,
      categorie: cat?.nom ?? p.categorie ?? '',
      conditioningSummary: p.unitHierarchy?.conditioningSummary ?? p.conditioningSummary ?? [],
      enterprise: {
        brandId: brandObj?.id ?? p.brandId ?? '',
        brandName: brandObj?.name ?? attrs.brand ?? '',
        sectors: Array.isArray(p.sectors) ? p.sectors : [],
        references: refs,
        referenceCount: refs.length,
        primaryReference: primaryRef,
        attributeMap: attrs,
        attributeCount: attrCount,
        compatibilities: comps,
        compatibilityCount: comps.length,
      },
    };
  };

  // Categories (hierarchical with cycle detection, dependency guard, and product reassignment)
  if (apiPath === '/categories/all' && method === 'GET') {
    return sendJson(res, 200, state.categories.map(enrichCategory));
  }
  if (apiPath === '/categories' && method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const list = state.categories
      .filter((c) => !q || c.nom.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q))
      .map(enrichCategory);
    return sendJson(res, 200, paginate(list, url));
  }
  if (apiPath === '/categories' && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const body = await readJsonBody(req);
    const parentId = body.parentId ? String(body.parentId) : null;
    if (parentId && !state.categories.some((c) => c.id === parentId)) {
      return sendJson(res, 400, { error: 'PARENT_NOT_FOUND', message: 'Catégorie parente introuvable.' });
    }
    const cat = {
      id: uid('cat'),
      nom: String(body.nom || body.name || 'Nouvelle catégorie').trim(),
      description: String(body.description || '').trim(),
      icon: body.icon || 'pricetag',
      parentId,
      actif: body.actif !== false,
      couleur: body.couleur || '#2563eb',
      nombreProduits: 0,
      nombreProduitsTotal: 0,
      valeurStockTotal: 0,
      valeurCommercialeTotal: 0,
      dateCreation: nowIso(),
      dateModification: nowIso(),
    };
    state.categories.push(cat);
    state.audits.unshift({ id: uid('aud'), action: 'CREATE', entityType: 'CATEGORY', entityId: cat.id, username: 'admin', description: `Catégorie créée: ${cat.nom}`, timestamp: nowIso() });
    return sendJson(res, 201, enrichCategory(cat));
  }
  const catMatch = apiPath.match(/^\/categories\/([^/]+)(\/produits)?$/);
  if (catMatch) {
    const catId = decodeURIComponent(catMatch[1]);
    const cat = state.categories.find((c) => c.id === catId);
    if (catMatch[2] === '/produits' && method === 'GET') {
      const subtree = getCategoryDescendantIds(catId);
      const list = state.products.filter((p) => subtree.has(p.categorieId)).map(enrichProduct);
      return sendJson(res, 200, paginate(list, url));
    }
    if (catMatch[2] === '/produits' && method === 'PATCH') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      if (!cat) return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Catégorie introuvable.' });
      const body = await readJsonBody(req);
      const ids = Array.isArray(body.produitIds) ? body.produitIds.map(String) : [];
      let updatedCount = 0;
      for (const pid of ids) {
        const prod = state.products.find((p) => p.id === pid);
        if (prod) {
          prod.categorieId = cat.id;
          prod.categorie = cat.nom;
          updatedCount += 1;
        }
      }
      state.audits.unshift({ id: uid('aud'), action: 'RECLASSIFY', entityType: 'CATEGORY', entityId: cat.id, username: 'admin', description: `${updatedCount} produit(s) déplacé(s) vers ${cat.nom}`, timestamp: nowIso() });
      return sendJson(res, 200, { categoryId: cat.id, updatedCount });
    }
    if (method === 'GET') return cat ? sendJson(res, 200, enrichCategory(cat)) : sendJson(res, 404, { message: 'Category not found' });
    if (method === 'PUT') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      if (!cat) return sendJson(res, 404, { message: 'Category not found' });
      const body = await readJsonBody(req);
      if (body.parentId !== undefined) {
        const nextParent = body.parentId ? String(body.parentId) : null;
        if (nextParent) {
          const descendants = getCategoryDescendantIds(cat.id);
          if (descendants.has(nextParent)) {
            return sendJson(res, 409, { error: 'CATEGORY_CYCLE', message: 'Référence circulaire interdite : une catégorie ne peut pas dépendre d’elle-même ni de l’une de ses sous-catégories.' });
          }
          if (!state.categories.some((c) => c.id === nextParent)) {
            return sendJson(res, 400, { error: 'PARENT_NOT_FOUND', message: 'Catégorie parente introuvable.' });
          }
        }
        cat.parentId = nextParent;
      }
      if (body.nom !== undefined) cat.nom = String(body.nom).trim() || cat.nom;
      if (body.description !== undefined) cat.description = String(body.description);
      if (body.icon !== undefined) cat.icon = body.icon;
      if (body.couleur !== undefined) cat.couleur = body.couleur;
      if (body.actif !== undefined) cat.actif = Boolean(body.actif);
      cat.dateModification = nowIso();
      for (const p of state.products) {
        if (p.categorieId === cat.id) p.categorie = cat.nom;
      }
      return sendJson(res, 200, enrichCategory(cat));
    }
    if (method === 'DELETE') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      if (!cat) return sendJson(res, 404, { message: 'Category not found' });
      const childCount = state.categories.filter((c) => c.parentId === catId).length;
      const productsCount = state.products.filter((p) => p.categorieId === catId).length;
      if (childCount > 0) {
        return sendJson(res, 409, { error: 'CATEGORY_HAS_CHILDREN', childCount, productsCount, message: `Suppression refusée : cette catégorie contient ${childCount} sous-catégorie(s).` });
      }
      if (productsCount > 0) {
        return sendJson(res, 409, { error: 'CATEGORY_HAS_PRODUCTS', childCount, productsCount, message: `Suppression refusée : ${productsCount} produit(s) y sont classés.` });
      }
      state.categories = state.categories.filter((c) => c.id !== catId);
      state.audits.unshift({ id: uid('aud'), action: 'DELETE', entityType: 'CATEGORY', entityId: catId, username: 'admin', description: `Catégorie supprimée: ${cat.nom}`, timestamp: nowIso() });
      return res.writeHead(204).end();
    }
  }

  // Products (single repository for Catalog, Universal Catalog, Sales, Stock, Purchases)
  if (apiPath === '/produits/tax-definitions' && method === 'GET') {
    return sendJson(res, 200, [
      { code: 'TVA_19', name: 'TVA 19%', rate: 19 },
      { code: 'TVA_13', name: 'TVA 13%', rate: 13 },
      { code: 'TVA_7', name: 'TVA 7%', rate: 7 },
      { code: 'EXONERE', name: 'Exonéré (0%)', rate: 0 },
    ]);
  }
  if (apiPath === '/produits/check-sku' && method === 'GET') {
    const sku = (url.searchParams.get('sku') || '').toLowerCase();
    const exists = state.products.some((p) => p.sku.toLowerCase() === sku);
    return sendJson(res, 200, { sku, exists, available: !exists, archived: false });
  }
  if (apiPath === '/produits/stock-movements/recent' && method === 'GET') {
    return sendJson(res, 200, paginate(state.movements, url));
  }
  if ((apiPath === '/produits' || apiPath === '/produits/search') && method === 'GET') {
    const q = (url.searchParams.get('q') || url.searchParams.get('search') || '').trim().toLowerCase();
    const categoryId = (url.searchParams.get('categoryId') || url.searchParams.get('categorieId') || '').trim();
    const brandParam = (url.searchParams.get('brand') || url.searchParams.get('brandId') || '').trim().toLowerCase();
    const sectorParam = (url.searchParams.get('sector') || '').trim().toUpperCase();
    const statutParam = (url.searchParams.get('statut') || '').trim().toUpperCase();
    const sortBy = (url.searchParams.get('sortBy') || url.searchParams.get('sort') || 'dateCreation').trim();
    const sortOrder = (url.searchParams.get('sortOrder') || url.searchParams.get('direction') || 'DESC').trim().toUpperCase();

    const allowedCatIds = categoryId ? getCategoryDescendantIds(categoryId) : null;
    let list = state.products.map(enrichProduct).filter((p) => {
      if (allowedCatIds && !allowedCatIds.has(p.categorieId)) return false;
      if (statutParam) {
        if (statutParam === 'RUPTURE' && Number(p.stockTotal || 0) > 0 && p.statut !== 'RUPTURE') return false;
        if (statutParam === 'STOCK_FAIBLE' && p.statut !== 'STOCK_FAIBLE') return false;
        if (statutParam === 'DISPONIBLE' && (Number(p.stockTotal || 0) <= 0 || p.statut === 'RUPTURE')) return false;
      }
      if (brandParam && brandParam !== 'all') {
        const bId = String(p.enterprise?.brandId || '').toLowerCase();
        const bName = String(p.enterprise?.brandName || '').toLowerCase();
        if (bId !== brandParam && bName !== brandParam) return false;
      }
      if (sectorParam && sectorParam !== 'ALL') {
        if (!(p.enterprise?.sectors || []).includes(sectorParam)) return false;
      }
      if (q) {
        const hay = [
          p.nom,
          p.sku,
          p.codeBarres,
          p.categorie,
          p.enterprise?.brandName,
          p.attributs?.manufacturerRef,
          p.attributs?.oemRef,
          p.attributs?.supplierRef,
          ...(p.enterprise?.references || []).map((r) => r.code),
        ].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortOrder === 'ASC' ? 1 : -1;
    list.sort((a, b) => {
      if (sortBy === 'nom' || sortBy === 'designation') return a.nom.localeCompare(b.nom) * dir;
      if (sortBy === 'sku') return a.sku.localeCompare(b.sku) * dir;
      if (sortBy === 'prixVente' || sortBy === 'price') return (Number(a.prixVente || 0) - Number(b.prixVente || 0)) * dir;
      if (sortBy === 'stockTotal' || sortBy === 'stock') return (Number(a.stockTotal || 0) - Number(b.stockTotal || 0)) * dir;
      return 0;
    });

    return sendJson(res, 200, paginate(list, url));
  }
  if (apiPath === '/produits' && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const body = await readJsonBody(req);
    const cat = state.categories.find((c) => c.id === body.categorieId);
    const id = uid('prod');
    const salePrice = Number(body.prix?.prixVente ?? body.prixVente ?? 0);
    const purchasePrice = Number(body.prix?.prixAchat ?? body.prixAchat ?? 0);
    const created = {
      id,
      sku: body.sku || id.toUpperCase(),
      nom: body.nom || 'Produit',
      description: body.description || '',
      categorie: cat?.nom || '',
      categorieId: body.categorieId || '',
      prixVente: salePrice,
      stockTotal: 0,
      valeurStock: 0,
      valeurCommerciale: 0,
      statut: 'RUPTURE',
      actif: true,
      codeBarres: body.codeBarres || '',
      taxCode: body.taxCode || 'TVA_19',
      attributs: body.attributs || {},
      references: [{ id: uid('ref'), type: 'INTERNAL', code: body.sku || id.toUpperCase(), brandOrSource: 'SMP Lite', isPrimary: true, notes: '' }],
      compatibilities: [],
      sectors: [],
      fournisseurs: [],
      stock: {},
      unitHierarchy: {
        baseUnit: 'PIECE',
        baseUnitLabel: 'Pièce',
        rules: [],
        availableUnits: ['PIECE'],
        salesAllowedUnits: ['PIECE'],
        defaultSaleUnit: 'PIECE',
        salePrices: { PIECE: salePrice },
        purchasePrices: { PIECE: purchasePrice },
        currencyCode: state.company.currency,
        conditioningSummary: [],
      },
      pricing: {
        prixAchat: purchasePrice,
        prixAchatHt: purchasePrice,
        prixVente: salePrice,
        prixVenteTaxe: salePrice,
        margePercentage: purchasePrice > 0 ? round3(((salePrice - purchasePrice) / purchasePrice) * 100) : 0,
        tvaApplicable: Boolean(body.prix?.tvaApplicable ?? true),
        tauxTva: Number(body.prix?.tauxTva ?? 19),
        devise: state.company.currency,
        pricingSchemaVersion: 1,
        dateLastUpdate: nowIso(),
      },
    };
    state.products.unshift(created);
    return sendJson(res, 201, enrichProduct(created));
  }
  const prodMatch = apiPath.match(/^\/produits\/([^/]+)(\/.*)?$/);
  if (prodMatch) {
    const prodId = decodeURIComponent(prodMatch[1]);
    const sub = prodMatch[2] || '';
    const product = state.products.find((p) => p.id === prodId);
    if (sub === '/stock-movements' && method === 'GET') {
      return sendJson(res, 200, paginate(state.movements.filter((m) => m.productId === prodId), url));
    }
    if (!product) return sendJson(res, 404, { message: 'Product not found' });
    if (sub === '' && method === 'GET') return sendJson(res, 200, enrichProduct(product));
    if (sub === '' && method === 'PUT') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      const body = await readJsonBody(req);
      if (body.categorieId !== undefined) {
        const cat = state.categories.find((c) => c.id === body.categorieId);
        product.categorieId = body.categorieId;
        product.categorie = cat?.nom ?? product.categorie;
      }
      Object.assign(product, body);
      return sendJson(res, 200, enrichProduct(product));
    }
    if (sub === '' && method === 'DELETE') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      state.products = state.products.filter((p) => p.id !== prodId);
      return res.writeHead(204).end();
    }
    if (sub === '/brand' && method === 'PUT') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      const body = await readJsonBody(req);
      product.brandId = body.brandId || '';
      const brand = state.catalogBrands.find((b) => b.id === product.brandId);
      product.attributs = { ...(product.attributs || {}), brand: brand?.name || '' };
      if (Array.isArray(body.sectors)) product.sectors = body.sectors;
      return sendJson(res, 200, enrichProduct(product));
    }
    if (sub === '/attributes' && method === 'PUT') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      const body = await readJsonBody(req);
      product.attributs = { ...(product.attributs || {}), ...(body.attributes || body) };
      return sendJson(res, 200, enrichProduct(product));
    }
    if (sub === '/references' && method === 'POST') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      const body = await readJsonBody(req);
      product.references = Array.isArray(product.references) ? product.references : [];
      if (body.isPrimary) product.references.forEach((r) => { r.isPrimary = false; });
      product.references.push({ id: uid('ref'), type: body.type || 'OEM', code: String(body.code || '').trim(), brandOrSource: String(body.brandOrSource || ''), isPrimary: Boolean(body.isPrimary), notes: String(body.notes || '') });
      return sendJson(res, 200, enrichProduct(product));
    }
    const refDelMatch = sub.match(/^\/references\/([^/]+)$/);
    if (refDelMatch && method === 'DELETE') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      const refId = decodeURIComponent(refDelMatch[1]);
      product.references = (product.references || []).filter((r) => r.id !== refId);
      return sendJson(res, 200, enrichProduct(product));
    }
    if (sub === '/compatibilities' && method === 'POST') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      const body = await readJsonBody(req);
      product.compatibilities = Array.isArray(product.compatibilities) ? product.compatibilities : [];
      product.compatibilities.push({ id: uid('comp'), ...body });
      return sendJson(res, 200, enrichProduct(product));
    }
    const compDelMatch = sub.match(/^\/compatibilities\/([^/]+)$/);
    if (compDelMatch && method === 'DELETE') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      const compId = decodeURIComponent(compDelMatch[1]);
      product.compatibilities = (product.compatibilities || []).filter((c) => c.id !== compId);
      return sendJson(res, 200, enrichProduct(product));
    }
    if (sub === '/unit-hierarchy' && method === 'GET') return sendJson(res, 200, product.unitHierarchy);
    if (sub === '/pricing-v2' && method === 'GET') {
      return sendJson(res, 200, {
        schemaVersion: 1,
        purchaseReferenceHt: null,
        saleReferenceTtc: null,
        historicalLegacy: {
          purchaseAmount: String(product.pricing?.prixAchat ?? 0),
          purchaseBasis: 'LEGACY_UNKNOWN',
          saleAmount: String(product.pricing?.prixVente ?? 0),
          saleBasis: 'HT',
          currencyCode: state.company.currency,
        },
        saleHtProjection: null,
      });
    }
    if (sub === '/stock-availability' && method === 'GET') {
      return sendJson(res, 200, {
        produitId: product.id,
        baseUnit: product.unitHierarchy?.baseUnit || 'PIECE',
        quantityInBase: product.stockTotal || 0,
        views: [{ unit: product.unitHierarchy?.baseUnit || 'PIECE', label: 'Pièce', quantity: product.stockTotal || 0 }],
        displaySummary: `${product.stockTotal || 0} Pièce`,
      });
    }
    if (sub === '/invoice-context' && method === 'GET') {
      return sendJson(res, 200, { product: enrichProduct(product), defaultLocation: 'MAG-01', availableLocations: [] });
    }
  }

  // Locations (admin & agent)
  if (/^\/(admin|agent)\/stock\/locations\/default$/.test(apiPath) && method === 'GET') {
    const def = state.locations.find((l) => l.isDefault) || state.locations[0];
    return sendJson(res, 200, { code: def.code, label: def.label, id: def.id });
  }
  if (apiPath === '/sales/stock-location' && method === 'GET') {
    const def = state.locations.find((l) => l.isDefault) || state.locations[0];
    return sendJson(res, 200, { locationId: def.id, locationCode: def.code, label: def.label });
  }
  if (/^\/(admin|agent)\/stock\/locations\/active$/.test(apiPath) && method === 'GET') {
    return sendJson(res, 200, state.locations.filter((l) => l.active));
  }
  if (/^\/(admin|agent)\/stock\/locations\/tree$/.test(apiPath) && method === 'GET') {
    const roots = state.locations.filter((l) => !l.parentCode).map((r) => ({
      ...r,
      children: state.locations.filter((c) => c.parentCode === r.code),
    }));
    return sendJson(res, 200, roots);
  }
  if (/^\/(admin|agent)\/stock\/locations\/policy$/.test(apiPath) && method === 'GET') {
    return sendJson(res, 200, { multiLocationEnabled: true, requireLocationOnSale: false, defaultLocationCode: 'MAG-01' });
  }

  // Stock balances
  if (apiPath === '/stock/balances/summary' && method === 'GET') {
    const totalQty = state.products.reduce((s, p) => s + Number(p.stockTotal || 0), 0);
    return sendJson(res, 200, { totalProducts: state.products.length, totalQuantity: totalQty, lowStockCount: 1, outOfStockCount: 0 });
  }
  if (apiPath === '/stock/balances/per-location' && method === 'GET') {
    return sendJson(res, 200, state.locations.map((l) => ({ locationCode: l.code, label: l.label, productCount: state.products.length, totalQuantity: 50 })));
  }

  // Invoices
  if (apiPath === '/factures' && method === 'GET') {
    const typeFilter = (url.searchParams.get('type') || '').toUpperCase();
    const statutFilter = (url.searchParams.get('statut') || '').toUpperCase();
    const customerIdFilter = url.searchParams.get('customerId');
    const supplierIdFilter = url.searchParams.get('supplierId');
    const q = (url.searchParams.get('search') || url.searchParams.get('q') || '').trim().toLowerCase();

    const filtered = state.invoices.filter((inv) => {
      if (typeFilter && (inv.typeFacture || inv.type || '').toUpperCase() !== typeFilter) return false;
      if (statutFilter && (inv.statut || inv.paymentStatus || '').toUpperCase() !== statutFilter) return false;
      if (customerIdFilter && String(getInvoiceCustomerId(inv) ?? '') !== String(customerIdFilter)) return false;
      if (supplierIdFilter && String(inv.supplierId ?? inv.fournisseur?.id ?? inv.acheteur?.supplierId ?? '') !== String(supplierIdFilter)) return false;
      if (q) {
        const hay = `${inv.numeroFacture || ''} ${inv.acheteur?.nom || inv.client?.nom || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const page = paginate(filtered, url);
    const active = filtered.filter((i) => i.paymentStatus !== 'CANCELLED' && i.statut !== 'ANNULEE');
    const totalTtc = round3(active.reduce((s, i) => s + Number(i.montantTTC ?? i.totalTtc ?? 0), 0));
    const totalNet = round3(active.reduce((s, i) => s + Number(i.netAEncaisser ?? i.montantTTC ?? i.totalTtc ?? 0), 0));
    const totalPaid = round3(active.reduce((s, i) => s + Number(i.montantPaye ?? 0), 0));
    const remainingAmount = round3(active.reduce((s, i) => s + Number(i.resteAPayer ?? 0), 0));
    const returnedAmount = round3(active.reduce((s, i) => s + getInvoiceReturnedAmount(i), 0));
    const activeReturns = active.reduce((s, i) => s + getInvoiceActiveReturns(i).length, 0);
    return sendJson(res, 200, {
      ...page,
      summary: {
        totalCount: filtered.length,
        totalTtc,
        totalNet,
        totalPaid,
        remainingAmount,
        pendingPayments: active.filter((i) => Number(i.resteAPayer || 0) > 0).length,
        stockInvoices: active.length,
        activeReturns,
        returnedAmount,
        sessionCount: active.length,
        outOfSessionCount: 0,
        legacyUnassignedCount: 0,
      },
    });
  }
  if (apiPath === '/factures' && method === 'POST') {
    const body = await readJsonBody(req);
    const id = uid('inv');
    const lines = (body.lignes || []).map((l, idx) => ({
      ...l,
      lineId: l.lineId ?? idx + 1,
      sousTotal: Number(l.sousTotal ?? Number(l.quantite || 0) * Number(l.prixUnitaire || 0)),
    }));
    const total = round3(lines.reduce((s, l) => s + Number(l.sousTotal || 0), 0));
    const discount = Math.max(0, Number(body.remiseGlobale || 0));
    const net = round3(Math.max(0, total - discount));
    const acheteur = body.acheteur || body.client || { nom: 'Client Comptoir' };
    const nowStr = nowIso();
    const invoice = {
      id,
      numeroFacture: body.numeroFacture || `FAC-2026-${String(state.invoices.length + 1).padStart(4, '0')}`,
      type: body.typeFacture || body.type || 'VENTE',
      typeFacture: body.typeFacture || body.type || 'VENTE',
      dateEmission: body.dateEmission || nowStr,
      dateCreation: nowStr,
      dateFacture: body.dateEmission || nowStr,
      statut: 'VALIDEE',
      paymentStatus: 'UNPAID',
      acheteur,
      client: acheteur,
      totalTtc: total,
      montantTTC: total,
      montantTotalTtc: total,
      remiseGlobale: discount,
      netAEncaisser: net,
      montantPaye: 0,
      resteAPayer: net,
      lignes: lines,
      lignesCount: lines.length,
      stockImpacting: true,
      hasDocument: true,
      tvaApplicable: body.tvaApplicable !== false,
      historiquePaiements: [],
      historiqueRetours: [],
      retours: [],
      paiements: [],
    };
    state.invoices.unshift(invoice);
    return sendJson(res, 201, invoice);
  }
  const invMatch = apiPath.match(/^\/factures\/([^/]+)(\/.*)?$/);
  if (invMatch) {
    const inv = state.invoices.find((i) => i.id === decodeURIComponent(invMatch[1]));
    if (!inv) return sendJson(res, 404, { message: 'Invoice not found' });
    if (method === 'GET') return sendJson(res, 200, inv);
    if (invMatch[2] === '/paiement' && method === 'PATCH') {
      const body = await readJsonBody(req);
      inv.montantPaye = Number(inv.montantPaye || 0) + Number(body.montant || inv.resteAPayer || 0);
      inv.resteAPayer = Math.max(0, Number(inv.netAEncaisser || 0) - inv.montantPaye);
      inv.paymentStatus = inv.resteAPayer === 0 ? 'PAID' : 'PARTIALLY_PAID';
      return sendJson(res, 200, inv);
    }
    if (invMatch[2] === '/validation' && method === 'PATCH') {
      inv.statut = 'VALIDEE';
      return sendJson(res, 200, inv);
    }
    if (invMatch[2] === '/annulation' && method === 'PATCH') {
      inv.statut = 'ANNULEE';
      inv.paymentStatus = 'CANCELLED';
      return sendJson(res, 200, inv);
    }
  }

  // Export endpoints explicitly unavailable in Node.js preview server
  if (/^\/export\/factures\/[^/]+\/receipt(\/thermal\.(pdf|escpos))?$/.test(apiPath) && method === 'POST') {
    return sendJson(res, 501, {
      error: 'PREVIEW_UNAVAILABLE',
      message: 'Export PDF/thermique indisponible sur le serveur de prévisualisation Node.js.',
    });
  }

  // Daily sessions (prevents generic paginated fallback on /current)
  if (apiPath === '/agent/daily-sessions/current' && method === 'GET') {
    return sendJson(res, 200, state.activeDailySession);
  }
  if (apiPath === '/agent/daily-sessions/overview' && method === 'GET') {
    return sendJson(res, 200, {
      activeSession: state.activeDailySession,
      upcomingSessions: [],
      todaySessions: state.activeDailySession ? [state.activeDailySession] : [],
      recentSessions: state.activeDailySession ? [state.activeDailySession] : [],
      summary: { total: 1, open: 1, scheduled: 0, closed: 0, cancelled: 0, present: 1, absent: 0, suspended: 0, autoClosed: 0, totalInvoices: state.invoices.length, totalPayments: 1, totalReturns: 0, totalRevenue: 294.0 },
      todaySales: { count: state.invoices.length, revenue: 294.0, totalTtc: 294.0 },
    });
  }

  // CRM Analytics (ADMIN only when authenticated)
  if (apiPath === '/crm/dashboard' && method === 'GET') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    return sendJson(res, 200, computeCrmDashboard(url.searchParams.get('periodDays')));
  }

  // Customers, Suppliers, Users, Audits, Services
  if ((apiPath === '/customers/search-paged' || apiPath === '/customers/search') && method === 'GET') {
    const q = (url.searchParams.get('q') || url.searchParams.get('query') || url.searchParams.get('search') || '').trim().toLowerCase();
    const statusParam = (url.searchParams.get('status') || '').trim().toLowerCase();
    const segmentParam = (url.searchParams.get('segment') || '').trim().toUpperCase();
    const list = state.customers.filter((c) => {
      if (q) {
        const hay = `${c.fullName || ''} ${c.code || ''} ${c.phone || ''} ${c.email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusParam === 'active' && !c.active) return false;
      if (statusParam === 'inactive' && c.active) return false;
      if (segmentParam && (c.segment || '').toUpperCase() !== segmentParam) return false;
      return true;
    });
    return sendJson(res, 200, {
      ...paginate(list, url),
      summary: computeCustomerSummary(),
    });
  }
  if (apiPath === '/customers' && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const body = await readJsonBody(req);
    const fullName = String(body.fullName || '').trim();
    const code = String(body.code || '').trim().toUpperCase();
    if (!fullName) return sendJson(res, 400, { error: 'VALIDATION', message: 'Le nom complet est obligatoire.' });
    if (!CUSTOMER_TAX_ID_PATTERN.test(code)) return sendJson(res, 400, { error: 'INVALID_TAX_ID', message: 'Format de matricule fiscal invalide.' });
    if (state.customers.some((c) => c.code.toUpperCase() === code)) {
      return sendJson(res, 409, { error: 'DUPLICATE_TAX_ID', message: 'Ce matricule fiscal est déjà utilisé.' });
    }
    const nextId = state.customers.reduce((max, c) => Math.max(max, Number(c.id || 0)), 0) + 1;
    const created = {
      id: nextId,
      code,
      fullName,
      phone: String(body.phone || '').trim(),
      email: String(body.email || '').trim(),
      segment: String(body.segment || '').trim().toUpperCase(),
      loyaltyLevel: String(body.loyaltyLevel || '').trim(),
      active: body.active !== false,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    state.customers.unshift(created);
    return sendJson(res, 201, created);
  }
  const customerSubMatch = apiPath.match(/^\/customers\/(\d+)\/(insights|segment)$/);
  if (customerSubMatch && method === 'GET') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const customer = state.customers.find((c) => String(c.id) === customerSubMatch[1]);
    if (!customer) return sendJson(res, 404, { message: 'Customer not found' });
    const insights = computeCustomerInsights(customer);
    if (customerSubMatch[2] === 'segment') {
      return sendJson(res, 200, {
        customerId: customer.id,
        segment: customer.segment || '',
        computedLabel: insights.computedSegment.label,
        confidence: insights.computedSegment.confidence,
        summary: insights.computedSegment.summary,
      });
    }
    return sendJson(res, 200, insights);
  }
  const customerMatch = apiPath.match(/^\/customers\/(\d+)$/);
  if (customerMatch) {
    const idx = state.customers.findIndex((c) => String(c.id) === customerMatch[1]);
    if (method === 'GET') {
      return idx >= 0 ? sendJson(res, 200, state.customers[idx]) : sendJson(res, 404, { message: 'Customer not found' });
    }
    if (method === 'PUT') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      if (idx < 0) return sendJson(res, 404, { message: 'Customer not found' });
      const body = await readJsonBody(req);
      const fullName = String(body.fullName ?? state.customers[idx].fullName).trim();
      const code = String(body.code ?? state.customers[idx].code).trim().toUpperCase();
      if (!fullName) return sendJson(res, 400, { error: 'VALIDATION', message: 'Le nom complet est obligatoire.' });
      if (!CUSTOMER_TAX_ID_PATTERN.test(code)) return sendJson(res, 400, { error: 'INVALID_TAX_ID', message: 'Format de matricule fiscal invalide.' });
      if (state.customers.some((c, i) => i !== idx && c.code.toUpperCase() === code)) {
        return sendJson(res, 409, { error: 'DUPLICATE_TAX_ID', message: 'Ce matricule fiscal est déjà utilisé.' });
      }
      state.customers[idx] = {
        ...state.customers[idx],
        fullName,
        code,
        phone: String(body.phone ?? state.customers[idx].phone ?? '').trim(),
        email: String(body.email ?? state.customers[idx].email ?? '').trim(),
        segment: String(body.segment ?? state.customers[idx].segment ?? '').trim().toUpperCase(),
        loyaltyLevel: String(body.loyaltyLevel ?? state.customers[idx].loyaltyLevel ?? '').trim(),
        active: body.active !== undefined ? Boolean(body.active) : state.customers[idx].active,
        updatedAt: nowIso(),
      };
      return sendJson(res, 200, state.customers[idx]);
    }
    if (method === 'DELETE') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      if (idx < 0) return sendJson(res, 404, { message: 'Customer not found' });
      state.customers.splice(idx, 1);
      return res.writeHead(204).end();
    }
  }
  // ── Procurement: Suppliers, Purchase Orders & Goods Receiving ──────────────
  const getCurrentActor = (req) => {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      const user = sessions.get(auth.slice(7).trim());
      if (user?.fullName) return user.fullName;
    }
    return 'Administrateur';
  };

  const getUnitFactorToBase = (product, rawUnit) => {
    const hierarchy = product?.unitHierarchy;
    const baseUnit = String(hierarchy?.baseUnit || 'PIECE').toUpperCase();
    const unit = String(rawUnit || baseUnit).toUpperCase();
    if (unit === baseUnit) return { baseUnit, factorToBase: 1 };
    const rule = (hierarchy?.rules || []).find(
      (r) => String(r.fromUnit || '').toUpperCase() === unit,
    );
    const factor = Number(rule?.factorToBase ?? rule?.factor ?? 1);
    return { baseUnit, factorToBase: factor > 0 ? factor : 1 };
  };

  const computePoLine = (line, product) => {
    const orderedQuantity = Number(line.orderedQuantity ?? line.quantity ?? 0);
    const receivedQuantity = Number(line.receivedQuantity ?? 0);
    const unit = String(line.unit || product?.unitHierarchy?.baseUnit || 'PIECE').toUpperCase();
    const historicalFactor = Number(line.factorToBase);
    const derived = getUnitFactorToBase(product, unit);
    const baseUnit = line.baseUnit || derived.baseUnit;
    const factorToBase = Number.isFinite(historicalFactor) && historicalFactor > 0 ? historicalFactor : derived.factorToBase;
    const unitPriceHT = round3(Number(line.unitPriceHT ?? line.unitPrice ?? 0));
    const grossHT = round3(orderedQuantity * unitPriceHT);
    const discountType = line.discountType || null;
    const discountValue = line.discountValue != null ? Number(line.discountValue) : null;
    let discountAmount = Number(line.discountAmount ?? 0);
    if (discountType === 'PERCENT' && discountValue != null) {
      discountAmount = round3((grossHT * Math.max(0, Math.min(100, discountValue))) / 100);
    } else if (discountType === 'FIXED' && discountValue != null) {
      discountAmount = round3(Math.max(0, Math.min(grossHT, discountValue)));
    }
    const netHT = round3(Math.max(0, grossHT - discountAmount));
    const vatApplicable = line.vatApplicable !== false;
    const vatRate = vatApplicable ? Number(line.vatRate ?? product?.pricing?.tauxTva ?? state.company.vatRate ?? 19) : 0;
    const vatAmount = vatApplicable ? round3((netHT * vatRate) / 100) : 0;
    const totalTTC = round3(netHT + vatAmount);
    const remainingQuantity = round3(Math.max(0, orderedQuantity - receivedQuantity));
    let status = 'PENDING';
    if (receivedQuantity >= orderedQuantity && orderedQuantity > 0) status = 'COMPLETE';
    else if (receivedQuantity > 0) status = 'PARTIAL';
    return {
      productId: line.productId,
      productName: line.productName || product?.nom || line.productId,
      productSku: line.productSku || product?.sku || line.productId,
      unit,
      baseUnit,
      factorToBase,
      orderedQuantity,
      receivedQuantity,
      remainingQuantity,
      unitPriceHT,
      unitPrice: unitPriceHT,
      grossHT,
      discountType,
      discountValue,
      discountAmount,
      netHT,
      vatApplicable,
      vatRate,
      vatAmount,
      totalTTC,
      status,
      receivable: remainingQuantity > 0,
    };
  };

  const enrichPurchaseOrder = (po) => {
    const supplier = state.suppliers.find((s) => s.id === po.supplierId);
    const poActive = po.status === 'APPROVED' || po.status === 'RECEIVING';
    const lines = (po.lines || []).map((line) => {
      const product = state.products.find((p) => p.id === line.productId);
      const computed = computePoLine(line, product);
      return { ...computed, receivable: poActive && computed.remainingQuantity > 0 };
    });
    const totalHT = round3(lines.reduce((s, l) => s + l.netHT, 0));
    const totalVAT = round3(lines.reduce((s, l) => s + l.vatAmount, 0));
    const totalTTC = round3(lines.reduce((s, l) => s + l.totalTTC, 0));
    const orderedQuantityTotal = round3(lines.reduce((s, l) => s + l.orderedQuantity, 0));
    const receivedQuantityTotal = round3(lines.reduce((s, l) => s + l.receivedQuantity, 0));
    return {
      ...po,
      supplierName: supplier?.name || po.supplierName || po.supplierId,
      supplierCode: supplier?.code || po.supplierCode || '',
      lines,
      totalHT,
      totalVAT,
      totalTTC,
      orderedQuantityTotal,
      receivedQuantityTotal,
      receiptHistory: po.receiptHistory || [],
      events: po.events || [],
    };
  };

  const enrichSupplier = (s) => {
    const linked = state.purchaseOrders.filter((po) => po.supplierId === s.id);
    const openOrdersCount = linked.filter((po) => po.status !== 'CLOSED' && po.status !== 'CANCELLED').length;
    const receptionsCount = linked.reduce((sum, po) => sum + (po.receiptHistory?.length || 0), 0);
    const totalOrderedTTC = round3(linked.filter((po) => po.status !== 'CANCELLED').reduce((sum, po) => sum + enrichPurchaseOrder(po).totalTTC, 0));
    const timestamps = [
      ...(s.activity || []).map((a) => a.timestamp),
      ...linked.flatMap((po) => [
        po.createdAt,
        po.approvedAt,
        po.closedAt,
        ...(po.receiptHistory || []).map((r) => r.receivedAt),
      ]),
    ].filter(Boolean).sort();
    return {
      ...s,
      contactEmail: s.contactEmail || s.email || '',
      email: s.contactEmail || s.email || '',
      phone: s.phone || '',
      matriculeFiscal: s.matriculeFiscal || '',
      address: s.address || '',
      city: s.city || '',
      paymentTerms: s.paymentTerms || '',
      contacts: s.contacts || [],
      activity: s.activity || [],
      ordersCount: linked.length,
      openOrdersCount,
      receptionsCount,
      totalOrderedTTC,
      lastActivityAt: timestamps.length ? timestamps[timestamps.length - 1] : null,
    };
  };

  const applyProductStockEntry = (product, baseUnit, locationCode, baseQtyAdded, unitCostHT) => {
    if (!product) return;
    const unitKey = String(baseUnit || product.unitHierarchy?.baseUnit || 'PIECE').toUpperCase();
    if (!product.stock) product.stock = {};
    if (!product.stock[unitKey]) {
      product.stock[unitKey] = {
        unite: unitKey,
        quantiteActuelle: 0,
        statut: 'DISPONIBLE',
        localisation: locationCode,
        quantitesParLocalisation: {},
      };
    }
    const bucket = product.stock[unitKey];
    if (!bucket.quantitesParLocalisation) bucket.quantitesParLocalisation = {};
    bucket.quantitesParLocalisation[locationCode] = round3(Number(bucket.quantitesParLocalisation[locationCode] || 0) + baseQtyAdded);
    bucket.quantiteActuelle = round3(Number(bucket.quantiteActuelle || 0) + baseQtyAdded);
    bucket.statut = bucket.quantiteActuelle > 10 ? 'DISPONIBLE' : bucket.quantiteActuelle > 0 ? 'STOCK_FAIBLE' : 'RUPTURE';
    product.stockTotal = round3(Number(product.stockTotal || 0) + baseQtyAdded);
    product.statut = product.stockTotal > 10 ? 'DISPONIBLE' : product.stockTotal > 0 ? 'STOCK_FAIBLE' : 'RUPTURE';
    const costPerBase = Number(unitCostHT || product.pricing?.prixAchat || 0);
    product.valeurStock = round3(product.stockTotal * costPerBase);
    product.valeurCommerciale = round3(product.stockTotal * Number(product.prixVente || 0));
  };

  if (apiPath === '/admin/procurement/suppliers' && method === 'GET') {
    const activeParam = url.searchParams.get('active');
    const q = (url.searchParams.get('search') || url.searchParams.get('q') || '').trim().toLowerCase();
    const list = state.suppliers
      .map(enrichSupplier)
      .filter((s) => {
        if (activeParam === 'true' && !s.active) return false;
        if (activeParam === 'false' && s.active) return false;
        if (q) {
          const hay = `${s.name} ${s.code} ${s.matriculeFiscal} ${s.phone} ${s.contactEmail} ${s.city}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    return sendJson(res, 200, paginate(list, url));
  }
  if (apiPath === '/admin/procurement/suppliers' && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    const code = String(body.code || '').trim().toUpperCase();
    const matriculeFiscal = String(body.matriculeFiscal || '').trim().toUpperCase();
    if (!name || !code) return sendJson(res, 400, { error: 'VALIDATION', message: 'Le nom et le code fournisseur sont obligatoires.' });
    if (matriculeFiscal && !CUSTOMER_TAX_ID_PATTERN.test(matriculeFiscal)) {
      return sendJson(res, 400, { error: 'INVALID_TAX_ID', message: 'Format de matricule fiscal invalide.' });
    }
    if (state.suppliers.some((s) => String(s.code || '').toUpperCase() === code)) {
      return sendJson(res, 409, { error: 'DUPLICATE_CODE', message: 'Ce code fournisseur est déjà utilisé.' });
    }
    const actor = getCurrentActor(req);
    const created = {
      id: uid('sup'),
      name,
      code,
      matriculeFiscal,
      contactEmail: String(body.contactEmail || body.email || '').trim(),
      email: String(body.contactEmail || body.email || '').trim(),
      phone: String(body.phone || '').trim(),
      address: String(body.address || '').trim(),
      city: String(body.city || '').trim(),
      paymentTerms: String(body.paymentTerms || '30 jours net').trim(),
      active: body.active !== false,
      contacts: Array.isArray(body.contacts) ? body.contacts : [],
      activity: [{ id: uid('sact'), type: 'SUPPLIER_CREATED', message: `Fiche fournisseur créée par ${actor}.`, timestamp: nowIso(), user: actor }],
    };
    state.suppliers.unshift(created);
    state.audits.unshift({ id: uid('aud'), action: 'CREATE', entityType: 'SUPPLIER', entityId: created.id, username: actor, description: `Fournisseur créé: ${created.name} (${created.code})`, timestamp: nowIso() });
    return sendJson(res, 201, enrichSupplier(created));
  }
  const supplierActMatch = apiPath.match(/^\/admin\/procurement\/suppliers\/([^/]+)\/activation$/);
  if (supplierActMatch && method === 'PATCH') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const id = decodeURIComponent(supplierActMatch[1]);
    const supplier = state.suppliers.find((s) => s.id === id);
    if (!supplier) return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Fournisseur introuvable.' });
    const body = await readJsonBody(req);
    const nextActive = Boolean(body.active);
    supplier.active = nextActive;
    const actor = getCurrentActor(req);
    if (!supplier.activity) supplier.activity = [];
    supplier.activity.unshift({
      id: uid('sact'),
      type: nextActive ? 'ACTIVATED' : 'DEACTIVATED',
      message: nextActive ? `Fournisseur réactivé par ${actor}.` : `Fournisseur désactivé par ${actor}.`,
      timestamp: nowIso(),
      user: actor,
    });
    return sendJson(res, 200, enrichSupplier(supplier));
  }
  const supplierIdMatch = apiPath.match(/^\/admin\/procurement\/suppliers\/([^/]+)$/);
  if (supplierIdMatch) {
    const id = decodeURIComponent(supplierIdMatch[1]);
    const supplier = state.suppliers.find((s) => s.id === id);
    if (method === 'GET') {
      return supplier ? sendJson(res, 200, enrichSupplier(supplier)) : sendJson(res, 404, { error: 'NOT_FOUND', message: 'Fournisseur introuvable.' });
    }
    if (method === 'PUT') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      if (!supplier) return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Fournisseur introuvable.' });
      const body = await readJsonBody(req);
      const name = String(body.name ?? supplier.name).trim();
      const code = String(body.code ?? supplier.code).trim().toUpperCase();
      const matriculeFiscal = String(body.matriculeFiscal ?? supplier.matriculeFiscal ?? '').trim().toUpperCase();
      if (!name || !code) return sendJson(res, 400, { error: 'VALIDATION', message: 'Le nom et le code fournisseur sont obligatoires.' });
      if (matriculeFiscal && !CUSTOMER_TAX_ID_PATTERN.test(matriculeFiscal)) {
        return sendJson(res, 400, { error: 'INVALID_TAX_ID', message: 'Format de matricule fiscal invalide.' });
      }
      if (state.suppliers.some((s) => s.id !== id && String(s.code || '').toUpperCase() === code)) {
        return sendJson(res, 409, { error: 'DUPLICATE_CODE', message: 'Ce code fournisseur est déjà utilisé.' });
      }
      const actor = getCurrentActor(req);
      Object.assign(supplier, {
        name,
        code,
        matriculeFiscal,
        contactEmail: String(body.contactEmail ?? body.email ?? supplier.contactEmail ?? '').trim(),
        email: String(body.contactEmail ?? body.email ?? supplier.contactEmail ?? '').trim(),
        phone: String(body.phone ?? supplier.phone ?? '').trim(),
        address: String(body.address ?? supplier.address ?? '').trim(),
        city: String(body.city ?? supplier.city ?? '').trim(),
        paymentTerms: String(body.paymentTerms ?? supplier.paymentTerms ?? '').trim(),
        ...(Array.isArray(body.contacts) ? { contacts: body.contacts } : {}),
      });
      if (!supplier.activity) supplier.activity = [];
      supplier.activity.unshift({ id: uid('sact'), type: 'UPDATED', message: `Fiche mise à jour par ${actor}.`, timestamp: nowIso(), user: actor });
      return sendJson(res, 200, enrichSupplier(supplier));
    }
  }

  if (apiPath === '/admin/procurement/purchase-orders' && method === 'GET') {
    const statusParam = (url.searchParams.get('status') || '').trim().toUpperCase();
    const supplierIdParam = (url.searchParams.get('supplierId') || '').trim();
    const fromDate = (url.searchParams.get('fromDate') || '').trim();
    const toDate = (url.searchParams.get('toDate') || '').trim();
    const q = (url.searchParams.get('search') || url.searchParams.get('q') || '').trim().toLowerCase();
    const list = state.purchaseOrders
      .map(enrichPurchaseOrder)
      .filter((po) => {
        if (statusParam && po.status !== statusParam) return false;
        if (supplierIdParam && po.supplierId !== supplierIdParam) return false;
        if (fromDate && String(po.createdAt || '').slice(0, 10) < fromDate) return false;
        if (toDate && String(po.createdAt || '').slice(0, 10) > toDate) return false;
        if (q) {
          const lineText = (po.lines || []).map((l) => `${l.productName} ${l.productSku}`).join(' ');
          const hay = `${po.id} ${po.supplierName} ${po.supplierCode} ${po.supplierInvoiceRef || ''} ${po.locationCode} ${lineText}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return sendJson(res, 200, paginate(list, url));
  }

  if (apiPath === '/admin/procurement/purchase-orders' && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const body = await readJsonBody(req);
    const supplier = state.suppliers.find((s) => s.id === body.supplierId);
    if (!supplier) return sendJson(res, 400, { error: 'SUPPLIER_REQUIRED', message: 'Fournisseur introuvable ou obligatoire.' });
    const locationCode = String(body.locationCode || '').trim();
    if (!locationCode) return sendJson(res, 400, { error: 'LOCATION_REQUIRED', message: 'Dépôt de destination obligatoire.' });
    const rawLines = Array.isArray(body.lines) ? body.lines : [];
    if (rawLines.length === 0) return sendJson(res, 400, { error: 'LINES_REQUIRED', message: 'Ajoutez au moins une ligne produit.' });

    const computedLines = [];
    for (const raw of rawLines) {
      const product = state.products.find((p) => p.id === raw.productId);
      if (!product) return sendJson(res, 400, { error: 'PRODUCT_NOT_FOUND', message: `Produit introuvable: ${raw.productId}` });
      const qty = Number(raw.quantity ?? raw.orderedQuantity ?? 0);
      if (!Number.isFinite(qty) || qty <= 0) return sendJson(res, 400, { error: 'INVALID_QUANTITY', message: 'La quantité doit être supérieure à 0.' });
      computedLines.push(computePoLine({ ...raw, orderedQuantity: qty, receivedQuantity: 0 }, product));
    }

    const nextNum = state.purchaseOrders.length + 1;
    const id = `BC-2026-${String(nextNum).padStart(4, '0')}`;
    const actor = getCurrentActor(req);
    const createdAt = nowIso();
    const po = {
      id,
      supplierId: supplier.id,
      supplierInvoiceRef: String(body.supplierInvoiceRef || '').trim(),
      locationCode,
      currency: String(body.currency || state.company.currency || 'TND').trim(),
      status: 'DRAFT',
      expectedDate: String(body.expectedDate || '').trim() || null,
      notes: String(body.notes || '').trim(),
      createdAt,
      approvedAt: null,
      closedAt: null,
      createdBy: actor,
      lines: computedLines,
      receiptHistory: [],
      events: [
        { id: uid('poe'), type: 'CREATED', label: `Brouillon créé (${computedLines.length} ligne(s))`, actor, timestamp: createdAt },
      ],
    };
    state.purchaseOrders.unshift(po);
    state.audits.unshift({ id: uid('aud'), action: 'CREATE', entityType: 'PURCHASE_ORDER', entityId: po.id, username: actor, description: `Bon de commande brouillon créé: ${po.id} (${supplier.name})`, timestamp: createdAt });
    return sendJson(res, 201, enrichPurchaseOrder(po));
  }

  const poActionMatch = apiPath.match(/^\/admin\/procurement\/purchase-orders\/([^/]+)\/(submit|approve|cancel)$/);
  if (poActionMatch && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const id = decodeURIComponent(poActionMatch[1]);
    const action = poActionMatch[2];
    const po = state.purchaseOrders.find((p) => p.id === id);
    if (!po) return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Bon de commande introuvable.' });
    const actor = getCurrentActor(req);
    const ts = nowIso();
    if (!po.events) po.events = [];

    if (action === 'submit') {
      if (po.status !== 'DRAFT') return sendJson(res, 409, { error: 'INVALID_STATUS', message: 'Seul un brouillon peut être soumis.' });
      po.status = 'PENDING';
      po.events.push({ id: uid('poe'), type: 'SUBMITTED', label: 'Commande soumise pour approbation', actor, timestamp: ts });
    } else if (action === 'approve') {
      if (po.status !== 'PENDING') return sendJson(res, 409, { error: 'INVALID_STATUS', message: 'Seule une commande en attente peut être approuvée.' });
      po.status = 'APPROVED';
      po.approvedAt = ts;
      po.events.push({ id: uid('poe'), type: 'APPROVED', label: 'Commande approuvée — prête à réceptionner', actor, timestamp: ts });
    } else if (action === 'cancel') {
      if (po.status === 'CLOSED' || po.status === 'CANCELLED') {
        return sendJson(res, 409, { error: 'INVALID_STATUS', message: 'Cette commande ne peut plus être annulée.' });
      }
      po.status = 'CANCELLED';
      po.events.push({ id: uid('poe'), type: 'CANCELLED', label: 'Commande annulée', actor, timestamp: ts });
    }
    state.audits.unshift({ id: uid('aud'), action: action.toUpperCase(), entityType: 'PURCHASE_ORDER', entityId: po.id, username: actor, description: `BC ${po.id} -> ${po.status}`, timestamp: ts });
    return sendJson(res, 200, enrichPurchaseOrder(po));
  }

  const poIdMatch = apiPath.match(/^\/admin\/procurement\/purchase-orders\/([^/]+)$/);
  if (poIdMatch) {
    const id = decodeURIComponent(poIdMatch[1]);
    const po = state.purchaseOrders.find((p) => p.id === id);
    if (method === 'GET') {
      return po ? sendJson(res, 200, enrichPurchaseOrder(po)) : sendJson(res, 404, { error: 'NOT_FOUND', message: 'Bon de commande introuvable.' });
    }
    if (method === 'PUT') {
      if (!requireAdminIfAuthenticated(req, res)) return;
      if (!po) return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Bon de commande introuvable.' });
      if (po.status !== 'DRAFT') return sendJson(res, 409, { error: 'INVALID_STATUS', message: 'Seul un bon en brouillon peut être modifié.' });
      const body = await readJsonBody(req);
      if (body.supplierId) {
        const sup = state.suppliers.find((s) => s.id === body.supplierId);
        if (!sup) return sendJson(res, 400, { error: 'SUPPLIER_REQUIRED', message: 'Fournisseur introuvable.' });
        po.supplierId = sup.id;
      }
      if (body.locationCode) po.locationCode = String(body.locationCode).trim();
      if (body.supplierInvoiceRef !== undefined) po.supplierInvoiceRef = String(body.supplierInvoiceRef || '').trim();
      if (body.expectedDate !== undefined) po.expectedDate = String(body.expectedDate || '').trim() || null;
      if (body.notes !== undefined) po.notes = String(body.notes || '').trim();
      if (Array.isArray(body.lines) && body.lines.length > 0) {
        po.lines = body.lines.map((raw) => {
          const product = state.products.find((p) => p.id === raw.productId);
          return computePoLine({ ...raw, orderedQuantity: Number(raw.quantity ?? raw.orderedQuantity ?? 0), receivedQuantity: 0 }, product);
        });
      }
      return sendJson(res, 200, enrichPurchaseOrder(po));
    }
  }

  const receiveMatch = apiPath.match(/^\/admin\/procurement\/receiving\/([^/]+)\/receive-line$/);
  if (receiveMatch && method === 'POST') {
    if (!requireAdminIfAuthenticated(req, res)) return;
    const orderId = decodeURIComponent(receiveMatch[1]);
    const po = state.purchaseOrders.find((p) => p.id === orderId);
    if (!po) return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Bon de commande introuvable.' });
    if (po.status !== 'APPROVED' && po.status !== 'RECEIVING') {
      return sendJson(res, 409, { error: 'ORDER_NOT_RECEIVABLE', message: 'La commande doit être approuvée avant toute réception.' });
    }
    const body = await readJsonBody(req);
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    if (idempotencyKey && state.receivedIdempotencyKeys[idempotencyKey]) {
      return sendJson(res, 200, state.receivedIdempotencyKeys[idempotencyKey]);
    }

    const lineIndex = Number(body.lineIndex);
    if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= po.lines.length) {
      return sendJson(res, 400, { error: 'INVALID_LINE', message: 'Ligne de commande invalide.' });
    }
    const line = po.lines[lineIndex];
    const quantity = Number(body.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return sendJson(res, 400, { error: 'INVALID_QUANTITY', message: 'La quantité réceptionnée doit être supérieure à 0.' });
    }
    const remaining = round3(Math.max(0, Number(line.orderedQuantity) - Number(line.receivedQuantity || 0)));
    if (quantity > remaining + 1e-6) {
      return sendJson(res, 409, {
        error: 'OVER_RECEIVING',
        code: 'OVER_RECEIVING',
        message: `Sur-réception bloquée: maximum autorisé ${remaining} ${line.unit}.`,
        remainingQuantity: remaining,
      });
    }

    const product = state.products.find((p) => p.id === line.productId);
    // Preserve historical conversion factor captured on the PO line
    const factorToBase = Number(line.factorToBase) > 0 ? Number(line.factorToBase) : getUnitFactorToBase(product, line.unit).factorToBase;
    const baseUnit = line.baseUnit || product?.unitHierarchy?.baseUnit || 'PIECE';
    const baseQuantityAdded = round3(quantity * factorToBase);
    const unitCostPerBase = factorToBase > 0 ? Number(line.unitPriceHT || line.unitPrice || 0) / factorToBase : Number(line.unitPriceHT || 0);
    const actor = getCurrentActor(req);
    const ts = nowIso();
    const invoiceRef = String(body.supplierInvoiceRef || po.supplierInvoiceRef || '').trim();
    if (invoiceRef && !po.supplierInvoiceRef) po.supplierInvoiceRef = invoiceRef;

    line.receivedQuantity = round3(Number(line.receivedQuantity || 0) + quantity);
    line.remainingQuantity = round3(Math.max(0, Number(line.orderedQuantity) - line.receivedQuantity));
    line.status = line.remainingQuantity <= 0 ? 'COMPLETE' : 'PARTIAL';
    line.receivable = line.remainingQuantity > 0;

    applyProductStockEntry(product, baseUnit, po.locationCode, baseQuantityAdded, unitCostPerBase);

    const movementId = uid('mov-rec');
    state.movements.unshift({
      id: movementId,
      productId: line.productId,
      productName: line.productName || product?.nom || line.productId,
      type: 'ENTREE_ACHAT',
      movementType: 'IN',
      direction: 'IN',
      quantite: baseQuantityAdded,
      quantity: baseQuantityAdded,
      unite: baseUnit,
      unit: baseUnit,
      locationCode: po.locationCode,
      reference: po.id,
      reason: `Réception ${po.id} (${quantity} ${line.unit} × ${factorToBase})${invoiceRef ? ` — ${invoiceRef}` : ''}`,
      timestamp: ts,
      createdAt: ts,
      user: actor,
    });

    const receiptEntry = {
      id: uid('rec'),
      lineIndex,
      productId: line.productId,
      productName: line.productName || product?.nom || line.productId,
      unit: line.unit,
      quantityReceived: quantity,
      baseUnit,
      factorToBase,
      baseQuantityAdded,
      locationCode: po.locationCode,
      movementId,
      supplierInvoiceRef: invoiceRef || undefined,
      receivedBy: actor,
      receivedAt: ts,
    };
    if (!po.receiptHistory) po.receiptHistory = [];
    po.receiptHistory.unshift(receiptEntry);
    if (!po.events) po.events = [];
    const allComplete = po.lines.every((l) => Number(l.receivedQuantity || 0) >= Number(l.orderedQuantity || 0));
    po.status = allComplete ? 'CLOSED' : 'RECEIVING';
    po.events.push({
      id: uid('poe'),
      type: 'RECEIVED',
      label: `Réception ${allComplete ? 'complète' : 'partielle'}: ${quantity} ${line.unit} (+${baseQuantityAdded} ${baseUnit}) sur ${po.locationCode}`,
      actor,
      timestamp: ts,
    });
    if (allComplete) {
      po.closedAt = ts;
      po.events.push({ id: uid('poe'), type: 'CLOSED', label: 'Commande intégralement réceptionnée et clôturée', actor, timestamp: ts });
    }
    state.audits.unshift({ id: uid('aud'), action: 'RECEIVE', entityType: 'PURCHASE_ORDER', entityId: po.id, username: actor, description: `Réception ${quantity} ${line.unit} (+${baseQuantityAdded} ${baseUnit}) de ${line.productName} -> ${po.locationCode}`, timestamp: ts });

    const response = {
      success: true,
      purchaseOrderId: po.id,
      lineIndex,
      quantity,
      baseUnit,
      factorToBase,
      baseQuantityAdded,
      movementId,
      status: po.status,
    };
    if (idempotencyKey) state.receivedIdempotencyKeys[idempotencyKey] = response;
    return sendJson(res, 200, response);
  }

  if (apiPath === '/stock/audit/movements' && method === 'GET') {
    const productId = (url.searchParams.get('productId') || '').trim();
    const type = (url.searchParams.get('type') || '').trim().toUpperCase();
    const filtered = state.movements.filter((m) => {
      if (productId && m.productId !== productId) return false;
      if (type && String(m.type || '').toUpperCase() !== type && String(m.movementType || '').toUpperCase() !== type) return false;
      return true;
    });
    return sendJson(res, 200, { ...paginate(filtered, url), items: filtered });
  }

  if (apiPath === '/admin/services/definitions' && method === 'GET') return sendJson(res, 200, paginate([], url));
  if (apiPath === '/admin/services/definitions/active' && method === 'GET') return sendJson(res, 200, paginate([], url));
  if (apiPath === '/admin/users' && method === 'GET') return sendJson(res, 200, paginate(state.users, url));
  if (apiPath === '/audits' && method === 'GET') return sendJson(res, 200, paginate(state.audits, url));

  // Generic safe fallback for remaining GET endpoints in stub mode
  if (method === 'GET') {
    if (apiPath.includes('active') || apiPath.endsWith('/all') || apiPath.endsWith('/notifications')) {
      return sendJson(res, 200, []);
    }
    return sendJson(res, 200, paginate([], url));
  }

  return sendJson(res, 501, { error: 'Not implemented in Node.js preview stub', path: apiPath, method });
}

function serveStatic(res, pathname) {
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // Missing asset with extension returns 404; navigation paths fall back to SPA index.html
    if (path.extname(safePath) && safePath !== '/index.html') {
      res.writeHead(404);
      return res.end('Not found');
    }
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Angular build output not found. Run "npm run build" first.');
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api')) {
    return handleApi(req, res, url);
  }
  serveStatic(res, url.pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`Stock Manager Processor Lite server listening on http://${HOST}:${PORT}`);
});
