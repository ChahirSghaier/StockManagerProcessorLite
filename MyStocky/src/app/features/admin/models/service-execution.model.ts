export enum ServiceExecutionStatus {
  PLANNED = 'PLANNED',
  IN_PROGRESS = 'IN_PROGRESS',
  DONE = 'DONE',
  CANCELLED = 'CANCELLED',
}

export interface ServiceExecutionResponse {
  id: string;
  invoiceId?: string;
  serviceCode: string;
  serviceLabel: string;
  lineIndex?: number;
  status: ServiceExecutionStatus;
  startDate?: string;
  completedDate?: string;
  cancelledDate?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateServiceExecutionRequest {
  invoiceId?: string;
  serviceCode: string;
  serviceLabel: string;
  lineIndex?: number;
}
