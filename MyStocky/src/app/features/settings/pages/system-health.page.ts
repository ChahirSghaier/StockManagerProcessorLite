import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of, timer } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { SystemHealthResponse } from '../../../core/models/smp.types';
import { SystemRepository } from '../../../core/repositories/system.repository';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';

@Component({
  selector: 'app-system-health',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, PageHeaderComponent, TranslatePipe, RouterLink],
  template: `
    <app-page-header
      [eyebrow]="'system.health.eyebrow' | translate"
      [title]="'system.health.title' | translate"
      [description]="'system.health.description' | translate"
    />

    <section class="kpi-row">
      <article class="smp-card kpi-card">
        <span class="smp-pill">{{ 'system.health.status_pill' | translate }}</span>
        <div class="kpi-value" [class.text-success]="health()?.status === 'UP'" [class.text-warning]="health()?.status === 'DEGRADED'" [class.text-danger]="health()?.status === 'DOWN'">
          {{ statusLabel() }}
        </div>
        <small>{{ 'system.health.updated_auto' | translate }}</small>
      </article>
      <article class="smp-card kpi-card">
        <span class="smp-pill">{{ 'system.health.uptime_pill' | translate }}</span>
        <div class="kpi-value">{{ uptimeFormatted() }}</div>
        <small>{{ 'system.health.uptime_hint' | translate }}</small>
      </article>
      <article class="smp-card kpi-card">
        <span class="smp-pill">{{ 'system.health.db_pill' | translate }}</span>
        <div class="kpi-value" [class.text-success]="health()?.dbStatus === 'UP'" [class.text-danger]="health()?.dbStatus !== 'UP'">
          {{ dbStatusLabel() }}
        </div>
        <small>{{ 'system.health.db_hint' | translate }}</small>
      </article>
    </section>

    <section class="detail-grid">
      <article class="smp-card">
        <span class="smp-pill">{{ 'system.health.memory_pill' | translate }}</span>
        <div class="bar-box">
          <div class="bar-label">
            <span>{{ 'system.health.heap' | translate }}</span>
            <strong>{{ health()?.memory?.heapUsedMb }} MB / {{ health()?.memory?.heapMaxMb }} MB</strong>
          </div>
          <div class="bar-track">
            <div class="bar-fill" [style.width.%]="health()?.memory?.heapPercent" [class.bg-danger]="(health()?.memory?.heapPercent ?? 0) > 90" [class.bg-warning]="(health()?.memory?.heapPercent ?? 0) > 70 && (health()?.memory?.heapPercent ?? 0) <= 90"></div>
          </div>
          <small>{{ 'system.health.non_heap' | translate }}: {{ health()?.memory?.nonHeapUsedMb }} MB</small>
        </div>
      </article>

      <article class="smp-card">
        <span class="smp-pill">{{ 'system.health.disk_pill' | translate }}</span>
        <div class="bar-box">
          <div class="bar-label">
            <span>{{ 'system.health.usage' | translate }}</span>
            <strong>{{ health()?.disk?.freeGb }} GB / {{ health()?.disk?.totalGb }} GB</strong>
          </div>
          <div class="bar-track">
            <div class="bar-fill" [style.width.%]="health()?.disk?.usedPercent" [class.bg-danger]="(health()?.disk?.usedPercent ?? 0) > 90" [class.bg-warning]="(health()?.disk?.usedPercent ?? 0) > 75 && (health()?.disk?.usedPercent ?? 0) <= 90"></div>
          </div>
          <small>{{ 'system.health.used' | translate }}: {{ health()?.disk?.usedPercent }}%</small>
        </div>
      </article>

      <article class="smp-card">
        <span class="smp-pill">{{ 'system.health.jvm_pill' | translate }}</span>
        <div class="info-rows">
          <div><span>{{ 'system.health.threads' | translate }}</span><strong>{{ health()?.activeThreads }}</strong></div>
          <div><span>{{ 'system.health.version' | translate }}</span><strong>{{ health()?.jvmVersion }}</strong></div>
          <div><span>{{ 'system.health.os' | translate }}</span><strong>{{ health()?.osInfo }}</strong></div>
        </div>
      </article>
    </section>

    <section *ngIf="(health()?.warnings?.length ?? 0) > 0" class="warnings-box">
      <h3>{{ 'system.health.warnings_title' | translate }}</h3>
      <ul>
        <li *ngFor="let w of health()?.warnings">{{ w }}</li>
      </ul>
    </section>

    <section class="restart-guide">
      <h3>{{ 'system.health.restart_title' | translate }}</h3>
      <p>{{ 'system.health.restart_desc' | translate }}</p>
      <button class="smp-action-primary" type="button" (click)="restartApp()">{{ 'system.health.restart_btn' | translate }}</button>
    </section>

    <a routerLink="/app/admin/health" class="health-nav-card">
      <span class="health-nav-icon">📊</span>
      <div>
        <strong>{{ 'nav.health' | translate }}</strong>
        <span>{{ 'nav.health_desc' | translate }}</span>
      </div>
      <span class="health-nav-arrow">→</span>
    </a>
  `,
  styles: [
    `
      :host { display: flex; flex-direction: column; gap: var(--smp-space-5); padding: var(--smp-space-5); }
      .kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--smp-space-4); }
      .kpi-card .kpi-value { font-size: 1.8rem; font-weight: 900; margin: var(--smp-space-2) 0; }
      .text-success { color: var(--smp-success); }
      .text-warning { color: var(--smp-warning-deep); }
      .text-danger { color: var(--smp-danger); }
      .detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--smp-space-4); }
      .bar-box { display: flex; flex-direction: column; gap: var(--smp-space-2); margin-top: var(--smp-space-2); }
      .bar-label { display: flex; justify-content: space-between; align-items: center; }
      .bar-track { height: 10px; background: var(--smp-surface); border-radius: 999px; overflow: hidden; }
      .bar-fill { height: 100%; background: var(--smp-primary); border-radius: 999px; transition: width 0.5s ease; }
      .bar-fill.bg-warning { background: var(--smp-warning-deep); }
      .bar-fill.bg-danger { background: var(--smp-danger); }
      .info-rows { display: flex; flex-direction: column; gap: var(--smp-space-2); margin-top: var(--smp-space-2); }
      .info-rows div { display: flex; justify-content: space-between; align-items: center; padding: 4px 0; }
      .warnings-box { background: var(--smp-danger-soft); border: 1px solid var(--smp-danger); border-radius: 16px; padding: var(--smp-space-4); }
      .warnings-box h3 { margin: 0 0 var(--smp-space-2); color: var(--smp-danger); }
      .warnings-box ul { margin: 0; padding-inline-start: var(--smp-space-4); }
      .warnings-box li { color: var(--smp-danger); }
      .restart-guide { background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 16px; padding: var(--smp-space-4); }
      .restart-guide pre { background: var(--smp-bg); padding: var(--smp-space-3); border-radius: 8px; overflow-x: auto; font-size: .85rem; }
      .health-nav-card { display:grid; grid-template-columns:auto 1fr auto; gap:14px; align-items:center; padding:var(--smp-space-4); border:1px solid var(--smp-border); border-radius:18px; background:var(--smp-surface-soft); cursor:pointer; color:var(--smp-text); text-decoration:none; transition:all .15s ease; }
      .health-nav-card:hover { border-color:var(--smp-primary); background:var(--smp-primary-soft); }
      .health-nav-icon { width:42px; height:42px; display:grid; place-items:center; border-radius:13px; background:var(--smp-surface); font-size:1.3rem; border:1px solid var(--smp-border); }
      .health-nav-card div { min-width:0; }
      .health-nav-card div strong { display:block; font-size:.95rem; }
      .health-nav-card div span { display:block; color:var(--smp-muted); font-size:.82rem; margin-top:2px; }
      .health-nav-arrow { font-size:1.3rem; color:var(--smp-primary); }
    `,
  ],
})
export class SystemHealthPage implements OnInit {
  private readonly systemRepo = inject(SystemRepository);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly health = signal<SystemHealthResponse | undefined>(undefined);

