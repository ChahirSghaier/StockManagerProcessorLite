import { NavItem } from './nav-item.model';
import { WORKSPACES } from './workspaces.config';
import { SmpRole } from '../models/smp.types';

function buildNavForRole(role: SmpRole): NavItem[] {
  return WORKSPACES
    .filter((ws) => ws.roles.includes(role))
    .map((ws) => ({
      id: ws.id,
      labelKey: ws.labelKey,
      route: ws.homeRoute,
      icon: ws.icon,
      roles: ws.roles,
      children: ws.navItems
        .filter((item) => item.roles.includes(role))
        .map((item) => ({
          id: item.id,
          labelKey: item.labelKey,
          route: item.route,
          icon: item.icon,
          roles: item.roles,
        })),
    }));
}

export const AGENT_NAV: NavItem[] = buildNavForRole('AGENT');
export const ADMIN_NAV: NavItem[] = buildNavForRole('ADMIN');
