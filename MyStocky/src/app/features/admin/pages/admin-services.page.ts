import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { StatusBadgeComponent, type StatusTone } from '../../../shared/ui/status-badge.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { ToastService } from '../../../core/services/toast.service';
import { ServiceRegistry } from '../../invoices/services/service-registry.service';
import { ServiceConfigRepository } from '../../invoices/data/service-config.repository';
import { ServiceConfigIntentFactory } from '../services/service-config-intent.factory';
import { ServiceConfigStore } from '../services/service-config-store.service';
import { ServiceConfig } from '../../invoices/models/service-config.model';

@Component({
  selector: 'app-admin-services-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, KpiCardComponent, TranslatePipe, StatusBadgeComponent, SkeletonListComponent, ErrorStateComponent],
  template: `
    <app-page-header
      [eyebrow]="'admin.services.eyebrow' | translate"
      [title]="'admin.services.title' | translate"
      [description]="'admin.services.description' | translate"
    >
      <button class="smp-action-primary" type="button" (click)="save()" [disabled]="saving() || !changed() || loading()">
        {{ saving() ? ('admin.services.saving_btn' | translate) : ('admin.services.save_btn' | translate) }}
      </button>
    </app-page-header>

    <app-error-state
      *ngIf="error() as err"
      [title]="'admin.services.error_title' | translate"
      [description]="err"
      [retryLabel]="'admin.services.retry_btn' | translate"
      (retry)="load()"
    />

    <section class="services-kpi-row" *ngIf="!error()">
      <app-kpi-card
        [label]="'admin.services.kpi_total' | translate"
        value="{{ total() }}"
        [hint]="'admin.services.kpi_total_hint' | translate"
        tone="primary"
      />
      <app-kpi-card
        [label]="'admin.services.kpi_active' | translate"
        value="{{ active() }}"
        [hint]="'admin.services.kpi_active_hint' | translate"
        tone="success"
      />
      <app-kpi-card
        [label]="'admin.services.kpi_billable' | translate"
        value="{{ billable() }}"
        [hint]="'admin.services.kpi_billable_hint' | translate"
        tone="violet"
      />
    </section>

    <section class="services-list">
      <app-skeleton-list *ngIf="loading()" variant="card" [rows]="6" />

      <ng-container *ngIf="!loading() && !error()">
        <article class="smp-card" *ngFor="let svc of services(); trackBy: trackByType">
          <div class="service-row">
            <div class="service-info">
              <img [src]="svc.icon" [alt]="svc.labelKey | translate" class="service-icon" />
              <div>
                <strong>{{ svc.labelKey | translate }}</strong>
                <small class="service-meta">
                  <app-status-badge [label]="svc.config.isActive ? ('admin.services.status_active' | translate) : ('admin.services.status_inactive' | translate)" [tone]="svc.config.isActive ? 'success' : 'secondary'" />
                  <span>{{ 'admin.services.unit' | translate }}: {{ svc.unit }}</span>
                </small>
              </div>
            </div>
            <div class="service-toggles">
              <label class="toggle-row" [class.active]="svc.config.isActive">
                <span class="toggle-label">{{ 'admin.services.active_label' | translate }}</span>
                <span class="smp-toggle" [class.on]="svc.config.isActive" (click)="toggleActive(svc.type, !svc.config.isActive)" role="switch" [attr.aria-checked]="svc.config.isActive" tabindex="0" (keydown.enter)="toggleActive(svc.type, !svc.config.isActive)">
                  <span class="smp-toggle-knob"></span>
                </span>
              </label>
              <label class="toggle-row" [class.disabled]="!svc.config.isActive">
                <span class="toggle-label">{{ 'admin.services.billable_label' | translate }}</span>
                <span class="smp-toggle" [class.on]="svc.config.isBillable" (click)="toggleBillable(svc.type, !svc.config.isBillable)" role="switch" [attr.aria-checked]="svc.config.isBillable" tabindex="0" (keydown.enter)="toggleBillable(svc.type, !svc.config.isBillable)">
                  <span class="smp-toggle-knob"></span>
                </span>
              </label>
              <label class="toggle-row" [class.disabled]="!svc.config.isActive">
                <span class="toggle-label">{{ 'admin.services.tax_label' | translate }}</span>
                <span class="smp-toggle" [class.on]="svc.config.taxApplicable" (click)="toggleTax(svc.type, !svc.config.taxApplicable)" role="switch" [attr.aria-checked]="svc.config.taxApplicable" tabindex="0" (keydown.enter)="toggleTax(svc.type, !svc.config.taxApplicable)">
                  <span class="smp-toggle-knob"></span>
                </span>
              </label>
              <label class="toggle-row" [class.disabled]="!svc.config.isActive">
                <span class="toggle-label">{{ 'admin.services.mandatory_label' | translate }}</span>
                <span class="smp-toggle" [class.on]="svc.config.mandatory" (click)="toggleMandatory(svc.type, !svc.config.mandatory)" role="switch" [attr.aria-checked]="svc.config.mandatory" tabindex="0" (keydown.enter)="toggleMandatory(svc.type, !svc.config.mandatory)">
                  <span class="smp-toggle-knob"></span>
                </span>
              </label>
            </div>
          </div>
        </article>
      </ng-container>
    </section>

    <div class="save-footer" *ngIf="!loading() && !error() && changed()">
      <button class="smp-action-secondary" type="button" (click)="discard()" [disabled]="saving()">
        {{ 'admin.services.cancel' | translate }}
      </button>
      <button class="smp-action-primary" type="button" (click)="save()" [disabled]="saving()">
        {{ saving() ? ('admin.services.saving_btn' | translate) : ('admin.services.save_btn' | translate) }}
      </button>
    </div>
  `,
  styles: [`
    .services-kpi-row { display: flex; gap: 1rem; margin-bottom: 1.5rem; }
    .services-kpi-row app-kpi-card { flex: 1; }
    .services-list { display: flex; flex-direction: column; gap: 1rem; }
    .service-row { display: flex; justify-content: space-between; align-items: stretch; gap: 1.5rem; flex-wrap: wrap; }
    .service-info { display: flex; align-items: center; gap: 1rem; min-width: 220px; }
    .service-info .service-icon { width: 48px; height: 48px; object-fit: contain; }
    .service-info strong { display: block; font-size: 1.1rem; }
    .service-meta { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.25rem; color: var(--smp-text-secondary, #94A3B8); font-size: 0.85rem; flex-wrap: wrap; }
    .service-toggles { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
    .toggle-row { display: flex; flex-direction: column; align-items: center; gap: 0.35rem; cursor: pointer; min-width: 88px; padding: 0.5rem 0.35rem; border-radius: 12px; transition: background 0.15s; }
    .toggle-row:hover:not(.disabled) { background: var(--smp-surface-soft, #F1F5F9); }
    .toggle-row.disabled { opacity: 0.35; pointer-events: none; }
    .toggle-label { font-size: 0.7rem; color: var(--smp-text-secondary, #94A3B8); text-transform: uppercase; letter-spacing: 0.4px; text-align: center; word-break: break-word; max-width: 88px; }
    :host-context(html[dir="rtl"]) .toggle-row { min-width: 100px; }
    :host-context(html[dir="rtl"]) .toggle-label { max-width: 100px; }
    .smp-toggle { position: relative; display: inline-block; width: 38px; height: 20px; background: var(--smp-border, #334155); border-radius: 10px; transition: background 0.2s; cursor: pointer; flex-shrink: 0; }
    .smp-toggle.on { background: var(--smp-primary, #3B82F6); }
    .smp-toggle-knob { position: absolute; top: 2px; inset-inline-start: 2px; width: 16px; height: 16px; background: white; border-radius: 50%; transition: transform 0.2s; }
    .smp-toggle.on .smp-toggle-knob { transform: translateX(18px); }
    :host-context(html[dir="rtl"]) .smp-toggle.on .smp-toggle-knob { transform: translateX(-18px); }
    .save-footer { display: flex; gap: 1rem; justify-content: flex-end; padding: 1rem 0; margin-top: 1rem; border-top: 1px solid var(--smp-border, #334155); }
    :host-context(html[dir="rtl"]) .service-info { flex-direction: row-reverse; }

    @media(max-width:860px){ .service-row { flex-direction: column; } .service-toggles { justify-content: center; } .services-kpi-row { flex-wrap: wrap; } .services-kpi-row app-kpi-card { min-width: 200px; } }
  `],
})
export class AdminServicesPage implements OnInit {
  protected readonly store = inject(ServiceConfigStore);
  private readonly registry = inject(ServiceRegistry);
  private readonly configRepo = inject(ServiceConfigRepository);
  private readonly serviceConfigIntentFactory = inject(ServiceConfigIntentFactory);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly saving = signal(false);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly draftConfigs = signal<ServiceConfig[]>([]);

