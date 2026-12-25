import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const STATIC_DIR = path.join(__dirname, 'MyStocky', 'dist', 'my-stocky', 'browser');

const app = express();
app.use(express.json({ limit: '5mb' }));

// ── In-memory state (replaces Java/Spring + SQLite backend) ─────────────────
const startedAt = Date.now();
const sessions = new Map(); // token -> user

const company = {
  companyName: 'SMP Lite Distribution',
  storeName: 'Magasin Central',
  address: 'Avenue Habib Bourguiba, Tunis',
  phone: '+216 71 000 000',
  email: 'contact@smplite.local',
  vatRate: 19,
  currency: 'TND',
  currencyDecimals: 3,
  country: 'TN',
  language: 'fr',
};

const setupState = {
  state: 'READY',
  setupRequired: false,
  adminExists: true,
  companySetupExists: true,
  completed: true,
  step: 'COMPLETED',
  country: company.country,
  fiscalCountry: company.country,
  currency: company.currency,
  defaultTaxRate: company.vatRate / 100,
};

function hashPassword(password) {
  return crypto.createHash('sha256').update(`smplite:${password}`).digest('hex');
}

const users = [
  {
    id: 'user-admin-1',
    username: 'admin',
    passwordHash: hashPassword('admin'),
    fullName: 'Administrateur',
    email: 'admin@smplite.local',
    role: 'ADMIN',
    active: true,
    preferredLanguage: 'fr',
    gender: 'MALE',
    createdAt: new Date(Date.now() - 86400000 * 30).toISOString(),
  },
  {
    id: 'user-agent-1',
    username: 'agent',
    passwordHash: hashPassword('agent'),
    fullName: 'Agent Caisse',
    email: 'agent@smplite.local',
    role: 'AGENT',
    active: true,
    preferredLanguage: 'fr',
    gender: 'FEMALE',
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString(),
  },
];

const locations = [
  {
    id: 'loc-store',
    code: 'MAGASIN_PRINCIPAL',
    label: 'Magasin Principal',
    description: 'Point de vente principal',
    type: 'STORE',
    kind: 'ROOT',
    parentCode: undefined,
    configured: true,
    active: true,
    displayOrder: 1,
  },
  {
    id: 'loc-aisle-a',
    code: 'RAYON_A',
    label: 'Rayon A — Alimentation',
    description: 'Rayon produits secs',
    type: 'STORE',
    kind: 'DEPARTMENT',
    parentCode: 'MAGASIN_PRINCIPAL',
    configured: true,
    active: true,
    displayOrder: 2,
  },
  {
    id: 'loc-reserve',
    code: 'RESERVE_CENTRAL',
    label: 'Reserve Centrale',
    description: 'Stockage secondaire',
    type: 'RESERVE',
    kind: 'ROOT',
    parentCode: undefined,
    configured: true,
    active: true,
    displayOrder: 3,
  },
];

const categories = [
  {
    id: 'cat-1',
    nom: 'Alimentation',
    description: 'Produits alimentaires de base',
    icon: 'box',
    dateCreation: new Date(Date.now() - 86400000 * 25).toISOString(),
    dateModification: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'cat-2',
    nom: 'Boissons',
    description: 'Eaux, jus et sodas',
    icon: 'droplet',
    dateCreation: new Date(Date.now() - 86400000 * 20).toISOString(),
    dateModification: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: 'cat-3',
    nom: 'Hygiene',
    description: 'Produits d entretien et hygiene',
    icon: 'shield',
    dateCreation: new Date(Date.now() - 86400000 * 18).toISOString(),
    dateModification: new Date(Date.now() - 86400000 * 4).toISOString(),
  },
  {
    id: 'cat-4',
    nom: 'Quincaillerie & Visserie',
    description: 'Visserie inox, boulonnerie, outillage et fixation',
    icon: 'wrench',
    dateCreation: new Date(Date.now() - 86400000 * 14).toISOString(),
    dateModification: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: 'cat-5',
    nom: 'Automobile & Filtration',
    description: 'Pieces de rechange, filtres et references OEM',
    icon: 'settings',
    dateCreation: new Date(Date.now() - 86400000 * 12).toISOString(),
    dateModification: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'cat-6',
    nom: 'Industrie & Roulements',
    description: 'Roulements, transmissions et composants techniques',
    icon: 'disc',
    dateCreation: new Date(Date.now() - 86400000 * 10).toISOString(),
    dateModification: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
  {
    id: 'cat-7',
    nom: 'Materiaux & Chantiers',
    description: 'Ciments, liants et fournitures de chantier',
    icon: 'layers',
    dateCreation: new Date(Date.now() - 86400000 * 9).toISOString(),
    dateModification: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
];

const products = [
  {
    id: 'prod-1',
    sku: 'ALI-001',
    nom: 'Huile d olive 1L',
    description: 'Huile d olive vierge extra locale',
    categorieId: 'cat-1',
    categorie: 'Alimentation',
    codeBarres: '6191000000011',
    prixAchat: 14.5,
    prixVente: 19.0,
    tauxTva: 19,
    stock: { MAGASIN_PRINCIPAL: 42, RESERVE_CENTRAL: 120 },
    unit: 'piece',
    unitRules: [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 6 },
    ],
    purchasePrices: { piece: 14.5, carton: 85.0 },
    salePrices: { piece: 22.61, carton: 132.0 },
    purchaseAllowedUnits: ['piece', 'carton'],
    salesAllowedUnits: ['piece', 'carton'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 20).toISOString(),
  },
  {
    id: 'prod-2',
    sku: 'ALI-002',
    nom: 'Pates alimentaires 500g',
    description: 'Semoule de ble dur qualite superieure',
    categorieId: 'cat-1',
    categorie: 'Alimentation',
    codeBarres: '6191000000028',
    prixAchat: 0.9,
    prixVente: 1.35,
    tauxTva: 7,
    stock: { MAGASIN_PRINCIPAL: 180, RAYON_A: 90, RESERVE_CENTRAL: 240 },
    unit: 'piece',
    unitRules: [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 20 },
    ],
    purchasePrices: { piece: 0.9, carton: 17.5 },
    salePrices: { piece: 1.445, carton: 28.0 },
    purchaseAllowedUnits: ['piece', 'carton'],
    salesAllowedUnits: ['piece', 'carton'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 19).toISOString(),
  },
  {
    id: 'prod-3',
    sku: 'BOI-001',
    nom: 'Eau minerale 1.5L',
    description: 'Bouteille eau minerale naturelle — 1 carton = 12 bouteilles',
    categorieId: 'cat-2',
    categorie: 'Boissons',
    codeBarres: '6191000000035',
    prixAchat: 0.45,
    prixVente: 0.75,
    tauxTva: 19,
    stock: { MAGASIN_PRINCIPAL: 48, RESERVE_CENTRAL: 72 },
    unit: 'piece',
    unitRules: [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40 },
    ],
    purchasePrices: { piece: 0.45, carton: 5.2, palette: 204.0 },
    salePrices: { piece: 0.893, carton: 10.2, palette: 396.0 },
    purchaseAllowedUnits: ['piece', 'carton', 'palette'],
    salesAllowedUnits: ['piece', 'carton'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 15).toISOString(),
  },
  {
    id: 'prod-4',
    sku: 'BOI-002',
    nom: 'Jus d orange 1L',
    description: 'Pur jus d orange sans sucre ajoute',
    categorieId: 'cat-2',
    categorie: 'Boissons',
    codeBarres: '6191000000042',
    prixAchat: 2.2,
    prixVente: 3.4,
    tauxTva: 19,
    stock: { MAGASIN_PRINCIPAL: 55, RESERVE_CENTRAL: 40 },
    unit: 'piece',
    unitRules: [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
    ],
    purchasePrices: { piece: 2.2, carton: 25.8 },
    salePrices: { piece: 4.046, carton: 47.0 },
    purchaseAllowedUnits: ['piece', 'carton'],
    salesAllowedUnits: ['piece', 'carton'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 12).toISOString(),
  },
  {
    id: 'prod-5',
    sku: 'HYG-001',
    nom: 'Savon liquide 500ml',
    description: 'Savon doux mains et corps',
    categorieId: 'cat-3',
    categorie: 'Hygiene',
    codeBarres: '6191000000059',
    prixAchat: 3.1,
    prixVente: 4.8,
    tauxTva: 19,
    stock: { MAGASIN_PRINCIPAL: 3, RESERVE_CENTRAL: 0 },
    unit: 'piece',
    unitRules: [],
    purchasePrices: { piece: 3.1 },
    salePrices: { piece: 5.712 },
    purchaseAllowedUnits: ['piece'],
    salesAllowedUnits: ['piece'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 10).toISOString(),
  },
  {
    id: 'prod-6',
    sku: 'QNC-M8-40',
    nom: 'Vis hexagonale M8 x 40 Inox A2',
    description: 'Visserie professionnelle DIN 933 en acier inoxydable A2 pour assemblages exterieurs',
    categorieId: 'cat-4',
    categorie: 'Quincaillerie & Visserie',
    codeBarres: '6192000000081',
    prixAchat: 0.14,
    prixVente: 0.25,
    tauxTva: 19,
    stock: { MAGASIN_PRINCIPAL: 600, RESERVE_CENTRAL: 1400 },
    unit: 'piece',
    unitRules: [
      { fromUnit: 'BOITE', toUnit: 'PIECE', factor: 100 },
      { fromUnit: 'CARTON', toUnit: 'BOITE', factor: 10 },
    ],
    purchasePrices: { piece: 0.14, boite: 12.5, carton: 118.0 },
    salePrices: { piece: 0.298, boite: 24.5, carton: 225.0 },
    purchaseAllowedUnits: ['boite', 'carton'],
    salesAllowedUnits: ['piece', 'boite', 'carton'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 8).toISOString(),
  },
  {
    id: 'prod-7',
    sku: 'AUT-FLT-04E',
    nom: 'Filtre a huile moteur',
    description: 'Cartouche filtrante haute efficacite compatible motorisations TSI / TFSI',
    categorieId: 'cat-5',
    categorie: 'Automobile & Filtration',
    codeBarres: '4047025311885',
    prixAchat: 16.0,
    prixVente: 26.0,
    tauxTva: 19,
    stock: { MAGASIN_PRINCIPAL: 18, RESERVE_CENTRAL: 42 },
    unit: 'piece',
    unitRules: [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 10 },
    ],
    purchasePrices: { piece: 16.0, carton: 152.0 },
    salePrices: { piece: 30.94, carton: 285.0 },
    purchaseAllowedUnits: ['piece', 'carton'],
    salesAllowedUnits: ['piece', 'carton'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 7).toISOString(),
  },
  {
    id: 'prod-8',
    sku: 'IND-BRG-6205',
    nom: 'Roulement a billes 6205-2RS',
    description: 'Roulement radial rigide a une rangee de billes avec joints etanches 2RS',
    categorieId: 'cat-6',
    categorie: 'Industrie & Roulements',
    codeBarres: '7316577012194',
    prixAchat: 11.5,
    prixVente: 18.5,
    tauxTva: 19,
    stock: { MAGASIN_PRINCIPAL: 24, RESERVE_CENTRAL: 60 },
    unit: 'piece',
    unitRules: [
      { fromUnit: 'BOITE', toUnit: 'PIECE', factor: 5 },
    ],
    purchasePrices: { piece: 11.5, boite: 55.0 },
    salePrices: { piece: 22.015, boite: 104.0 },
    purchaseAllowedUnits: ['piece', 'boite'],
    salesAllowedUnits: ['piece', 'boite'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 6).toISOString(),
  },
  {
    id: 'prod-9',
    sku: 'BTP-CEM-425',
    nom: 'Ciment Portland CEM II/B 42.5',
    description: 'Sac de 50 kg pour beton de structure, dallages et travaux de chantier',
    categorieId: 'cat-7',
    categorie: 'Materiaux & Chantiers',
    codeBarres: '6193000004251',
    prixAchat: 11.8,
    prixVente: 14.2,
    tauxTva: 19,
    stock: { MAGASIN_PRINCIPAL: 96, RESERVE_CENTRAL: 320 },
    unit: 'sac',
    unitRules: [
      { fromUnit: 'PALETTE', toUnit: 'SAC', factor: 32 },
    ],
    purchasePrices: { sac: 11.8, palette: 368.0 },
    salePrices: { sac: 16.898, palette: 515.0 },
    purchaseAllowedUnits: ['sac', 'palette'],
    salesAllowedUnits: ['sac', 'palette'],
    actif: true,
    dateCreation: new Date(Date.now() - 86400000 * 5).toISOString(),
  },
];

// ── Configurable Enterprise Platform (Profiles, Modules, Permissions) ───────
const enterpriseProfiles = [
  {
    key: 'QUINCAILLERIE',
    label: 'Quincaillerie',
    description: 'Visserie, outillage, plomberie, electricite et conditionnements multiples',
    active: true,
    recommendedModules: ['UNIVERSAL_CATALOG', 'UNIT_COMPOSITION', 'BRANDS_AND_REFERENCES', 'TECHNICAL_ATTRIBUTES'],
  },
  {
    key: 'AUTOMOTIVE',
    label: 'Automobile',
    description: 'References OEM, marques equipementiers, pieces alternatives et compatibilites vehicules',
    active: true,
    recommendedModules: ['UNIVERSAL_CATALOG', 'BRANDS_AND_REFERENCES', 'VEHICLE_COMPATIBILITY'],
  },
  {
    key: 'INDUSTRIAL',
    label: 'Industrie',
    description: 'References techniques, dimensions normees, roulements et tracabilite',
    active: true,
    recommendedModules: ['UNIVERSAL_CATALOG', 'BRANDS_AND_REFERENCES', 'TECHNICAL_ATTRIBUTES', 'INDUSTRIAL_TRACEABILITY'],
  },
  {
    key: 'CONSTRUCTION',
    label: 'Travaux & fournitures',
    description: 'Materiaux, devis professionnels, commandes clients et suivi de chantiers',
    active: true,
    recommendedModules: ['UNIVERSAL_CATALOG', 'UNIT_COMPOSITION', 'QUOTATIONS', 'PROJECT_MANAGEMENT'],
  },
];

const enterpriseModules = [
  { key: 'UNIVERSAL_CATALOG', layer: 'CORE', label: 'Catalogue universel', description: 'Modele produit extensible commun a tous les metiers', dependsOn: [], enabled: true, coreLocked: true },
  { key: 'UNIT_COMPOSITION', layer: 'CORE', label: 'Conditionnements & unites', description: 'Conversions multi-unites (piece, boite, carton, palette)', dependsOn: ['UNIVERSAL_CATALOG'], enabled: true, coreLocked: true },
  { key: 'BRANDS_AND_REFERENCES', layer: 'BUSINESS', label: 'Marques & references', description: 'Marques fabricants, references OEM, EAN, fournisseur et croisees', dependsOn: ['UNIVERSAL_CATALOG'], enabled: true, coreLocked: false },
  { key: 'TECHNICAL_ATTRIBUTES', layer: 'BUSINESS', label: 'Caracteristiques techniques', description: 'Attributs dynamiques types (dimensions, normes, matieres)', dependsOn: ['UNIVERSAL_CATALOG'], enabled: true, coreLocked: false },
  { key: 'WAREHOUSES', layer: 'BUSINESS', label: 'Multi-depots', description: 'Gestion des emplacements, reserves et transferts inter-depots', dependsOn: ['UNIVERSAL_CATALOG'], enabled: true, coreLocked: false },
  { key: 'QUOTATIONS', layer: 'BUSINESS', label: 'Devis professionnels', description: 'Offres de prix B2B convertibles en commandes et factures', dependsOn: ['UNIVERSAL_CATALOG'], enabled: true, coreLocked: false },
  { key: 'PROFESSIONAL_PRICING', layer: 'BUSINESS', label: 'Tarification professionnelle', description: 'Grilles de prix par segment client et remises volume', dependsOn: ['UNIVERSAL_CATALOG'], enabled: false, coreLocked: false },
  { key: 'VEHICLE_COMPATIBILITY', layer: 'EXTENSION', label: 'Compatibilite vehicules', description: 'Association pieces / vehicules (marque, modele, motorisation, annees)', dependsOn: ['BRANDS_AND_REFERENCES'], enabled: true, coreLocked: false },
  { key: 'INDUSTRIAL_TRACEABILITY', layer: 'EXTENSION', label: 'Tracabilite industrielle', description: 'Lots, certificats matiere et historiques techniques normatifs', dependsOn: ['TECHNICAL_ATTRIBUTES'], enabled: false, coreLocked: false },
  { key: 'PROJECT_MANAGEMENT', layer: 'EXTENSION', label: 'Chantiers & projets', description: 'Affectation des materiaux et consommations par chantier', dependsOn: ['QUOTATIONS'], enabled: false, coreLocked: false },
];

const permissionsMatrix = [
  { key: 'catalog.read', label: 'Consulter le catalogue universel', roles: ['ADMIN', 'AGENT'] },
  { key: 'catalog.write', label: 'Creer / modifier des produits', roles: ['ADMIN'] },
  { key: 'brands.manage', label: 'Gerer les marques fabricants', roles: ['ADMIN'] },
  { key: 'references.manage', label: 'Gerer les references OEM / croisees', roles: ['ADMIN'] },
  { key: 'attributes.manage', label: 'Configurer et editer les attributs techniques', roles: ['ADMIN'] },
  { key: 'compatibility.manage', label: 'Gerer les compatibilites vehicules', roles: ['ADMIN'] },
  { key: 'config.manage', label: 'Configurer profils et modules entreprise', roles: ['ADMIN'] },
];

// ── Normalized Universal Catalogue Extensions (no sector columns on Product) ─
const brands = [
  { id: 'brand-bosch', code: 'BOSCH', name: 'Bosch', country: 'DE', sector: 'AUTOMOTIVE', active: true },
  { id: 'brand-skf', code: 'SKF', name: 'SKF', country: 'SE', sector: 'INDUSTRIAL', active: true },
  { id: 'brand-fischer', code: 'FISCHER', name: 'Fischer', country: 'DE', sector: 'QUINCAILLERIE', active: true },
  { id: 'brand-sotacib', code: 'SOTACIB', name: 'Sotacib', country: 'TN', sector: 'CONSTRUCTION', active: true },
  { id: 'brand-mann', code: 'MANN', name: 'MANN-FILTER', country: 'DE', sector: 'AUTOMOTIVE', active: true },
  { id: 'brand-medina', code: 'MEDINA', name: 'Selection Locale', country: 'TN', sector: 'COMMON', active: true },
];

const attributeDefinitions = [
  { id: 'attr-diameter', code: 'DIAMETER', label: 'Diametre / Filetage', type: 'TEXT', unit: 'mm', sector: 'QUINCAILLERIE', options: [] },
  { id: 'attr-length', code: 'LENGTH', label: 'Longueur', type: 'NUMBER', unit: 'mm', sector: 'QUINCAILLERIE', options: [] },
  { id: 'attr-material', code: 'MATERIAL', label: 'Matiere', type: 'SELECT', unit: '', sector: 'QUINCAILLERIE', options: ['Inox A2', 'Inox A4', 'Acier zingue', 'Laiton', 'Acier chrome'] },
  { id: 'attr-standard', code: 'STANDARD', label: 'Norme', type: 'TEXT', unit: '', sector: 'COMMON', options: [] },
  { id: 'attr-bore', code: 'BORE_D', label: 'Alesage interieur (d)', type: 'NUMBER', unit: 'mm', sector: 'INDUSTRIAL', options: [] },
  { id: 'attr-outer-d', code: 'OUTER_D', label: 'Diametre exterieur (D)', type: 'NUMBER', unit: 'mm', sector: 'INDUSTRIAL', options: [] },
  { id: 'attr-width', code: 'WIDTH_B', label: 'Largeur (B)', type: 'NUMBER', unit: 'mm', sector: 'INDUSTRIAL', options: [] },
  { id: 'attr-load-dyn', code: 'DYNAMIC_LOAD', label: 'Charge dynamique (C)', type: 'NUMBER', unit: 'kN', sector: 'INDUSTRIAL', options: [] },
  { id: 'attr-max-rpm', code: 'MAX_RPM', label: 'Vitesse limite', type: 'NUMBER', unit: 'tr/min', sector: 'INDUSTRIAL', options: [] },
  { id: 'attr-filter-type', code: 'FILTER_TYPE', label: 'Type de filtre', type: 'SELECT', unit: '', sector: 'AUTOMOTIVE', options: ['Cartouche', 'Vissable', 'Air', 'Carburant', 'Habitacle'] },
  { id: 'attr-strength-class', code: 'STRENGTH_CLASS', label: 'Classe de resistance', type: 'TEXT', unit: 'MPa', sector: 'CONSTRUCTION', options: [] },
  { id: 'attr-packaging-weight', code: 'PACK_WEIGHT', label: 'Poids unitaire', type: 'NUMBER', unit: 'kg', sector: 'CONSTRUCTION', options: [] },
  { id: 'attr-usage', code: 'USAGE', label: 'Usage recommande', type: 'TEXT', unit: '', sector: 'CONSTRUCTION', options: [] },
];

const productBrandLinks = new Map([
  ['prod-1', 'brand-medina'],
  ['prod-3', 'brand-medina'],
  ['prod-6', 'brand-fischer'],
  ['prod-7', 'brand-bosch'],
  ['prod-8', 'brand-skf'],
  ['prod-9', 'brand-sotacib'],
]);

const productSectors = new Map([
  ['prod-1', ['QUINCAILLERIE']],
  ['prod-2', []],
  ['prod-3', []],
  ['prod-4', []],
  ['prod-5', []],
  ['prod-6', ['QUINCAILLERIE', 'INDUSTRIAL']],
  ['prod-7', ['AUTOMOTIVE']],
  ['prod-8', ['INDUSTRIAL', 'AUTOMOTIVE']],
  ['prod-9', ['CONSTRUCTION']],
]);

const productReferences = new Map([
  ['prod-1', [
    { id: 'ref-p1-ean', type: 'EAN', code: '6191000000011', brandOrSource: 'GS1', isPrimary: true, notes: '' },
  ]],
  ['prod-6', [
    { id: 'ref-p6-int', type: 'INTERNAL', code: 'VIS-M8X40-A2', brandOrSource: 'SMP', isPrimary: true, notes: 'Reference magasin' },
    { id: 'ref-p6-sup', type: 'SUPPLIER', code: 'FSH-933-0840', brandOrSource: 'Fischer', isPrimary: false, notes: 'Boite 100 pcs' },
    { id: 'ref-p6-std', type: 'CROSS_REF', code: 'DIN 933 / ISO 4017', brandOrSource: 'Norme', isPrimary: false, notes: 'Filetage total' },
  ]],
  ['prod-7', [
    { id: 'ref-p7-oem1', type: 'OEM', code: '04E 115 561 H', brandOrSource: 'VAG (VW/Audi)', isPrimary: true, notes: 'Monte origine' },
    { id: 'ref-p7-oem2', type: 'OEM', code: '04E 115 561 B', brandOrSource: 'VAG', isPrimary: false, notes: 'Ancienne revision OEM' },
    { id: 'ref-p7-alt1', type: 'AFTERMARKET', code: 'W 712/95', brandOrSource: 'MANN-FILTER', isPrimary: false, notes: 'Equivalent direct' },
    { id: 'ref-p7-alt2', type: 'AFTERMARKET', code: 'LS969', brandOrSource: 'Purflux', isPrimary: false, notes: 'Alternative stock' },
  ]],
  ['prod-8', [
    { id: 'ref-p8-oem', type: 'OEM', code: '6205-2RS', brandOrSource: 'SKF', isPrimary: true, notes: 'Designation standard ISO' },
    { id: 'ref-p8-alt1', type: 'CROSS_REF', code: '6205.2RSR', brandOrSource: 'FAG / Schaeffler', isPrimary: false, notes: 'Equivalence directe' },
    { id: 'ref-p8-alt2', type: 'CROSS_REF', code: '6205DDU', brandOrSource: 'NSK', isPrimary: false, notes: 'Joint caoutchouc etanche' },
  ]],
  ['prod-9', [
    { id: 'ref-p9-std', type: 'INTERNAL', code: 'CEM-II-B-425-50KG', brandOrSource: 'SMP', isPrimary: true, notes: 'Sac 50 kg' },
    { id: 'ref-p9-norm', type: 'CROSS_REF', code: 'EN 197-1', brandOrSource: 'Norme', isPrimary: false, notes: 'Ciment courant' },
  ]],
]);

const productAttributes = new Map([
  ['prod-6', { DIAMETER: 'M8', LENGTH: 40, MATERIAL: 'Inox A2', STANDARD: 'DIN 933' }],
  ['prod-7', { FILTER_TYPE: 'Vissable', STANDARD: 'ISO 4548-12' }],
  ['prod-8', { BORE_D: 25, OUTER_D: 52, WIDTH_B: 15, DYNAMIC_LOAD: 14.8, MAX_RPM: 8500, STANDARD: 'ISO 15' }],
  ['prod-9', { STRENGTH_CLASS: '42.5 N', PACK_WEIGHT: 50, STANDARD: 'EN 197-1', USAGE: 'Beton de structure, fondations, dallages' }],
]);

const productCompatibilities = new Map([
  ['prod-7', [
    { id: 'comp-1', make: 'Volkswagen', model: 'Golf VII (5G)', engine: '1.4 TSI 125/150 ch', yearFrom: 2012, yearTo: 2020, notes: 'Moteur CZCA / CZDA' },
    { id: 'comp-2', make: 'Audi', model: 'A3 (8V)', engine: '1.4 TFSI 150 ch', yearFrom: 2013, yearTo: 2020, notes: 'Montage direct' },
    { id: 'comp-3', make: 'Seat', model: 'Leon III (5F)', engine: '1.0 / 1.4 TSI', yearFrom: 2014, yearTo: 2020, notes: '' },
  ]],
  ['prod-8', [
    { id: 'comp-4', make: 'Industriel', model: 'Moteurs electriques IEC 90/100', engine: 'Palier standard', yearFrom: 2000, yearTo: 2030, notes: 'Usage roulement arbre' },
  ]],
]);

function getReqUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return token ? sessions.get(token) || null : null;
}

function hasPermission(user, permKey) {
  if (!user) return false;
  const def = permissionsMatrix.find((p) => p.key === permKey);
  return !!def && def.roles.includes(user.role);
}

function moduleDataCount(moduleKey) {
  if (moduleKey === 'BRANDS_AND_REFERENCES') {
    let refs = 0;
    for (const arr of productReferences.values()) refs += arr.length;
    return brands.length + refs;
  }
  if (moduleKey === 'TECHNICAL_ATTRIBUTES') {
    let cnt = 0;
    for (const obj of productAttributes.values()) cnt += Object.keys(obj).length;
    return cnt;
  }
  if (moduleKey === 'VEHICLE_COMPATIBILITY') {
    let cnt = 0;
    for (const arr of productCompatibilities.values()) cnt += arr.length;
    return cnt;
  }
  if (moduleKey === 'UNIT_COMPOSITION') {
    return products.reduce((s, p) => s + (p.unitRules?.length || 0), 0);
  }
  if (moduleKey === 'WAREHOUSES') return locations.length;
  return 0;
}

function buildEnterpriseConfigPayload(role) {
  const effectivePermissions = permissionsMatrix
    .filter((p) => role && p.roles.includes(role))
    .map((p) => p.key);
  return {
    profiles: enterpriseProfiles.map((pr) => ({ ...pr })),
    modules: enterpriseModules.map((m) => ({
      ...m,
      preservedRecordCount: moduleDataCount(m.key),
      blockingActiveDependents: enterpriseModules
        .filter((other) => other.enabled && other.dependsOn.includes(m.key))
        .map((other) => other.key),
    })),
    permissionsMatrix: permissionsMatrix.map((p) => ({ ...p })),
    effectivePermissions,
    layers: [
      { key: 'CORE', label: 'Core Business', description: 'Catalogue, unites, stock, achats, ventes, clients, fournisseurs' },
      { key: 'BUSINESS', label: 'Business Modules', description: 'Marques, references, attributs, depots, devis et tarification B2B' },
      { key: 'EXTENSION', label: 'Industry Extensions', description: 'Compatibilites vehicules, tracabilite industrielle et chantiers' },
      { key: 'CONFIG', label: 'Enterprise Configuration', description: 'Profils, activation des modules, permissions et navigation' },
    ],
  };
}

function buildProductExtension(productId) {
  const brandId = productBrandLinks.get(productId) || null;
  const brand = brandId ? brands.find((b) => b.id === brandId) || null : null;
  const refs = productReferences.get(productId) || [];
  const rawAttrs = productAttributes.get(productId) || {};
  const attrList = Object.entries(rawAttrs).map(([code, value]) => {
    const def = attributeDefinitions.find((d) => d.code === code);
    return {
      code,
      label: def?.label || code,
      type: def?.type || 'TEXT',
      unit: def?.unit || '',
      sector: def?.sector || 'COMMON',
      value,
    };
  });
  const compatibilities = productCompatibilities.get(productId) || [];
  const sectors = productSectors.get(productId) || [];
  const primaryOem = refs.find((r) => r.type === 'OEM' && r.isPrimary)?.code
    || refs.find((r) => r.type === 'OEM')?.code
    || refs.find((r) => r.isPrimary)?.code
    || null;
  return {
    brandId,
    brandName: brand?.name || null,
    brandCode: brand?.code || null,
    sectors,
    references: refs,
    referenceCount: refs.length,
    primaryReference: primaryOem,
    technicalAttributes: attrList,
    attributeMap: rawAttrs,
    attributeCount: attrList.length,
    compatibilities,
    compatibilityCount: compatibilities.length,
  };
}

const customers = [
  { id: 'cust-1', name: 'Client Comptoir', phone: '', email: '', address: '', active: true },
  { id: 'cust-2', name: 'Epicerie El Medina', phone: '+216 22 111 222', email: 'medina@example.tn', address: 'Tunis', active: true },
  { id: 'cust-3', name: 'Superette Atlas', phone: '+216 23 333 444', email: 'atlas@example.tn', address: 'Ariana', active: true },
];

const suppliers = [
  {
    id: 'sup-1',
    name: 'DistriNord SARL',
    code: 'FRN-001',
    matriculeFiscal: '1234567/A/M/000',
    phone: '+216 71 222 333',
    contactEmail: 'contact@distrinord.tn',
    email: 'contact@distrinord.tn',
    active: true,
  },
  {
    id: 'sup-2',
    name: 'Sotubo Agro',
    code: 'FRN-002',
    matriculeFiscal: '7654321/B/M/000',
    phone: '+216 71 444 555',
    contactEmail: 'ventes@sotubo.tn',
    email: 'ventes@sotubo.tn',
    active: true,
  },
];

