import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  AttributeDefinition,
  CatalogBrand,
  EnterpriseConfigService,
  EnterpriseProfileKey,
  ProductReferenceEntry,
  UniversalProductRecord,
} from '../../../core/services/enterprise-config.service';
import { SmpDetailPanelComponent, SmpFilterBarComponent, SmpFilterOption } from '../../../design-system';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ProductImageCarouselComponent } from '../components/product-image-carousel.component';

type DetailTab = 'overview' | 'references' | 'attributes' | 'compatibility';

const ALL_SECTORS: EnterpriseProfileKey[] = ['QUINCAILLERIE', 'AUTOMOTIVE', 'INDUSTRIAL', 'CONSTRUCTION'];

@Component({
  selector: 'app-product-universal-catalog-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    SmpFilterBarComponent,
    SmpDetailPanelComponent,
    EmptyStateComponent,
    SkeletonListComponent,
    ProductImageCarouselComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'workspaces.universalCatalog.eyebrow' | translate"
      [title]="'workspaces.universalCatalog.title' | translate"
      [description]="'workspaces.universalCatalog.desc' | translate"
    >
      <a class="smp-action-secondary" *ngIf="config.hasModule('BRANDS_AND_REFERENCES')" routerLink="/app/products/brands">
        {{ 'workspaces.stock.nav.brands' | translate }}
      </a>
      <a class="smp-action-secondary" routerLink="/app/products/composition">
        {{ 'workspaces.stock.nav.composition' | translate }}
      </a>
      <a class="smp-action-primary" *ngIf="config.hasPermission('config.manage')" routerLink="/app/entreprise/configuration">
        {{ 'workspaces.entreprise.nav.platformConfig' | translate }}
      </a>
    </app-page-header>

    <section class="uc-kpi-grid">
      <article class="uc-kpi">
        <span>{{ 'workspaces.universalCatalog.kpi_products' | translate }}</span>
        <strong>{{ products().length }}</strong>
      </article>
      <article class="uc-kpi">
        <span>{{ 'workspaces.universalCatalog.kpi_references' | translate }}</span>
        <strong>{{ totalReferences() }}</strong>
      </article>
      <article class="uc-kpi">
        <span>{{ 'workspaces.universalCatalog.kpi_attributes' | translate }}</span>
        <strong>{{ totalAttributes() }}</strong>
      </article>
      <article class="uc-kpi accent">
        <span>{{ 'workspaces.universalCatalog.kpi_profiles' | translate }}</span>
        <strong>{{ config.activeProfiles().length }} / 4</strong>
      </article>
    </section>

    <app-smp-filter-bar
      [search]="search()"
      [placeholder]="'workspaces.universalCatalog.search_placeholder' | translate"
      [ariaLabel]="'workspaces.universalCatalog.title' | translate"
      [options]="sectorOptions()"
      [activeValue]="sectorFilter()"
      (searchChange)="onSearch($event)"
      (activeValueChange)="onSectorChange($event)"
    >
      <select
        filterBarActions
        class="brand-select"
        [ngModel]="brandFilter()"
        (ngModelChange)="onBrandFilter($event)"
        [attr.aria-label]="'workspaces.universalCatalog.col_brand' | translate"
      >
        <option value="ALL">{{ 'workspaces.universalCatalog.all_brands' | translate }}</option>
        <option *ngFor="let b of brands()" [value]="b.id">{{ b.name }}</option>
      </select>
    </app-smp-filter-bar>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />

    <section class="uc-table-wrap" *ngIf="!loading() && products().length">
      <div class="uc-row head">
        <span>{{ 'workspaces.universalCatalog.col_product' | translate }}</span>
        <span>{{ 'workspaces.universalCatalog.col_brand' | translate }}</span>
        <span>{{ 'workspaces.universalCatalog.col_primary_ref' | translate }}</span>
        <span>{{ 'workspaces.universalCatalog.col_sectors' | translate }}</span>
        <span>{{ 'workspaces.universalCatalog.col_specs' | translate }}</span>
        <span>{{ 'workspaces.universalCatalog.col_stock' | translate }}</span>
        <span class="col-num">{{ 'workspaces.universalCatalog.col_price' | translate }}</span>
        <span></span>
      </div>

      <div
        class="uc-row"
        *ngFor="let p of products(); trackBy: trackById"
        role="button"
        tabindex="0"
        [class.selected]="selectedProductId() === p.id"
        (click)="openProduct(p)"
        (keydown.enter)="openProduct(p)"
        (keydown.space)="$event.preventDefault(); openProduct(p)"
      >
        <div class="uc-prod">
          <app-product-image-carousel
            [staticOnly]="true"
            [thumbSize]="32"
            [productId]="p.id"
            [imageIds]="p.images"
            [alt]="p.nom"
          />
          <div class="uc-prod-copy">
            <strong>{{ p.nom }}</strong>
            <small class="mono">{{ p.sku }} · {{ p.categorie }}</small>
          </div>
        </div>
        <span class="uc-brand">{{ p.enterprise.brandName || '—' }}</span>
        <span class="uc-ref mono">
          {{ p.enterprise.primaryReference || '—' }}
          <small *ngIf="p.enterprise.referenceCount > 1">+{{ p.enterprise.referenceCount - 1 }}</small>
        </span>
        <div class="uc-sectors">
          <span class="sector-tag" *ngFor="let s of p.enterprise.sectors">{{ sectorLabel(s) }}</span>
          <span class="sector-tag muted" *ngIf="!p.enterprise.sectors.length">{{ 'workspaces.universalCatalog.sector_common' | translate }}</span>
        </div>
        <div class="uc-specs">
          <span *ngIf="p.enterprise.attributeCount > 0">{{ p.enterprise.attributeCount }} attr.</span>
          <span *ngIf="p.enterprise.compatibilityCount > 0 && config.hasModule('VEHICLE_COMPATIBILITY')">{{ p.enterprise.compatibilityCount }} compat.</span>
          <span *ngIf="p.enterprise.attributeCount === 0 && p.enterprise.compatibilityCount === 0">—</span>
        </div>
        <div class="uc-stock">
          <strong>{{ p.stockTotal }}</strong>
          <small *ngIf="p.conditioningSummary">{{ p.conditioningSummary }}</small>
        </div>
        <span class="col-num uc-price">{{ p.prixVente | number:'1.2-3' }}</span>
        <span class="row-arrow" aria-hidden="true">›</span>
      </div>
    </section>

    <app-empty-state
      *ngIf="!loading() && !products().length"
      icon="CAT"
      [title]="'workspaces.universalCatalog.empty_title' | translate"
      [description]="'workspaces.universalCatalog.empty_desc' | translate"
    />

    <!-- ── Contextual Universal Product Dossier ─────────────────────────────── -->
    <app-smp-detail-panel
      [open]="!!selectedProduct()"
      [eyebrow]="'workspaces.universalCatalog.panel_eyebrow' | translate"
      [title]="selectedProduct()?.nom ?? ''"
      [subtitle]="selectedProduct() ? selectedProduct()!.sku + ' · ' + (selectedProduct()!.enterprise.brandName || selectedProduct()!.categorie) : ''"
      [closeLabel]="'workspaces.shell.close_panel' | translate"
      width="620px"
      (close)="closePanel()"
    >
      <ng-container *ngIf="selectedProduct() as p">
        <a panelHeaderActions class="panel-link" [routerLink]="['/app/products', p.id]">
          {{ 'workspaces.universalCatalog.open_product' | translate }} ↗
        </a>

        <nav class="tab-strip" role="tablist">
          <button type="button" [class.active]="activeTab() === 'overview'" (click)="activeTab.set('overview')">
            {{ 'workspaces.universalCatalog.tab_overview' | translate }}
          </button>
          <button
            type="button"
            *ngIf="config.hasModule('BRANDS_AND_REFERENCES')"
            [class.active]="activeTab() === 'references'"
            (click)="activeTab.set('references')"
          >
            {{ 'workspaces.universalCatalog.tab_references' | translate }} ({{ p.enterprise.referenceCount }})
          </button>
          <button
            type="button"
            *ngIf="config.hasModule('TECHNICAL_ATTRIBUTES')"
            [class.active]="activeTab() === 'attributes'"
            (click)="activeTab.set('attributes')"
          >
            {{ 'workspaces.universalCatalog.tab_attributes' | translate }} ({{ p.enterprise.attributeCount }})
          </button>
          <button
            type="button"
            [class.active]="activeTab() === 'compatibility'"
            (click)="activeTab.set('compatibility')"
          >
            {{ 'workspaces.universalCatalog.tab_compatibility' | translate }} ({{ p.enterprise.compatibilityCount }})
          </button>
        </nav>

        <div class="panel-alert error" *ngIf="panelError() as err">{{ err }}</div>
        <div class="panel-alert success" *ngIf="panelMessage() as msg">{{ msg }}</div>

        <!-- Tab 1: Overview & Brand / Sectors -->
        <section class="panel-card" *ngIf="activeTab() === 'overview'">
          <div class="overview-head">
            <app-product-image-carousel
              [staticOnly]="true"
              [thumbSize]="56"
              [productId]="p.id"
              [imageIds]="p.images"
              [alt]="p.nom"
            />
            <p class="prod-desc">{{ p.description }}</p>
          </div>
          <dl class="meta-grid">
            <div><dt>SKU</dt><dd class="mono">{{ p.sku }}</dd></div>
            <div><dt>{{ 'workspaces.universalCatalog.col_stock' | translate }}</dt><dd>{{ p.stockTotal }}</dd></div>
            <div><dt>{{ 'workspaces.universalCatalog.col_price' | translate }}</dt><dd class="mono">{{ p.prixVente | number:'1.2-3' }}</dd></div>
            <div *ngIf="p.conditioningSummary"><dt>{{ 'workspaces.stock.nav.composition' | translate }}</dt><dd>{{ p.conditioningSummary }}</dd></div>
          </dl>

          <div class="form-block">
            <label>
              <span>{{ 'workspaces.universalCatalog.col_brand' | translate }}</span>
              <select [(ngModel)]="editBrandId" [disabled]="!config.hasPermission('brands.manage')">
                <option value="">—</option>
                <option *ngFor="let b of brands()" [value]="b.id">{{ b.name }} ({{ b.code }})</option>
              </select>
            </label>

            <div class="sector-checks">
              <span class="field-label">{{ 'workspaces.universalCatalog.col_sectors' | translate }}</span>
              <div class="chip-grid">
                <button
                  *ngFor="let s of allSectors"
                  type="button"
                  class="sector-toggle"
                  [class.active]="editSectors().includes(s)"
                  [disabled]="!config.hasPermission('brands.manage')"
                  (click)="toggleEditSector(s)"
                >
                  {{ sectorLabel(s) }}
                </button>
              </div>
            </div>

            <div class="form-actions" *ngIf="config.hasPermission('brands.manage')">
              <button type="button" class="btn-primary-sm" [disabled]="saving()" (click)="saveOverview(p)">
                {{ 'common.save' | translate }}
              </button>
            </div>
          </div>
        </section>

        <!-- Tab 2: References (OEM / Aftermarket / EAN / Cross-Ref) -->
        <section class="panel-card" *ngIf="activeTab() === 'references'">
          <div class="ref-list" *ngIf="p.enterprise.references.length; else noRefs">
            <div class="ref-item" *ngFor="let r of p.enterprise.references">
              <div class="ref-main">
                <div class="ref-top">
                  <span class="ref-type" [attr.data-type]="r.type">{{ r.type }}</span>
                  <strong class="mono">{{ r.code }}</strong>
                  <span class="primary-pill" *ngIf="r.isPrimary">{{ 'workspaces.universalCatalog.primary' | translate }}</span>
                </div>
                <small>{{ r.brandOrSource }} <span *ngIf="r.notes">· {{ r.notes }}</span></small>
              </div>
              <button
                *ngIf="config.hasPermission('references.manage')"
                type="button"
                class="btn-icon-del"
                (click)="removeReference(p, r)"
                [attr.aria-label]="'common.delete' | translate"
              >
                ×
              </button>
            </div>
          </div>
          <ng-template #noRefs>
            <p class="muted-note">{{ 'workspaces.universalCatalog.no_references' | translate }}</p>
          </ng-template>

          <form class="inline-form" *ngIf="config.hasPermission('references.manage')" (ngSubmit)="submitReference(p)">
            <h4>{{ 'workspaces.universalCatalog.add_reference' | translate }}</h4>
            <div class="form-grid-2">
              <select [(ngModel)]="newRef.type" name="refType">
                <option value="OEM">OEM</option>
                <option value="AFTERMARKET">AFTERMARKET</option>
                <option value="CROSS_REF">CROSS_REF</option>
                <option value="SUPPLIER">SUPPLIER</option>
                <option value="EAN">EAN</option>
                <option value="INTERNAL">INTERNAL</option>
              </select>
              <input type="text" [(ngModel)]="newRef.code" name="refCode" placeholder="04E 115 561 H" required />
              <input type="text" [(ngModel)]="newRef.brandOrSource" name="refSource" [placeholder]="'workspaces.universalCatalog.ref_source' | translate" />
              <input type="text" [(ngModel)]="newRef.notes" name="refNotes" [placeholder]="'workspaces.universalCatalog.notes' | translate" />
            </div>
            <div class="inline-form-foot">
              <label class="chk">
                <input type="checkbox" [(ngModel)]="newRef.isPrimary" name="refPrimary" />
                <span>{{ 'workspaces.universalCatalog.primary' | translate }}</span>
              </label>
              <button type="submit" class="btn-primary-sm" [disabled]="saving() || !newRef.code.trim()">
                {{ 'common.add' | translate }}
              </button>
            </div>
          </form>
        </section>

        <!-- Tab 3: Typed Technical Attributes -->
        <section class="panel-card" *ngIf="activeTab() === 'attributes'">
          <div class="attr-form-grid">
            <label *ngFor="let def of relevantAttributeDefs(p)">
              <span>
                {{ def.label }}
                <small *ngIf="def.unit">({{ def.unit }})</small>
              </span>
              <input
                *ngIf="def.type === 'TEXT'"
                type="text"
                [ngModel]="editAttributes[def.code]"
                (ngModelChange)="editAttributes[def.code] = $event"
                [disabled]="!config.hasPermission('attributes.manage')"
              />
              <input
                *ngIf="def.type === 'NUMBER'"
                type="number"
                step="any"
                [ngModel]="editAttributes[def.code]"
                (ngModelChange)="editAttributes[def.code] = $event"
                [disabled]="!config.hasPermission('attributes.manage')"
              />
              <select
                *ngIf="def.type === 'SELECT'"
                [ngModel]="editAttributes[def.code]"
                (ngModelChange)="editAttributes[def.code] = $event"
                [disabled]="!config.hasPermission('attributes.manage')"
              >
                <option value="">—</option>
                <option *ngFor="let opt of def.options" [value]="opt">{{ opt }}</option>
              </select>
            </label>
          </div>
          <div class="form-actions" *ngIf="config.hasPermission('attributes.manage')">
            <button type="button" class="btn-primary-sm" [disabled]="saving()" (click)="saveProductAttributes(p)">
              {{ 'common.save' | translate }}
            </button>
          </div>
        </section>

        <!-- Tab 4: Vehicle / Machine Compatibility -->
        <section class="panel-card" *ngIf="activeTab() === 'compatibility'">
          <div class="panel-alert info" *ngIf="!config.hasModule('VEHICLE_COMPATIBILITY')">
            {{ 'workspaces.universalCatalog.module_disabled_preserved' | translate }}
          </div>

          <div class="ref-list" *ngIf="p.enterprise.compatibilities.length; else noComp">
            <div class="ref-item" *ngFor="let c of p.enterprise.compatibilities">
              <div class="ref-main">
                <strong>{{ c.make }} {{ c.model }}</strong>
                <small>
                  {{ c.engine }}
                  <span *ngIf="c.yearFrom || c.yearTo"> · {{ c.yearFrom || '?' }}–{{ c.yearTo || '?' }}</span>
                  <span *ngIf="c.notes"> · {{ c.notes }}</span>
                </small>
              </div>
              <button
                *ngIf="config.hasPermission('compatibility.manage') && config.hasModule('VEHICLE_COMPATIBILITY')"
                type="button"
                class="btn-icon-del"
                (click)="removeCompatibility(p, c.id)"
                [attr.aria-label]="'common.delete' | translate"
              >
                ×
              </button>
            </div>
          </div>
          <ng-template #noComp>
            <p class="muted-note">{{ 'workspaces.universalCatalog.no_compatibilities' | translate }}</p>
          </ng-template>

          <form
            class="inline-form"
            *ngIf="config.hasPermission('compatibility.manage') && config.hasModule('VEHICLE_COMPATIBILITY')"
            (ngSubmit)="submitCompatibility(p)"
          >
            <h4>{{ 'workspaces.universalCatalog.add_compatibility' | translate }}</h4>
            <div class="form-grid-2">
              <input type="text" [(ngModel)]="newComp.make" name="compMake" placeholder="Volkswagen" required />
              <input type="text" [(ngModel)]="newComp.model" name="compModel" placeholder="Golf VII" required />
              <input type="text" [(ngModel)]="newComp.engine" name="compEngine" placeholder="1.4 TSI" />
              <input type="number" [(ngModel)]="newComp.yearFrom" name="compFrom" placeholder="2015" />
            </div>
            <div class="inline-form-foot">
              <button type="submit" class="btn-primary-sm" [disabled]="saving() || !newComp.make.trim() || !newComp.model.trim()">
                {{ 'common.add' | translate }}
              </button>
            </div>
          </form>
        </section>

        <div panelFooter class="panel-foot">
          <a class="btn-ghost" [routerLink]="['/app/products', p.id, 'units']">
            {{ 'workspaces.stock.nav.composition' | translate }}
          </a>
          <a class="btn-ghost" [routerLink]="['/app/products', p.id]">
            {{ 'workspaces.universalCatalog.open_product' | translate }}
          </a>
        </div>
      </ng-container>
    </app-smp-detail-panel>
  `,
  styles: [`
    :host { display: grid; gap: 14px; }
    .uc-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .uc-kpi {
      padding: 12px 14px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-md);
      background: var(--smp-surface); box-shadow: var(--smp-shadow-sm); display: grid; gap: 3px;
    }
    .uc-kpi span { font-size: .68rem; font-weight: 750; text-transform: uppercase; letter-spacing: .05em; color: var(--smp-muted); }
    .uc-kpi strong { font-size: 1.4rem; font-weight: 800; color: var(--smp-text); font-variant-numeric: tabular-nums; }
    .uc-kpi.accent strong { color: var(--smp-primary); }

    .brand-select {
      height: 32px; padding: 0 9px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs);
      background: var(--smp-surface-soft); color: var(--smp-text); font: inherit; font-size: .78rem;
    }

    .uc-table-wrap {
      border: 1px solid var(--smp-border); border-radius: var(--smp-radius-md);
      background: var(--smp-surface); box-shadow: var(--smp-shadow-sm); overflow: hidden;
    }
    .uc-row {
      display: grid;
      grid-template-columns: minmax(190px, 1.6fr) minmax(95px, .8fr) minmax(130px, 1fr) minmax(140px, 1.1fr) 90px minmax(110px, .9fr) 82px 20px;
      gap: 10px; align-items: center; padding: 11px 14px;
      border-bottom: 1px solid var(--smp-border-soft); cursor: pointer;
      transition: background var(--smp-transition-fast);
    }
    .uc-row:last-child { border-bottom: none; }
    .uc-row:hover:not(.head) { background: var(--smp-surface-soft); }
    .uc-row.selected { background: var(--smp-primary-soft); box-shadow: inset 3px 0 0 var(--smp-primary); }
    .uc-row.head {
      background: var(--smp-surface-soft); color: var(--smp-muted); font-size: .68rem; font-weight: 750;
      text-transform: uppercase; letter-spacing: .05em; cursor: default; padding-block: 9px;
      border-bottom: 1px solid var(--smp-border);
    }
    .uc-prod { min-width: 0; display: flex; align-items: center; gap: 10px; }
    .uc-prod-copy { min-width: 0; display: grid; gap: 1px; }
    .uc-prod-copy strong { font-size: .86rem; font-weight: 700; color: var(--smp-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .uc-prod-copy small { font-size: .72rem; color: var(--smp-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .uc-brand { font-size: .8rem; font-weight: 650; color: var(--smp-text); }
    .uc-ref { font-size: .78rem; color: var(--smp-primary); font-weight: 650; display: inline-flex; align-items: center; gap: 5px; }
    .uc-ref small { padding: 1px 5px; border-radius: 999px; background: var(--smp-primary-soft); font-size: .66rem; }
    .uc-sectors { display: flex; flex-wrap: wrap; gap: 4px; }
    .sector-tag {
      padding: 2px 7px; border-radius: 999px; font-size: .66rem; font-weight: 700;
      background: var(--smp-primary-soft); color: var(--smp-primary); white-space: nowrap;
    }
    .sector-tag.muted { background: var(--smp-muted-soft); color: var(--smp-muted); }
    .uc-specs { display: flex; flex-wrap: wrap; gap: 4px; font-size: .72rem; color: var(--smp-muted); font-weight: 600; }
    .uc-stock { display: grid; font-size: .82rem; font-variant-numeric: tabular-nums; }
    .uc-stock small { font-size: .68rem; color: var(--smp-muted); }
    .uc-price { font-size: .8rem; font-weight: 700; font-variant-numeric: tabular-nums; }
    .col-num { text-align: end; }
    .row-arrow { color: var(--smp-muted); font-size: 1.15rem; text-align: end; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }

    /* Panel */
    .panel-link {
      height: 30px; padding: 0 10px; display: inline-flex; align-items: center;
      border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs);
      background: var(--smp-surface-soft); color: var(--smp-primary);
      font-size: .74rem; font-weight: 700; text-decoration: none; white-space: nowrap;
    }
    .tab-strip { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: var(--smp-radius-sm); background: var(--smp-surface); border: 1px solid var(--smp-border); }
    .tab-strip button {
      flex: 1 1 auto; height: 32px; padding: 0 10px; border: none; border-radius: var(--smp-radius-xs);
      background: transparent; color: var(--smp-muted); font: inherit; font-size: .76rem; font-weight: 700; cursor: pointer;
    }
    .tab-strip button.active { background: var(--smp-primary); color: #fff; }
    .panel-card { padding: 14px; border-radius: var(--smp-radius-md); border: 1px solid var(--smp-border); background: var(--smp-surface); display: grid; gap: 12px; }
    .overview-head { display: flex; align-items: flex-start; gap: 12px; }
    .prod-desc { margin: 0; font-size: .84rem; color: var(--smp-text-secondary); line-height: 1.45; }
    .meta-grid { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .meta-grid dt { font-size: .68rem; font-weight: 700; text-transform: uppercase; color: var(--smp-muted); }
    .meta-grid dd { margin: 2px 0 0; font-size: .84rem; font-weight: 650; color: var(--smp-text); }

    .form-block, .inline-form { display: grid; gap: 10px; padding-top: 10px; border-top: 1px solid var(--smp-border-soft); }
    .inline-form h4 { margin: 0; font-size: .76rem; font-weight: 750; text-transform: uppercase; color: var(--smp-muted); }
    .form-block label, .attr-form-grid label { display: grid; gap: 4px; font-size: .74rem; font-weight: 700; color: var(--smp-muted); }
    .form-block select, .attr-form-grid input, .attr-form-grid select, .inline-form input, .inline-form select {
      height: 34px; padding: 0 9px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs);
      background: var(--smp-surface-soft); color: var(--smp-text); font: inherit; font-size: .82rem;
    }
    .field-label { font-size: .74rem; font-weight: 700; color: var(--smp-muted); display: block; margin-bottom: 6px; }
    .chip-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .sector-toggle {
      height: 30px; padding: 0 11px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs);
      background: var(--smp-surface-soft); color: var(--smp-text-secondary); font: inherit; font-size: .75rem; font-weight: 650; cursor: pointer;
    }
    .sector-toggle.active { background: var(--smp-primary); border-color: var(--smp-primary); color: #fff; }
    .form-grid-2, .attr-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .form-actions, .inline-form-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
    .inline-form-foot { justify-content: space-between; }
    .chk { display: inline-flex; align-items: center; gap: 6px; font-size: .76rem; color: var(--smp-text-secondary); }

    .ref-list { display: grid; gap: 7px; }
    .ref-item {
      display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; align-items: center;
      padding: 9px 11px; border-radius: var(--smp-radius-sm); background: var(--smp-surface-soft); border: 1px solid var(--smp-border-soft);
    }
    .ref-main { display: grid; gap: 2px; min-width: 0; }
    .ref-top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .ref-type { padding: 2px 6px; border-radius: 4px; font-size: .64rem; font-weight: 800; background: var(--smp-muted-soft); color: var(--smp-text-secondary); }
    .ref-type[data-type="OEM"] { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .ref-type[data-type="AFTERMARKET"] { background: var(--smp-success-soft); color: var(--smp-success); }
    .primary-pill { padding: 1px 6px; border-radius: 999px; font-size: .64rem; font-weight: 700; background: var(--smp-warning-soft); color: var(--smp-warning-deep); }
    .ref-main small { font-size: .72rem; color: var(--smp-muted); }
    .btn-icon-del { width: 26px; height: 26px; border: 1px solid var(--smp-danger-border); border-radius: 6px; background: var(--smp-danger-soft); color: var(--smp-danger); font-weight: 800; cursor: pointer; }
    .btn-primary-sm { height: 32px; padding: 0 13px; border: 1px solid var(--smp-primary); border-radius: var(--smp-radius-xs); background: var(--smp-primary); color: #fff; font-size: .76rem; font-weight: 700; cursor: pointer; }
    .btn-primary-sm:disabled { opacity: .5; cursor: not-allowed; }
    .btn-ghost { height: 30px; padding: 0 11px; display: inline-flex; align-items: center; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs); background: var(--smp-surface); color: var(--smp-text); font-size: .76rem; font-weight: 650; text-decoration: none; }
    .panel-foot { display: flex; justify-content: flex-end; gap: 8px; }
    .muted-note { margin: 0; font-size: .8rem; color: var(--smp-muted); }
    .panel-alert { padding: 8px 11px; border-radius: var(--smp-radius-sm); font-size: .78rem; font-weight: 650; border: 1px solid transparent; }
    .panel-alert.error { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: var(--smp-danger-border); }
    .panel-alert.success { background: var(--smp-success-soft); color: var(--smp-success); border-color: var(--smp-success-border); }
    .panel-alert.info { background: var(--smp-primary-soft); color: var(--smp-primary); border-color: color-mix(in srgb, var(--smp-primary) 25%, transparent); }

    :host-context(html[dir="rtl"]) .uc-row.selected { box-shadow: inset -3px 0 0 var(--smp-primary); }
    :host-context(html[dir="rtl"]) .row-arrow { transform: scaleX(-1); }

    @media (max-width: 1180px) {
      .uc-row, .uc-row.head { grid-template-columns: minmax(170px, 1.5fr) minmax(90px, .8fr) minmax(120px, 1fr) minmax(120px, 1fr) 82px 20px; }
      .uc-row > .uc-specs, .uc-row > .uc-stock, .uc-row.head > span:nth-child(5), .uc-row.head > span:nth-child(6) { display: none; }
    }
    @media (max-width: 820px) {
      .uc-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .uc-row.head { display: none; }
      .uc-row:not(.head) { grid-template-columns: 1fr; gap: 6px; }
      .col-num { text-align: start; }
      .form-grid-2, .attr-form-grid, .meta-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class ProductUniversalCatalogPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly config = inject(EnterpriseConfigService);

  readonly allSectors = ALL_SECTORS;
  readonly products = signal<UniversalProductRecord[]>([]);
  readonly brands = signal<CatalogBrand[]>([]);
  readonly attributeDefs = signal<AttributeDefinition[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);

  readonly search = signal('');
  readonly sectorFilter = signal('ALL');
  readonly brandFilter = signal('ALL');
  readonly selectedProductId = signal<string | null>(null);
  readonly activeTab = signal<DetailTab>('overview');
  readonly panelMessage = signal<string | null>(null);
  readonly panelError = signal<string | null>(null);

  editBrandId = '';
  readonly editSectors = signal<string[]>([]);
  editAttributes: Record<string, string | number | boolean> = {};

  newRef: { type: ProductReferenceEntry['type']; code: string; brandOrSource: string; isPrimary: boolean; notes: string } = {
    type: 'OEM',
    code: '',
    brandOrSource: '',
    isPrimary: false,
    notes: '',
  };

  newComp = { make: '', model: '', engine: '', yearFrom: null as number | null };

  readonly selectedProduct = computed(() =>
    this.products().find((p) => p.id === this.selectedProductId()) ?? null,
  );

  readonly totalReferences = computed(() =>
    this.products().reduce((sum, p) => sum + p.enterprise.referenceCount, 0),
  );
  readonly totalAttributes = computed(() =>
    this.products().reduce((sum, p) => sum + p.enterprise.attributeCount, 0),
  );

  readonly sectorOptions = computed<SmpFilterOption[]>(() => [
    { value: 'ALL', label: this.translate.instant('workspaces.universalCatalog.all_sectors') },
    ...ALL_SECTORS.map((s) => ({ value: s, label: this.sectorLabel(s) })),
  ]);

  ngOnInit(): void {
    this.config.ensureLoaded();
    this.loadMeta();
    this.loadProducts();
  }

  loadMeta(): void {
    this.config.listBrands().subscribe({ next: (b) => this.brands.set(b), error: () => {} });
    this.config.listAttributes().subscribe({ next: (a) => this.attributeDefs.set(a), error: () => {} });
  }

  loadProducts(): void {
    this.loading.set(true);
    this.config.listUniversalProducts({
      search: this.search(),
      sector: this.sectorFilter(),
      brandId: this.brandFilter(),
    }).subscribe({
      next: (list) => {
        this.products.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  onSearch(val: string): void {
    this.search.set(val);
    this.loadProducts();
  }

  onSectorChange(val: string): void {
    this.sectorFilter.set(val);
    this.loadProducts();
  }

  onBrandFilter(val: string): void {
    this.brandFilter.set(val);
    this.loadProducts();
  }

  openProduct(p: UniversalProductRecord): void {
    this.selectedProductId.set(p.id);
    this.activeTab.set('overview');
    this.panelMessage.set(null);
    this.panelError.set(null);
    this.syncEditBuffers(p);
  }

  closePanel(): void {
    this.selectedProductId.set(null);
  }

  toggleEditSector(sector: string): void {
    this.editSectors.update((curr) =>
      curr.includes(sector) ? curr.filter((s) => s !== sector) : [...curr, sector],
    );
  }

  relevantAttributeDefs(p: UniversalProductRecord): AttributeDefinition[] {
    const sectors = new Set(p.enterprise.sectors);
    const all = this.attributeDefs();
    if (!sectors.size) return all;
    const sorted = [...all].sort((a, b) => {
      const aMatch = a.sector === 'COMMON' || sectors.has(a.sector) ? 0 : 1;
      const bMatch = b.sector === 'COMMON' || sectors.has(b.sector) ? 0 : 1;
      return aMatch - bMatch;
    });
    return sorted;
  }

  saveOverview(p: UniversalProductRecord): void {
    this.saving.set(true);
    this.clearAlerts();
    this.config.updateProductBrandAndSectors(p.id, this.editBrandId, this.editSectors()).subscribe({
      next: (updated) => {
        this.patchProduct(updated);
        this.panelMessage.set(this.translate.instant('workspaces.universalCatalog.saved_ok'));
        this.saving.set(false);
      },
      error: (err) => this.handleError(err),
    });
  }

  submitReference(p: UniversalProductRecord): void {
    if (!this.newRef.code.trim()) return;
    this.saving.set(true);
    this.clearAlerts();
    this.config.addReference(p.id, { ...this.newRef, code: this.newRef.code.trim() }).subscribe({
      next: (updated) => {
        this.patchProduct(updated);
        this.newRef = { type: 'OEM', code: '', brandOrSource: '', isPrimary: false, notes: '' };
        this.panelMessage.set(this.translate.instant('workspaces.universalCatalog.saved_ok'));
        this.saving.set(false);
      },
      error: (err) => this.handleError(err),
    });
  }

  removeReference(p: UniversalProductRecord, ref: ProductReferenceEntry): void {
    this.saving.set(true);
    this.clearAlerts();
    this.config.deleteReference(p.id, ref.id).subscribe({
      next: (updated) => {
        this.patchProduct(updated);
        this.saving.set(false);
      },
      error: (err) => this.handleError(err),
    });
  }

  saveProductAttributes(p: UniversalProductRecord): void {
    this.saving.set(true);
    this.clearAlerts();
    this.config.saveAttributes(p.id, this.editAttributes).subscribe({
      next: (updated) => {
        this.patchProduct(updated);
        this.panelMessage.set(this.translate.instant('workspaces.universalCatalog.saved_ok'));
        this.saving.set(false);
      },
      error: (err) => this.handleError(err),
    });
  }

  submitCompatibility(p: UniversalProductRecord): void {
    if (!this.newComp.make.trim() || !this.newComp.model.trim()) return;
    this.saving.set(true);
    this.clearAlerts();
    this.config.addCompatibility(p.id, {
      make: this.newComp.make.trim(),
      model: this.newComp.model.trim(),
      engine: this.newComp.engine.trim(),
      yearFrom: this.newComp.yearFrom,
      yearTo: null,
      notes: '',
    }).subscribe({
      next: (updated) => {
        this.patchProduct(updated);
        this.newComp = { make: '', model: '', engine: '', yearFrom: null };
        this.panelMessage.set(this.translate.instant('workspaces.universalCatalog.saved_ok'));
        this.saving.set(false);
      },
      error: (err) => this.handleError(err),
    });
  }

  removeCompatibility(p: UniversalProductRecord, compId: string): void {
    this.saving.set(true);
    this.clearAlerts();
    this.config.deleteCompatibility(p.id, compId).subscribe({
      next: (updated) => {
        this.patchProduct(updated);
        this.saving.set(false);
      },
      error: (err) => this.handleError(err),
    });
  }

  sectorLabel(sector: string): string {
    return this.translate.instant(`workspaces.enterpriseConfig.profile_${sector.toLowerCase()}`);
  }

  readonly trackById = (_i: number, p: UniversalProductRecord) => p.id;

  private syncEditBuffers(p: UniversalProductRecord): void {
    this.editBrandId = p.enterprise.brandId ?? '';
    this.editSectors.set([...p.enterprise.sectors]);
    this.editAttributes = { ...(p.enterprise.attributeMap ?? {}) };
  }

  private patchProduct(updated: UniversalProductRecord): void {
    this.products.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
    this.syncEditBuffers(updated);
  }

  private clearAlerts(): void {
    this.panelMessage.set(null);
    this.panelError.set(null);
  }

  private handleError(err: { error?: { error?: string } }): void {
    this.panelError.set(err?.error?.error ?? this.translate.instant('common.error'));
    this.saving.set(false);
  }
}
