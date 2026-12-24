import { SmpRole } from '../models/smp.types';

export interface NavItem {
  id?: string;
  labelKey: string;
  route: string;
  icon: string;
  roles: SmpRole[];
  children?: NavItem[];
}
