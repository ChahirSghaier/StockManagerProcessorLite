import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { ToastService } from '../../../core/services/toast.service';
import { PromotionDefinition } from '../services/promotion.models';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { PromotionRepository } from '../services/promotion.repository';
import { PromotionIntentFactory } from '../services/promotion-intent.factory';

const TODAY = new Date();
const SEGMENTS = ['NEW', 'ACTIVE', 'LOYAL', 'VIP', 'DORMANT', 'LOST'];
const LOYALTY_LEVELS = ['GOLD', 'SILVER', 'BRONZE'];

@Component({
  selector: 'app-admin-promotions-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, PageHeaderComponent, KpiCardComponent, SkeletonListComponent, EmptyStateComponent, ErrorStateComponent, ConfirmModalComponent, TranslatePipe, SmpEnumPipe],
  template: `
    <app-page-header
      [eyebrow]="'admin.promotions.eyebrow' | translate"
      [title]="'admin.promotions.title' | translate"
      [description]="'admin.promotions.description' | translate"
    >
      <button class="smp-action-primary" type="button" (click)="startNew()" [disabled]="!!editing()">
        {{ 'admin.promotions.add_btn' | translate }}
      </button>
    </app-page-header>

    <app-error-state
      *ngIf="error() as err"
      [title]="'admin.promotions.error_title' | translate"
      [description]="err"
      [retryLabel]="'admin.promotions.retry_btn' | translate"
      (retry)="load()"
    />

    <ng-container *ngIf="!error()">
    <section class="promo-kpi-row">
      <app-kpi-card [label]="'admin.promotions.kpi_total' | translate" value="{{ promotions().length }}" hint="" tone="primary" />
      <app-kpi-card [label]="'admin.promotions.kpi_active' | translate" value="{{ activeCount }}" hint="" tone="success" />
      <app-kpi-card [label]="'admin.promotions.kpi_expired' | translate" value="{{ expiredCount }}" hint="" tone="warning" />
    </section>

    <section *ngIf="editing() as edit" class="promo-form smp-card">
      <h3>{{ edit.id ? ('admin.promotions.edit_title' | translate) : ('admin.promotions.new_title' | translate) }}</h3>
      <div class="form-grid">
        <label><span>{{ 'admin.promotions.name' | translate }}</span>
          <input type="text" [(ngModel)]="edit.name" name="promoName" required /></label>
        <label><span>{{ 'admin.promotions.description' | translate }}</span>
          <input type="text" [(ngModel)]="edit.description" name="promoDesc" /></label>
        <label class="checkbox-label"><span>{{ 'admin.promotions.active' | translate }}</span>
          <input type="checkbox" [(ngModel)]="edit.active" name="promoActive" /></label>
        <label><span>{{ 'admin.promotions.priority' | translate }}</span>
          <input type="number" [(ngModel)]="edit.priority" name="promoPriority" min="1" max="100" /></label>
        <label><span>{{ 'admin.promotions.condition' | translate }}</span>
          <select [(ngModel)]="edit.conditionType" name="promoCondition">
            <option value="NONE">{{ 'admin.promotions.cond_none' | translate }}</option>
            <option value="MIN_QTY">{{ 'admin.promotions.cond_min_qty' | translate }}</option>
            <option value="MIN_TOTAL">{{ 'admin.promotions.cond_min_total' | translate }}</option>
            <option value="CATEGORY">{{ 'admin.promotions.cond_category' | translate }}</option>
            <option value="DATE_RANGE">{{ 'admin.promotions.cond_date' | translate }}</option>
          </select></label>
        <label *ngIf="edit.conditionType === 'MIN_QTY'">
          <span>{{ 'admin.promotions.min_qty' | translate }}</span>
          <input type="number" [(ngModel)]="conditionCfg.minQuantity" name="promoMinQty" min="1" /></label>
        <label *ngIf="edit.conditionType === 'MIN_TOTAL'">
          <span>{{ 'admin.promotions.min_total' | translate }}</span>
          <input type="number" [(ngModel)]="conditionCfg.minTotal" name="promoMinTotal" min="0" step="0.5" /></label>
        <label *ngIf="edit.conditionType === 'CATEGORY'">
          <span>{{ 'admin.promotions.category' | translate }}</span>
          <input type="text" [(ngModel)]="conditionCfg.category" name="promoCategory" /></label>
        <div *ngIf="edit.conditionType === 'DATE_RANGE'" class="date-range">
          <label><span>{{ 'admin.promotions.start_date' | translate }}</span>
            <input type="date" [(ngModel)]="edit.startDate" name="promoStart" /></label>
          <label><span>{{ 'admin.promotions.end_date' | translate }}</span>
            <input type="date" [(ngModel)]="edit.endDate" name="promoEnd" /></label>
        </div>
        <div class="eligibility-section">
          <span class="eligibility-title">{{ 'admin.promotions.eligible_title' | translate }}</span>
          <div class="chip-group">
            <label class="chip" *ngFor="let s of SEGMENTS" [class.selected]="selectedSegments().includes(s)">
              <input type="checkbox" [value]="s" [checked]="selectedSegments().includes(s)" (change)="toggleSegment(s)" />
              {{ 'admin.segments.' + s | translate }}
            </label>
          </div>
          <span class="eligibility-sub">{{ 'admin.promotions.eligible_loyalty' | translate }}</span>
          <div class="chip-group">
            <label class="chip" *ngFor="let l of LOYALTY_LEVELS" [class.selected]="selectedLoyalty().includes(l)">
              <input type="checkbox" [value]="l" [checked]="selectedLoyalty().includes(l)" (change)="toggleLoyalty(l)" />
              {{ l }}
            </label>
          </div>
        </div>
        <label><span>{{ 'admin.promotions.effect' | translate }}</span>
          <select [(ngModel)]="edit.effectType" name="promoEffect">
            <option value="PERCENT">{{ 'admin.promotions.eff_percent' | translate }}</option>
            <option value="FIXED_AMOUNT">{{ 'admin.promotions.eff_amount' | translate }}</option>
            <option value="FIXED_PRICE">{{ 'admin.promotions.eff_price' | translate }}</option>
          </select></label>
        <label *ngIf="edit.effectType === 'PERCENT'">
          <span>{{ 'admin.promotions.percent' | translate }}</span>
          <input type="number" [(ngModel)]="effectCfg.percent" name="promoPct" min="1" max="100" /></label>
        <label *ngIf="edit.effectType === 'FIXED_AMOUNT'">
          <span>{{ 'admin.promotions.amount' | translate }}</span>
          <input type="number" [(ngModel)]="effectCfg.amount" name="promoAmt" min="0" step="0.5" /></label>
        <label *ngIf="edit.effectType === 'FIXED_PRICE'">
          <span>{{ 'admin.promotions.price' | translate }}</span>
          <input type="number" [(ngModel)]="effectCfg.price" name="promoPrice" min="0" step="0.5" /></label>
      </div>
      <div class="form-actions">
        <button class="smp-action-primary" type="button" (click)="save()" [disabled]="saving() || !edit.name">
          {{ saving() ? ('admin.promotions.saving' | translate) : ('admin.promotions.save_btn' | translate) }}
        </button>
        <button class="smp-action-secondary" type="button" (click)="cancelEdit()">
          {{ 'admin.promotions.cancel' | translate }}
        </button>
      </div>
    </section>

    <section class="promo-list smp-card" *ngIf="!editing()">
      <app-skeleton-list *ngIf="loading()" variant="card" [rows]="6" />
      <app-empty-state *ngIf="!loading() && promotions().length === 0"
        icon="promotions"
        [title]="'admin.promotions.empty_title' | translate"
        [description]="'admin.promotions.empty_desc' | translate"
      />
      <div *ngFor="let p of promotions()" class="promo-row" [class.expired]="isExpired(p)">
        <div class="promo-info">
          <strong>{{ p.name }}</strong>
          <span class="promo-meta">{{ p.conditionType | smpEnum }} / {{ p.effectType | smpEnum }} &middot; priority {{ p.priority }}</span>
          <span *ngIf="isExpired(p)" class="expired-badge">{{ 'admin.promotions.badge_expired' | translate }}</span>
        </div>
        <div class="promo-status">
          <span class="status-dot" [class.active]="p.active && !isExpired(p)" [class.inactive]="!p.active || isExpired(p)"></span>
          <button class="smp-action-ghost sm" (click)="editPromo(p)" [disabled]="!!editing()">{{ 'admin.promotions.edit' | translate }}</button>
          <button class="smp-action-ghost sm danger" (click)="confirmDelete(p)" [disabled]="!!editing()">{{ 'admin.promotions.delete' | translate }}</button>
        </div>
      </div>
    </section>
    </ng-container>

    <app-confirm-modal
      [isOpen]="!!deleting()"
      [title]="'admin.promotions.confirm_title' | translate"
      [message]="deleteMessage()"
      tone="danger"
      [confirmLabel]="'admin.promotions.confirm_yes' | translate"
      [cancelLabel]="'admin.promotions.cancel' | translate"
      [processing]="saving()"
      (confirm)="doDelete()"
      (cancel)="deleting.set(null)"
    />
  `,
  styles: [`
    .promo-kpi-row{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:18px}
    .promo-form{display:grid;gap:18px;margin-bottom:24px}.form-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.form-grid label{display:grid;gap:5px}.form-grid label span{font-size:.8rem;font-weight:850;color:var(--smp-muted)}.form-grid input,.form-grid select{padding:8px 11px;border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface);font-size:.9rem}.checkbox-label{flex-direction:row;align-items:center;gap:10px}.checkbox-label input{width:20px;height:20px}.date-range{display:grid;grid-template-columns:1fr 1fr;gap:10px;grid-column:1/-1}.form-actions{display:flex;gap:12px;justify-content:flex-end;padding-top:8px}
    .eligibility-section{display:grid;gap:8px;grid-column:1/-1;padding:14px;border:1px dashed var(--smp-border-strong);border-radius:14px;background:var(--smp-surface-soft)}.eligibility-title{font-size:.8rem;font-weight:850;color:var(--smp-muted)}.eligibility-sub{font-size:.75rem;color:var(--smp-muted);margin-top:4px}.chip-group{display:flex;flex-wrap:wrap;gap:6px}.chip{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:999px;border:1px solid var(--smp-border);background:var(--smp-surface);font-size:.8rem;cursor:pointer;transition:all .15s}.chip.selected{background:var(--smp-primary-soft);border-color:var(--smp-primary);color:var(--smp-primary);font-weight:850}.chip input{display:none}
    .promo-list{display:grid;gap:4px}.promo-row{display:flex;justify-content:space-between;align-items:center;padding:12px 15px;border-radius:14px;transition:background .15s;gap:12px}.promo-row:hover{background:var(--smp-surface-soft)}.promo-row.expired{opacity:.6}.promo-info{display:grid;gap:2px}.promo-info strong{font-size:1rem}.promo-meta{font-size:.78rem;color:var(--smp-muted)}
    .expired-badge{font-size:.68rem;font-weight:850;color:var(--smp-warning);background:var(--smp-warning-soft);padding:1px 8px;border-radius:999px;width:fit-content}
    .promo-status{display:flex;align-items:center;gap:10px}.status-dot{width:9px;height:9px;border-radius:50%}.status-dot.active{background:var(--smp-success)}.status-dot.inactive{background:var(--smp-border)}
    button.danger{color:var(--smp-danger)}button.danger:hover{background:var(--smp-danger-soft)}
    :host-context(html[dir="rtl"]) .promo-row{direction:rtl}:host-context(html[dir="rtl"]) .promo-form{direction:rtl}:host-context(html[dir="rtl"]) .form-actions{justify-content:flex-start}
  `],
})
export class AdminPromotionsPage implements OnInit {
  protected readonly repo = inject(PromotionRepository);
  private readonly promoIntentFactory = inject(PromotionIntentFactory);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly SEGMENTS = SEGMENTS;
  readonly LOYALTY_LEVELS = LOYALTY_LEVELS;