const stockMovements = [
  {
    id: 'mov-1',
    produitId: 'prod-1',
    sku: 'ALI-001',
    unite: 'PIECE',
    quantite: 50,
    type: 'IN',
    localisationDestination: 'RESERVE_CENTRAL',
    origin: 'RECEIVING',
    notes: 'Stock initial',
    performedBy: 'Administrateur',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'mov-2',
    produitId: 'prod-2',
    sku: 'ALI-002',
    unite: 'PIECE',
    quantite: 15,
    type: 'OUT',
    localisationSource: 'MAGASIN_PRINCIPAL',
    origin: 'SALE',
    referenceNumber: 'FAC-2026-0001',
    notes: 'Vente comptoir',
    performedBy: 'Agent Caisse',
    createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
  {
    id: 'mov-3',
    produitId: 'prod-3',
    sku: 'BOI-001',
    unite: 'PIECE',
    quantite: 24,
    type: 'TRANSFER',
    localisationSource: 'RESERVE_CENTRAL',
    localisationDestination: 'MAGASIN_PRINCIPAL',
    origin: 'TRANSFER',
    notes: 'Reapprovisionnement magasin',
    performedBy: 'Administrateur',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
];

const invoices = [
  {
    id: 'inv-1',
    numeroFacture: 'FAC-2026-0001',
    type: 'VENTE',
    nature: 'FACTURE',
    statut: 'PAYEE',
    dateEmission: new Date(Date.now() - 86400000 * 1).toISOString(),
    dateCreation: new Date(Date.now() - 86400000 * 1).toISOString(),
    clientId: 'cust-2',
    clientNom: 'Epicerie El Medina',
    montantHT: 190.0,
    montantTVA: 36.1,
    montantTTC: 226.1,
    montantPaye: 226.1,
    montantRestant: 0,
    lignes: [
      { produitId: 'prod-1', nom: 'Huile d olive 1L', sku: 'ALI-001', quantite: 10, unite: 'PIECE', prixUnitaireHT: 19.0, tauxTva: 19, totalTTC: 226.1 },
    ],
    historiqueRetours: [],
  },
  {
    id: 'inv-2',
    numeroFacture: 'FAC-2026-0002',
    type: 'VENTE',
    nature: 'FACTURE',
    statut: 'EN_ATTENTE',
    dateEmission: new Date(Date.now() - 3600000 * 5).toISOString(),
    dateCreation: new Date(Date.now() - 3600000 * 5).toISOString(),
    clientId: 'cust-3',
    clientNom: 'Superette Atlas',
    montantHT: 68.0,
    montantTVA: 12.92,
    montantTTC: 80.92,
    montantPaye: 30.0,
    montantRestant: 50.92,
    lignes: [
      { produitId: 'prod-4', nom: 'Jus d orange 1L', sku: 'BOI-002', quantite: 20, unite: 'PIECE', prixUnitaireHT: 3.4, tauxTva: 19, totalTTC: 80.92 },
    ],
    historiqueRetours: [],
  },
];

const dailySessions = [
  {
    id: 'sess-101',
    agentId: 'user-agent-1',
    agentName: 'Agent Caisse',
    status: 'CLOSED',
    openedAt: new Date(Date.now() - 86400000 * 3 + 3600000 * 8).toISOString(),
    closedAt: new Date(Date.now() - 86400000 * 3 + 3600000 * 17).toISOString(),
    salesInvoiceCount: 6,
    paymentCount: 6,
    totalRevenue: 412.5,
    declaredCash: 412.5,
    closeNote: 'Cloture conforme',
  },
  {
    id: 'sess-102',
    agentId: 'user-agent-1',
    agentName: 'Agent Caisse',
    status: 'CLOSED',
    openedAt: new Date(Date.now() - 86400000 * 1 + 3600000 * 8).toISOString(),
    closedAt: new Date(Date.now() - 86400000 * 1 + 3600000 * 16).toISOString(),
    salesInvoiceCount: 4,
    paymentCount: 4,
    totalRevenue: 226.1,
    declaredCash: 226.1,
    closeNote: 'Ras',
  },
  {
    id: 'sess-103',
    agentId: 'user-admin-1',
    agentName: 'Administrateur',
    status: 'CLOSED',
    openedAt: new Date(Date.now() - 86400000 * 2 + 3600000 * 9).toISOString(),
    closedAt: new Date(Date.now() - 86400000 * 2 + 3600000 * 18).toISOString(),
    salesInvoiceCount: 3,
    paymentCount: 3,
    totalRevenue: 198.4,
    declaredCash: 198.4,
    closeNote: 'Session administration',
  },
];
const sessionEvents = [];
let sessionInvoiceMigrationVersion = 0;

function roundMoney(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Number(n.toFixed(3)) : 0;
}

function isoDateOnly(iso) {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso).slice(0, 10) : d.toISOString().slice(0, 10);
}

function normalizeInvoicePaymentStatus(statut, remaining, totalPaid) {
  const s = String(statut || '').toUpperCase();
  if (s === 'ANNULEE') return 'ANNULEE';
  if (s === 'PAYEE' || s === 'PAYE' || (remaining <= 0 && totalPaid > 0)) return 'PAYE';
  if (s === 'PARTIELLEMENT_PAYEE' || s === 'PARTIEL' || (totalPaid > 0 && remaining > 0)) return 'PARTIEL';
  return 'NON_PAYE';
}

function deriveInvoiceTotals(inv) {
  if (Array.isArray(inv.lignes) && inv.lignes.length > 0 && inv.lignes.some((l) => l.prixUnitaire !== undefined || l.prixUnitaireHT !== undefined || l.quantite !== undefined)) {
    let ht = 0;
    let tva = 0;
    let ttc = 0;
    for (const l of inv.lignes) {
      const qty = Math.max(0, Number(l.quantite ?? l.quantity ?? 0));
      const unitHt = Number(l.prixUnitaireHT ?? l.prixUnitaire ?? l.unitPrice ?? 0);
      const rate = Number(l.tauxTva ?? l.vatRate ?? (inv.tvaApplicable === false ? 0 : company.vatRate));
      const lineDiscount = Math.max(0, Number(l.remise ?? l.discount ?? 0));
      const lineHt = l.totalHT !== undefined ? Number(l.totalHT) : Math.max(0, qty * unitHt - lineDiscount);
      const lineTva = l.totalTVA !== undefined ? Number(l.totalTVA) : (inv.tvaApplicable === false ? 0 : lineHt * (rate / 100));
      const lineTtc = l.totalTTC !== undefined ? Number(l.totalTTC) : (lineHt + lineTva);
      ht += lineHt;
      tva += lineTva;
      ttc += lineTtc;
    }
    inv.montantHT = roundMoney(inv.montantHT !== undefined && inv.montantHT > 0 ? inv.montantHT : ht);
    inv.montantTVA = roundMoney(inv.montantTVA !== undefined && inv.montantTVA > 0 ? inv.montantTVA : tva);
    inv.tva = inv.montantTVA;
    inv.montantTTC = roundMoney(inv.montantTTC !== undefined && inv.montantTTC > 0 ? inv.montantTTC : ttc);
  } else {
    inv.montantHT = roundMoney(inv.montantHT);
    inv.montantTVA = roundMoney(inv.montantTVA ?? inv.tva);
    inv.tva = inv.montantTVA;
    inv.montantTTC = roundMoney(inv.montantTTC);
  }
  const remise = Math.max(0, Math.min(roundMoney(inv.remiseGlobale), inv.montantTTC));
  inv.remiseGlobale = remise;
  const activeReturnsTotal = (inv.historiqueRetours || [])
    .filter((r) => r.actif !== false)
    .reduce((sum, r) => sum + Number(r.montantTtcRetour ?? r.montantAvoir ?? 0), 0);
  const net = Math.max(0, roundMoney(inv.montantTTC - remise));
  inv.netAEncaisser = net;
  const paid = roundMoney(inv.montantPaye);
  inv.montantPaye = paid;
  const remaining = Math.max(0, roundMoney(net - activeReturnsTotal - paid));
  inv.resteAPayer = remaining;
  inv.montantRestant = remaining;
  if (inv.statut !== 'ANNULEE' && inv.statut !== 'BROUILLON') {
    if (remaining <= 0 && (paid > 0 || activeReturnsTotal >= net)) {
      inv.statut = 'PAYEE';
    } else if (paid > 0 && remaining > 0) {
      inv.statut = 'PARTIELLEMENT_PAYEE';
    }
  }
  inv.paymentStatus = normalizeInvoicePaymentStatus(inv.statut, remaining, paid);
  if (!inv.acheteur) {
    inv.acheteur = { id: inv.clientId || null, nom: inv.clientNom || 'Client Comptoir' };
  } else if (!inv.clientNom) {
    inv.clientNom = inv.acheteur.nom || 'Client Comptoir';
  }
  if (!Array.isArray(inv.historiquePaiements)) inv.historiquePaiements = [];
  if (!Array.isArray(inv.historiqueRetours)) inv.historiqueRetours = [];
  return inv;
}

function recordSessionEvent(sessionId, agentId, eventType, label, details = '', amount = 0, entityType = 'SESSION', entityId = sessionId) {
  const ev = {
    id: `ev-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    sessionId,
    agentId,
    eventType,
    entityType,
    entityId,
    label,
    details,
    amount: roundMoney(amount),
    timestamp: new Date().toISOString(),
  };
  sessionEvents.unshift(ev);
  return ev;
}

function findOpenSessionForUser(userId) {
  if (!userId) return null;
  return dailySessions.find((s) => s.agentId === userId && s.status === 'OPEN') || null;
}

function getSessionInterval(session) {
  const startRaw = session.openedAt || session.scheduledStart || (session.sessionDate ? `${session.sessionDate}T00:00:00.000Z` : null);
  const startMs = startRaw ? new Date(startRaw).getTime() : NaN;
  if (Number.isNaN(startMs)) return null;
  let endMs;
  if (session.closedAt) {
    endMs = new Date(session.closedAt).getTime();
  } else if (session.scheduledEnd) {
    endMs = new Date(session.scheduledEnd).getTime();
  } else if (session.status === 'OPEN') {
    endMs = Math.max(Date.now(), startMs + 3600000);
  } else {
    endMs = startMs + 3600000;
  }
  if (Number.isNaN(endMs) || endMs <= startMs) {
    endMs = startMs + 60000;
  }
  return { startMs, endMs };
}

function hasSessionOverlap(agentId, startIso, endIso, excludeSessionId = null) {
  const startMs = new Date(startIso).getTime();
  const endMs = endIso ? new Date(endIso).getTime() : startMs + 3600000;
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) return false;
  return dailySessions.some((s) => {
    if (s.id === excludeSessionId) return false;
    if (s.agentId !== agentId) return false;
    if (s.status === 'CANCELLED') return false;
    const iv = getSessionInterval(s);
    if (!iv) return false;
    // Closed historical sessions only conflict if new interval overlaps their actual [openedAt, closedAt]
    return startMs < iv.endMs && endMs > iv.startMs;
  });
}

function recalculateSessionMetrics(session) {
  if (!session) return session;
  const linked = invoices.filter((inv) => inv.sessionId === session.id);
  if (session.legacySnapshot && linked.length === 0) {
    return session;
  }
  const activeInvoices = linked.filter((inv) => inv.statut !== 'ANNULEE');
  const payments = [];
  const returns = [];
  for (const inv of linked) {
    for (const p of inv.historiquePaiements || []) {
      payments.push(p);
    }
    for (const r of inv.historiqueRetours || []) {
      if (r.actif !== false) returns.push(r);
    }
  }
  const totalSalesAmount = roundMoney(activeInvoices.reduce((s, i) => s + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0));
  const totalReturnAmount = roundMoney(returns.reduce((s, r) => s + Number(r.montantTtcRetour ?? r.montantAvoir ?? 0), 0));
  const totalRevenue = roundMoney(activeInvoices.reduce((s, i) => s + Number(i.montantPaye ?? 0), 0));
  const remainingToCollect = roundMoney(activeInvoices.reduce((s, i) => s + Number(i.resteAPayer ?? i.montantRestant ?? 0), 0));

  session.salesInvoiceCount = activeInvoices.length;
  session.paymentCount = payments.length;
  session.returnCount = returns.length;
  session.totalSalesAmount = totalSalesAmount;
  session.totalReturnAmount = totalReturnAmount;
  session.totalRevenue = totalRevenue;
  session.remainingToCollect = remainingToCollect;
  if (session.openedAt) {
    const end = session.closedAt ? new Date(session.closedAt).getTime() : Date.now();
    session.durationMinutes = Math.max(0, Math.round((end - new Date(session.openedAt).getTime()) / 60000));
  }
  return session;
}

function migrateSessionsAndInvoices() {
  if (sessionInvoiceMigrationVersion >= 2) {
    return { skipped: true, version: sessionInvoiceMigrationVersion };
  }
  for (const s of dailySessions) {
    if (!s.sessionDate) {
      s.sessionDate = isoDateOnly(s.openedAt || s.scheduledStart || s.createdAt);
    }
    if (!s.presenceStatus) {
      if (s.status === 'OPEN' || s.status === 'CLOSED') s.presenceStatus = 'PRESENT';
      else if (s.status === 'SCHEDULED') s.presenceStatus = 'ABSENT';
      else s.presenceStatus = 'DISABLED';
    }
    if (s.scheduledStart === undefined) s.scheduledStart = null;
    if (s.scheduledEnd === undefined) s.scheduledEnd = null;
    if (s.cancelledAt === undefined) s.cancelledAt = null;
    if (s.expectedOpenAt === undefined) s.expectedOpenAt = s.scheduledStart;
    if (s.expectedCloseAt === undefined) s.expectedCloseAt = s.scheduledEnd;
    if (s.autoClosed === undefined) s.autoClosed = false;
    if (s.id.startsWith('sess-10') && s.legacySnapshot === undefined) {
      s.legacySnapshot = true;
      s.legacySalesInvoiceCount = s.salesInvoiceCount ?? 0;
      s.legacyPaymentCount = s.paymentCount ?? 0;
      s.legacyTotalRevenue = s.totalRevenue ?? 0;
    }
    if (s.returnCount === undefined) s.returnCount = 0;
    if (s.totalSalesAmount === undefined) s.totalSalesAmount = s.totalRevenue ?? 0;
    if (s.remainingToCollect === undefined) s.remainingToCollect = 0;
    if (s.openedAt && s.closedAt && s.durationMinutes === undefined) {
      s.durationMinutes = Math.max(0, Math.round((new Date(s.closedAt).getTime() - new Date(s.openedAt).getTime()) / 60000));
    }
    if (!sessionEvents.some((e) => e.sessionId === s.id && e.eventType === 'SESSION_OPENED') && s.openedAt) {
      sessionEvents.push({
        id: `ev-open-${s.id}`,
        sessionId: s.id,
        agentId: s.agentId,
        eventType: 'SESSION_OPENED',
        entityType: 'SESSION',
        entityId: s.id,
        label: 'Ouverture de session',
        details: s.agentName || s.agentId || '',
        amount: 0,
        timestamp: s.openedAt,
      });
    }
    if (!sessionEvents.some((e) => e.sessionId === s.id && e.eventType === 'SESSION_CLOSED') && s.closedAt) {
      sessionEvents.push({
        id: `ev-close-${s.id}`,
        sessionId: s.id,
        agentId: s.agentId,
        eventType: 'SESSION_CLOSED',
        entityType: 'SESSION',
        entityId: s.id,
        label: s.closeNote || 'Cloture de session',
        details: s.agentName || s.agentId || '',
        amount: roundMoney(s.declaredCash ?? s.totalRevenue ?? 0),
        timestamp: s.closedAt,
      });
    }
  }

  for (const inv of invoices) {
    if (inv.sessionId === undefined) inv.sessionId = null;
    if (inv.agentId === undefined) inv.agentId = null;
    if (inv.agentName === undefined) inv.agentName = null;
    if (!inv.origin) {
      inv.origin = inv.sessionId ? 'SESSION' : 'OUT_OF_SESSION';
    }
    if (inv.sessionId === null && inv.agentId === null && inv.legacyUnassigned === undefined) {
      inv.legacyUnassigned = true;
    }
    deriveInvoiceTotals(inv);
  }

  sessionInvoiceMigrationVersion = 2;
  return { skipped: false, version: 2, sessionsMigrated: dailySessions.length, invoicesMigrated: invoices.length };
}

migrateSessionsAndInvoices();
const promotions = [];

const backups = [
  {
    id: 'bkp-seed-1',
    label: 'Sauvegarde initiale',
    createdAt: new Date(Date.now() - 86400000 * 1).toISOString(),
    type: 'FULL_SNAPSHOT',
    sizeBytes: 24580,
    counts: {
      products: products.length,
      categories: categories.length,
      customers: customers.length,
      suppliers: suppliers.length,
      invoices: invoices.length,
    },
    snapshot: null,
  },
];

const dataExchangeHistory = [
  {
    id: 'dx-seed-1',
    type: 'BACKUP',
    source: 'SYSTEM',
    entity: 'DATABASE',
    status: 'SUCCESS',
    summary: 'Sauvegarde initiale automatique creee',
    importedCount: 0,
    skippedCount: 0,
    errorCount: 0,
    performedBy: 'System',
    createdAt: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
];

const auditLogs = [
  {
    id: 'aud-1',
    action: 'SYSTEM_STARTED',
    entityType: 'SYSTEM',
    entityId: 'server',
    user: 'System',
    details: 'Apercu web demarre avec donnees de demonstration en memoire',
    timestamp: new Date(startedAt).toISOString(),
  },
];

// ── Helpers ─────────────────────────────────────────────────────────────────
function paginate(items, page = 0, pageSize = 20) {
  const p = Math.max(0, Number(page) || 0);
  const s = Math.max(1, Number(pageSize) || 20);
  const start = p * s;
  const content = items.slice(start, start + s);
  const totalElements = items.length;
  const totalPages = Math.max(1, Math.ceil(totalElements / s));
  return {
    content,
    page: p,
    pageSize: s,
    number: p,
    size: s,
    totalElements,
    totalPages,
    hasNext: p + 1 < totalPages,
    hasPrevious: p > 0,
    first: p === 0,
    last: p + 1 >= totalPages,
    empty: content.length === 0,
  };
}

function productTotalStock(p) {
  return Object.values(p.stock || {}).reduce((sum, q) => sum + Number(q || 0), 0);
}

function unitDisplayLabel(unit) {
  const u = String(unit || 'piece').toUpperCase();
  const map = {
    PIECE: 'Pièce',
    BOUTEILLE: 'Bouteille',
    BOTTLE: 'Bouteille',
    PAQUET: 'Paquet',
    PACKET: 'Paquet',
    CARTON: 'Carton',
    PALETTE: 'Palette',
    KILOGRAMME: 'Kg',
    GRAMME: 'Gramme',
    LITRE: 'Litre',
    LOT: 'Lot',
    BOX: 'Boîte',
  };
  return map[u] || u.charAt(0) + u.slice(1).toLowerCase();
}

function normalizeUnitKey(unit) {
  const u = String(unit || 'piece').trim().toUpperCase();
  if (u === 'PACKET') return 'PAQUET';
  return u;
}

function resolveUnitFactorsServer(baseUnit, rules = []) {
  const base = normalizeUnitKey(baseUnit || 'PIECE');
  const factors = new Map([[base, 1]]);
  let changed = true;
  let guard = 0;
  while (changed && guard < 20) {
    changed = false;
    guard++;
    for (const rule of rules || []) {
      const from = normalizeUnitKey(rule.fromUnit);
      const to = normalizeUnitKey(rule.toUnit);
      const factor = Number(rule.factor);
      if (!from || !to || !Number.isFinite(factor) || factor <= 0) continue;
      if (factors.has(to) && !factors.has(from)) {
        factors.set(from, factors.get(to) * factor);
        changed = true;
      }
    }
  }
  return factors;
}

function formatExactNumber(n) {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 1e6) / 1e6;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function buildUnitHierarchy(p) {
  const baseUpper = normalizeUnitKey(p.unit || 'PIECE');
  const baseLower = baseUpper.toLowerCase();
  const rawRules = Array.isArray(p.unitRules) ? p.unitRules : [];
  const factors = resolveUnitFactorsServer(baseUpper, rawRules);
  const ttc = Number((p.prixVente * (1 + (p.tauxTva || 0) / 100)).toFixed(3));

  const rules = rawRules.map((r) => {
    const fromUpper = normalizeUnitKey(r.fromUnit);
    const toUpper = normalizeUnitKey(r.toUnit);
    const factor = Number(r.factor);
    const factorToBase = factors.get(fromUpper) ?? factor;
    return {
      fromUnit: fromUpper,
      fromUnitLabel: unitDisplayLabel(fromUpper),
      toUnit: toUpper,
      toUnitLabel: unitDisplayLabel(toUpper),
      factor,
      factorToBase,
    };
  });

  const availableUnits = Array.from(factors.keys()).map((u) => u.toLowerCase());
  const salePrices = { [baseLower]: ttc };
  const purchasePrices = { [baseLower]: Number(p.prixAchat || 0) };
  for (const [k, v] of Object.entries(p.salePrices || {})) {
    if (v != null && Number.isFinite(Number(v))) salePrices[k.toLowerCase()] = Number(v);
  }
  for (const [k, v] of Object.entries(p.purchasePrices || {})) {
    if (v != null && Number.isFinite(Number(v))) purchasePrices[k.toLowerCase()] = Number(v);
  }

  const conditioningSummary = rules.length
    ? rules.map((r) => {
        const baseEq = r.toUnit !== baseUpper && r.factorToBase
          ? ` (= ${formatExactNumber(r.factorToBase)} ${unitDisplayLabel(baseUpper)})`
          : '';
        return `1 ${unitDisplayLabel(r.fromUnit)} = ${formatExactNumber(r.factor)} ${unitDisplayLabel(r.toUnit)}${baseEq}`;
      })
    : [`1 ${unitDisplayLabel(baseUpper)}`];

  const salesAllowedUnits = Array.isArray(p.salesAllowedUnits) && p.salesAllowedUnits.length
    ? p.salesAllowedUnits.map((u) => String(u).toLowerCase())
    : availableUnits;
  const purchaseAllowedUnits = Array.isArray(p.purchaseAllowedUnits) && p.purchaseAllowedUnits.length
    ? p.purchaseAllowedUnits.map((u) => String(u).toLowerCase())
    : availableUnits;

  return {
    baseUnit: baseLower,
    baseUnitLabel: unitDisplayLabel(baseUpper),
    rules,
    availableUnits,
    salePrices,
    purchasePrices,
    currencyCode: company.currency,
    conditioningSummary,
    salesAllowedUnits,
    purchaseAllowedUnits,
    defaultSaleUnit: baseLower,
    unitPricingSchemaVersion: 1,
  };
}

function formatProduct(p) {
  const total = productTotalStock(p);
  const ttc = Number((p.prixVente * (1 + (p.tauxTva || 0) / 100)).toFixed(3));
  const status = total <= 0 ? 'RUPTURE' : total <= 20 ? 'STOCK_FAIBLE' : 'EN_STOCK';
  const stockByLoc = { ...p.stock };
  const hierarchy = buildUnitHierarchy(p);
  const baseUpper = normalizeUnitKey(p.unit || 'PIECE');
  return {
    id: p.id,
    sku: p.sku,
    nom: p.nom,
    description: p.description,
    categorie: p.categorie,
    categorieId: p.categorieId,
    prixVente: p.prixVente,
    stockTotal: total,
    valeurStock: Number((total * p.prixAchat).toFixed(3)),
    valeurCommerciale: Number((total * p.prixVente).toFixed(3)),
    statut: status,
    actif: p.actif !== false,
    codeBarres: p.codeBarres,
    images: getOrderedProductImageIds(p.id),
    attributs: {},
    conditioningSummary: hierarchy.conditioningSummary,
    unitHierarchy: hierarchy,
    stock: {
      [baseUpper]: {
        unite: baseUpper,
        quantiteActuelle: total,
        statut: status,
        localisation: 'MAGASIN_PRINCIPAL',
        quantitesParLocalisation: stockByLoc,
      },
    },
    pricing: {
      prixAchat: p.prixAchat,
      prixAchatHt: p.prixAchat,
      prixVente: p.prixVente,
      prixVenteTaxe: ttc,
      margePercentage: p.prixAchat > 0 ? Math.round(((p.prixVente - p.prixAchat) / p.prixAchat) * 100) : 0,
      tvaInclusePrixAchat: false,
      tvaApplicable: (p.tauxTva || 0) > 0,
      tauxTva: p.tauxTva ?? company.vatRate,
      devise: company.currency,
      dateLastUpdate: p.dateCreation,
      pricingSchemaVersion: 1,
    },
    enterprise: buildProductExtension(p.id),
  };
}

function buildLocationTree() {
  const nodes = new Map();
  for (const loc of locations) {
    nodes.set(loc.code, {
      id: loc.id,
      code: loc.code,
      label: loc.label,
      type: loc.type,
      kind: loc.kind,
      active: loc.active,
      displayOrder: loc.displayOrder,
      children: [],
    });
  }
  const roots = [];
  for (const loc of locations) {
    const node = nodes.get(loc.code);
    if (loc.parentCode && nodes.has(loc.parentCode)) {
      nodes.get(loc.parentCode).children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

function buildLocationSummaries() {
  return locations.map((loc) => {
    const matchingProducts = products.filter((p) => Number(p.stock?.[loc.code] || 0) > 0);
    const totalQuantity = matchingProducts.reduce((s, p) => s + Number(p.stock?.[loc.code] || 0), 0);
    const movementCount = stockMovements.filter(
      (m) => m.localisationSource === loc.code || m.localisationDestination === loc.code,
    ).length;
    const childrenCount = locations.filter((c) => c.parentCode === loc.code).length;
    return {
      ...loc,
      totalQuantity,
      quantitySummary: `${totalQuantity} pieces`,
      quantityByBaseUnit: { piece: totalQuantity },
      productCount: matchingProducts.length,
      movementCount,
      childrenCount,
    };
  });
}

function buildDashboardData() {
  const totalProducts = products.length;
  const totalStockValue = Number(products.reduce((s, p) => s + productTotalStock(p) * p.prixAchat, 0).toFixed(3));
  const pendingInvoices = invoices.filter((i) => i.statut === 'EN_ATTENTE').length;
  const salesInvoices = invoices.filter((i) => i.type === 'VENTE');
  const monthlySalesRevenue = Number(salesInvoices.reduce((s, i) => s + Number(i.montantTTC || 0), 0).toFixed(3));
  const monthlyGrossProfit = Number((monthlySalesRevenue * 0.28).toFixed(3));

  const statistics = {
    totalProducts,
    totalStockValue,
    pendingInvoices,
    monthlyRevenue: monthlySalesRevenue,
    salesInvoicesCount: salesInvoices.length,
    monthlySalesRevenue,
    monthlyGrossProfit,
    monthlyNetCashFlow: Number(salesInvoices.reduce((s, i) => s + Number(i.montantPaye || 0), 0).toFixed(3)),
    purchaseInvoicesCount: invoices.filter((i) => i.type === 'ACHAT').length,
    monthlyPurchases: 0,
  };

  const recentActivities = stockMovements.slice(0, 10).map((m) => ({
    id: m.id,
    type: m.type,
    description: `${m.type} — ${m.sku} (${m.quantite} ${m.unite})`,
    timestamp: m.createdAt,
    user: m.performedBy,
    status: 'OK',
  }));

  const stockAlerts = products
    .map((p) => ({ p, total: productTotalStock(p) }))
    .filter(({ total }) => total <= 25)
    .map(({ p, total }) => ({
      productId: p.id,
      productName: p.nom,
      currentStock: total,
      alertThreshold: 25,
      status: total <= 5 ? 'critical' : 'warning',
      sku: p.sku,
      locationCode: 'MAGASIN_PRINCIPAL',
    }));

  const topSellingProducts = products.slice(0, 5).map((p, idx) => ({
    productId: p.id,
    productName: p.nom,
    label: p.nom,
    salesCount: Math.max(2, 18 - idx * 3),
    totalRevenue: Number(((18 - idx * 3) * p.prixVente).toFixed(3)),
    sku: p.sku,
    maxSales: 18,
  }));

  const revenueChart = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    const val = i === 6 ? Math.max(80, monthlySalesRevenue) : Math.round(60 + Math.sin(i + 1) * 45 + i * 25);
    return { date: d.toISOString().slice(0, 10), value: val };
  });

  return {
    dashboard: {
      statistics,
      recentActivities,
      metrics: {
        productsChangePercent: 12,
        stockChangePercent: 4,
        invoicesChangePercent: 8,
        revenueChangePercent: 15,
        salesInvoicesChangePercent: 10,
        grossProfitChangePercent: 9,
        purchaseInvoicesChangePercent: 0,
      },
      kpiIndicatifs: {
        grossMarginRatePercent: 28,
        paymentRatePercent: 84,
        averageTicketTtc: salesInvoices.length ? Number((monthlySalesRevenue / salesInvoices.length).toFixed(3)) : 0,
        stockCoverageDays: 42,
      },
    },
    topSellingProducts,
    stockAlerts,
    revenueChart,
    totalProducts,
    totalStockValue,
  };
}

// ── Setup & Auth ────────────────────────────────────────────────────────────
app.get('/api/setup/status', (_req, res) => res.json(setupState));
app.get('/api/setup/company', (_req, res) => res.json(company));
app.post('/api/setup/company', (req, res) => {
  Object.assign(company, req.body || {});
  setupState.companySetupExists = true;
  setupState.country = company.country;
  setupState.fiscalCountry = company.country;
  setupState.currency = company.currency;
  setupState.defaultTaxRate = (company.vatRate ?? 19) / 100;
  res.json(setupState);
});
app.post('/api/setup/admin', (req, res) => {
  const { username, password, fullName, email, preferredLanguage, gender } = req.body || {};
  if (username && password) {
    users.push({
      id: `user-${Date.now()}`,
      username,
      passwordHash: hashPassword(password),
      fullName: fullName || username,
      email: email || '',
      role: 'ADMIN',
      active: true,
      preferredLanguage: preferredLanguage || 'fr',
      gender: gender || 'MALE',
      createdAt: new Date().toISOString(),
    });
  }
  setupState.adminExists = true;
  res.json(setupState);
});
app.post('/api/setup/location', (_req, res) => res.json(setupState));
app.post('/api/setup/finalize', (_req, res) => {
  setupState.completed = true;
  setupState.setupRequired = false;
  setupState.state = 'READY';
  res.json(setupState);
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = users.find((u) => u.username === String(username || '').trim() && u.active !== false);
  if (!user || user.passwordHash !== hashPassword(String(password || ''))) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  const publicUser = {
    id: user.id,
    fullName: user.fullName,
    role: user.role,
    preferredLanguage: user.preferredLanguage || 'fr',
    gender: user.gender || 'MALE',
  };
  sessions.set(token, publicUser);
  return res.json({ token, user: publicUser });
});

app.post('/api/auth/validate', (req, res) => {
  const token = req.body?.token;
  const user = token ? sessions.get(token) : null;
  if (!user) return res.json({ valid: false });
  return res.json({ valid: true, username: user.fullName, role: user.role });
});

// ── Company & System ────────────────────────────────────────────────────────
app.get('/api/admin/company', (_req, res) => res.json(company));
app.put('/api/admin/company', (req, res) => {
  Object.assign(company, req.body || {});
  res.json(company);
});

app.get('/api/system/health', (_req, res) => {
  const mem = process.memoryUsage();
  const heapUsedMb = Math.round(mem.heapUsed / 1024 / 1024);
  const heapMaxMb = Math.round(mem.heapTotal / 1024 / 1024) || 1;
  res.json({
    status: 'UP',
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    dbStatus: 'IN_MEMORY',
    memory: {
      heapUsedMb,
      heapMaxMb,
      heapPercent: Math.round((heapUsedMb / heapMaxMb) * 100),
      nonHeapUsedMb: Math.round(mem.rss / 1024 / 1024),
    },
    disk: { freeGb: 10, totalGb: 20, usedPercent: 50 },
    activeThreads: 1,
    warnings: [],
    jvmVersion: `Node.js ${process.version}`,
    osInfo: `${os.platform()} ${os.release()}`,
  });
});

// ── Dashboard ───────────────────────────────────────────────────────────────
app.get('/api/dashboard', (_req, res) => res.json(buildDashboardData().dashboard));
app.get('/api/dashboard/aggregate', (_req, res) => res.json(buildDashboardData()));
app.get('/api/dashboard/activities', (_req, res) => res.json(buildDashboardData().dashboard));
app.get('/api/dashboard/statistics', (_req, res) => res.json(buildDashboardData().dashboard.statistics));
app.get('/api/dashboard/product-profitability', (_req, res) => {
  res.json(products.map((p, i) => ({
    productId: p.id,
    productName: p.nom,
    productReference: p.sku,
    categoryName: p.categorie,
    totalMarginGenerated: Number(((p.prixVente - p.prixAchat) * 10).toFixed(3)),
    marginRatePercent: p.prixAchat > 0 ? Math.round(((p.prixVente - p.prixAchat) / p.prixAchat) * 100) : 0,
    salesCount: Math.max(1, 15 - i * 2),
    totalSoldQuantity: Math.max(5, 30 - i * 4),
    totalRevenue: Number((p.prixVente * 10).toFixed(3)),
    rank: i + 1,
  })));
});
app.get('/api/dashboard/dead-stock', (_req, res) => res.json([]));
app.get('/api/dashboard/abc-analysis', (_req, res) => res.json({ a: [], b: [], c: [] }));
app.get('/api/dashboard/product-health', (req, res) => res.json(paginate([], req.query.page, req.query.pageSize)));
app.get('/api/dashboard/recommendations', (_req, res) => res.json({ recommendations: [] }));
app.get('/api/dashboard/rotation-stock', (_req, res) => res.json([]));

// ── Categories ──────────────────────────────────────────────────────────────
app.get('/api/categories/all', (_req, res) => {
  res.json(categories.map((c) => {
    const prods = products.filter((p) => p.categorieId === c.id);
    return {
      ...c,
      nombreProduits: prods.length,
      valeurStockTotal: Number(prods.reduce((s, p) => s + productTotalStock(p) * p.prixAchat, 0).toFixed(3)),
      valeurCommercialeTotal: Number(prods.reduce((s, p) => s + productTotalStock(p) * p.prixVente, 0).toFixed(3)),
    };
  }));
});
app.get('/api/categories', (req, res) => {
  const q = String(req.query.q || '').toLowerCase();
  const list = categories
    .filter((c) => !q || c.nom.toLowerCase().includes(q))
    .map((c) => {
      const prods = products.filter((p) => p.categorieId === c.id);
      return {
        ...c,
        nombreProduits: prods.length,
        valeurStockTotal: Number(prods.reduce((s, p) => s + productTotalStock(p) * p.prixAchat, 0).toFixed(3)),
        valeurCommercialeTotal: Number(prods.reduce((s, p) => s + productTotalStock(p) * p.prixVente, 0).toFixed(3)),
      };
    });
  res.json(paginate(list, req.query.page, req.query.pageSize));
});
app.get('/api/categories/:id', (req, res) => {
  const cat = categories.find((c) => c.id === req.params.id);
  if (!cat) return res.status(404).json({ message: 'Category not found' });
  res.json(cat);
});
app.post('/api/categories', (req, res) => {
  const now = new Date().toISOString();
  const cat = {
    id: `cat-${Date.now()}`,
    nom: req.body?.nom || req.body?.name || 'Nouvelle categorie',
    description: req.body?.description || '',
    icon: req.body?.icon || 'box',
    dateCreation: now,
    dateModification: now,
  };
  categories.push(cat);
  res.status(201).json(cat);
});
app.put('/api/categories/:id', (req, res) => {
  const cat = categories.find((c) => c.id === req.params.id);
  if (!cat) return res.status(404).json({ message: 'Category not found' });
  cat.nom = req.body?.nom ?? req.body?.name ?? cat.nom;
  cat.description = req.body?.description ?? cat.description;
  cat.icon = req.body?.icon ?? cat.icon;
  cat.dateModification = new Date().toISOString();
  res.json(cat);
});
app.delete('/api/categories/:id', (req, res) => {
  const idx = categories.findIndex((c) => c.id === req.params.id);
  if (idx >= 0) categories.splice(idx, 1);
  res.status(204).end();
});
app.get('/api/categories/:id/produits', (req, res) => {
  const list = products.filter((p) => p.categorieId === req.params.id).map(formatProduct);
  res.json(paginate(list, req.query.page, req.query.pageSize));
});
app.patch('/api/categories/:id/produits', (req, res) => {
  const ids = Array.isArray(req.body?.produitIds) ? req.body.produitIds : [];
  const cat = categories.find((c) => c.id === req.params.id);
  if (cat) {
    for (const p of products) {
      if (ids.includes(p.id)) {
        p.categorieId = cat.id;
        p.categorie = cat.nom;
      }
    }
  }
  res.status(204).end();
});

// ── Products ────────────────────────────────────────────────────────────────
app.get('/api/produits/tax-definitions', (_req, res) => {
  res.json([
    { code: 'TVA_19', name: 'TVA 19%', rate: 19, defaultRate: true },
    { code: 'TVA_13', name: 'TVA 13%', rate: 13, defaultRate: false },
    { code: 'TVA_7', name: 'TVA 7%', rate: 7, defaultRate: false },
    { code: 'EXONERE', name: 'Exonere (0%)', rate: 0, defaultRate: false },
  ]);
});
app.get('/api/produits/check-sku', (req, res) => {
  const sku = String(req.query.sku || '').trim().toUpperCase();
  const exists = products.some((p) => p.sku.toUpperCase() === sku);
  res.json({ sku, available: !exists, archived: false });
});
app.get('/api/produits/stock-movements/recent', (req, res) => {
  res.json(paginate(stockMovements, req.query.page, req.query.size));
});
app.get('/api/produits/search', (req, res) => {
  const q = String(req.query.q || '').toLowerCase();
  const list = products
    .filter((p) => !q || p.nom.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.codeBarres || '').includes(q))
    .map(formatProduct);
  res.json(paginate(list, req.query.page, req.query.pageSize));
});
app.get('/api/produits', (req, res) => {
  const q = String(req.query.search || req.query.q || '').toLowerCase().trim();
  const categoryId = req.query.categoryId ? String(req.query.categoryId) : '';
  const statut = req.query.statut ? String(req.query.statut) : '';
  const brandId = req.query.brandId ? String(req.query.brandId) : '';
  const sector = req.query.sector ? String(req.query.sector).toUpperCase() : '';
  const list = products
    .map(formatProduct)
    .filter((p) => {
      if (!q) return true;
      const ext = p.enterprise;
      const inCore = p.nom.toLowerCase().includes(q)
        || p.sku.toLowerCase().includes(q)
        || (p.description || '').toLowerCase().includes(q)
        || (p.codeBarres || '').toLowerCase().includes(q);
      const inBrand = (ext.brandName || '').toLowerCase().includes(q);
      const inRefs = ext.references.some((r) => `${r.code} ${r.brandOrSource || ''} ${r.notes || ''}`.toLowerCase().includes(q));
      const inAttrs = ext.technicalAttributes.some((a) => `${a.code} ${a.label} ${a.value}`.toLowerCase().includes(q));
      const inComp = ext.compatibilities.some((c) => `${c.make} ${c.model} ${c.engine || ''}`.toLowerCase().includes(q));
      return inCore || inBrand || inRefs || inAttrs || inComp;
    })
    .filter((p) => !categoryId || p.categorieId === categoryId)
    .filter((p) => !statut || p.statut === statut)
    .filter((p) => !brandId || p.enterprise.brandId === brandId)
    .filter((p) => !sector || sector === 'ALL' || p.enterprise.sectors.includes(sector));
  res.json(paginate(list, req.query.page, req.query.pageSize));
});
app.get('/api/produits/:id/unit-hierarchy', (req, res) => {
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  res.json(formatProduct(p).unitHierarchy);
});
app.put('/api/produits/:id/unit-hierarchy', (req, res) => {
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  const body = req.body || {};
  const nextBase = normalizeUnitKey(body.baseUnit || p.unit || 'PIECE');
  const incomingRules = Array.isArray(body.rules) ? body.rules : [];

  // Validate rules: positive factor, no self-reference, no cycles
  const cleanedRules = [];
  for (const r of incomingRules) {
    const fromUnit = normalizeUnitKey(r.fromUnit);
    const toUnit = normalizeUnitKey(r.toUnit);
    const factor = Number(r.factor);
    if (!fromUnit || !toUnit) {
      return res.status(400).json({ message: 'Chaque règle doit préciser une unité source et cible.' });
    }
    if (fromUnit === toUnit) {
      return res.status(400).json({ message: `Auto-référence interdite pour ${fromUnit}.` });
    }
    if (!Number.isFinite(factor) || factor <= 0) {
      return res.status(400).json({ message: `Le facteur de conversion pour ${fromUnit} doit être strictement positif.` });
    }
    cleanedRules.push({ fromUnit, toUnit, factor });
  }

  // Ensure every rule connects to base unit (no cycles / disconnected nodes)
  const resolved = resolveUnitFactorsServer(nextBase, cleanedRules);
  for (const r of cleanedRules) {
    if (!resolved.has(r.fromUnit)) {
      return res.status(400).json({ message: `La règle ${r.fromUnit} → ${r.toUnit} est circulaire ou non reliée à l'unité de base ${nextBase}.` });
    }
  }

  const hasMovements = stockMovements.some((m) => m.produitId === p.id);
  const previousRulesJson = JSON.stringify(p.unitRules || []);
  p.unit = nextBase.toLowerCase();
  p.unitRules = cleanedRules;

  if (body.salePrices && typeof body.salePrices === 'object') {
    p.salePrices = { ...(p.salePrices || {}) };
    for (const [k, v] of Object.entries(body.salePrices)) {
      if (v != null && v !== '' && Number.isFinite(Number(v))) p.salePrices[k.toLowerCase()] = Number(v);
    }
    if (p.salePrices[p.unit] != null && p.tauxTva != null) {
      p.prixVente = Number((p.salePrices[p.unit] / (1 + (p.tauxTva || 0) / 100)).toFixed(3));
    }
  }
  if (body.purchasePrices && typeof body.purchasePrices === 'object') {
    p.purchasePrices = { ...(p.purchasePrices || {}) };
    for (const [k, v] of Object.entries(body.purchasePrices)) {
      if (v != null && v !== '' && Number.isFinite(Number(v))) p.purchasePrices[k.toLowerCase()] = Number(v);
    }
    if (p.purchasePrices[p.unit] != null) {
      p.prixAchat = Number(p.purchasePrices[p.unit]);
    }
  }

  const availableLower = Array.from(resolved.keys()).map((u) => u.toLowerCase());
  p.salesAllowedUnits = Array.isArray(body.salesAllowedUnits) && body.salesAllowedUnits.length
    ? body.salesAllowedUnits.map((u) => String(u).toLowerCase()).filter((u) => availableLower.includes(u))
    : availableLower;
  p.purchaseAllowedUnits = Array.isArray(body.purchaseAllowedUnits) && body.purchaseAllowedUnits.length
    ? body.purchaseAllowedUnits.map((u) => String(u).toLowerCase()).filter((u) => availableLower.includes(u))
    : availableLower;

  const hierarchy = buildUnitHierarchy(p);
  const rulesChanged = previousRulesJson !== JSON.stringify(cleanedRules);
  res.json({
    ...hierarchy,
    hasHistoricalMovements: hasMovements,
    conversionWarning: hasMovements && rulesChanged
      ? 'Facteur de conversion mis à jour. Les mouvements passés conservent leur quantité et facteur d’origine.'
      : null,
  });
});
app.get('/api/produits/:id/stock-availability', (req, res) => {
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  const loc = req.query.localisation ? String(req.query.localisation) : undefined;
  const qty = loc ? Number(p.stock?.[loc] || 0) : productTotalStock(p);
  const baseUpper = normalizeUnitKey(p.unit || 'PIECE');
  const factors = resolveUnitFactorsServer(baseUpper, p.unitRules || []);
  const views = Array.from(factors.entries()).map(([u, factorToBase]) => ({
    unit: u.toLowerCase(),
    label: unitDisplayLabel(u),
    quantity: Math.round((qty / factorToBase) * 1e6) / 1e6,
    factorToBase,
  }));
  const secondary = views.filter((v) => v.factorToBase > 1);
  const summaryParts = [`${formatExactNumber(qty)} ${unitDisplayLabel(baseUpper)}`];
  if (secondary.length) {
    summaryParts.push(`(= ${secondary.map((v) => `${formatExactNumber(v.quantity)} ${v.label}`).join(' · ')})`);
  }
  res.json({
    produitId: p.id,
    baseUnit: baseUpper.toLowerCase(),
    baseUnitLabel: unitDisplayLabel(baseUpper),
    quantityInBase: qty,
    localisation: loc,
    views,
    displaySummary: summaryParts.join(' '),
  });
});
app.get('/api/produits/:id/stock-movements', (req, res) => {
  const list = stockMovements.filter((m) => m.produitId === req.params.id);
  res.json(paginate(list, req.query.page, req.query.size));
});
app.get('/api/produits/:id/invoice-context', (req, res) => {
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  const formatted = formatProduct(p);
  res.json({
    ...formatted,
    availableLocations: locations.map((l) => ({
      code: l.code,
      label: l.label,
      unit: 'PIECE',
      quantity: Number(p.stock?.[l.code] || 0),
    })),
    defaultLocation: 'MAGASIN_PRINCIPAL',
  });
});
app.get('/api/produits/:id', (req, res) => {
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  res.json(formatProduct(p));
});
app.post('/api/produits', (req, res) => {
  const body = req.body || {};
  const cat = categories.find((c) => c.id === (body.categorieId || body.categoryId));
  const newProd = {
    id: `prod-${Date.now()}`,
    sku: body.sku || body.reference || `SKU-${Math.floor(Math.random() * 9000 + 1000)}`,
    nom: body.nom || body.designation || 'Nouveau produit',
    description: body.description || '',
    categorieId: cat?.id || '',
    categorie: cat?.nom || '',
    codeBarres: body.codeBarres || body.barcode || '',
    prixAchat: Number(body.prixAchat ?? body.purchasePrice ?? 0),
    prixVente: Number(body.prixVente ?? body.salePrice ?? 0),
    tauxTva: Number(body.tauxTva ?? company.vatRate),
    stock: { MAGASIN_PRINCIPAL: Number(body.stockInitial ?? 0) },
    unit: 'piece',
    actif: true,
    dateCreation: new Date().toISOString(),
  };
  products.unshift(newProd);
  res.status(201).json(formatProduct(newProd));
});
app.put('/api/produits/:id', (req, res) => {
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  const body = req.body || {};
  if (body.nom || body.designation) p.nom = body.nom || body.designation;
  if (body.sku || body.reference) p.sku = body.sku || body.reference;
  if (body.description !== undefined) p.description = body.description;
  if (body.codeBarres !== undefined || body.barcode !== undefined) p.codeBarres = body.codeBarres ?? body.barcode;
  if (body.prixAchat !== undefined || body.purchasePrice !== undefined) p.prixAchat = Number(body.prixAchat ?? body.purchasePrice);
  if (body.prixVente !== undefined || body.salePrice !== undefined) p.prixVente = Number(body.prixVente ?? body.salePrice);
  if (body.tauxTva !== undefined) p.tauxTva = Number(body.tauxTva);
  res.json(formatProduct(p));
});
app.patch('/api/produits/:id/pricing', (req, res) => {
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  if (req.body?.prixAchat !== undefined) p.prixAchat = Number(req.body.prixAchat);
  if (req.body?.prixVente !== undefined) p.prixVente = Number(req.body.prixVente);
  if (req.body?.tauxTva !== undefined) p.tauxTva = Number(req.body.tauxTva);
  res.json(formatProduct(p));
});
app.delete('/api/produits/:id', (req, res) => {
  const idx = products.findIndex((x) => x.id === req.params.id);
  if (idx >= 0) products.splice(idx, 1);
  res.status(204).end();
});

