import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { CreateLocationCommand, LocationKind, LocationPolicy, LocationTreeNode, childKindsFor } from '../../models/location.model';
import { resolveTreePath } from '../../utils/location-path';
import { LocationSelectorComponent } from '../../../../shared/business-selectors/location-selector/location-selector.component';

@Component({
  selector: 'app-location-create-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, LocationSelectorComponent],
  template: `
    <div class="modal-backdrop" (click)="close.emit()">
      <div class="modal-dialog" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <div>
            <h3 class="modal-title">{{ 'stock.organization.quick_create_title' | translate }}</h3>
            <p class="modal-subtitle">{{ 'stock.organization.quick_create_desc' | translate }}</p>
          </div>
          <button type="button" class="btn-close" (click)="close.emit()">&times;</button>
        </div>

        <div class="modal-body">
          <!-- Step 1: Parent Selection via LocationSelector -->
          <div class="form-group mb-4">
            <label class="smp-label font-bold">{{ 'stock.location_config.parent_location' | translate }}</label>
            <app-location-selector
              [selectedCode]="selectedParentCode()"
              [selectedLabel]="selectedParentLabel()"
              [selectableKinds]="parentSelectableKinds"
              [placeholder]="'stock.location_config.select_parent' | translate"
              (locationSelected)="onParentSelected($event)"
            />
          </div>

          <!-- Choose a type only from the backend policy for the selected parent. -->
          <p class="form-hint" *ngIf="!selectedParentCode()">{{ 'stock.organization.select_parent_for_kind' | translate }}</p>
          <p class="form-hint" *ngIf="selectedParentCode() && !policy">{{ 'stock.organization.policy_not_ready' | translate }}</p>
          <p class="form-hint error" *ngIf="selectedParentCode() && policy && childKindOptions().length === 0">{{ 'stock.organization.no_child_kind_allowed' | translate }}</p>

          <!-- Type selection is omitted when the policy allows only one kind. -->
          <div class="form-group mb-4" *ngIf="childKindOptions().length > 1">
            <label class="smp-label font-bold">{{ 'stock.location_config.config_type' | translate }}</label>
            <div class="kind-options">
              @for (kind of childKindOptions(); track kind) {
                <label class="kind-card" [class.selected]="selectedKind() === kind">
                  <input type="radio" name="kind" [checked]="selectedKind() === kind" [disabled]="saving" (change)="selectedKind.set(kind)" />
                  <div class="kind-text">
                    <span class="kind-title">{{ kindLabel(kind) | translate }}</span>
                    <span class="kind-desc">{{ kindDescription(kind) | translate }}</span>
                  </div>
                </label>
              }
            </div>
          </div>
          <div class="kind-fixed" *ngIf="childKindOptions().length === 1">
            <span class="smp-label">{{ 'stock.location_config.config_type' | translate }}</span>
            <strong>{{ kindLabel(childKindOptions()[0]) | translate }}</strong>
          </div>

          <div class="form-group mb-4">
            <label class="smp-label font-bold">{{ 'stock.location_config.config_label' | translate }}</label>
            <input
              type="text"
              class="smp-input"
              [placeholder]="'stock.location_config.label_placeholder' | translate"
              [ngModel]="locationLabel()"
              (ngModelChange)="locationLabel.set($event)"
              autofocus
            />
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="smp-action-secondary" [disabled]="saving" (click)="close.emit()">
            {{ 'stock.location_config.cancel_btn' | translate }}
          </button>
          <button
            type="button"
            class="smp-action-primary"
            [disabled]="!isValid() || saving"
            (click)="submit()"
          >
            {{ saving ? ('stock.location_config.saving_btn' | translate) : ('stock.location_config.create_btn' | translate) }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.6);backdrop-filter:blur(4px);z-index:999;display:flex;align-items:center;justify-content:center;padding:16px}
    .modal-dialog{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:14px;width:100%;max-width:520px;max-height:calc(100dvh - 32px);box-shadow:0 24px 48px rgba(0,0,0,.2);display:flex;flex-direction:column;overflow:hidden;animation:slideUp .2s ease-out}
    @keyframes slideUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
    .modal-header{padding:12px 18px;border-bottom:1px solid var(--smp-border);display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
    .modal-title{margin:0;font-size:1.15rem;font-weight:750;color:var(--smp-text)}
    .modal-subtitle{margin:2px 0 0;font-size:.875rem;line-height:1.35;color:var(--smp-muted)}
    .btn-close{background:none;border:none;font-size:1.5rem;line-height:1;color:var(--smp-muted);cursor:pointer;padding:0 4px;min-width:44px;min-height:44px}
    .btn-close:hover{color:var(--smp-danger)}
    .modal-body{padding:14px 18px;min-height:0;max-height:min(70vh,calc(100dvh - 156px));overflow-y:auto;overscroll-behavior:contain}
    .kind-options{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px}
    .kind-card{display:flex;align-items:flex-start;gap:8px;padding:8px;border:1px solid var(--smp-border);border-radius:10px;cursor:pointer;transition:all .15s;background:var(--smp-surface)}
    .kind-card:hover{border-color:var(--smp-primary);background:var(--smp-primary-soft)}
    .kind-card.selected{border-color:var(--smp-primary);background:var(--smp-primary-soft);box-shadow:0 0 0 1px var(--smp-primary)}
    .kind-card input{margin-top:3px}
    .kind-text{display:flex;flex-direction:column;gap:2px}
    .kind-title{font-size:.88rem;font-weight:700;color:var(--smp-text)}
    .kind-desc{font-size:.875rem;line-height:1.3;color:var(--smp-muted)}
    .form-hint{margin:0 0 12px;color:var(--smp-muted);font-size:.82rem;line-height:1.45}
    .form-hint.error{color:var(--smp-danger)}
    .kind-fixed{display:grid;gap:4px;padding:10px 12px;border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft)}
    .kind-fixed strong{color:var(--smp-text)}
    .modal-footer{padding:10px 18px;border-top:1px solid var(--smp-border);display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;background:var(--smp-surface-soft)}
    .modal-footer button:disabled{opacity:.6;cursor:not-allowed}
  `],
})
export class LocationCreateModalComponent {
  @Input() tree: LocationTreeNode[] = [];
  @Input() presetParentCode: string | null = null;
  @Input() policy: LocationPolicy | null = null;
  @Input() saving = false;

