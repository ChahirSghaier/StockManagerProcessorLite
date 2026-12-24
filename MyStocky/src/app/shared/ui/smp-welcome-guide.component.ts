import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-smp-welcome-guide',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <section class="welcome-guide">
      <div class="welcome-header">
        <div class="welcome-logo">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="32" height="32">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
        </div>
        <h2>{{ 'dashboard.welcome.title' | translate }}</h2>
        <p>{{ 'dashboard.welcome.subtitle' | translate }}</p>
      </div>
      <div class="welcome-steps">
        <div class="step" *ngFor="let step of steps; let i = index; trackBy: trackByIndex">
          <div class="step-number">{{ i + 1 }}</div>
          <div class="step-content">
            <strong>{{ step.label }}</strong>
            <span>{{ step.desc }}</span>
          </div>
          <a class="step-action" [routerLink]="step.route">{{ step.action }}</a>
        </div>
      </div>
      <button class="welcome-dismiss" type="button" (click)="dismiss.emit()">
        {{ 'dashboard.welcome.dismiss' | translate }}
      </button>
    </section>
  `,
  styles: [`
    .welcome-guide{display:grid;gap:20px;padding:28px;border:1px solid var(--smp-border);border-radius:18px;background:linear-gradient(135deg,var(--smp-surface) 0%,var(--smp-surface-soft) 100%);margin-bottom:24px}
    .welcome-header{display:grid;gap:8px;text-align:center;padding-bottom:16px;border-bottom:1px solid var(--smp-border)}
    .welcome-logo{width:56px;height:56px;display:grid;place-items:center;border-radius:16px;background:var(--smp-primary-soft);color:var(--smp-primary);margin:0 auto}
    .welcome-header h2{margin:0;font-size:1.35rem;color:var(--smp-text)}
    .welcome-header p{margin:0;color:var(--smp-muted);font-size:.92rem}
    .welcome-steps{display:grid;gap:12px}
    .step{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:14px;background:var(--smp-surface-soft);border:1px solid var(--smp-border);transition:border-color .2s}
    .step:hover{border-color:var(--smp-primary-soft)}
    .step-number{width:36px;height:36px;display:grid;place-items:center;border-radius:10px;background:var(--smp-primary-soft);color:var(--smp-primary);font-weight:900;font-size:.9rem;flex-shrink:0}
    .step-content{flex:1;display:grid;gap:2px}
    .step-content strong{font-size:.92rem;color:var(--smp-text)}
    .step-content span{font-size:.82rem;color:var(--smp-muted)}
    .step-action{padding:7px 14px;border-radius:10px;background:var(--smp-primary);color:white;text-decoration:none;font-weight:800;font-size:.8rem;white-space:nowrap;transition:transform .15s}
    .step-action:hover{transform:translateY(-1px)}
    .welcome-dismiss{justify-self:center;padding:10px 24px;border-radius:999px;border:1px solid var(--smp-border);background:var(--smp-surface);color:var(--smp-muted);font-weight:800;font-size:.85rem;cursor:pointer;transition:all .15s}
    .welcome-dismiss:hover{border-color:var(--smp-primary-soft);color:var(--smp-primary)}
    :host-context(html.rtl) .step{flex-direction:row-reverse;text-align:end}
  `],
})
export class SmpWelcomeGuideComponent {
  readonly trackByIndex = (i: number) => i;

  @Input() companyName = '';
  @Input() adminName = '';
  @Output() readonly dismiss = new EventEmitter<void>();

  readonly steps = [
    { label: 'dashboard.welcome.step_product_label', desc: 'dashboard.welcome.step_product_desc', action: 'dashboard.welcome.step_product_action', route: '/app/products' },
    { label: 'dashboard.welcome.step_sale_label', desc: 'dashboard.welcome.step_sale_desc', action: 'dashboard.welcome.step_sale_action', route: '/app/invoices/sale' },
    { label: 'dashboard.welcome.step_backup_label', desc: 'dashboard.welcome.step_backup_desc', action: 'dashboard.welcome.step_backup_action', route: '/app/settings' },
  ];
}
