import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { DataExchangeImportResult, WorkspaceHubService } from '../../../core/services/workspace-hub.service';

type ImportEntity = 'products' | 'customers' | 'suppliers';

interface TargetField {
  key: string;
  label: string;
  required?: boolean;
}

const TARGET_FIELDS: Record<ImportEntity, TargetField[]> = {
  products: [
    { key: 'sku', label: 'SKU / Reference article' },
    { key: 'nom', label: 'Designation / Nom', required: true },
    { key: 'categorie', label: 'Categorie / Famille' },
    { key: 'codeBarres', label: 'Code-barres' },
    { key: 'prixAchat', label: 'Prix achat HT' },
    { key: 'prixVente', label: 'Prix vente HT' },
    { key: 'tauxTva', label: 'Taux TVA (%)' },
    { key: 'stock', label: 'Stock initial' },
  ],
  customers: [
    { key: 'name', label: 'Nom client / Raison sociale', required: true },
    { key: 'phone', label: 'Telephone' },
    { key: 'email', label: 'Email' },
    { key: 'address', label: 'Adresse' },
  ],
  suppliers: [
    { key: 'name', label: 'Nom fournisseur / Raison sociale', required: true },
    { key: 'phone', label: 'Telephone' },
    { key: 'email', label: 'Email' },
  ],
};

