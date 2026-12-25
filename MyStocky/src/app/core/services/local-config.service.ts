import { Injectable, computed, signal } from '@angular/core';
import { LocalAppConfig, LocalServerConfig, SmpModuleKey } from '../models/smp.types';
import { defaultModulesForPack } from '../config/module-catalog';
import { currencyForCountry } from '../config/geo-currency.registry';

const CONFIG_KEY = 'smp.local.config.v1';

@Injectable({ providedIn: 'root' })
export class LocalConfigService {
  private readonly configSignal = signal<LocalAppConfig | null>(this.readConfig());
  private readonly backendPort = signal<number>(this.resolvePort());

  readonly config = this.configSignal.asReadonly();
  readonly hasConfig = computed(() => this.configSignal() !== null);
  readonly apiBaseUrl = computed(() => {
    const isElectron = typeof window !== 'undefined' && !!(window as any).electronAPI;
    const cfg = this.configSignal();
    if (!isElectron) {
      return '/api';
    }
    if (cfg?.server) {
      const protocol = cfg.server.secure ? 'https' : 'http';
      return `${protocol}://${cfg.server.host}:${cfg.server.port}/api`;
    }
    return `http://127.0.0.1:${this.backendPort()}/api`;
  });

  markSetupCompleted(opts?: { country?: string; currency?: string; language?: string; vatRate?: number }): void {
    const isElectron = typeof window !== 'undefined' && !!(window as any).electronAPI;
    const country = opts?.country ?? 'TN';
    const currency = opts?.currency ?? currencyForCountry(country);
    const config: LocalAppConfig = {
      server: isElectron
        ? { host: '127.0.0.1', port: this.backendPort(), secure: false }
        : { host: 'relative', port: 0, secure: false },
      pack: '',
      enabledModules: defaultModulesForPack(),
      configuredAt: new Date().toISOString(),
      country,
      currency,
      language: opts?.language ?? 'fr',
      vatRate: opts?.vatRate ?? 19,
    };
    this.saveConfig(config);
  }

  isModuleEnabled(_moduleKey: SmpModuleKey): boolean {
    return true;
  }

  saveConfig(config: LocalAppConfig): void {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    this.configSignal.set(config);
  }

  updatePartial(patch: { country?: string; currency?: string; language?: string; vatRate?: number }): void {
    const current = this.configSignal();
    if (!current) return;
    const updated = { ...current, ...patch };
    this.saveConfig(updated);
  }

  clear(): void {
    localStorage.removeItem(CONFIG_KEY);
    this.configSignal.set(null);
  }

  private resolvePort(): number {
    const api = (window as any).electronAPI;
    if (api?.getBackendPort) {
      const port = api.getBackendPort();
      if (typeof port === 'number' && port > 0) return port;
    }
    return 8080;
  }

  private readConfig(): LocalAppConfig | null {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as LocalAppConfig;
    } catch {
      localStorage.removeItem(CONFIG_KEY);
      return null;
    }
  }
}
