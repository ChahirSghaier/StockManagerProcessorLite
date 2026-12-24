import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { animate, style, transition, trigger } from '@angular/animations';
import { TranslatePipe } from '@ngx-translate/core';
import { DiagnosticStep } from '../../core/services/startup-diagnostic.service';

@Component({
  selector: 'app-splash-screen',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="splash-screen" [@fadeIn] [class.outro]="mode === 'outro'">
      <div class="splash-content">

        <!-- Brand -->
        <div class="splash-brand">
          <div class="logo-mark">
            <img src="assets/icone_512.webp" alt="SMP Lite" />
          </div>
          <div class="logo-text">
            <span class="logo-smp">SMP</span>
            <span class="logo-lite">Lite</span>
          </div>
          <p class="splash-subtitle">{{ 'splash.tagline' | translate }}</p>
        </div>

        <!-- Normal progress (intro mode, no failure) -->
        <ng-container *ngIf="mode !== 'outro' && !hasFailure">

          <div class="step-list">
            <div class="step-item" *ngFor="let d of diagnostics; trackBy: trackByKey"
                 [class.done]="d.state === 'OK'"
                 [class.failed]="d.state === 'FAILED'"
                 [class.active]="d.state === 'CHECKING'">
              <span class="step-badge">{{ badgeIcon(d.state) }}</span>
              <span class="step-label">{{ d.label | translate }}</span>
            </div>
          </div>

          <div class="progress-track">
            <div class="progress-bar" [style.width.%]="progressPct"></div>
          </div>

        </ng-container>

        <!-- Error state -->
        <ng-container *ngIf="mode !== 'outro' && hasFailure">

          <div class="error-block">
            <div class="error-icon">!</div>
            <h2>{{ 'splash.backend_failed' | translate }}</h2>

            <button class="link-btn" type="button" (click)="showDetails = !showDetails">
              {{ showDetails ? ('common.hide' | translate) : ('splash.show_details' | translate) }}
            </button>

            <div class="error-details" *ngIf="showDetails">
              <div class="step-item failed" *ngFor="let d of failedSteps; trackBy: trackByKey">
                <span class="step-badge">{{ badgeIcon(d.state) }}</span>
                <span class="step-label">{{ d.label | translate }}</span>
                <span class="step-hint" *ngIf="d.message">{{ d.message | translate }}</span>
              </div>
            </div>
          </div>

          <div class="error-actions">
            <button class="retry-btn" type="button" (click)="retry.emit()">{{ 'splash.retry' | translate }}</button>
            <button class="quit-btn" type="button" (click)="quit.emit()">{{ 'splash.quit' | translate }}</button>
          </div>

        </ng-container>

        <!-- Outro -->
        <p class="splash-closing" *ngIf="mode === 'outro'">{{ 'splash.closing' | translate }}</p>

      </div>
    </div>
  `,
  styles: [`
    .splash-screen {
      position: fixed; inset: 0;
      display: flex; align-items: center; justify-content: center;
      background: radial-gradient(ellipse at 50% 30%, rgba(29,78,216,.06), transparent 60%), var(--smp-bg, #F8FAFC);
      z-index: 9999; direction: ltr;
    }
    .splash-screen.outro {
      background: radial-gradient(ellipse at 50% 30%, rgba(96,165,250,.12), transparent 60%), linear-gradient(180deg, var(--smp-admin, #0F172A), var(--smp-surface, #1E293B));
    }
    .splash-content { display:flex; flex-direction:column; align-items:center; gap:28px; width:360px; }
    .splash-brand { display:flex; flex-direction:column; align-items:center; gap:8px; }
    .logo-mark { width:80px; height:80px; }
    .logo-mark img { width:100%; height:100%; object-fit:contain; }
    .logo-text { display:flex; align-items:baseline; gap:6px; }
    .logo-smp { font-size:2rem; font-weight:900; color:var(--smp-primary, #1D4ED8); letter-spacing:-0.04em; }
    .logo-lite { font-size:1.4rem; font-weight:600; color:var(--smp-muted, #6B7280); letter-spacing:-0.02em; }
    .splash-subtitle { margin:0; font-size:.9rem; color:var(--smp-muted, #6B7280); font-weight:600; letter-spacing:-0.01em; }

    .step-list { display:flex; flex-direction:column; gap:10px; width:100%; }
    .step-item { display:flex; align-items:center; gap:10px; font-size:.88rem; color:var(--smp-muted, #94A3B8); }
    .step-item.done { color:var(--smp-success, #10B981); }
    .step-item.failed { color:var(--smp-danger, #EF4444); }
    .step-item.active { color:var(--smp-primary, #3B82F6); }
    .step-badge { font-weight:900; font-size:.95rem; width:20px; text-align:center; flex-shrink:0; }
    .step-label { font-weight:700; }
    .step-hint { font-size:.78rem; opacity:.65; margin-inline-start:auto; }

    .progress-track { width:100%; height:3px; border-radius:999px; background:var(--smp-border, #E2E8F0); overflow:hidden; }
    .progress-bar { height:100%; border-radius:999px; background:linear-gradient(90deg, var(--smp-primary, #3B82F6), var(--smp-primary-light, #60A5FA)); transition:width .4s ease; }

    .error-block { display:flex; flex-direction:column; align-items:center; gap:12px; text-align:center; }
    .error-icon { width:48px; height:48px; border-radius:50%; background:var(--smp-danger-soft, #FEE2E2); color:var(--smp-danger, #EF4444); display:flex; align-items:center; justify-content:center; font-size:1.5rem; font-weight:900; }
    .error-block h2 { margin:0; font-size:1.2rem; color:var(--smp-text, #1E293B); }
    .link-btn { background:none; border:none; color:var(--smp-primary, #3B82F6); font-weight:700; font-size:.85rem; cursor:pointer; text-decoration:underline; padding:4px; }
    .link-btn:hover { opacity:.7; }
    .error-details { width:100%; padding:12px; border-radius:12px; background:var(--smp-surface-soft, #F1F5F9); display:flex; flex-direction:column; gap:8px; }
    .error-actions { display:flex; gap:10px; width:100%; }
    .retry-btn { flex:1; border:0; border-radius:12px; padding:12px; background:var(--smp-primary, #3B82F6); color:#fff; font-weight:800; cursor:pointer; font-size:.9rem; transition:transform .15s; }
    .retry-btn:hover { transform:translateY(-1px); box-shadow:0 8px 20px rgba(59,130,246,.25); }
    .quit-btn { flex:1; border:2px solid var(--smp-border, #E2E8F0); border-radius:12px; padding:12px; background:transparent; color:var(--smp-muted, #6B7280); font-weight:800; cursor:pointer; font-size:.9rem; transition:all .15s; }
    .quit-btn:hover { border-color:var(--smp-danger, #EF4444); color:var(--smp-danger, #EF4444); }

    .splash-closing { margin:0; font-size:1rem; font-weight:600; color:var(--smp-muted, #94A3B8); animation:pulse 1.5s ease-in-out infinite; }
    @keyframes pulse { 0%,100% { opacity:.5; } 50% { opacity:1; } }
  `],
  animations: [
    trigger('fadeIn', [
      transition(':enter', [style({ opacity: 0 }), animate('0.25s ease-out', style({ opacity: 1 }))]),
      transition(':leave', [style({ opacity: 1 }), animate('0.15s ease-out', style({ opacity: 0 }))]),
    ]),
  ],
})
export class SplashScreenComponent {
  @Input() mode: 'intro' | 'outro' = 'intro';
  @Input() diagnostics: DiagnosticStep[] = [];
  @Output() retry = new EventEmitter<void>();
  @Output() quit = new EventEmitter<void>();

  showDetails = false;

  readonly trackByKey = (_i: number, d: DiagnosticStep) => d.key;

  get hasFailure(): boolean {
    return this.mode !== 'outro' && this.diagnostics.some((d) => d.state === 'FAILED');
  }

  get failedSteps(): DiagnosticStep[] {
    return this.diagnostics.filter(d => d.state === 'FAILED');
  }

  badgeIcon(state: string): string {
    switch (state) {
      case 'OK': return '✓';
      case 'FAILED': return '✗';
      case 'CHECKING': return '◌';
      default: return '·';
    }
  }

  get progressPct(): number {
    const steps = this.diagnostics;
    if (steps.length === 0) return 0;
    const done = steps.filter(s => s.state === 'OK').length;
    const active = steps.filter(s => s.state === 'CHECKING').length;
    const base = (done / steps.length) * 100;
    const bump = active > 0 ? ((done + 0.5) / steps.length) * 100 - base : 0;
    return Math.min(Math.round(base + bump), 100);
  }
}
