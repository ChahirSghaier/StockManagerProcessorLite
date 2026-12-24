import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  OnChanges,
  SimpleChanges,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { CurrencyService } from '../../../core/services/currency.service';

export interface DailyRevenuePoint {
  date: string;   // ISO date or label
  value: number;  // revenue amount
}

@Component({
  selector: 'app-dashboard-line-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="chart-wrapper" (mouseleave)="clearTooltip()">
      <svg #chartSvg
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        preserveAspectRatio="xMidYMid meet"
        class="line-chart-svg">
        <defs>
          <linearGradient [attr.id]="gradientId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--smp-primary)" stop-opacity="0.3" />
            <stop offset="60%" stop-color="var(--smp-primary)" stop-opacity="0.12" />
            <stop offset="100%" stop-color="var(--smp-primary)" stop-opacity="0.01" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2.5" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <line *ngFor="let y of gridYs; trackBy: trackByIndex"
          [attr.x1]="padLeft" [attr.y1]="y"
          [attr.x2]="width - padRight" [attr.y2]="y"
          class="grid-line" />

        <text *ngFor="let item of yLabels; trackBy: trackByIndex"
          [attr.x]="padLeft - 8" [attr.y]="item.y + 4"
          class="axis-label y-label">{{ item.label }}</text>

        <path *ngIf="areaPath"
          [attr.d]="areaPath"
          [attr.fill]="'url(#' + gradientId + ')'"
          class="area-fill" />

        <path *ngIf="glowPath"
          [attr.d]="glowPath"
          class="data-line data-line-glow"
          filter="url(#glow)" />

        <path *ngIf="linePath"
          [attr.d]="linePath"
          class="data-line"
          [class.animated]="animate" />

        <circle *ngFor="let pt of plotPoints; let i = index; trackBy: trackByIndex"
          [attr.cx]="pt.x" [attr.cy]="pt.y" r="4"
          class="data-point"
          (mouseenter)="showTooltip(i, $event)"
          (mouseleave)="clearTooltip()" />

        <text *ngFor="let item of xLabels; trackBy: trackByIndex"
          [attr.x]="item.x" [attr.y]="height - 6"
          class="axis-label x-label">{{ item.label }}</text>
      </svg>

      <div class="chart-tooltip"
        *ngIf="tooltip()"
        [style.left.px]="tooltip()!.x"
        [style.top.px]="tooltip()!.y">
        <span class="tt-date">{{ tooltip()!.date }}</span>
        <strong class="tt-value">{{ tooltip()!.value }}</strong>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .chart-wrapper { position: relative; width: 100%; }
    .line-chart-svg { width: 100%; height: auto; display: block; }
    .grid-line { stroke: var(--smp-border); stroke-width: 1; stroke-dasharray: 4 4; }
    .axis-label { fill: var(--smp-muted); font-size: 10px; font-weight: 700; font-family: inherit; }
    .y-label { text-anchor: end; }
    .x-label { text-anchor: middle; }
    .area-fill { opacity: 1; }
    .data-line-glow { opacity: 0.4; }
    .data-line {
      fill: none;
      stroke: var(--smp-primary);
      stroke-width: 2.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .data-line.animated {
      stroke-dasharray: 2000;
      stroke-dashoffset: 2000;
      animation: drawLine 1.4s cubic-bezier(.16,1,.3,1) forwards;
    }
    @keyframes drawLine { to { stroke-dashoffset: 0; } }
    .data-point {
      fill: var(--smp-surface);
      stroke: var(--smp-primary);
      stroke-width: 2.5;
      cursor: pointer;
      transition: r .15s ease, fill .15s ease, stroke-width .15s ease;
    }
    .data-point:hover { r: 7; fill: var(--smp-primary); stroke-width: 3; }
    .chart-tooltip {
      position: absolute; pointer-events: none;
      background: var(--smp-surface-raised); border: 1px solid var(--smp-border-strong);
      border-radius: 14px; padding: 10px 14px;
      box-shadow: var(--smp-shadow-md);
      display: grid; gap: 3px;
      transform: translate(-50%, -115%);
      z-index: 10; white-space: nowrap;
    }
    :host-context(html.rtl) .chart-wrapper { direction: ltr; }
    :host-context(html.rtl) .chart-tooltip { direction: rtl; }
    .chart-tooltip .tt-date { font-size: var(--smp-text-xs); color: var(--smp-muted); font-weight: 700; }
    .chart-tooltip .tt-value { font-size: 1rem; color: var(--smp-text); }
  `],
})
export class DashboardLineChartComponent implements OnChanges, AfterViewInit {
  readonly currencySvc = inject(CurrencyService);

  @Input() data: DailyRevenuePoint[] = [];
  @Input() xLabelCount = 6;
  @ViewChild('chartSvg', { static: false }) svgRef!: ElementRef<SVGSVGElement>;

  readonly width = 580;
  readonly height = 220;
  readonly padTop = 20;
  readonly padBottom = 30;
  readonly padLeft = 60;
  readonly padRight = 16;

  readonly gradientId = 'revenueGrad_' + Math.random().toString(36).slice(2, 8);

  linePath = '';
  glowPath = '';
  areaPath = '';
  plotPoints: { x: number; y: number; value: number; date: string }[] = [];
  gridYs: number[] = [];
  yLabels: { y: number; label: string }[] = [];
  xLabels: { x: number; label: string }[] = [];
  animate = false;
  readonly trackByIndex = (i: number) => i;

  readonly tooltip = signal<{ x: number; y: number; value: string; date: string } | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['data']) {
      this.computeChart();
    }
  }

  ngAfterViewInit(): void {
    setTimeout(() => { this.animate = true; }, 50);
  }

  private computeChart(): void {
    const pts = this.data;
    if (!pts.length) {
      this.linePath = '';
      this.glowPath = '';
      this.areaPath = '';
      this.plotPoints = [];
      this.gridYs = [];
      this.yLabels = [];
      this.xLabels = [];
      return;
    }

    const values = pts.map((p) => p.value);
    const maxVal = Math.max(...values, 1);
    const minVal = Math.min(...values, 0);
    const range = maxVal - minVal || 1;

    const chartW = this.width - this.padLeft - this.padRight;
    const chartH = this.height - this.padTop - this.padBottom;
    const stepX = pts.length > 1 ? chartW / (pts.length - 1) : chartW;

    // plot points
    this.plotPoints = pts.map((pt, i) => ({
      x: this.padLeft + i * stepX,
      y: this.padTop + chartH - ((pt.value - minVal) / range) * chartH,
      value: pt.value,
      date: pt.date,
    }));

    // smooth line path (catmull-rom to bezier)
    this.linePath = this.buildSmoothPath(this.plotPoints);
    this.glowPath = this.linePath;

    // area path = line + close to bottom
    const bottomY = this.padTop + chartH;
    const firstPt = this.plotPoints[0];
    const lastPt = this.plotPoints[this.plotPoints.length - 1];
    this.areaPath = this.linePath
      + ` L${lastPt.x},${bottomY}`
      + ` L${firstPt.x},${bottomY} Z`;

    // Y-axis grid (4 lines)
    const gridCount = 4;
    this.gridYs = [];
    this.yLabels = [];
    for (let i = 0; i <= gridCount; i++) {
      const y = this.padTop + (chartH / gridCount) * i;
      this.gridYs.push(y);
      const val = maxVal - (range / gridCount) * i;
      this.yLabels.push({ y, label: this.formatCompact(val) });
    }

    // X-axis labels (6 distributed)
    const count = Math.min(this.xLabelCount, pts.length);
    this.xLabels = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.round((i / (count - 1)) * (pts.length - 1));
      const pt = this.plotPoints[idx];
      this.xLabels.push({
        x: pt.x,
        label: this.formatDateLabel(pts[idx].date),
      });
    }
  }

  private buildSmoothPath(points: { x: number; y: number }[]): string {
    if (points.length < 2) return `M${points[0]?.x ?? 0},${points[0]?.y ?? 0}`;
    let d = `M${points[0].x},${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      const tension = 0.3;
      const cp1x = p1.x + (p2.x - p0.x) * tension;
      const cp1y = p1.y + (p2.y - p0.y) * tension;
      const cp2x = p2.x - (p3.x - p1.x) * tension;
      const cp2y = p2.y - (p3.y - p1.y) * tension;
      d += ` C${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
    }
    return d;
  }

  private formatCompact(v: number): string {
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(1) + 'M';
    if (v >= 1_000) return (v / 1_000).toFixed(1) + 'K';
    return Math.round(v).toString();
  }

  private formatDateLabel(dateStr: string): string {
    try {
      const d = new Date(dateStr);
      return `${d.getDate()}/${d.getMonth() + 1}`;
    } catch {
      return dateStr.slice(5); // fallback: MM-DD
    }
  }

  showTooltip(index: number, event: MouseEvent): void {
    const pt = this.plotPoints[index];
    if (!pt || !this.svgRef) return;
    const svgRect = this.svgRef.nativeElement.getBoundingClientRect();
    const scaleX = svgRect.width / this.width;
    const scaleY = svgRect.height / this.height;
    this.tooltip.set({
      x: pt.x * scaleX,
      y: pt.y * scaleY,
      value: this.currencySvc.format(pt.value),
      date: pt.date,
    });
  }

  clearTooltip(): void {
    this.tooltip.set(null);
  }
}
