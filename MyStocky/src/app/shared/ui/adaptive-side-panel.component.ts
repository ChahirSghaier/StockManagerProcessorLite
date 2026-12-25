import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  Output,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ShellLayoutService } from '../../core/services/shell-layout.service';

export type AdaptivePanelMode = 'empty' | 'docked' | 'compact' | 'drawer';

/**
 * Reusable SMP Lite Design System layout container for a primary workspace
 * paired with an adaptive side panel (e.g. shopping cart, detail inspector).
 *
 * Modes:
 * - empty: no tall permanent side panel; main area gets 100% width with a slim compact bar.
 * - docked (Mode A): reserved grid column alongside main when sidebar/space allows.
 * - compact (Mode B): side panel auto-collapses; main recovers full width + sticky summary bar.
 * - drawer (Mode C): temporary slide-over from inline-end (Escape / backdrop / close button).
 *
 * Uses a single projected panel DOM node across docked and drawer states so
 * scroll position, quantities, inputs, and state are never lost during transitions.
 */
@Component({
  selector: 'app-smp-adaptive-side-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div
      class="asp-root"
      [class.mode-docked]="mode() === 'docked'"
      [class.mode-compact]="mode() === 'compact'"
      [class.mode-empty]="mode() === 'empty'"
      [class.mode-drawer]="mode() === 'drawer'"
      [style.--asp-panel-width.px]="panelWidth"
      [style.--asp-gap.px]="gap"
      [attr.data-panel-mode]="mode()"
    >
      <!-- Primary workspace column -->
      <div class="asp-main">
        <ng-content select="[panelMain]" />

        <!-- Compact summary bar in normal flow (Mode B & Empty) — never overlaps last row -->
        <div
          class="asp-compact-bar"
          *ngIf="compactBarVisible()"
          [class.is-empty]="!hasContentSignal()"
          role="region"
          [attr.aria-label]="drawerTitle"
        >
          <div class="asp-compact-info">
            <ng-content select="[panelCompactSummary]" />
          </div>
          <div class="asp-compact-actions">
            <ng-content select="[panelCompactActions]" />
          </div>
        </div>
      </div>

      <!-- Drawer backdrop (Mode C only) -->
      <div
        class="asp-backdrop"
        *ngIf="mode() === 'drawer'"
        (click)="closeDrawer()"
        aria-hidden="true"
      ></div>

      <!-- Single projected side-panel node (preserves DOM/scroll/state across modes) -->
      <aside
        class="asp-panel"
        [class.is-docked]="mode() === 'docked'"
        [class.is-drawer]="mode() === 'drawer'"
        [class.is-hidden]="mode() === 'compact' || mode() === 'empty'"
        [attr.role]="mode() === 'drawer' ? 'dialog' : 'complementary'"
        [attr.aria-modal]="mode() === 'drawer' ? 'true' : null"
        [attr.aria-label]="drawerTitle"
        [attr.aria-hidden]="mode() === 'compact' || mode() === 'empty'"
      >
        <div class="asp-panel-head">
          <div class="asp-panel-head-slot">
            <ng-content select="[panelHeader]" />
          </div>
          <button
            *ngIf="mode() === 'drawer'"
            type="button"
            class="asp-icon-btn"
            (click)="closeDrawer()"
            [attr.aria-label]="closeLabel"
            [title]="closeLabel"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          <button
            *ngIf="mode() === 'docked' && allowManualCollapse"
            type="button"
            class="asp-icon-btn"
            (click)="collapseDocked()"
            [attr.aria-label]="collapseLabel"
            [title]="collapseLabel"
          >
            <svg class="collapse-chevron" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        <div class="asp-panel-body">
          <ng-content select="[panelBody]" />
        </div>

        <div class="asp-panel-footer">
          <ng-content select="[panelFooter]" />
        </div>
      </aside>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      min-width: 0;
      width: 100%;
    }

    .asp-root {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--asp-gap, 14px);
      align-items: start;
      min-width: 0;
      transition: grid-template-columns 180ms ease;
    }

    .asp-root.mode-docked {
      grid-template-columns: minmax(0, 1fr) var(--asp-panel-width, 320px);
    }

    .asp-main {
      display: grid;
      gap: 12px;
      min-width: 0;
    }

    /* Mode B & Empty: compact sticky bar inside normal flow */
    .asp-compact-bar {
      position: sticky;
      inset-block-end: 10px;
      z-index: 20;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 14px;
      padding: 10px 14px;
      border: 1px solid var(--smp-border-strong);
      border-radius: 10px;
      background: color-mix(in srgb, var(--smp-surface) 96%, transparent);
      backdrop-filter: blur(8px);
      box-shadow: 0 6px 20px -8px rgba(15, 23, 42, 0.22);
      min-width: 0;
      transition: padding 140ms ease, opacity 140ms ease, transform 140ms ease;
    }
    .asp-compact-bar.is-empty {
      position: static;
      padding: 8px 12px;
      border-style: dashed;
      border-color: var(--smp-border);
      background: var(--smp-surface-soft);
      box-shadow: none;
    }
    .asp-compact-info {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 14px;
      min-width: 0;
    }
    .asp-compact-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-inline-start: auto;
    }

    /* Panel container */
    .asp-panel {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr) auto;
      border: 1px solid var(--smp-border);
      border-radius: 10px;
      background: var(--smp-surface);
      overflow: hidden;
      min-width: 0;
    }
    .asp-panel.is-hidden {
      display: none;
    }
    .asp-panel.is-docked {
      position: sticky;
      inset-block-start: 14px;
      max-height: calc(100dvh - 108px);
      animation: aspDockIn 160ms ease;
    }

    /* Mode C: temporary drawer from inline-end (RTL aware) */
    .asp-backdrop {
      position: fixed;
      inset: 0;
      z-index: 950;
      background: rgba(15, 23, 42, 0.36);
      backdrop-filter: blur(2px);
      animation: aspFadeIn 150ms ease;
    }
    .asp-panel.is-drawer {
      position: fixed;
      inset-block: 0;
      inset-inline-end: 0;
      z-index: 960;
      width: min(var(--asp-panel-width, 360px), 100vw, 400px);
      max-width: calc(100vw - 16px);
      height: 100dvh;
      max-height: 100dvh;
      border-radius: 12px 0 0 12px;
      border-inline-end: 0;
      box-shadow: -12px 0 36px -14px rgba(15, 23, 42, 0.35);
      animation: aspSlideInLtr 180ms ease;
    }
    :host-context([dir='rtl']) .asp-panel.is-drawer {
      border-radius: 0 12px 12px 0;
      border-inline-end: 1px solid var(--smp-border);
      border-inline-start: 0;
      box-shadow: 12px 0 36px -14px rgba(15, 23, 42, 0.35);
      animation: aspSlideInRtl 180ms ease;
    }

    .asp-panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 14px;
      border-bottom: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
      min-width: 0;
    }
    .asp-panel-head-slot {
      flex: 1;
      min-width: 0;
    }
    .asp-icon-btn {
      width: 28px;
      height: 28px;
      border: 1px solid var(--smp-border);
      border-radius: 7px;
      background: var(--smp-surface);
      color: var(--smp-text-secondary);
      display: grid;
      place-items: center;
      cursor: pointer;
      flex-shrink: 0;
      padding: 0;
    }
    .asp-icon-btn:hover {
      border-color: var(--smp-border-strong);
      color: var(--smp-text);
    }
    :host-context([dir='rtl']) .collapse-chevron {
      transform: rotate(180deg);
    }

    .asp-panel-body {
      overflow-y: auto;
      padding: 10px 14px;
      display: grid;
      gap: 8px;
      align-content: start;
      min-height: 0;
    }
    .asp-panel-footer {
      padding: 12px 14px;
      border-top: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
      display: grid;
      gap: 10px;
    }

    @keyframes aspDockIn {
      from { opacity: 0; transform: translateY(4px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes aspFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes aspSlideInLtr {
      from { opacity: 0.7; transform: translateX(24px); }
      to { opacity: 1; transform: translateX(0); }
    }
    @keyframes aspSlideInRtl {
      from { opacity: 0.7; transform: translateX(-24px); }
      to { opacity: 1; transform: translateX(0); }
    }

    @media (prefers-reduced-motion: reduce) {
      .asp-root,
      .asp-compact-bar,
      .asp-panel.is-docked,
      .asp-panel.is-drawer,
      .asp-backdrop {
        transition: none !important;
        animation: none !important;
      }
    }

    @media (max-width: 600px) {
      .asp-panel.is-drawer {
        width: 100vw;
        max-width: 100vw;
        border-radius: 0;
      }
      .asp-compact-bar {
        padding: 9px 10px;
      }
    }
  `],
})
export class SmpAdaptiveSidePanelComponent implements AfterViewInit, OnDestroy {
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly shellLayout = inject(ShellLayoutService);

  @Input() panelWidth = 320;
  @Input() minMainWidth = 740;
  @Input() minMainWidthSidebarOpen = 880;
  @Input() gap = 14;
  @Input() drawerTitle = '';
  @Input() closeLabel = 'Close';
  @Input() collapseLabel = 'Collapse';
  @Input() allowManualCollapse = true;
  @Input() set hasContent(value: boolean) {
    this.hasContentSignal.set(Boolean(value));
  }
  @Input() set open(value: boolean) {
    this.drawerOpen.set(Boolean(value));
  }

  @Output() openChange = new EventEmitter<boolean>();
  @Output() modeChange = new EventEmitter<AdaptivePanelMode>();

  readonly hasContentSignal = signal(false);
  readonly drawerOpen = signal(false);
  readonly containerWidth = signal(0);
  readonly manualCollapsed = signal(false);

  private observer: ResizeObserver | null = null;
  private rafId: number | null = null;

  readonly canDock = computed(() =>
    this.shellLayout.canDockSidePanel(this.containerWidth(), {
      panelWidth: this.panelWidth,
      minMainWidthCollapsed: this.minMainWidth,
      minMainWidthOpen: this.minMainWidthSidebarOpen,
      gap: this.gap,
    }),
  );

  readonly mode = computed<AdaptivePanelMode>(() => {
    if (this.drawerOpen()) return 'drawer';
    if (!this.hasContentSignal()) return 'empty';
    if (this.canDock() && !this.manualCollapsed()) return 'docked';
    return 'compact';
  });

  readonly compactBarVisible = computed(() => {
    const m = this.mode();
    return m === 'compact' || m === 'empty';
  });

  constructor() {
    let lastMode: AdaptivePanelMode | null = null;
    let lastHasContent = false;
    effect(() => {
      const next = this.mode();
      if (next !== lastMode) {
        lastMode = next;
        this.modeChange.emit(next);
      }
    });

    effect(() => {
      const has = this.hasContentSignal();
      if (has !== lastHasContent) {
        lastHasContent = has;
        this.manualCollapsed.set(false);
      }
    });
  }

  ngAfterViewInit(): void {
    this.measureNow();
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect?.width;
        if (typeof width === 'number' && width > 0) {
          this.scheduleWidthUpdate(width);
        }
      });
      this.observer.observe(this.hostRef.nativeElement);
    }
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.measureNow();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (!this.drawerOpen()) return;
    event.preventDefault();
    this.closeDrawer();
  }

  openDrawer(): void {
    this.drawerOpen.set(true);
    this.openChange.emit(true);
  }

  closeDrawer(): void {
    if (!this.drawerOpen()) return;
    this.drawerOpen.set(false);
    this.openChange.emit(false);
  }

  collapseDocked(): void {
    this.manualCollapsed.set(true);
  }

  expandFromCompact(): void {
    if (this.canDock()) {
      this.manualCollapsed.set(false);
    } else {
      this.openDrawer();
    }
  }

  private measureNow(): void {
    const rect = this.hostRef.nativeElement?.getBoundingClientRect?.();
    if (rect && rect.width > 0) {
      this.containerWidth.set(Math.round(rect.width));
    }
  }

  private scheduleWidthUpdate(width: number): void {
    const rounded = Math.round(width);
    if (Math.abs(rounded - this.containerWidth()) < 2) return;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.containerWidth.set(rounded);
    });
  }
}
