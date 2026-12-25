import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, EventEmitter, Input, Output, ViewChild, ElementRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { LocationStore } from '../../../features/stock/stores/location.store';
import { isStockAssignableLocation, LocationTreeNode } from '../../../features/stock/models/location.model';
import { locationNameKey, locationNodeIcon } from '../../../features/stock/models/stock.model';
import {
  getLocationTierLabel,
  getLocationIcon,
  resolveTreePath,
  treePathBreadcrumb,
  treePathLabel,
  getSearchText,
} from '../../../features/stock/utils/location-path';

interface FlatNodeEntry {
  node: LocationTreeNode;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
  pathNodes: LocationTreeNode[];
  pathLabel: string;
  breadcrumb: string;
}

@Component({
  selector: 'app-location-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <div class="ls-root" [class.dropdown-open]="showDropdown" [class.ls-disabled]="disabled">
      <!-- Closed Pill: Full Canonical Breadcrumb with Icons -->
      <div class="ls-pill" (click)="!disabled && toggleDropdown()" [class.active]="!!selectedCode"
           [class.disabled]="disabled"
           role="combobox" [attr.aria-expanded]="showDropdown" aria-haspopup="listbox"
           [attr.aria-label]="ariaLabel || ('stock.organization.select_location' | translate)"
           [attr.aria-activedescendant]="focusedIndex >= 0 ? 'ls-option-' + focusedIndex : null"
           (keydown)="!disabled && onPillKeydown($event)" [attr.aria-disabled]="disabled" tabindex="0"
           [attr.title]="fullBreadcrumbLabel()">
        <span class="ls-pill-content">
          <span class="ls-pill-icon" *ngIf="selectedCode">
            <img *ngIf="activeIconAsset()" [src]="activeIconAsset()!" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" />
            <span *ngIf="!activeIconAsset()">{{ activeIcon() }}</span>
          </span>
          <span class="ls-pill-text">{{ displayLabel() }}</span>
        </span>
        <span *ngIf="selectedCode" class="ls-clear" (click)="$event.stopPropagation(); clearSelection()">&times;</span>
      </div>

      <!-- Dropdown Panel -->
      <div *ngIf="showDropdown" class="ls-dropdown" (keydown)="onDropdownKeydown($event)">
        <div class="ls-search-box" (click)="$event.stopPropagation()">
          <input
            #searchInput
            type="text"
            class="ls-search-input"
            [placeholder]="'stock.organization.search_ph' | translate"
            [ngModel]="searchQuery()"
            (ngModelChange)="searchQuery.set($event)"
            (keydown)="onSearchKeydown($event)"
            role="searchbox"
            [attr.aria-label]="'stock.organization.search_ph' | translate"
          />
        </div>

        <div *ngIf="loading()" class="ls-loading">{{ 'stock.location.loading' | translate }}</div>
        <div *ngIf="!loading() && error()" class="ls-error">
          <span>{{ error() }}</span>
          <button type="button" class="ls-retry" (click)="loadTree()">{{ 'common.retry' | translate }}</button>
        </div>
        <div *ngIf="!loading() && !error() && flattenedTree().length > 0 && !hasSelectableLocation()" class="ls-empty ls-selection-hint">
          {{ 'stock.location.no_selectable_locations' | translate }}
        </div>
        <div *ngIf="!loading() && !error() && (isSearchActive() ? matchingSearchResults().length === 0 : flattenedTree().length === 0)" class="ls-empty">
          {{ 'stock.location.no_locations' | translate }}
        </div>

        <div class="ls-tree-container" *ngIf="!loading() && !error()">
          <!-- MODE 1: NAVIGATION (TREE WITH EXPAND/COLLAPSE) -->
          <div *ngIf="!isSearchActive()" class="ls-tree" role="listbox" [attr.aria-label]="'stock.location.select_location' | translate">
            <div
              *ngFor="let entry of visibleTreeEntries(); let i = index; trackBy: trackByCode"
              class="ls-node"
              [class.selected]="selectedCode === entry.node.code"
              [class.focused]="focusedIndex === i"
              [class.ls-non-selectable]="!isSelectable(entry.node)"
              [class.ls-root-node]="entry.depth === 0"
              [style.paddingInlineStart.px]="8 + entry.depth * 16"
              [id]="'ls-option-' + i"
              role="option"
              [attr.aria-selected]="selectedCode === entry.node.code"
              (click)="isSelectable(entry.node) && selectLocation(entry.node)"
            >
              <button
                type="button"
                class="ls-toggle-btn"
                [class.invisible]="!entry.hasChildren"
                (click)="$event.stopPropagation(); toggleNode(entry.node.id)"
              >
                <span [class.expanded]="expandedIds().has(entry.node.id)">&#9654;</span>
              </button>
              <span class="ls-tier-icon">
                <img *ngIf="getNodeIconAsset(entry.node, entry.depth) as icon" [src]="icon" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" />
                <span *ngIf="!getNodeIconAsset(entry.node, entry.depth)" aria-hidden="true">{{ getNodeIcon(entry.node, entry.depth) }}</span>
              </span>
              <div class="ls-label-wrap">
                <span class="ls-label">{{ entry.node.label || entry.node.code }}</span>
              </div>
              <span class="ls-tier-badge" [attr.data-depth]="entry.depth">
                {{ getTierName(entry.depth) }}
              </span>
              <span class="ls-stock-badge" [class.empty]="getStock(entry.node) === 0" *ngIf="getStock(entry.node) != null">
                {{ getStock(entry.node) }}
              </span>
            </div>
          </div>

          <!-- MODE 2: SEARCH (PATH-AWARE FULL CANONICAL PATHS) -->
          <div *ngIf="isSearchActive()" class="ls-search-results" role="listbox">
            <div
              *ngFor="let entry of matchingSearchResults(); let i = index; trackBy: trackByCode"
              class="ls-search-item"
              [class.selected]="selectedCode === entry.node.code"
              [class.focused]="focusedIndex === i"
              [class.ls-non-selectable]="!isSelectable(entry.node)"
              [id]="'ls-option-' + i"
              [attr.aria-label]="entry.pathLabel"
              role="option"
              [attr.aria-selected]="selectedCode === entry.node.code"
              (click)="isSelectable(entry.node) && selectLocation(entry.node)"
            >
              <div class="ls-search-breadcrumb" [attr.aria-label]="entry.pathLabel">
                <ng-container *ngFor="let pathNode of entry.pathNodes; let pathIndex = index; let last = last">
                  <img *ngIf="getNodeIconAsset(pathNode, pathIndex) as icon" [src]="icon" class="domain-icon domain-icon-xs" alt="" aria-hidden="true" />
                  <span *ngIf="!getNodeIconAsset(pathNode, pathIndex)" aria-hidden="true">{{ getNodeIcon(pathNode, pathIndex) }}</span>
                  <span>{{ pathNode.label || pathNode.code }}</span>
                  <span *ngIf="!last" aria-hidden="true">›</span>
                </ng-container>
              </div>
              <span class="ls-tier-badge" [attr.data-depth]="entry.depth">
                {{ getTierName(entry.depth) }}
              </span>
              <span class="ls-stock-badge" [class.empty]="getStock(entry.node) === 0" *ngIf="getStock(entry.node) != null">
                {{ getStock(entry.node) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .ls-root{position:relative;min-width:220px}
    .ls-root.ls-disabled{pointer-events:none;opacity:.55}
    .ls-pill{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;border-radius:10px;border:1px solid var(--smp-border);background:var(--smp-surface);cursor:pointer;font-size:.88rem;min-height:36px;transition:all .2s}
    .ls-pill.disabled{cursor:not-allowed;opacity:.65}
    .ls-pill:hover{border-color:var(--smp-primary)}
    .ls-pill.active{border-color:var(--smp-primary);background:var(--smp-primary-soft)}
    .ls-pill-content{display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ls-pill-icon{font-size:1rem;flex-shrink:0;display:inline-flex;align-items:center}
    .ls-pill-text{font-weight:600;color:var(--smp-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ls-clear{cursor:pointer;color:var(--smp-muted);font-size:1.2rem;line-height:1;padding:0 4px}
    .ls-clear:hover{color:var(--smp-danger)}
    .ls-dropdown{position:absolute;top:calc(100% + 4px);left:0;right:0;z-index:100;background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:12px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,.15);max-height:360px;display:flex;flex-direction:column;min-width:280px}
    .ls-search-box{padding:4px 4px 8px 4px;border-bottom:1px solid var(--smp-border-subtle, #f0f0f0)}
    .ls-search-input{width:100%;padding:6px 10px;border-radius:8px;border:1px solid var(--smp-border);background:var(--smp-bg-subtle, #f8f9fa);font-size:.82rem;outline:none}
    .ls-search-input:focus{border-color:var(--smp-primary);background:var(--smp-surface)}
    .ls-tree-container{overflow-y:auto;max-height:290px;padding-top:4px}
    .ls-loading,.ls-empty,.ls-error{padding:12px;font-size:.82rem;color:var(--smp-muted);text-align:center}
    .ls-error{display:grid;gap:8px;color:var(--smp-danger);background:var(--smp-danger-soft);border-radius:10px}
    .ls-retry{justify-self:center;border:none;border-radius:8px;padding:6px 12px;background:var(--smp-surface);color:var(--smp-text);font-weight:700;cursor:pointer}
    .ls-tree{display:grid;gap:2px}
    .ls-node{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;cursor:pointer;transition:background .12s}
    .ls-node:hover,.ls-node.focused{background:var(--smp-surface-soft, #f1f5f9)}
    .ls-node.selected{background:var(--smp-primary-soft, #eff6ff);border:1px solid var(--smp-primary, #3b82f6)}
    .ls-root-node{font-weight:700}
    .ls-non-selectable{opacity:.55;cursor:default}
    .ls-non-selectable .ls-toggle-btn{cursor:pointer}
    .ls-toggle-btn{width:16px;height:16px;display:grid;place-items:center;background:none;border:none;cursor:pointer;color:var(--smp-muted);padding:0;flex-shrink:0}
    .ls-toggle-btn span{display:inline-block;font-size:.55rem;transition:transform .15s}
    .ls-toggle-btn span.expanded{transform:rotate(90deg)}
    .ls-toggle-btn.invisible{visibility:hidden}
    .ls-tier-icon{font-size:1rem;line-height:1;flex-shrink:0;display:inline-flex;align-items:center}
    .ls-label-wrap{flex:1;overflow:hidden}
    .ls-label{font-size:.84rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ls-tier-badge{font-size:.62rem;font-weight:700;padding:2px 6px;border-radius:6px;text-transform:uppercase;letter-spacing:.3px;flex-shrink:0}
    .ls-tier-badge[data-depth="0"]{background:#e0f2fe;color:#0369a1}
    .ls-tier-badge[data-depth="1"]{background:#dcfce7;color:#15803d}
    .ls-tier-badge[data-depth="2"]{background:#f3e8ff;color:#7e22ce}
    .ls-stock-badge{font-size:.68rem;font-weight:700;padding:2px 7px;border-radius:6px;background:#fef3c7;color:#92400e;margin-inline-start:auto;flex-shrink:0;white-space:nowrap}
    .ls-stock-badge.empty{background:#f1f5f9;color:#64748b}
    .ls-search-results{display:grid;gap:4px}
    .ls-search-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:8px;cursor:pointer;background:var(--smp-bg-subtle, #f8fafc);border:1px solid var(--smp-border);transition:all .12s}
    .ls-search-item:hover,.ls-search-item.focused{background:var(--smp-primary-soft);border-color:var(--smp-primary)}
    .ls-search-item.selected{background:var(--smp-primary-soft);border-color:var(--smp-primary);box-shadow:0 0 0 1px var(--smp-primary)}
    .ls-search-breadcrumb{display:flex;align-items:center;gap:5px;min-width:0;font-size:.82rem;font-weight:600;color:var(--smp-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  `],
})
export class LocationSelectorComponent {
  private readonly locationStore = inject(LocationStore);
  @ViewChild('searchInput') private readonly searchInput?: ElementRef<HTMLInputElement>;

  private readonly _selectedCode = signal<string | null | undefined>(null);

  @Input()
  set selectedCode(val: string | null | undefined) {
    this._selectedCode.set(val);
  }
  get selectedCode(): string | null | undefined {
    return this._selectedCode();
  }

  @Input() selectedLabel: string | null = null;
  @Input() ariaLabel = '';
  @Input() placeholder = '';
  @Input() excludeCodes: string[] = [];
  @Input() selectableKind = '';
  @Input() selectableKinds: string[] = [];
  @Input() disabled = false;

  private readonly _stockMap = signal<Record<string, number> | null>(null);
  @Input()
  set stockMap(val: Record<string, number> | null) {
    this._stockMap.set(val);
  }
  get stockMap(): Record<string, number> | null {
    return this._stockMap();
  }

  @Output() locationSelected = new EventEmitter<{ code: string; label: string }>();

  readonly tree = this.locationStore.tree;
  readonly loading = this.locationStore.loading;
  readonly error = this.locationStore.error;
  readonly searchQuery = signal<string>('');
  readonly expandedIds = signal<Set<string>>(new Set());

  showDropdown = false;
  focusedIndex = -1;

  readonly isSearchActive = computed(() => !!this.searchQuery().trim());

  readonly filteredTree = computed(() => this.filterTree(this.tree()));

  readonly flattenedTree = computed(() => {
    const list: FlatNodeEntry[] = [];
    const collect = (nodes: LocationTreeNode[], depth: number, parentPath: LocationTreeNode[]) => {
      for (const node of nodes) {
        const pathNodes = [...parentPath, node];
        const pathLabel = treePathLabel(node.code, this.tree());
        const breadcrumb = treePathBreadcrumb(node.code, this.tree());
        const hasChildren = !!(node.children && node.children.length > 0);
        list.push({
          node,
          depth,
          hasChildren,
          expanded: this.expandedIds().has(node.id),
          pathNodes,
          pathLabel,
          breadcrumb,
        });
        if (hasChildren) {
          collect(node.children!, depth + 1, pathNodes);
        }
      }
    };
    collect(this.filteredTree(), 0, []);
    return list;
  });

  readonly hasSelectableLocation = computed(() =>
    this.flattenedTree().some((entry) => this.isSelectable(entry.node)),
  );

  readonly visibleTreeEntries = computed(() => {
    const expanded = this.expandedIds();
    const result: FlatNodeEntry[] = [];
    const traverse = (nodes: LocationTreeNode[], depth: number, parentPath: LocationTreeNode[]) => {
      for (const node of nodes) {
        const pathNodes = [...parentPath, node];
        const pathLabel = treePathLabel(node.code, this.tree());
        const breadcrumb = treePathBreadcrumb(node.code, this.tree());
        const hasChildren = !!(node.children && node.children.length > 0);
        result.push({
          node,
          depth,
          hasChildren,
          expanded: expanded.has(node.id),
          pathNodes,
          pathLabel,
          breadcrumb,
        });
        if (hasChildren && expanded.has(node.id)) {
          traverse(node.children!, depth + 1, pathNodes);
        }
      }
    };
    traverse(this.filteredTree(), 0, []);
    return result;
  });

  readonly matchingSearchResults = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.flattenedTree();
    return this.flattenedTree().filter((entry) => {
      const fullSearchText = getSearchText(entry.node, entry.pathNodes);
      return fullSearchText.includes(q);
    });
  });

  readonly displayLabel = computed(() => {
    const code = this._selectedCode();
    if (!code) {
      return this.placeholder || 'Sélectionner un emplacement';
    }
    if (this.selectedLabel) {
      return this.selectedLabel;
    }
    const nodes = this.tree();
    if (nodes && nodes.length > 0) {
      const label = treePathLabel(code, nodes);
      if (label && label !== code) return label;
    }
    return code;
  });

  readonly activeIcon = computed(() => {
    const code = this._selectedCode();
    if (!code) return '';
    const nodes = this.tree();
    const path = resolveTreePath(code, nodes);
    if (path.length > 0) {
      const target = path[path.length - 1];
      return getLocationIcon(target.type, path.length - 1);
    }
    return '📍';
  });

  readonly activeIconAsset = computed(() => {
    const code = this._selectedCode();
    if (!code) return null;
    const path = resolveTreePath(code, this.tree());
    if (!path.length) return null;
    const target = path[path.length - 1];
    return locationNodeIcon(target.type, target.kind, path.length - 1);
  });

  readonly fullBreadcrumbLabel = computed(() => {
    const code = this._selectedCode();
    if (!code) return '';
    const nodes = this.tree();
    if (nodes && nodes.length > 0) {
      return treePathLabel(code, nodes);
    }
    return code;
  });

  readonly trackByCode = (_index: number, entry: FlatNodeEntry) => entry.node.code;

  typeLabelKey(type?: string): string {
    return locationNameKey(type);
  }

  getNodeIcon(node: LocationTreeNode, depth: number): string {
    return getLocationIcon(node.type, depth);
  }

  getNodeIconAsset(node: LocationTreeNode, depth: number): string | null {
    return locationNodeIcon(node.type, node.kind, depth);
  }

  getTierName(depth: number): string {
    return getLocationTierLabel(depth);
  }

  ngOnInit(): void {
    this.loadTree();
  }

  private filterTree(nodes: LocationTreeNode[]): LocationTreeNode[] {
    const exclude = new Set(this.excludeCodes.map((code) => String(code || '').trim()).filter(Boolean));
    const filterNode = (node: LocationTreeNode): LocationTreeNode | null => {
      const children = (node.children || [])
        .map(filterNode)
        .filter((child): child is LocationTreeNode => child !== null);
      if (exclude.has(String(node.code || '').trim()) && children.length === 0) {
        return null;
      }
      return { ...node, children };
    };
    return nodes.map(filterNode).filter((node): node is LocationTreeNode => node !== null);
  }

  loadTree(): void {
    this.locationStore.loadTree();
    this.expandRoots();
  }

  private expandRoots(): void {
    const roots = this.tree();
    const set = new Set(this.expandedIds());
    roots.forEach((r) => set.add(r.id));
    this.expandedIds.set(set);
  }

  toggleNode(nodeId: string): void {
    const set = new Set(this.expandedIds());
    if (set.has(nodeId)) set.delete(nodeId);
    else set.add(nodeId);
    this.expandedIds.set(set);
  }

  toggleDropdown(): void {
    this.showDropdown = !this.showDropdown;
    if (this.showDropdown) {
      this.searchQuery.set('');
      this.focusedIndex = -1;
      setTimeout(() => this.searchInput?.nativeElement.focus());
      if (!this.tree().length) {
        this.loadTree();
      } else {
        this.expandRoots();
      }
    }
  }

  selectLocation(node: LocationTreeNode): void {
    this.selectedCode = node.code;
    this.selectedLabel = node.label || node.code;
    this.showDropdown = false;
    this.focusedIndex = -1;
    this.locationSelected.emit({ code: node.code, label: node.label || node.code });
  }

  isSelectable(node: LocationTreeNode): boolean {
    if (this.selectableKinds.length > 0) {
      return !!node.kind && this.selectableKinds.includes(node.kind);
    }
    if (!this.selectableKind) return isStockAssignableLocation(node);
    return node.kind === this.selectableKind || (!node.kind && !node.children?.length);
  }

  getStock(node: LocationTreeNode): number | null {
    const stockMap = this._stockMap();
    return stockMap ? stockMap[node.code] ?? 0 : null;
  }

  onPillKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.toggleDropdown();
    } else if (event.key === 'Escape' && this.showDropdown) {
      event.preventDefault();
      this.showDropdown = false;
    }
  }

  onDropdownKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.showDropdown = false;
    }
  }

  onSearchKeydown(event: KeyboardEvent): void {
    const entries = this.isSearchActive() ? this.matchingSearchResults() : this.visibleTreeEntries();
    if (!entries.length && event.key !== 'Escape') return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.focusedIndex = Math.min(this.focusedIndex + 1, entries.length - 1);
        this.scrollOptionIntoView();
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.focusedIndex = Math.max(this.focusedIndex - 1, 0);
        this.scrollOptionIntoView();
        break;
      case 'Enter':
        event.preventDefault();
        if (this.focusedIndex >= 0 && this.focusedIndex < entries.length) {
          const entry = entries[this.focusedIndex];
          if (this.isSelectable(entry.node)) {
            this.selectLocation(entry.node);
          }
        }
        break;
      case 'Escape':
        event.preventDefault();
        this.showDropdown = false;
        break;
    }
  }

  private scrollOptionIntoView(): void {
    if (this.focusedIndex < 0) return;
    const el = document.getElementById(`ls-option-${this.focusedIndex}`);
    el?.scrollIntoView({ block: 'nearest' });
  }

  clearSelection(): void {
    this.selectedCode = null;
    this.selectedLabel = null;
    this.locationSelected.emit({ code: '', label: '' });
  }
}