  @Output() close = new EventEmitter<void>();
  @Output() createLocation = new EventEmitter<CreateLocationCommand>();

  readonly selectedParentCode = signal<string>('');
  readonly selectedParentLabel = signal<string | null>(null);
  readonly locationLabel = signal<string>('');
  readonly selectedKind = signal<LocationKind.DEPARTMENT | LocationKind.STORAGE_AREA>(LocationKind.DEPARTMENT);

  /**
   * Parents autorisés : ROOT et DEPARTMENT peuvent recevoir des enfants.
   * STORAGE_AREA est une feuille et ne peut pas être parent.
   */
  readonly parentSelectableKinds: string[] = ['ROOT', 'DEPARTMENT'];

  ngOnInit(): void {
    if (this.presetParentCode) {
      this.selectedParentCode.set(this.presetParentCode);
      const path = resolveTreePath(this.presetParentCode, this.tree);
      if (path.length > 0) {
        const target = path[path.length - 1];
        this.selectedParentLabel.set(target.label || target.code);
      }
    }
    // Auto-select kind from policy
    const options = this.childKindOptions();
    if (options.length > 0) {
      this.selectedKind.set(options[0]);
    }
  }

  readonly childKindOptions = computed(() => {
    const code = this.selectedParentCode();
    if (!code || !this.policy) return [] as (LocationKind.DEPARTMENT | LocationKind.STORAGE_AREA)[];
    const parentPath = resolveTreePath(code, this.tree);
    if (parentPath.length === 0) return [] as (LocationKind.DEPARTMENT | LocationKind.STORAGE_AREA)[];
    const parent = parentPath[parentPath.length - 1];
    const allowed = childKindsFor(this.policy, parent.kind, parent.type);
    if (!allowed?.length) return [] as (LocationKind.DEPARTMENT | LocationKind.STORAGE_AREA)[];
    return allowed.filter(
      (k) => k === LocationKind.DEPARTMENT || k === LocationKind.STORAGE_AREA,
    ) as (LocationKind.DEPARTMENT | LocationKind.STORAGE_AREA)[];
  });

  readonly isValid = computed(() => {
    const label = this.locationLabel().trim();
    if (!label) return false;
    const parentCode = this.selectedParentCode();
    if (!parentCode || !this.policy) return false;
    const options = this.childKindOptions();
    if (options.length === 0) return false;
    if (!options.includes(this.selectedKind())) return false;
    return true;
  });

  onParentSelected(event: { code: string; label: string }): void {
    this.selectedParentCode.set(event.code);
    this.selectedParentLabel.set(event.label);
    // Auto-select first allowed kind for the new parent
    const options = this.childKindOptions();
    if (options.length > 0 && !options.includes(this.selectedKind())) {
      this.selectedKind.set(options[0]);
    }
  }

  kindLabel(kind: string): string {
    return kind === LocationKind.DEPARTMENT
      ? 'stock.location_config.kind_department_label'
      : 'stock.location_config.kind_storage_label';
  }

  kindDescription(kind: string): string {
    return kind === LocationKind.DEPARTMENT
      ? 'stock.location_config.kind_department_desc'
      : 'stock.location_config.kind_storage_desc';
  }

  submit(): void {
    if (!this.isValid()) return;
    const label = this.locationLabel().trim();
    const parentCode = this.selectedParentCode();
    const kind = this.selectedKind();

    this.createLocation.emit({
      label,
      kind,
      parentCode,
    });
  }
}