// ── Stock Locations (Admin & Agent) ─────────────────────────────────────────
function mountLocationRoutes(prefix) {
  app.get(`${prefix}/tree`, (_req, res) => res.json(buildLocationTree()));
  app.get(`${prefix}/policy`, (_req, res) => res.json({
    creatableKinds: ['DEPARTMENT', 'STORAGE_AREA'],
    kindRules: [
      { parentKind: 'ROOT', parentTypes: ['STORE', 'RESERVE'], childKinds: ['DEPARTMENT', 'STORAGE_AREA'] },
      { parentKind: 'DEPARTMENT', parentTypes: [], childKinds: ['STORAGE_AREA'] },
    ],
  }));
  app.get(`${prefix}/default`, (_req, res) => res.json({
    code: 'MAGASIN_PRINCIPAL',
    label: 'Magasin Principal',
    type: 'STORE',
    displayOrder: 1,
  }));
  app.get(`${prefix}/active`, (_req, res) => res.json(buildLocationSummaries().filter((l) => l.active)));
  app.get(`${prefix}/:code/products`, (req, res) => {
    const code = decodeURIComponent(req.params.code);
    const loc = locations.find((l) => l.code === code);
    const items = products
      .filter((p) => Number(p.stock?.[code] || 0) > 0)
      .map((p) => ({
        locationCode: code,
        locationLabel: loc?.label || code,
        productId: p.id,
        sku: p.sku,
        codeBarres: p.codeBarres,
        productName: p.nom,
        categorieId: p.categorieId,
        unite: 'PIECE',
        quantity: Number(p.stock?.[code] || 0),
        baseUnit: 'piece',
        quantityInBaseUnit: Number(p.stock?.[code] || 0),
        quantityDisplay: `${Number(p.stock?.[code] || 0)} piece(s)`,
        lastUpdate: p.dateCreation,
      }));
    res.json(paginate(items, req.query.page, req.query.size));
  });
  app.get(`${prefix}/:code/movements`, (req, res) => {
    const code = decodeURIComponent(req.params.code);
    const list = stockMovements.filter(
      (m) => m.localisationSource === code || m.localisationDestination === code,
    );
    res.json(paginate(list, req.query.page, req.query.size));
  });
}
mountLocationRoutes('/api/admin/stock/locations');
mountLocationRoutes('/api/agent/stock/locations');

app.post('/api/admin/stock/locations', (req, res) => {
  const label = req.body?.label || 'Nouvel emplacement';
  const code = label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || `LOC_${Date.now()}`;
  const loc = {
    id: `loc-${Date.now()}`,
    code,
    label,
    type: 'STORE',
    kind: req.body?.kind || 'DEPARTMENT',
    parentCode: req.body?.parentCode || 'MAGASIN_PRINCIPAL',
    configured: true,
    active: true,
    displayOrder: locations.length + 1,
  };
  locations.push(loc);
  res.status(201).json({ ...loc, productCount: 0, movementCount: 0, childrenCount: 0, totalQuantity: 0 });
});

app.get('/api/sales/stock-location', (_req, res) => {
  res.json({ locationId: 'loc-store', locationCode: 'MAGASIN_PRINCIPAL', label: 'Magasin Principal' });
});

const processedStockMutationKeys = new Map();
const inventorySessions = [];

function normalizeStockMovementForAudit(m) {
  const prod = products.find((p) => p.id === m.produitId || p.sku === m.sku);
  const cat = prod ? categories.find((c) => c.id === prod.categorieId) : null;
  const hasBalances = typeof m.previousBalance === 'number' && typeof m.newBalance === 'number';
  return {
    ...m,
    productName: m.productName || prod?.nom || m.sku || m.produitId || '—',
    sku: m.sku || prod?.sku || '',
    categoryId: m.categoryId || prod?.categorieId || '',
    categoryName: m.categoryName || cat?.nom || prod?.categorie || '',
    referenceNumber: m.referenceNumber || m.sourceReference || m.destinationReference || m.reference || null,
    conversionFactor: typeof m.conversionFactor === 'number' ? m.conversionFactor : 1,
    enteredUnit: m.enteredUnit || m.unite || 'PIECE',
    enteredQuantity: typeof m.enteredQuantity === 'number' ? m.enteredQuantity : Number(m.quantite || 0),
    previousBalance: hasBalances ? m.previousBalance : null,
    newBalance: hasBalances ? m.newBalance : null,
    isHistoricalPartial: !hasBalances,
    performedByRole: m.performedByRole || null,
  };
}

function buildStockConsistencyReport() {
  const now = new Date().toISOString();
  const issues = [];
  const drifts = [];
  let totalBalances = 0;
  let totalGap = 0;

  for (const p of products) {
    const stockEntries = Object.entries(p.stock || {});
    for (const [locationCode, rawQty] of stockEntries) {
      totalBalances++;
      const qty = Number(rawQty || 0);
      if (qty < 0) {
        issues.push({
          type: 'NEGATIVE_BALANCE',
          severity: 'ERROR',
          productId: p.id,
          productLabel: `${p.nom} (${p.sku})`,
          locationCode,
          gap: qty,
          message: `Solde négatif détecté (${qty}) sur ${locationCode}`,
        });
        drifts.push({
          productId: p.id,
          productLabel: p.nom,
          locationCode,
          unitLabel: p.unit || 'PIECE',
          currentBalance: qty,
          expectedBalance: 0,
          gap: qty,
        });
        totalGap += Math.abs(qty);
      }
      if (!locations.some((l) => l.code === locationCode)) {
        issues.push({
          type: 'UNKNOWN_LOCATION',
          severity: 'WARNING',
          productId: p.id,
          productLabel: `${p.nom} (${p.sku})`,
          locationCode,
          gap: 0,
          message: `Emplacement non référencé: ${locationCode}`,
        });
      }
    }
  }

  for (const m of stockMovements) {
    if (m.produitId && !products.some((p) => p.id === m.produitId)) {
      issues.push({
        type: 'UNKNOWN_PRODUCT',
        severity: 'WARNING',
        productId: m.produitId,
        productLabel: m.sku || m.produitId,
        locationCode: m.localisationDestination || m.localisationSource || '—',
        gap: 0,
        message: `Mouvement lié à un produit supprimé ou introuvable (${m.id})`,
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'ERROR').length;
  const warningCount = issues.filter((i) => i.severity === 'WARNING').length;
  const penalty = errorCount * 15 + warningCount * 5;
  const integrityScore = Math.max(0, 100 - penalty);
  const status = errorCount > 0 ? 'CRITICAL' : warningCount > 0 ? 'WARNING' : 'HEALTHY';

  return {
    consistent: errorCount === 0,
    checkedProducts: products.length,
    totalBalances,
    integrityScore,
    status,
    totalGap: Math.round(totalGap * 1e6) / 1e6,
    quantityDrifts: drifts.length,
    issues,
    drifts,
    discrepancies: drifts,
    checkedAt: now,
  };
}

// ── Stock Balances & Mutations ──────────────────────────────────────────────
app.get('/api/stock/balances/summary', (_req, res) => {
  const totalQuantity = Math.round(products.reduce((s, p) => s + productTotalStock(p), 0) * 1e6) / 1e6;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalValuationPurchase = 0;
  let hasPurchasePrice = false;
  let totalValuationSale = 0;
  let hasSalePrice = false;

  for (const p of products) {
    const qty = productTotalStock(p);
    const minThreshold = Number(p.stockMin ?? p.seuilAlerte ?? 5);
    if (qty <= 0) outOfStockCount++;
    else if (qty <= minThreshold) lowStockCount++;

    const pa = Number(p.prixAchat ?? p.prix?.prixAchat);
    const pv = Number(p.prixVente ?? p.prix?.prixVente);
    if (Number.isFinite(pa) && pa > 0 && qty > 0) {
      totalValuationPurchase += pa * qty;
      hasPurchasePrice = true;
    }
    if (Number.isFinite(pv) && pv > 0 && qty > 0) {
      totalValuationSale += pv * qty;
      hasSalePrice = true;
    }
  }

  const adjustmentsCount = stockMovements.filter((m) => String(m.type).toUpperCase() === 'ADJUSTMENT').length;
  const recentMovements = stockMovements.slice(0, 8).map(normalizeStockMovementForAudit);

  res.json({
    totalProducts: products.length,
    totalQuantity,
    locationsCount: locations.length,
    totalLocations: locations.length,
    lowStockCount,
    outOfStockCount,
    totalValuationPurchase: hasPurchasePrice ? Math.round(totalValuationPurchase * 1000) / 1000 : null,
    totalValuationSale: hasSalePrice ? Math.round(totalValuationSale * 1000) / 1000 : null,
    currency: company.currency || 'TND',
    totalMovements: stockMovements.length,
    adjustmentsCount,
    recentMovements,
  });
});

app.get('/api/stock/balances/per-location', (_req, res) => {
  res.json(buildLocationSummaries());
});
app.get('/api/stock/balances/product/:productId', (req, res) => {
  const p = products.find((x) => x.id === req.params.productId);
  if (!p) return res.json([]);
  res.json(Object.entries(p.stock || {}).map(([locationCode, quantity]) => ({
    productId: p.id,
    locationCode,
    quantity: Number(quantity),
    unit: normalizeUnitKey(p.unit || 'PIECE'),
  })));
});
app.get('/api/stock/balances/location/:locationCode', (req, res) => {
  const code = decodeURIComponent(req.params.locationCode);
  res.json(products
    .filter((p) => Number(p.stock?.[code] || 0) > 0)
    .map((p) => ({
      productId: p.id,
      locationCode: code,
      quantity: Number(p.stock[code]),
      unit: normalizeUnitKey(p.unit || 'PIECE'),
    })));
});

function applyStockMutation(type, req, res) {
  const user = type === 'OUT' ? requireAuth(req, res) : requireAdmin(req, res);
  if (!user) return;

  const idempKey = String(req.headers['idempotency-key'] || req.body?.idempotencyKey || '').trim();
  if (idempKey && processedStockMutationKeys.has(idempKey)) {
    return res.json(processedStockMutationKeys.get(idempKey));
  }

  const {
    productId,
    locationCode,
    quantity,
    correctedQuantity,
    unit = 'PIECE',
    reason = '',
    notes = '',
    sourceReference = '',
    destinationReference = '',
    referenceNumber = '',
    supplierId = '',
  } = req.body || {};

  const p = products.find((x) => x.id === productId);
  if (!p) return res.status(404).json({ code: 'PRODUCT_NOT_FOUND', message: 'Produit introuvable.' });

  const loc = String(locationCode || 'MAGASIN_PRINCIPAL').trim();
  if (!loc) return res.status(400).json({ code: 'LOCATION_REQUIRED', message: 'Emplacement requis.' });

  const prev = Math.round(Number(p.stock?.[loc] || 0) * 1e6) / 1e6;
  const baseUpper = normalizeUnitKey(p.unit || 'PIECE');
  const normUnit = normalizeUnitKey(unit);
  const factors = resolveUnitFactorsServer(baseUpper, p.unitRules || []);
  const factorToBase = factors.get(normUnit) ?? 1;

  let enteredQty = Number(quantity ?? 0);
  let baseQty = 0;
  let next = prev;
  let movType = type === 'INIT' ? 'INITIALIZATION' : type;
  let origin = 'MANUAL';

  if (type === 'ADJUSTMENT') {
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      return res.status(400).json({ code: 'REASON_REQUIRED', message: 'Le motif est obligatoire pour un ajustement de stock.' });
    }
    if (correctedQuantity !== undefined && correctedQuantity !== null && correctedQuantity !== '') {
      const targetEntered = Number(correctedQuantity);
      if (!Number.isFinite(targetEntered) || targetEntered < 0) {
        return res.status(400).json({ code: 'INVALID_QUANTITY', message: 'La quantité corrigée doit être un nombre positif ou nul.' });
      }
      const targetBase = Math.round(targetEntered * factorToBase * 1e6) / 1e6;
      baseQty = Math.round((targetBase - prev) * 1e6) / 1e6;
      enteredQty = Math.round((baseQty / (factorToBase || 1)) * 1e6) / 1e6;
      next = targetBase;
    } else {
      if (!Number.isFinite(enteredQty) || enteredQty === 0) {
        return res.status(400).json({ code: 'INVALID_QUANTITY', message: 'L’écart d’ajustement doit être non nul.' });
      }
      baseQty = Math.round(enteredQty * factorToBase * 1e6) / 1e6;
      next = Math.round((prev + baseQty) * 1e6) / 1e6;
    }
    if (next < 0) {
      return res.status(409).json({ code: 'NEGATIVE_STOCK', message: `L’ajustement rendrait le stock négatif (${next} ${unitDisplayLabel(baseUpper)}).` });
    }
    if (baseQty === 0) {
      return res.status(400).json({ code: 'NO_DISCREPANCY', message: 'Aucun écart entre le stock théorique et la quantité corrigée.' });
    }
    movType = 'ADJUSTMENT';
    origin = 'ADJUSTMENT';
  } else {
    if (!Number.isFinite(enteredQty) || (type === 'INIT' ? enteredQty < 0 : enteredQty <= 0)) {
      return res.status(400).json({ code: 'INVALID_QUANTITY', message: 'Quantité invalide.' });
    }
    baseQty = Math.round(enteredQty * factorToBase * 1e6) / 1e6;
    if (type === 'OUT' && baseQty > prev + 1e-9) {
      return res.status(409).json({
        code: 'INSUFFICIENT_STOCK',
        message: `Stock insuffisant sur ${loc} (disponible : ${formatExactNumber(prev)} ${unitDisplayLabel(baseUpper)}).`,
      });
    }
    next = type === 'OUT'
      ? Math.max(0, Math.round((prev - baseQty) * 1e6) / 1e6)
      : type === 'INIT'
        ? baseQty
        : Math.round((prev + baseQty) * 1e6) / 1e6;
    if (type === 'IN' && supplierId) origin = 'RECEIVING';
  }

  p.stock[loc] = next;
  const cat = categories.find((c) => c.id === p.categorieId);
  const sup = supplierId ? suppliers.find((s) => s.id === supplierId) : null;
  const refNum = String(referenceNumber || sourceReference || destinationReference || '').trim() || null;
  const cleanNotes = String(notes || '').trim();
  const cleanReason = String(reason || '').trim();
  const conversionNote = factorToBase !== 1
    ? `${formatExactNumber(Math.abs(enteredQty))} ${unitDisplayLabel(normUnit)} × ${formatExactNumber(factorToBase)} = ${formatExactNumber(Math.abs(baseQty))} ${unitDisplayLabel(baseUpper)}`
    : '';
  const finalNotes = [cleanNotes, conversionNote].filter(Boolean).join(' — ');
  const performedBy = user.displayName || user.username || (user.role === 'ADMIN' ? 'Administrateur' : 'Agent');
  const now = new Date().toISOString();

  const mov = {
    id: `mov-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    produitId: p.id,
    productName: p.nom,
    sku: p.sku,
    categoryId: p.categorieId || '',
    categoryName: cat?.nom || p.categorie || '',
    unite: baseUpper,
    quantite: baseQty,
    enteredUnit: normUnit,
    enteredQuantity: enteredQty,
    conversionFactor: factorToBase,
    previousBalance: prev,
    newBalance: next,
    type: movType,
    localisationSource: type === 'OUT' || (type === 'ADJUSTMENT' && baseQty < 0) ? loc : undefined,
    localisationDestination: type !== 'OUT' && !(type === 'ADJUSTMENT' && baseQty < 0) ? loc : undefined,
    origin,
    reason: cleanReason || null,
    referenceNumber: refNum,
    sourceReference: sourceReference ? String(sourceReference).trim() : null,
    destinationReference: destinationReference ? String(destinationReference).trim() : null,
    supplierId: sup?.id || (supplierId ? String(supplierId).trim() : null),
    supplierName: sup?.name || null,
    notes: finalNotes,
    userId: user.id,
    performedBy,
    performedByRole: user.role,
    createdAt: now,
  };
  stockMovements.unshift(mov);

  const responsePayload = {
    success: true,
    requestId: `req-${Date.now()}`,
    movementId: mov.id,
    productId: p.id,
    locationCode: loc,
    quantity: baseQty,
    enteredQuantity: enteredQty,
    unit: baseUpper,
    enteredUnit: normUnit,
    conversionFactor: factorToBase,
    previousBalance: prev,
    newBalance: next,
    reason: mov.reason,
    sourceReference: mov.sourceReference,
    destinationReference: mov.destinationReference,
    executedBy: performedBy,
    balance: { previousBalance: prev, newBalance: next, version: 1 },
    timestamp: now,
  };
  if (idempKey) processedStockMutationKeys.set(idempKey, responsePayload);
  res.json(responsePayload);
}

app.post('/api/stock/entry', (req, res) => applyStockMutation('IN', req, res));
app.post('/api/stock/exit', (req, res) => applyStockMutation('OUT', req, res));
app.post('/api/stock/initialize', (req, res) => applyStockMutation('INIT', req, res));
app.post('/api/stock/adjustment', (req, res) => applyStockMutation('ADJUSTMENT', req, res));

// ── Centralized Stock Audit & Movements Ledger ─────────────────────────────
app.get('/api/stock/audit/movements', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;

  const normalized = stockMovements.map(normalizeStockMovementForAudit);
  const {
    dateFrom = '',
    dateTo = '',
    productId = '',
    categoryId = '',
    user: userFilter = '',
    type = '',
    locationCode = '',
    origin = '',
    search = '',
    page = 0,
    pageSize = 25,
  } = req.query;

  const fromMs = dateFrom ? new Date(`${String(dateFrom)}T00:00:00.000Z`).getTime() : null;
  const toMs = dateTo ? new Date(`${String(dateTo)}T23:59:59.999Z`).getTime() : null;
  const q = String(search || '').trim().toLowerCase();

  const filtered = normalized.filter((m) => {
    const ts = new Date(m.createdAt || 0).getTime();
    if (fromMs && ts < fromMs) return false;
    if (toMs && ts > toMs) return false;
    if (productId && m.produitId !== productId) return false;
    if (categoryId && m.categoryId !== categoryId) return false;
    if (userFilter && String(m.performedBy || '').toLowerCase() !== String(userFilter).toLowerCase()) return false;
    if (type && String(m.type || '').toUpperCase() !== String(type).toUpperCase()) return false;
    if (origin && String(m.origin || '').toUpperCase() !== String(origin).toUpperCase()) return false;
    if (locationCode && m.localisationSource !== locationCode && m.localisationDestination !== locationCode) return false;
    if (q) {
      const hay = `${m.productName} ${m.sku} ${m.referenceNumber || ''} ${m.reason || ''} ${m.notes || ''} ${m.performedBy || ''} ${m.supplierName || ''} ${m.localisationSource || ''} ${m.localisationDestination || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const summary = {
    totalMovements: filtered.length,
    entriesCount: filtered.filter((m) => ['IN', 'ENTREE', 'INITIALIZATION'].includes(String(m.type).toUpperCase())).length,
    exitsCount: filtered.filter((m) => ['OUT', 'SORTIE'].includes(String(m.type).toUpperCase())).length,
    adjustmentsCount: filtered.filter((m) => String(m.type).toUpperCase() === 'ADJUSTMENT').length,
    transfersCount: filtered.filter((m) => ['TRANSFER', 'TRANSFERT'].includes(String(m.type).toUpperCase())).length,
    totalInQty: Math.round(filtered.filter((m) => ['IN', 'ENTREE', 'INITIALIZATION'].includes(String(m.type).toUpperCase())).reduce((s, m) => s + Math.abs(Number(m.quantite || 0)), 0) * 1e6) / 1e6,
    totalOutQty: Math.round(filtered.filter((m) => ['OUT', 'SORTIE'].includes(String(m.type).toUpperCase())).reduce((s, m) => s + Math.abs(Number(m.quantite || 0)), 0) * 1e6) / 1e6,
    netAdjustmentQty: Math.round(filtered.filter((m) => String(m.type).toUpperCase() === 'ADJUSTMENT').reduce((s, m) => s + Number(m.quantite || 0), 0) * 1e6) / 1e6,
    partialRecordsCount: filtered.filter((m) => m.isHistoricalPartial).length,
  };

  const facets = {
    types: [...new Set(normalized.map((m) => String(m.type || '').toUpperCase()).filter(Boolean))].sort(),
    origins: [...new Set(normalized.map((m) => String(m.origin || '').toUpperCase()).filter(Boolean))].sort(),
    users: [...new Set(normalized.map((m) => m.performedBy).filter(Boolean))].sort(),
    locations: locations.map((l) => ({ code: l.code, label: l.label })),
    categories: categories.map((c) => ({ id: c.id, name: c.nom })),
    products: products.map((p) => ({ id: p.id, name: p.nom, sku: p.sku })),
  };

  res.json({
    ...paginate(filtered, page, pageSize),
    summary,
    facets,
  });
});

// ── Real Inventory Sessions Workflow ───────────────────────────────────────
function recomputeInventorySessionTotals(session) {
  let totalExpected = 0;
  let totalCounted = 0;
  let totalDifference = 0;
  for (const line of session.lines) {
    const exp = Number(line.expectedQuantity || 0);
    totalExpected += exp;
    if (line.countedQuantity !== null && line.countedQuantity !== undefined) {
      const cnt = Number(line.countedQuantity);
      line.difference = Math.round((cnt - exp) * 1e6) / 1e6;
      totalCounted += cnt;
      totalDifference += line.difference;
    } else {
      line.difference = null;
    }
  }
  session.totalExpected = Math.round(totalExpected * 1e6) / 1e6;
  session.totalCounted = Math.round(totalCounted * 1e6) / 1e6;
  session.totalDifference = Math.round(totalDifference * 1e6) / 1e6;
  session.updatedAt = new Date().toISOString();
  return session;
}

app.get('/api/admin/inventory/sessions', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const scope = req.query.scope ? String(req.query.scope).toUpperCase() : '';
  const status = req.query.status ? String(req.query.status).toUpperCase() : '';
  let list = [...inventorySessions];
  if (scope) list = list.filter((s) => String(s.scope).toUpperCase() === scope);
  if (status) list = list.filter((s) => String(s.status).toUpperCase() === status);
  res.json(paginate(list, req.query.page, req.query.pageSize));
});

app.get('/api/admin/inventory/sessions/:id', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const session = inventorySessions.find((s) => s.id === req.params.id);
  if (!session) return res.status(404).json({ message: 'Session d’inventaire introuvable.' });
  res.json(session);
});

app.post('/api/admin/inventory/sessions', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const { scope = 'FULL', scopeLocationCode = '', notes = '' } = req.body || {};
  const locCode = String(scopeLocationCode || (scope === 'LOCATION' ? 'MAGASIN_PRINCIPAL' : '')).trim();
  const targetLocations = scope === 'LOCATION' && locCode
    ? [locCode]
    : locations.filter((l) => l.active !== false).map((l) => l.code);

  const lines = [];
  for (const p of products) {
    const baseUnit = normalizeUnitKey(p.unit || 'PIECE');
    const locList = targetLocations.length ? targetLocations : Object.keys(p.stock || { MAGASIN_PRINCIPAL: 0 });
    for (const code of locList) {
      const qty = Number(p.stock?.[code] || 0);
      if (scope === 'FULL' && qty === 0 && code !== 'MAGASIN_PRINCIPAL') continue;
      lines.push({
        id: `invl-${p.id}-${code}`,
        productId: p.id,
        productName: p.nom,
        productSku: p.sku,
        locationCode: code,
        unit: baseUnit,
        expectedQuantity: Math.round(qty * 1e6) / 1e6,
        countedQuantity: null,
        difference: null,
        justification: '',
        countedAt: null,
        countedBy: null,
      });
    }
  }

  const now = new Date().toISOString();
  const seq = String(inventorySessions.length + 1).padStart(4, '0');
  const session = recomputeInventorySessionTotals({
    id: `inv-sess-${Date.now()}`,
    sessionNumber: `INV-${new Date().getFullYear()}-${seq}`,
    status: 'DRAFT',
    scope,
    scopeLocationCode: locCode || undefined,
    lines,
    totalExpected: 0,
    totalCounted: 0,
    totalDifference: 0,
    notes: String(notes || '').trim() || undefined,
    createdAt: now,
    updatedAt: now,
    createdBy: admin.id,
    createdByName: admin.displayName || admin.username || 'Administrateur',
  });
  inventorySessions.unshift(session);
  res.status(201).json(session);
});

app.post('/api/admin/inventory/sessions/:id/open', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const session = inventorySessions.find((s) => s.id === req.params.id);
  if (!session) return res.status(404).json({ message: 'Session d’inventaire introuvable.' });
  if (session.status !== 'DRAFT') return res.status(409).json({ message: 'Seul un inventaire en brouillon peut être ouvert.' });
  session.status = 'OPEN';
  session.startedAt = new Date().toISOString();
  session.updatedAt = session.startedAt;
  res.json(session);
});