  readonly services = computed(() => {
    const configs = this.draftConfigs();
    return this.registry.getAll().map((svc) => ({
      ...svc,
      config: configs.find((c) => c.serviceType === svc.type) ?? svc.config,
    }));
  });

  readonly total = computed(() => this.services().length);
  readonly active = computed(() => this.services().filter((s) => s.config.isActive).length);
  readonly billable = computed(() => this.services().filter((s) => s.config.isActive && s.config.isBillable).length);
  readonly changed = computed(() => {
    const originals = this.registry.configs();
    const drafts = this.draftConfigs();
    if (originals.length !== drafts.length) return true;
    return drafts.some((d) => {
      const o = originals.find((c) => c.serviceType === d.serviceType);
      return !o || o.isActive !== d.isActive || o.isBillable !== d.isBillable || o.taxApplicable !== d.taxApplicable || o.mandatory !== d.mandatory;
    });
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.configRepo.listByQuery({ page: 0, pageSize: 50 }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (page) => {
        this.registry.configs.set(this.cloneConfigs(page.content));
        this.registry.loaded.set(true);
        this.draftConfigs.set(this.cloneConfigs(page.content));
      },
      error: () => {
        this.error.set(this.translate.instant('admin.services.load_error'));
        const fallback = this.registry.getAll().map((svc) => svc.config);
        this.draftConfigs.set(this.cloneConfigs(fallback));
      },
    });
  }

