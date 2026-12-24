export type EntityType = 'PRICING' | 'STOCK' | 'INVOICE';
export type ConfidenceLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type ImpactLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ExplanationItem {
  domain: string;
  message: string;
  source: string;
  impact: ImpactLevel;
}

export interface ExplainResponse {
  entityType: string;
  entityId: string;
  summary: string;
  confidence: ConfidenceLevel;
  reasons: ExplanationItem[];
  relatedEvents: string[];
}