app.post('/api/admin/inventory/sessions/:id/record-count', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const session = inventorySessions.find((s) => s.id === req.params.id);
  if (!session) return res.status(404).json({ message: 'Session d’inventaire introuvable.' });
  if (!['OPEN', 'COUNTING'].includes(session.status)) {
    return res.status(409).json({ message: 'Le comptage n’est autorisé que sur une session ouverte.' });
  }
  const { productId, unit, countedQuantity, locationCode, justification } = req.body || {};
  const qty = Number(countedQuantity);
  if (!Number.isFinite(qty) || qty < 0) {
    return res.status(400).json({ message: 'Quantité comptée invalide.' });
  }
  const line = session.lines.find((l) => l.productId === productId && (!locationCode || l.locationCode === locationCode));
  if (!line) return res.status(404).json({ message: 'Ligne produit introuvable dans cette session.' });

  const prod = products.find((p) => p.id === productId);
  const baseUpper = normalizeUnitKey(prod?.unit || line.unit || 'PIECE');
  const normUnit = normalizeUnitKey(unit || baseUpper);
  const factors = resolveUnitFactorsServer(baseUpper, prod?.unitRules || []);
  const factorToBase = factors.get(normUnit) ?? 1;
  // IMPORTANT: Counting NEVER modifies product stock!
  line.countedQuantity = Math.round(qty * factorToBase * 1e6) / 1e6;
  if (justification !== undefined) line.justification = String(justification || '').trim();
  line.countedAt = new Date().toISOString();
  line.countedBy = user.displayName || user.username;
  session.status = 'COUNTING';
  res.json(recomputeInventorySessionTotals(session));
});

app.post('/api/admin/inventory/sessions/:id/submit', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const session = inventorySessions.find((s) => s.id === req.params.id);
  if (!session) return res.status(404).json({ message: 'Session d’inventaire introuvable.' });
  if (!['OPEN', 'COUNTING'].includes(session.status)) {
    return res.status(409).json({ message: 'La session ne peut pas être soumise dans cet état.' });
  }
  session.status = 'REVIEW';
  session.completedAt = new Date().toISOString();
  session.updatedAt = session.completedAt;
  res.json(recomputeInventorySessionTotals(session));
});

app.post('/api/admin/inventory/sessions/:id/approve', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const session = inventorySessions.find((s) => s.id === req.params.id);
  if (!session) return res.status(404).json({ message: 'Session d’inventaire introuvable.' });
  if (!['COUNTING', 'REVIEW', 'PENDING_APPROVAL'].includes(session.status)) {
    return res.status(409).json({ message: 'La session doit être comptée ou soumise avant validation.' });
  }
  const now = new Date().toISOString();
  const performedBy = admin.displayName || admin.username || 'Administrateur';
  const generatedMovementIds = [];

  for (const line of session.lines) {
    if (line.countedQuantity === null || line.countedQuantity === undefined) continue;
    const prod = products.find((p) => p.id === line.productId);
    if (!prod) continue;
    const loc = line.locationCode || 'MAGASIN_PRINCIPAL';
    const prev = Math.round(Number(prod.stock?.[loc] || 0) * 1e6) / 1e6;
    const target = Math.round(Number(line.countedQuantity) * 1e6) / 1e6;
    const delta = Math.round((target - prev) * 1e6) / 1e6;
    line.difference = delta;
    if (delta === 0) continue;

    prod.stock[loc] = target;
    const cat = categories.find((c) => c.id === prod.categorieId);
    const movId = `mov-inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    stockMovements.unshift({
      id: movId,
      produitId: prod.id,
      productName: prod.nom,
      sku: prod.sku,
      categoryId: prod.categorieId || '',
      categoryName: cat?.nom || prod.categorie || '',
      unite: normalizeUnitKey(prod.unit || line.unit || 'PIECE'),
      quantite: delta,
      enteredUnit: normalizeUnitKey(prod.unit || line.unit || 'PIECE'),
      enteredQuantity: delta,
      conversionFactor: 1,
      previousBalance: prev,
      newBalance: target,
      type: 'ADJUSTMENT',
      localisationSource: delta < 0 ? loc : undefined,
      localisationDestination: delta >= 0 ? loc : undefined,
      origin: 'INVENTORY',
      reason: 'INVENTAIRE',
      referenceNumber: session.sessionNumber,
      notes: line.justification
        ? `Inventaire ${session.sessionNumber} — ${line.justification}`
        : `Régularisation inventaire ${session.sessionNumber}`,
      userId: admin.id,
      performedBy,
      performedByRole: admin.role,
      createdAt: now,
    });
    generatedMovementIds.push(movId);
  }

  session.status = 'APPROVED';
  session.approvedAt = now;
  session.updatedAt = now;
  session.generatedMovementIds = generatedMovementIds;
  res.json(recomputeInventorySessionTotals(session));
});

app.post('/api/admin/inventory/sessions/:id/cancel', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const session = inventorySessions.find((s) => s.id === req.params.id);
  if (!session) return res.status(404).json({ message: 'Session d’inventaire introuvable.' });
  if (session.status === 'APPROVED' || session.status === 'CANCELLED') {
    return res.status(409).json({ message: 'Impossible d’annuler une session déjà validée ou annulée.' });
  }
  session.status = 'CANCELLED';
  session.cancelledAt = new Date().toISOString();
  session.cancelReason = String(req.body?.reason || '').trim() || undefined;
  session.updatedAt = session.cancelledAt;
  res.json(session);
});


// ── Invoices ────────────────────────────────────────────────────────────────
function requireAuth(req, res) {
  const user = getReqUser(req);
  if (!user) {
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
    return null;
  }
  return user;
}

function requireAdmin(req, res) {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (user.role !== 'ADMIN') {
    res.status(403).json({ code: 'FORBIDDEN', message: 'Administrator role required' });
    return null;
  }
  return user;
}

function canUserAccessInvoice(user, inv) {
  if (!user || !inv) return false;
  if (user.role === 'ADMIN') return true;
  if (inv.agentId && inv.agentId === user.id) return true;
  if (inv.sessionId) {
    const sess = dailySessions.find((s) => s.id === inv.sessionId);
    if (sess && sess.agentId === user.id) return true;
  }
  return false;
}

function computeInvoicesSummary(list) {
  return {
    totalCount: list.length,
    totalTtc: roundMoney(list.reduce((s, i) => s + Number(i.montantTTC ?? 0), 0)),
    totalNet: roundMoney(list.reduce((s, i) => s + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0)),
    totalPaid: roundMoney(list.reduce((s, i) => s + Number(i.montantPaye ?? 0), 0)),
    remainingAmount: roundMoney(list.reduce((s, i) => s + Number(i.resteAPayer ?? i.montantRestant ?? 0), 0)),
    pendingPayments: list.filter((i) => i.statut !== 'ANNULEE' && normalizeInvoicePaymentStatus(i.statut, Number(i.resteAPayer ?? 0), Number(i.montantPaye ?? 0)) !== 'PAYE').length,
    stockInvoices: list.filter((i) => i.stockImpacting !== false && i.horsStock !== true && (i.lignes?.length ?? 0) > 0).length,
    activeReturns: list.reduce((s, i) => s + (i.historiqueRetours || []).filter((r) => r.actif !== false).length, 0),
    returnedAmount: roundMoney(list.reduce((s, i) => s + (i.historiqueRetours || []).filter((r) => r.actif !== false).reduce((rs, r) => rs + Number(r.montantTtcRetour ?? r.montantAvoir ?? 0), 0), 0)),
    sessionCount: list.filter((i) => i.origin === 'SESSION' || Boolean(i.sessionId)).length,
    outOfSessionCount: list.filter((i) => i.origin !== 'SESSION' && !i.sessionId).length,
    legacyUnassignedCount: list.filter((i) => Boolean(i.legacyUnassigned)).length,
  };
}

function filterInvoicesForQuery(user, query = {}) {
  const { statut, status, type, nature, source, search, sessionId, agentId, origin, dateFrom, dateTo } = query;
  const targetStatus = String(statut || status || '').toUpperCase();
  const q = String(search || '').toLowerCase().trim();
  const originFilter = String(origin || '').toUpperCase();

  return invoices.filter((i) => {
    if (user.role !== 'ADMIN' && !canUserAccessInvoice(user, i)) return false;
    if (targetStatus && targetStatus !== 'ALL') {
      if (targetStatus === 'PENDING') {
        if (i.statut === 'ANNULEE' || i.paymentStatus === 'PAYE') return false;
      } else if (String(i.statut || '').toUpperCase() !== targetStatus && String(i.paymentStatus || '').toUpperCase() !== targetStatus) {
        return false;
      }
    }
    if (type && type !== 'all' && String(i.type || '').toUpperCase() !== String(type).toUpperCase()) return false;
    if (nature && nature !== 'all' && String(i.nature || '').toUpperCase() !== String(nature).toUpperCase()) return false;
    if (source && source !== 'all' && source === 'returns' && !(i.historiqueRetours || []).some((r) => r.actif !== false)) return false;
    if (sessionId) {
      if (sessionId === 'NONE' || sessionId === 'NULL') {
        if (i.sessionId) return false;
      } else if (i.sessionId !== sessionId) {
        return false;
      }
    }
    if (agentId && String(i.agentId || '') !== String(agentId)) return false;
    if (originFilter && originFilter !== 'ALL') {
      if (originFilter === 'LEGACY_UNASSIGNED') {
        if (!i.legacyUnassigned) return false;
      } else if (String(i.origin || '').toUpperCase() !== originFilter) {
        return false;
      }
    }
    if (dateFrom) {
      const d = isoDateOnly(i.dateEmission || i.dateCreation);
      if (d < String(dateFrom)) return false;
    }
    if (dateTo) {
      const d = isoDateOnly(i.dateEmission || i.dateCreation);
      if (d > String(dateTo)) return false;
    }
    if (q) {
      const hay = `${i.numeroFacture || ''} ${i.clientNom || ''} ${i.acheteur?.nom || ''} ${i.agentName || ''} ${i.sessionId || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

app.get('/api/factures', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const list = filterInvoicesForQuery(user, req.query);
  const pagePayload = paginate(list, req.query.page, req.query.pageSize || req.query.size || 20);
  res.json({ ...pagePayload, summary: computeInvoicesSummary(list) });
});

app.get('/api/factures/:id', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const inv = invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!canUserAccessInvoice(user, inv)) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied to this invoice' });
  }
  deriveInvoiceTotals(inv);
  res.json(inv);
});

app.post('/api/factures', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const body = req.body || {};
  const invType = String(body.type || 'VENTE').toUpperCase();
  const isSale = invType === 'VENTE';
  const openSession = findOpenSessionForUser(user.id);

  if (isSale && user.role === 'AGENT' && !openSession) {
    return res.status(409).json({
      code: 'SESSION_REQUIRED',
      message: 'Une session ouverte est requise pour effectuer une vente.',
    });
  }

  const now = new Date().toISOString();
  const id = `inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const num = `FAC-2026-${String(invoices.length + 1).padStart(4, '0')}`;
  const linkedSessionId = isSale ? (openSession ? openSession.id : null) : (openSession ? openSession.id : null);
  const origin = linkedSessionId ? 'SESSION' : 'OUT_OF_SESSION';

  const buyerName = body.acheteur?.nom || body.clientNom || 'Client Comptoir';
  const buyerId = body.acheteur?.id || body.clientId || null;
  const rawLines = Array.isArray(body.lignes) ? body.lignes : [];
  const requestedStatus = String(body.statut || '').toUpperCase();
  const initialStatus = requestedStatus === 'BROUILLON' ? 'BROUILLON' : 'VALIDEE';

  const inv = {
    id,
    numeroFacture: num,
    type: invType,
    nature: body.nature || 'FACTURE',
    stockImpacting: body.stockImpacting !== false && body.horsStock !== true,
    horsStock: Boolean(body.horsStock),
    statut: initialStatus,
    dateEmission: body.dateEmission || now,
    dateCreation: now,
    clientId: buyerId,
    clientNom: buyerName,
    acheteur: { id: buyerId, nom: buyerName, telephone: body.acheteur?.telephone, email: body.acheteur?.email },
    fournisseurId: body.fournisseurId || null,
    fournisseur: body.fournisseur || null,
    agentId: user.id,
    agentName: user.fullName,
    sessionId: linkedSessionId,
    origin,
    legacyUnassigned: false,
    tvaApplicable: body.tvaApplicable !== false,
    remiseGlobale: roundMoney(body.remiseGlobale || 0),
    montantHT: body.montantHT !== undefined ? roundMoney(body.montantHT) : 0,
    montantTVA: body.montantTVA !== undefined ? roundMoney(body.montantTVA) : 0,
    montantTTC: body.montantTTC !== undefined ? roundMoney(body.montantTTC) : 0,
    montantPaye: roundMoney(body.montantPaye || 0),
    lignes: rawLines,
    historiquePaiements: [],
    historiqueRetours: [],
  };
  deriveInvoiceTotals(inv);

  if (inv.montantPaye > 0) {
    inv.historiquePaiements.push({
      id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      invoiceId: inv.id,
      numeroFacture: inv.numeroFacture,
      modePaiement: body.modePaiement || 'ESPECES',
      montant: inv.montantPaye,
      montantRecu: roundMoney(body.montantRecu ?? inv.montantPaye),
      montantRendu: Math.max(0, roundMoney((body.montantRecu ?? inv.montantPaye) - inv.montantPaye)),
      statut: 'CONFIRME',
      datePaiement: now,
      reference: body.reference || null,
      cumulPaye: inv.montantPaye,
      resteApresPaiement: inv.resteAPayer,
      userId: user.id,
      sessionId: linkedSessionId,
    });
  }

  invoices.unshift(inv);
  if (openSession && linkedSessionId === openSession.id) {
    recalculateSessionMetrics(openSession);
    recordSessionEvent(
      openSession.id,
      user.id,
      'INVOICE_CREATED',
      `Facture ${inv.numeroFacture} creee`,
      `${inv.acheteur?.nom || 'Client Comptoir'} (${inv.origin})`,
      inv.netAEncaisser,
      'INVOICE',
      inv.id,
    );
  }
  auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    action: 'INVOICE_CREATED',
    entityType: 'INVOICE',
    entityId: inv.id,
    user: user.fullName,
    details: `${inv.numeroFacture} · origin=${inv.origin}${inv.sessionId ? ` · session=${inv.sessionId}` : ''}`,
    timestamp: now,
  });
  res.status(201).json(inv);
});

app.put('/api/factures/:id', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const inv = invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!canUserAccessInvoice(user, inv)) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied' });
  }
  if (inv.statut === 'ANNULEE') {
    return res.status(409).json({ code: 'INVOICE_CANCELLED', message: 'Cannot edit a cancelled invoice' });
  }
  const body = req.body || {};
  // Preserve immutable traceability fields: sessionId, agentId, agentName, origin, legacyUnassigned
  if (Array.isArray(body.lignes)) inv.lignes = body.lignes;
  if (body.acheteur) {
    inv.acheteur = body.acheteur;
    inv.clientNom = body.acheteur.nom || inv.clientNom;
    inv.clientId = body.acheteur.id ?? inv.clientId;
  } else if (body.clientNom !== undefined) {
    inv.clientNom = body.clientNom;
    inv.acheteur = { ...(inv.acheteur || {}), nom: body.clientNom };
  }
  if (body.remiseGlobale !== undefined) inv.remiseGlobale = roundMoney(body.remiseGlobale);
  if (body.montantHT !== undefined) inv.montantHT = roundMoney(body.montantHT);
  if (body.montantTVA !== undefined) inv.montantTVA = roundMoney(body.montantTVA);
  if (body.montantTTC !== undefined) inv.montantTTC = roundMoney(body.montantTTC);
  if (body.tvaApplicable !== undefined) inv.tvaApplicable = Boolean(body.tvaApplicable);
  deriveInvoiceTotals(inv);
  if (inv.sessionId) {
    const s = dailySessions.find((x) => x.id === inv.sessionId);
    if (s) recalculateSessionMetrics(s);
  }
  res.json(inv);
});

app.patch('/api/factures/:id/validation', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const inv = invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!canUserAccessInvoice(user, inv)) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied' });
  }
  if (inv.statut === 'ANNULEE') {
    return res.status(409).json({ code: 'INVOICE_CANCELLED', message: 'Cannot validate a cancelled invoice' });
  }
  if (inv.type === 'VENTE' && user.role === 'AGENT' && !inv.sessionId) {
    const openSession = findOpenSessionForUser(user.id);
    if (!openSession) {
      return res.status(409).json({ code: 'SESSION_REQUIRED', message: 'Une session ouverte est requise pour valider une vente.' });
    }
    inv.sessionId = openSession.id;
    inv.origin = 'SESSION';
  }
  inv.statut = 'VALIDEE';
  deriveInvoiceTotals(inv);
  if (inv.sessionId) {
    const s = dailySessions.find((x) => x.id === inv.sessionId);
    if (s) {
      recalculateSessionMetrics(s);
      recordSessionEvent(s.id, user.id, 'INVOICE_VALIDATED', `Facture ${inv.numeroFacture} validee`, '', inv.netAEncaisser, 'INVOICE', inv.id);
    }
  }
  res.json(inv);
});

app.patch('/api/factures/:id/remise-globale', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const inv = invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!canUserAccessInvoice(user, inv)) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied' });
  }
  if (inv.statut === 'ANNULEE') {
    return res.status(409).json({ code: 'INVOICE_CANCELLED', message: 'Cannot discount a cancelled invoice' });
  }
  inv.remiseGlobale = Math.max(0, roundMoney(req.body?.remiseGlobale || 0));
  deriveInvoiceTotals(inv);
  if (inv.sessionId) {
    const s = dailySessions.find((x) => x.id === inv.sessionId);
    if (s) recalculateSessionMetrics(s);
  }
  res.json(inv);
});

app.patch('/api/factures/:id/paiement', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const inv = invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!canUserAccessInvoice(user, inv)) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied' });
  }
  if (inv.statut === 'ANNULEE') {
    return res.status(409).json({ code: 'INVOICE_CANCELLED', message: 'Cannot pay a cancelled invoice' });
  }
  const openSession = findOpenSessionForUser(user.id);
  if (inv.type === 'VENTE' && user.role === 'AGENT' && !openSession) {
    return res.status(409).json({ code: 'SESSION_REQUIRED', message: 'Une session ouverte est requise pour encaisser un paiement.' });
  }
  const amount = roundMoney(req.body?.montant ?? req.body?.amount ?? 0);
  if (amount <= 0) {
    return res.status(400).json({ code: 'INVALID_AMOUNT', message: 'Payment amount must be positive' });
  }
  const now = new Date().toISOString();
  const prevPaid = roundMoney(inv.montantPaye);
  inv.montantPaye = roundMoney(prevPaid + amount);
  inv.paidByUserId = user.id;
  inv.modePaiement = req.body?.modePaiement || inv.modePaiement || 'ESPECES';
  inv.datePaiement = now;
  deriveInvoiceTotals(inv);

  const payment = {
    id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    invoiceId: inv.id,
    numeroFacture: inv.numeroFacture,
    modePaiement: inv.modePaiement,
    montant: amount,
    montantRecu: roundMoney(req.body?.montantRecu ?? amount),
    montantRendu: Math.max(0, roundMoney((req.body?.montantRecu ?? amount) - amount)),
    statut: 'CONFIRME',
    datePaiement: now,
    reference: req.body?.reference || null,
    cumulPaye: inv.montantPaye,
    resteApresPaiement: inv.resteAPayer,
    userId: user.id,
    sessionId: openSession ? openSession.id : inv.sessionId,
  };
  inv.historiquePaiements.push(payment);

  const targetSessId = inv.sessionId || openSession?.id;
  if (targetSessId) {
    const s = dailySessions.find((x) => x.id === targetSessId);
    if (s) {
      recalculateSessionMetrics(s);
      recordSessionEvent(s.id, user.id, 'PAYMENT_RECORDED', `Paiement ${inv.numeroFacture}`, payment.modePaiement, amount, 'PAYMENT', payment.id);
    }
  }
  res.json(inv);
});

app.patch('/api/factures/:id/annulation', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const inv = invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!canUserAccessInvoice(user, inv)) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied' });
  }
  if (inv.statut === 'ANNULEE') {
    return res.json(inv);
  }
  const now = new Date().toISOString();
  inv.statut = 'ANNULEE';
  inv.annuleeParUserId = user.id;
  inv.dateAnnulation = now;
  inv.motifAnnulation = String(req.body?.motif || 'Annulation');
  deriveInvoiceTotals(inv);
  if (inv.sessionId) {
    const s = dailySessions.find((x) => x.id === inv.sessionId);
    if (s) {
      recalculateSessionMetrics(s);
      recordSessionEvent(s.id, user.id, 'INVOICE_CANCELLED', `Facture ${inv.numeroFacture} annulee`, inv.motifAnnulation, inv.netAEncaisser, 'INVOICE', inv.id);
    }
  }
  res.json(inv);
});

app.post('/api/factures/:id/retours', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const inv = invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!canUserAccessInvoice(user, inv)) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied' });
  }
  if (inv.statut === 'ANNULEE') {
    return res.status(409).json({ code: 'INVOICE_CANCELLED', message: 'Cannot return items on a cancelled invoice' });
  }
  const body = req.body || {};
  const qty = Number(body.quantite || 0);
  if (qty <= 0) {
    return res.status(400).json({ code: 'INVALID_QUANTITY', message: 'Return quantity must be positive' });
  }
  const line = (typeof body.ligneIndex === 'number' && inv.lignes?.[body.ligneIndex])
    || (inv.lignes || []).find((l) => l.produitId === body.produitId)
    || inv.lignes?.[0];
  const prod = products.find((p) => p.id === (body.produitId || line?.produitId));
  const unitPriceHt = Number(line?.prixUnitaireHT ?? line?.prixUnitaire ?? prod?.prixVente ?? 0);
  const vatRate = Number(line?.tauxTva ?? (inv.tvaApplicable === false ? 0 : company.vatRate));
  const ht = roundMoney(qty * unitPriceHt);
  const tva = roundMoney(inv.tvaApplicable === false ? 0 : ht * (vatRate / 100));
  const ttc = roundMoney(body.montantAvoir !== undefined ? body.montantAvoir : (ht + tva));
  const now = new Date().toISOString();
  const ret = {
    id: `ret-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    invoiceId: inv.id,
    numeroFacture: inv.numeroFacture,
    ligneIndex: typeof body.ligneIndex === 'number' ? body.ligneIndex : undefined,
    produitId: body.produitId || line?.produitId || prod?.id || '',
    nomProduit: line?.nom || prod?.nom || 'Produit',
    unite: body.unite || line?.unite || 'PIECE',
    quantite: qty,
    localisation: body.localisation || 'MAGASIN_PRINCIPAL',
    prixUnitaire: unitPriceHt,
    montantHtRetour: ht,
    montantTvaRetour: tva,
    montantTtcRetour: ttc,
    tvaApplicable: inv.tvaApplicable !== false,
    tauxTva: vatRate,
    avoirNumero: `AV-${inv.numeroFacture}-${(inv.historiqueRetours?.length || 0) + 1}`,
    montantAvoir: ttc,
    motif: body.motif || 'Retour client',
    userId: user.id,
    sessionId: inv.sessionId,
    dateRetour: now,
    actif: true,
  };
  inv.historiqueRetours.push(ret);
  deriveInvoiceTotals(inv);
  if (inv.sessionId) {
    const s = dailySessions.find((x) => x.id === inv.sessionId);
    if (s) {
      recalculateSessionMetrics(s);
      recordSessionEvent(s.id, user.id, 'RETURN_CREATED', `Retour ${ret.avoirNumero}`, `${ret.nomProduit} x${ret.quantite}`, ttc, 'RETURN', ret.id);
    }
  }
  res.status(201).json(inv);
});

app.patch('/api/factures/:id/retours/:returnId/annulation', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const inv = invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Invoice not found' });
  if (!canUserAccessInvoice(user, inv)) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied' });
  }
  const ret = (inv.historiqueRetours || []).find((r) => r.id === req.params.returnId);
  if (!ret) return res.status(404).json({ message: 'Return not found' });
  ret.actif = false;
  ret.annuleParUserId = user.id;
  ret.motifAnnulation = String(req.body?.motif || 'Annulation retour');
  ret.dateAnnulation = new Date().toISOString();
  deriveInvoiceTotals(inv);
  if (inv.sessionId) {
    const s = dailySessions.find((x) => x.id === inv.sessionId);
    if (s) {
      recalculateSessionMetrics(s);
      recordSessionEvent(s.id, user.id, 'RETURN_CANCELLED', `Retour ${ret.avoirNumero || ret.id} annule`, ret.motifAnnulation, ret.montantTtcRetour, 'RETURN', ret.id);
    }
  }
  res.json(inv);
});

app.delete('/api/factures/:id', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const idx = invoices.findIndex((i) => i.id === req.params.id);
  if (idx < 0) return res.status(204).end();
  const inv = invoices[idx];
  if (user.role !== 'ADMIN' && (!canUserAccessInvoice(user, inv) || inv.statut !== 'BROUILLON')) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Only admin or draft owner can delete an invoice' });
  }
  const sessId = inv.sessionId;
  invoices.splice(idx, 1);
  if (sessId) {
    const s = dailySessions.find((x) => x.id === sessId);
    if (s) recalculateSessionMetrics(s);
  }
  res.status(204).end();
});

// ── Customers, Suppliers, Users, Sessions, Audits, CRM, Promotions ──────────
app.get('/api/customers/search-paged', (req, res) => res.json(paginate(customers, req.query.page, req.query.pageSize)));
app.get('/api/customers/search', (req, res) => res.json(paginate(customers, req.query.page, req.query.pageSize)));
app.get('/api/customers/:id', (req, res) => {
  const c = customers.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ message: 'Customer not found' });
  res.json(c);
});
app.post('/api/customers', (req, res) => {
  const c = { id: `cust-${Date.now()}`, active: true, ...(req.body || {}) };
  customers.push(c);
  res.status(201).json(c);
});

