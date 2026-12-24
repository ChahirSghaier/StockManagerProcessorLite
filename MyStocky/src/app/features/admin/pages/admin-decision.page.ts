import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import type { DecisionResponse, DecisionSignal, DecisionTimelineResponse, EntityType, SignalType } from '../services/decision.models';
import { DecisionRepository } from '../services/decision.repository';

const ENTITY_TYPES: EntityType[] = ['CUSTOMER', 'INVOICE', 'STOCK', 'PRICING'];
const FILTER_TYPES: (SignalType | 'ALL')[] = ['ALL', 'ALERT', 'RECOMMENDATION', 'INSIGHT'];

@Component({
  selector: 'app-admin-decision-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, PageHeaderComponent, EmptyStateComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'admin.decisions.eyebrow' | translate"
      [title]="'admin.decisions.title' | translate"
      [description]="'admin.decisions.description' | translate"
    />

    <section class="decision-form">
      <div class="entity-tabs">
        <button type="button" *ngFor="let et of ENTITY_TYPES"
          class="entity-tab" [class.active]="selectedType === et"
          (click)="selectedType = et">{{ 'admin.decisions.type_' + et.toLowerCase() | translate }}</button>
      </div>
      <div class="form-row">
        <input class="smp-input" type="text" [(ngModel)]="entityId"
          [placeholder]="'admin.decisions.entity_id_ph' | translate" />
        <input class="smp-date-input" type="date" [(ngModel)]="asOfDate"
          [title]="'admin.decisions.asof_label' | translate" />
        <button class="smp-action-primary" type="button" (click)="analyze()"
          [disabled]="!entityId || loading()">
          {{ 'admin.decisions.analyze_btn' | translate }}
        </button>
      </div>
      <div class="replay-hint" *ngIf="asOfDate">
        <span class="replay-badge">{{ 'admin.decisions.replay_badge' | translate }}</span>
        {{ asOfDate }}
      </div>
    </section>

    <ng-container *ngIf="result(); else idleOrLoading">
      <section class="results-header">
        <div class="filter-pills">
          <button type="button" *ngFor="let ft of FILTER_TYPES"
            class="pill" [class.active]="activeFilter() === ft"
            [class.pill-alert]="ft === 'ALERT'"
            [class.pill-recommendation]="ft === 'RECOMMENDATION'"
            [class.pill-insight]="ft === 'INSIGHT'"
            (click)="setFilter(ft)">
            {{ 'admin.decisions.filter_' + ft.toLowerCase() | translate }}
            <span class="pill-count" *ngIf="filterCount(ft) > 0">{{ filterCount(ft) }}</span>
          </button>
        </div>
        <span class="signal-summary" *ngIf="result()">
          {{ filteredSignals().length }} / {{ result()!.signals.length }}
          {{ 'admin.decisions.signals_label' | translate }}
        </span>
      </section>

      <section class="signal-list" *ngIf="filteredSignals().length; else noSignals">
        <div class="signal-card" *ngFor="let s of filteredSignals(); let i = index"
          [class.expanded]="expandedIndex() === i"
          (click)="toggleExpand(i)">
          <div class="signal-header">
            <span class="severity-badge" [class]="'sev-' + s.type.toLowerCase() + ' risk-' + s.riskLevel.toLowerCase()">
              {{ s.type }}
            </span>
            <div class="signal-info">
              <strong class="signal-label">{{ s.label }}</strong>
              <span class="signal-message">{{ s.message }}</span>
            </div>
            <div class="signal-meta">
              <span class="risk-tag" [class]="'risk-' + s.riskLevel.toLowerCase()">{{ s.riskLevel }}</span>
              <span class="rule-name">{{ s.ruleName }}</span>
            </div>
            <span class="expand-icon">{{ expandedIndex() === i ? '&#9660;' : '&#9654;' }}</span>
          </div>

          <div class="trace-panel" *ngIf="expandedIndex() === i && s.traces?.length">
            <h4 class="trace-title">{{ 'admin.decisions.traces_title' | translate }}</h4>
            <div class="trace-grid">
              <div class="trace-row" *ngFor="let t of s.traces">
                <span class="trace-key">{{ t.key }}</span>
                <span class="trace-value">{{ formatTraceValue(t.value) }}</span>
                <span class="trace-source">{{ t.source }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ng-template #noSignals>
        <app-empty-state
          icon="SV"
          [title]="'admin.decisions.empty_title' | translate"
          [description]="'admin.decisions.empty_desc' | translate" />
      </ng-template>
    </ng-container>

    <section class="timeline-section smp-card" *ngIf="result()">
      <h3 class="timeline-heading" (click)="showTimeline.set(!showTimeline())">
        <span class="timeline-toggle">{{ showTimeline() ? '&#9660;' : '&#9654;' }}</span>
        {{ 'admin.decisions.timeline_title' | translate }}
      </h3>

      <div class="timeline-body" *ngIf="showTimeline()">
        <div class="timeline-form">
          <label class="tl-field">
            <span>{{ 'admin.decisions.timeline_from' | translate }}</span>
            <input class="smp-date-input" type="date" [(ngModel)]="timelineFrom" />
          </label>
          <label class="tl-field">
            <span>{{ 'admin.decisions.timeline_to' | translate }}</span>
            <input class="smp-date-input" type="date" [(ngModel)]="timelineTo" />
          </label>
          <button class="smp-action-primary" type="button" (click)="compareTimeline()"
            [disabled]="!timelineFrom || !timelineTo || timelineLoading()">
            {{ 'admin.decisions.timeline_btn' | translate }}
          </button>
        </div>

        <ng-container *ngIf="timelineResult()">
          <div class="tl-stats">
            <span class="tl-stat stat-appeared">{{ 'admin.decisions.tl_appeared' | translate }}: {{ timelineResult()!.appearedCount }}</span>
            <span class="tl-stat stat-disappeared">{{ 'admin.decisions.tl_disappeared' | translate }}: {{ timelineResult()!.disappearedCount }}</span>
            <span class="tl-stat stat-escalated">{{ 'admin.decisions.tl_escalated' | translate }}: {{ timelineResult()!.escalatedCount }}</span>
            <span class="tl-stat stat-deescalated">{{ 'admin.decisions.tl_deescalated' | translate }}: {{ timelineResult()!.deEscalatedCount }}</span>
            <span class="tl-stat stat-unchanged">{{ 'admin.decisions.tl_unchanged' | translate }}: {{ timelineResult()!.unchangedCount }}</span>
          </div>

          <div class="tl-changes" *ngIf="timelineResult()!.changes.length; else noTimelineChanges">
            <div class="tl-change-row" *ngFor="let c of timelineResult()!.changes">
              <span class="tl-change-badge" [class]="'ch-' + c.changeType.toLowerCase()">{{ c.changeType }}</span>
              <div class="tl-change-info">
                <strong>{{ c.label }}</strong>
                <span class="tl-change-msg">{{ c.message }}</span>
              </div>
              <div class="tl-change-risks" *ngIf="c.previousRisk && c.currentRisk">
                <span class="risk-tag" [class]="'risk-' + c.previousRisk.toLowerCase()">{{ c.previousRisk }}</span>
                <span class="tl-arrow">&#8594;</span>
                <span class="risk-tag" [class]="'risk-' + c.currentRisk.toLowerCase()">{{ c.currentRisk }}</span>
              </div>
              <div class="tl-change-risks" *ngIf="!c.previousRisk && c.currentRisk">
                <span class="tl-arrow">&#8594;</span>
                <span class="risk-tag" [class]="'risk-' + c.currentRisk.toLowerCase()">{{ c.currentRisk }}</span>
              </div>
              <div class="tl-change-risks" *ngIf="c.previousRisk && !c.currentRisk">
                <span class="risk-tag" [class]="'risk-' + c.previousRisk.toLowerCase()">{{ c.previousRisk }}</span>
                <span class="tl-arrow">&#8594;</span>
                <span class="risk-tag">X</span>
              </div>
              <span class="rule-name">{{ c.ruleName }}</span>
            </div>
          </div>
          <ng-template #noTimelineChanges>
            <p class="tl-empty">{{ 'admin.decisions.tl_no_changes' | translate }}</p>
          </ng-template>
        </ng-container>

        <app-empty-state *ngIf="timelineLoading()"
          icon="SV" [title]="'admin.decisions.loading_title' | translate"
          [description]="'admin.decisions.loading_desc' | translate" />
      </div>
    </section>

    <ng-template #idleOrLoading>
      <app-empty-state *ngIf="!loading() && !result() && !error()"
        icon="SV" [title]="'admin.decisions.idle_title' | translate"
        [description]="'admin.decisions.idle_desc' | translate" />
      <app-empty-state *ngIf="loading()"
        icon="SV" [title]="'admin.decisions.loading_title' | translate"
        [description]="'admin.decisions.loading_desc' | translate" />
    </ng-template>

    <p class="msg error" *ngIf="error()">{{ error() }}</p>
  `,
  styles: [`
    .decision-form { margin-bottom: 1.5rem; }
    .entity-tabs { display: flex; gap: 4px; margin-bottom: 12px; flex-wrap: wrap; }
    .entity-tab { padding: 6px 14px; border-radius: 8px 8px 0 0; border: 1px solid var(--smp-border, #334155); border-bottom: 2px solid transparent; background: var(--smp-surface-soft, #0F172A); color: var(--smp-text-secondary, #94A3B8); font-size: .82rem; cursor: pointer; transition: all .15s; font-weight: 600; }
    .entity-tab:hover { color: var(--smp-text, #F1F5F9); }
    .entity-tab.active { background: var(--smp-surface, #1E293B); border-bottom-color: var(--smp-primary, #3B82F6); color: var(--smp-text, #F1F5F9); }
    .form-row { display: flex; gap: 10px; }
    .smp-input { flex: 1; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--smp-border, #334155); background: var(--smp-surface, #1E293B); color: var(--smp-text, #F1F5F9); font-size: .85rem; }
    .smp-date-input { padding: 8px 12px; border-radius: 8px; border: 1px solid var(--smp-border, #334155); background: var(--smp-surface, #1E293B); color: var(--smp-text, #F1F5F9); font-size: .85rem; max-width: 170px; color-scheme: dark; }
    .replay-hint { display: flex; align-items: center; gap: 10px; margin-top: 8px; font-size: .82rem; color: var(--smp-text-secondary, #94A3B8); }
    .replay-badge { padding: 2px 10px; border-radius: 12px; background: #3B1F4E; color: #D8B4FE; font-size: .72rem; font-weight: 700; text-transform: uppercase; }

    .results-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
    .filter-pills { display: flex; gap: 6px; flex-wrap: wrap; }
    .pill { padding: 5px 12px; border-radius: 20px; border: 1px solid var(--smp-border, #334155); background: var(--smp-surface-soft, #0F172A); color: var(--smp-text-secondary, #94A3B8); font-size: .78rem; cursor: pointer; transition: all .15s; font-weight: 600; display: flex; align-items: center; gap: 6px; }
    .pill:hover { color: var(--smp-text, #F1F5F9); }
    .pill.active { background: var(--smp-surface, #1E293B); border-color: var(--smp-primary, #3B82F6); color: var(--smp-text, #F1F5F9); }
    .pill.active.pill-alert { border-color: var(--smp-danger, #EF4444); color: #FCA5A5; }
    .pill.active.pill-recommendation { border-color: var(--smp-primary, #3B82F6); color: #93C5FD; }
    .pill.active.pill-insight { border-color: var(--smp-text-secondary, #94A3B8); color: var(--smp-text-secondary, #94A3B8); }
    .pill-count { background: var(--smp-surface-soft); padding: 1px 7px; border-radius: 12px; font-size: .7rem; }
    .signal-summary { font-size: .8rem; color: var(--smp-text-secondary, #94A3B8); white-space: nowrap; }

    .signal-list { display: grid; gap: 6px; }
    .signal-card { border-radius: 12px; border: 1px solid var(--smp-border-soft, #1E293B); background: var(--smp-surface, #1E293B); overflow: hidden; cursor: pointer; transition: border-color .15s; }
    .signal-card:hover { border-color: var(--smp-border, #334155); }
    .signal-card.expanded { border-color: var(--smp-primary, #3B82F6); }
    .signal-header { display: flex; align-items: center; gap: 12px; padding: 12px 14px; }
    .severity-badge { padding: 4px 10px; border-radius: 6px; font-size: .68rem; font-weight: 800; text-transform: uppercase; letter-spacing: .3px; white-space: nowrap; flex-shrink: 0; }
    .sev-alert.risk-high { background: #7F1D1D; color: #FCA5A5; }
    .sev-alert.risk-medium { background: #78350F; color: #FDE68A; }
    .sev-alert.risk-low { background: #451A03; color: #FDBA74; }
    .sev-recommendation.risk-high { background: #1E3A5F; color: #93C5FD; }
    .sev-recommendation.risk-medium { background: #1E3A5F; color: #93C5FD; }
    .sev-recommendation.risk-low { background: #1E3A5F; color: #BFDBFE; }
    .sev-insight { background: var(--smp-surface-soft, #0F172A); color: var(--smp-text-secondary, #94A3B8); }
    .signal-info { flex: 1; min-width: 0; display: grid; gap: 2px; }
    .signal-label { font-size: .88rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .signal-message { font-size: .78rem; color: var(--smp-text-secondary, #94A3B8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .signal-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .risk-tag { padding: 2px 9px; border-radius: 12px; font-size: .7rem; font-weight: 700; }
    .risk-high { background: #7F1D1D; color: #FCA5A5; }
    .risk-medium { background: #78350F; color: #FDE68A; }
    .risk-low { background: var(--smp-surface-soft, #0F172A); color: var(--smp-text-secondary, #94A3B8); }
    .rule-name { font-size: .7rem; color: var(--smp-text-secondary, #94A3B8); font-family: monospace; }
    .expand-icon { font-size: .7rem; color: var(--smp-text-secondary, #94A3B8); flex-shrink: 0; }

    .trace-panel { border-top: 1px solid var(--smp-border-soft, #1E293B); padding: 12px 14px 14px; }
    .trace-title { font-size: .78rem; text-transform: uppercase; letter-spacing: .4px; color: var(--smp-text-secondary, #94A3B8); margin: 0 0 10px; }
    .trace-grid { display: grid; gap: 6px; font-size: .82rem; }
    .trace-row { display: flex; gap: 10px; align-items: baseline; padding: 5px 8px; border-radius: 6px; background: var(--smp-surface-soft, #0F172A); }
    .trace-key { font-weight: 700; min-width: 140px; color: var(--smp-text, #F1F5F9); font-family: monospace; }
    .trace-value { flex: 1; color: var(--smp-text-secondary, #94A3B8); font-family: monospace; word-break: break-all; }
    .trace-source { font-size: .72rem; color: var(--smp-muted, #64748B); font-family: monospace; text-align: end; }

    .msg { border-radius: 12px; padding: 10px 12px; font-weight: 800; text-align: center; margin-top: 1rem; }
    .msg.error { color: var(--smp-danger, #EF4444); background: var(--smp-danger-soft, #7F1D1D); }

    .timeline-section { margin-top: 24px; display: grid; gap: 0; }
    .timeline-heading { display: flex; align-items: center; gap: 10px; font-size: .95rem; margin: 0; padding: 14px 16px; cursor: pointer; user-select: none; border-radius: 12px; transition: background .15s; }
    .timeline-heading:hover { background: var(--smp-surface-soft, #0F172A); }
    .timeline-toggle { font-size: .7rem; color: var(--smp-text-secondary, #94A3B8); }
    .timeline-body { padding: 0 16px 16px; display: grid; gap: 14px; }
    .timeline-form { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
    .tl-field { display: grid; gap: 4px; }
    .tl-field span { font-size: .78rem; color: var(--smp-text-secondary, #94A3B8); }
    .tl-stats { display: flex; gap: 10px; flex-wrap: wrap; }
    .tl-stat { padding: 4px 12px; border-radius: 20px; font-size: .78rem; font-weight: 700; }
    .stat-appeared { background: #064E3B; color: #D1FAE5; }
    .stat-disappeared { background: #451A03; color: #FDBA74; }
    .stat-escalated { background: #7F1D1D; color: #FCA5A5; }
    .stat-deescalated { background: #1E3A5F; color: #93C5FD; }
    .stat-unchanged { background: var(--smp-surface-soft, #0F172A); color: var(--smp-text-secondary, #94A3B8); }
    .tl-changes { display: grid; gap: 6px; }
    .tl-change-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; background: var(--smp-surface-soft, #0F172A); flex-wrap: wrap; }
    .tl-change-badge { padding: 3px 10px; border-radius: 6px; font-size: .68rem; font-weight: 800; text-transform: uppercase; white-space: nowrap; }
    .ch-appeared { background: #064E3B; color: #D1FAE5; }
    .ch-disappeared { background: #451A03; color: #FDBA74; }
    .ch-escalated { background: #7F1D1D; color: #FCA5A5; }
    .ch-de_escalated { background: #1E3A5F; color: #93C5FD; }
    .tl-change-info { flex: 1; min-width: 0; display: grid; gap: 2px; }
    .tl-change-info strong { font-size: .85rem; }
    .tl-change-msg { font-size: .75rem; color: var(--smp-text-secondary, #94A3B8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tl-change-risks { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .tl-arrow { color: var(--smp-text-secondary, #94A3B8); font-size: .8rem; }
    .tl-empty { font-size: .85rem; color: var(--smp-text-secondary, #94A3B8); text-align: center; padding: 12px; }

    :host-context(html[dir="rtl"]) .signal-header { direction: rtl; }
    :host-context(html[dir="rtl"]) .trace-row { direction: rtl; }
    :host-context(html[dir="rtl"]) .entity-tabs { direction: rtl; }
  `],
})
export class AdminDecisionPage {
  private readonly repo = inject(DecisionRepository);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translate = inject(TranslateService);

  readonly ENTITY_TYPES = ENTITY_TYPES;
  readonly FILTER_TYPES = FILTER_TYPES;

  readonly loading = signal(false);
  readonly result = signal<DecisionResponse | null>(null);
  readonly error = signal<string | null>(null);
  readonly activeFilter = signal<SignalType | 'ALL'>('ALL');
  readonly expandedIndex = signal<number | null>(null);

  selectedType: EntityType = 'CUSTOMER';
  entityId = '';
  asOfDate = '';

  readonly showTimeline = signal(false);
  readonly timelineLoading = signal(false);
  readonly timelineResult = signal<DecisionTimelineResponse | null>(null);
  timelineFrom = '';
  timelineTo = '';

  readonly filteredSignals = signal<DecisionSignal[]>([]);

  setFilter(ft: SignalType | 'ALL'): void {
    this.activeFilter.set(ft);
    this.applyFilter();
  }

  filterCount(type: SignalType | 'ALL'): number {
    const r = this.result();
    if (!r) return 0;
    if (type === 'ALL') return r.signals.length;
    return r.signals.filter(s => s.type === type).length;
  }

  analyze(): void {
    if (!this.entityId) return;
    this.loading.set(true);
    this.error.set(null);
    this.result.set(null);
    this.expandedIndex.set(null);

    const asOfParam = this.asOfDate || undefined;
    this.repo.getDecisions(this.selectedType, this.entityId, asOfParam).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError((err) => {
        this.error.set(err.status === 400
          ? this.translate.instant('admin.decisions.error_invalid_request')
          : this.translate.instant('admin.decisions.error_analysis_failed'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe((r) => {
      if (r) {
        this.result.set(r);
        this.applyFilter();
      }
    });
  }

  applyFilter(): void {
    const r = this.result();
    if (!r) { this.filteredSignals.set([]); return; }
    const f = this.activeFilter();
    if (f === 'ALL') { this.filteredSignals.set(r.signals); return; }
    this.filteredSignals.set(r.signals.filter(s => s.type === f));
  }

  toggleExpand(index: number): void {
    this.expandedIndex.update(curr => curr === index ? null : index);
  }

  compareTimeline(): void {
    if (!this.timelineFrom || !this.timelineTo) return;
    this.timelineLoading.set(true);
    this.timelineResult.set(null);

    this.repo.getTimeline(this.selectedType, this.entityId, this.timelineFrom, this.timelineTo).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(() => of(null)),
      finalize(() => this.timelineLoading.set(false)),
    ).subscribe((r) => {
      if (r) this.timelineResult.set(r);
    });
  }

  formatTraceValue(value: unknown): string {
    if (value === null || value === undefined) return '—';
    if (Array.isArray(value)) return value.join(', ');
    return String(value);
  }
}
