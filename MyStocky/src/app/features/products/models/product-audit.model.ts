import { StockMovementType } from '../../stock/models/stock.model';

export interface ProductAuditEvent {
  id: string;
  type: 'STOCK_MOVEMENT' | 'INVOICE' | 'PRICE_CHANGE';
  movementType?: StockMovementType;
  quantity?: number;
  unit?: string;
  source?: string;
  destination?: string;
  referenceId?: string;
  referenceNumber?: string;
  referenceType?: string;
  amount?: number;
  vatRate?: number;
  userId?: string;
  performedBy?: string;
  notes?: string;
  createdAt: string;
}

export interface ProductAuditSummary {
  totalIn: number;
  totalOut: number;
  netStock: number;
  linkedInvoices: number;
  movementCount: number;
  locations: string[];
  firstMovementDate: string | null;
  lastMovementDate: string | null;
}

export interface ProductAuditFilter {
  types?: StockMovementType[];
  dateFrom?: string;
  dateTo?: string;
  location?: string;
  onlyInvoiced?: boolean;
}
