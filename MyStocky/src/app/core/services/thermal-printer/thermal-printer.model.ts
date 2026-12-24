export enum ThermalPrinterModel {
  Generic = 'generic',
  Epson = 'epson',
  Star = 'star',
  Custom = 'custom',
}

export enum ThermalEncoding {
  CP437 = 'cp437',
  CP850 = 'cp850',
  CP1252 = 'cp1252',
  UTF8 = 'utf8',
}

export enum ThermalFont {
  FontA = 'fontA',
  FontB = 'fontB',
}

export interface ThermalPrinterConfig {
  host: string;
  port: number;
  paperWidthMm: number;
  timeout: number;
  model: ThermalPrinterModel;
  encoding: ThermalEncoding;
  defaultFont: ThermalFont;
  enableQrCode: boolean;
  enableBarcode: boolean;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
  storeLogoUrl?: string;
  copies: number;
}

export interface ThermalPrintResult {
  message: string;
  success: boolean;
  error?: string;
}

export interface DiscoveredPrinter {
  host: string;
  port: number;
  name: string;
  model?: string;
  discoveredAt: Date;
  isOnline: boolean;
}

export const DEFAULT_THERMAL_PRINTER_CONFIG: ThermalPrinterConfig = {
  host: '',
  port: 9100,
  paperWidthMm: 80,
  timeout: 5000,
  model: ThermalPrinterModel.Generic,
  encoding: ThermalEncoding.CP1252,
  defaultFont: ThermalFont.FontA,
  enableQrCode: true,
  enableBarcode: true,
  copies: 1,
};

export function getColumns(paperWidthMm: number): number {
  return paperWidthMm <= 58 ? 32 : 48;
}