// ── Procurement: Suppliers & Purchase Orders & Receiving ───────────────────
function computePoLine(rawLine, existingReceived = 0) {
  const p = products.find((x) => x.id === rawLine.productId);
  const unit = normalizeUnitKey(rawLine.unit || p?.unit || 'PIECE');
  const baseUpper = normalizeUnitKey(p?.unit || 'PIECE');
  const factors = resolveUnitFactorsServer(baseUpper, p?.unitRules || []);
  const factorToBase = factors.get(unit) ?? 1;

  const orderedQuantity = Number(rawLine.orderedQuantity ?? rawLine.quantity ?? 0);
  const receivedQuantity = Math.round(Number(existingReceived || 0) * 1e6) / 1e6;
  const remainingQuantity = Math.max(0, Math.round((orderedQuantity - receivedQuantity) * 1e6) / 1e6);
  const unitPriceHT = Number(rawLine.unitPriceHT ?? rawLine.unitPrice ?? 0);
  const grossHT = Math.round(orderedQuantity * unitPriceHT * 1000) / 1000;
  const discountType = rawLine.discountType || null;
  const discountValue = rawLine.discountValue != null ? Number(rawLine.discountValue) : null;
  let discountAmount = 0;
  if (discountType === 'PERCENT' && discountValue) {
    discountAmount = Math.round((grossHT * discountValue) / 100 * 1000) / 1000;
  } else if (discountType === 'FIXED' && discountValue) {
    discountAmount = Math.min(grossHT, Math.round(discountValue * 1000) / 1000);
  }
  const netHT = Math.round((grossHT - discountAmount) * 1000) / 1000;
  const vatApplicable = rawLine.vatApplicable !== false;
  const vatRate = vatApplicable ? Number(rawLine.vatRate ?? p?.tauxTva ?? company.vatRate) : 0;
  const vatAmount = vatApplicable ? Math.round((netHT * vatRate) / 100 * 1000) / 1000 : 0;
  const totalTTC = Math.round((netHT + vatAmount) * 1000) / 1000;
  const status = receivedQuantity <= 0 ? 'PENDING' : remainingQuantity <= 0 ? 'COMPLETE' : 'PARTIAL';

  return {
    productId: rawLine.productId,
    productName: p?.nom || rawLine.productId,
    productSku: p?.sku || '',
    unit,
    baseUnit: baseUpper,
    factorToBase,
    orderedQuantity,
    receivedQuantity,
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
    remainingQuantity,
    receivable: remainingQuantity > 0,
  };
}

function formatPurchaseOrder(po) {
  const sup = suppliers.find((s) => s.id === po.supplierId);
  const totalTTC = Math.round(po.lines.reduce((s, l) => s + Number(l.totalTTC || 0), 0) * 1000) / 1000;
  return {
    ...po,
    supplierName: sup?.name || po.supplierId,
    supplierCode: sup?.code || '',
    totalTTC,
  };
}

const processedReceiptKeys = new Set();

const purchaseOrders = [
  {
    id: 'PO-2026-001',
    supplierId: 'sup-1',
    locationCode: 'RESERVE_CENTRAL',
    currency: company.currency,
    status: 'CLOSED',
    supplierInvoiceRef: 'FA-DN-2026-104',
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    approvedAt: new Date(Date.now() - 86400000 * 5 + 3600000).toISOString(),
    closedAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    createdBy: 'Administrateur',
    lines: [
      computePoLine({ productId: 'prod-1', unit: 'CARTON', quantity: 5, unitPrice: 85.0, vatRate: 19 }, 5),
    ],
    receiptHistory: [
      {
        id: 'rcpt-seed-1',
        lineIndex: 0,
        productId: 'prod-1',
        productName: 'Huile d olive 1L',
        unit: 'CARTON',
        quantityReceived: 5,
        baseUnit: 'PIECE',
        factorToBase: 6,
        baseQuantityAdded: 30,
        locationCode: 'RESERVE_CENTRAL',
        movementId: 'mov-1',
        supplierInvoiceRef: 'FA-DN-2026-104',
        receivedBy: 'Administrateur',
        receivedAt: new Date(Date.now() - 86400000 * 4).toISOString(),
      },
    ],
  },
  {
    id: 'PO-2026-002',
    supplierId: 'sup-2',
    locationCode: 'MAGASIN_PRINCIPAL',
    currency: company.currency,
    status: 'RECEIVING',
    supplierInvoiceRef: 'FA-SA-2026-209',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    approvedAt: new Date(Date.now() - 86400000 * 2 + 1800000).toISOString(),
    closedAt: null,
    createdBy: 'Administrateur',
    lines: [
      computePoLine({ productId: 'prod-3', unit: 'CARTON', quantity: 10, unitPrice: 5.2, vatRate: 19 }, 6),
      computePoLine({ productId: 'prod-4', unit: 'CARTON', quantity: 3, unitPrice: 25.8, vatRate: 19 }, 0),
    ],
    receiptHistory: [
      {
        id: 'rcpt-seed-2',
        lineIndex: 0,
        productId: 'prod-3',
        productName: 'Eau minerale 1.5L',
        unit: 'CARTON',
        quantityReceived: 6,
        baseUnit: 'PIECE',
        factorToBase: 12,
        baseQuantityAdded: 72,
        locationCode: 'MAGASIN_PRINCIPAL',
        movementId: 'mov-seed-rcpt-2',
        supplierInvoiceRef: 'FA-SA-2026-209',
        receivedBy: 'Administrateur',
        receivedAt: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
  },
  {
    id: 'PO-2026-003',
    supplierId: 'sup-1',
    locationCode: 'RESERVE_CENTRAL',
    currency: company.currency,
    status: 'APPROVED',
    supplierInvoiceRef: '',
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
    approvedAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    closedAt: null,
    createdBy: 'Administrateur',
    lines: [
      computePoLine({ productId: 'prod-2', unit: 'CARTON', quantity: 8, unitPrice: 17.5, vatRate: 7 }, 0),
    ],
    receiptHistory: [],
  },
];

app.get('/api/admin/procurement/suppliers', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const activeParam = req.query.active;
  const search = String(req.query.search || '').trim().toLowerCase();
  let list = suppliers;
  if (activeParam === 'true') list = list.filter((s) => s.active !== false);
  if (activeParam === 'false') list = list.filter((s) => s.active === false);
  if (search) {
    list = list.filter((s) =>
      `${s.name} ${s.code || ''} ${s.matriculeFiscal || ''} ${s.phone || ''}`.toLowerCase().includes(search)
    );
  }
  res.json(paginate(list, req.query.page, req.query.pageSize));
});
app.get('/api/admin/procurement/suppliers/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const s = suppliers.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ message: 'Supplier not found' });
  res.json(s);
});
app.post('/api/admin/procurement/suppliers', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { name, code, matriculeFiscal, contactEmail = '', phone = '' } = req.body || {};
  if (!String(name || '').trim() || !String(code || '').trim()) {
    return res.status(400).json({ message: 'Nom et code fournisseur obligatoires.' });
  }
  if (suppliers.some((s) => String(s.code || '').toLowerCase() === String(code).trim().toLowerCase())) {
    return res.status(409).json({ message: 'Ce code fournisseur existe déjà.' });
  }
  const sup = {
    id: `sup-${Date.now()}`,
    name: String(name).trim(),
    code: String(code).trim().toUpperCase(),
    matriculeFiscal: String(matriculeFiscal || '').trim(),
    contactEmail: String(contactEmail || '').trim(),
    email: String(contactEmail || '').trim(),
    phone: String(phone || '').trim(),
    active: true,
  };
  suppliers.push(sup);
  res.status(201).json(sup);
});
app.put('/api/admin/procurement/suppliers/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const s = suppliers.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ message: 'Supplier not found' });
  const { name, code, matriculeFiscal, contactEmail, phone } = req.body || {};
  if (name != null) s.name = String(name).trim();
  if (code != null) s.code = String(code).trim().toUpperCase();
  if (matriculeFiscal != null) s.matriculeFiscal = String(matriculeFiscal).trim();
  if (contactEmail != null) { s.contactEmail = String(contactEmail).trim(); s.email = s.contactEmail; }
  if (phone != null) s.phone = String(phone).trim();
  res.json(s);
});
app.patch('/api/admin/procurement/suppliers/:id/activation', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const s = suppliers.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ message: 'Supplier not found' });
  s.active = Boolean(req.body?.active);
  res.json(s);
});

app.get('/api/admin/procurement/purchase-orders', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const status = String(req.query.status || '').trim().toUpperCase();
  const search = String(req.query.search || '').trim().toLowerCase();
  let list = purchaseOrders.map(formatPurchaseOrder);
  if (status && status !== 'ALL') {
    list = list.filter((po) => po.status === status);
  }
  if (search) {
    list = list.filter((po) =>
      `${po.id} ${po.supplierName} ${po.supplierInvoiceRef || ''} ${po.locationCode}`.toLowerCase().includes(search)
    );
  }
  res.json(paginate(list, req.query.page, req.query.pageSize));
});
app.get('/api/admin/procurement/purchase-orders/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const po = purchaseOrders.find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Commande fournisseur introuvable.' });
  res.json(formatPurchaseOrder(po));
});
app.post('/api/admin/procurement/purchase-orders', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { supplierId, locationCode, currency, supplierInvoiceRef = '', lines = [] } = req.body || {};
  if (!supplierId || !suppliers.some((s) => s.id === supplierId)) {
    return res.status(400).json({ message: 'Fournisseur invalide.' });
  }
  if (!locationCode) {
    return res.status(400).json({ message: 'Emplacement de réception requis.' });
  }
  if (!Array.isArray(lines) || !lines.length) {
    return res.status(400).json({ message: 'Ajoutez au moins une ligne produit.' });
  }
  const computedLines = [];
  for (const l of lines) {
    if (!l.productId || Number(l.quantity) <= 0) {
      return res.status(400).json({ message: 'Chaque ligne doit avoir un produit et une quantité strictement positive.' });
    }
    computedLines.push(computePoLine(l, 0));
  }
  const nextNum = String(purchaseOrders.length + 1).padStart(3, '0');
  const po = {
    id: `PO-2026-${nextNum}`,
    supplierId,
    locationCode,
    currency: currency || company.currency,
    status: 'DRAFT',
    supplierInvoiceRef: String(supplierInvoiceRef || '').trim(),
    createdAt: new Date().toISOString(),
    approvedAt: null,
    closedAt: null,
    createdBy: 'Administrateur',
    lines: computedLines,
    receiptHistory: [],
  };
  purchaseOrders.unshift(po);
  res.status(201).json(formatPurchaseOrder(po));
});
app.put('/api/admin/procurement/purchase-orders/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const po = purchaseOrders.find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Commande introuvable.' });
  if (po.status !== 'DRAFT') {
    return res.status(409).json({ message: 'Seules les commandes en brouillon peuvent être modifiées.' });
  }
  const { supplierId, locationCode, supplierInvoiceRef, lines } = req.body || {};
  if (supplierId) po.supplierId = supplierId;
  if (locationCode) po.locationCode = locationCode;
  if (supplierInvoiceRef !== undefined) po.supplierInvoiceRef = String(supplierInvoiceRef || '').trim();
  if (Array.isArray(lines) && lines.length) {
    po.lines = lines.map((l) => computePoLine(l, 0));
  }
  res.json(formatPurchaseOrder(po));
});
app.post('/api/admin/procurement/purchase-orders/:id/submit', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const po = purchaseOrders.find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Commande introuvable.' });
  if (po.status !== 'DRAFT') return res.status(409).json({ message: 'Transition invalide vers EN ATTENTE.' });
  po.status = 'PENDING';
  res.json(formatPurchaseOrder(po));
});
app.post('/api/admin/procurement/purchase-orders/:id/approve', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const po = purchaseOrders.find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Commande introuvable.' });
  if (po.status !== 'PENDING' && po.status !== 'DRAFT') {
    return res.status(409).json({ message: 'Transition invalide vers APPROUVÉE.' });
  }
  po.status = 'APPROVED';
  po.approvedAt = new Date().toISOString();
  res.json(formatPurchaseOrder(po));
});
app.post('/api/admin/procurement/purchase-orders/:id/cancel', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const po = purchaseOrders.find((x) => x.id === req.params.id);
  if (!po) return res.status(404).json({ message: 'Commande introuvable.' });
  if (po.status === 'CLOSED' || po.status === 'CANCELLED') {
    return res.status(409).json({ message: 'Une commande clôturée ou déjà annulée ne peut plus être annulée.' });
  }
  po.status = 'CANCELLED';
  res.json(formatPurchaseOrder(po));
});
app.post('/api/admin/procurement/receiving/:orderId/receive-line', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const po = purchaseOrders.find((x) => x.id === req.params.orderId);
  if (!po) return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  if (po.status !== 'APPROVED' && po.status !== 'RECEIVING') {
    return res.status(409).json({ success: false, error: 'La commande doit être approuvée avant réception.' });
  }
  const { lineIndex, quantity, supplierInvoiceRef, idempotencyKey } = req.body || {};
  if (idempotencyKey && processedReceiptKeys.has(String(idempotencyKey))) {
    return res.status(409).json({ success: false, error: 'Réception déjà enregistrée (doublon évité).' });
  }
  const idx = Number(lineIndex);
  const line = po.lines[idx];
  if (!line) return res.status(400).json({ success: false, error: 'Ligne de commande introuvable.' });
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return res.status(400).json({ success: false, error: 'La quantité reçue doit être strictement positive.' });
  }
  if (qty > line.remainingQuantity + 1e-9) {
    return res.status(400).json({
      success: false,
      error: `Quantité supérieure au reliquat (${line.remainingQuantity} ${line.unit}).`,
    });
  }

  const p = products.find((x) => x.id === line.productId);
  const baseUpper = normalizeUnitKey(p?.unit || line.baseUnit || 'PIECE');
  const factors = resolveUnitFactorsServer(baseUpper, p?.unitRules || []);
  const factorToBase = factors.get(normalizeUnitKey(line.unit)) ?? 1;
  const baseQuantityAdded = Math.round(qty * factorToBase * 1e6) / 1e6;

  // Update product stock in base unit without silent rounding
  let rcptPrev = 0;
  let rcptNext = 0;
  if (p) {
    const loc = po.locationCode || 'MAGASIN_PRINCIPAL';
    rcptPrev = Math.round(Number(p.stock?.[loc] || 0) * 1e6) / 1e6;
    rcptNext = Math.round((rcptPrev + baseQuantityAdded) * 1e6) / 1e6;
    p.stock[loc] = rcptNext;
  }

  const movementId = `mov-rcpt-${Date.now()}`;
  const now = new Date().toISOString();
  const invRef = String(supplierInvoiceRef || po.supplierInvoiceRef || '').trim();
  if (invRef && !po.supplierInvoiceRef) po.supplierInvoiceRef = invRef;
  const rcptUser = getReqUser(req);
  const rcptSupplier = suppliers.find((s) => s.id === po.supplierId);
  const rcptCat = p ? categories.find((c) => c.id === p.categorieId) : null;

  stockMovements.unshift({
    id: movementId,
    produitId: line.productId,
    productName: p?.nom || line.productName || line.productSku || '',
    sku: line.productSku || p?.sku || '',
    categoryId: p?.categorieId || '',
    categoryName: rcptCat?.nom || p?.categorie || '',
    unite: baseUpper,
    quantite: baseQuantityAdded,
    enteredUnit: line.unit,
    enteredQuantity: qty,
    conversionFactor: factorToBase,
    previousBalance: p ? rcptPrev : null,
    newBalance: p ? rcptNext : null,
    type: 'IN',
    localisationDestination: po.locationCode,
    origin: 'RECEIVING',
    reason: 'ACHAT',
    referenceNumber: `${po.id}${invRef ? ' / ' + invRef : ''}`,
    reference: `${po.id}${invRef ? ' / ' + invRef : ''}`,
    supplierId: po.supplierId || null,
    supplierName: rcptSupplier?.name || null,
    notes: `Réception ${po.id} — ${formatExactNumber(qty)} ${unitDisplayLabel(line.unit)} × ${formatExactNumber(factorToBase)} = ${formatExactNumber(baseQuantityAdded)} ${unitDisplayLabel(baseUpper)}`,
    userId: rcptUser?.id || null,
    performedBy: rcptUser?.displayName || rcptUser?.username || 'Administrateur',
    performedByRole: rcptUser?.role || 'ADMIN',
    createdAt: now,
  });

  // Update PO line status & history
  const updatedReceived = Math.round((line.receivedQuantity + qty) * 1e6) / 1e6;
  po.lines[idx] = {
    ...line,
    receivedQuantity: updatedReceived,
    remainingQuantity: Math.max(0, Math.round((line.orderedQuantity - updatedReceived) * 1e6) / 1e6),
    status: updatedReceived >= line.orderedQuantity ? 'COMPLETE' : 'PARTIAL',
    receivable: updatedReceived < line.orderedQuantity,
  };
  po.receiptHistory = po.receiptHistory || [];
  po.receiptHistory.unshift({
    id: `rcpt-${Date.now()}`,
    lineIndex: idx,
    productId: line.productId,
    productName: line.productName,
    unit: line.unit,
    quantityReceived: qty,
    baseUnit: baseUpper,
    factorToBase,
    baseQuantityAdded,
    locationCode: po.locationCode,
    movementId,
    supplierInvoiceRef: invRef,
    receivedBy: 'Administrateur',
    receivedAt: now,
  });

  const allComplete = po.lines.every((l) => l.remainingQuantity <= 0);
  if (allComplete) {
    po.status = 'CLOSED';
    po.closedAt = now;
  } else {
    po.status = 'RECEIVING';
  }

  if (idempotencyKey) processedReceiptKeys.add(String(idempotencyKey));

  res.json({
    success: true,
    purchaseOrderId: po.id,
    lineIndex: idx,
    quantity: qty,
    baseUnit: baseUpper,
    factorToBase,
    baseQuantityAdded,
    movementId,
    status: po.status,
  });
});

app.get('/api/admin/users', (req, res) => {
  const user = requireAdmin(req, res);
  if (!user) return;
  const safeUsers = users.map(({ passwordHash, ...u }) => u);
  res.json(paginate(safeUsers, req.query.page, req.query.pageSize));
});
app.post('/api/admin/users', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const body = req.body || {};
  const username = String(body.username || '').trim();
  const password = String(body.password || '');
  const fullName = String(body.fullName || username).trim();
  const role = String(body.role || 'AGENT').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'AGENT';
  if (!username || !password) {
    return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Username and password are required' });
  }
  if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    return res.status(409).json({ code: 'USERNAME_EXISTS', message: 'Username already exists' });
  }
  const newUser = {
    id: `user-${role.toLowerCase()}-${Date.now()}`,
    username,
    passwordHash: hashPassword(password),
    fullName,
    email: String(body.email || `${username}@smplite.local`),
    role,
    active: body.active !== false,
    preferredLanguage: body.preferredLanguage || 'fr',
    gender: body.gender || 'MALE',
    createdAt: new Date().toISOString(),
  };
  users.push(newUser);
  const { passwordHash, ...safe } = newUser;
  res.status(201).json(safe);
});
app.get('/api/admin/users/:id', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const u = users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ message: 'User not found' });
  const { passwordHash, ...safe } = u;
  res.json(safe);
});

function dateRangeForPeriod(period) {
  const now = new Date();
  const today = isoDateOnly(now.toISOString());
  const p = String(period || 'ALL').toUpperCase();
  if (p === 'TODAY') return { from: today, to: today };
  if (p === 'WEEK') {
    const d = new Date(now);
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    const end = new Date(d);
    end.setDate(d.getDate() + 6);
    return { from: isoDateOnly(d.toISOString()), to: isoDateOnly(end.toISOString()) };
  }
  if (p === 'MONTH') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { from: isoDateOnly(first.toISOString()), to: isoDateOnly(last.toISOString()) };
  }
  if (p === 'YEAR') {
    return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` };
  }
  return { from: null, to: null };
}

function filterSessions(baseList, query = {}) {
  const agentFilter = String(query.agent || query.agentId || '').trim().toLowerCase();
  const statusFilter = String(query.status || '').trim().toUpperCase();
  const presenceFilter = String(query.presenceStatus || '').trim().toUpperCase();
  const periodRange = query.dateFrom || query.dateTo ? { from: query.dateFrom || null, to: query.dateTo || null } : dateRangeForPeriod(query.period);

  return baseList.filter((s) => {
    recalculateSessionMetrics(s);
    if (agentFilter && agentFilter !== 'all') {
      const idMatch = String(s.agentId || '').toLowerCase() === agentFilter;
      const nameMatch = String(s.agentName || '').toLowerCase().includes(agentFilter);
      if (!idMatch && !nameMatch) return false;
    }
    if (statusFilter && statusFilter !== 'ALL' && String(s.status || '').toUpperCase() !== statusFilter) return false;
    if (presenceFilter && presenceFilter !== 'ALL' && String(s.presenceStatus || '').toUpperCase() !== presenceFilter) return false;
    const sDate = s.sessionDate || isoDateOnly(s.openedAt || s.scheduledStart);
    if (periodRange.from && sDate < String(periodRange.from)) return false;
    if (periodRange.to && sDate > String(periodRange.to)) return false;
    return true;
  });
}

function computeSessionsSummary(list) {
  return {
    total: list.length,
    open: list.filter((s) => s.status === 'OPEN').length,
    scheduled: list.filter((s) => s.status === 'SCHEDULED').length,
    closed: list.filter((s) => s.status === 'CLOSED').length,
    cancelled: list.filter((s) => s.status === 'CANCELLED').length,
    present: list.filter((s) => String(s.presenceStatus || '').toUpperCase() === 'PRESENT').length,
    absent: list.filter((s) => String(s.presenceStatus || '').toUpperCase() === 'ABSENT').length,
    suspended: list.filter((s) => String(s.presenceStatus || '').toUpperCase() === 'SUSPENDED').length,
    autoClosed: list.filter((s) => Boolean(s.autoClosed)).length,
    totalInvoices: list.reduce((sum, s) => sum + Number(s.salesInvoiceCount || 0), 0),
    totalPayments: list.reduce((sum, s) => sum + Number(s.paymentCount || 0), 0),
    totalReturns: list.reduce((sum, s) => sum + Number(s.returnCount || 0), 0),
    totalRevenue: roundMoney(list.reduce((sum, s) => sum + Number(s.totalRevenue || 0), 0)),
  };
}

function buildSessionDetailPayload(s, page = 0, size = 10) {
  recalculateSessionMetrics(s);
  const linkedInvoices = invoices.filter((i) => i.sessionId === s.id);
  const invoiceItems = linkedInvoices.map((inv) => ({
    id: inv.id,
    numeroFacture: inv.numeroFacture,
    type: inv.type,
    statut: inv.statut,
    origin: inv.origin,
    agentName: inv.agentName,
    montantTTC: inv.montantTTC,
    montantPaye: inv.montantPaye,
    resteAPayer: inv.resteAPayer,
    dateCreation: inv.dateCreation || inv.dateEmission,
  }));
  const paymentItems = [];
  const returnItems = [];
  for (const inv of linkedInvoices) {
    for (const p of inv.historiquePaiements || []) {
      paymentItems.push({ ...p, invoiceId: inv.id, numeroFacture: inv.numeroFacture });
    }
    for (const r of inv.historiqueRetours || []) {
      returnItems.push({ ...r, invoiceId: inv.id, numeroFacture: inv.numeroFacture });
    }
  }
  const evs = sessionEvents.filter((e) => e.sessionId === s.id).sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  const activityTimes = evs.map((e) => e.timestamp).filter(Boolean).sort();
  const totalSold = roundMoney(linkedInvoices.filter((i) => i.statut !== 'ANNULEE').reduce((sum, i) => sum + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0));
  const totalCollected = roundMoney(linkedInvoices.filter((i) => i.statut !== 'ANNULEE').reduce((sum, i) => sum + Number(i.montantPaye ?? 0), 0));
  const remainingToCollect = roundMoney(linkedInvoices.filter((i) => i.statut !== 'ANNULEE').reduce((sum, i) => sum + Number(i.resteAPayer ?? 0), 0));

  return {
    session: s,
    invoices: paginate(invoiceItems, page, size),
    payments: paginate(paymentItems, page, size),
    returns: paginate(returnItems, page, size),
    activity: paginate(evs, page, size),
    // Legacy aliases retained for backwards compatibility
    operations: paginate(invoiceItems, page, size),
    events: evs,
    firstActivityAt: activityTimes[0] || s.openedAt || null,
    lastActivityAt: activityTimes[activityTimes.length - 1] || s.closedAt || s.openedAt || null,
    durationMinutes: s.durationMinutes ?? 0,
    totalSold: s.legacySnapshot && linkedInvoices.length === 0 ? s.totalRevenue : totalSold,
    totalCollected: s.legacySnapshot && linkedInvoices.length === 0 ? s.totalRevenue : totalCollected,
    remainingToCollect,
  };
}

// ── Agent Daily Sessions (strictly scoped to authenticated user) ────────────
app.get('/api/agent/daily-sessions/current', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const open = findOpenSessionForUser(user.id);
  if (open) recalculateSessionMetrics(open);
  res.json(open || null);
});

app.get('/api/agent/daily-sessions/overview', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const today = isoDateOnly(new Date().toISOString());
  const mine = dailySessions.filter((s) => s.agentId === user.id);
  mine.forEach((s) => recalculateSessionMetrics(s));
  const activeSession = mine.find((s) => s.status === 'OPEN') || null;
  const upcomingSessions = mine
    .filter((s) => s.status === 'SCHEDULED' && (s.sessionDate >= today || (s.scheduledStart && s.scheduledStart >= new Date().toISOString())))
    .sort((a, b) => String(a.scheduledStart || a.sessionDate).localeCompare(String(b.scheduledStart || b.sessionDate)));
  const todaySessions = mine.filter((s) => s.sessionDate === today);
  const myInvoices = invoices.filter((i) => canUserAccessInvoice(user, i));
  const todayInvoices = myInvoices.filter((i) => isoDateOnly(i.dateEmission || i.dateCreation) === today && i.statut !== 'ANNULEE');
  res.json({
    activeSession,
    upcomingSessions,
    todaySessions,
    recentSessions: mine.slice(0, 6),
    summary: computeSessionsSummary(mine),
    todaySales: {
      count: todayInvoices.length,
      revenue: roundMoney(todayInvoices.reduce((sum, i) => sum + Number(i.montantPaye ?? 0), 0)),
      totalTtc: roundMoney(todayInvoices.reduce((sum, i) => sum + Number(i.netAEncaisser ?? i.montantTTC ?? 0), 0)),
    },
  });
});

app.get('/api/agent/daily-sessions/history', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const mine = dailySessions.filter((s) => s.agentId === user.id);
  const filtered = filterSessions(mine, { ...req.query, agentId: undefined, agent: undefined });
  const sorted = [...filtered].sort((a, b) => String(b.openedAt || b.scheduledStart || b.sessionDate).localeCompare(String(a.openedAt || a.scheduledStart || a.sessionDate)));
  const paged = paginate(sorted, req.query.page, req.query.size || req.query.pageSize || 20);
  res.json({ ...paged, summary: computeSessionsSummary(sorted) });
});

app.get('/api/agent/daily-sessions/:id', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const s = dailySessions.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ message: 'Session not found' });
  if (user.role !== 'ADMIN' && s.agentId !== user.id) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Access denied to another agent session' });
  }
  res.json(buildSessionDetailPayload(s, req.query.page, req.query.size || req.query.pageSize || 10));
});

app.post('/api/agent/daily-sessions/open', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const scheduledId = req.body?.scheduledSessionId || req.body?.sessionId || null;
  const existingOpen = findOpenSessionForUser(user.id);
  if (existingOpen) {
    if (!scheduledId || existingOpen.id === scheduledId) {
      recalculateSessionMetrics(existingOpen);
      return res.json(existingOpen);
    }
    return res.status(409).json({
      code: 'SESSION_ALREADY_OPEN',
      message: 'Vous avez deja une session ouverte. Cloturez-la avant d en ouvrir une autre.',
      sessionId: existingOpen.id,
    });
  }

  const now = new Date().toISOString();
  const today = isoDateOnly(now);

  if (scheduledId) {
    const target = dailySessions.find((s) => s.id === scheduledId);
    if (!target) return res.status(404).json({ message: 'Scheduled session not found' });
    if (target.agentId !== user.id && user.role !== 'ADMIN') {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'Cannot open a session assigned to another agent' });
    }
    if (target.status === 'CLOSED') {
      return res.status(409).json({ code: 'SESSION_CLOSED', message: 'A closed session cannot be reopened. Create a new session.' });
    }
    if (target.status === 'CANCELLED') {
      return res.status(409).json({ code: 'SESSION_CANCELLED', message: 'A cancelled session cannot be opened.' });
    }
    target.status = 'OPEN';
    target.presenceStatus = 'PRESENT';
    target.openedAt = now;
    target.sessionDate = isoDateOnly(now);
    recordSessionEvent(target.id, user.id, 'SESSION_OPENED', 'Ouverture de session planifiee', user.fullName);
    return res.json(target);
  }

  const proposedEnd = req.body?.expectedCloseAt || new Date(Date.now() + 3600000 * 4).toISOString();
  if (hasSessionOverlap(user.id, now, proposedEnd)) {
    // Only block overlap with currently active or actually overlapping non-cancelled shift
    const conflict = dailySessions.find((s) => {
      if (s.agentId !== user.id || s.status === 'CANCELLED') return false;
      const iv = getSessionInterval(s);
      if (!iv) return false;
      return new Date(now).getTime() < iv.endMs && new Date(now).getTime() + 60000 > iv.startMs;
    });
    if (conflict) {
      return res.status(409).json({
        code: 'SESSION_OVERLAP',
        message: 'Cette vacation chevauche une autre session existante.',
        conflictSessionId: conflict.id,
      });
    }
  }

  const newSession = {
    id: `sess-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    agentId: user.id,
    agentName: user.fullName,
    sessionDate: today,
    status: 'OPEN',
    presenceStatus: 'PRESENT',
    scheduledStart: null,
    scheduledEnd: null,
    expectedOpenAt: null,
    expectedCloseAt: req.body?.expectedCloseAt || null,
    openedAt: now,
    closedAt: null,
    cancelledAt: null,
    autoClosed: false,
    legacySnapshot: false,
    salesInvoiceCount: 0,
    paymentCount: 0,
    returnCount: 0,
    totalSalesAmount: 0,
    totalRevenue: 0,
    remainingToCollect: 0,
    createdAt: now,
    updatedAt: now,
  };
  dailySessions.unshift(newSession);
  recordSessionEvent(newSession.id, user.id, 'SESSION_OPENED', 'Ouverture de session', user.fullName);
  res.status(201).json(newSession);
});

