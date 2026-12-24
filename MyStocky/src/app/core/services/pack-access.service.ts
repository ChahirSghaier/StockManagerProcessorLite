import { Injectable, computed, inject } from '@angular/core';
import { rolesForPack } from '../config/module-catalog';
import { SmpModuleKey, SmpRole } from '../models/smp.types';
import { LocalConfigService } from './local-config.service';

@Injectable({ providedIn: 'root' })
export class PackAccessService {
  private readonly localConfig = inject(LocalConfigService);

  readonly config = this.localConfig.config;
  readonly isPremium = computed(() => true);
  readonly visibleRoles = computed(() => rolesForPack());

  moduleEnabled(_moduleKey: SmpModuleKey): boolean {
    return true;
  }

  roleEnabled(_role: SmpRole): boolean {
    return true;
  }
}