  toggleActive(type: string, value: boolean): void {
    this.updateDraft(type, (config) => ({ ...config, isActive: value, isBillable: value ? config.isBillable : false }));
  }

  toggleBillable(type: string, value: boolean): void {
    this.updateDraft(type, (config) => ({ ...config, isBillable: value }));
  }

  toggleTax(type: string, value: boolean): void {
    this.updateDraft(type, (config) => ({ ...config, taxApplicable: value }));
  }

  toggleMandatory(type: string, value: boolean): void {
    this.updateDraft(type, (config) => ({ ...config, mandatory: value }));
  }

  save(): void {
    this.saving.set(true);
    this.error.set(null);
    this.serviceConfigIntentFactory.save(this.draftConfigs());
    this.configRepo.save(this.draftConfigs()).pipe(
      finalize(() => this.saving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (saved) => {
        this.registry.configs.set(this.cloneConfigs(saved));
        this.registry.loaded.set(true);
        this.draftConfigs.set(this.cloneConfigs(saved));
        this.toast.success(this.translate.instant('admin.services.saved_msg'));
      },
      error: (err) => {
        const msg = err?.error?.error || err?.error?.message || err?.message || this.translate.instant('admin.services.save_error');
        this.toast.error(msg);
      },
    });
  }

  discard(): void {
    this.draftConfigs.set(this.cloneConfigs(this.registry.configs()));
  }

  trackByType(_index: number, svc: { type: string }): string {
    return svc.type;
  }

  private updateDraft(type: string, updater: (config: ServiceConfig) => ServiceConfig): void {
    this.draftConfigs.update((configs) => {
      const existing = configs.find((c) => c.serviceType === type) ?? this.registry.get(type).config;
      const updated = updater({ ...existing, serviceType: type });
      const found = configs.some((c) => c.serviceType === type);
      if (!found) return [...configs, updated];
      return configs.map((c) => c.serviceType === type ? updated : c);
    });
  }

  private cloneConfigs(configs: ServiceConfig[]): ServiceConfig[] {
    return configs.map((config) => ({ ...config }));
  }
}
