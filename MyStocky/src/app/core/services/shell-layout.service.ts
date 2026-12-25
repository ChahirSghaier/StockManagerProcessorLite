import { Injectable, computed, signal } from '@angular/core';

const SIDEBAR_COLLAPSED_KEY = 'smp.sidebar.collapsed';

/**
 * Shared Design System layout state connecting the shell sidebar,
 * real measured workspace width, and reusable adaptive side panels
 * (such as the shopping cart, inspector drawers, or filter rails).
 */
@Injectable({ providedIn: 'root' })
export class ShellLayoutService {
  readonly sidebarCollapsed = signal<boolean>(this.readStoredCollapsed());
  readonly sidebarOpen = computed(() => !this.sidebarCollapsed());
  readonly mobileNavOpen = signal<boolean>(false);
  readonly workspaceWidth = signal<number>(0);

  setSidebarCollapsed(collapsed: boolean): void {
    this.sidebarCollapsed.set(collapsed);
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
    } catch {
      /* ignore storage errors */
    }
  }

  toggleSidebar(): void {
    this.setSidebarCollapsed(!this.sidebarCollapsed());
  }

  syncCollapsedFromStorage(): void {
    this.sidebarCollapsed.set(this.readStoredCollapsed());
  }

  setMobileNavOpen(open: boolean): void {
    this.mobileNavOpen.set(open);
  }

  setWorkspaceWidth(width: number): void {
    if (Number.isFinite(width) && width >= 0) {
      this.workspaceWidth.set(Math.round(width));
    }
  }

  /**
   * Computes whether a side panel (e.g. cart) can be docked side-by-side
   * inside the actual workspace container without squeezing the main content.
   * Factors in both real container width (from ResizeObserver) AND sidebar state.
   */
  canDockSidePanel(
    containerWidth: number,
    options?: {
      panelWidth?: number;
      minMainWidthCollapsed?: number;
      minMainWidthOpen?: number;
      gap?: number;
    },
  ): boolean {
    const width = containerWidth > 0 ? containerWidth : this.workspaceWidth();
    if (width <= 0) return false;
    const panelWidth = options?.panelWidth ?? 320;
    const gap = options?.gap ?? 14;
    const minMain = this.sidebarCollapsed()
      ? (options?.minMainWidthCollapsed ?? 740)
      : (options?.minMainWidthOpen ?? 880);
    return width >= panelWidth + gap + minMain;
  }

  private readStoredCollapsed(): boolean {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  }
}
