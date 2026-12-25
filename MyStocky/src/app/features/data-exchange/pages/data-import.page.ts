import { CommonModule, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import {
  DataExchangeHistoryRecord,
  DataExchangeImportResult,
  WorkspaceHubService,
} from '../../../core/services/workspace-hub.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { StatusBadgeComponent, StatusTone } from '../../../shared/ui/status-badge.component';

type ImportEntity = 'products' | 'customers' | 'suppliers';
type RowDisposition = 'ACCEPTED' | 'IGNORED' | 'REJECTED' | 'PENDING';

interface TargetField {
  key: string;
  label: string;
  required?: boolean;
  type?: 'text' | 'number' | 'percent' | 'email';
}

interface ValidationIssue {
  line: number;
  column: string;
  reason: string;
  severity: 'ERROR' | 'DUPLICATE';
}

interface AnalyzedRow {
  line: number;
  raw: Record<string, string>;
  mapped: Record<string, string>;
  disposition: RowDisposition;
  reason: string;
  issues: ValidationIssue[];
}

interface ImportStepMeta {
  index: number;
  label: string;
  shortLabel: string;
}

const IMPORT_STEPS: ImportStepMeta[] = [
  { index: 1, label: 'Fichier & type', shortLabel: 'Fichier' },
  { index: 2, label: 'Analyse structure', shortLabel: 'Structure' },
  { index: 3, label: 'Correspondance colonnes', shortLabel: 'Mapping' },
  { index: 4, label: 'Aperçu données', shortLabel: 'Aperçu' },
  { index: 5, label: 'Validation champs', shortLabel: 'Validation' },
  { index: 6, label: 'Doublons & erreurs', shortLabel: 'Anomalies' },
  { index: 7, label: 'Confirmation', shortLabel: 'Confirmer' },
  { index: 8, label: 'Rapport & historique', shortLabel: 'Rapport' },
];

const TARGET_FIELDS: Record<ImportEntity, TargetField[]> = {
  products: [
    { key: 'sku', label: 'SKU / Référence article', type: 'text' },
    { key: 'nom', label: 'Désignation / Nom', required: true, type: 'text' },
    { key: 'categorie', label: 'Catégorie / Famille', type: 'text' },
    { key: 'codeBarres', label: 'Code-barres / EAN', type: 'text' },
    { key: 'prixAchat', label: 'Prix achat HT', type: 'number' },
    { key: 'prixVente', label: 'Prix vente HT', type: 'number' },
    { key: 'tauxTva', label: 'Taux TVA (%)', type: 'percent' },
    { key: 'stock', label: 'Stock initial', type: 'number' },
  ],
  customers: [
    { key: 'name', label: 'Nom client / Raison sociale', required: true, type: 'text' },
    { key: 'phone', label: 'Téléphone', type: 'text' },
    { key: 'email', label: 'Email', type: 'email' },
    { key: 'address', label: 'Adresse', type: 'text' },
  ],
  suppliers: [
    { key: 'name', label: 'Nom fournisseur / Raison sociale', required: true, type: 'text' },
    { key: 'phone', label: 'Téléphone', type: 'text' },
    { key: 'email', label: 'Email', type: 'email' },
  ],
};

@Component({
  selector: 'app-data-import-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    DatePipe,
    TranslatePipe,
    PageHeaderComponent,
    SmpButtonComponent,
    SmpDocumentActionBarComponent,
    StatusBadgeComponent,
  ],
  template: `
    <div class="sage-page">
      <app-page-header
        [eyebrow]="'workspaces.dataExchange.title' | translate"
        [title]="(isSage() ? 'workspaces.dataExchange.nav.sage' : 'workspaces.dataExchange.nav.importFiles') | translate"
        [description]="(isSage() ? 'workspaces.dataExchange.sage_desc' : 'workspaces.dataExchange.import_desc') | translate"
      >
        <a smpButton variant="secondary" size="sm" routerLink="/app/data-exchange/export">
          {{ 'workspaces.dataExchange.nav.export' | translate }}
        </a>
        <a smpButton variant="secondary" size="sm" routerLink="/app/data-exchange/database">
          {{ 'workspaces.dataExchange.nav.database' | translate }}
        </a>
        <button smpButton variant="ghost" size="sm" type="button" (click)="resetAll()">
          Réinitialiser
        </button>
      </app-page-header>

      <!-- Honesty & Format Compatibility Banner -->
      <section class="notice-banner" role="note">
        <div class="notice-head">
          <app-status-badge label="Formats réellement pris en charge" tone="warning" />
          <strong>Exports texte délimités uniquement (CSV, TSV, TXT — UTF-8 / ISO-8859-1)</strong>
        </div>
        <p>
          Les fichiers propriétaires binaires Sage (<code>.MAE</code>, <code>.GCM</code>, <code>.IMO</code>) ne sont
          <strong>pas pris en charge</strong> directement. Exportez d'abord vos articles, clients ou fournisseurs au format
          CSV/TSV depuis Sage 50 / Sage 100. En mode prévisualisation, l'enregistrement serveur n'est pas actif (HTTP 501 explicite — aucun faux succès).
        </p>
      </section>

      <!-- 8-Step Guided Stepper -->
      <nav class="stepper" aria-label="Parcours d'importation en 8 étapes">
        <button
          *ngFor="let st of steps"
          type="button"
          class="step-btn"
          [class.active]="currentStep() === st.index"
          [class.done]="currentStep() > st.index && canEnterStep(st.index)"
          [disabled]="!canEnterStep(st.index)"
          (click)="goToStep(st.index)"
        >
          <span class="step-num">{{ st.index }}</span>
          <span class="step-lbl">{{ st.shortLabel }}</span>
        </button>
      </nav>

      <!-- Document Action Bar (shared design system bar) -->
      <app-smp-document-action-bar
        [label]="isSage() ? 'Import Sage' : 'Import fichier'"
        [reference]="fileName() || 'Aucun fichier sélectionné'"
        [statusLabel]="barStatusLabel()"
        [statusTone]="barStatusTone()"
        [hint]="barHint()"
      >
        <button
          smpButton
          variant="secondary"
          size="sm"
          type="button"
          [disabled]="currentStep() <= 1"
          (click)="prevStep()"
        >
          Précédent
        </button>
        <button
          *ngIf="currentStep() < 7"
          smpButton
          variant="primary"
          size="sm"
          type="button"
          [disabled]="!canAdvanceFromCurrent()"
          (click)="nextStep()"
        >
          Étape suivante
        </button>
        <button
          *ngIf="currentStep() === 7"
          smpButton
          variant="primary"
          size="sm"
          type="button"
          [loading]="importing()"
          [disabled]="importing() || counts().accepted === 0"
          (click)="commitImport()"
        >
          Lancer l'import ({{ counts().accepted }} ligne{{ counts().accepted > 1 ? 's' : '' }})
        </button>
      </app-smp-document-action-bar>

      <!-- STEP 1: File & Import Type Selection -->
      <section class="panel-card" *ngIf="currentStep() === 1">
        <div class="panel-head">
          <div>
            <h3>1. Sélection du fichier et du type d'import</h3>
            <p class="hint">Choisissez l'entité cible, le profil d'export Sage et le fichier délimité à analyser.</p>
          </div>
          <button smpButton variant="outline" size="sm" type="button" (click)="loadSample()">
            {{ 'workspaces.dataExchange.load_sample' | translate }}
          </button>
        </div>

        <div class="form-grid">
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
              <option value="sage-100-csv">Sage 100 — Export CSV/TSV personnalisé</option>
              <option value="sage-50-csv">Sage 50 — Export texte/CSV</option>
              <option value="other-csv">Autre export délimité standard</option>
            </select>
          </label>

          <label class="field">
            <span>Encodage de lecture</span>
            <select [ngModel]="encoding()" (ngModelChange)="encoding.set($event)">
              <option value="utf-8">UTF-8 (recommandé)</option>
              <option value="iso-8859-1">ISO-8859-1 / Windows-1252 (Sage ancien)</option>
            </select>
          </label>

          <label class="field file-field">
            <span>{{ 'workspaces.dataExchange.file_label' | translate }}</span>
            <input type="file" accept=".csv,.tsv,.txt" (change)="onFileSelected($event)" />
          </label>
        </div>

        <div class="selected-meta" *ngIf="fileName()">
          <app-status-badge label="Fichier chargé" tone="success" />
          <strong>{{ fileName() }}</strong>
          <span>{{ parsedRows().length }} ligne(s) de données · {{ sourceHeaders().length }} colonne(s)</span>
        </div>

        <p class="error-inline" *ngIf="fileError()">{{ fileError() }}</p>
      </section>

      <!-- STEP 2: Structure Analysis -->
      <section class="panel-card" *ngIf="currentStep() === 2">
        <h3>2. Analyse de la structure détectée</h3>
        <p class="hint">Vérifiez les paramètres structurels lus depuis le fichier avant de configurer la correspondance.</p>

        <div class="stats-strip">
          <div class="stat-box"><span>Fichier</span><strong class="mono">{{ fileName() }}</strong></div>
          <div class="stat-box"><span>Séparateur détecté</span><strong>{{ delimiterLabel() }}</strong></div>
          <div class="stat-box"><span>Encodage</span><strong>{{ encoding().toUpperCase() }}</strong></div>
          <div class="stat-box"><span>Colonnes</span><strong>{{ sourceHeaders().length }}</strong></div>
          <div class="stat-box"><span>Lignes de données</span><strong>{{ parsedRows().length }}</strong></div>
        </div>

        <div class="headers-preview">
          <h4>En-têtes détectés</h4>
          <div class="header-list">
            <span class="header-chip" *ngFor="let h of sourceHeaders(); let i = index">
              <small>C{{ i + 1 }}</small> {{ h }}
            </span>
          </div>
        </div>
      </section>

      <!-- STEP 3: Column Mapping -->
      <section class="panel-card" *ngIf="currentStep() === 3">
        <div class="panel-head">
          <div>
            <h3>3. Correspondance des colonnes</h3>
            <p class="hint">Associez les colonnes de votre export aux champs SMP Lite. Les champs marqués d'un astérisque (*) sont obligatoires.</p>
          </div>
          <button smpButton variant="secondary" size="sm" type="button" (click)="rerunAutoMap()">
            Auto-détecter
          </button>
        </div>

        <div class="mapping-grid">
          <div class="map-row" *ngFor="let f of targetFields()" [class.req-missing]="f.required && !mapping()[f.key]">
            <div class="target-info">
              <span class="target-label">
                {{ f.label }}
                <em *ngIf="f.required">*</em>
              </span>
              <small class="field-type">{{ f.type || 'text' }}</small>
            </div>
            <select [ngModel]="mapping()[f.key] || ''" (ngModelChange)="setMapping(f.key, $event)">
              <option value="">— {{ 'workspaces.dataExchange.ignore_col' | translate }} —</option>
              <option *ngFor="let h of sourceHeaders()" [value]="h">{{ h }}</option>
            </select>
          </div>
        </div>
      </section>

      <!-- STEP 4: Real Data Preview -->
      <section class="panel-card" *ngIf="currentStep() === 4">
        <div class="panel-head">
          <div>
            <h3>4. Aperçu des données mappées</h3>
            <p class="hint">Visualisation des valeurs réelles lues depuis <strong>{{ fileName() }}</strong> ({{ parsedRows().length }} lignes au total).</p>
          </div>
          <label class="inline-select">
            <span>Afficher</span>
            <select [ngModel]="previewLimit()" (ngModelChange)="previewLimit.set(+$event)">
              <option [ngValue]="10">10 lignes</option>
              <option [ngValue]="25">25 lignes</option>
              <option [ngValue]="50">50 lignes</option>
            </select>
          </label>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ligne</th>
                <th *ngFor="let f of targetFields()">{{ f.label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of analyzedRows().slice(0, previewLimit())">
                <td class="mono">{{ row.line }}</td>
                <td *ngFor="let f of targetFields()">{{ row.mapped[f.key] || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- STEP 5: Field & Reference Validation -->
      <section class="panel-card" *ngIf="currentStep() === 5">
        <h3>5. Validation des champs et formats</h3>
        <p class="hint">Contrôle des champs obligatoires, valeurs numériques (prix, stock), taux de TVA (0–100 %) et adresses email.</p>

        <div class="stats-strip four">
          <div class="stat-box ok"><span>Valides</span><strong>{{ counts().accepted }}</strong></div>
          <div class="stat-box warn"><span>Doublons détectés</span><strong>{{ counts().duplicates }}</strong></div>
          <div class="stat-box err"><span>Rejetées (erreurs)</span><strong>{{ counts().rejected }}</strong></div>
          <div class="stat-box"><span>Total analysé</span><strong>{{ analyzedRows().length }}</strong></div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ligne</th>
                <th>Clé / Libellé</th>
                <th>Statut</th>
                <th>Motif détaillé</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of analyzedRows()" [class.row-error]="row.disposition === 'REJECTED'" [class.row-dup]="row.disposition === 'IGNORED' || row.reason.includes('Doublon')">
                <td class="mono">{{ row.line }}</td>
                <td><strong>{{ rowDisplayKey(row) }}</strong></td>
                <td><app-status-badge [label]="dispositionLabel(row.disposition)" [tone]="dispositionTone(row.disposition)" /></td>
                <td>{{ row.reason }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- STEP 6: Duplicate & Error Detection -->
      <section class="panel-card" *ngIf="currentStep() === 6">
        <div class="panel-head">
          <div>
            <h3>6. Détection des doublons et rapport d'anomalies</h3>
            <p class="hint">Chaque anomalie précise la ligne exacte du fichier, la colonne concernée et le motif de rejet ou d'ignorance.</p>
          </div>
          <label class="checkbox-row">
            <input type="checkbox" [ngModel]="skipDuplicates()" (ngModelChange)="skipDuplicates.set($event)" />
            <span>Ignorer automatiquement les doublons intra-fichier</span>
          </label>
        </div>

        <div class="stats-strip four">
          <div class="stat-box ok"><span>Acceptées</span><strong>{{ counts().accepted }}</strong></div>
          <div class="stat-box warn"><span>Ignorées</span><strong>{{ counts().ignored }}</strong></div>
          <div class="stat-box err"><span>Rejetées</span><strong>{{ counts().rejected }}</strong></div>
          <div class="stat-box"><span>Anomalies relevées</span><strong>{{ allIssues().length }}</strong></div>
        </div>

        <div class="table-wrap" *ngIf="allIssues().length > 0; else noIssues">
          <table>
            <thead>
              <tr>
                <th>Ligne</th>
                <th>Colonne</th>
                <th>Gravité</th>
                <th>Motif</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let issue of allIssues()" [class.row-error]="issue.severity === 'ERROR'" [class.row-dup]="issue.severity === 'DUPLICATE'">
                <td class="mono">{{ issue.line }}</td>
                <td class="mono">{{ issue.column }}</td>
                <td>
                  <app-status-badge
                    [label]="issue.severity === 'ERROR' ? 'Rejet' : 'Doublon'"
                    [tone]="issue.severity === 'ERROR' ? 'danger' : 'warning'"
                  />
                </td>
                <td>{{ issue.reason }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #noIssues>
          <p class="ok-note">Aucune anomalie ni doublon détecté dans le fichier analysé.</p>
        </ng-template>
      </section>

      <!-- STEP 7: Explicit Confirmation -->
      <section class="panel-card" *ngIf="currentStep() === 7">
        <h3>7. Confirmation de l'importation</h3>
        <p class="hint">Vérifiez le récapitulatif avant d'envoyer les lignes valides vers le serveur.</p>

        <div class="stats-strip four">
          <div class="stat-box ok"><span>Acceptées (à envoyer)</span><strong>{{ counts().accepted }}</strong></div>
          <div class="stat-box warn"><span>Ignorées (doublons)</span><strong>{{ counts().ignored }}</strong></div>
          <div class="stat-box err"><span>Rejetées (exclues)</span><strong>{{ counts().rejected }}</strong></div>
          <div class="stat-box"><span>En attente serveur</span><strong>{{ counts().pending }}</strong></div>
        </div>

        <dl class="confirm-dl">
          <div><dt>Source</dt><dd>{{ isSage() ? sageVersion : 'Export fichier délimité' }}</dd></div>
          <div><dt>Entité cible</dt><dd>{{ entityLabel() }}</dd></div>
          <div><dt>Fichier</dt><dd class="mono">{{ fileName() }}</dd></div>
          <div><dt>Stratégie doublons</dt><dd>{{ skipDuplicates() ? 'Ignorer les doublons' : 'Rejeter les doublons' }}</dd></div>
        </dl>

        <div class="preview-warn">
          <strong>Important (mode prévisualisation) :</strong>
          si le serveur actif ne persiste pas encore les imports (réponse HTTP 501), l'écran affichera explicitement
          « Non enregistré » à l'étape suivante — aucune donnée fictive ne sera confirmée comme importée.
        </div>
      </section>

      <!-- STEP 8: Result Report & History -->
      <section class="panel-card" *ngIf="currentStep() === 8">
        <h3>8. Rapport d'importation et historique</h3>

        <div class="result-banner unsupported" *ngIf="previewUnsupported() as msg" role="alert">
          <div class="result-head">
            <app-status-badge label="Non enregistré (HTTP 501)" tone="warning" />
            <strong>Opération non prise en charge en mode prévisualisation</strong>
          </div>
          <p>{{ msg }}</p>
          <small>
            {{ counts().accepted }} ligne(s) validée(s) localement mais <strong>0 enregistrée(s)</strong> sur le serveur.
          </small>
        </div>

        <div class="result-banner error" *ngIf="commitError() as err" role="alert">
          <div class="result-head">
            <app-status-badge label="Échec serveur" tone="danger" />
            <strong>L'import n'a pas pu être enregistré</strong>
          </div>
          <p>{{ err }}</p>
        </div>

        <div class="report-kpis" *ngIf="importReport() as rep">
          <div class="rk ok"><span>Acceptées / enregistrées</span><strong>{{ rep.importedCount }}</strong></div>
          <div class="rk warn"><span>Ignorées</span><strong>{{ rep.skippedCount }}</strong></div>
          <div class="rk err"><span>Rejetées</span><strong>{{ rep.errorCount }}</strong></div>
        </div>

        <div class="report-kpis" *ngIf="!importReport()">
          <div class="rk pending"><span>Validées localement (non persistées)</span><strong>{{ counts().accepted }}</strong></div>
          <div class="rk warn"><span>Ignorées</span><strong>{{ counts().ignored }}</strong></div>
          <div class="rk err"><span>Rejetées</span><strong>{{ counts().rejected }}</strong></div>
        </div>

        <div class="err-block" *ngIf="importReport()?.errors?.length">
          <h4>Erreurs renvoyées par le serveur</h4>
          <ul class="err-list">
            <li *ngFor="let e of importReport()?.errors">Ligne {{ e.line }} : {{ e.reason }}</li>
          </ul>
        </div>
      </section>

      <!-- Real Exchange History -->
      <section class="panel-card history-card">
        <div class="panel-head">
          <div>
            <h3>Historique réel des échanges</h3>
            <p class="hint">Journal renvoyé par le serveur (<code>/api/data-exchange/history</code>).</p>
          </div>
          <button smpButton variant="secondary" size="sm" type="button" [loading]="historyLoading()" (click)="loadHistory()">
            Actualiser
          </button>
        </div>

        <div class="table-wrap" *ngIf="history().length > 0; else noHistory">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Entité</th>
                <th>Statut</th>
                <th>Importées</th>
                <th>Ignorées</th>
                <th>Erreurs</th>
                <th>Résumé</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let h of history()">
                <td class="mono">{{ h.createdAt | date:'dd/MM/yy HH:mm' }}</td>
                <td>{{ h.type }}</td>
                <td>{{ h.entity }}</td>
                <td><app-status-badge [label]="h.status" [tone]="h.status === 'SUCCESS' ? 'success' : h.status === 'PARTIAL' ? 'warning' : 'danger'" /></td>
                <td class="mono">{{ h.importedCount }}</td>
                <td class="mono">{{ h.skippedCount }}</td>
                <td class="mono">{{ h.errorCount }}</td>
                <td>{{ h.summary }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #noHistory>
          <p class="hint empty-hist">Aucun import enregistré dans l'historique serveur pour le moment.</p>
        </ng-template>
      </section>
    </div>
  `,
  styles: [`
    .sage-page { display: grid; gap: 14px; max-width: 1520px; margin-inline: auto; }
    .notice-banner {
      padding: 14px 16px;
      border-radius: 12px;
      background: var(--smp-warning-soft);
      border: 1px solid color-mix(in srgb, var(--smp-warning) 35%, var(--smp-border));
      display: grid;
      gap: 6px;
    }
    .notice-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; color: var(--smp-text); }
    .notice-banner p { margin: 0; font-size: 0.84rem; color: var(--smp-text-secondary); line-height: 1.45; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.82em; padding: 1px 5px; border-radius: 4px; background: var(--smp-surface); border: 1px solid var(--smp-border); }

    .stepper {
      display: grid;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      gap: 6px;
    }
    .step-btn {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid var(--smp-border);
      background: var(--smp-surface);
      color: var(--smp-muted);
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      min-width: 0;
      transition: all 0.14s ease;
    }
    .step-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .step-btn.active { border-color: var(--smp-primary); background: var(--smp-primary-soft); color: var(--smp-primary); font-weight: 700; }
    .step-btn.done { border-color: color-mix(in srgb, var(--smp-success) 40%, var(--smp-border)); color: var(--smp-text); }
    .step-num {
      width: 22px;
      height: 22px;
      border-radius: 999px;
      display: inline-grid;
      place-items: center;
      background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border);
      font-size: 0.72rem;
      font-weight: 800;
      flex: 0 0 22px;
    }
    .step-btn.active .step-num { background: var(--smp-primary); border-color: var(--smp-primary); color: #fff; }
    .step-btn.done .step-num { background: var(--smp-success-soft); border-color: var(--smp-success); color: var(--smp-success-deep, var(--smp-success)); }
    .step-lbl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .panel-card {
      padding: 18px;
      border-radius: 14px;
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      display: grid;
      gap: 14px;
    }
    .panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .panel-card h3 { margin: 0; font-size: 1.02rem; font-weight: 800; color: var(--smp-text); }
    .panel-card h4 { margin: 0 0 6px; font-size: 0.85rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; letter-spacing: 0.03em; }
    .hint { margin: 2px 0 0; font-size: 0.83rem; color: var(--smp-text-secondary); }

    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
    .field { display: grid; gap: 5px; font-size: 0.78rem; font-weight: 700; color: var(--smp-muted); }
    .field select, .field input[type="file"] {
      min-height: 38px;
      padding: 6px 10px;
      border-radius: 9px;
      border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
      color: var(--smp-text);
      font-size: 0.85rem;
    }
    .selected-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border-radius: 10px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); font-size: 0.84rem; }
    .error-inline { margin: 0; color: var(--smp-danger); font-size: 0.84rem; font-weight: 700; }

    .stats-strip { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
    .stats-strip.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .stat-box { padding: 12px 14px; border-radius: 10px; border: 1px solid var(--smp-border); border-inline-start: 3px solid var(--smp-primary); background: var(--smp-surface-soft); display: grid; gap: 3px; }
    .stat-box.ok { border-inline-start-color: var(--smp-success); }
    .stat-box.warn { border-inline-start-color: var(--smp-warning); }
    .stat-box.err { border-inline-start-color: var(--smp-danger); }
    .stat-box span { font-size: 0.73rem; font-weight: 600; color: var(--smp-muted); }
    .stat-box strong { font-size: 1.05rem; font-weight: 800; color: var(--smp-text); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }

    .headers-preview { display: grid; gap: 8px; }
    .header-list { display: flex; flex-wrap: wrap; gap: 7px; }
    .header-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 7px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); font-size: 0.8rem; font-weight: 600; color: var(--smp-text); }
    .header-chip small { font-size: 0.68rem; color: var(--smp-muted); font-weight: 700; }

    .mapping-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .map-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 10px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); }
    .map-row.req-missing { border-color: var(--smp-danger); background: color-mix(in srgb, var(--smp-danger-soft) 35%, var(--smp-surface-soft)); }
    .target-info { display: grid; gap: 2px; }
    .target-label { font-size: 0.83rem; font-weight: 700; color: var(--smp-text); }
    .target-label em { color: var(--smp-danger); font-style: normal; }
    .field-type { font-size: 0.7rem; color: var(--smp-muted); text-transform: uppercase; }
    .map-row select { min-height: 36px; border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface); color: var(--smp-text); padding: 4px 8px; font-size: 0.84rem; }

    .inline-select { display: inline-flex; align-items: center; gap: 8px; font-size: 0.8rem; color: var(--smp-muted); font-weight: 600; }
    .inline-select select { min-height: 34px; border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface-soft); color: var(--smp-text); padding: 4px 8px; }
    .checkbox-row { display: inline-flex; align-items: center; gap: 8px; font-size: 0.84rem; color: var(--smp-text); font-weight: 600; }

    .table-wrap { overflow-x: auto; border: 1px solid var(--smp-border); border-radius: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    th, td { text-align: start; padding: 9px 11px; border-bottom: 1px solid var(--smp-border); }
    th { font-size: 0.72rem; color: var(--smp-muted); text-transform: uppercase; letter-spacing: 0.03em; background: var(--smp-surface-soft); white-space: nowrap; }
    tbody tr:last-child td { border-bottom: none; }
    tr.row-error { background: color-mix(in srgb, var(--smp-danger-soft) 45%, transparent); }
    tr.row-dup { background: color-mix(in srgb, var(--smp-warning-soft) 40%, transparent); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.78rem; font-variant-numeric: tabular-nums; }
    .ok-note { margin: 0; padding: 12px; border-radius: 9px; background: var(--smp-success-soft); color: var(--smp-success-deep, var(--smp-success)); font-weight: 600; font-size: 0.85rem; }

    .confirm-dl { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 12px; border-radius: 10px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); }
    .confirm-dl dt { font-size: 0.72rem; color: var(--smp-muted); font-weight: 600; }
    .confirm-dl dd { margin: 2px 0 0; font-size: 0.86rem; font-weight: 700; color: var(--smp-text); }
    .preview-warn { padding: 12px 14px; border-radius: 10px; background: var(--smp-warning-soft); border: 1px solid color-mix(in srgb, var(--smp-warning) 35%, var(--smp-border)); font-size: 0.84rem; color: var(--smp-text); }

    .result-banner { padding: 14px 16px; border-radius: 12px; display: grid; gap: 6px; border: 1px solid var(--smp-border); }
    .result-banner.unsupported { background: var(--smp-warning-soft); border-color: color-mix(in srgb, var(--smp-warning) 40%, var(--smp-border)); }
    .result-banner.error { background: var(--smp-danger-soft); border-color: color-mix(in srgb, var(--smp-danger) 40%, var(--smp-border)); }
    .result-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .result-banner p { margin: 0; font-size: 0.86rem; color: var(--smp-text); }
    .result-banner small { font-size: 0.8rem; color: var(--smp-text-secondary); }

    .report-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .rk { padding: 12px 14px; border-radius: 10px; display: grid; gap: 2px; border: 1px solid var(--smp-border); }
    .rk span { font-size: 0.74rem; font-weight: 700; }
    .rk strong { font-size: 1.4rem; font-weight: 800; font-variant-numeric: tabular-nums; }
    .rk.ok { background: var(--smp-success-soft); color: var(--smp-success-deep, var(--smp-success)); }
    .rk.warn { background: var(--smp-warning-soft); color: var(--smp-warning-deep, var(--smp-warning)); }
    .rk.err { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .rk.pending { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .err-list { margin: 0; padding-inline-start: 18px; font-size: 0.82rem; color: var(--smp-danger); }
    .empty-hist { padding: 8px 0; font-style: italic; }

    @media (max-width: 1180px) {
      .stepper { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .stats-strip, .stats-strip.four { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 820px) {
      .mapping-grid, .confirm-dl, .report-kpis { grid-template-columns: 1fr; }
    }
    @media (max-width: 560px) {
      .stepper { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  `],
})
export class DataImportPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly hub = inject(WorkspaceHubService);
  private readonly destroyRef = inject(DestroyRef);

  readonly steps = IMPORT_STEPS;
  readonly isSage = signal(true);
  readonly currentStep = signal(1);
  readonly entity = signal<ImportEntity>('products');
  readonly encoding = signal<'utf-8' | 'iso-8859-1'>('utf-8');
  readonly delimiter = signal<string>(';');
  readonly previewLimit = signal(10);
  readonly skipDuplicates = signal(true);

  sageVersion = 'sage-100-csv';
  readonly fileName = signal('');
  readonly fileError = signal<string | null>(null);
  readonly sourceHeaders = signal<string[]>([]);
  readonly parsedRows = signal<Record<string, string>[]>([]);
  readonly mapping = signal<Record<string, string>>({});

  readonly importing = signal(false);
  readonly importReport = signal<DataExchangeImportResult | null>(null);
  readonly previewUnsupported = signal<string | null>(null);
  readonly commitError = signal<string | null>(null);

  readonly history = signal<DataExchangeHistoryRecord[]>([]);
  readonly historyLoading = signal(false);

  readonly targetFields = computed(() => TARGET_FIELDS[this.entity()]);

  readonly analyzedRows = computed<AnalyzedRow[]>(() => {
    const map = this.mapping();
    const fields = this.targetFields();
    const skipDup = this.skipDuplicates();
    const seenKeys = new Set<string>();
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    return this.parsedRows().map((raw, idx) => {
      const line = idx + 2;
      const mapped: Record<string, string> = {};
      const issues: ValidationIssue[] = [];

      for (const f of fields) {
        const src = map[f.key];
        const value = src ? (raw[src] ?? '').trim() : '';
        mapped[f.key] = value;

        if (f.required && !value) {
          issues.push({ line, column: f.label, reason: 'Champ obligatoire manquant', severity: 'ERROR' });
          continue;
        }
        if (!value) continue;

        if (f.type === 'number') {
          const num = Number(value.replace(',', '.'));
          if (Number.isNaN(num) || num < 0) {
            issues.push({ line, column: f.label, reason: `Valeur numérique invalide (« ${value} »)`, severity: 'ERROR' });
          }
        } else if (f.type === 'percent') {
          const num = Number(value.replace(',', '.'));
          if (Number.isNaN(num) || num < 0 || num > 100) {
            issues.push({ line, column: f.label, reason: `Taux TVA hors plage 0–100 % (« ${value} »)`, severity: 'ERROR' });
          }
        } else if (f.type === 'email' && !emailRe.test(value)) {
          issues.push({ line, column: f.label, reason: `Format email invalide (« ${value} »)`, severity: 'ERROR' });
        }
      }

      const dupKey = (
        this.entity() === 'products'
          ? (mapped['sku'] || mapped['nom'])
          : mapped['name']
      ).toLowerCase();

      if (issues.length > 0) {
        return { line, raw, mapped, disposition: 'REJECTED' as const, reason: issues[0].reason, issues };
      }

      if (dupKey && seenKeys.has(dupKey)) {
        const dupIssue: ValidationIssue = {
          line,
          column: this.entity() === 'products' ? 'SKU / Désignation' : 'Nom / Raison sociale',
          reason: `Doublon intra-fichier détecté pour « ${dupKey} »`,
          severity: 'DUPLICATE',
        };
        return {
          line,
          raw,
          mapped,
          disposition: skipDup ? ('IGNORED' as const) : ('REJECTED' as const),
          reason: skipDup ? 'Ignorée (doublon intra-fichier)' : 'Rejetée (doublon intra-fichier)',
          issues: [dupIssue],
        };
      }
      if (dupKey) seenKeys.add(dupKey);

      return { line, raw, mapped, disposition: 'ACCEPTED' as const, reason: 'Valide — prête pour import', issues: [] };
    });
  });

  readonly allIssues = computed<ValidationIssue[]>(() =>
    this.analyzedRows().flatMap((row) => row.issues),
  );

  readonly counts = computed(() => {
    const rows = this.analyzedRows();
    return {
      accepted: rows.filter((r) => r.disposition === 'ACCEPTED').length,
      ignored: rows.filter((r) => r.disposition === 'IGNORED').length,
      rejected: rows.filter((r) => r.disposition === 'REJECTED').length,
      duplicates: rows.filter((r) => r.issues.some((i) => i.severity === 'DUPLICATE')).length,
      pending: this.currentStep() < 8 ? rows.filter((r) => r.disposition === 'ACCEPTED').length : 0,
    };
  });

  readonly barStatusLabel = computed(() => {
    if (this.previewUnsupported()) return 'Non enregistré (501)';
    if (this.commitError()) return 'Erreur serveur';
    if (this.importReport()) return 'Enregistré';
    if (!this.fileName()) return 'En attente de fichier';
    if (this.counts().rejected > 0) return 'Anomalies détectées';
    return `Étape ${this.currentStep()} / 8`;
  });

  readonly barStatusTone = computed<StatusTone>(() => {
    if (this.previewUnsupported()) return 'warning';
    if (this.commitError()) return 'danger';
    if (this.importReport()) return 'success';
    if (!this.fileName()) return 'secondary';
    if (this.counts().rejected > 0) return 'warning';
    return 'primary';
  });

  readonly barHint = computed(() => {
    if (!this.fileName()) return 'Sélectionnez un fichier CSV, TSV ou TXT (UTF-8 / ISO-8859-1) pour démarrer.';
    const c = this.counts();
    return `${this.parsedRows().length} ligne(s) — ${c.accepted} acceptée(s), ${c.ignored} ignorée(s), ${c.rejected} rejetée(s).`;
  });

  ngOnInit(): void {
    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.isSage.set(data['mode'] === 'sage');
    });
    this.loadHistory();
  }

  canEnterStep(step: number): boolean {
    if (step === 1) return true;
    if (step >= 2 && step <= 7) return this.sourceHeaders().length > 0 && this.parsedRows().length > 0;
    if (step === 8) return !!this.importReport() || !!this.previewUnsupported() || !!this.commitError();
    return false;
  }

  canAdvanceFromCurrent(): boolean {
    const step = this.currentStep();
    if (step === 1) return this.sourceHeaders().length > 0 && this.parsedRows().length > 0;
    if (step === 3) return this.targetFields().filter((f) => f.required).every((f) => !!this.mapping()[f.key]);
    return step < 7;
  }

  goToStep(step: number): void {
    if (this.canEnterStep(step)) this.currentStep.set(step);
  }

  prevStep(): void {
    if (this.currentStep() > 1) this.currentStep.update((s) => s - 1);
  }

  nextStep(): void {
    if (this.canAdvanceFromCurrent() && this.currentStep() < 8) {
      this.currentStep.update((s) => s + 1);
    }
  }

  setEntity(next: ImportEntity): void {
    this.entity.set(next);
    this.clearOutcome();
    if (this.sourceHeaders().length) this.autoMap(this.sourceHeaders());
  }

  setMapping(targetKey: string, sourceCol: string): void {
    this.mapping.update((m) => ({ ...m, [targetKey]: sourceCol }));
  }

  rerunAutoMap(): void {
    if (this.sourceHeaders().length) this.autoMap(this.sourceHeaders());
  }

  delimiterLabel(): string {
    const d = this.delimiter();
    if (d === '\t') return 'Tabulation (\\t)';
    if (d === ';') return 'Point-virgule (;)';
    return 'Virgule (,)';
  }

  entityLabel(): string {
    if (this.entity() === 'customers') return 'Clients';
    if (this.entity() === 'suppliers') return 'Fournisseurs';
    return 'Produits / Articles';
  }

  rowDisplayKey(row: AnalyzedRow): string {
    if (this.entity() === 'products') return row.mapped['sku'] || row.mapped['nom'] || '—';
    return row.mapped['name'] || '—';
  }

  dispositionLabel(d: RowDisposition): string {
    if (d === 'ACCEPTED') return 'Acceptée';
    if (d === 'IGNORED') return 'Ignorée';
    if (d === 'REJECTED') return 'Rejetée';
    return 'En attente';
  }

  dispositionTone(d: RowDisposition): StatusTone {
    if (d === 'ACCEPTED') return 'success';
    if (d === 'IGNORED') return 'warning';
    if (d === 'REJECTED') return 'danger';
    return 'secondary';
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.fileError.set(null);
    this.clearOutcome();

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['csv', 'tsv', 'txt'].includes(ext)) {
      this.fileError.set(`Format « .${ext} » non pris en charge. Utilisez un export texte CSV, TSV ou TXT.`);
      this.fileName.set('');
      this.sourceHeaders.set([]);
      this.parsedRows.set([]);
      return;
    }

    this.fileName.set(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      this.parseCsv(String(reader.result || ''));
      if (this.parsedRows().length > 0) this.currentStep.set(2);
    };
    reader.onerror = () => {
      this.fileError.set('Impossible de lire le fichier sélectionné.');
    };
    reader.readAsText(file, this.encoding());
  }

  loadSample(): void {
    this.fileError.set(null);
    this.clearOutcome();
    if (this.entity() === 'products') {
      this.fileName.set(this.isSage() ? 'exemple-export-sage-articles.csv' : 'exemple-produits.csv');
      this.parseCsv([
        'AR_Ref;AR_Design;FA_CodeFamille;AR_CodeBarre;AR_PrixAch;AR_PrixVen;AR_TVA;Qte_Stock',
        'CAF-001;Café moulu 250g;Boissons;6191000001001;5.200;7.800;19;60',
        'THE-002;Thé vert menthe 200g;Boissons;6191000001002;2.100;3.500;19;45',
        'SUCRE-003;;Alimentation;6191000001003;1.400;1.900;7;30',
        'HUILE-004;Huile olive 1L;Alimentation;6191000001004;-2.000;16.500;19;12',
        'CAF-001;Café moulu 250g;Boissons;6191000001001;5.200;7.800;19;10',
      ].join('\n'));
    } else if (this.entity() === 'customers') {
      this.fileName.set('exemple-clients-sage.csv');
      this.parseCsv([
        'CT_Intitule;CT_Telephone;CT_EMail;CT_Adresse',
        'Boutique Carthage;+216 20 123 456;carthage@example.tn;La Marsa',
        'Supérette Jasmine;+216 21 987 654;email-invalide;Sousse',
        'Boutique Carthage;+216 20 123 456;carthage@example.tn;La Marsa',
      ].join('\n'));
    } else {
      this.fileName.set('exemple-fournisseurs-sage.csv');
      this.parseCsv([
        'CT_Intitule;CT_Telephone;CT_EMail',
        'Global Food TN;+216 71 555 111;ventes@globalfood.tn',
        ';+216 71 000 000;contact@inconnu.tn',
      ].join('\n'));
    }
    this.currentStep.set(2);
  }

  commitImport(): void {
    const acceptedRows = this.analyzedRows()
      .filter((r) => r.disposition === 'ACCEPTED')
      .map((r) => r.mapped);
    if (!acceptedRows.length) return;

    this.importing.set(true);
    this.clearOutcome();

    this.hub
      .commitImport({
        entity: this.entity(),
        source: this.isSage() ? 'SAGE' : 'FILE',
        fileName: this.fileName() || 'import.csv',
        rows: acceptedRows,
        skipDuplicates: this.skipDuplicates(),
      })
      .pipe(
        catchError((err: HttpErrorResponse) => {
          if (err.status === 501) {
            this.previewUnsupported.set(
              err.error?.message ||
                'L’enregistrement d’import Sage n’est pas activé sur le serveur de prévisualisation Node.js (HTTP 501). Aucune donnée n’a été écrite en base.',
            );
          } else {
            this.commitError.set(
              err.error?.message || `Erreur serveur (HTTP ${err.status || 0}). Aucune donnée confirmée.`,
            );
          }
          return of(null);
        }),
        finalize(() => {
          this.importing.set(false);
          this.currentStep.set(8);
          this.loadHistory();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        if (res) this.importReport.set(res);
      });
  }

  loadHistory(): void {
    this.historyLoading.set(true);
    this.hub
      .listExchangeHistory()
      .pipe(
        catchError(() => of([])),
        finalize(() => this.historyLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => this.history.set(Array.isArray(list) ? list : []));
  }

  resetAll(): void {
    this.currentStep.set(1);
    this.fileName.set('');
    this.fileError.set(null);
    this.sourceHeaders.set([]);
    this.parsedRows.set([]);
    this.mapping.set({});
    this.clearOutcome();
  }

  private clearOutcome(): void {
    this.importReport.set(null);
    this.previewUnsupported.set(null);
    this.commitError.set(null);
  }

  private parseCsv(text: string): void {
    const cleaned = text.replace(/^\uFEFF/, '').trim();
    const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) {
      this.sourceHeaders.set([]);
      this.parsedRows.set([]);
      this.fileError.set('Le fichier est vide ou ne contient aucune ligne exploitable.');
      return;
    }
    const headerLine = lines[0];
    const delim = headerLine.includes('\t') ? '\t' : headerLine.includes(';') ? ';' : ',';
    this.delimiter.set(delim);
    const headers = this.splitLine(headerLine, delim);
    const rows = lines.slice(1).map((line) => {
      const cells = this.splitLine(line, delim);
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = cells[i] ?? '';
      });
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
