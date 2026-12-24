export type ServiceType = string;

export interface ServiceDefinition {
  type: string;
  labelKey: string;
  icon: string;
  unit: string;
  defaultUnitPrice: number;
  defaultDesignation: string;
}

export const SERVICE_ICONS: Record<string, string> = {
  MAINTENANCE: 'assets/services/maintenance.svg',
  LIVRAISON: 'assets/services/livraison.svg',
  INSTALLATION: 'assets/services/installation.svg',
  SERVICE: 'assets/services/badge_svc.svg',
};

export const SERVICE_LABEL_KEYS: Record<string, string> = {
  MAINTENANCE: 'invoices.service.MAINTENANCE',
  LIVRAISON: 'invoices.service.LIVRAISON',
  INSTALLATION: 'invoices.service.INSTALLATION',
  SERVICE: 'invoices.service.SERVICE',
};
