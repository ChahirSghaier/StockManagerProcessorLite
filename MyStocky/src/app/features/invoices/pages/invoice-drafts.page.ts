import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { InvoiceFacadeService } from '../services/invoice-facade.service';
import { InvoiceSummary } from '../models/invoice.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { BusinessSearchToolbarComponent } from '../../../shared/business-search/business-search-toolbar.component';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-invoice-drafts-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, PageHeaderComponent, BusinessSearchToolbarComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, ConfirmModalComponent, TranslatePipe, SmpEnumPipe, StatusBadgeComponent, SmpButtonComponent],
  template: `
    <app-page-header
      [eyebrow]="'invoices.drafts.eyebrow' | translate"
      [title]="'invoices.drafts.title' | translate"
      [description]="'invoices.drafts.desc' | translate"
    >
      <a smpButton variant="primary" routerLink="/app/invoices/sale">{{ 'invoices.drafts.new_sale' | translate }}</a>
      <a smpButton variant="secondary" routerLink="/app/invoices/history">{{ 'invoices.drafts.history' | translate }}</a>
    </app-page-header>

    <div class="smp-card" *ngIf="facade.error() as err">
      <app-error-state [title]="'invoices.drafts.error_title' | translate" [description]="err" [retryLabel]="'invoices.drafts.retry' | translate" (retry)="reload()" />
    </div>

    <app-business-search-toolbar
      [searchTerm]="search()"
      [totalElements]="facade.totalElements()"
      [totalPages]="facade.totalPages()"
      [page]="facade.page()"
      [pageSize]="facade.pageSize()"
      (searchChange)="onSearch($event)"
      (pageChange)="changePage($event)"
    />

    <app-skeleton-list *ngIf="facade.loading()" [rows]="4" />

    <section class="smp-card" *ngIf="!facade.loading() && !facade.error() && facade.invoices().length; else emptyState">
      <div class="draft-table">
        <div class="row head">
          <span>{{ 'invoices.drafts.reference' | translate }}</span>
          <span>{{ 'invoices.drafts.client' | translate }}</span>
          <span>{{ 'invoices.drafts.total' | translate }}</span>
          <span>{{ 'invoices.drafts.actions' | translate }}</span>
        </div>
        <div class="row" *ngFor="let invoice of facade.invoices(); trackBy: trackById">
          <div class="ref-stack">
            <strong>{{ invoice.numeroFacture || invoice.id }}</strong>
            <app-status-badge *ngIf="invoice.rawStatus" [label]="invoice.rawStatus | smpEnum:'invoice_status'" tone="secondary" />
            <small>{{ invoice.dateFacture | date: 'shortDate' }}</small>
          </div>
          <span>{{ invoice.clientOrSupplier || ('invoices.drafts.counter' | translate) }}</span>
          <div class="draft-amounts">
            <strong>{{ money(invoice.totalTtc) }}</strong>
            <small *ngIf="(invoice.remiseGlobale ?? 0) > 0">{{ 'invoices.detail_page.global_discount' | translate }}: -{{ money(invoice.remiseGlobale) }}</small>
            <small *ngIf="(invoice.remiseGlobale ?? 0) > 0">{{ 'invoices.detail_page.net_to_collect' | translate }}: {{ money(invoice.netAEncaisser) }}</small>
          </div>
          <div class="actions-cell">
            <a smpButton variant="primary" size="sm" *ngIf="isAdmin() && (!invoice.rawStatus || invoice.rawStatus === 'EN_ATTENTE')" [routerLink]="['/app/invoices/sale/cart']" [queryParams]="{ invoiceId: invoice.id }">{{ 'invoices.drafts.resume_btn' | translate }}</a>
            <a smpButton variant="secondary" size="sm" [routerLink]="['/app/invoices/sale', invoice.id]">{{ 'invoices.drafts.view_btn' | translate }}</a>
            <button smpButton variant="danger" size="sm" type="button" *ngIf="!invoice.rawStatus || invoice.rawStatus === 'EN_ATTENTE'" (click)="promptDelete(invoice)">{{ 'invoices.drafts.delete_btn' | translate }}</button>
          </div>
        </div>
      </div>
    </section>

    <app-confirm-modal
      [isOpen]="showDeleteModal()"
      [title]="'invoices.drafts.delete_modal_title' | translate"
      [message]="deleteMessage()"
      tone="danger"
      [confirmLabel]="'invoices.drafts.delete_modal_confirm' | translate"
      [cancelLabel]="'invoices.drafts.delete_modal_cancel' | translate"
      [processing]="deleting()"
      (confirm)="confirmDelete()"
      (cancel)="cancelDelete()"
    />

    <ng-template #emptyState>
      <app-empty-state *ngIf="!facade.error()" icon="LIN" imgSrc="assets/smp_lite_icons/icon_facture.ico" [title]="'invoices.drafts.empty_title' | translate" [description]="'invoices.drafts.empty_desc' | translate" />
    </ng-template>
  `,
  styles: [`
    .draft-table{display:grid;gap:8px}.row{display:grid;grid-template-columns:minmax(180px,1fr) minmax(120px,.75fr) minmax(110px,.5fr) minmax(230px,auto);gap:14px;align-items:center;padding:13px;border:1px solid var(--smp-border);border-radius:17px;background:var(--smp-surface)}.row.head{background:var(--smp-surface-soft);font-weight:700;color:var(--smp-muted);font-size:.84rem;text-transform:uppercase;letter-spacing:.04em}.ref-stack{display:grid;gap:5px;min-width:0}.ref-stack strong{font-size:var(--smp-text-base);letter-spacing:-.03em;overflow-wrap:anywhere}.ref-stack app-status-badge{justify-self:start}.ref-stack small,.draft-amounts small{color:var(--smp-muted);font-size:.8rem}.draft-amounts{display:grid;gap:3px;min-width:0}.actions-cell{display:flex;gap:8px;flex-wrap:wrap}.actions-cell a,.actions-cell button{min-height:40px;font-size:.85rem;min-width:0;flex:1 1 100px;justify-content:center}:host-context(html[dir="rtl"]) .draft-table{direction:rtl}:host-context(html[dir="rtl"]) .row{direction:rtl}@media(max-width:820px){.row.head{display:none}.row:not(.head){grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.actions-cell{grid-column:1/-1}}@media(max-width:520px){.row:not(.head){grid-template-columns:minmax(0,1fr);gap:10px;padding:12px}.actions-cell{grid-column:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.actions-cell a,.actions-cell button{width:100%;flex:auto}.draft-amounts{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px}}
  `],
})
export class InvoiceDraftsPage implements OnInit {
  readonly trackById = (_i: number, invoice: InvoiceSummary) => invoice.id;
  readonly facade = inject(InvoiceFacadeService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);
  private readonly authSession = inject(AuthSessionService);

