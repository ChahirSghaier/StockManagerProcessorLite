import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

export interface ResumeLine {
  label: string;
  beforeQty: number;
  afterQty: number;
  unit: string;
}

@Component({
  selector: 'app-stock-resume',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <section class="resume-card">
      <span class="smp-pill" [style.--smp-role-accent]="toneColor" [style.--smp-role-soft]="toneSoft">
        {{ 'stock.movement.resume.pill' | translate }}
      </span>

      <ng-container *ngIf="lines && lines.length > 0; else singleMode">
        <div class="resume-line" *ngFor="let line of lines">
          <span class="resume-label">{{ line.label }}</span>
          <div class="resume-flow">
            <span class="resume-qty">{{ line.beforeQty }} {{ line.unit }}</span>
            <span class="resume-arrow">→</span>
            <span class="resume-qty strong">{{ line.afterQty }} {{ line.unit }}</span>
          </div>
          <span class="resume-delta" [class.positive]="line.afterQty >= line.beforeQty" [class.negative]="line.afterQty < line.beforeQty">
            {{ line.afterQty >= line.beforeQty ? '+' : '' }}{{ line.afterQty - line.beforeQty }} {{ line.unit }}
          </span>
        </div>
      </ng-container>

      <ng-template #singleMode>
        <div class="resume-single">
          <div class="resume-row">
            <span class="resume-step">{{ 'stock.movement.resume.before' | translate }}</span>
            <span class="resume-step-value">{{ beforeQty }} {{ unit }}</span>
          </div>
          <div class="resume-row variation">
            <span class="resume-step">{{ 'stock.movement.resume.variation' | translate }}</span>
            <span class="resume-step-value" [class.positive]="variationQty >= 0" [class.negative]="variationQty < 0">
              {{ variationQty >= 0 ? '+' : '' }}{{ variationQty }} {{ unit }}
            </span>
          </div>
          <div class="resume-row">
            <span class="resume-step">{{ 'stock.movement.resume.after' | translate }}</span>
            <span class="resume-step-value strong">{{ afterQty }} {{ unit }}</span>
          </div>
        </div>
      </ng-template>
    </section>
  `,
  styles: [`
    .resume-card { border:1px solid var(--smp-border); border-radius:16px; padding:16px; display:grid; gap:12px; background:var(--smp-surface-soft); }
    .resume-line { display:grid; grid-template-columns:1fr auto auto; gap:10px; align-items:center; border-bottom:1px solid var(--smp-border-soft); padding-bottom:8px; }
    .resume-line:last-child { border-bottom:none; padding-bottom:0; }
    .resume-label { font-weight:700; font-size:.88rem; }
    .resume-flow { display:flex; align-items:center; gap:6px; }
    .resume-qty { font-size:.9rem; }
    .resume-qty.strong { font-weight:800; font-size:1rem; }
    .resume-arrow { color:var(--smp-muted); font-size:.85rem; }
    .resume-delta { font-weight:800; font-size:.9rem; }
    .resume-delta.positive { color:var(--smp-success); }
    .resume-delta.negative { color:var(--smp-danger); }
    .resume-single { display:grid; gap:8px; }
    .resume-row { display:flex; justify-content:space-between; align-items:center; gap:12px; }
    .resume-step { color:var(--smp-muted); font-size:.85rem; font-weight:600; }
    .resume-step-value { font-size:1.05rem; font-weight:700; }
    .resume-step-value.strong { font-weight:900; font-size:1.2rem; }
    .resume-step-value.positive { color:var(--smp-success); }
    .resume-step-value.negative { color:var(--smp-danger); }
    .resume-row.variation { border-bottom:1px solid var(--smp-border-soft); padding-bottom:6px; }
  `],
})
export class StockResumeComponent {
  @Input() lines?: ResumeLine[];
  @Input() beforeQty = 0;
  @Input() variationQty = 0;
  @Input() afterQty = 0;
  @Input() unit = '';
  @Input() tone: 'violet' | 'green' | 'red' | 'orange' | 'blue' = 'green';

  private readonly toneMap: Record<string, string> = {
    violet: 'var(--smp-violet)', green: 'var(--smp-success)',
    red: 'var(--smp-danger)', orange: 'var(--smp-warning)', blue: 'var(--smp-primary)',
  };
  private readonly softMap: Record<string, string> = {
    violet: 'var(--smp-violet-soft)', green: 'var(--smp-success-soft)',
    red: 'var(--smp-danger-soft)', orange: 'var(--smp-warning-soft)', blue: 'var(--smp-primary-soft)',
  };

  get toneColor(): string { return this.toneMap[this.tone] || 'var(--smp-primary)'; }
  get toneSoft(): string { return this.softMap[this.tone] || 'var(--smp-primary-soft)'; }
}
