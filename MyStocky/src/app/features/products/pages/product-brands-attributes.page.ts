import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  AttributeDefinition,
  CatalogBrand,
  EnterpriseConfigService,
} from '../../../core/services/enterprise-config.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';

@Component({
  selector: 'app-product-brands-attributes-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, PageHeaderComponent],
  template: `
    <app-page-header
      [eyebrow]="'workspaces.brands.eyebrow' | translate"
      [title]="'workspaces.brands.title' | translate"
      [description]="'workspaces.brands.desc' | translate"
    >
      <a class="smp-action-primary" routerLink="/app/products/universal">
        {{ 'workspaces.stock.nav.universalCatalog' | translate }}
      </a>
    </app-page-header>

    <div class="ba-alert error" *ngIf="error() as err">{{ err }}</div>
    <div class="ba-alert success" *ngIf="feedback() as msg">{{ msg }}</div>

    <div class="ba-grid">
      <!-- Brands column -->
      <section class="ba-card">
        <header class="ba-head">
          <div>
            <h2>{{ 'workspaces.brands.brands_title' | translate }}</h2>
            <span>{{ brands().length }}</span>
          </div>
        </header>

        <div class="ba-list">
          <div class="ba-item" *ngFor="let b of brands()">
            <div>
              <strong>{{ b.name }}</strong>
              <small class="mono">{{ b.code }} · {{ b.country }} · {{ b.sector }}</small>
            </div>
            <span class="ba-count">{{ b.productCount ?? 0 }} prod.</span>
          </div>
        </div>

        <form class="ba-form" *ngIf="config.hasPermission('brands.manage')" (ngSubmit)="addBrand()">
          <h3>{{ 'workspaces.brands.add_brand' | translate }}</h3>
          <div class="ba-form-grid">
            <input type="text" [(ngModel)]="newBrand.name" name="bName" [placeholder]="'workspaces.brands.name' | translate" required />
            <input type="text" [(ngModel)]="newBrand.code" name="bCode" placeholder="CODE" required />
            <input type="text" [(ngModel)]="newBrand.country" name="bCountry" placeholder="TN / DE" maxlength="4" />
            <select [(ngModel)]="newBrand.sector" name="bSector">
              <option value="COMMON">COMMON</option>
              <option value="QUINCAILLERIE">QUINCAILLERIE</option>
              <option value="AUTOMOTIVE">AUTOMOTIVE</option>
              <option value="INDUSTRIAL">INDUSTRIAL</option>
              <option value="CONSTRUCTION">CONSTRUCTION</option>
            </select>
          </div>
          <button type="submit" class="btn-primary-sm" [disabled]="!newBrand.name.trim() || !newBrand.code.trim()">
            {{ 'common.add' | translate }}
          </button>
        </form>
      </section>

      <!-- Technical Attributes Dictionary column -->
      <section class="ba-card">
        <header class="ba-head">
          <div>
            <h2>{{ 'workspaces.brands.attributes_title' | translate }}</h2>
            <span>{{ attributes().length }}</span>
          </div>
        </header>

        <div class="ba-list">
          <div class="ba-item" *ngFor="let a of attributes()">
            <div>
              <strong>{{ a.label }}</strong>
              <small class="mono">{{ a.code }} · {{ a.type }}<span *ngIf="a.unit"> ({{ a.unit }})</span> · {{ a.sector }}</small>
            </div>
            <span class="ba-type">{{ a.type }}</span>
          </div>
        </div>

        <form class="ba-form" *ngIf="config.hasPermission('attributes.manage')" (ngSubmit)="addAttribute()">
          <h3>{{ 'workspaces.brands.add_attribute' | translate }}</h3>
          <div class="ba-form-grid">
            <input type="text" [(ngModel)]="newAttr.label" name="aLabel" [placeholder]="'workspaces.brands.attr_label' | translate" required />
            <input type="text" [(ngModel)]="newAttr.code" name="aCode" placeholder="THREAD_PITCH" required />
            <select [(ngModel)]="newAttr.type" name="aType">
              <option value="TEXT">TEXT</option>
              <option value="NUMBER">NUMBER</option>
              <option value="SELECT">SELECT</option>
            </select>
            <input type="text" [(ngModel)]="newAttr.unit" name="aUnit" placeholder="mm, bar, kg..." />
            <select [(ngModel)]="newAttr.sector" name="aSector">
              <option value="COMMON">COMMON</option>
              <option value="QUINCAILLERIE">QUINCAILLERIE</option>
              <option value="AUTOMOTIVE">AUTOMOTIVE</option>
              <option value="INDUSTRIAL">INDUSTRIAL</option>
              <option value="CONSTRUCTION">CONSTRUCTION</option>
            </select>
            <input *ngIf="newAttr.type === 'SELECT'" type="text" [(ngModel)]="newAttrOptions" name="aOpts" placeholder="opt1, opt2, opt3" />
          </div>
          <button type="submit" class="btn-primary-sm" [disabled]="!newAttr.label.trim() || !newAttr.code.trim()">
            {{ 'common.add' | translate }}
          </button>
        </form>
      </section>
    </div>
  `,
  styles: [`
    :host { display: grid; gap: 14px; }
    .ba-alert { padding: 9px 12px; border-radius: var(--smp-radius-sm); font-size: .8rem; font-weight: 650; border: 1px solid transparent; }
    .ba-alert.error { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: var(--smp-danger-border); }
    .ba-alert.success { background: var(--smp-success-soft); color: var(--smp-success); border-color: var(--smp-success-border); }
    .ba-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
    .ba-card {
      padding: 16px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-md);
      background: var(--smp-surface); box-shadow: var(--smp-shadow-sm); display: grid; gap: 12px;
    }
    .ba-head > div { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .ba-head h2 { margin: 0; font-size: .96rem; font-weight: 750; color: var(--smp-text); }
    .ba-head span { padding: 2px 8px; border-radius: 999px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .72rem; font-weight: 800; }
    .ba-list { display: grid; gap: 6px; max-height: 360px; overflow-y: auto; }
    .ba-item {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 9px 11px; border-radius: var(--smp-radius-sm); background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border-soft);
    }
    .ba-item strong { display: block; font-size: .84rem; color: var(--smp-text); }
    .ba-item small { font-size: .7rem; color: var(--smp-muted); }
    .ba-count, .ba-type {
      padding: 2px 7px; border-radius: var(--smp-radius-xs); background: var(--smp-muted-soft);
      color: var(--smp-text-secondary); font-size: .7rem; font-weight: 750; white-space: nowrap;
    }
    .ba-form { display: grid; gap: 8px; padding-top: 10px; border-top: 1px solid var(--smp-border-soft); }
    .ba-form h3 { margin: 0; font-size: .76rem; text-transform: uppercase; letter-spacing: .04em; color: var(--smp-muted); }
    .ba-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
    .ba-form input, .ba-form select {
      height: 34px; padding: 0 9px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs);
      background: var(--smp-surface-soft); color: var(--smp-text); font: inherit; font-size: .82rem;
    }
    .btn-primary-sm { justify-self: end; height: 32px; padding: 0 14px; border: 1px solid var(--smp-primary); border-radius: var(--smp-radius-xs); background: var(--smp-primary); color: #fff; font-size: .78rem; font-weight: 700; cursor: pointer; }
    .btn-primary-sm:disabled { opacity: .5; cursor: not-allowed; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    @media (max-width: 960px) { .ba-grid { grid-template-columns: 1fr; } }
  `],
})
export class ProductBrandsAttributesPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly config = inject(EnterpriseConfigService);

  readonly brands = signal<CatalogBrand[]>([]);
  readonly attributes = signal<AttributeDefinition[]>([]);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  newBrand = { name: '', code: '', country: 'TN', sector: 'COMMON' };
  newAttr: { label: string; code: string; type: 'TEXT' | 'NUMBER' | 'SELECT' | 'BOOLEAN'; unit: string; sector: string } = {
    label: '',
    code: '',
    type: 'TEXT',
    unit: '',
    sector: 'COMMON',
  };
  newAttrOptions = '';

  ngOnInit(): void {
    this.config.ensureLoaded();
    this.load();
  }

  load(): void {
    this.config.listBrands().subscribe({ next: (b) => this.brands.set(b), error: () => {} });
    this.config.listAttributes().subscribe({ next: (a) => this.attributes.set(a), error: () => {} });
  }

  addBrand(): void {
    this.clear();
    this.config.createBrand(this.newBrand).subscribe({
      next: (created) => {
        this.brands.update((l) => [...l, created]);
        this.newBrand = { name: '', code: '', country: 'TN', sector: 'COMMON' };
        this.feedback.set(this.translate.instant('workspaces.universalCatalog.saved_ok'));
      },
      error: (err) => this.error.set(err?.error?.error ?? this.translate.instant('common.error')),
    });
  }

  addAttribute(): void {
    this.clear();
    const options = this.newAttr.type === 'SELECT'
      ? this.newAttrOptions.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    this.config.createAttribute({ ...this.newAttr, options }).subscribe({
      next: (created) => {
        this.attributes.update((l) => [...l, created]);
        this.newAttr = { label: '', code: '', type: 'TEXT', unit: '', sector: 'COMMON' };
        this.newAttrOptions = '';
        this.feedback.set(this.translate.instant('workspaces.universalCatalog.saved_ok'));
      },
      error: (err) => this.error.set(err?.error?.error ?? this.translate.instant('common.error')),
    });
  }

  private clear(): void {
    this.error.set(null);
    this.feedback.set(null);
  }
}
