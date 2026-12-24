import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PageHeaderComponent } from '@shared/ui/page-header.component';
import { ToastService } from '@core/services/toast.service';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { InventoryScope } from '../../models/inventory-scope.enum';
import { LocationSelectorComponent } from '@shared/business-selectors/location-selector/location-selector.component';
import { SmpButtonComponent } from '@shared/ui/smp-button.component';

@Component({
  selector: 'app-inventory-session-create',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, PageHeaderComponent, LocationSelectorComponent, SmpButtonComponent],
  template: `
    <app-page-header
      [title]="'inventory.session.create.title' | translate"
      [description]="'inventory.session.create.desc' | translate"
    />

    <div class="create-wizard">
      <nav class="wizard-progress" [attr.aria-label]="'common.progress' | translate">
        <p>{{ 'common.step_of' | translate: { current: currentStep() + 1, total: wizardSteps.length } }}</p>
        <ol class="wizard-steps">
          @for (step of wizardSteps; track step; let i = $index) {
            <li [class.active]="currentStep() === i" [class.completed]="currentStep() > i"
              [attr.aria-current]="currentStep() === i ? 'step' : null">
              <span class="wizard-marker">{{ i + 1 }}</span><span>{{ step | translate }}</span>
            </li>
          }
        </ol>
        <div class="wizard-meter" role="progressbar" [attr.aria-label]="'common.progress' | translate"
          [attr.aria-valuemin]="1" [attr.aria-valuemax]="wizardSteps.length" [attr.aria-valuenow]="currentStep() + 1"
          [attr.aria-valuetext]="'common.step_of' | translate: { current: currentStep() + 1, total: wizardSteps.length }">
          <span [style.width.%]="((currentStep() + 1) / wizardSteps.length) * 100"></span>
        </div>
      </nav>

      <div class="wizard-step" *ngIf="currentStep() === 0">
        <div class="step-header">
          <span class="step-number">1</span>
          <div class="step-text">
            <h3>{{ 'inventory.session.create.scope_label' | translate }}</h3>
            <p>{{ 'inventory.session.create.scope_desc' | translate }}</p>
          </div>
        </div>

        <div class="scope-cards" role="group" [attr.aria-label]="'inventory.session.create.scope_label' | translate">
          <button
            type="button"
            class="scope-card"
            [class.selected]="selectedScope === InventoryScope.FULL"
            [attr.aria-pressed]="selectedScope === InventoryScope.FULL"
            (click)="selectedScope = InventoryScope.FULL"
          >
            <div class="scope-icon scope-icon-full">
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <rect x="4" y="4" width="24" height="24" rx="3" stroke="currentColor" stroke-width="2"/>
                <path d="M4 10h24M10 10v18" stroke="currentColor" stroke-width="2"/>
                <rect x="13" y="13" width="6" height="6" rx="1" fill="currentColor" opacity="0.2"/>
                <rect x="13" y="22" width="6" height="4" rx="1" fill="currentColor" opacity="0.15"/>
              </svg>
            </div>
            <div class="scope-info">
              <span class="scope-name">{{ 'inventory.session.create.scope_full' | translate }}</span>
              <span class="scope-desc">{{ 'inventory.session.create.scope_full_desc' | translate }}</span>
            </div>
            <div class="scope-check">
              @if (selectedScope === InventoryScope.FULL) {
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="9" fill="var(--smp-primary, #6366f1)"/>
                  <path d="M6 10l3 3 5-5" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              } @else {
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="9" stroke="var(--smp-border, #d1d5db)" stroke-width="1.5"/>
                </svg>
              }
            </div>
          </button>

          <button
            type="button"
            class="scope-card"
            [class.selected]="selectedScope === InventoryScope.LOCATION"
            [attr.aria-pressed]="selectedScope === InventoryScope.LOCATION"
            (click)="selectedScope = InventoryScope.LOCATION"
          >
            <div class="scope-icon scope-icon-location">
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <path d="M16 3C10.5 3 6 7.5 6 13c0 7 10 16 10 16s10-9 10-16c0-5.5-4.5-10-10-10z" stroke="currentColor" stroke-width="2"/>
                <circle cx="16" cy="13" r="4" stroke="currentColor" stroke-width="2"/>
                <circle cx="16" cy="13" r="1.5" fill="currentColor" opacity="0.3"/>
              </svg>
            </div>
            <div class="scope-info">
              <span class="scope-name">{{ 'inventory.session.create.scope_location' | translate }}</span>
              <span class="scope-desc">{{ 'inventory.session.create.scope_location_desc' | translate }}</span>
            </div>
            <div class="scope-check">
              @if (selectedScope === InventoryScope.LOCATION) {
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="9" fill="var(--smp-primary, #6366f1)"/>
                  <path d="M6 10l3 3 5-5" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              } @else {
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="9" stroke="var(--smp-border, #d1d5db)" stroke-width="1.5"/>
                </svg>
              }
            </div>
          </button>
        </div>
      </div>

      @if (currentStep() === 1 && selectedScope === InventoryScope.LOCATION) {
        <div class="wizard-step">
          <div class="step-header">
            <span class="step-number">2</span>
            <div class="step-text">
              <h3>{{ 'inventory.session.create.location_label' | translate }}</h3>
              <p>{{ 'inventory.session.create.location_desc' | translate }}</p>
            </div>
          </div>

          <div class="location-picker">
            <app-location-selector
              [selectedCode]="locationCode()"
              [selectedLabel]="locationLabel()"
              [placeholder]="'inventory.session.create.location_ph' | translate"
              (locationSelected)="onLocationSelected($event)"
            />
          </div>
        </div>
      }

      <div class="wizard-summary" *ngIf="currentStep() === summaryStep()">
        <div class="summary-card">
          <div class="summary-icon">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M10 2l2.5 5 5.5.8-4 3.9.9 5.3L10 14.5 5.1 17l.9-5.3-4-3.9 5.5-.8L10 2z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="summary-content">
            <span class="summary-label">{{ 'inventory.session.create.summary_scope' | translate }}</span>
            <span class="summary-value">{{ selectedScope === InventoryScope.FULL ? ('inventory.session.create.scope_full' | translate) : ('inventory.session.create.scope_location' | translate) }}</span>
            @if (selectedScope === InventoryScope.LOCATION && locationLabel()) {
              <span class="summary-detail">{{ locationLabel() }}</span>
            }
          </div>
        </div>
      </div>

      <div class="form-actions">
        <a class="smp-action-secondary" *ngIf="currentStep() === 0" routerLink="/app/stock/inventory">
          {{ 'common.cancel' | translate }}
        </a>
        <button smpButton variant="secondary" type="button" *ngIf="currentStep() > 0" (click)="previousStep()">
          {{ 'common.back' | translate }}
        </button>
        <span class="actions-spacer"></span>
        <button smpButton variant="primary" type="button" *ngIf="currentStep() < summaryStep()"
          [disabled]="!canAdvance()" (click)="nextStep()">
          {{ 'common.next' | translate }}
        </button>
        <a class="smp-action-secondary" *ngIf="currentStep() === summaryStep()" routerLink="/app/stock/inventory">
          {{ 'common.cancel' | translate }}
        </a>
        <button
          *ngIf="currentStep() === summaryStep()"
          smpButton variant="primary"
          type="button"
          [loading]="saving()"
          [disabled]="saving() || !canSubmit()"
          (click)="onSubmit()"
        >
          {{ saving() ? ('inventory.session.create.saving' | translate) : ('inventory.session.create.submit_btn' | translate) }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }

    .create-wizard {
      max-width: 600px;
      margin-top: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .wizard-progress { display:grid; gap:var(--smp-space-3); padding:var(--smp-space-4); border:1px solid var(--smp-border); border-radius:8px; background:var(--smp-surface); }
    .wizard-progress > p { margin:0; color:var(--smp-muted); font-size:.82rem; font-weight:750; }
    .wizard-steps { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--smp-space-2); list-style:none; margin:0; padding:0; }
    .wizard-steps li { display:flex; align-items:center; gap:8px; min-width:0; padding-top:8px; border-top:3px solid var(--smp-border); color:var(--smp-muted); font-size:.78rem; line-height:1.35; overflow-wrap:anywhere; }
    .wizard-steps li.active,.wizard-steps li.completed { border-color:var(--smp-primary); color:var(--smp-text); }
    .wizard-marker { width:24px; height:24px; flex:0 0 24px; display:grid; place-items:center; border:1px solid currentColor; border-radius:50%; font-size:.72rem; font-weight:800; }
    .wizard-steps li.active .wizard-marker { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .wizard-meter { height:4px; overflow:hidden; border-radius:2px; background:var(--smp-surface-soft); }
    .wizard-meter span { display:block; height:100%; background:var(--smp-primary); transition:width .16s ease; }

    .wizard-step {
      background: var(--smp-surface, #fff);
      border: 1px solid var(--smp-border, #e8e8e8);
      border-radius: var(--smp-radius, 10px);
      padding: 1.5rem;
    }

    .step-header {
      display: flex;
      gap: 1rem;
      margin-bottom: 1.25rem;
      align-items: flex-start;
    }
    .step-number {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--smp-primary, #6366f1);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.8125rem;
      font-weight: 700;
      flex-shrink: 0;
    }
    .step-text h3 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      color: var(--smp-text, #1a1a1a);
    }
    .step-text p {
      margin: 2px 0 0;
      font-size: 0.8125rem;
      color: var(--smp-text-muted, #888);
    }

    .scope-cards {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }

    .scope-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 1.5rem 1rem;
      border: 2px solid var(--smp-border, #e8e8e8);
      border-radius: var(--smp-radius, 10px);
      cursor: pointer;
      transition: all 0.2s ease;
      position: relative;
      background: var(--smp-surface, #fff);
    }
    .scope-card:hover {
      border-color: var(--smp-primary-light, #a5b4fc);
      background: rgba(99,102,241,0.02);
    }
    .scope-card.selected {
      border-color: var(--smp-primary, #6366f1);
      background: rgba(99,102,241,0.04);
      box-shadow: 0 0 0 3px rgba(99,102,241,0.1);
    }

    .scope-icon {
      width: 56px;
      height: 56px;
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 0.75rem;
    }
    .scope-icon-full {
      background: rgba(99,102,241,0.1);
      color: var(--smp-primary, #6366f1);
    }
    .scope-icon-location {
      background: rgba(245,158,11,0.1);
      color: var(--smp-warning, #f59e0b);
    }

    .scope-info {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .scope-name {
      font-weight: 600;
      font-size: 0.9375rem;
      color: var(--smp-text, #1a1a1a);
    }
    .scope-desc {
      font-size: 0.75rem;
      color: var(--smp-text-muted, #888);
      line-height: 1.4;
    }

    .scope-check {
      position: absolute;
      top: 12px;
      right: 12px;
    }

    .location-picker {
      margin-top: 0.5rem;
    }

    .wizard-summary {
      background: var(--smp-surface-soft, #f8fafc);
      border: 1px solid var(--smp-border-soft, #f0f0f0);
      border-radius: var(--smp-radius, 10px);
      padding: 1rem 1.25rem;
    }
    .summary-card {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .summary-icon {
      width: 36px;
      height: 36px;
      border-radius: 8px;
      background: rgba(99,102,241,0.1);
      color: var(--smp-primary, #6366f1);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .summary-content {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .summary-label {
      font-size: 0.75rem;
      color: var(--smp-text-muted, #888);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      font-weight: 500;
    }
    .summary-value {
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--smp-text, #1a1a1a);
    }
    .summary-detail {
      font-size: 0.8125rem;
      color: var(--smp-primary, #6366f1);
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.5rem;
    }
    .actions-spacer { flex:1; }
    .scope-card { font: inherit; color: inherit; text-align: start; cursor: pointer; background: var(--smp-surface); }
    .scope-card:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 3px; }

    @media (max-width: 540px) {
      .scope-cards { grid-template-columns: 1fr; }
      .wizard-steps { gap:6px; }
      .wizard-steps li { align-items:flex-start; flex-direction:column; gap:4px; font-size:.7rem; }
      .form-actions { flex-wrap:wrap; }
      .form-actions > * { min-width:0; }
    }
  `],
})
export class InventorySessionCreatePage {
  private readonly store = inject(InventorySessionStore);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly InventoryScope = InventoryScope;
  readonly saving = signal(false);
  readonly currentStep = signal(0);

