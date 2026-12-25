export interface Customer {
  id?: number;
  code: string;
  fullName: string;
  phone?: string;
  email?: string;
  segment?: string;
  loyaltyLevel?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TopProduct {
  productName: string;
  count: number;
  totalAmount: number;
}

export interface ComputedSegment {
  label: 'NEW' | 'ACTIVE' | 'LOYAL' | 'VIP' | 'DORMANT' | 'LOST' | 'UNKNOWN';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  summary: string;
  totalInvoices: number;
  purchaseFrequencyPerMonth: number;
  averageBasket: number;
  daysSinceFirstPurchase: number;
  daysSinceLastPurchase: number;
}

export interface CustomerSegmentResponse {
  customerId: number;
  segment: string;
  computedLabel?: string;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  summary?: string;
}

export interface CustomerListSummary {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  segmentedCustomers: number;
  active30d?: number;
  withBalance?: number;
}

export interface CustomerInsights {
  customerId: number;
  customerName: string;
  segment: string | null;
  loyaltyLevel: string | null;
  totalInvoices: number;
  totalRevenue: number;
  collectedAmount?: number;
  returnedAmount?: number;
  returnsCount?: number;
  remainingBalance?: number;
  averageBasket: number;
  firstPurchaseDate: string | null;
  lastPurchaseDate: string | null;
  purchaseFrequencyPerMonth: number;
  topProducts: TopProduct[];
  computedSegment?: ComputedSegment | null;
  currencyCode?: string;
}
