export type SmpRole = 'ADMIN' | 'AGENT';

export type SmpModuleKey =
  | 'stock'
  | 'invoices'
  | 'agent'
  | 'flutterPos'
  | 'advancedCashSession'
  | 'posManagement';

export interface SmpModuleDefinition {
  key: SmpModuleKey;
  label: string;
  description: string;
}

export interface SmpRoleDefinition {
  key: SmpRole;
  label: string;
  description: string;
}

export interface LocalServerConfig {
  host: string;
  port: number;
  secure: boolean;
}

export interface LocalAppConfig {
  server: LocalServerConfig;
  pack: string;
  enabledModules: SmpModuleKey[];
  configuredAt: string;
  country?: string;
  currency?: string;
  language?: string;
  vatRate?: number;
}

export interface SetupStatusResponse {
  state: string;
  setupRequired: boolean;
  adminExists: boolean;
  companySetupExists: boolean;
  completed?: boolean;
  step?: string;
  country?: string;
  fiscalCountry?: string;
  currency?: string;
  defaultTaxRate?: number;
}

export interface CompanySetupResponse {
  companyName: string;
  storeName?: string;
  address?: string;
  phone?: string;
  email?: string;
  vatRate?: number;
  currency?: string;
  currencyDecimals?: number;
  country?: string;
  language?: string;
}

export interface AdminCompanyRequest {
  companyName: string;
  storeName?: string;
  address?: string;
  phone?: string;
  email?: string;
  country?: string;
  currency?: string;
  language?: string;
  vatRate?: number;
}

export interface SetupCompanyRequest {
  companyName: string;
  storeName?: string;
  address?: string;
  phone?: string;
  country?: string;
  currency?: string;
  language?: string;
  vatRate?: number;
}

export interface SetupAdminRequest {
  username: string;
  password: string;
  fullName?: string;
  email?: string;
  preferredLanguage?: string;
  gender?: string;
}

export interface SetupLocationRequest {
  locationType: string;
  customLabel?: string;
  /** Label d'affichage du MAGASIN (défaut : nom de l'entreprise). */
  storeName?: string;
  /** Labels des rayons à créer sous MAGASIN — la hiérarchie est décidée par le backend. */
  aisles?: string[];
}

export interface SetupBusinessRequest {
  currency: string;
  defaultTaxRate?: number;
  invoiceNumberingSeed?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface CurrentUser {
  id: string;
  fullName: string;
  role: SmpRole;
  preferredLanguage?: string;
  gender?: string;
}

export interface LoginResponse {
  token: string;
  user: CurrentUser;
}

export interface TokenValidationResponse {
  valid: boolean;
  username?: string;
  role?: string;
}

export interface SystemHealthResponse {
  status: 'UP' | 'DEGRADED' | 'DOWN';
  uptimeSeconds: number;
  dbStatus: string;
  memory: {
    heapUsedMb: number;
    heapMaxMb: number;
    heapPercent: number;
    nonHeapUsedMb: number;
  };
  disk: {
    freeGb: number;
    totalGb: number;
    usedPercent: number;
  };
  activeThreads: number;
  warnings: string[];
  jvmVersion: string;
  osInfo: string;
}