  readonly promotions = signal<PromotionDefinition[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly deleting = signal<PromotionDefinition | null>(null);
  readonly editing = signal<PromotionDefinition | null>(null);

  readonly selectedSegments = signal<string[]>([]);
  readonly selectedLoyalty = signal<string[]>([]);

  readonly conditionCfg: { minQuantity?: number; minTotal?: number; category?: string } = {};
  readonly effectCfg: { percent?: number; amount?: number; price?: number } = {};

  get activeCount(): number { return this.promotions().filter(p => p.active && !this.isExpired(p)).length; }
  get expiredCount(): number { return this.promotions().filter(p => this.isExpired(p)).length; }

  ngOnInit(): void { this.load(); }

  readonly deleteMessage = computed(() => {
    const p = this.deleting();
    return p ? this.translate.instant('admin.promotions.confirm_desc') + ' ' + p.name + ' ?' : '';
  });

  isExpired(p: PromotionDefinition): boolean {
    if (!p.active) return false;
    if (!p.endDate) return false;
    return new Date(p.endDate) < TODAY;
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repo.list().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({ next: (page) => this.promotions.set(page.content), error: () => { this.error.set(this.translate.instant('admin.promotions.load_error')); this.promotions.set([]); } });
  }

  toggleSegment(s: string): void {
    this.selectedSegments.update(list =>
      list.includes(s) ? list.filter(x => x !== s) : [...list, s]);
  }

  toggleLoyalty(l: string): void {
    this.selectedLoyalty.update(list =>
      list.includes(l) ? list.filter(x => x !== l) : [...list, l]);
  }

  startNew(): void {
    this.resetCfg();
    this.selectedSegments.set([]);
    this.selectedLoyalty.set([]);
    this.editing.set({ name: '', active: true, priority: 35, conditionType: 'NONE', effectType: 'PERCENT' });
  }

  editPromo(p: PromotionDefinition): void {
    this.resetCfg();
    this.editing.set({ ...p });
    this.selectedSegments.set(parseJsonArr(p.eligibleSegments));
    this.selectedLoyalty.set(parseJsonArr(p.eligibleLoyaltyLevels));
    if (p.conditionConfig) { try { Object.assign(this.conditionCfg, JSON.parse(p.conditionConfig)); } catch { /* ignore */ } }
    if (p.effectConfig) { try { Object.assign(this.effectCfg, JSON.parse(p.effectConfig)); } catch { /* ignore */ } }
  }

  cancelEdit(): void { this.editing.set(null); this.resetCfg(); }

  save(): void {
    const edit = this.editing();
    if (!edit || !edit.name?.trim()) return;
    this.saving.set(true);
    edit.conditionConfig = JSON.stringify(this.conditionCfg);
    edit.eligibleSegments = JSON.stringify(this.selectedSegments());
    edit.eligibleLoyaltyLevels = JSON.stringify(this.selectedLoyalty());
    edit.effectConfig = JSON.stringify(this.effectCfg);
    if (edit.id) { this.promoIntentFactory.update(edit.id, edit); } else { this.promoIntentFactory.create(edit); }
    const obs = edit.id ? this.repo.update(edit.id, edit) : this.repo.create(edit);
    obs.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.toast.success(this.translate.instant('admin.promotions.saved'));
          this.editing.set(null); this.resetCfg(); this.load();
        },
        error: () => this.toast.error(this.translate.instant('admin.promotions.save_error')),
      });
  }

  confirmDelete(p: PromotionDefinition): void { this.deleting.set(p); }

  doDelete(): void {
    const p = this.deleting();
    if (!p?.id) return;
    this.deleting.set(null);
    this.promoIntentFactory.delete(p.id);
    this.repo.delete(p.id).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => { this.toast.success(this.translate.instant('admin.promotions.deleted')); this.load(); },
        error: () => this.toast.error(this.translate.instant('admin.promotions.delete_error')),
      });
  }

  private resetCfg(): void {
    delete this.conditionCfg.minQuantity;
    delete this.conditionCfg.minTotal;
    delete this.conditionCfg.category;
    delete this.effectCfg.percent;
    delete this.effectCfg.amount;
    delete this.effectCfg.price;
    this.selectedSegments.set([]);
    this.selectedLoyalty.set([]);
  }
}

function parseJsonArr(json: string | undefined | null): string[] {
  if (!json) return [];
  try { return JSON.parse(json); } catch { return []; }
}