  ngOnInit(): void {
    this.pollHealth();
  }

  private pollHealth(): void {
    timer(0, 30000).pipe(
      switchMap(() => this.systemRepo.health().pipe(
        catchError(() => of(undefined as unknown as SystemHealthResponse))
      )),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe((res) => {
      if (res && typeof res === 'object' && 'status' in res) {
        this.health.set(res);
      }
    });
  }

  statusLabel(): string {
    const s = this.health()?.status;
    if (s === 'UP') return this.translate.instant('system.health.status_up');
    if (s === 'DEGRADED') return this.translate.instant('system.health.status_degraded');
    if (s === 'DOWN') return this.translate.instant('system.health.status_down');
    return this.translate.instant('system.health.status_unknown');
  }

  uptimeFormatted(): string {
    const sec = this.health()?.uptimeSeconds ?? 0;
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const parts: string[] = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    parts.push(`${s}s`);
    return parts.join(' ');
  }

  dbStatusLabel(): string {
    const s = this.health()?.dbStatus;
    if (s === 'UP') return this.translate.instant('system.health.db_up');
    if (s === 'DOWN') return this.translate.instant('system.health.db_down');
    return s ?? '-';
  }

  restartApp(): void {
    const api = (window as any).electronAPI;
    if (api?.restartApp) {
      api.restartApp();
    }
  }
}
