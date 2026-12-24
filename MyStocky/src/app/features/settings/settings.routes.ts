import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/pack.guard';

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: 'company',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./company/company.page').then((m) => m.CompanyPage),
  },
  {
    path: 'stamp',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/stamp-settings.page').then((m) => m.StampSettingsPage),
  },
  {
    path: 'printer',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/printer-settings.page').then((m) => m.PrinterSettingsPage),
  },
  {
    path: 'scanner',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/scanner-settings.page').then((m) => m.ScannerSettingsPage),
  },
  {
    path: 'system',
    canActivate: [roleGuard(['ADMIN'])],
    loadComponent: () => import('./pages/system-health.page').then((m) => m.SystemHealthPage),
  },
];