@Component({
  selector: 'app-data-import-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, PageHeaderComponent],
  template: `
    <app-page-header
      [eyebrow]="'workspaces.dataExchange.title' | translate"
      [title]="(isSage() ? 'workspaces.dataExchange.nav.sage' : 'workspaces.dataExchange.nav.importFiles') | translate"
      [description]="(isSage() ? 'workspaces.dataExchange.sage_desc' : 'workspaces.dataExchange.import_desc') | translate"
    />

    <div class="notice-banner" *ngIf="isSage()">
      <strong>{{ 'workspaces.dataExchange.sage_notice_title' | translate }}</strong>
      <p>{{ 'workspaces.dataExchange.sage_notice_body' | translate }}</p>
    </div>

    <section class="panel-card">
      <div class="controls-row">
        <label class="field">
          <span>{{ 'workspaces.dataExchange.entity_label' | translate }}</span>
          <select [ngModel]="entity()" (ngModelChange)="setEntity($event)">
            <option value="products">{{ 'workspaces.dataExchange.entity_products' | translate }}</option>
            <option value="customers">{{ 'workspaces.dataExchange.entity_customers' | translate }}</option>
            <option value="suppliers">{{ 'workspaces.dataExchange.entity_suppliers' | translate }}</option>
          </select>
        </label>

        <label class="field" *ngIf="isSage()">
          <span>{{ 'workspaces.dataExchange.sage_version_label' | translate }}</span>
          <select [(ngModel)]="sageVersion">
            <option value="sage-100-csv">Sage 100 — Export CSV/TSV personnalise</option>
            <option value="sage-50-csv">Sage 50 — Export texte/CSV</option>
            <option value="other-csv">Autre version / Export delimite</option>
          </select>
        </label>

        <label class="field file-field">
          <span>{{ 'workspaces.dataExchange.file_label' | translate }}</span>
          <input type="file" accept=".csv,.tsv,.txt" (change)="onFileSelected($event)" />
        </label>

        <button type="button" class="smp-action-secondary" (click)="loadSample()">
          {{ 'workspaces.dataExchange.load_sample' | translate }}
        </button>
      </div>

      <label class="checkbox-row">
        <input type="checkbox" [(ngModel)]="skipDuplicates" />
        <span>{{ 'workspaces.dataExchange.skip_duplicates' | translate }}</span>
      </label>
    </section>

    <section class="panel-card" *ngIf="sourceHeaders().length > 0">
      <h3>{{ 'workspaces.dataExchange.mapping_title' | translate }}</h3>
      <p class="hint">{{ 'workspaces.dataExchange.mapping_hint' | translate }} — <strong>{{ fileName() }}</strong> ({{ parsedRows().length }} {{ 'workspaces.dataExchange.rows_unit' | translate }})</p>

      <div class="mapping-grid">
        <div class="map-row" *ngFor="let f of targetFields()">
          <span class="target-label">
            {{ f.label }}
            <em *ngIf="f.required">*</em>
          </span>
          <select [ngModel]="mapping()[f.key] || ''" (ngModelChange)="setMapping(f.key, $event)">
            <option value="">— {{ 'workspaces.dataExchange.ignore_col' | translate }} —</option>
            <option *ngFor="let h of sourceHeaders()" [value]="h">{{ h }}</option>
          </select>
        </div>
      </div>
    </section>

    <section class="panel-card" *ngIf="previewRows().length > 0">
      <div class="preview-header">
        <div>
          <h3>{{ 'workspaces.dataExchange.preview_title' | translate }}</h3>
          <p class="hint">
            {{ 'workspaces.dataExchange.validation_summary' | translate: { valid: validation().valid, invalid: validation().invalid, duplicates: validation().duplicates } }}
          </p>
        </div>
        <button type="button" class="smp-action-primary" [disabled]="importing() || validation().valid === 0" (click)="commitImport()">
          {{ importing() ? ('common.loading' | translate) : ('workspaces.dataExchange.commit_btn' | translate) }}
        </button>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th *ngFor="let f of targetFields()">{{ f.label }}</th>
              <th>{{ 'workspaces.dataExchange.col_check' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let row of previewRows(); let idx = index" [class.row-error]="row._status === 'ERROR'" [class.row-dup]="row._status === 'DUP'">
              <td>{{ idx + 2 }}</td>
              <td *ngFor="let f of targetFields()">{{ row.mapped[f.key] || '—' }}</td>
              <td>
                <span class="status-pill" [ngClass]="'st-' + row._status">{{ row._reason }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel-card report-card" *ngIf="importReport() as rep">
      <h3>{{ 'workspaces.dataExchange.report_title' | translate }}</h3>
      <div class="report-kpis">
        <div class="rk ok"><span>{{ 'workspaces.dataExchange.rep_imported' | translate }}</span><strong>{{ rep.importedCount }}</strong></div>
        <div class="rk warn"><span>{{ 'workspaces.dataExchange.rep_skipped' | translate }}</span><strong>{{ rep.skippedCount }}</strong></div>
        <div class="rk err"><span>{{ 'workspaces.dataExchange.rep_errors' | translate }}</span><strong>{{ rep.errorCount }}</strong></div>
      </div>
      <p class="hint">{{ rep.record.summary }}</p>
      <ul class="err-list" *ngIf="rep.errors.length">
        <li *ngFor="let e of rep.errors">Ligne {{ e.line }} : {{ e.reason }}</li>
      </ul>
    </section>
  `,
  styles: [`
    .notice-banner {
      padding: 14px 18px;
      border-radius: 14px;
      background: var(--smp-warning-soft, #fef3c7);
      border: 1px solid var(--smp-warning-border, #fcd34d);
      color: var(--smp-warning-deep, #b45309);
      margin-bottom: 14px;
    }
    .notice-banner p { margin: 4px 0 0; font-size: 0.85rem; line-height: 1.45; }

    .panel-card { padding: 18px; border-radius: 16px; background: var(--smp-surface); border: 1px solid var(--smp-border); margin-bottom: 14px; }
    .panel-card h3 { margin: 0 0 8px; font-size: 1.02rem; font-weight: 800; color: var(--smp-text); }
    .hint { margin: 0 0 12px; font-size: 0.83rem; color: var(--smp-text-secondary); }

    .controls-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
    .field { display: grid; gap: 4px; font-size: 0.78rem; font-weight: 700; color: var(--smp-muted); }
    .field select, .field input[type="file"] {
      min-height: 38px;
      padding: 6px 10px;
      border-radius: 10px;
      border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
      color: var(--smp-text);
      font-size: 0.86rem;
    }
    .checkbox-row { display: inline-flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 0.86rem; color: var(--smp-text); }

    .mapping-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .map-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: center; padding: 8px 10px; border-radius: 10px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); }
    .target-label { font-size: 0.83rem; font-weight: 700; color: var(--smp-text); }
    .target-label em { color: var(--smp-danger); font-style: normal; }
    .map-row select { min-height: 34px; border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface); color: var(--smp-text); padding: 4px 8px; }

    .preview-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 10px; flex-wrap: wrap; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    th, td { text-align: start; padding: 8px; border-bottom: 1px solid var(--smp-border-soft, var(--smp-border)); }
    th { font-size: 0.72rem; color: var(--smp-muted); text-transform: uppercase; }
    tr.row-error { background: color-mix(in srgb, var(--smp-danger-soft) 50%, transparent); }
    tr.row-dup { background: color-mix(in srgb, var(--smp-warning-soft) 45%, transparent); }

    .status-pill { display: inline-flex; padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 800; }
    .st-OK { background: var(--smp-success-soft); color: var(--smp-success-deep); }
    .st-DUP { background: var(--smp-warning-soft); color: var(--smp-warning-deep); }
    .st-ERROR { background: var(--smp-danger-soft); color: var(--smp-danger-deep); }

    .report-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 10px; }
    .rk { padding: 12px; border-radius: 12px; display: grid; gap: 2px; }
    .rk span { font-size: 0.74rem; font-weight: 700; }
    .rk strong { font-size: 1.4rem; font-weight: 900; }
    .rk.ok { background: var(--smp-success-soft); color: var(--smp-success-deep); }
    .rk.warn { background: var(--smp-warning-soft); color: var(--smp-warning-deep); }
    .rk.err { background: var(--smp-danger-soft); color: var(--smp-danger-deep); }
    .err-list { margin: 8px 0 0; padding-inline-start: 18px; font-size: 0.82rem; color: var(--smp-danger-deep); }

    @media (max-width: 900px) {
      .mapping-grid { grid-template-columns: 1fr; }
      .report-kpis { grid-template-columns: 1fr; }
    }
  `],
})
export class DataImportPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly hub = inject(WorkspaceHubService);
  private readonly destroyRef = inject(DestroyRef);

  readonly isSage = signal(true);
  readonly entity = signal<ImportEntity>('products');
  sageVersion = 'sage-100-csv';
  skipDuplicates = true;

  readonly fileName = signal('');
  readonly sourceHeaders = signal<string[]>([]);
  readonly parsedRows = signal<Record<string, string>[]>([]);
  readonly mapping = signal<Record<string, string>>({});
  readonly importing = signal(false);
  readonly importReport = signal<DataExchangeImportResult | null>(null);

  readonly targetFields = computed(() => TARGET_FIELDS[this.entity()]);

  readonly mappedRows = computed(() => {
    const map = this.mapping();
    const fields = this.targetFields();
    const seenKeys = new Set<string>();

    return this.parsedRows().map((raw) => {
      const mapped: Record<string, string> = {};
      for (const f of fields) {
        const src = map[f.key];
        mapped[f.key] = src ? (raw[src] ?? '').trim() : '';
      }
      const reqMissing = fields.filter((f) => f.required && !mapped[f.key]);
      if (reqMissing.length > 0) {
        return { mapped, _status: 'ERROR' as const, _reason: `${reqMissing[0].label} manquant` };
      }
      const dupKey = (this.entity() === 'products' ? (mapped['sku'] || mapped['nom']) : mapped['name']).toLowerCase();
      if (dupKey && seenKeys.has(dupKey)) {
        return { mapped, _status: 'DUP' as const, _reason: 'Doublon fichier' };
      }
      if (dupKey) seenKeys.add(dupKey);
      return { mapped, _status: 'OK' as const, _reason: 'Valide' };
    });
  });

  readonly previewRows = computed(() => this.mappedRows().slice(0, 8));

  readonly validation = computed(() => {
    const rows = this.mappedRows();
    return {
      valid: rows.filter((r) => r._status === 'OK').length,
      duplicates: rows.filter((r) => r._status === 'DUP').length,
      invalid: rows.filter((r) => r._status === 'ERROR').length,
    };
  });

  ngOnInit(): void {
    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.isSage.set(data['mode'] === 'sage');
    });
  }

  setEntity(next: ImportEntity): void {
    this.entity.set(next);
    this.importReport.set(null);
    if (this.sourceHeaders().length) {
      this.autoMap(this.sourceHeaders());
    }
  }

  setMapping(targetKey: string, sourceCol: string): void {
    this.mapping.update((m) => ({ ...m, [targetKey]: sourceCol }));
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.fileName.set(file.name);
    this.importReport.set(null);
    const reader = new FileReader();
    reader.onload = () => {
      this.parseCsv(String(reader.result || ''));
    };
    reader.readAsText(file, 'utf-8');
  }

  loadSample(): void {
    this.importReport.set(null);
    if (this.entity() === 'products') {
      this.fileName.set(this.isSage() ? 'exemple-export-sage-articles.csv' : 'exemple-produits.csv');
      this.parseCsv([
        'AR_Ref;AR_Design;FA_CodeFamille;AR_CodeBarre;AR_PrixAch;AR_PrixVen;AR_TVA;Qte_Stock',
        'CAF-001;Cafe moulu 250g;Boissons;6191000001001;5.200;7.800;19;60',
        'THE-002;The vert menthe 200g;Boissons;6191000001002;2.100;3.500;19;45',
        'SUCRE-003;;Alimentation;6191000001003;1.400;1.900;7;30',
        'CAF-001;Cafe moulu 250g;Boissons;6191000001001;5.200;7.800;19;10',
      ].join('\n'));
    } else if (this.entity() === 'customers') {
      this.fileName.set('exemple-clients.csv');
      this.parseCsv([
        'CT_Intitule;CT_Telephone;CT_EMail;CT_Adresse',
        'Boutique Carthage;+216 20 123 456;carthage@example.tn;La Marsa',
        'Superette Jasmine;+216 21 987 654;jasmine@example.tn;Sousse',
      ].join('\n'));
    } else {
      this.fileName.set('exemple-fournisseurs.csv');
      this.parseCsv([
        'CT_Intitule;CT_Telephone;CT_EMail',
        'Global Food TN;+216 71 555 111;ventes@globalfood.tn',
      ].join('\n'));
    }
  }

  commitImport(): void {
    const rows = this.mappedRows().map((r) => r.mapped);
    if (!rows.length) return;
    this.importing.set(true);
    this.hub
      .commitImport({
        entity: this.entity(),
        source: this.isSage() ? 'SAGE' : 'FILE',
        fileName: this.fileName() || 'import.csv',
        rows,
        skipDuplicates: this.skipDuplicates,
      })
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.importing.set(false);
        if (res) this.importReport.set(res);
      });
  }

  private parseCsv(text: string): void {
    const cleaned = text.replace(/^\uFEFF/, '').trim();
    const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) {
      this.sourceHeaders.set([]);
      this.parsedRows.set([]);
      return;
    }
    const headerLine = lines[0];
    const delim = headerLine.includes('\t') ? '\t' : headerLine.includes(';') ? ';' : ',';
    const headers = this.splitLine(headerLine, delim);
    const rows = lines.slice(1).map((line) => {
      const cells = this.splitLine(line, delim);
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => { obj[h] = cells[i] ?? ''; });
      return obj;
    });
    this.sourceHeaders.set(headers);
    this.parsedRows.set(rows);
    this.autoMap(headers);
  }

  private splitLine(line: string, delim: string): string[] {
    return line.split(delim).map((cell) => cell.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
  }

  private autoMap(headers: string[]): void {
    const next: Record<string, string> = {};
    const lower = headers.map((h) => ({ raw: h, norm: h.toLowerCase() }));
    const pick = (...patterns: string[]) =>
      lower.find((h) => patterns.some((p) => h.norm.includes(p)))?.raw ?? '';

    if (this.entity() === 'products') {
      next['sku'] = pick('ref', 'sku', 'code_art');
      next['nom'] = pick('design', 'nom', 'name', 'libelle', 'intitule');
      next['categorie'] = pick('famille', 'categ');
      next['codeBarres'] = pick('barre', 'ean', 'barcode');
      next['prixAchat'] = pick('prixach', 'achat', 'cost', 'purchase');
      next['prixVente'] = pick('prixven', 'vente', 'sale', 'price');
      next['tauxTva'] = pick('tva', 'tax', 'vat');
      next['stock'] = pick('qte', 'stock', 'qty');
    } else {
      next['name'] = pick('intitule', 'nom', 'name', 'raison');
      next['phone'] = pick('tel', 'phone');
      next['email'] = pick('mail', 'email');
      if (this.entity() === 'customers') {
        next['address'] = pick('adresse', 'address');
      }
    }
    this.mapping.set(next);
  }
}
