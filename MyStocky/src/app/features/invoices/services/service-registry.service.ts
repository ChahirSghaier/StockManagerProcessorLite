import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ServiceDefinition, SERVICE_ICONS, SERVICE_LABEL_KEYS } from '../models/service-definition.model';
import { ServiceConfig } from '../models/service-config.model';
import { ServiceConfigRepository } from '../data/service-config.repository';

export interface ServiceWithConfig extends ServiceDefinition {
  config: ServiceConfig;
}

@Injectable({ providedIn: 'root' })
export class ServiceRegistry {
  private readonly translate = inject(TranslateService);
  private readonly configRepo = inject(ServiceConfigRepository);

  readonly configs = signal<ServiceConfig[]>([]);
  readonly loaded = signal(false);

  load(): void {
    if (this.loaded()) return;
    this.configRepo.list().subscribe((configs) => {
      this.configs.set(configs);
      this.loaded.set(true);
    });
  }

  refresh(): void {
    this.loaded.set(false);
    this.load();
  }

  getAll(): ServiceWithConfig[] {
    const knownTypes = Object.keys(SERVICE_ICONS) as string[];
    const allTypes = new Set<string>([...knownTypes, ...this.configs().map((c) => c.serviceType)]);
    return Array.from(allTypes).map((type) => ({
      type,
      labelKey: SERVICE_LABEL_KEYS[type] ?? 'invoices.service.SERVICE',
      icon: SERVICE_ICONS[type] ?? SERVICE_ICONS['SERVICE'],
      unit: 'PRESTATION',
      defaultUnitPrice: 0,
      defaultDesignation: '',
      config: this.configFor(type),
    }));
  }

  getActive(): ServiceWithConfig[] {
    return this.getAll().filter((s) => s.config.isActive);
  }

  getBillable(): ServiceWithConfig[] {
    return this.getAll().filter((s) => s.config.isActive && s.config.isBillable);
  }

  get(type: string): ServiceWithConfig {
    return this.getAll().find((s) => s.type === type) ?? {
      type,
      labelKey: 'invoices.service.SERVICE',
      icon: SERVICE_ICONS['SERVICE'],
      unit: 'PRESTATION',
      defaultUnitPrice: 0,
      defaultDesignation: '',
      config: {
        serviceType: type,
        isActive: true,
        isBillable: true,
        taxApplicable: true,
        mandatory: false,
      },
    };
  }

  isActive(type: string): boolean {
    return this.configFor(type).isActive;
  }

  isBillable(type: string): boolean {
    return this.configFor(type).isActive && this.configFor(type).isBillable;
  }

  getLabel(type: string): string {
    return this.translate.instant(SERVICE_LABEL_KEYS[type] ?? 'invoices.service.SERVICE');
  }

  getIcon(type: string): string {
    return SERVICE_ICONS[type] ?? SERVICE_ICONS['SERVICE'];
  }

  getDefaultDesignation(type: string): string {
    return this.translate.instant(SERVICE_LABEL_KEYS[type] ?? 'invoices.service.SERVICE');
  }

  getActiveBillableServiceTypes(): Set<string> {
    return new Set(
      this.getAll()
        .filter((s) => s.config.isActive && s.config.isBillable)
        .map((s) => s.type),
    );
  }

  private configFor(type: string): ServiceConfig {
    return this.configs().find((c) => c.serviceType === type) ?? {
      serviceType: type,
      isActive: true,
      isBillable: true,
      taxApplicable: true,
      mandatory: false,
      defaultUnitPrice: 0,
      sortOrder: 0,
    };
  }
}
