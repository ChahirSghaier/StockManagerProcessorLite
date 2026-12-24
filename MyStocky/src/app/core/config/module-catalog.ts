import { SmpModuleDefinition, SmpModuleKey, SmpRoleDefinition } from '../models/smp.types';

export const SMP_MODULES: SmpModuleDefinition[] = [
  {
    key: 'stock',
    label: 'modules.stock_label',
    description: 'modules.stock_desc',
  },
  {
    key: 'invoices',
    label: 'modules.invoices_label',
    description: 'modules.invoices_desc',
  },
  {
    key: 'agent',
    label: 'modules.agent_label',
    description: 'modules.agent_desc',
  },
  {
    key: 'flutterPos',
    label: 'modules.flutter_pos_label',
    description: 'modules.flutter_pos_desc',
  },
  {
    key: 'advancedCashSession',
    label: 'modules.advanced_cash_label',
    description: 'modules.advanced_cash_desc',
  },
  {
    key: 'posManagement',
    label: 'modules.pos_management_label',
    description: 'modules.pos_management_desc',
  },
];

export const SMP_ROLES: SmpRoleDefinition[] = [
  {
    key: 'ADMIN',
    label: 'roles.admin_label',
    description: 'roles.admin_desc',
  },
  {
    key: 'AGENT',
    label: 'roles.agent_label',
    description: 'roles.agent_desc',
  },
];

export function defaultModulesForPack(): SmpModuleKey[] {
  return SMP_MODULES.map((module) => module.key);
}

export function moduleAllowedForPack(): boolean {
  return true;
}

export function rolesForPack(): SmpRoleDefinition[] {
  return SMP_ROLES;
}

export function roleAllowedForPack(): boolean {
  return true;
}
