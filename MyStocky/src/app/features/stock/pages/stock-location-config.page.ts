import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { CreateLocationCommand, LocationKind, LocationTreeNode, childKindsFor } from '../models/location.model';
import { StockLocationSummary, StockLocationUpdateRequest, locationTypeIcon, locationNameKey } from '../models/stock.model';
import { collectDescendantCodes, resolveLocationPath } from '../utils/location-path';
import { LocationStore } from '../stores/location.store';

interface LocationKindOption {
  value: LocationKind.DEPARTMENT | LocationKind.STORAGE_AREA;
  label: string;
  description: string;
  icon: string;
}

interface LocationFormErrors {
  createParent?: string;
  createLabel?: string;
  updateParent?: string;
  updateDisplayOrder?: string;
}

@Component({
  selector: 'app-stock-location-config-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, SmpFieldComponent, SmpButtonComponent, ConfirmModalComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'stock.location_config.eyebrow' | translate"
      [title]="pageTitle()"
      [description]="pageDescription()"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/dashboard">{{ 'stock.location_config.back_stock' | translate }}</a>
      <a class="smp-action-secondary" *ngIf="currentLocation()" [routerLink]="['/app/stock/locations', currentLocation()?.code]">{{ 'stock.location_config.view_content' | translate }}</a>
    </app-page-header>

    <app-skeleton-list *ngIf="locationStore.loading()" [rows]="5" />

    <section class="workspace" *ngIf="!locationStore.loading()">
      <article class="smp-card create-card">
        <div class="section-head">
          <span class="smp-pill">{{ isCreateMode() ? ('stock.location_config.create_pill' | translate) : ('stock.location_config.edit_pill' | translate) }}</span>
          <h3>{{ isCreateMode() ? ('stock.location_config.create_title' | translate) : ('stock.location_config.edit_title' | translate) }}</h3>
          <p>{{ isCreateMode() ? ('stock.location_config.create_desc' | translate) : ('stock.location_config.edit_desc' | translate) }}</p>
        </div>

        <ng-container *ngIf="isCreateMode(); else editMode">
          <form class="uc-create-flow" aria-label="Create location workflow" (ngSubmit)="createLocation()" novalidate>
            <section class="uc-step uc-step-type" data-uc-step="1">
              <div class="uc-step-head">
                <span class="uc-step-index">1</span>
                <div>
                  <h4>{{ 'stock.location_config.step_type_title' | translate }}</h4>
                  <p>{{ 'stock.location_config.step_type_desc' | translate }}</p>
                </div>
              </div>
              <div class="kind-grid">
              <button type="button" *ngFor="let option of locationKinds; trackBy: trackByIndex" [class.active]="selectedKind() === option.value" [attr.aria-pressed]="selectedKind() === option.value" (click)="selectedKind.set(option.value)">
                  <img [src]="option.icon" class="kind-icon" alt="" />
                  <b>{{ option.label | translate }}</b>
                  <span>{{ option.description | translate }}</span>
                </button>
              </div>
              <div class="selected-kind-card">
                <span>{{ 'stock.location_config.selected_type' | translate }}</span>
                <strong>{{ selectedKindOption().label | translate }}</strong>
                <p>{{ selectedKindOption().description | translate }}</p>
              </div>
            </section>

            <section class="uc-step uc-step-parent" data-uc-step="2">
              <div class="uc-step-head">
                <span class="uc-step-index">2</span>
                <div>
                  <h4>{{ 'stock.location_config.step_parent_title' | translate }}</h4>
                  <p>{{ 'stock.location_config.step_parent_desc' | translate }}</p>
                </div>
              </div>
              <div class="form-fields">
                <app-smp-field [label]="'stock.location_config.parent_location' | translate" [required]="true" errorId="create-parent-error" [error]="formErrors().createParent ?? null">
                  <select name="createParent" [(ngModel)]="createParentCode" [disabled]="saving() || !policyAvailable()" (ngModelChange)="validateCreateDraft()" required [attr.aria-invalid]="formErrors().createParent ? 'true' : null" aria-describedby="create-parent-error">
                    <option value="">{{ (policyAvailable() ? 'stock.location_config.select_parent' : 'stock.location_config.policy_unavailable') | translate }}</option>
                    <option *ngFor="let loc of parentCandidatesForKind()" [value]="loc.code">{{ locationDisplayName(loc) }}</option>
                  </select>
                </app-smp-field>
                <p class="parent-hint">{{ 'stock.location_config.parent_hint' | translate }}</p>
              </div>
            </section>

            <section class="uc-step uc-step-information" data-uc-step="3">
              <div class="uc-step-head">
                <span class="uc-step-index">3</span>
                <div>
                  <h4>{{ 'stock.location_config.step_info_title' | translate }}</h4>
                  <p>{{ 'stock.location_config.step_info_desc' | translate }}</p>
                </div>
              </div>
              <div class="form-fields">
                <app-smp-field [label]="'stock.location_config.config_label' | translate" [required]="true" errorId="create-label-error" [error]="formErrors().createLabel ?? null">
                  <input name="createLabel" [(ngModel)]="createLabel" [placeholder]="'stock.location_config.label_placeholder' | translate" [disabled]="saving()" (ngModelChange)="validateCreateDraft()" required [attr.aria-invalid]="formErrors().createLabel ? 'true' : null" aria-describedby="create-label-error" />
                </app-smp-field>
                <p class="code-hint">{{ 'stock.location_config.code_auto_hint' | translate }}</p>
              </div>
            </section>

          <app-error-state *ngIf="error() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="load()" />
          <p class="form-summary error-summary" *ngIf="formErrorSummary()">{{ formErrorSummary() }}</p>
          <p class="success" *ngIf="success()">{{ success() }}</p>

          <div class="uc-step uc-step-confirmation form-actions" data-uc-step="4">
            <div class="uc-step-head">
              <span class="uc-step-index">4</span>
              <div>
                <h4>{{ 'stock.location_config.step_confirm_title' | translate }}</h4>
                <p>{{ 'stock.location_config.step_confirm_desc' | translate }}</p>
              </div>
            </div>
            <button smpButton variant="primary" type="submit" [loading]="saving()" [disabled]="saving() || !isCreateFormValid()">
              {{ saving() ? ('stock.location_config.saving_btn' | translate) : ('stock.location_config.create_btn' | translate) }}
            </button>
            <button type="button" class="smp-action-secondary" (click)="onCancelRequested(['/app/stock/locations'])">{{ 'stock.location_config.cancel_btn' | translate }}</button>
          </div>
          </form>
        </ng-container>

        <ng-template #editMode>
          <ng-container *ngIf="currentLocation() as loc; else missingLocation">
            <div class="readonly-location">
              <img [src]="locationTypeIcon(loc.type)" class="readonly-icon" alt="" />
              <div>
                <strong>{{ locationDisplayName(loc) }}</strong>
                <span>{{ locationPathDisplay(loc.code) || typeLabel(loc.type) }}</span>
              </div>
              <div class="readonly-badges">
                <span class="system-chip" *ngIf="isSystemLocation(loc)">{{ 'stock.location_config.system_badge' | translate }}</span>
                <span class="status-chip" [class.on]="loc.active">{{ (loc.active ? 'stock.location_config.status_active' : 'stock.location_config.status_inactive') | translate }}</span>
                <span class="type-chip">{{ typeLabel(loc.type) }}</span>
              </div>
              <b>{{ loc.quantitySummary || (loc.totalQuantity ?? 0) }}</b>
            </div>
            <div class="readonly-grid">
              <div><span>{{ 'stock.location_config.config_type' | translate }}</span><strong><img [src]="locationTypeIcon(loc.type)" class="type-icon-sm" alt="" /> {{ typeLabel(loc.type) }}</strong></div>
              <div><span>{{ 'stock.location_config.count_products' | translate }}</span><strong>{{ loc.productCount }}</strong></div>
              <div><span>{{ 'stock.location_config.config_status' | translate }}</span><strong [class.text-success]="loc.active" [class.text-danger]="!loc.active">{{ loc.active ? ('stock.location_config.status_active' | translate) : ('stock.location_config.status_inactive' | translate) }}</strong></div>
              <div *ngIf="loc.parentCode"><span>{{ 'stock.location_config.parent_location' | translate }}</span><strong>{{ parentLabel(loc.parentCode) }}</strong></div>
              <div *ngIf="loc.childrenCount > 0"><span>{{ 'stock.location_config.children_count' | translate }}</span><strong>{{ loc.childrenCount }}</strong></div>
            </div>

            <form class="edit-form" (ngSubmit)="saveLocation()" novalidate>
            <div class="form-fields">
              <app-smp-field [label]="'stock.location_config.config_label' | translate">
                <input name="updateLabel" [(ngModel)]="updateLabel" [placeholder]="'stock.location_config.label_placeholder' | translate" [disabled]="saving()" />
              </app-smp-field>
              <app-smp-field [label]="'stock.location_config.parent_location' | translate" errorId="update-parent-error" [error]="formErrors().updateParent ?? null">
                <select name="updateParent" [(ngModel)]="updateParentCode" [disabled]="saving()" (ngModelChange)="validateEditDraft()" [attr.aria-invalid]="formErrors().updateParent ? 'true' : null" aria-describedby="update-parent-error">
                  <option value="">{{ 'stock.location_config.no_parent' | translate }}</option>
                  <option *ngFor="let loc of parentCandidatesForCurrentLocation()" [value]="loc.code">{{ locationDisplayName(loc) }}</option>
                </select>
              </app-smp-field>
              <p class="parent-hint">{{ 'stock.location_config.parent_hint' | translate }}</p>
              <app-smp-field [label]="'stock.location_config.display_order' | translate" errorId="update-order-error" [error]="formErrors().updateDisplayOrder ?? null">
                <input name="updateOrder" type="number" min="0" step="1" [(ngModel)]="updateDisplayOrder" [disabled]="saving()" (ngModelChange)="validateEditDraft()" [attr.aria-invalid]="formErrors().updateDisplayOrder ? 'true' : null" aria-describedby="update-order-error" />
              </app-smp-field>
              <app-smp-field [label]="'stock.location_config.config_description' | translate">
                <textarea name="updateDescription" [(ngModel)]="updateDescription" [placeholder]="'stock.location_config.description_placeholder' | translate" rows="3" [disabled]="saving()"></textarea>
              </app-smp-field>
            </div>

            <app-error-state *ngIf="error() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="load()" />
            <p class="form-summary error-summary" *ngIf="formErrorSummary()">{{ formErrorSummary() }}</p>
            <p class="success" *ngIf="success()">{{ success() }}</p>

            <div class="form-actions edit-action-bar">
              <button type="button" class="smp-action-secondary" (click)="onCancelRequested(['/app/stock/locations', locationCode])">{{ 'stock.location_config.cancel_btn' | translate }}</button>
              <button smpButton variant="primary" type="submit" [loading]="saving()" [disabled]="saving() || !isEditFormValid()">
                {{ saving() ? ('stock.location_config.saving_btn' | translate) : ('stock.location_config.save_btn' | translate) }}
              </button>
              <button smpButton variant="secondary" type="button" *ngIf="!isSystemLocation(loc)" [disabled]="saving()" (click)="requestActiveToggle()">
                {{ (loc.active ? 'stock.location_config.deactivate_btn' : 'stock.location_config.activate_btn') | translate }}
              </button>
              <button smpButton variant="danger" type="button"
                *ngIf="canArchive() && !isSystemLocation(loc)"
                [disabled]="saving()"
                (click)="showArchiveConfirm.set(true)"
                class="archive-btn">
                {{ 'stock.location_config.archive_btn' | translate }}
              </button>
            </div>
            </form>
            <!-- Informational panel: visible when stock or movements exist -->
            <div class="archive-policy" *ngIf="currentLocation()?.configured && stockOrMovements()">
              <span class="smp-pill">{{ 'stock.location_config.policy_pill' | translate }}</span>
              <div class="policy-checks">
                <span [class.pass]="!stockOrMovements()">{{ 'stock.location_config.policy_empty' | translate }}: {{ 'stock.location_config.policy_empty_desc' | translate }}</span>
                <span [class.pass]="!anyMovements()">{{ 'stock.location_config.policy_audit' | translate }}: {{ 'stock.location_config.policy_audit_desc' | translate }}</span>
              </div>
            </div>
          </ng-container>

          <ng-template #missingLocation>
            <app-empty-state icon="LOC" [title]="'stock.location_config.missing_title' | translate" [description]="'stock.location_config.missing_desc' | translate" />
          </ng-template>
        </ng-template>
      </article>

    </section>

    @if (showArchiveConfirm() && currentLocation()) {
      <app-confirm-modal
        [isOpen]="showArchiveConfirm()"
        [title]="'stock.location_config.archive_confirm' | translate"
        [message]="'stock.location_config.archive_confirm_desc' | translate"
        [confirmLabel]="'stock.location_config.archive_btn' | translate"
        tone="danger"
        [processing]="saving()"
        (confirm)="archiveLocation()"
        (cancel)="showArchiveConfirm.set(false)"
      />
    }

    @if (showActiveConfirm() && currentLocation()) {
      <app-confirm-modal
        [isOpen]="showActiveConfirm()"
        [title]="activeConfirmTitle()"
        [message]="activeConfirmMessage()"
        [confirmLabel]="activeConfirmLabel()"
        [tone]="currentLocation()?.active ? 'warning' : 'success'"
        [processing]="saving()"
        (confirm)="toggleActive()"
        (cancel)="showActiveConfirm.set(false)"
      />
    }

    @if (showDiscardConfirm()) {
      <app-confirm-modal
        [isOpen]="showDiscardConfirm()"
        [title]="'stock.location_config.discard_title' | translate"
        [message]="'stock.location_config.discard_desc' | translate"
        [confirmLabel]="'stock.location_config.discard_confirm_btn' | translate"
        [cancelLabel]="'stock.location_config.cancel_btn' | translate"
        tone="warning"
        (confirm)="confirmDiscard()"
        (cancel)="showDiscardConfirm.set(false)"
      />
    }
  `,
  styles: [`
    :host { display:block; width:100%; }
    .workspace { display:grid; grid-template-columns:minmax(0,1fr); gap:var(--smp-space-4); align-items:start; }
    .smp-card { padding:var(--smp-space-5); border-radius:8px; }
    .section-head { display:grid; gap:var(--smp-space-2); margin-bottom:14px; }
    .section-head.inline { display:flex; justify-content:space-between; align-items:start; gap:14px; }
    h3 { margin:8px 0 4px; font-size:var(--smp-text-xl); letter-spacing:0; }
    h4 { margin:0; font-size:.98rem; letter-spacing:0; }
    p { margin:0; color:var(--smp-muted); line-height:1.55; }
    .uc-create-flow { display:grid; gap:14px; }
    .uc-step { border:1px solid var(--smp-border); border-radius:8px; padding:14px; background:var(--smp-surface-soft); }
    .uc-step-head { display:grid; grid-template-columns:auto minmax(0,1fr); gap:10px; align-items:start; margin-bottom:12px; }
    .uc-step-head p { font-size:.82rem; }
    .uc-step-index { width:28px; height:28px; border-radius:999px; display:inline-grid; place-items:center; background:var(--smp-primary); color:#fff; font-weight:900; font-size:.8rem; }
    .selected-kind-card { display:grid; gap:4px; border:1px dashed var(--smp-border); border-radius:8px; padding:11px 12px; background:var(--smp-surface); }
    .selected-kind-card span { color:var(--smp-muted); font-size:.76rem; font-weight:800; text-transform:uppercase; letter-spacing:.04em; }
    .selected-kind-card strong { font-size:.92rem; }
    .selected-kind-card p { font-size:.82rem; }
    .kind-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(140px,1fr)); gap:10px; margin-bottom:16px; }
    .kind-grid button { border:1px solid var(--smp-border); border-radius:8px; padding:15px; background:var(--smp-surface-soft); color:var(--smp-text); text-align:start; display:grid; gap:7px; cursor:pointer; transition:border-color .15s ease,background .15s ease,box-shadow .15s ease; }
    .kind-grid button span { color:var(--smp-muted); font-size:.82rem; line-height:1.35; }
    .kind-grid button:hover { border-color:var(--smp-primary-soft); background:var(--smp-surface); }
    .kind-icon { width:40px; height:40px; object-fit:contain; }
    .kind-grid button.active { border-color:var(--smp-primary); background:var(--smp-primary-soft); box-shadow:var(--smp-shadow-soft); }
    .kind-grid button:focus-visible { outline:3px solid var(--smp-focus-ring,var(--smp-primary)); outline-offset:2px; }
    .form-fields { display:grid; gap:var(--smp-space-3); margin-bottom:14px; }
    .edit-form { display:grid; gap:var(--smp-space-3); }
    .form-fields label { display:grid; gap:6px; color:var(--smp-muted); font-weight:850; font-size:.82rem; }
    input, select, textarea { border:1px solid var(--smp-border); border-radius:12px; background:var(--smp-surface-soft); color:var(--smp-text); padding:11px 12px; outline:0; }
    input:disabled, select:disabled, textarea:disabled { opacity:.7; cursor:not-allowed; }
    .code-hint { margin:0; font-size:.76rem; color:var(--smp-muted); display:flex; align-items:center; gap:6px; }
    .code-hint::before { content:'# '; font-weight:800; color:var(--smp-primary); }
    .parent-hint { margin:0; font-size:.76rem; color:var(--smp-muted); display:flex; align-items:center; gap:6px; }
    .parent-hint::before { content:'> '; font-weight:800; color:var(--smp-primary); }

    .readonly-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .readonly-grid div { border:1px solid var(--smp-border); border-radius:8px; padding:13px; background:var(--smp-surface-soft); display:grid; gap:5px; }
    .readonly-grid span { color:var(--smp-muted); font-size:.82rem; }
    .readonly-grid strong { display:flex; align-items:center; gap:6px; }
    .type-icon-sm { width:22px; height:22px; object-fit:contain; }
    .readonly-location { display:grid; grid-template-columns:auto minmax(0,1fr) auto auto; gap:12px; align-items:center; border:1px solid var(--smp-border); border-radius:8px; padding:13px; background:var(--smp-surface-soft); margin-bottom:12px; }
    .readonly-location span { color:var(--smp-muted); display:block; margin-top:3px; }
    .readonly-location b { border-radius:999px; padding:7px 10px; background:var(--smp-primary-soft); color:var(--smp-primary); }
    .readonly-icon { width:42px; height:42px; object-fit:contain; }
    .readonly-badges { display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
    .form-actions { display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; }
    .edit-action-bar { position:sticky; bottom:12px; z-index:4; padding:10px; border:1px solid var(--smp-border); border-radius:8px; background:color-mix(in srgb, var(--smp-surface) 94%, transparent); backdrop-filter:blur(8px); box-shadow:var(--smp-shadow-soft); }
    .uc-step-confirmation.form-actions { display:grid; gap:10px; }
    .uc-step-confirmation .uc-step-head { margin-bottom:2px; }
    .uc-step-confirmation button, .uc-step-confirmation a { justify-self:start; }
    .success { color:var(--smp-success); font-weight:900; margin-top:12px; }
    .form-summary { border-radius:8px; padding:10px 12px; font-size:.86rem; font-weight:850; }
    .error-summary { color:var(--smp-danger); background:var(--smp-danger-soft); border:1px solid color-mix(in srgb, var(--smp-danger) 28%, transparent); }
    .text-success { color:var(--smp-success); }
    .text-danger { color:var(--smp-danger); }
    .archive-policy { margin-top:14px; border:1px solid var(--smp-border); border-radius:8px; padding:13px; background:var(--smp-surface-soft); display:grid; gap:9px; }
    .policy-checks { display:grid; gap:6px; font-size:.82rem; }
    .policy-checks span { color:var(--smp-muted); }
    .policy-checks span.pass { color:var(--smp-success); }
.head-actions { display:flex; flex-wrap:wrap; gap:8px; justify-content:flex-end; }
    .smp-action-primary { display:inline-flex; align-items:center; gap:7px; border-radius:8px; padding:11px 16px; background:var(--smp-primary,#1D4ED8); color:#fff; border:1px solid var(--smp-primary,#1D4ED8); font-weight:800; font-size:.88rem; text-decoration:none; cursor:pointer; transition:background .15s ease,border-color .15s ease,box-shadow .15s ease; }
    .smp-action-primary::before { content:'+'; font-size:1.05rem; line-height:1; }
    .smp-action-primary:hover { filter:brightness(1.1); box-shadow:var(--smp-shadow-soft); }
    .empty-cta { display:flex; justify-content:center; padding-top:14px; }
    .location-tree { display:grid; gap:6px; }
    .loc-row { position:relative; display:grid; grid-template-columns:minmax(0,1fr) auto auto; gap:var(--smp-space-3); align-items:center; border:1px solid var(--smp-border); border-radius:8px; padding:11px 13px; background:var(--smp-surface-soft); transition:border-color .15s ease,background .15s ease,box-shadow .15s ease; }
    .loc-row.child { margin-inline-start:calc(var(--lvl, 0) * var(--tree-indent, 26px)); }
    .loc-row.child::before { content:''; position:absolute; top:0; bottom:0; inset-inline-start:calc(var(--lvl, 0) * var(--tree-indent, 26px) - 17px); width:1px; background:var(--smp-border); }
    .loc-row:hover { border-color:var(--smp-primary); box-shadow:var(--smp-shadow-soft); }
    .loc-row.root { background:var(--smp-surface); border-inline-start:4px solid var(--smp-primary); font-weight:800; }
    .loc-row.root .loc-label { font-size:1.02rem; text-transform:uppercase; letter-spacing:.02em; }
    .loc-main { display:grid; grid-template-columns:auto 1fr; gap:10px; align-items:center; min-width:0; color:inherit; text-decoration:none; }
    .loc-name { display:grid; gap:3px; min-width:0; }
    .loc-label { font-weight:800; letter-spacing:0; overflow-wrap:anywhere; }
    .loc-meta { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
    .loc-path { font-size:.72rem; color:var(--smp-muted); }
    .type-chip, .status-chip, .system-chip { display:inline-block; padding:3px 7px; font-size:.68rem; font-weight:800; border-radius:4px; white-space:nowrap; }
    .type-chip { color:var(--smp-muted); background:var(--smp-surface); border:1px solid var(--smp-border); }
    .status-chip { color:var(--smp-danger); background:var(--smp-danger-soft); }
    .status-chip.on { color:var(--smp-success); background:var(--smp-success-soft); }
    .system-chip { color:#fff; background:var(--smp-primary); text-transform:uppercase; letter-spacing:.04em; }
    .loc-qty { justify-self:end; min-width:44px; text-align:center; border-radius:999px; padding:7px 10px; background:var(--smp-surface); color:var(--smp-primary); font-variant-numeric:tabular-nums; }
    .loc-row.active .loc-qty { background:var(--smp-success-soft); color:var(--smp-success); }
    .loc-row.audit .loc-qty { background:var(--smp-warning-soft); color:var(--smp-warning); }
    .loc-row.inactive .loc-qty { background:var(--smp-danger-soft); color:var(--smp-danger); }
    .loc-row.inactive .loc-label { color:var(--smp-muted); }
    .archive-btn { color:#fff; }
    .loc-actions { display:flex; gap:6px; }
    .loc-actions a { display:inline-flex; align-items:center; min-height:34px; font-size:.76rem; font-weight:800; color:var(--smp-primary); text-decoration:none; border:1px solid var(--smp-border); border-radius:6px; padding:5px 10px; background:var(--smp-surface); transition:border-color .15s ease,background .15s ease; }
    .loc-actions a:hover { border-color:var(--smp-primary-soft); background:var(--smp-primary-soft); }
    .loc-row:focus-within { border-color:var(--smp-primary); box-shadow:0 0 0 2px var(--smp-primary-soft); }
    @media(max-width:1180px) { .workspace, .kind-grid, .readonly-grid, .readonly-location { grid-template-columns:1fr; } .readonly-badges { justify-content:flex-start; } }
    @media(max-width:640px) {
      :host { --tree-indent: 14px; }
      .loc-row { grid-template-columns:minmax(0,1fr) auto; padding:10px; }
      .loc-actions { grid-column:1 / -1; display:flex; flex-wrap:wrap; }
      .loc-qty { justify-self:end; }
      .loc-path { overflow-wrap:anywhere; }
      .loc-label { white-space:normal; }
    }
    :focus-visible { outline:2px solid var(--smp-primary); outline-offset:2px; border-radius:4px; }
  `],
})
export class StockLocationConfigPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  readonly locationStore = inject(LocationStore);
  readonly trackByIndex = (i: number) => i;

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly formErrorSummary = signal<string | null>(null);
  readonly formErrors = signal<LocationFormErrors>({});
  readonly showArchiveConfirm = signal(false);
  readonly showActiveConfirm = signal(false);
  readonly showDiscardConfirm = signal(false);
  private discardRoute: string[] | null = null;
  readonly selectedKind = signal<LocationKind.DEPARTMENT | LocationKind.STORAGE_AREA>(LocationKind.DEPARTMENT);

  readonly currentLocation = computed(() => {
    const requested = (this.locationCode || '').trim().toUpperCase();
    return this.locationStore.activeLocations().find((l) => (l.code || '').trim().toUpperCase() === requested) ?? null;
  });

  locationCode = '';
  private lastHydratedCode: string | null = null;

  private readonly hydrationEffect = effect(() => {
    const loc = this.currentLocation();
    const code = (loc?.code ?? this.locationCode ?? '').trim().toUpperCase();
    if (!loc || this.lastHydratedCode === code) return;
    this.lastHydratedCode = code;
    this.updateLabel = loc.label ?? '';
    this.updateDescription = loc.description ?? '';
    this.updateParentCode = loc.parentCode ?? '';
    this.updateDisplayOrder = loc.displayOrder;
  });

  createLabel = '';
  createParentCode = '';
  updateLabel = '';
  updateDescription = '';
  updateParentCode = '';
  updateDisplayOrder: number | undefined = undefined;

  readonly parentCandidates = computed(() => {
    const all = this.locationStore.activeLocations();
    const excluded = new Set<string>([String(this.locationCode || '').trim().toUpperCase()]);
    for (const code of collectDescendantCodes(this.locationCode, all)) {
      excluded.add(code);
    }
    return all.filter((l) => !excluded.has(String(l.code || '').trim().toUpperCase()));
  });

  /**
   * E4 : la liste des parents proposés est filtrée par la policy backend
   * (seul le Magasin STORE accepte des enfants, jamais DOMICILE, jamais STORAGE_AREA).
   * Sans policy chargee (rare, defensif) : aucune option proposee, le backend reste l'autorite.
   */
  readonly parentCandidatesForKind = computed(() => {
    const all = this.parentCandidates();
    const kind = this.selectedKind();
    const policy = this.locationStore.policy?.();
    if (!policy) return [];
    return all.filter((l) => {
      const allowed = childKindsFor(policy, l.kind, l.type);
      return allowed !== null && allowed.includes(kind);
    });
  });

  readonly parentCandidatesForCurrentLocation = computed(() => {
    const all = this.parentCandidates();
    const location = this.currentLocation();
    const kind = location?.kind;
    const policy = this.locationStore.policy?.();
    if (!policy || !kind) return [];
    return all.filter((candidate) => {
      const allowed = childKindsFor(policy, candidate.kind, candidate.type);
      return allowed !== null && allowed.includes(kind);
    });
  });

  readonly policyAvailable = computed(() => Boolean(this.locationStore.policy?.()));

  private readonly createParentPolicyEffect = effect(() => {
    const candidates = this.parentCandidatesForKind();
    const policyLoaded = this.policyAvailable();
    const parentCode = this.createParentCode.trim();
    if (!parentCode || !policyLoaded) return;
    const allowed = candidates.some((location) => location.code === parentCode);
    if (!allowed) this.createParentCode = '';
  });

  /**
   * G2 : l'arbre hiérarchique est consommé tel quel depuis le store
   * (GET /tree, déjà nesté par le backend) — aucune reconstruction côté client.
   */
  readonly treeRoots = computed(() => this.locationStore.tree());

  /**
   * G2 : table de correspondance code -> summary, pour les métadonnées
   * (quantité, configured) absentes des nœuds de l'arbre.
   */
  readonly metaByCode = computed(() => {
    const map = new Map<string, StockLocationSummary>();
    for (const loc of this.locationStore.activeLocations()) {
      map.set((loc.code || '').trim().toUpperCase(), loc);
    }
    return map;
  });

  isSystemLocation(loc?: StockLocationSummary): boolean {
    if (!loc) return false;
    return loc.type === 'STORE' || loc.type === 'HOME';
  }

  readonly locationKinds: LocationKindOption[] = [
    { value: LocationKind.DEPARTMENT, label: 'stock.location_config.kind_department_label', description: 'stock.location_config.kind_department_desc', icon: 'assets/files/rayon.svg' },
    { value: LocationKind.STORAGE_AREA, label: 'stock.location_config.kind_storage_label', description: 'stock.location_config.kind_storage_desc', icon: 'assets/files/sous_zone.svg' },
  ];

  readonly selectedKindOption = computed(() =>
    this.locationKinds.find((option) => option.value === this.selectedKind()) ?? this.locationKinds[0]
  );

  ngOnInit(): void {
    this.locationCode = this.route.snapshot.paramMap.get('locationCode') || '';
    this.locationStore.loadActive();
    this.locationStore.loadPolicy();
    this.locationStore.loadTree();
  }

  load(): void {
    this.locationStore.loadActive();
    this.locationStore.loadPolicy();
    this.locationStore.loadTree();
  }

  private mapLocationError(err: unknown, fallbackKey: string): string {
    const raw = (err as { error?: { message?: string } } | null)?.error?.message?.trim() ?? '';
    if (!raw) return this.translate.instant(fallbackKey);
    if (/already exists/i.test(raw)) return this.translate.instant('stock.location_config.duplicate_error');
    if (/parent/i.test(raw)) return this.translate.instant('stock.location_config.parent_unknown_error');
    return this.translate.instant(fallbackKey);
  }

  createLocation(): void {
    if (this.saving()) return;
    if (!this.validateCreateDraft(true)) return;
    const label = this.createLabel.trim();
    const parentCode = this.createParentCode.trim();
    this.saving.set(true);
    this.error.set(null);
    this.formErrorSummary.set(null);
    this.success.set(null);
    const command: CreateLocationCommand = {
      label,
      kind: this.selectedKind(),
      parentCode,
    };
    this.locationStore.create(command).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (location) => {
        this.saving.set(false);
        const message = this.translate.instant('stock.location_config.create_success', { label: this.locationDisplayName(location) });
        this.success.set(message);
        void this.router.navigate(['/app/stock/locations'], { state: { locationCreatedMessage: message } });
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.mapLocationError(err, 'stock.location_config.create_error'));
      },
    });
  }

  onCancelRequested(route: string[]): void {
    if (this.saving()) return;
    const dirty = this.isCreateMode() ? this.createDirty() : this.editDirty();
    if (dirty) {
      this.discardRoute = route;
      this.showDiscardConfirm.set(true);
      return;
    }
    void this.router.navigate(route);
  }

  confirmDiscard(): void {
    this.showDiscardConfirm.set(false);
    const route = this.discardRoute;
    this.discardRoute = null;
    if (route && route.length) {
      void this.router.navigate(route);
    }
  }

  private createDirty(): boolean {
    return Boolean(this.createLabel.trim() || this.createParentCode.trim());
  }

  private editDirty(): boolean {
    const loc = this.currentLocation();
    if (!loc) return false;
    return this.updateLabel !== (loc.label ?? '')
      || (this.updateDescription ?? '') !== (loc.description ?? '')
      || (this.updateParentCode ?? '') !== (loc.parentCode ?? '')
      || (this.updateDisplayOrder ?? null) !== (loc.displayOrder ?? null);
  }

  validateCreateDraft(showSummary = false): boolean {
    const errors: LocationFormErrors = {};
    const label = this.createLabel.trim();
    const parentCode = this.createParentCode.trim();
    const parentAllowed = Boolean(parentCode) && this.parentCandidatesForKind().some((location) => location.code === parentCode);

    if (!label) {
      errors.createLabel = this.translate.instant('stock.location_config.label_required');
    }
    if (!parentCode) {
      errors.createParent = this.translate.instant('stock.location_config.parent_required');
    } else if (!parentAllowed) {
      errors.createParent = this.translate.instant('stock.location_config.parent_unknown_error');
    }

    return this.applyFormErrors(errors, showSummary);
  }

  isCreateFormValid(): boolean {
    const parentCode = this.createParentCode.trim();
    return Boolean(
      this.createLabel.trim()
      && parentCode
      && this.parentCandidatesForKind().some((location) => location.code === parentCode)
    );
  }

  validateEditDraft(showSummary = false): boolean {
    const errors: LocationFormErrors = {};
    const parentCode = this.updateParentCode.trim();
    if (parentCode && this.policyAvailable() && !this.parentCandidatesForCurrentLocation().some((location) => location.code === parentCode)) {
      errors.updateParent = this.translate.instant('stock.location_config.parent_unknown_error');
    }
    if (!this.isValidDisplayOrder(this.updateDisplayOrder)) {
      errors.updateDisplayOrder = this.translate.instant('stock.location_config.display_order_invalid');
    }

    return this.applyFormErrors(errors, showSummary);
  }

  isEditFormValid(): boolean {
    const parentCode = this.updateParentCode.trim();
    return this.isValidDisplayOrder(this.updateDisplayOrder)
      && (!parentCode || !this.policyAvailable() || this.parentCandidatesForCurrentLocation().some((location) => location.code === parentCode));
  }

  private applyFormErrors(errors: LocationFormErrors, showSummary: boolean): boolean {
    const valid = Object.keys(errors).length === 0;
    this.formErrors.set(errors);
    if (!valid || showSummary) {
      this.formErrorSummary.set(valid ? null : this.translate.instant('stock.location_config.form_invalid'));
    }
    if (valid) {
      this.formErrorSummary.set(null);
    }
    return valid;
  }

  private isValidDisplayOrder(value: number | undefined): boolean {
    if (value == null) return true;
    const numeric = Number(value);
    return Number.isInteger(numeric) && numeric >= 0;
  }

  saveLocation(): void {
    if (this.saving()) return;
    const location = this.currentLocation();
    if (!location) return;
    if (!this.validateEditDraft(true)) return;
    this.saving.set(true);
    this.error.set(null);
    this.formErrorSummary.set(null);
    this.success.set(null);
    const request: StockLocationUpdateRequest = {
      label: this.updateLabel || undefined,
      description: this.updateDescription || undefined,
      parentCode: this.updateParentCode ?? undefined,
      displayOrder: this.updateDisplayOrder,
    };
    this.locationStore.update(location.code, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.saving.set(false);
        const label = this.locationDisplayName(updated ?? location);
        this.success.set(this.translate.instant('stock.location_config.save_success', { label }));
        this.updateDescription = updated?.description ?? this.updateDescription;
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.mapLocationError(err, 'stock.location_config.save_error'));
      },
    });
  }

  archiveLocation(): void {
    if (this.saving()) return;
    const location = this.currentLocation();
    if (!location) return;
    this.showArchiveConfirm.set(false);
    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);
    this.locationStore.archive(location.code).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => {
        this.saving.set(false);
        this.success.set(this.translate.instant('stock.location_config.archive_success', { label: this.locationDisplayName(location) }));
        void this.router.navigate(['/app/stock/locations']);
      },
      error: (err) => {
        this.saving.set(false);
        // 409 CONFLICT = backend business rule rejected the archive (stock or movements present)
        const status = (err as { status?: number })?.status;
        if (status === 409) {
          this.error.set(this.mapLocationError(err, 'stock.location_config.archive_conflict'));
        } else {
          this.error.set(this.mapLocationError(err, 'stock.location_config.archive_error'));
        }
      },
    });
  }

  isCreateMode(): boolean {
    return this.locationCode === 'new';
  }

  pageTitle(): string {
    const label = this.currentLocation()
      ? this.locationDisplayName(this.currentLocation())
      : this.translate.instant('stock.location_config.edit_title');
    return this.isCreateMode()
      ? this.translate.instant('stock.location_config.page_title_create')
      : this.translate.instant('stock.location_config.page_title_edit', { label });
  }

  pageDescription(): string {
    return this.translate.instant(this.isCreateMode() ? 'stock.location_config.page_desc_create' : 'stock.location_config.page_desc_edit');
  }

  canArchive(): boolean {
    const location = this.currentLocation();
    if (!location) return false;
    // Light client-side guard: block when the location has children or non-empty stock (fast check from summary data).
    // The backend performs the authoritative check (including movement history) and returns 409 if needed.
    return Boolean(
      location.configured
      && Number(location.childrenCount ?? 0) === 0
      && Number(location.totalQuantity ?? 0) <= 0
    );
  }

  readonly stockOrMovements = computed(() => {
    const location = this.currentLocation();
    if (!location) return false;
    return Number(location.totalQuantity ?? 0) > 0 || Number(location.movementCount ?? 0) > 0;
  });

  readonly anyMovements = computed(() => {
    const location = this.currentLocation();
    return Number(location?.movementCount ?? 0) > 0;
  });

  requestActiveToggle(): void {
    if (this.saving()) return;
    this.showActiveConfirm.set(true);
  }

  toggleActive(): void {
    if (this.saving()) return;
    const location = this.currentLocation();
    if (!location) return;
    this.showActiveConfirm.set(false);
    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);
    this.locationStore.update(location.code, { active: !location.active }).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: (updated) => {
        this.saving.set(false);
        const active = updated?.active ?? location.active;
        const key = active ? 'stock.location_config.activate_success' : 'stock.location_config.deactivate_success';
        this.success.set(this.translate.instant(key));
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.mapLocationError(err, 'stock.location_config.toggle_error'));
      },
    });
  }

  activeConfirmTitle(): string {
    const location = this.currentLocation();
    const key = location?.active ? 'stock.location_config.deactivate_confirm' : 'stock.location_config.activate_confirm';
    return this.translate.instant(key);
  }

  activeConfirmMessage(): string {
    const location = this.currentLocation();
    const key = location?.active ? 'stock.location_config.deactivate_confirm_desc' : 'stock.location_config.activate_confirm_desc';
    const label = location ? this.locationDisplayName(location) : this.translate.instant('stock.location_config.location_unknown_label');
    return this.translate.instant(key, { label });
  }

  activeConfirmLabel(): string {
    const location = this.currentLocation();
    return this.translate.instant(location?.active ? 'stock.location_config.deactivate_btn' : 'stock.location_config.activate_btn');
  }

  locationTone(loc: StockLocationSummary): string {
    if (!loc.active) return 'inactive';
    if (!loc.configured) return 'audit';
    return 'active';
  }

  protected readonly locationTypeIcon = locationTypeIcon;
  readonly typeLabel = (type?: string): string => {
    const key = locationNameKey(type);
    return key ? this.translate.instant(key) : '';
  };

  parentLabel(code?: string): string {
    if (!code) return '';
    const loc = this.locationStore.activeLocations().find((l) => l.code === code);
    return loc ? this.locationDisplayName(loc) : this.translate.instant('stock.location_config.location_unknown_label');
  }

  /**
   * G1 : label prioritaire — la saisie utilisateur prime sur la clé i18n du type.
   */
  locationDisplayName(location: StockLocationSummary | null | undefined): string {
    if (!location) return '';
    if (location.label?.trim()) return location.label;
    const key = locationNameKey(location.type);
    return key ? this.translate.instant(key) : this.translate.instant('stock.location_config.location_unknown_label');
  }

  /**
   * G1 : même règle pour les nœuds de l'arbre.
   */
  displayLabel(node: LocationTreeNode): string {
    if (node.label?.trim()) return node.label;
    const key = locationNameKey(node.type);
    return key ? this.translate.instant(key) : this.translate.instant('stock.location_config.location_unknown_label');
  }

  locationPathDisplay(code: string): string {
    const path = resolveLocationPath(code, this.locationStore.activeLocations());
    if (path.length <= 1) return '';
    return path.map((location) => this.locationDisplayName(location as StockLocationSummary)).join(' / ');
  }

  nodeQty(node: LocationTreeNode): string | null {
    const meta = this.metaByCode().get((node.code || '').trim().toUpperCase());
    const q = meta?.quantitySummary ?? meta?.totalQuantity;
    return q != null ? String(q) : null;
  }

  rowTone(node: LocationTreeNode): string {
    if (!node.active) return 'inactive';
    const meta = this.metaByCode().get((node.code || '').trim().toUpperCase());
    if (meta && !meta.configured) return 'audit';
    return 'active';
  }
}
