export type InvoiceType = 'VENTE' | 'ACHAT';
export type InvoicePaymentMode = 'ESPECES' | 'CHEQUE' | 'VIREMENT' | 'CARTE_BANCAIRE' | 'TICKET_RESTAURANT' | 'TRAITE' | 'MOBILE_MONEY' | 'AUTRE';
export type PaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED' | 'UNKNOWN';
export type OcrReviewStatus = 'NOT_STARTED' | 'REVIEW_REQUIRED' | 'VALIDATED';
export type InvoiceUnit = 'PIECE' | 'PAQUET' | 'CARTON' | 'PALETTE' | 'KILOGRAMME' | 'GRAMME' | 'LITRE' | 'MILLILITRE' | string;

export interface InvoiceLineStockLocation {
  code: string;
  label: string;
  quantity: number;
  unit: InvoiceUnit;
}

import { ProductContext } from '../../products/models/product.model';
import { MoneyAmount } from '../../../core/models/money.model';
import { ServiceType } from './service-definition.model';

export interface InvoiceLineDraft {
  lineId?: number | null;
  clientLineId?: string;
  productId?: string;
  isService?: boolean;
  serviceType?: ServiceType;
  designation: string;
  unit: InvoiceUnit;
  quantity: number;
  unitPrice: number | null;
  /** Authoritative exact TTC amount for Money v2 lines; mutually exclusive with legacy unitPrice. */
  unitPriceAmount?: MoneyAmount;
  locationCode?: string;
  locationSearch?: string;
  locationLabel?: string;
  conditioningSummary?: string[];
  stockByUnit?: Record<string, InvoiceLineStockLocation[]>;
  stockTotalForUnit?: number;
  stockLoading?: boolean;
  stockError?: string;
  availableUnits?: string[];
  stockAvailabilitySummary?: string;
  baseUnit?: string;
  baseStockAtLocation?: number;
  baseStockConversionUnavailable?: boolean;
  factorToBaseByUnit?: Record<string, number>;
  salePricesByUnit?: Record<string, number>;
  salePriceAmountsByUnit?: Record<string, MoneyAmount>;
  /** Pricing metadata retained so changing the line unit resolves the matching product tariff. */
  baseSalePriceAmount?: MoneyAmount | null;
  baseSalePriceLegacy?: number | null;
  pricingSchemaVersion?: 1 | 2;
  unitPricingSchemaVersion?: number;
  currencyCode?: string;
  purchasePricesByUnit?: Record<string, number>;
  salesAllowedUnits?: string[];
  unitLabelsByCode?: Record<string, string>;
  unitPriceUnavailable?: boolean;
  productContext?: ProductContext;
}

export interface InvoiceSummary {
  id: string;
  numeroFacture?: string;
  typeFacture: InvoiceType;
  dateFacture?: string;
  clientOrSupplier?: string;
  totalTtc?: number;
  remiseGlobale?: number;
  netAEncaisser?: number;
  montantPaye?: number;
  resteAPayer?: number;
  paymentStatus?: PaymentStatus | string;
  rawStatus?: string;
  lignesCount?: number;
  retoursActifsCount?: number;
  retoursTotalTtc?: number;
  stockImpacting?: boolean;
  hasDocument?: boolean;
  tvaApplicable?: boolean;
  sessionId?: string | null;
  agentId?: string | null;
  agentName?: string | null;
  origin?: 'SESSION' | 'OUT_OF_SESSION' | string;
  legacyUnassigned?: boolean;
}

export interface InvoiceListSummary {
  totalCount: number;
  totalTtc: number;
  totalNet: number;
  totalPaid: number;
  remainingAmount: number;
  pendingPayments: number;
  stockInvoices: number;
  activeReturns: number;
  returnedAmount: number;
  sessionCount: number;
  outOfSessionCount: number;
  legacyUnassignedCount: number;
}

export interface InvoiceParty {
  nom?: string;
  email?: string;
  telephone?: string;
  adresse?: string;
  matriculeFiscal?: string;
  customerId?: number;
}

export interface InvoiceLineRequest {
  lineId?: number | null;
  produitId?: string;
  nomProduit: string;
  horsStock?: boolean;
  quantite: number;
  unite: string;
  localisation?: string;
  prixUnitaire: number | string;
  sousTotal?: number | string;
  prixTtcSaisi?: boolean;
}

export type InvoiceTransactionState = 'idle' | 'creating' | 'paying' | 'pending' | 'paid' | 'partial' | 'failed';

export interface InvoiceCreateRequest {
  typeFacture: InvoiceType;
  numeroFacture: string;
  dateEmission: string;
  vendeur?: InvoiceParty;
  acheteur?: InvoiceParty;
  fournisseurId?: string | null;
  fournisseur?: string | null;
  lignes?: InvoiceLineRequest[];
  montantHT?: number;
  tva?: number;
  montantTTC?: number;
  creationEnAttente?: boolean;
  currencyCode?: string;
}

