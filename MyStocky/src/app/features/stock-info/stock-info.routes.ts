import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/pack.guard';

export const STOCK_INFO_ROUTES: Routes = [
  {
    path: '',
    canActivate: [roleGuard(['ADMIN', 'AGENT'])],
    loadComponent: () => import('./pages/stock-info.page').then(m => m.StockInfoPage),
  },
];