app.post('/api/agent/daily-sessions/close', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const open = findOpenSessionForUser(user.id);
  if (!open) {
    return res.status(409).json({ code: 'NO_OPEN_SESSION', message: 'Aucune session ouverte a cloturer.' });
  }
  const now = new Date().toISOString();
  open.status = 'CLOSED';
  open.closedAt = now;
  open.updatedAt = now;
  open.closeNote = req.body?.closeNote || undefined;
  open.declaredCash = req.body?.declaredCash !== undefined && req.body?.declaredCash !== null && req.body?.declaredCash !== ''
    ? roundMoney(req.body.declaredCash)
    : undefined;
  recalculateSessionMetrics(open);
  recordSessionEvent(open.id, user.id, 'SESSION_CLOSED', open.closeNote || 'Cloture de session', user.fullName, open.declaredCash ?? open.totalRevenue);
  res.json(open);
});

// ── Admin Daily Sessions (ADMIN role strictly enforced) ─────────────────────
app.get('/api/admin/daily-sessions', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const filtered = filterSessions(dailySessions, req.query);
  const sorted = [...filtered].sort((a, b) => String(b.openedAt || b.scheduledStart || b.sessionDate).localeCompare(String(a.openedAt || a.scheduledStart || a.sessionDate)));
  const paged = paginate(sorted, req.query.page, req.query.size || req.query.pageSize || 20);
  res.json({ ...paged, summary: computeSessionsSummary(sorted) });
});

app.post('/api/admin/daily-sessions', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const body = req.body || {};
  const agent = users.find((u) => u.id === body.agentId);
  if (!agent) {
    return res.status(400).json({ code: 'AGENT_NOT_FOUND', message: 'Agent introuvable.' });
  }
  const startRaw = body.scheduledStart || (body.sessionDate ? `${body.sessionDate}T08:00:00.000Z` : null);
  const endRaw = body.scheduledEnd || (body.sessionDate ? `${body.sessionDate}T16:00:00.000Z` : null);
  if (!startRaw || !endRaw) {
    return res.status(400).json({ code: 'INVALID_WINDOW', message: 'Les horaires de debut et de fin sont obligatoires.' });
  }
  const startMs = new Date(startRaw).getTime();
  const endMs = new Date(endRaw).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return res.status(400).json({ code: 'INVALID_WINDOW', message: 'La fin doit etre posterieure au debut.' });
  }
  if (hasSessionOverlap(agent.id, new Date(startMs).toISOString(), new Date(endMs).toISOString())) {
    return res.status(409).json({
      code: 'SESSION_OVERLAP',
      message: 'Cette session chevauche une autre vacation pour cet agent.',
    });
  }
  const now = new Date().toISOString();
  const created = {
    id: `sess-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    agentId: agent.id,
    agentName: agent.fullName,
    sessionDate: isoDateOnly(new Date(startMs).toISOString()),
    status: 'SCHEDULED',
    presenceStatus: 'ABSENT',
    scheduledStart: new Date(startMs).toISOString(),
    scheduledEnd: new Date(endMs).toISOString(),
    expectedOpenAt: new Date(startMs).toISOString(),
    expectedCloseAt: new Date(endMs).toISOString(),
    openedAt: null,
    closedAt: null,
    cancelledAt: null,
    autoClosed: false,
    legacySnapshot: false,
    notes: body.notes || '',
    createdBy: admin.id,
    salesInvoiceCount: 0,
    paymentCount: 0,
    returnCount: 0,
    totalSalesAmount: 0,
    totalRevenue: 0,
    remainingToCollect: 0,
    createdAt: now,
    updatedAt: now,
  };
  dailySessions.unshift(created);
  recordSessionEvent(created.id, agent.id, 'SESSION_SCHEDULED', 'Session planifiee', `Par ${admin.fullName}`);
  res.status(201).json(created);
});

app.patch('/api/admin/daily-sessions/:id', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const s = dailySessions.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ message: 'Session not found' });
  const body = req.body || {};
  if (s.status === 'CLOSED' && body.status && String(body.status).toUpperCase() !== 'CLOSED') {
    return res.status(409).json({ code: 'SESSION_CLOSED', message: 'Une session cloturee ne peut pas etre rouverte. Creez une nouvelle session.' });
  }
  const nextAgentId = body.agentId || s.agentId;
  const agent = users.find((u) => u.id === nextAgentId);
  if (!agent) return res.status(400).json({ code: 'AGENT_NOT_FOUND', message: 'Agent introuvable.' });
  const nextStart = body.scheduledStart || s.scheduledStart;
  const nextEnd = body.scheduledEnd || s.scheduledEnd;
  if (nextStart && nextEnd) {
    const startMs = new Date(nextStart).getTime();
    const endMs = new Date(nextEnd).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return res.status(400).json({ code: 'INVALID_WINDOW', message: 'Fenetre horaire invalide.' });
    }
    if (s.status === 'SCHEDULED' && hasSessionOverlap(agent.id, new Date(startMs).toISOString(), new Date(endMs).toISOString(), s.id)) {
      return res.status(409).json({ code: 'SESSION_OVERLAP', message: 'Chevauchement detecte pour cet agent.' });
    }
    s.scheduledStart = new Date(startMs).toISOString();
    s.scheduledEnd = new Date(endMs).toISOString();
    s.expectedOpenAt = s.scheduledStart;
    s.expectedCloseAt = s.scheduledEnd;
    s.sessionDate = isoDateOnly(s.scheduledStart);
  }
  s.agentId = agent.id;
  s.agentName = agent.fullName;
  if (body.notes !== undefined) s.notes = String(body.notes);
  s.updatedAt = new Date().toISOString();
  recordSessionEvent(s.id, s.agentId, 'SESSION_UPDATED', 'Session modifiee', `Par ${admin.fullName}`);
  res.json(s);
});

app.post('/api/admin/daily-sessions/:id/cancel', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const s = dailySessions.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ message: 'Session not found' });
  if (s.status === 'CLOSED') {
    return res.status(409).json({ code: 'SESSION_CLOSED', message: 'Impossible d annuler une session deja cloturee.' });
  }
  if (s.status === 'OPEN') {
    return res.status(409).json({ code: 'SESSION_OPEN', message: 'Cloturez la session ouverte au lieu de l annuler.' });
  }
  const now = new Date().toISOString();
  s.status = 'CANCELLED';
  s.presenceStatus = 'DISABLED';
  s.cancelledAt = now;
  s.cancelReason = req.body?.reason || 'Annulee par administrateur';
  s.updatedAt = now;
  recordSessionEvent(s.id, s.agentId, 'SESSION_CANCELLED', 'Session annulee', s.cancelReason);
  res.json(s);
});

app.post('/api/admin/daily-sessions/:id/close', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const s = dailySessions.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ message: 'Session not found' });
  if (s.status !== 'OPEN') {
    return res.status(409).json({ code: 'NOT_OPEN', message: 'Seule une session ouverte peut etre cloturee.' });
  }
  const now = new Date().toISOString();
  s.status = 'CLOSED';
  s.closedAt = now;
  s.updatedAt = now;
  s.closeNote = req.body?.closeNote || `Cloturee par ${admin.fullName}`;
  if (req.body?.declaredCash !== undefined) s.declaredCash = roundMoney(req.body.declaredCash);
  recalculateSessionMetrics(s);
  recordSessionEvent(s.id, s.agentId, 'SESSION_CLOSED', s.closeNote, `Admin ${admin.fullName}`, s.declaredCash ?? s.totalRevenue);
  res.json(s);
});

app.get('/api/admin/daily-sessions/presence-summary', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const targetDate = String(req.query.date || isoDateOnly(new Date().toISOString()));
  const openSessions = dailySessions.filter((s) => s.status === 'OPEN');
  const openAgentIds = new Set(openSessions.map((s) => s.agentId));
  const totalAgents = users.filter((u) => u.role === 'AGENT' && u.active !== false).length;
  const scheduledToday = dailySessions.filter((s) => s.sessionDate === targetDate && s.status === 'SCHEDULED').length;
  const closedToday = dailySessions.filter((s) => s.sessionDate === targetDate && s.status === 'CLOSED').length;
  const autoClosedToday = dailySessions.filter((s) => s.sessionDate === targetDate && s.autoClosed).length;
  res.json({
    totalAgents,
    agentsPresent: openAgentIds.size,
    activeAgents: openAgentIds.size,
    agentsAbsent: Math.max(0, totalAgents - openAgentIds.size),
    agentsSuspended: 0,
    sessionsOpen: openSessions.length,
    sessionsOpened: openSessions.length,
    sessionsScheduledToday: scheduledToday,
    sessionsClosedToday: closedToday,
    sessionsAutoClosed: autoClosedToday,
  });
});

app.get('/api/admin/daily-sessions/:id', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const s = dailySessions.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ message: 'Session not found' });
  res.json(buildSessionDetailPayload(s, req.query.page, req.query.size || req.query.pageSize || 10));
});

// ── Workspace hub live summary ──────────────────────────────────────────────
app.get('/api/workspace/summary', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const dash = buildDashboardData();
  const visibleSessions = user.role === 'ADMIN' ? dailySessions : dailySessions.filter((s) => s.agentId === user.id);
  const visibleInvoices = user.role === 'ADMIN' ? invoices : invoices.filter((i) => canUserAccessInvoice(user, i));
  res.json({
    stats: {
      monthlyRevenue: dash.dashboard.statistics.monthlySalesRevenue,
      salesInvoicesCount: dash.dashboard.statistics.salesInvoicesCount,
      auditEvents: auditLogs.length,
    },
    enterprise: {
      customersCount: customers.length,
      suppliersCount: suppliers.length,
      pendingInvoices: visibleInvoices.filter((i) => i.statut !== 'ANNULEE' && i.paymentStatus !== 'PAYE').length,
      totalInvoices: visibleInvoices.length,
    },
    stock: {
      productsCount: products.length,
      categoriesCount: categories.length,
      locationsCount: locations.length,
      alertsCount: dash.stockAlerts.length,
    },
    sessions: {
      totalSessions: visibleSessions.length,
      openSessions: visibleSessions.filter((s) => s.status === 'OPEN').length,
      scheduledSessions: visibleSessions.filter((s) => s.status === 'SCHEDULED').length,
      agentsCount: users.filter((u) => u.role === 'AGENT' && u.active !== false).length,
    },
    dataExchange: {
      backupsCount: backups.length,
      operationsCount: dataExchangeHistory.length,
      lastBackupAt: backups[0]?.createdAt ?? null,
    },
  });
});

// ── Backups & safe restore (distinct from business CSV/Excel exports) ───────
function createSnapshotObject(label, type = 'FULL_SNAPSHOT') {
  const payload = {
    meta: { version: '1.0.0', createdAt: new Date().toISOString(), label, type },
    company: structuredClone(company),
    categories: structuredClone(categories),
    products: structuredClone(products),
    customers: structuredClone(customers),
    suppliers: structuredClone(suppliers),
    invoices: structuredClone(invoices),
    locations: structuredClone(locations),
    stockMovements: structuredClone(stockMovements),
    inventorySessions: structuredClone(inventorySessions),
  };
  const serialized = JSON.stringify(payload);
  return {
    id: `bkp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    label,
    createdAt: payload.meta.createdAt,
    type,
    sizeBytes: Buffer.byteLength(serialized, 'utf8'),
    counts: {
      products: payload.products.length,
      categories: payload.categories.length,
      customers: payload.customers.length,
      suppliers: payload.suppliers.length,
      invoices: payload.invoices.length,
    },
    snapshot: serialized,
  };
}

app.get('/api/admin/backups', (_req, res) => {
  res.json(backups.map(({ snapshot, ...meta }) => meta));
});

app.post('/api/admin/backups', (req, res) => {
  const label = String(req.body?.label || `Sauvegarde ${new Date().toLocaleString('fr-FR')}`).trim();
  const entry = createSnapshotObject(label, 'FULL_SNAPSHOT');
  backups.unshift(entry);
  dataExchangeHistory.unshift({
    id: `dx-${Date.now()}`,
    type: 'BACKUP',
    source: 'DATABASE',
    entity: 'DATABASE',
    status: 'SUCCESS',
    summary: `Sauvegarde complete creee: ${label}`,
    importedCount: 0,
    skippedCount: 0,
    errorCount: 0,
    performedBy: 'Administrateur',
    createdAt: entry.createdAt,
  });
  const { snapshot, ...meta } = entry;
  res.status(201).json(meta);
});