  readonly search = signal('');
  readonly showDeleteModal = signal(false);
  readonly invoiceToDelete = signal<InvoiceSummary | null>(null);
  readonly deleting = signal(false);

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.markForCheck());
  }

  ngOnInit(): void {
    this.facade.loadByQuery({ page: 0, pageSize: 50, status: 'EN_ATTENTE' });
  }

  onSearch(term: string): void {
    this.search.set(term);
    this.syncQueryAndLoad(0);
  }

  changePage(page: number): void {
    this.syncQueryAndLoad(page);
  }

  reload(): void {
    this.syncQueryAndLoad(this.facade.page());
  }

  private syncQueryAndLoad(page: number): void {
    this.facade.loadByQuery({
      page,
      pageSize: 50,
      search: this.search() || undefined,
      status: 'EN_ATTENTE',
    });
  }

  promptDelete(invoice: InvoiceSummary): void {
    if (invoice.rawStatus && invoice.rawStatus !== 'EN_ATTENTE') return;
    this.invoiceToDelete.set(invoice);
    this.showDeleteModal.set(true);
  }

  cancelDelete(): void {
    this.showDeleteModal.set(false);
    this.invoiceToDelete.set(null);
  }

  deleteMessage(): string {
    const inv = this.invoiceToDelete();
    const name = inv?.numeroFacture || inv?.id || '?';
    const date = inv?.dateFacture
      ? this.translate.instant('invoices.drafts.delete_modal_date', { date: new Date(inv.dateFacture).toLocaleDateString() })
      : '';
    return this.translate.instant('invoices.drafts.delete_modal_msg', { ref: name, date });
  }

  confirmDelete(): void {
    const invoice = this.invoiceToDelete();
    if (!invoice) return;
    this.deleting.set(true);
    this.facade.deleteInvoice(invoice.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.deleting.set(false);
        this.cancelDelete();
        this.reload();
        this.toast.success(this.translate.instant('invoices.drafts.delete_success'));
      },
      error: () => {
        this.deleting.set(false);
        this.cancelDelete();
        this.toast.error(this.translate.instant('invoices.drafts.delete_error'));
      },
    });
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  isAdmin(): boolean {
    return this.authSession.role() === 'ADMIN';
  }
}
