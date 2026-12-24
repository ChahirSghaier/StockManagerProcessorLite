export interface ServiceConfig {
  id?: string;
  code?: string;
  label?: string;
  serviceType: string;
  isActive: boolean;
  isBillable: boolean;
  taxApplicable: boolean;
  mandatory: boolean;
  defaultUnitPrice?: number;
  unit?: string;
  sortOrder?: number;
  estimatedDurationMinutes?: number;
  defaultCost?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ServiceDefinitionResponse {
  id?: string;
  code?: string;
  label?: string;
  defaultUnitPrice?: number;
  unit?: string;
  taxable?: boolean;
  active?: boolean;
  billable?: boolean;
  mandatory?: boolean;
  sortOrder?: number;
  estimatedDurationMinutes?: number;
  defaultCost?: number;
  createdAt?: string;
  updatedAt?: string;
}

