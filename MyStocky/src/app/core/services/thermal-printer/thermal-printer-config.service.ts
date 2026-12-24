import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { ThermalPrinterConfig, DEFAULT_THERMAL_PRINTER_CONFIG, DiscoveredPrinter } from './thermal-printer.model';

const CONFIG_KEY = 'smp.printer.config.v1';
const SAVED_PRINTERS_KEY = 'thermal_printer_saved';

@Injectable({
  providedIn: 'root',
})
export class ThermalPrinterConfigService {
  private configSubject = new BehaviorSubject<ThermalPrinterConfig>(DEFAULT_THERMAL_PRINTER_CONFIG);
  private savedPrintersSubject = new BehaviorSubject<DiscoveredPrinter[]>([]);

  config$: Observable<ThermalPrinterConfig> = this.configSubject.asObservable();
  savedPrinters$: Observable<DiscoveredPrinter[]> = this.savedPrintersSubject.asObservable();

  constructor() {
    this.loadConfig();
    this.loadSavedPrinters();
  }

  getConfig(): ThermalPrinterConfig {
    return this.configSubject.value;
  }

  updateConfig(config: Partial<ThermalPrinterConfig>): void {
    const current = this.configSubject.value;
    const updated = { ...current, ...config };
    this.configSubject.next(updated);
    this.saveConfigToStorage(updated);
  }

  setConfig(config: ThermalPrinterConfig): void {
    this.configSubject.next(config);
    this.saveConfigToStorage(config);
  }

  resetConfig(): void {
    this.configSubject.next(DEFAULT_THERMAL_PRINTER_CONFIG);
    localStorage.removeItem(CONFIG_KEY);
  }

  private loadConfig(): void {
    try {
      const configJson = localStorage.getItem(CONFIG_KEY);
      if (configJson) {
        const config = JSON.parse(configJson) as ThermalPrinterConfig;
        this.configSubject.next(config);
      }
    } catch (e) {
      // console.error('Failed to load thermal printer config:', e);
    }
  }

  private saveConfigToStorage(config: ThermalPrinterConfig): void {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch (e) {
      // console.error('Failed to save thermal printer config:', e);
    }
  }

  getSavedPrinters(): DiscoveredPrinter[] {
    return this.savedPrintersSubject.value;
  }

  savePrinter(printer: DiscoveredPrinter): void {
    const printers = [...this.savedPrintersSubject.value];
    
    // Remove existing printer with same host/port
    const index = printers.findIndex(p => p.host === printer.host && p.port === printer.port);
    if (index >= 0) {
      printers[index] = printer;
    } else {
      printers.push(printer);
    }
    
    // Limit to 10 saved printers
    if (printers.length > 10) {
      printers.splice(0, printers.length - 10);
    }
    
    this.savedPrintersSubject.next(printers);
    this.savePrintersToStorage(printers);
  }

  removePrinter(host: string, port: number): void {
    const printers = this.savedPrintersSubject.value.filter(
      p => !(p.host === host && p.port === port)
    );
    this.savedPrintersSubject.next(printers);
    this.savePrintersToStorage(printers);
  }

  private loadSavedPrinters(): void {
    try {
      const printersJson = localStorage.getItem(SAVED_PRINTERS_KEY);
      if (printersJson) {
        const printers = JSON.parse(printersJson) as DiscoveredPrinter[];
        this.savedPrintersSubject.next(printers);
      }
    } catch (e) {
      // console.error('Failed to load saved printers:', e);
    }
  }

  private savePrintersToStorage(printers: DiscoveredPrinter[]): void {
    try {
      localStorage.setItem(SAVED_PRINTERS_KEY, JSON.stringify(printers));
    } catch (e) {
      // console.error('Failed to save printers:', e);
    }
  }

  async testPrinterConnection(host: string, port: number): Promise<boolean> {
    const testKey = `printer_test_${host}_${port}`;
    const lastTest = localStorage.getItem(testKey);
    
    if (lastTest) {
      const lastTestTime = parseInt(lastTest, 10);
      const now = Date.now();
      const diff = now - lastTestTime;
      // Don't test if tested within last hour
      if (diff < 3600000) {
        return true;
      }
    }
    
    // Perform connection test
    try {
      const result = await this.performConnectionTest(host, port);
      localStorage.setItem(testKey, Date.now().toString());
      return result;
    } catch (e) {
      return false;
    }
  }

  private async performConnectionTest(host: string, port: number): Promise<boolean> {
    // This would be implemented with actual HTTP request to backend
    // For now, return true as placeholder
    return true;
  }
}