export interface InvoicePaymentRequest {
  modePaiement: InvoicePaymentMode;
  montant: number | string;
  reference?: string;
  dateEcheance?: string;
}

export interface InvoiceLine {
  lineId?: number | null;
  produitId?: string;
  nomProduit?: string;
  designation?: string;
  quantite?: number;
  unite?: InvoiceUnit;
  quantiteBase?: number;
  uniteBase?: string;
  conversionLabel?: string;
  localisation?: string;
  prixUnitaire?: number;
  sousTotal?: number;
  tvaApplicable?: boolean;
  tauxTva?: number;
  prixTtcSaisi?: boolean;
  coutUnitaireHT?: number;
  coutTotalHT?: number;
  profitHT?: number;
  margePct?: number;
  prixUnitHT?: number;
  grossHT?: number;
  netHT?: number;
  vatAmount?: number;
  totalTTC?: number;
  taxCode?: string;
  taxName?: string;
  taxRate?: number;
  taxTreatment?: 'TAXABLE' | 'EXEMPT' | 'ZERO_RATED' | 'NOT_APPLICABLE' | null;
  taxIncludedInPrice?: boolean;
}

export interface InvoiceTaxSummaryItem {
  taxCode: string;
  taxName: string;
  taxRate: number;
  taxableBase: number;
  taxAmount: number;
  lineCount: number;
  taxTreatment?: 'TAXABLE' | 'EXEMPT' | 'ZERO_RATED' | 'NOT_APPLICABLE' | null;
}

export interface InvoicePaymentResponse {
  id?: string;
  modePaiement?: string;
  montant?: number;
  montantRecu?: number;
  montantRendu?: number;
  statut?: string;
  datePaiement?: string;
  dateEcheance?: string;
  reference?: string;
  cumulPaye?: number;
  resteApresPaiement?: number;
  userId?: string;
}

export interface InvoiceReturnResponse {
  id?: string;
  ligneIndex?: number;
  stockMovementApplied?: boolean;
  produitId?: string;
  nomProduit?: string;
  unite?: InvoiceUnit;
  quantite?: number;
  localisation?: string;
  prixUnitaire?: number;
  montantHtRetour?: number;
  montantTvaRetour?: number;
  montantTtcRetour?: number;
  tvaApplicable?: boolean;
  tauxTva?: number;
  prixTtcSaisi?: boolean;
  avoirNumero?: string;
  montantAvoir?: number;
  motif?: string;
  userId?: string;
  dateRetour?: string;
  actif?: boolean;
  annuleParUserId?: string;
  motifAnnulation?: string;
  dateAnnulation?: string;
}

export interface InvoiceReturnRequest {
  produitId: string;
  unite: string;
  quantite: number;
  ligneIndex?: number;
  localisation?: string;
  motif?: string;
}

export interface InvoiceDetailResponse {
  id: string;
  type?: InvoiceType | string;
  nature?: string;
  stockImpacting?: boolean;
  horsStock?: boolean;
  numeroFacture?: string;
  vendeur?: InvoiceParty;
  acheteur?: InvoiceParty;
  fournisseurId?: string | null;
  fournisseur?: string | null;
  dateEmission?: string;
  agentId?: string;
  agentName?: string;
  sessionId?: string | null;
  origin?: 'SESSION' | 'OUT_OF_SESSION' | string;
  legacyUnassigned?: boolean;
  lignes?: InvoiceLine[];
  montantHT?: number;
  tva?: number;
  montantTTC?: number;
  remiseGlobale?: number;
  netAEncaisser?: number;
  tvaApplicable?: boolean;
  tauxTva?: number;
  taxSummary?: InvoiceTaxSummaryItem[];
  totalCostHT?: number;
  profitHT?: number;
  margePct?: number;
  finalTotalsManagedByBackend?: boolean;
  statut?: string;
  paymentStatus?: string;
  paidByUserId?: string;
  modePaiement?: string;
  montantPaye?: number;
  resteAPayer?: number;
  datePaiement?: string;
  historiquePaiements?: InvoicePaymentResponse[];
  historiqueRetours?: InvoiceReturnResponse[];
  annuleeParUserId?: string;
  dateAnnulation?: string;
  motifAnnulation?: string;
  documentNom?: string;
  typeDocument?: string;
  hasDocument?: boolean;
  ocrData?: Record<string, unknown>;
  eInvoiceSignatureData?: unknown;
  dateCreation?: string;
  dateModification?: string;
  currencyCode?: string;
}

export interface InvoiceWorkflowStep {
  index: number;
  label: string;
  description: string;
  state: 'active' | 'ready' | 'locked';
}

export interface InvoiceLineAddRequest {
  produitId: string;
  nomProduit: string;
  quantite: number;
  unite: string;
  localisation?: string;
  prixUnitaire: number;
}

export interface InvoiceBatchPaymentRequest {
  paiements: InvoicePaymentRequest[];
}

export interface InvoiceExportRequest {
  format?: 'pdf' | 'excel' | 'csv';
  dateFrom?: string;
  dateTo?: string;
  statut?: string;
}