  selectedScope: InventoryScope = InventoryScope.FULL;
  readonly locationCode = signal('');
  readonly locationLabel = signal('');

  get wizardSteps(): string[] {
    return this.selectedScope === InventoryScope.LOCATION
      ? ['inventory.session.create.scope_label', 'inventory.session.create.location_label', 'inventory.session.create.summary_scope']
      : ['inventory.session.create.scope_label', 'inventory.session.create.summary_scope'];
  }

  summaryStep(): number {
    return this.selectedScope === InventoryScope.LOCATION ? 2 : 1;
  }

  canAdvance(): boolean {
    return !(this.currentStep() === 1 && this.selectedScope === InventoryScope.LOCATION && !this.locationCode().trim());
  }

  nextStep(): void {
    if (!this.canAdvance()) return;
    this.currentStep.set(this.currentStep() === 0 && this.selectedScope === InventoryScope.FULL ? 1 : this.currentStep() + 1);
  }

  previousStep(): void {
    if (this.currentStep() === this.summaryStep() && this.selectedScope === InventoryScope.LOCATION) {
      this.currentStep.set(1);
      return;
    }
    this.currentStep.set(0);
  }

  onLocationSelected(event: { code: string; label: string }): void {
    this.locationCode.set(event.code);
    this.locationLabel.set(event.label);
  }

  canSubmit(): boolean {
    if (this.selectedScope === InventoryScope.LOCATION && !this.locationCode().trim()) return false;
    return true;
  }

  onSubmit(): void {
    if (this.saving() || !this.canSubmit()) return;
    this.saving.set(true);
    this.store.create({
      scope: this.selectedScope,
      scopeLocationCode: this.selectedScope === InventoryScope.LOCATION ? this.locationCode().trim() : undefined,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => {
        this.saving.set(false);
        this.toast.success(this.translate.instant('inventory.session.toast.created', { num: session.sessionNumber }));
        this.router.navigate(['/app/stock/inventory', session.id]);
      },
      error: () => {
        this.saving.set(false);
        this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.create_error'));
      },
    });
  }
}
