import { Routes } from '@angular/router';

export const POS_MANAGEMENT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'daily-session',
  },
  {
    path: 'daily-session',
    loadComponent: () => import('./pages/agent-daily-session.page').then((m) => m.AgentDailySessionPage),
  },
];
