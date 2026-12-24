export interface HealthResponse {
  status: 'OK' | 'WARNING' | 'DEGRADED' | 'CRITICAL';
  system: SystemMetrics;
  invoice: InvoiceHealth;
  decision: DecisionHealth;
}

export interface SystemMetrics {
  uptime: number;
  memory: number;
}

export interface InvoiceHealth {
  totalProcessed: number;
  successRate: number;
  failureRate: number;
  duplicateBlockedCount: number;
}

export interface DecisionHealth {
  evaluations: number;
  alerts: number;
  recommendations: number;
  insights: number;
  avgLatencyMs: number;
}

export interface DecisionMetricBucket {
  evaluations: number;
  signals: number;
  alerts: number;
  recommendations: number;
  insights: number;
  avgLatencyMs: number;
}

export interface DecisionEvaluationSample {
  entityType: string;
  entityId: string;
  evaluatedRules: string[];
  signalCount: number;
  alerts: number;
  recommendations: number;
  insights: number;
  latencyMs: number;
  evaluatedAt: string;
}

export interface DecisionMetricsDetail {
  total: DecisionHealth;
  byEntityType: Record<string, DecisionMetricBucket>;
  byRule: Record<string, DecisionMetricBucket>;
  byRiskLevel: Record<string, number>;
  recentEvaluations: DecisionEvaluationSample[];
}
