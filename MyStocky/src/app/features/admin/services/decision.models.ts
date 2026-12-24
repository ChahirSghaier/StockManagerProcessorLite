export type SignalType = 'ALERT' | 'RECOMMENDATION' | 'INSIGHT';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type EntityType = 'PRICING' | 'STOCK' | 'INVOICE' | 'CUSTOMER';

export interface DecisionTrace {
  key: string;
  value: unknown;
  source: string;
}

export interface DecisionSignal {
  label: string;
  type: SignalType;
  priority: number;
  riskLevel: RiskLevel;
  message: string;
  entityId: string;
  ruleName: string;
  traces: DecisionTrace[];
}

export interface DecisionResponse {
  entityType: string;
  entityId: string;
  signals: DecisionSignal[];
  signalCount: number;
  hasAlerts: boolean;
  hasRecommendations: boolean;
}

export interface DecisionTimelineChange {
  label: string;
  changeType: string;
  previousRisk: RiskLevel | null;
  currentRisk: RiskLevel | null;
  message: string;
  ruleName: string;
  isNew: boolean;
}

export interface DecisionTimelineResponse {
  entityType: string;
  entityId: string;
  fromDate: string;
  toDate: string;
  changes: DecisionTimelineChange[];
  appearedCount: number;
  disappearedCount: number;
  escalatedCount: number;
  deEscalatedCount: number;
  unchangedCount: number;
}
