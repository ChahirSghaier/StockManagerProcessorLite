export interface DigitalStampConfig {
  enabled: boolean;
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  taxId: string;
  siret: string;
  vatNumber: string;
  bankName: string;
  bankIban: string;
  bankBic: string;
  logoUrl?: string;
  signatureUrl?: string;
  stampPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  stampSize: 'small' | 'medium' | 'large';
  stampOpacity: number;
  includeQrCode: boolean;
  includeBarcode: boolean;
  customText?: string;
  footerText?: string;
}

export const DEFAULT_DIGITAL_STAMP_CONFIG: DigitalStampConfig = {
  enabled: true,
  companyName: '',
  companyAddress: '',
  companyPhone: '',
  companyEmail: '',
  taxId: '',
  siret: '',
  vatNumber: '',
  bankName: '',
  bankIban: '',
  bankBic: '',
  stampPosition: 'bottom-right',
  stampSize: 'medium',
  stampOpacity: 0.8,
  includeQrCode: true,
  includeBarcode: false,
};