app.get('/api/admin/backups/:id/download', (req, res) => {
  const entry = backups.find((b) => b.id === req.params.id);
  if (!entry) return res.status(404).json({ message: 'Backup not found' });
  const body = entry.snapshot || JSON.stringify({
    meta: { version: '1.0.0', createdAt: entry.createdAt, label: entry.label, type: entry.type },
    company,
    categories,
    products,
    customers,
    suppliers,
    invoices,
    locations,
    stockMovements,
    inventorySessions,
  }, null, 2);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="smp-lite-backup-${entry.id}.json"`);
  res.send(body);
});

app.post('/api/admin/backups/:id/restore', (req, res) => {
  const entry = backups.find((b) => b.id === req.params.id);
  if (!entry) return res.status(404).json({ message: 'Backup not found' });
  if (!entry.snapshot) {
    return res.status(400).json({ message: 'Cette sauvegarde initiale est une reference et ne contient pas de snapshot binaire restaurable.' });
  }
  const safetyBackup = createSnapshotObject(`Securite pre-restauration (${entry.label})`, 'SAFETY_PRE_RESTORE');
  backups.unshift(safetyBackup);
  const parsed = JSON.parse(entry.snapshot);
  if (parsed.company) Object.assign(company, parsed.company);
  if (Array.isArray(parsed.categories)) categories.splice(0, categories.length, ...parsed.categories);
  if (Array.isArray(parsed.products)) products.splice(0, products.length, ...parsed.products);
  if (Array.isArray(parsed.customers)) customers.splice(0, customers.length, ...parsed.customers);
  if (Array.isArray(parsed.suppliers)) suppliers.splice(0, suppliers.length, ...parsed.suppliers);
  if (Array.isArray(parsed.invoices)) invoices.splice(0, invoices.length, ...parsed.invoices);
  if (Array.isArray(parsed.locations)) locations.splice(0, locations.length, ...parsed.locations);
  if (Array.isArray(parsed.stockMovements)) stockMovements.splice(0, stockMovements.length, ...parsed.stockMovements);
  if (Array.isArray(parsed.inventorySessions)) inventorySessions.splice(0, inventorySessions.length, ...parsed.inventorySessions);

  const now = new Date().toISOString();
  dataExchangeHistory.unshift({
    id: `dx-${Date.now()}`,
    type: 'RESTORE',
    source: 'DATABASE',
    entity: 'DATABASE',
    status: 'SUCCESS',
    summary: `Restauration effectuee depuis "${entry.label}" (sauvegarde de securite creee automatiquement)`,
    importedCount: 0,
    skippedCount: 0,
    errorCount: 0,
    performedBy: 'Administrateur',
    createdAt: now,
  });
  const { snapshot: _s, ...safetyMeta } = safetyBackup;
  res.json({ restoredFrom: entry.id, safetyBackup: safetyMeta, restoredAt: now });
});

// ── Data exchange (Sage / File Import / Business Export) ────────────────────
app.get('/api/data-exchange/history', (_req, res) => {
  res.json(dataExchangeHistory);
});

app.post('/api/data-exchange/import', (req, res) => {
  const { entity = 'products', source = 'FILE', fileName = 'import.csv', rows = [], skipDuplicates = true } = req.body || {};
  if (!Array.isArray(rows)) {
    return res.status(400).json({ message: 'Invalid rows payload' });
  }
  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];

  rows.forEach((row, index) => {
    const lineNo = index + 2;
    try {
      if (entity === 'products') {
        const sku = String(row.sku || '').trim();
        const nom = String(row.nom || row.name || '').trim();
        if (!nom) {
          errors.push({ line: lineNo, reason: 'Designation manquante' });
          return;
        }
        const finalSku = sku || `IMP-${Date.now().toString().slice(-4)}-${index + 1}`;
        const dup = products.find((p) => p.sku.toLowerCase() === finalSku.toLowerCase());
        if (dup) {
          if (skipDuplicates) { skippedCount++; return; }
          dup.nom = nom;
          if (row.prixVente != null && row.prixVente !== '') dup.prixVente = Number(row.prixVente) || dup.prixVente;
          if (row.prixAchat != null && row.prixAchat !== '') dup.prixAchat = Number(row.prixAchat) || dup.prixAchat;
          importedCount++;
          return;
        }
        const catName = String(row.categorie || '').trim();
        let cat = categories.find((c) => c.nom.toLowerCase() === catName.toLowerCase());
        if (!cat && catName) {
          cat = { id: `cat-${Date.now()}-${index}`, nom: catName, description: 'Cree via import', icon: 'box', dateCreation: new Date().toISOString(), dateModification: new Date().toISOString() };
          categories.push(cat);
        }
        products.unshift({
          id: `prod-${Date.now()}-${index}`,
          sku: finalSku,
          nom,
          description: String(row.description || '').trim(),
          categorieId: cat?.id || '',
          categorie: cat?.nom || '',
          codeBarres: String(row.codeBarres || '').trim(),
          prixAchat: Number(row.prixAchat) || 0,
          prixVente: Number(row.prixVente) || 0,
          tauxTva: Number(row.tauxTva) || company.vatRate,
          stock: { MAGASIN_PRINCIPAL: Number(row.stock) || 0 },
          unit: 'piece',
          actif: true,
          dateCreation: new Date().toISOString(),
        });
        importedCount++;
      } else if (entity === 'customers') {
        const name = String(row.name || row.nom || '').trim();
        if (!name) { errors.push({ line: lineNo, reason: 'Nom client manquant' }); return; }
        const dup = customers.find((c) => c.name.toLowerCase() === name.toLowerCase());
        if (dup && skipDuplicates) { skippedCount++; return; }
        if (!dup) {
          customers.push({
            id: `cust-${Date.now()}-${index}`,
            name,
            phone: String(row.phone || '').trim(),
            email: String(row.email || '').trim(),
            address: String(row.address || '').trim(),
            active: true,
          });
        }
        importedCount++;
      } else if (entity === 'suppliers') {
        const name = String(row.name || row.nom || '').trim();
        if (!name) { errors.push({ line: lineNo, reason: 'Nom fournisseur manquant' }); return; }
        const dup = suppliers.find((s) => s.name.toLowerCase() === name.toLowerCase());
        if (dup && skipDuplicates) { skippedCount++; return; }
        if (!dup) {
          suppliers.push({
            id: `sup-${Date.now()}-${index}`,
            name,
            phone: String(row.phone || '').trim(),
            email: String(row.email || '').trim(),
            active: true,
          });
        }
        importedCount++;
      }
    } catch {
      errors.push({ line: lineNo, reason: 'Donnee invalide' });
    }
  });

  const record = {
    id: `dx-${Date.now()}`,
    type: source === 'SAGE' ? 'IMPORT_SAGE' : 'IMPORT_FILE',
    source,
    entity: entity.toUpperCase(),
    status: errors.length > 0 && importedCount === 0 ? 'FAILED' : errors.length > 0 ? 'PARTIAL' : 'SUCCESS',
    summary: `${fileName}: ${importedCount} importe(s), ${skippedCount} doublon(s) ignore(s), ${errors.length} erreur(s)`,
    importedCount,
    skippedCount,
    errorCount: errors.length,
    performedBy: 'Administrateur',
    createdAt: new Date().toISOString(),
  };
  dataExchangeHistory.unshift(record);
  res.json({ record, importedCount, skippedCount, errorCount: errors.length, errors });
});

app.get('/api/data-exchange/export/:entity', (req, res) => {
  const entity = String(req.params.entity || 'products').toLowerCase();
  const format = String(req.query.format || 'csv').toLowerCase();
  let rows = [];
  if (entity === 'products') rows = products.map((p) => ({ sku: p.sku, nom: p.nom, categorie: p.categorie, codeBarres: p.codeBarres, prixAchat: p.prixAchat, prixVente: p.prixVente, tauxTva: p.tauxTva, stock: productTotalStock(p) }));
  else if (entity === 'customers') rows = customers;
  else if (entity === 'suppliers') rows = suppliers;
  else if (entity === 'invoices') rows = invoices.map((i) => ({ numeroFacture: i.numeroFacture, type: i.type, statut: i.statut, clientNom: i.clientNom, montantHT: i.montantHT, montantTVA: i.montantTVA, montantTTC: i.montantTTC, montantPaye: i.montantPaye }));
  else return res.status(400).json({ message: 'Unsupported entity' });

  dataExchangeHistory.unshift({
    id: `dx-${Date.now()}`,
    type: 'EXPORT',
    source: 'BUSINESS_EXPORT',
    entity: entity.toUpperCase(),
    status: 'SUCCESS',
    summary: `Export metier ${entity} (${format.toUpperCase()}) — ${rows.length} ligne(s)`,
    importedCount: 0,
    skippedCount: 0,
    errorCount: 0,
    performedBy: 'Administrateur',
    createdAt: new Date().toISOString(),
  });

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="smp-lite-${entity}.json"`);
    return res.send(JSON.stringify(rows, null, 2));
  }
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.join(';'), ...rows.map((r) => headers.map((h) => escape(r[h])).join(';'))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="smp-lite-${entity}.csv"`);
  return res.send('\uFEFF' + csv);
});

app.get('/api/audits', (req, res) => res.json(paginate(auditLogs, req.query.page, req.query.pageSize)));
app.get('/api/crm/dashboard', (_req, res) => res.json({ totalCustomers: customers.length, activeCustomers: customers.length, vipCustomers: 1 }));
app.get('/api/admin/promotions', (req, res) => res.json(paginate(promotions, req.query.page, req.query.pageSize)));
app.get('/api/admin/stock/consistency', (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json(buildStockConsistencyReport());
});
app.get('/api/admin/transfers', (req, res) => res.json(paginate([], req.query.page, req.query.pageSize)));
app.get('/api/admin/procurement/orders', (req, res) => res.json(paginate([], req.query.page, req.query.pageSize)));
app.get('/api/reports/preview', (_req, res) => res.json({ rows: [], summary: buildDashboardData().dashboard.statistics }));

// ── Configurable Enterprise Platform Routes ─────────────────────────────────
app.get('/api/enterprise/config', (req, res) => {
  const user = getReqUser(req);
  res.json(buildEnterpriseConfigPayload(user?.role || 'AGENT'));
});

app.put('/api/enterprise/config/profiles', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'config.manage')) {
    return res.status(403).json({ error: 'Permission config.manage required' });
  }
  const activeKeys = Array.isArray(req.body?.activeProfiles) ? req.body.activeProfiles.map(String) : [];
  const applyRecommended = Boolean(req.body?.applyRecommended);
  for (const pr of enterpriseProfiles) {
    pr.active = activeKeys.includes(pr.key);
  }
  if (applyRecommended) {
    const toEnable = new Set();
    for (const pr of enterpriseProfiles) {
      if (pr.active) {
        for (const mKey of pr.recommendedModules) toEnable.add(mKey);
      }
    }
    // Resolve transitive dependencies
    let changed = true;
    while (changed) {
      changed = false;
      for (const mKey of [...toEnable]) {
        const mod = enterpriseModules.find((m) => m.key === mKey);
        for (const dep of mod?.dependsOn || []) {
          if (!toEnable.has(dep)) {
            toEnable.add(dep);
            changed = true;
          }
        }
      }
    }
    for (const mod of enterpriseModules) {
      if (toEnable.has(mod.key)) mod.enabled = true;
    }
  }
  res.json(buildEnterpriseConfigPayload(user.role));
});

app.patch('/api/enterprise/config/modules/:moduleKey', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'config.manage')) {
    return res.status(403).json({ error: 'Permission config.manage required' });
  }
  const mod = enterpriseModules.find((m) => m.key === req.params.moduleKey);
  if (!mod) return res.status(404).json({ error: 'Module not found' });
  const nextEnabled = Boolean(req.body?.enabled);

  if (!nextEnabled && mod.coreLocked) {
    return res.status(400).json({ error: 'Core module cannot be disabled' });
  }

  if (!nextEnabled) {
    const blockers = enterpriseModules.filter((other) => other.enabled && other.dependsOn.includes(mod.key));
    if (blockers.length) {
      return res.status(409).json({
        error: `Module requis par : ${blockers.map((b) => b.label).join(', ')}`,
        blockingModules: blockers.map((b) => b.key),
      });
    }
    mod.enabled = false;
  } else {
    // Auto-enable prerequisites so state remains valid
    const queue = [...mod.dependsOn];
    while (queue.length) {
      const depKey = queue.shift();
      const dep = enterpriseModules.find((m) => m.key === depKey);
      if (dep && !dep.enabled) {
        dep.enabled = true;
        queue.push(...dep.dependsOn);
      }
    }
    mod.enabled = true;
  }

  res.json(buildEnterpriseConfigPayload(user.role));
});

// ── Universal Product Catalogue Extensions Routes ───────────────────────────
app.get('/api/catalog/brands', (req, res) => {
  const sector = req.query.sector ? String(req.query.sector).toUpperCase() : '';
  const list = brands
    .filter((b) => !sector || sector === 'ALL' || b.sector === sector || b.sector === 'COMMON')
    .map((b) => ({
      ...b,
      productCount: [...productBrandLinks.values()].filter((id) => id === b.id).length,
    }));
  res.json(list);
});

app.post('/api/catalog/brands', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'brands.manage')) {
    return res.status(403).json({ error: 'Permission brands.manage required' });
  }
  const name = String(req.body?.name || '').trim();
  const code = String(req.body?.code || name).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!name || !code) return res.status(400).json({ error: 'Brand name and code are required' });
  if (brands.some((b) => b.code.toUpperCase() === code)) {
    return res.status(409).json({ error: `Brand code ${code} already exists` });
  }
  const created = {
    id: `brand-${crypto.randomBytes(4).toString('hex')}`,
    code,
    name,
    country: String(req.body?.country || 'TN').toUpperCase().slice(0, 4),
    sector: String(req.body?.sector || 'COMMON').toUpperCase(),
    active: true,
  };
  brands.push(created);
  res.status(201).json({ ...created, productCount: 0 });
});

app.get('/api/catalog/attributes', (_req, res) => {
  res.json(attributeDefinitions);
});

app.post('/api/catalog/attributes', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'attributes.manage')) {
    return res.status(403).json({ error: 'Permission attributes.manage required' });
  }
  const label = String(req.body?.label || '').trim();
  const code = String(req.body?.code || label).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  const type = ['TEXT', 'NUMBER', 'SELECT', 'BOOLEAN'].includes(req.body?.type) ? req.body.type : 'TEXT';
  if (!label || !code) return res.status(400).json({ error: 'Attribute label and code are required' });
  if (attributeDefinitions.some((a) => a.code === code)) {
    return res.status(409).json({ error: `Attribute code ${code} already exists` });
  }
  const options = Array.isArray(req.body?.options) ? req.body.options.map((o) => String(o).trim()).filter(Boolean) : [];
  const created = {
    id: `attr-${crypto.randomBytes(4).toString('hex')}`,
    code,
    label,
    type,
    unit: String(req.body?.unit || '').trim(),
    sector: String(req.body?.sector || 'COMMON').toUpperCase(),
    options,
  };
  attributeDefinitions.push(created);
  res.status(201).json(created);
});

app.get('/api/produits/:id/profile', (req, res) => {
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  res.json(formatProduct(p));
});

app.put('/api/produits/:id/brand', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'brands.manage')) {
    return res.status(403).json({ error: 'Permission brands.manage required' });
  }
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  const brandId = req.body?.brandId ? String(req.body.brandId) : '';
  if (brandId && !brands.some((b) => b.id === brandId)) {
    return res.status(400).json({ error: 'Unknown brandId' });
  }
  if (brandId) productBrandLinks.set(p.id, brandId);
  else productBrandLinks.delete(p.id);
  if (Array.isArray(req.body?.sectors)) {
    const validSectors = ['QUINCAILLERIE', 'AUTOMOTIVE', 'INDUSTRIAL', 'CONSTRUCTION'];
    productSectors.set(p.id, req.body.sectors.map((s) => String(s).toUpperCase()).filter((s) => validSectors.includes(s)));
  }
  res.json(formatProduct(p));
});

app.post('/api/produits/:id/references', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'references.manage')) {
    return res.status(403).json({ error: 'Permission references.manage required' });
  }
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  const code = String(req.body?.code || '').trim();
  const type = ['OEM', 'AFTERMARKET', 'EAN', 'INTERNAL', 'SUPPLIER', 'CROSS_REF'].includes(req.body?.type)
    ? req.body.type
    : 'CROSS_REF';
  if (!code) return res.status(400).json({ error: 'Reference code is required' });
  const list = productReferences.get(p.id) || [];
  const entry = {
    id: `ref-${crypto.randomBytes(4).toString('hex')}`,
    type,
    code,
    brandOrSource: String(req.body?.brandOrSource || '').trim(),
    isPrimary: Boolean(req.body?.isPrimary),
    notes: String(req.body?.notes || '').trim(),
  };
  if (entry.isPrimary) list.forEach((r) => { r.isPrimary = false; });
  list.push(entry);
  productReferences.set(p.id, list);
  res.status(201).json(formatProduct(p));
});

app.delete('/api/produits/:id/references/:refId', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'references.manage')) {
    return res.status(403).json({ error: 'Permission references.manage required' });
  }
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  const list = productReferences.get(p.id) || [];
  productReferences.set(p.id, list.filter((r) => r.id !== req.params.refId));
  res.json(formatProduct(p));
});

app.put('/api/produits/:id/attributes', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'attributes.manage')) {
    return res.status(403).json({ error: 'Permission attributes.manage required' });
  }
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  const incoming = req.body?.attributes && typeof req.body.attributes === 'object' ? req.body.attributes : {};
  const cleaned = {};
  for (const [k, v] of Object.entries(incoming)) {
    if (v === null || v === undefined || String(v).trim() === '') continue;
    const def = attributeDefinitions.find((d) => d.code === k);
    cleaned[k] = def?.type === 'NUMBER' ? Number(v) : v;
  }
  productAttributes.set(p.id, cleaned);
  res.json(formatProduct(p));
});

app.post('/api/produits/:id/compatibilities', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'compatibility.manage')) {
    return res.status(403).json({ error: 'Permission compatibility.manage required' });
  }
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  const make = String(req.body?.make || '').trim();
  const model = String(req.body?.model || '').trim();
  if (!make || !model) return res.status(400).json({ error: 'Vehicle make and model are required' });
  const list = productCompatibilities.get(p.id) || [];
  list.push({
    id: `comp-${crypto.randomBytes(4).toString('hex')}`,
    make,
    model,
    engine: String(req.body?.engine || '').trim(),
    yearFrom: req.body?.yearFrom ? Number(req.body.yearFrom) : null,
    yearTo: req.body?.yearTo ? Number(req.body.yearTo) : null,
    notes: String(req.body?.notes || '').trim(),
  });
  productCompatibilities.set(p.id, list);
  res.status(201).json(formatProduct(p));
});

app.delete('/api/produits/:id/compatibilities/:compId', (req, res) => {
  const user = getReqUser(req);
  if (!hasPermission(user, 'compatibility.manage')) {
    return res.status(403).json({ error: 'Permission compatibility.manage required' });
  }
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  const list = productCompatibilities.get(p.id) || [];
  productCompatibilities.set(p.id, list.filter((c) => c.id !== req.params.compId));
  res.json(formatProduct(p));
});

// ── Persistent Product Multi-Image Storage (disk + atomic manifest) ─────────
const PRODUCT_IMAGES_DIR = path.resolve(__dirname, 'data', 'product-images');
const PRODUCT_IMAGES_MANIFEST = path.join(PRODUCT_IMAGES_DIR, 'manifest.json');
const MAX_IMAGE_FILE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGES_PER_PRODUCT = 12;
const MAX_MULTIPART_TOTAL_BYTES = 26 * 1024 * 1024;
const SAFE_STORED_FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;
const ALLOWED_IMAGE_MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

fs.mkdirSync(PRODUCT_IMAGES_DIR, { recursive: true });

function loadProductImagesManifest() {
  try {
    if (!fs.existsSync(PRODUCT_IMAGES_MANIFEST)) return {};
    const parsed = JSON.parse(fs.readFileSync(PRODUCT_IMAGES_MANIFEST, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    console.error('[images] Failed to load manifest, starting empty:', err?.message);
    return {};
  }
}

const productImagesManifest = loadProductImagesManifest();

function saveProductImagesManifest() {
  fs.mkdirSync(PRODUCT_IMAGES_DIR, { recursive: true });
  const tmpPath = `${PRODUCT_IMAGES_MANIFEST}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(productImagesManifest, null, 2), 'utf8');
  fs.renameSync(tmpPath, PRODUCT_IMAGES_MANIFEST);
}

function safeImageFilePath(storedFileName) {
  if (typeof storedFileName !== 'string' || !SAFE_STORED_FILE_RE.test(storedFileName)) {
    return null;
  }
  const resolved = path.resolve(PRODUCT_IMAGES_DIR, storedFileName);
  if (!resolved.startsWith(PRODUCT_IMAGES_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function sanitizeDisplayFileName(raw) {
  const base = path.basename(String(raw || 'image'))
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_')
    .trim();
  return (base || 'image').slice(0, 120);
}

function detectImageFormatFromBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { ext: 'png', contentType: 'image/png' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF'
    && buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  return null;
}

function getOrderedProductImages(productId) {
  const list = Array.isArray(productImagesManifest[productId]) ? productImagesManifest[productId] : [];
  return [...list].sort((a, b) => {
    if (Boolean(a.isPrimary) !== Boolean(b.isPrimary)) return a.isPrimary ? -1 : 1;
    return Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0);
  });
}

function getOrderedProductImageIds(productId) {
  return getOrderedProductImages(productId).map((img) => img.id);
}

function toPublicImageMeta(entry) {
  return {
    id: entry.id,
    produitId: entry.produitId,
    fileName: entry.fileName,
    contentType: entry.contentType,
    sizeBytes: entry.sizeBytes,
    uploadedAt: entry.uploadedAt,
    sortOrder: entry.sortOrder,
    isPrimary: Boolean(entry.isPrimary),
  };
}

function normalizeImageOrdering(productId) {
  const ordered = getOrderedProductImages(productId);
  if (!ordered.length) {
    delete productImagesManifest[productId];
    return [];
  }
  const hasPrimary = ordered.some((i) => i.isPrimary);
  ordered.forEach((img, idx) => {
    img.sortOrder = idx;
    img.isPrimary = hasPrimary ? Boolean(img.isPrimary) && idx === ordered.findIndex((x) => x.isPrimary) : idx === 0;
  });
  // Re-sort in case primary wasn't at index 0
  ordered.sort((a, b) => (a.isPrimary === b.isPrimary ? a.sortOrder - b.sortOrder : a.isPrimary ? -1 : 1));
  ordered.forEach((img, idx) => { img.sortOrder = idx; });
  productImagesManifest[productId] = ordered;
  return ordered;
}

function parseMultipartFiles(req) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '');
    const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
    if (!contentType.toLowerCase().includes('multipart/form-data') || !boundaryMatch) {
      return reject(Object.assign(new Error('Requete multipart/form-data attendue.'), { status: 400, code: 'INVALID_MULTIPART' }));
    }
    const boundary = `--${boundaryMatch[1] || boundaryMatch[2]}`;
    const boundaryBuf = Buffer.from(boundary);
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_MULTIPART_TOTAL_BYTES) {
        aborted = true;
        reject(Object.assign(new Error('Taille totale du téléversement dépassée.'), { status: 413, code: 'IMAGE_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
    req.on('end', () => {
      if (aborted) return;
      const body = Buffer.concat(chunks);
      const files = [];
      let cursor = 0;

      while (true) {
        const start = body.indexOf(boundaryBuf, cursor);
        if (start === -1) break;
        const afterBoundary = start + boundaryBuf.length;
        // Closing boundary "--"
        if (body[afterBoundary] === 0x2d && body[afterBoundary + 1] === 0x2d) break;
        const partStart = body[afterBoundary] === 0x0d && body[afterBoundary + 1] === 0x0a
          ? afterBoundary + 2
          : body[afterBoundary] === 0x0a ? afterBoundary + 1 : afterBoundary;
        const nextBoundary = body.indexOf(boundaryBuf, partStart);
        if (nextBoundary === -1) break;

        let partEnd = nextBoundary;
        if (body[partEnd - 2] === 0x0d && body[partEnd - 1] === 0x0a) partEnd -= 2;
        else if (body[partEnd - 1] === 0x0a) partEnd -= 1;

        const partBuf = body.subarray(partStart, partEnd);
        const headerEndCrLf = partBuf.indexOf(Buffer.from('\r\n\r\n'));
        const headerEndLf = partBuf.indexOf(Buffer.from('\n\n'));
        const headerEnd = headerEndCrLf !== -1 ? headerEndCrLf : headerEndLf;
        const sepLen = headerEndCrLf !== -1 ? 4 : 2;
        if (headerEnd !== -1) {
          const headerText = partBuf.subarray(0, headerEnd).toString('utf8');
          const contentBuf = partBuf.subarray(headerEnd + sepLen);
          const fnMatch = headerText.match(/filename="([^"]+)"/i);
          if (fnMatch && contentBuf.length > 0) {
            const ctMatch = headerText.match(/content-type:\s*([^\r\n;]+)/i);
            files.push({
              originalName: fnMatch[1],
              declaredMime: (ctMatch ? ctMatch[1] : '').trim().toLowerCase(),
              buffer: contentBuf,
            });
          }
        }
        cursor = nextBoundary;
      }
      resolve(files);
    });
  });
}

function validateUploadedImage(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    return { ok: false, status: 400, code: 'EMPTY_IMAGE', message: 'Fichier image vide.' };
  }
  if (file.buffer.length > MAX_IMAGE_FILE_BYTES) {
    return { ok: false, status: 413, code: 'IMAGE_TOO_LARGE', message: 'Taille maximale autorisée : 4 Mo par image.' };
  }
  const detected = detectImageFormatFromBytes(file.buffer);
  if (!detected) {
    return { ok: false, status: 400, code: 'INVALID_IMAGE_FORMAT', message: 'Format non valide. Seuls JPEG, PNG et WebP sont acceptés.' };
  }
  if (file.declaredMime && ALLOWED_IMAGE_MIME_EXT[file.declaredMime] && ALLOWED_IMAGE_MIME_EXT[file.declaredMime] !== detected.ext) {
    return { ok: false, status: 400, code: 'MIME_MISMATCH', message: 'Le type déclaré ne correspond pas au contenu réel du fichier.' };
  }
  if (file.declaredMime && !ALLOWED_IMAGE_MIME_EXT[file.declaredMime]) {
    return { ok: false, status: 400, code: 'INVALID_IMAGE_FORMAT', message: 'Format non autorisé. Utilisez JPEG, PNG ou WebP.' };
  }
  return { ok: true, ...detected };
}

function removeStoredFileQuietly(storedFileName) {
  const filePath = safeImageFilePath(storedFileName);
  if (filePath && fs.existsSync(filePath)) {
    try { fs.unlinkSync(filePath); } catch { /* ignore */ }
  }
}

function streamProductImageFile(res, entry) {
  const filePath = safeImageFilePath(entry.storedFileName);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ code: 'IMAGE_FILE_MISSING', message: 'Fichier image introuvable.' });
  }
  const etag = `"${entry.id}-${entry.sizeBytes}-${entry.uploadedAt}"`;
  res.setHeader('Content-Type', entry.contentType || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.setHeader('ETag', etag);
  if (res.req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return res.sendFile(filePath);
}

app.get('/api/produits/:id/images', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Produit introuvable.' });
  const ordered = normalizeImageOrdering(p.id).map(toPublicImageMeta);
  res.json(ordered);
});

app.post('/api/produits/:id/images', async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Produit introuvable.' });

  let files;
  try {
    files = await parseMultipartFiles(req);
  } catch (err) {
    return res.status(err.status || 400).json({ code: err.code || 'UPLOAD_ERROR', message: err.message });
  }
  if (!files.length) {
    return res.status(400).json({ code: 'NO_FILES', message: 'Aucune image reçue.' });
  }
  const existing = getOrderedProductImages(p.id);
  if (existing.length + files.length > MAX_IMAGES_PER_PRODUCT) {
    return res.status(400).json({ code: 'TOO_MANY_IMAGES', message: `Maximum ${MAX_IMAGES_PER_PRODUCT} images par produit.` });
  }

  // Validate all files BEFORE writing any
  const validated = [];
  for (const file of files) {
    const check = validateUploadedImage(file);
    if (!check.ok) {
      return res.status(check.status).json({ code: check.code, message: check.message });
    }
    validated.push({ file, ...check });
  }

  const created = [];
  const nextList = [...existing];
  const hadPrimary = nextList.some((i) => i.isPrimary);
  for (const item of validated) {
    const id = crypto.randomUUID();
    const storedFileName = `${id}.${item.ext}`;
    const destPath = safeImageFilePath(storedFileName);
    if (!destPath) {
      return res.status(500).json({ code: 'PATH_ERROR', message: 'Chemin de stockage invalide.' });
    }
    fs.writeFileSync(destPath, item.file.buffer);
    const meta = {
      id,
      produitId: p.id,
      fileName: sanitizeDisplayFileName(item.file.originalName),
      storedFileName,
      contentType: item.contentType,
      sizeBytes: item.file.buffer.length,
      uploadedAt: new Date().toISOString(),
      sortOrder: nextList.length,
      isPrimary: !hadPrimary && created.length === 0,
    };
    nextList.push(meta);
    created.push(meta);
  }

  productImagesManifest[p.id] = nextList;
  normalizeImageOrdering(p.id);
  saveProductImagesManifest();
  res.status(201).json(created.map(toPublicImageMeta));
});

app.put('/api/produits/:id/images/order', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Produit introuvable.' });
  const requestedIds = Array.isArray(req.body?.imageIds) ? req.body.imageIds.map(String) : [];
  const existing = getOrderedProductImages(p.id);
  if (!existing.length) return res.json([]);

  const mapById = new Map(existing.map((img) => [img.id, img]));
  const reordered = [];
  for (const id of requestedIds) {
    if (mapById.has(id)) {
      reordered.push(mapById.get(id));
      mapById.delete(id);
    }
  }
  for (const leftover of mapById.values()) {
    reordered.push(leftover);
  }
  reordered.forEach((img, idx) => {
    img.sortOrder = idx;
    img.isPrimary = idx === 0;
  });
  productImagesManifest[p.id] = reordered;
  saveProductImagesManifest();
  res.json(reordered.map(toPublicImageMeta));
});

app.put('/api/produits/:id/images/:imageId/primary', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Produit introuvable.' });
  const list = getOrderedProductImages(p.id);
  const target = list.find((img) => img.id === req.params.imageId);
  if (!target) return res.status(404).json({ message: 'Image introuvable.' });

  const others = list.filter((img) => img.id !== target.id);
  const reordered = [target, ...others];
  reordered.forEach((img, idx) => {
    img.sortOrder = idx;
    img.isPrimary = idx === 0;
  });
  productImagesManifest[p.id] = reordered;
  saveProductImagesManifest();
  res.json(reordered.map(toPublicImageMeta));
});

app.put('/api/produits/:id/images/:imageId/replace', async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Produit introuvable.' });
  const list = getOrderedProductImages(p.id);
  const target = list.find((img) => img.id === req.params.imageId);
  if (!target) return res.status(404).json({ message: 'Image introuvable.' });

  let files;
  try {
    files = await parseMultipartFiles(req);
  } catch (err) {
    return res.status(err.status || 400).json({ code: err.code || 'UPLOAD_ERROR', message: err.message });
  }
  if (!files.length) {
    return res.status(400).json({ code: 'NO_FILES', message: 'Aucune image de remplacement reçue.' });
  }
  const check = validateUploadedImage(files[0]);
  if (!check.ok) {
    return res.status(check.status).json({ code: check.code, message: check.message });
  }

  const newStoredFileName = `${crypto.randomUUID()}.${check.ext}`;
  const destPath = safeImageFilePath(newStoredFileName);
  if (!destPath) return res.status(500).json({ code: 'PATH_ERROR', message: 'Chemin invalide.' });
  const oldStored = target.storedFileName;
  fs.writeFileSync(destPath, files[0].buffer);

  target.storedFileName = newStoredFileName;
  target.fileName = sanitizeDisplayFileName(files[0].originalName);
  target.contentType = check.contentType;
  target.sizeBytes = files[0].buffer.length;
  target.uploadedAt = new Date().toISOString();

  productImagesManifest[p.id] = list;
  saveProductImagesManifest();
  removeStoredFileQuietly(oldStored);
  res.json(toPublicImageMeta(target));
});

app.get('/api/produits/:id/images/:imageId/thumbnail', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const entry = getOrderedProductImages(req.params.id).find((img) => img.id === req.params.imageId);
  if (!entry) return res.status(404).json({ code: 'NOT_FOUND', message: 'Image introuvable.' });
  return streamProductImageFile(res, entry);
});

app.get('/api/produits/:id/images/:imageId', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const entry = getOrderedProductImages(req.params.id).find((img) => img.id === req.params.imageId);
  if (!entry) return res.status(404).json({ code: 'NOT_FOUND', message: 'Image introuvable.' });
  if (req.query.meta === '1') {
    return res.json(toPublicImageMeta(entry));
  }
  return streamProductImageFile(res, entry);
});

app.delete('/api/produits/:id/images/:imageId', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ message: 'Produit introuvable.' });
  const list = getOrderedProductImages(p.id);
  const target = list.find((img) => img.id === req.params.imageId);
  if (!target) return res.status(404).json({ message: 'Image introuvable.' });

  const remaining = list.filter((img) => img.id !== target.id);
  productImagesManifest[p.id] = remaining;
  normalizeImageOrdering(p.id);
  saveProductImagesManifest();
  removeStoredFileQuietly(target.storedFileName);
  res.status(204).end();
});

// Catch-all for unmigrated API routes
app.all('/api/*', (req, res) => {
  res.status(501).json({ error: 'Not yet migrated', path: req.path });
});

// ── Static frontend & SPA fallback ──────────────────────────────────────────
if (fs.existsSync(STATIC_DIR)) {
  app.use(express.static(STATIC_DIR));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(STATIC_DIR, 'index.html'));
  });
} else {
  app.get('*', (_req, res) => {
    res.status(503).send('Frontend build not found. Run npm run build first.');
  });
}

app.listen(PORT, HOST, () => {
  console.log(`Stock Manager Processor Lite web server running on http://${HOST}:${PORT}`);
});
