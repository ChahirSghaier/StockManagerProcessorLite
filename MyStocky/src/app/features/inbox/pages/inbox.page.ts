import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { InboxReadService } from '../data/inbox-read.service';
import { InboxEntry } from '../inbox.model';

@Component({
  selector: 'app-inbox',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterModule, TranslatePipe,
    PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent,
  ],
  template: `
    <app-page-header
      eyebrow="nav.inbox"
      title="inbox.page.title"
      description="inbox.page.desc"
    />

    <div class="smp-page">
      <div class="smp-page__toolbar">
        <div class="smp-page__toolbar-start">
          <span class="smp-badge smp-badge--info">
            {{ 'inbox.page.total' | translate:{ count: totalElements() } }}
          </span>
          <span class="smp-badge smp-badge--success">
            {{ 'inbox.page.successful' | translate:{ count: successfulCount() } }}
          </span>
          <span class="smp-badge smp-badge--danger">
            {{ 'inbox.page.broken' | translate:{ count: brokenCount() } }}
          </span>
        </div>
        <button class="smp-btn smp-btn--text" (click)="load()">
          {{ 'common.refresh' | translate }}
        </button>
      </div>

      @if (error()) {
        <app-error-state title="Error" [description]="error()!" (retry)="load()" />
      } @else if (loading()) {
        <app-skeleton-list [rows]="5" />
      } @else if (entries().length === 0) {
        <app-empty-state
          title="inbox.empty.title"
          description="inbox.empty.desc"
        />
      } @else {
        <div class="inbox-list">
          @for (entry of entries(); track entry.intentId) {
            <a class="inbox-card" [routerLink]="['/app/causal/timeline']" [queryParams]="{ intent: entry.intentId }">
              <div class="inbox-card__icon">
                <span class="inbox-kind-icon" [class.text-success]="entry.success" [class.text-danger]="!entry.success">
                  {{ kindShort(entry.kind) }}
                </span>
              </div>
              <div class="inbox-card__body">
                <div class="inbox-card__header">
                  <strong>{{ 'inbox.kind.' + entry.kind | translate }}</strong>
                  <span class="smp-chip" [class.smp-chip--success]="entry.success && !entry.chainBroken"
                        [class.smp-chip--danger]="entry.chainBroken"
                        [class.smp-chip--warning]="!entry.hasMovements">
                    {{ entry.chainBroken ? ('inbox.status.broken' | translate) : (entry.success ? ('inbox.status.success' | translate) : ('inbox.status.failed' | translate)) }}
                  </span>
                </div>
                <div class="inbox-card__meta">
                  <span>{{ entry.correlationId }}</span>
                  <span>{{ entry.emittedAt | date:'short' }}</span>
                </div>
                <div class="inbox-card__stats">
                  <span class="smp-stat">
                    {{ 'inbox.stat.movements' | translate:{ count: entry.movementCount } }}
                  </span>
                  <span class="smp-stat" [class.text-muted]="!entry.hasCausalClosure">
                    {{ 'inbox.stat.edges' | translate:{ count: entry.edgeCount } }}
                  </span>
                  @if (!entry.hasCausalClosure && entry.hasMovements) {
                    <span class="smp-badge smp-badge--warning">
                      {{ 'inbox.badge.no_closure' | translate }}
                    </span>
                  }
                  @if (!entry.hasMovements) {
                    <span class="smp-badge smp-badge--danger">
                      {{ 'inbox.badge.no_movement' | translate }}
                    </span>
                  }
                </div>
              </div>
            </a>
          }
        </div>

        @if (totalPages() > 1) {
          <div class="smp-pagination">
            <button class="smp-btn smp-btn--text" [disabled]="currentPage() === 0" (click)="goToPage(currentPage() - 1)">
              {{ 'common.previous' | translate }}
            </button>
            <span>{{ currentPage() + 1 }} / {{ totalPages() }}</span>
            <button class="smp-btn smp-btn--text" [disabled]="currentPage() >= totalPages() - 1" (click)="goToPage(currentPage() + 1)">
              {{ 'common.next' | translate }}
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .inbox-list { display: flex; flex-direction: column; gap: 0.5rem; }
    .inbox-card {
      display: flex; gap: 1rem; padding: 1rem;
      background: var(--smp-surface); border: 1px solid var(--smp-border);
      border-radius: var(--smp-radius); cursor: pointer;
      text-decoration: none; color: inherit;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .inbox-card:hover {
      border-color: var(--smp-primary); box-shadow: 0 1px 4px rgba(0,0,0,0.08);
    }
    .inbox-card__icon {
      display: flex; align-items: flex-start; padding-top: 0.25rem;
    }
    .inbox-kind-icon {
      display: inline-flex; align-items: center; justify-content: center;
      width: 2.5rem; height: 2.5rem; border-radius: var(--smp-radius);
      font-size: 0.75rem; font-weight: 700; text-transform: uppercase;
      background: var(--smp-surface-hover); border: 1px solid var(--smp-border);
    }
    .text-success { color: var(--smp-success); }
    .text-danger { color: var(--smp-danger); }
    .inbox-card__body { flex: 1; min-width: 0; }
    .inbox-card__header {
      display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;
    }
    .inbox-card__meta {
      display: flex; gap: 1rem; font-size: 0.8rem; color: var(--smp-text-secondary);
      margin-bottom: 0.5rem;
    }
    .inbox-card__stats {
      display: flex; gap: 1rem; align-items: center; flex-wrap: wrap;
    }
    .smp-stat { font-size: 0.8rem; }
    .text-muted { opacity: 0.5; }
    .smp-page__toolbar {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 1rem; gap: 0.5rem; flex-wrap: wrap;
    }
    .smp-page__toolbar-start { display: flex; gap: 0.5rem; align-items: center; }
    .smp-pagination {
      display: flex; align-items: center; justify-content: center;
      gap: 1rem; margin-top: 1.5rem;
    }
  `],
})
export class InboxPage implements OnInit {
  private readonly inboxRead = inject(InboxReadService);
  private readonly destroyRef = inject(DestroyRef);

  readonly entries = signal<InboxEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);

  readonly successfulCount = () => this.entries().filter((e) => e.success).length;
  readonly brokenCount = () => this.entries().filter((e) => e.chainBroken).length;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.inboxRead.getInbox(this.currentPage()).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError((err) => {
        this.error.set(err.message ?? 'Failed to load inbox');
        this.loading.set(false);
        return of(null);
      }),
    ).subscribe((res) => {
      if (!res) return;
      this.entries.set(res.entries);
      this.totalElements.set(res.totalElements);
      this.totalPages.set(res.totalPages);
      this.loading.set(false);
    });
  }

  goToPage(page: number): void {
    this.currentPage.set(page);
    this.load();
  }

  kindShort(kind: string): string {
    switch (kind) {
      case 'PURCHASE_RECEIPT': return 'PO';
      case 'SALES_FULFILLMENT': return 'SO';
      case 'TRANSFER_EXECUTION': return 'TF';
      case 'RETURN_EXECUTION': return 'RT';
      case 'MANUAL_ADJUSTMENT': return 'ADJ';
      default: return kind.slice(0, 3);
    }
  }
}
