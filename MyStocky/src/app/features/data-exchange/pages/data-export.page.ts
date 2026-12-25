import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { WorkspaceHubService } from '../../../core/services/workspace-hub.service';

@Component({
  selector: 'app-data-export-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, PageHeaderComponent],
  template: `
    <app-page-header
      [eyebrow]="'workspaces.dataExchange.title' | translate"
      [title]="'workspaces.dataExchange.nav.export' | translate"
      [description]="'workspaces.dataExchange.export_desc' | translate"
    />

    <div class="separation-banner">
      <div>
        <strong>{{ 'workspaces.dataExchange.export_vs_backup_title' | translate }}</strong>
        <p>{{ 'workspaces.dataExchange.export_vs_backup_body' | translate }}</p>
      </div>
      <a class="smp-action-secondary" routerLink="/app/data-exchange/backups">
        {{ 'workspaces.dataExchange.go_to_backups' | translate }}
      </a>
    </div>

    <section class="export-grid">
      <article class="export-card" *ngFor="let e of exports">
        <h3>{{ e.labelKey | translate }}</h3>
        <p>{{ e.descKey | translate }}</p>
        <div class="btn-row">
          <a class="smp-action-primary" [href]="hub.exportUrl(e.entity, 'csv')" target="_self">CSV (Excel)</a>
          <a class="smp-action-secondary" [href]="hub.exportUrl(e.entity, 'json')" target="_self">JSON</a>
        </div>
      </article>
    </section>
  `,
  styles: [`
    .separation-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
      padding: 14px 18px;
      border-radius: 14px;
      background: var(--smp-primary-soft);
      border: 1px solid color-mix(in srgb, var(--smp-primary) 28%, var(--smp-border));
      color: var(--smp-text);
      margin-bottom: 16px;
    }
    .separation-banner p { margin: 4px 0 0; font-size: 0.85rem; color: var(--smp-text-secondary); }

    .export-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .export-card { padding: 18px; border-radius: 16px; background: var(--smp-surface); border: 1px solid var(--smp-border); display: grid; gap: 10px; }
    .export-card h3 { margin: 0; font-size: 1.05rem; font-weight: 800; color: var(--smp-text); }
    .export-card p { margin: 0; font-size: 0.84rem; color: var(--smp-text-secondary); line-height: 1.45; }
    .btn-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .btn-row a { text-decoration: none; }

    @media (max-width: 760px) { .export-grid { grid-template-columns: 1fr; } }
  `],
})
export class DataExportPage {
  readonly hub = inject(WorkspaceHubService);

  readonly exports: Array<{ entity: 'products' | 'customers' | 'suppliers' | 'invoices'; labelKey: string; descKey: string }> = [
    { entity: 'products', labelKey: 'workspaces.dataExchange.entity_products', descKey: 'workspaces.dataExchange.exp_products' },
    { entity: 'invoices', labelKey: 'workspaces.entreprise.nav.invoices', descKey: 'workspaces.dataExchange.exp_invoices' },
    { entity: 'customers', labelKey: 'workspaces.dataExchange.entity_customers', descKey: 'workspaces.dataExchange.exp_customers' },
    { entity: 'suppliers', labelKey: 'workspaces.dataExchange.entity_suppliers', descKey: 'workspaces.dataExchange.exp_suppliers' },
  ];
}
