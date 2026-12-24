import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SmpFieldComponent } from '../../../../shared/ui/smp-field.component';
import { ServiceExecutionStore } from '../../stores/service-execution.store';

@Component({
  selector: 'app-service-execution-create-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SmpFieldComponent],
  template: `
    <app-page-header
      [eyebrow]="'admin.service_executions.create.eyebrow' | translate"
      [title]="'admin.service_executions.create.title' | translate"
      [description]="'admin.service_executions.create.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/admin/service-executions">
        {{ 'common.back' | translate }}
      </a>
    </app-page-header>

    <app-error-state *ngIf="store.saveError() as msg" [title]="'common.error' | translate" [description]="msg" />

    <section class="create-form smp-card">
      <div class="form-grid">
        <app-smp-field [label]="'admin.service_executions.create.service_code' | translate">
          <input [(ngModel)]="serviceCode" name="serviceCode" placeholder="MAINTENANCE" />
        </app-smp-field>
        <app-smp-field [label]="'admin.service_executions.create.service_label' | translate">
          <input [(ngModel)]="serviceLabel" name="serviceLabel" placeholder="Maintenance" />
        </app-smp-field>
      </div>
      <app-smp-field [label]="'admin.service_executions.create.invoice_id' | translate">
        <input [(ngModel)]="invoiceId" name="invoiceId" placeholder="Optional invoice UUID" />
      </app-smp-field>

      <div class="actions">
        <button class="smp-action-secondary" type="button" routerLink="/app/admin/service-executions">
          {{ 'common.cancel' | translate }}
        </button>
        <button class="smp-action-primary" type="button" [disabled]="!isValid() || store.saving()" (click)="submit()">
          {{ 'admin.service_executions.create.submit' | translate }}
        </button>
      </div>
    </section>
  `,
  styles: [`
    .create-form { padding:var(--smp-space-5); max-width:600px; }
    .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-3); margin-bottom:18px; }
    .actions { display:flex; gap:10px; justify-content:flex-end; margin-top:18px; }
    input { padding:8px 10px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface); color:var(--smp-text); font-weight:600; width:100%; }
    @media(max-width:700px) { .form-grid { grid-template-columns:1fr; } }
  `],
})
export class ServiceExecutionCreatePage {
  protected readonly store = inject(ServiceExecutionStore);
  private readonly router = inject(Router);

  readonly serviceCode = signal('');
  readonly serviceLabel = signal('');
  readonly invoiceId = signal('');

  isValid(): boolean {
    return this.serviceCode().trim().length > 0 && this.serviceLabel().trim().length > 0;
  }

  submit(): void {
    if (!this.isValid() || this.store.saving()) return;
    this.store.createExecution({
      serviceCode: this.serviceCode().trim(),
      serviceLabel: this.serviceLabel().trim(),
      invoiceId: this.invoiceId().trim() || undefined,
    }).subscribe(result => {
      if (result) {
        this.router.navigate(['/app/admin/service-executions', result.id]);
      }
    });
  }
}
